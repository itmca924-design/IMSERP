using System.Collections.Concurrent;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Common;
using IMSERP.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.Infrastructure.Services;

public class InstituteAutomationBackgroundService : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<InstituteAutomationBackgroundService> _logger;
    private static readonly ConcurrentDictionary<Guid, byte> _activeDueReminderTenants = new();

    public InstituteAutomationBackgroundService(
        IServiceProvider serviceProvider,
        ILogger<InstituteAutomationBackgroundService> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("🚀 [InstituteAutomationBackgroundService] Automation Engine starting up...");

        // Small initial warm-up delay on server boot
        await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _serviceProvider.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<IMSERPDbContext>();
                var automationService = scope.ServiceProvider.GetRequiredService<IAutomationService>();

                var istZone = GetIstTimeZone();
                var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone);
                var todayIst = nowIst.Date;

                // Discover active tenants
                var tenantIds = await db.Tenants
                    .Where(t => t.IsActive)
                    .Select(t => t.Id)
                    .ToListAsync(stoppingToken);

                if (tenantIds.Count == 0)
                {
                    tenantIds = await db.Users
                        .Select(u => u.TenantId)
                        .Distinct()
                        .ToListAsync(stoppingToken);
                }

                foreach (var tenantId in tenantIds)
                {
                    var settings = await db.AutomationSettings
                        .FirstOrDefaultAsync(s => s.TenantId == tenantId, stoppingToken);

                    if (settings == null)
                    {
                        // Ensure settings row exists
                        await automationService.GetSettingsAsync(tenantId);
                        continue;
                    }

                    // 1. Biometric / RFID Realtime Polling Sync (Runs every 5-10 seconds)
                    if (settings.BiometricSyncEnabled)
                    {
                        // Run biometric sync if not synced in the last 5 seconds
                        if (!settings.LastBiometricSyncAt.HasValue ||
                            (DateTime.UtcNow - settings.LastBiometricSyncAt.Value).TotalSeconds >= 5)
                        {
                            try
                            {
                                await automationService.ExecuteBiometricSyncAsync(tenantId);
                            }
                            catch (Exception ex)
                            {
                                _logger.LogWarning(ex, "[BackgroundService] Biometric sync error for tenant {TenantId}", tenantId);
                            }
                        }
                    }

                    var attSettings = await db.AttendanceSettings.AsNoTracking()
                        .FirstOrDefaultAsync(s => s.TenantId == tenantId, stoppingToken);
                    var weeklyOffPattern = attSettings?.StudentWeeklyOffPattern ?? "SundayOnly";
                    bool isTenantWeeklyOff = settings.SkipSundaysForWhatsApp &&
                                             WeeklyOffHelper.IsWeeklyOff(nowIst, weeklyOffPattern);

                    // 2. Daily Absentee Alert (Target: 10:30 AM IST, respects per-tenant SkipSundaysForWhatsApp & WeeklyOffPattern)
                    if (settings.DailyAbsenteeAlertEnabled && !isTenantWeeklyOff)
                    {
                        var targetTime = TimeSpan.FromHours(10).Add(TimeSpan.FromMinutes(30));
                        if (TimeSpan.TryParse(settings.DailyAbsenteeAlertTime, out var parsedTime))
                        {
                            targetTime = parsedTime;
                        }

                        var lastRunDate = settings.LastAbsenteeAlertDate.HasValue
                            ? TimeZoneInfo.ConvertTimeFromUtc(settings.LastAbsenteeAlertDate.Value, istZone).Date
                            : (DateTime?)null;

                        var absenteeWindowEnd = targetTime.Add(TimeSpan.FromHours(2));
                        if (absenteeWindowEnd >= TimeSpan.FromDays(1))
                        {
                            absenteeWindowEnd = new TimeSpan(23, 59, 0);
                        }

                        if (nowIst.TimeOfDay >= targetTime && nowIst.TimeOfDay <= absenteeWindowEnd && lastRunDate != todayIst)
                        {
                            try
                            {
                                _logger.LogInformation("⏰ [BackgroundService] Triggering Daily Absentee Alerts for Tenant {TenantId} at {Time}", tenantId, nowIst);
                                await automationService.ExecuteAbsenteeAlertsAsync(tenantId);
                            }
                            catch (Exception ex)
                            {
                                _logger.LogError(ex, "[BackgroundService] Daily Absentee Alert execution failed for tenant {TenantId}", tenantId);
                            }
                        }
                    }

                    // 3. Fee Due Auto-Reminders (Dynamic per-tenant IST dispatch window, respects per-tenant SkipSundaysForWhatsApp & WeeklyOffPattern)
                    if (settings.FeeDueRemindersEnabled && !isTenantWeeklyOff)
                    {
                        var dueStartTime = TimeSpan.TryParse(settings.FeeDueReminderStartTime, out var parsedStart)
                            ? parsedStart
                            : new TimeSpan(9, 0, 0);
                        var dueEndTime = TimeSpan.TryParse(settings.FeeDueReminderEndTime, out var parsedEnd)
                            ? parsedEnd
                            : new TimeSpan(11, 0, 0);
                        if (dueEndTime < dueStartTime)
                        {
                            dueEndTime = dueStartTime.Add(TimeSpan.FromHours(2));
                            if (dueEndTime >= TimeSpan.FromDays(1)) dueEndTime = new TimeSpan(23, 59, 0);
                        }

                        var lastReminderDate = settings.LastFeeReminderDate.HasValue
                            ? TimeZoneInfo.ConvertTimeFromUtc(settings.LastFeeReminderDate.Value, istZone).Date
                            : (DateTime?)null;

                        if (nowIst.TimeOfDay >= dueStartTime &&
                            nowIst.TimeOfDay <= dueEndTime &&
                            lastReminderDate != todayIst &&
                            _activeDueReminderTenants.TryAdd(tenantId, 0))
                        {
                            var daysPriorSnapshot = settings.FeeDueDaysPrior;
                            _logger.LogInformation("📢 [BackgroundService] Triggering Fee Due Auto-Reminders for Tenant {TenantId} (Window {Start}-{End} IST)", tenantId, dueStartTime, dueEndTime);

                            _ = Task.Run(async () =>
                            {
                                try
                                {
                                    using var reminderScope = _serviceProvider.CreateScope();
                                    var scopedAutomation = reminderScope.ServiceProvider.GetRequiredService<IAutomationService>();
                                    var res = await scopedAutomation.ExecuteFeeDueRemindersAsync(tenantId, daysPriorSnapshot, stoppingToken);
                                    _logger.LogInformation("📢 [BackgroundService] Fee Due Auto-Reminders finished for Tenant {TenantId}: Success={Success}, Processed={Count}, Message={Msg}",
                                        tenantId, res.Success, res.ProcessedCount, res.Message);
                                }
                                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                                {
                                    _logger.LogInformation("🛑 [BackgroundService] Fee Due Auto-Reminders cancelled cleanly on shutdown for Tenant {TenantId}", tenantId);
                                }
                                catch (Exception ex)
                                {
                                    _logger.LogError(ex, "[BackgroundService] Fee Due Reminder execution failed for tenant {TenantId}", tenantId);
                                }
                                finally
                                {
                                    _activeDueReminderTenants.TryRemove(tenantId, out _);
                                }
                            }, stoppingToken);
                        }
                    }

                    // 4. Late Fee Rule Auto-Compute (Runs daily at midnight or after 00:05 AM IST)
                    if (settings.LateFeeAutoComputeEnabled)
                    {
                        try
                        {
                            await automationService.ExecuteLateFeeComputationAsync(
                                tenantId,
                                settings.LateFeeDailyRate,
                                settings.LateFeeGraceDays
                            );
                        }
                        catch (Exception ex)
                        {
                            _logger.LogWarning(ex, "[BackgroundService] Late fee calculation failed for tenant {TenantId}", tenantId);
                        }
                    }

                    // 5. Auto-Pilot Monthly Fee Invoicing (Runs on configured day of month at configured night time IST, default 25th at 22:00 / 10:00 PM IST)
                    if (settings.AutoPilotFeeInvoicingEnabled)
                    {
                        var targetDay = settings.AutoPilotInvoicingDayOfMonth > 0 ? settings.AutoPilotInvoicingDayOfMonth : 25;
                        var autoPilotTime = TimeSpan.TryParse(settings.AutoPilotInvoicingTime, out var parsedAutoTime)
                            ? parsedAutoTime
                            : new TimeSpan(22, 0, 0);
                        var lastRun = settings.LastAutoPilotInvoicingRun.HasValue
                            ? TimeZoneInfo.ConvertTimeFromUtc(settings.LastAutoPilotInvoicingRun.Value, istZone)
                            : (DateTime?)null;

                        bool notRunThisMonth = lastRun == null || lastRun.Value.Year != nowIst.Year || lastRun.Value.Month != nowIst.Month;
                        bool isScheduledMomentReached = nowIst.Day > targetDay || (nowIst.Day == targetDay && nowIst.TimeOfDay >= autoPilotTime);

                        // On the target day (e.g. 25th), wait until configured night time (e.g. 22:00 IST); catch up on 26th+ if missed
                        if (notRunThisMonth && isScheduledMomentReached)
                        {
                            try
                            {
                                _logger.LogInformation("🤖 [BackgroundService] Triggering Auto-Pilot Monthly Fee Invoicing for Tenant {TenantId} at {Time} (Schedule: Day {Day} @ {AutoTime} IST)",
                                    tenantId, nowIst, targetDay, autoPilotTime);
                                var result = await automationService.ExecuteAutoPilotFeeInvoicingAsync(tenantId);
                                _logger.LogInformation("🤖 [BackgroundService] Auto-Pilot Invoicing complete for Tenant {TenantId}: {Message}", tenantId, result.Message);
                            }
                            catch (Exception ex)
                            {
                                _logger.LogError(ex, "❌ [BackgroundService] Auto-Pilot Fee Invoicing failed for tenant {TenantId}", tenantId);
                            }
                        }
                    }
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogError(ex, "❌ [InstituteAutomationBackgroundService] Unhandled error during automation cycle");
            }

            // Real-time loop interval: 5 seconds (for instant 5-10s biometric & RFID synchronization)
            await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
        }

        _logger.LogInformation("🛑 [InstituteAutomationBackgroundService] Automation engine stopped gracefully.");
    }

    private static TimeZoneInfo GetIstTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
        }
        catch
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
            catch
            {
                try { return TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
                catch { return TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "India Standard Time", "IST"); }
            }
        }
    }
}
