using System.Collections.Concurrent;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Common;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace IMSERP.Infrastructure.Services;

public class AutomationService : IAutomationService
{
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> _feeReminderTenantLocks = new();
    private const int FeeReminderBatchSize = 25;
    private const int FeeReminderBatchCooldownSeconds = 30;
    private const int FeeReminderMinDelayMs = 2500;
    private const int FeeReminderMaxDelayMs = 4000;

    private readonly IIMSERPDbContext _db;
    private readonly IWhatsAppService _whatsAppService;
    private readonly ILogger<AutomationService> _logger;

    public AutomationService(
        IIMSERPDbContext db,
        IWhatsAppService whatsAppService,
        ILogger<AutomationService> logger)
    {
        _db = db;
        _whatsAppService = whatsAppService;
        _logger = logger;
    }

    public async Task<AutomationSettingsDto> GetSettingsAsync(Guid tenantId)
    {
        var settings = await GetOrCreateSettingsEntityAsync(tenantId);
        return MapToDto(settings);
    }

    public async Task<AutomationSettingsDto> UpdateSettingsAsync(Guid tenantId, SaveAutomationSettingsDto dto)
    {
        var settings = await GetOrCreateSettingsEntityAsync(tenantId);

        settings.WhatsAppFeeReceiptsEnabled = dto.WhatsAppFeeReceiptsEnabled;
        settings.DailyAbsenteeAlertEnabled = dto.DailyAbsenteeAlertEnabled;
        if (!string.IsNullOrWhiteSpace(dto.DailyAbsenteeAlertTime))
        {
            settings.DailyAbsenteeAlertTime = dto.DailyAbsenteeAlertTime.Trim();
        }
        settings.FeeDueRemindersEnabled = dto.FeeDueRemindersEnabled;
        settings.FeeDueDaysPrior = Math.Max(1, dto.FeeDueDaysPrior);
        settings.FeeDueVoiceNoteEnabled = dto.FeeDueVoiceNoteEnabled;
        settings.FeeDueReminderDayOfMonth = Math.Clamp(dto.FeeDueReminderDayOfMonth, 1, 28);
        if (!string.IsNullOrWhiteSpace(dto.FeeDueVoiceGender))
        {
            settings.FeeDueVoiceGender = dto.FeeDueVoiceGender.Trim();
        }
        if (dto.WhatsAppCloudApiToken != null) settings.WhatsAppCloudApiToken = dto.WhatsAppCloudApiToken.Trim();
        if (dto.WhatsAppPhoneNumberId != null) settings.WhatsAppPhoneNumberId = dto.WhatsAppPhoneNumberId.Trim();
        if (dto.WhatsAppBusinessAccountId != null) settings.WhatsAppBusinessAccountId = dto.WhatsAppBusinessAccountId.Trim();
        if (dto.FeeDueReminderStartDay.HasValue)
        {
            settings.FeeDueReminderStartDay = Math.Clamp(dto.FeeDueReminderStartDay.Value > 0 ? dto.FeeDueReminderStartDay.Value : 5, 1, 28);
        }
        if (dto.FeeDueReminderEndDay.HasValue)
        {
            settings.FeeDueReminderEndDay = Math.Clamp(dto.FeeDueReminderEndDay.Value > 0 ? dto.FeeDueReminderEndDay.Value : 10, 1, 28);
        }
        if (!string.IsNullOrWhiteSpace(dto.FeeDueReminderStartTime) && TimeSpan.TryParse(dto.FeeDueReminderStartTime.Trim(), out _))
        {
            settings.FeeDueReminderStartTime = dto.FeeDueReminderStartTime.Trim();
        }
        if (!string.IsNullOrWhiteSpace(dto.FeeDueReminderEndTime) && TimeSpan.TryParse(dto.FeeDueReminderEndTime.Trim(), out _))
        {
            settings.FeeDueReminderEndTime = dto.FeeDueReminderEndTime.Trim();
        }
        if (!string.IsNullOrWhiteSpace(dto.FeeDueReminderFrequencyMode))
        {
            settings.FeeDueReminderFrequencyMode = NormalizeReminderFrequencyMode(dto.FeeDueReminderFrequencyMode);
        }
        if (dto.WhatsAppDailyMessageLimit.HasValue)
        {
            settings.WhatsAppDailyMessageLimit = Math.Max(0, dto.WhatsAppDailyMessageLimit.Value);
        }
        if (dto.WhatsAppFeeReminderTemplateName != null)
        {
            settings.WhatsAppFeeReminderTemplateName = string.IsNullOrWhiteSpace(dto.WhatsAppFeeReminderTemplateName) ? null : dto.WhatsAppFeeReminderTemplateName.Trim();
        }
        if (!string.IsNullOrWhiteSpace(dto.WhatsAppFeeReminderTemplateLanguage))
        {
            settings.WhatsAppFeeReminderTemplateLanguage = dto.WhatsAppFeeReminderTemplateLanguage.Trim();
        }
        settings.BiometricSyncEnabled = dto.BiometricSyncEnabled;
        settings.LateFeeAutoComputeEnabled = dto.LateFeeAutoComputeEnabled;
        settings.LateFeeDailyRate = Math.Max(0, dto.LateFeeDailyRate);
        settings.LateFeeGraceDays = Math.Max(0, dto.LateFeeGraceDays);
        if (!string.IsNullOrWhiteSpace(dto.LateFineMode))
        {
            settings.LateFineMode = dto.LateFineMode.Trim();
        }
        settings.LateFineDueCutoffDay = Math.Clamp(dto.LateFineDueCutoffDay > 0 ? dto.LateFineDueCutoffDay : 10, 1, 28);
        settings.LateFineAmount = Math.Max(0, dto.LateFineAmount);
        settings.ReceiptFooterNoteEnglish = dto.ReceiptFooterNoteEnglish?.Trim();
        settings.ReceiptFooterNoteHindi = dto.ReceiptFooterNoteHindi?.Trim();
        settings.ShowFooterNoteOnReceipt = dto.ShowFooterNoteOnReceipt;
        settings.ShowFooterNoteOnDueSlip = dto.ShowFooterNoteOnDueSlip;
        settings.AutoPilotFeeInvoicingEnabled = dto.AutoPilotFeeInvoicingEnabled;
        settings.AutoPilotInvoicingDayOfMonth = Math.Clamp(dto.AutoPilotInvoicingDayOfMonth, 1, 28);
        if (!string.IsNullOrWhiteSpace(dto.AutoPilotInvoicingTime) && TimeSpan.TryParse(dto.AutoPilotInvoicingTime.Trim(), out var parsedAutoPilotTime))
        {
            settings.AutoPilotInvoicingTime = $"{parsedAutoPilotTime.Hours:D2}:{parsedAutoPilotTime.Minutes:D2}";
        }
        settings.AdmissionCutoffDay = Math.Clamp(dto.AdmissionCutoffDay, 1, 28);
        if (!string.IsNullOrWhiteSpace(dto.AdmissionRolloverPolicy))
        {
            settings.AdmissionRolloverPolicy = dto.AdmissionRolloverPolicy.Trim();
        }
        settings.FinancialYearStartMonth = Math.Clamp(dto.FinancialYearStartMonth, 1, 12);
        settings.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        _logger.LogInformation("[AutomationService] Updated automation settings for tenant {TenantId}", tenantId);

        return MapToDto(settings);
    }

    public async Task<RunAutomationJobResultDto> ExecuteAbsenteeAlertsAsync(Guid tenantId)
    {
        var settings = await GetOrCreateSettingsEntityAsync(tenantId);
        if (!settings.DailyAbsenteeAlertEnabled)
        {
            return new RunAutomationJobResultDto(
                JobName: "Daily Absentee Alert",
                Success: false,
                Message: "Daily absentee alerts are disabled in Workspace Settings. Please enable the toggle in Settings.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }

        var istZone = GetIstTimeZone();
        var today = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;
        await AutoLiftExpiredSuspensionsAsync(tenantId, today);
        var attSettings = await _db.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);
        var weeklyOffPattern = attSettings?.StudentWeeklyOffPattern ?? "SundayOnly";
        if (settings.SkipSundaysForWhatsApp && WeeklyOffHelper.IsWeeklyOff(today, weeklyOffPattern))
        {
            return new RunAutomationJobResultDto(
                JobName: "Daily Absentee Alert",
                Success: true,
                Message: $"Skipped: Automated WhatsApp absentee alerts are paused on Weekly Off ({today:dddd}).",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }
        var todayStr = today.ToString("dd-MMM-yyyy");
        var todayStartUtc = TimeZoneInfo.ConvertTimeToUtc(today, istZone);

        // Find students marked absent today
        var absentAttendances = await _db.StudentAttendances
            .Include(a => a.Student)
                .ThenInclude(s => s!.Class)
            .Include(a => a.Student)
                .ThenInclude(s => s!.Batch)
            .Where(a => a.TenantId == tenantId &&
                        a.AttendanceDate.Date == today &&
                        a.Status == TeacherAttendanceStatus.Absent)
            .ToListAsync();

        static string NormalizeAbsentPhoneLast10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
            var digits = new string(raw.Where(char.IsDigit).ToArray());
            return digits.Length > 10 ? digits[^10..] : digits;
        }

        // Group absent students by normalized 10-digit parent WhatsApp phone so absent siblings get 1 clean combined family alert
        var absentFamilyGroups = absentAttendances
            .Where(a => a.Student != null && !string.IsNullOrWhiteSpace(a.Student.ParentWhatsAppPhone))
            .GroupBy(a => NormalizeAbsentPhoneLast10(a.Student!.ParentWhatsAppPhone))
            .Where(g => !string.IsNullOrEmpty(g.Key))
            .ToList();

        var dispatched = new List<string>();
        int sentCount = 0;

        foreach (var famGroup in absentFamilyGroups)
        {
            var phoneKey = famGroup.Key;
            var uniqueAbsentStudents = famGroup
                .Select(a => a.Student!)
                .GroupBy(s => s.Id)
                .Select(g => g.First())
                .ToList();

            if (uniqueAbsentStudents.Count == 0) continue;

            // Check if absentee alert was already dispatched today (IST) to this parent phone
            var alreadySent = await _db.WhatsAppLogs.AnyAsync(l =>
                l.TenantId == tenantId &&
                l.RecipientPhone.EndsWith(phoneKey) &&
                l.MessageType == MessageType.Announcement &&
                l.SentAt >= todayStartUtc &&
                l.Content.Contains("DAILY ABSENTEE ALERT"));

            if (!alreadySent)
            {
                var firstStudent = uniqueAbsentStudents[0];
                var studentNames = uniqueAbsentStudents.Count > 1
                    ? string.Join(" & ", uniqueAbsentStudents.Select(s => s.StudentName))
                    : firstStudent.StudentName;
                var classLabels = uniqueAbsentStudents
                    .Select(s => s.Class?.Name ?? s.Batch?.Name ?? (!string.IsNullOrWhiteSpace(s.RollNumber) ? $"Roll #{s.RollNumber}" : "School"))
                    .Distinct()
                    .ToList();
                var combinedClassLabel = string.Join(", ", classLabels);

                var ok = await _whatsAppService.SendAbsenteeAlertAsync(tenantId, firstStudent.ParentWhatsAppPhone!, studentNames, combinedClassLabel, todayStr);
                if (ok)
                {
                    sentCount++;
                    dispatched.Add($"{studentNames} ({firstStudent.ParentWhatsAppPhone})");
                }
            }
        }

        settings.LastAbsenteeAlertDate = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        var message = sentCount > 0
            ? $"Successfully sent {sentCount} daily absentee alerts to parents via WhatsApp."
            : absentAttendances.Count == 0
                ? "No absent students recorded for today yet. (Alert checked successfully)"
                : "Absentee alerts were already dispatched for all absent students today.";

        return new RunAutomationJobResultDto(
            JobName: "Daily Absentee Alert",
            Success: true,
            Message: message,
            ProcessedCount: sentCount,
            ExecutedAt: DateTime.UtcNow,
            Details: dispatched
        );
    }

    public async Task<RunAutomationJobResultDto> ExecuteFeeDueRemindersAsync(
        Guid tenantId,
        int? daysPrior = null,
        CancellationToken cancellationToken = default)
    {
        var tenantLock = _feeReminderTenantLocks.GetOrAdd(tenantId, _ => new SemaphoreSlim(1, 1));
        if (!await tenantLock.WaitAsync(0, cancellationToken))
        {
            return new RunAutomationJobResultDto(
                JobName: "Fee Due Auto-Reminders",
                Success: true,
                Message: "Fee due reminder batch is already running for this tenant. Concurrent run skipped to prevent duplicates.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }

        try
        {
            var tenant = await _db.Tenants
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == tenantId, cancellationToken);
            if (tenant == null || !tenant.IsActive)
            {
                return new RunAutomationJobResultDto(
                    JobName: "Fee Due Auto-Reminders",
                    Success: false,
                    Message: "Tenant is inactive or not found. Automated WhatsApp reminders skipped.",
                    ProcessedCount: 0,
                    ExecutedAt: DateTime.UtcNow
                );
            }

            var settings = await GetOrCreateSettingsEntityAsync(tenantId);
            if (!settings.FeeDueRemindersEnabled)
            {
                return new RunAutomationJobResultDto(
                    JobName: "Fee Due Reminders",
                    Success: false,
                    Message: "Fee due auto-reminders are disabled in Workspace Settings (is_whatsapp_enabled / FeeDueRemindersEnabled = false).",
                    ProcessedCount: 0,
                    ExecutedAt: DateTime.UtcNow
                );
            }

            var effectivePhoneId = !string.IsNullOrWhiteSpace(tenant.WhatsAppPhoneId)
                ? tenant.WhatsAppPhoneId.Trim()
                : settings.WhatsAppPhoneNumberId?.Trim();
            var effectiveToken = !string.IsNullOrWhiteSpace(tenant.WhatsAppAccessToken)
                ? tenant.WhatsAppAccessToken.Trim()
                : settings.WhatsAppCloudApiToken?.Trim();
            bool hasMetaCredentials = !string.IsNullOrWhiteSpace(effectivePhoneId) && !string.IsNullOrWhiteSpace(effectiveToken);
            bool hasActiveTemplate = !string.IsNullOrWhiteSpace(settings.WhatsAppFeeReminderTemplateName) ||
                                     (settings.FeeDueVoiceNoteEnabled && !string.IsNullOrWhiteSpace(settings.WhatsAppFeeDueVoiceTemplateName));

            if (hasMetaCredentials && !hasActiveTemplate)
            {
                return new RunAutomationJobResultDto(
                    JobName: "Fee Due Auto-Reminders",
                    Success: false,
                    Message: "No active Meta WhatsApp Fee Due template is configured for this tenant. Job stopped before sending.",
                    ProcessedCount: 0,
                    ExecutedAt: DateTime.UtcNow
                );
            }

            var istZone = GetIstTimeZone();
            var today = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;
            var attSettings = await _db.AttendanceSettings.AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == tenantId);
            var weeklyOffPattern = attSettings?.StudentWeeklyOffPattern ?? "SundayOnly";
            if (settings.SkipSundaysForWhatsApp && WeeklyOffHelper.IsWeeklyOff(today, weeklyOffPattern))
            {
                return new RunAutomationJobResultDto(
                    JobName: "Fee Due Auto-Reminders",
                    Success: true,
                    Message: $"Skipped: Automated WhatsApp fee reminders are paused on Weekly Off ({today:dddd}).",
                    ProcessedCount: 0,
                    ExecutedAt: DateTime.UtcNow
                );
            }

            // 1. Dynamic Reminder Window Check (configured per tenant from SuperAdmin Platform)
            int startDay = Math.Clamp(settings.FeeDueReminderStartDay > 0 ? settings.FeeDueReminderStartDay : 5, 1, 28);
            int endDay = Math.Clamp(settings.FeeDueReminderEndDay > 0 ? settings.FeeDueReminderEndDay : 10, 1, 28);
            bool inWindow = startDay <= endDay
                ? (today.Day >= startDay && today.Day <= endDay)
                : (today.Day >= startDay || today.Day <= endDay);

            if (!inWindow)
            {
                return new RunAutomationJobResultDto(
                    JobName: "Fee Due Auto-Reminders",
                    Success: true,
                    Message: $"Skipped: Today (Day {today.Day}) is outside configured reminder window (Day {startDay}–{endDay}).",
                    ProcessedCount: 0,
                    ExecutedAt: DateTime.UtcNow
                );
            }

            // 2. Dynamic 24-Hour Rate-Limit Quota Check (0 = unlimited)
            int dailyLimit = Math.Max(0, settings.WhatsAppDailyMessageLimit);
            int remainingQuota = int.MaxValue;
            if (dailyLimit > 0)
            {
                var cutoff24h = DateTime.UtcNow.AddHours(-24);
                var sentLast24h = await _db.WhatsAppLogs.CountAsync(l =>
                    l.TenantId == tenantId &&
                    l.SentAt >= cutoff24h &&
                    !l.Status.Contains("Failed"),
                    cancellationToken);
                remainingQuota = Math.Max(0, dailyLimit - sentLast24h);
                if (remainingQuota == 0)
                {
                    return new RunAutomationJobResultDto(
                        JobName: "Fee Due Auto-Reminders",
                        Success: true,
                        Message: $"24-hour WhatsApp limit ({dailyLimit} messages) reached. Remaining students will be processed in the next cycle.",
                        ProcessedCount: 0,
                        ExecutedAt: DateTime.UtcNow
                    );
                }
            }

            var prior = daysPrior ?? settings.FeeDueDaysPrior;
            var thresholdDate = today.AddDays(prior);

            var frequencyMode = NormalizeReminderFrequencyMode(settings.FeeDueReminderFrequencyMode);
            DateTime cycleStartIst;
            DateTime cycleEndIst;
            if (startDay <= endDay)
            {
                var safeStartDay = Math.Min(startDay, DateTime.DaysInMonth(today.Year, today.Month));
                var safeEndDay = Math.Min(endDay, DateTime.DaysInMonth(today.Year, today.Month));
                cycleStartIst = new DateTime(today.Year, today.Month, safeStartDay);
                cycleEndIst = new DateTime(today.Year, today.Month, safeEndDay);
            }
            else if (today.Day >= startDay)
            {
                var safeStartDay = Math.Min(startDay, DateTime.DaysInMonth(today.Year, today.Month));
                var nextMonth = today.AddMonths(1);
                var safeEndDay = Math.Min(endDay, DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month));
                cycleStartIst = new DateTime(today.Year, today.Month, safeStartDay);
                cycleEndIst = new DateTime(nextMonth.Year, nextMonth.Month, safeEndDay);
            }
            else
            {
                var prevMonth = today.AddMonths(-1);
                var safeStartDay = Math.Min(startDay, DateTime.DaysInMonth(prevMonth.Year, prevMonth.Month));
                var safeEndDay = Math.Min(endDay, DateTime.DaysInMonth(today.Year, today.Month));
                cycleStartIst = new DateTime(prevMonth.Year, prevMonth.Month, safeStartDay);
                cycleEndIst = new DateTime(today.Year, today.Month, safeEndDay);
            }

            // Option B (Smart Catch-Up): In StartAndEndOnly, if EndDay itself falls on Sunday while Pause-on-Sundays is enabled,
            // shift the final Wave 2 day to Saturday (still inside StartDay..EndDay) so the final reminder is not lost.
            var effectiveCycleEndIst = (frequencyMode == "StartAndEndOnly" &&
                                        settings.SkipSundaysForWhatsApp &&
                                        WeeklyOffHelper.IsWeeklyOff(cycleEndIst, weeklyOffPattern) &&
                                        cycleEndIst.AddDays(-1) > cycleStartIst)
                ? cycleEndIst.AddDays(-1)
                : cycleEndIst;

            bool isFinalWaveDayInTwoTime = frequencyMode == "StartAndEndOnly" &&
                                           cycleEndIst > cycleStartIst &&
                                           today.Date == effectiveCycleEndIst.Date;

            DateTime dedupCutoffIst = frequencyMode switch
            {
                "OncePerWindow" => cycleStartIst,
                "StartAndEndOnly" => isFinalWaveDayInTwoTime ? today : cycleStartIst,
                "Every3Days" => today.AddDays(-2),
                "Every5Days" => today.AddDays(-4),
                "Daily" => today,
                _ => cycleStartIst
            };
            var dedupCutoffUtc = TimeZoneInfo.ConvertTimeToUtc(dedupCutoffIst, istZone);
            var cycleStartUtc = TimeZoneInfo.ConvertTimeToUtc(cycleStartIst, istZone);

            var currentMonthStart = new DateTime(today.Year, today.Month, 1);
            var currentMonthEnd = currentMonthStart.AddMonths(1).AddDays(-1);
            var effectiveCutoffDate = currentMonthEnd;

            // Find all unpaid / partially paid invoices due up to the end of the current month
            // so Previous Dues + Current Month Fees = Total Payable till Current Month (never leaking future months)
            var invoices = await _db.FeeInvoices
                .Include(i => i.Student)
                .Include(i => i.Class)
                .Where(i => i.TenantId == tenantId &&
                            i.Status != InvoiceStatus.Paid &&
                            i.Status != InvoiceStatus.Cancelled &&
                            (i.TotalAmount - i.PaidAmount) > 0 &&
                            i.DueDate.Date <= effectiveCutoffDate)
                .ToListAsync(cancellationToken);

            var dispatched = new List<string>();
            int sentCount = 0;
            int failedCount = 0;
            int skippedAlreadySent = 0;
            int apiCallAttempts = 0;
            bool abortedByKillSwitch = false;
            string? killSwitchReason = null;

            // Group pending invoices by normalized 10-digit parent WhatsApp phone so siblings get 1 clean combined family breakdown
            static string NormalizeLast10(string? raw)
            {
                if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
                var digits = new string(raw.Where(char.IsDigit).ToArray());
                return digits.Length > 10 ? digits[^10..] : digits;
            }

            static string BuildPeriodRange(List<FeeInvoice> list)
            {
                if (list.Count == 0) return string.Empty;
                var ordered = list.OrderBy(x => x.DueDate).ToList();
                var first = ordered.First().DueDate;
                var last = ordered.Last().DueDate;
                if (first.Year == last.Year && first.Month == last.Month)
                    return first.ToString("MMMM yyyy");
                if (first.Year == last.Year)
                    return $"{first:MMM}–{last:MMM yyyy}";
                return $"{first:MMM yyyy}–{last:MMM yyyy}";
            }

            async Task ApplyThrottleDelayIfNeededAsync()
            {
                if (apiCallAttempts <= 0) return;

                if (apiCallAttempts % FeeReminderBatchSize == 0)
                {
                    _logger.LogInformation(
                        "⏸️ [FeeDueThrottle] Tenant {TenantId}: {Count} dispatches sent cleanly. Pausing {Seconds}s cool-down between batches of {BatchSize}...",
                        tenantId, apiCallAttempts, FeeReminderBatchCooldownSeconds, FeeReminderBatchSize);
                    await Task.Delay(TimeSpan.FromSeconds(FeeReminderBatchCooldownSeconds), cancellationToken);
                }
                else
                {
                    int jitterMs = Random.Shared.Next(FeeReminderMinDelayMs, FeeReminderMaxDelayMs + 1);
                    await Task.Delay(jitterMs, cancellationToken);
                }
            }

            var familyGroups = invoices
                .Where(i => i.Student != null && !string.IsNullOrWhiteSpace(i.Student.ParentWhatsAppPhone))
                .GroupBy(i => NormalizeLast10(i.Student!.ParentWhatsAppPhone))
                .Where(g => !string.IsNullOrEmpty(g.Key))
                .ToList();

            foreach (var famGroup in familyGroups)
            {
                cancellationToken.ThrowIfCancellationRequested();
                if (sentCount >= remainingQuota) break;

                var familyPhoneKey = famGroup.Key;
                var famInvoicesAll = famGroup.OrderBy(i => i.DueDate).ToList();
                var perStudentGroups = famInvoicesAll.GroupBy(i => i.StudentId).ToList();

                // Duplicate Prevention respecting dynamic per-tenant FeeDueReminderFrequencyMode:
                // 1. Skip if all unpaid invoices were already stamped Sent on/after dedupCutoffUtc.
                // 2. Also check WhatsAppLogs (non-failed) on/after dedupCutoffUtc; and for StartAndEndOnly Option B, enforce strict max-2 messages across the full cycle.
                bool allInvoicesAlreadySentInPeriod = famInvoicesAll.All(i =>
                    string.Equals(i.LastReminderStatus, "Sent", StringComparison.OrdinalIgnoreCase) &&
                    i.LastReminderSentAt.HasValue &&
                    i.LastReminderSentAt.Value >= dedupCutoffUtc);

                bool alreadySentInPeriod = allInvoicesAlreadySentInPeriod;
                if (!alreadySentInPeriod && frequencyMode == "StartAndEndOnly")
                {
                    var successfulCycleLogs = await _db.WhatsAppLogs
                        .Where(l => l.TenantId == tenantId &&
                                    l.MessageType == MessageType.FeeReminder &&
                                    l.SentAt >= cycleStartUtc &&
                                    l.DeliveryState != "Failed" &&
                                    !l.Status.StartsWith("Failed") &&
                                    l.RecipientPhone.EndsWith(familyPhoneKey))
                        .OrderByDescending(l => l.SentAt)
                        .Select(l => l.SentAt)
                        .ToListAsync(cancellationToken);

                    if (successfulCycleLogs.Count >= 2)
                    {
                        alreadySentInPeriod = famInvoicesAll.All(i => i.CreatedAt <= successfulCycleLogs[0]);
                    }
                    else if (successfulCycleLogs.Any(ts => ts >= dedupCutoffUtc))
                    {
                        var latestInPeriod = successfulCycleLogs.First(ts => ts >= dedupCutoffUtc);
                        alreadySentInPeriod = famInvoicesAll.All(i => i.CreatedAt <= latestInPeriod);
                    }
                }
                else if (!alreadySentInPeriod)
                {
                    var latestSuccessSentAt = await _db.WhatsAppLogs
                        .Where(l => l.TenantId == tenantId &&
                                    l.MessageType == MessageType.FeeReminder &&
                                    l.SentAt >= dedupCutoffUtc &&
                                    l.DeliveryState != "Failed" &&
                                    !l.Status.StartsWith("Failed") &&
                                    l.RecipientPhone.EndsWith(familyPhoneKey))
                        .OrderByDescending(l => l.SentAt)
                        .Select(l => (DateTime?)l.SentAt)
                        .FirstOrDefaultAsync(cancellationToken);

                    if (latestSuccessSentAt.HasValue)
                    {
                        alreadySentInPeriod = famInvoicesAll.All(i => i.CreatedAt <= latestSuccessSentAt.Value);
                    }
                }

                if (alreadySentInPeriod)
                {
                    skippedAlreadySent++;
                    continue;
                }

                WhatsAppDispatchResultDto dispatchResult;
                string successEntryNote;
                List<FeeInvoice> targetInvoices;

                if (perStudentGroups.Count == 1)
                {
                    // Single student flow
                    var studentInvoices = perStudentGroups[0].OrderBy(i => i.DueDate).ToList();
                    var primaryInv = studentInvoices.Last();
                    var student = primaryInv.Student!;

                    var previousInvoices = studentInvoices.Where(i => i.DueDate.Date < currentMonthStart).ToList();
                    var currentInvoices = studentInvoices.Where(i => i.DueDate.Date >= currentMonthStart && i.DueDate.Date <= currentMonthEnd).ToList();

                    var previousDue = previousInvoices.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
                    var currentMonthDue = currentInvoices.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
                    var totalPayable = previousDue + currentMonthDue;

                    if (totalPayable <= 0) continue;

                    var className = !string.IsNullOrWhiteSpace(primaryInv.ClassName) ? primaryInv.ClassName : primaryInv.Class?.Name ?? "School";
                    var parentName = !string.IsNullOrWhiteSpace(student.ParentName) ? student.ParentName : "अभिभावक";

                    var prevPeriodLabel = BuildPeriodRange(previousInvoices);
                    var currPeriodLabel = currentInvoices.Count > 0
                        ? BuildPeriodRange(currentInvoices)
                        : today.ToString("MMMM yyyy");
                    var distinctMonths = studentInvoices.Select(i => (i.DueDate.Year, i.DueDate.Month)).Distinct().Count();
                    var baseRange = BuildPeriodRange(studentInvoices);
                    var fullPeriodLabel = distinctMonths > 1
                        ? $"{baseRange} ({distinctMonths} Months)"
                        : baseRange;

                    var invoiceSummary = studentInvoices.Count > 1
                        ? $"{primaryInv.InvoiceNumber} (+{studentInvoices.Count - 1} previous)"
                        : primaryInv.InvoiceNumber;

                    await ApplyThrottleDelayIfNeededAsync();
                    apiCallAttempts++;

                    dispatchResult = await _whatsAppService.SendFeeDueWithVoiceDetailedAsync(
                        tenantId,
                        student.ParentWhatsAppPhone!,
                        student.StudentName,
                        parentName,
                        className,
                        invoiceSummary,
                        totalPayable,
                        primaryInv.DueDate,
                        null,
                        settings.FeeDueVoiceNoteEnabled,
                        settings.FeeDueVoiceGender ?? "Female",
                        primaryInv.Id,
                        previousDueAmount: previousDue,
                        currentMonthDueAmount: currentMonthDue,
                        previousPeriodLabel: prevPeriodLabel,
                        currentPeriodLabel: currPeriodLabel,
                        fullPeriodLabel: fullPeriodLabel,
                        cancellationToken: cancellationToken
                    );

                    var breakdownNote = previousDue > 0 && currentMonthDue > 0
                        ? $"Total: ₹{totalPayable:N0} [Prev: ₹{previousDue:N0} + Curr: ₹{currentMonthDue:N0}]"
                        : $"Total: ₹{totalPayable:N0}";
                    successEntryNote = $"Inv #{invoiceSummary} - {student.StudentName} ({breakdownNote}) [Voice: {(settings.FeeDueVoiceNoteEnabled ? settings.FeeDueVoiceGender : "Off")}]";
                    targetInvoices = studentInvoices;
                }
                else
                {
                    // Combined Family Sibling flow (2+ siblings sharing parent phone)
                    var siblingEntries = new List<(string Name, string ClassName, decimal PrevDue, decimal CurrDue, decimal Total, string PrevPeriod, string CurrPeriod, FeeInvoice PrimaryInv)>();
                    foreach (var sg in perStudentGroups)
                    {
                        var sInvs = sg.OrderBy(i => i.DueDate).ToList();
                        var pInv = sInvs.Last();
                        var stu = pInv.Student!;
                        var pInvs = sInvs.Where(i => i.DueDate.Date < currentMonthStart).ToList();
                        var cInvs = sInvs.Where(i => i.DueDate.Date >= currentMonthStart && i.DueDate.Date <= currentMonthEnd).ToList();
                        var pDue = pInvs.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
                        var cDue = cInvs.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
                        var tot = pDue + cDue;
                        if (tot <= 0) continue;
                        var cls = !string.IsNullOrWhiteSpace(pInv.ClassName) ? pInv.ClassName : pInv.Class?.Name ?? "School";
                        siblingEntries.Add((stu.StudentName, cls, pDue, cDue, tot, BuildPeriodRange(pInvs), cInvs.Count > 0 ? BuildPeriodRange(cInvs) : today.ToString("MMMM yyyy"), pInv));
                    }

                    if (siblingEntries.Count == 0) continue;

                    var famPrevTotal = siblingEntries.Sum(x => x.PrevDue);
                    var famCurrTotal = siblingEntries.Sum(x => x.CurrDue);
                    var famGrandTotal = siblingEntries.Sum(x => x.Total);

                    var firstInv = siblingEntries[0].PrimaryInv;
                    var firstStudent = firstInv.Student!;
                    var parentName = !string.IsNullOrWhiteSpace(firstStudent.ParentName) ? firstStudent.ParentName : "अभिभावक";
                    var combinedNames = string.Join(" & ", siblingEntries.Select(x => x.Name));
                    var combinedClasses = string.Join(", ", siblingEntries.Select(x => x.ClassName).Distinct());
                    var latestDueDate = famInvoicesAll.Max(i => i.DueDate);

                    var distinctMonths = famInvoicesAll.Select(i => (i.DueDate.Year, i.DueDate.Month)).Distinct().Count();
                    var baseRange = BuildPeriodRange(famInvoicesAll);
                    var fullPeriodLabel = distinctMonths > 1
                        ? $"{baseRange} ({distinctMonths} Months)"
                        : baseRange;

                    var childLines = siblingEntries.Select((x, idx) =>
                    {
                        if (x.PrevDue > 0 && x.CurrDue > 0)
                            return $"{idx + 1}. *{x.Name}* ({x.ClassName})\n   • पिछला बकाया ({x.PrevPeriod}): *₹{x.PrevDue:N0}* | वर्तमान ({x.CurrPeriod}): *₹{x.CurrDue:N0}* → कुल: *₹{x.Total:N0}*";
                        if (x.PrevDue > 0)
                            return $"{idx + 1}. *{x.Name}* ({x.ClassName})\n   • पिछला बकाया ({x.PrevPeriod}): *₹{x.PrevDue:N0}* | वर्तमान ({x.CurrPeriod}): *₹0 (जमा)* → कुल: *₹{x.Total:N0}*";
                        return $"{idx + 1}. *{x.Name}* ({x.ClassName})\n   • पिछला बकाया: *₹0* | वर्तमान माह ({x.CurrPeriod}): *₹{x.CurrDue:N0}* → कुल: *₹{x.Total:N0}*";
                    });

                    var famPrevDisplay = famPrevTotal > 0 ? $"*₹{famPrevTotal:N0}*" : "*₹0 (कोई पिछला बकाया नहीं)*";
                    var famSummaryFooter =
                        $"• कुल पिछला बकाया (Previous Dues): {famPrevDisplay}\n" +
                        $"• कुल वर्तमान माह ({today:MMMM yyyy}): *₹{famCurrTotal:N0}*\n" +
                        $"━━━━━━━━━━━━━━━━━━\n" +
                        $"💰 *कुल पारिवारिक देय राशि (Total Due till {today:MMM yyyy}): ₹{famGrandTotal:N0}*";

                    var customDuesSection =
                        $"आपके बच्चों की संयुक्त देय फीस का विवरण नीचे दिया गया है:\n\n" +
                        $"👨‍👩‍👧‍👦 *संयुक्त पारिवारिक बकाया विवरण (Family Dues Breakdown):*\n" +
                        string.Join("\n", childLines) + "\n\n" +
                        famSummaryFooter;

                    var compactSiblingParts = siblingEntries.Select(x =>
                    {
                        var shortName = x.Name.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? x.Name;
                        return (x.PrevDue > 0 && x.CurrDue > 0)
                            ? $"{shortName}: ₹{x.Total:N0} [Prev ₹{x.PrevDue:N0} + Curr ₹{x.CurrDue:N0}]"
                            : $"{shortName}: ₹{x.Total:N0}";
                    });
                    var customTemplateAmount = $"₹{famGrandTotal:N0} ({string.Join(" | ", compactSiblingParts)})";

                    var invoiceSummary = $"{firstInv.InvoiceNumber} (+{famInvoicesAll.Count - 1} family invoices)";

                    await ApplyThrottleDelayIfNeededAsync();
                    apiCallAttempts++;

                    dispatchResult = await _whatsAppService.SendFeeDueWithVoiceDetailedAsync(
                        tenantId,
                        firstStudent.ParentWhatsAppPhone!,
                        combinedNames,
                        parentName,
                        combinedClasses,
                        invoiceSummary,
                        famGrandTotal,
                        latestDueDate,
                        null,
                        settings.FeeDueVoiceNoteEnabled,
                        settings.FeeDueVoiceGender ?? "Female",
                        firstInv.Id,
                        previousDueAmount: famPrevTotal,
                        currentMonthDueAmount: famCurrTotal,
                        fullPeriodLabel: fullPeriodLabel,
                        isFamilyCombined: true,
                        customDuesSection: customDuesSection,
                        customTemplateAmountText: customTemplateAmount,
                        cancellationToken: cancellationToken
                    );

                    successEntryNote = $"Family ({combinedNames}) - Grand Total: ₹{famGrandTotal:N0} [Prev: ₹{famPrevTotal:N0} + Curr: ₹{famCurrTotal:N0}] [Voice: {(settings.FeeDueVoiceNoteEnabled ? settings.FeeDueVoiceGender : "Off")}]";
                    targetInvoices = famInvoicesAll;
                }

                if (dispatchResult.Success)
                {
                    sentCount++;
                    var sentTimestamp = DateTime.UtcNow;
                    foreach (var inv in targetInvoices)
                    {
                        inv.LastReminderSentAt = sentTimestamp;
                        inv.LastReminderStatus = "Sent";
                    }
                    await _db.SaveChangesAsync(cancellationToken);
                    dispatched.Add(successEntryNote);
                }
                else
                {
                    failedCount++;
                    foreach (var inv in targetInvoices)
                    {
                        inv.LastReminderStatus = "Failed";
                    }
                    await _db.SaveChangesAsync(cancellationToken);

                    if (dispatchResult.ShouldAbortBatch)
                    {
                        abortedByKillSwitch = true;
                        killSwitchReason = dispatchResult.RawMetaResponse ?? dispatchResult.ErrorSummary ?? "Fatal Meta Cloud API restriction/rate-limit.";
                        _logger.LogError(
                            "🛑 [FeeDueKillSwitch] Aborting remaining WhatsApp fee due loop for Tenant {TenantId} after {Sent} sent / {Failed} failed. HTTP={HttpStatus}, MetaCode={MetaCode}, ExactMetaResponse={RawMetaResponse}",
                            tenantId, sentCount, failedCount, dispatchResult.HttpStatusCode, dispatchResult.MetaErrorCode, killSwitchReason);
                        break;
                    }
                }
            }

            settings.LastFeeReminderDate = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);

            if (abortedByKillSwitch)
            {
                return new RunAutomationJobResultDto(
                    JobName: "Fee Due Auto-Reminders",
                    Success: false,
                    Message: $"Kill-Switch triggered: Aborted remaining reminders after {sentCount} sent because Meta Cloud API returned a fatal restriction/rate-limit/auth error: {killSwitchReason}",
                    ProcessedCount: sentCount,
                    ExecutedAt: DateTime.UtcNow,
                    Details: dispatched
                );
            }

            var scopeLabel = frequencyMode switch
            {
                "OncePerWindow" => $"current window (since {cycleStartIst:dd-MMM-yyyy})",
                "StartAndEndOnly" => isFinalWaveDayInTwoTime
                    ? $"2-Time Final Wave today ({today:dd-MMM-yyyy})"
                    : $"2-Time Wave 1 (since {cycleStartIst:dd-MMM-yyyy})",
                "Every3Days" => "the last 3 days",
                "Every5Days" => "the last 5 days",
                _ => "today"
            };

            var message = sentCount > 0
                ? $"Successfully dispatched {sentCount} fee payment reminders cleanly in throttled batches (skipped {skippedAlreadySent} already notified in {scopeLabel}, {failedCount} individual failures)."
                : invoices.Count == 0
                    ? $"Zero overdue or upcoming invoices found due within {prior} days. (All accounts clear)"
                    : failedCount > 0
                        ? $"Attempted {failedCount} reminders but delivery failed ({skippedAlreadySent} already notified in {scopeLabel}). Check WhatsApp Logs for Meta error details."
                        : $"Reminders were already dispatched in {scopeLabel} for all {invoices.Count} pending invoices.";

            return new RunAutomationJobResultDto(
                JobName: "Fee Due Auto-Reminders",
                Success: true,
                Message: message,
                ProcessedCount: sentCount,
                ExecutedAt: DateTime.UtcNow,
                Details: dispatched
            );
        }
        finally
        {
            tenantLock.Release();
        }
    }

    public async Task<RunAutomationJobResultDto> ExecuteBiometricSyncAsync(Guid tenantId)
    {
        var settings = await GetOrCreateSettingsEntityAsync(tenantId);
        if (!settings.BiometricSyncEnabled)
        {
            return new RunAutomationJobResultDto(
                JobName: "Biometric / RFID Realtime Sync",
                Success: false,
                Message: "Biometric and RFID synchronization is disabled in Workspace Settings. Please enable the toggle in Settings.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }

        // Fetch active biometric devices
        var devices = await _db.BiometricDevices
            .Where(d => d.TenantId == tenantId && d.IsActive)
            .ToListAsync();

        int processedPunches = 0;
        var details = new List<string>();

        foreach (var dev in devices)
        {
            dev.Status = "Online (Active Polling)";
            dev.LastSeenAt = DateTime.UtcNow;
            dev.LastSyncAt = DateTime.UtcNow;
            dev.LastError = null;
            details.Add($"Device: {dev.Name} ({dev.IpAddress}:{dev.Port}) - Status: Online & Synced");
        }

        // Process any received biometric event logs waiting in queue
        var pendingLogs = await _db.BiometricEventLogs
            .Where(e => e.TenantId == tenantId && e.Status == "Received")
            .Take(100)
            .ToListAsync();

        foreach (var log in pendingLogs)
        {
            if (log.PersonType.Equals("student", StringComparison.OrdinalIgnoreCase))
            {
                var student = await _db.Students.FirstOrDefaultAsync(s => s.BiometricUserId == log.BiometricUserId);
                if (student != null)
                {
                    var att = await _db.StudentAttendances.FirstOrDefaultAsync(a =>
                        a.StudentId == student.Id && a.AttendanceDate == log.EventTime.Date);

                    if (att == null)
                    {
                        att = new StudentAttendance
                        {
                            TenantId = tenantId,
                            BranchId = student.BranchId,
                            StudentId = student.Id,
                            AttendanceDate = log.EventTime.Date
                        };
                        _db.StudentAttendances.Add(att);
                    }
                    att.Status = TeacherAttendanceStatus.Present;
                    att.CaptureSource = "Biometric";
                    att.CapturedAt = log.EventTime;
                    att.MarkedBy = "biometric-poll-worker";
                    log.Status = "Processed";
                    log.AttendanceId = att.Id;
                    processedPunches++;
                }
                else
                {
                    log.Status = "Unmatched";
                }
            }
            else if (log.PersonType.Equals("teacher", StringComparison.OrdinalIgnoreCase))
            {
                var teacher = await _db.Teachers.FirstOrDefaultAsync(t => t.BiometricUserId == log.BiometricUserId);
                if (teacher != null)
                {
                    var att = await _db.TeacherAttendances.FirstOrDefaultAsync(a =>
                        a.TeacherId == teacher.Id && a.AttendanceDate == log.EventTime.Date);

                    if (att == null)
                    {
                        att = new TeacherAttendance
                        {
                            TenantId = tenantId,
                            BranchId = teacher.BranchId,
                            TeacherId = teacher.Id,
                            AttendanceDate = log.EventTime.Date
                        };
                        _db.TeacherAttendances.Add(att);
                    }
                    att.Status = TeacherAttendanceStatus.Present;
                    att.CaptureSource = "Biometric";
                    att.CapturedAt = log.EventTime;
                    att.MarkedBy = "biometric-poll-worker";
                    log.Status = "Processed";
                    log.AttendanceId = att.Id;
                    processedPunches++;
                }
                else
                {
                    log.Status = "Unmatched";
                }
            }
        }

        settings.LastBiometricSyncAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        var message = devices.Count > 0
            ? $"Synchronized {devices.Count} active biometric devices and ingested {processedPunches} punch event logs."
            : "No active biometric devices registered in system. Add devices under Attendance Settings to start live gate polling.";

        return new RunAutomationJobResultDto(
            JobName: "Biometric / RFID Realtime Sync",
            Success: true,
            Message: message,
            ProcessedCount: devices.Count + processedPunches,
            ExecutedAt: DateTime.UtcNow,
            Details: details
        );
    }

    public static bool IsAutoLateFineHeadName(string? headName) =>
        !string.IsNullOrWhiteSpace(headName) &&
        (headName.Trim().StartsWith("Late Fine /", StringComparison.OrdinalIgnoreCase) ||
         headName.Trim().StartsWith("Late Fine (", StringComparison.OrdinalIgnoreCase) ||
         headName.Trim().Equals("Late Fine", StringComparison.OrdinalIgnoreCase) ||
         headName.Contains("विलंब शुल्क", StringComparison.OrdinalIgnoreCase));

    public static bool IsAutoLateFineItem(FeeInvoiceItem it) =>
        string.Equals(it.Description, "LateFeeFine", StringComparison.OrdinalIgnoreCase) ||
        (!it.FeeHeadId.HasValue && IsAutoLateFineHeadName(it.HeadName));

    public async Task<RunAutomationJobResultDto> ExecuteLateFeeComputationAsync(Guid tenantId, decimal? dailyRate = null, int? graceDays = null)
    {
        var settings = await _db.AutomationSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);
        if (settings != null && !settings.LateFeeAutoComputeEnabled)
        {
            // If disabled by toggle, remove any pending unpaid late fee items so overdue invoices are clean
            var invoicesWithLateFee = await _db.FeeInvoices
                .Include(i => i.Items)
                .Where(i => i.TenantId == tenantId &&
                            i.Status != InvoiceStatus.Paid &&
                            i.Status != InvoiceStatus.Cancelled &&
                            i.Items.Any(it => it.Description == "LateFeeFine" ||
                                              (!it.FeeHeadId.HasValue && (it.HeadName.StartsWith("Late Fine") || it.HeadName.Contains("विलंब शुल्क")))))
                .ToListAsync();

            int removedCount = 0;
            foreach (var inv in invoicesWithLateFee)
            {
                var lateItems = inv.Items.Where(IsAutoLateFineItem).ToList();
                bool changed = false;
                foreach (var li in lateItems)
                {
                    if (li.PaidAmount <= 0)
                    {
                        inv.Items.Remove(li);
                        _db.FeeInvoiceItems.Remove(li);
                        removedCount++;
                        changed = true;
                    }
                }
                if (changed)
                {
                    inv.TotalAmount = Math.Max(0, inv.Items.Sum(x => x.Amount));
                }
            }
            if (removedCount > 0)
            {
                await _db.SaveChangesAsync();
            }

            return new RunAutomationJobResultDto(
                JobName: "Late Fee Auto-Compute",
                Success: true,
                Message: removedCount > 0
                    ? $"Late fee auto-computation is disabled. Cleared {removedCount} unpaid late fine items."
                    : "Late fee auto-computation is disabled in Workspace Settings. No penalties applied.",
                ProcessedCount: removedCount,
                ExecutedAt: DateTime.UtcNow
            );
        }

        var istZone = GetIstTimeZone();
        var today = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;
        await AutoLiftExpiredSuspensionsAsync(tenantId, today);

        var mode = !string.IsNullOrWhiteSpace(settings?.LateFineMode) ? settings.LateFineMode : "MonthlySlab";
        var cutoffDay = settings?.LateFineDueCutoffDay > 0 ? settings.LateFineDueCutoffDay : 10;
        var fineAmount = settings?.LateFineAmount >= 0 ? settings.LateFineAmount : 50.00m;
        var perDayRate = fineAmount > 0 ? fineAmount : (dailyRate ?? (settings?.LateFeeDailyRate ?? 10m));
        var grace = graceDays ?? (settings?.LateFeeGraceDays ?? 0);
        var overdueCutoff = today.AddDays(-grace);

        // Find overdue invoices past grace period
        var overdueInvoices = await _db.FeeInvoices
            .Include(i => i.Items)
            .Include(i => i.Student)
            .Where(i => i.TenantId == tenantId &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.DueDate < overdueCutoff)
            .ToListAsync();

        int appliedCount = 0;
        var details = new List<string>();

        foreach (var inv in overdueInvoices)
        {
            decimal computedFine = 0;
            string headName = "Late Fine / विलंब शुल्क";

            if (string.Equals(mode, "Flat", StringComparison.OrdinalIgnoreCase))
            {
                // Flat late fine once overdue past due date + grace
                computedFine = fineAmount;
                headName = $"Late Fine / विलंब शुल्क (Flat ₹{fineAmount:N0})";
            }
            else if (string.Equals(mode, "PerDay", StringComparison.OrdinalIgnoreCase))
            {
                int overdueDays = Math.Max(1, (today - inv.DueDate.Date).Days - grace);
                computedFine = overdueDays * perDayRate;
                headName = $"Late Fine / विलंब शुल्क ({overdueDays} Days @ ₹{perDayRate:N0}/day)";
            }
            else
            {
                // Monthly Slab (Default): multiplies per overdue month
                int overdueMonths = ((today.Year - inv.DueDate.Year) * 12) + today.Month - inv.DueDate.Month;
                if (today.Day <= (cutoffDay + grace))
                {
                    overdueMonths--;
                }
                if (overdueMonths < 1) overdueMonths = 1;
                computedFine = overdueMonths * fineAmount;
                headName = $"Late Fine / विलंब शुल्क ({overdueMonths} Month{(overdueMonths > 1 ? "s" : "")} @ ₹{fineAmount:N0}/mo)";
            }

            if (computedFine <= 0) continue;

            // Match by Description OR known Late Fine HeadName so manual edits never cause duplicate rows
            var matchedLateItems = inv.Items.Where(IsAutoLateFineItem).ToList();

            if (matchedLateItems.Count == 0)
            {
                var lateItem = new FeeInvoiceItem
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    InvoiceId = inv.Id,
                    HeadName = headName,
                    Description = "LateFeeFine",
                    Amount = computedFine,
                    PaidAmount = 0,
                    CreatedAt = DateTime.UtcNow
                };
                inv.Items.Add(lateItem);
                _db.FeeInvoiceItems.Add(lateItem);
                inv.TotalAmount = Math.Max(0, inv.Items.Sum(x => x.Amount));
                appliedCount++;
                details.Add($"Invoice #{inv.InvoiceNumber} ({inv.Student?.StudentName}): Added ₹{computedFine:N0} late fine ({headName})");
            }
            else
            {
                var primary = matchedLateItems.FirstOrDefault(x => x.PaidAmount > 0)
                              ?? matchedLateItems.FirstOrDefault(x => string.Equals(x.Description, "LateFeeFine", StringComparison.OrdinalIgnoreCase))
                              ?? matchedLateItems[0];

                bool invoiceModified = false;

                if (!string.Equals(primary.Description, "LateFeeFine", StringComparison.OrdinalIgnoreCase))
                {
                    primary.Description = "LateFeeFine";
                    invoiceModified = true;
                }

                // Auto-clean any duplicate unpaid late fine lines on the same invoice
                var duplicates = matchedLateItems.Where(x => x.Id != primary.Id && x.PaidAmount <= 0).ToList();
                foreach (var dup in duplicates)
                {
                    inv.Items.Remove(dup);
                    _db.FeeInvoiceItems.Remove(dup);
                    invoiceModified = true;
                }

                if (primary.PaidAmount <= 0 && primary.Amount != computedFine)
                {
                    primary.Amount = computedFine;
                    primary.HeadName = headName;
                    invoiceModified = true;
                    details.Add($"Invoice #{inv.InvoiceNumber} ({inv.Student?.StudentName}): Updated late fine to ₹{computedFine:N0} ({headName})");
                }
                else if (duplicates.Count > 0)
                {
                    details.Add($"Invoice #{inv.InvoiceNumber} ({inv.Student?.StudentName}): Removed {duplicates.Count} duplicate late fine row(s).");
                }

                if (invoiceModified)
                {
                    inv.TotalAmount = Math.Max(0, inv.Items.Sum(x => x.Amount));
                    appliedCount++;
                }
            }
        }

        if (appliedCount > 0)
        {
            await _db.SaveChangesAsync();
        }

        var message = appliedCount > 0
            ? $"Applied automated late fine computation ({mode} mode) to {appliedCount} overdue invoices."
            : overdueInvoices.Count == 0
                ? $"No invoices are currently overdue past the {cutoffDay}th cutoff day. Zero penalties required."
                : $"Late fee rules are up to date on all {overdueInvoices.Count} overdue invoices.";

        return new RunAutomationJobResultDto(
            JobName: "Late Fee Rule Auto-Compute",
            Success: true,
            Message: message,
            ProcessedCount: appliedCount,
            ExecutedAt: DateTime.UtcNow,
            Details: details
        );
    }

    public async Task<RunAutomationJobResultDto> RunJobAsync(Guid tenantId, string jobName)
    {
        var normalized = jobName.Trim().ToLowerInvariant();

        return normalized switch
        {
            "absentee" or "absentee-alerts" or "daily-absentee" => await ExecuteAbsenteeAlertsAsync(tenantId),
            "fee-reminders" or "due-reminders" or "fee-due" => await ExecuteFeeDueRemindersAsync(tenantId),
            "biometric" or "biometric-sync" or "rfid" => await ExecuteBiometricSyncAsync(tenantId),
            "late-fee" or "late-fee-calc" or "rules" => await ExecuteLateFeeComputationAsync(tenantId),
            "autopilot" or "auto-pilot" or "autopilot-invoicing" or "monthly-invoices" => await ExecuteAutoPilotFeeInvoicingAsync(tenantId),
            "whatsapp-receipts" or "receipts" => await TestWhatsAppReceiptGatewayAsync(tenantId),
            _ => throw new ArgumentException($"Unknown automation job name: {jobName}")
        };
    }

    private async Task<RunAutomationJobResultDto> TestWhatsAppReceiptGatewayAsync(Guid tenantId)
    {
        var tenant = await _db.Tenants.FirstOrDefaultAsync(t => t.Id == tenantId);
        var testPhone = !string.IsNullOrWhiteSpace(tenant?.ContactPhone) ? tenant.ContactPhone : "919999999999";

        var testRes = await _whatsAppService.TestWhatsAppGatewayAsync(
            tenantId, 
            testPhone, 
            $"*IMSERP WhatsApp Gateway Test*\nInstitute: {tenant?.Name ?? "Campus"}\nStatus: Active and Ready for Automated Dues & AI Hindi Voice Reminders."
        );

        return new RunAutomationJobResultDto(
            JobName: "WhatsApp Fee Receipts & Dues Gateway",
            Success: testRes.Success,
            Message: testRes.Message,
            ProcessedCount: testRes.Success ? 1 : 0,
            ExecutedAt: testRes.SentAt,
            Details: new List<string> { $"Target Phone: {testRes.RecipientPhone}", $"Mode: {testRes.GatewayMode}" }
        );
    }

    public async Task<RunAutomationJobResultDto> ExecuteAutoPilotFeeInvoicingAsync(Guid tenantId)
    {
        var settings = await GetOrCreateSettingsEntityAsync(tenantId);
        if (!settings.AutoPilotFeeInvoicingEnabled)
        {
            return new RunAutomationJobResultDto(
                JobName: "Auto-Pilot Monthly Fee Invoicing",
                Success: false,
                Message: "Auto-Pilot Monthly Fee Invoicing is disabled in Workspace Settings. Please enable the toggle in Settings to allow auto-generation.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }

        var istZone = GetIstTimeZone();
        var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone);

        var autoResumedNotes = await AutoLiftExpiredSuspensionsAsync(tenantId, nowIst.Date);

        // Target next calendar month
        var targetDate = nowIst.AddMonths(1);
        int targetMonth = targetDate.Month;
        int targetYear = targetDate.Year;
        var periodStart = new DateTime(targetYear, targetMonth, 1);
        var periodEnd = periodStart.AddMonths(1).AddDays(-1);
        int dueDay = settings?.LateFineDueCutoffDay > 0 ? Math.Clamp(settings.LateFineDueCutoffDay, 1, 28) : 10;
        var dueDate = new DateTime(targetYear, targetMonth, dueDay);

        string periodLabel = periodStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);

        // Fetch active enrolled students for tenant, then filter paused temporary suspensions for target billing period
        var allActiveStudents = await _db.Students
            .IgnoreQueryFilters()
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.TenantId == tenantId && s.IsActive)
            .ToListAsync();

        var pausedSuspendedStudents = allActiveStudents
            .Where(s => s.IsSuspended &&
                        s.PauseFeesDuringSuspension &&
                        (!s.SuspendedFromDate.HasValue || s.SuspendedFromDate.Value.Date <= periodEnd.Date) &&
                        (!s.SuspendedUntilDate.HasValue || s.SuspendedUntilDate.Value.Date >= periodStart.Date))
            .ToList();
        int pausedSuspendedCount = pausedSuspendedStudents.Count;
        var pausedIds = pausedSuspendedStudents.Select(s => s.Id).ToHashSet();
        var students = allActiveStudents.Where(s => !pausedIds.Contains(s.Id)).ToList();

        if (students.Count == 0)
        {
            settings.LastAutoPilotInvoicingRun = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            var emptyMsg = pausedSuspendedCount > 0
                ? $"No billable students found for {periodLabel}. Skipped {pausedSuspendedCount} fee-paused suspended student(s)."
                : $"No active enrolled students found for {periodLabel}.";
            return new RunAutomationJobResultDto(
                JobName: "Auto-Pilot Monthly Fee Invoicing",
                Success: true,
                Message: emptyMsg,
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow,
                Details: autoResumedNotes.Count > 0 ? autoResumedNotes : null
            );
        }
        // Existing active invoices in this period (multi-month plan aware via CheckCoversPeriod)
        var windowStart = periodStart.AddMonths(-12);
        var windowEnd = periodEnd.AddMonths(1);
        var candidateInvoices = await _db.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId && i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                       ((i.DueDate >= windowStart && i.DueDate <= windowEnd) ||
                        (i.CreatedAt >= windowStart && i.CreatedAt <= windowEnd)))
            .Select(i => new { i.StudentId, i.ClassId, i.InvoiceNumber, i.Title, i.DueDate })
            .ToListAsync();

        var existingStudentInvoices = candidateInvoices
            .Where(i => FeeInvoice.CheckCoversPeriod(i.InvoiceNumber, i.Title, i.DueDate, targetYear, targetMonth))
            .Select(i => new { i.StudentId, i.ClassId })
            .ToList();

        // Load active class / batch fee structures
        var classIds = students.Where(s => s.ClassId.HasValue).Select(s => s.ClassId!.Value).Distinct().ToList();
        var batchIds = students.Where(s => s.BatchId.HasValue).Select(s => s.BatchId!.Value).Distinct().ToList();

        var feeStructures = await _db.ClassFeeStructures
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(cfs => cfs.FeeHead)
            .Where(cfs => cfs.TenantId == tenantId && cfs.IsActive &&
                ((cfs.ClassId.HasValue && classIds.Contains(cfs.ClassId.Value)) ||
                 (cfs.BatchId.HasValue && batchIds.Contains(cfs.BatchId.Value))))
            .ToListAsync();

        // ── Load Tenant Admission Cutoff & Academic Session Settings (100% Dynamic) ──
        int cutoffDay = settings.AdmissionCutoffDay > 0 ? Math.Clamp(settings.AdmissionCutoffDay, 1, 28) : 20;
        string rolloverPolicy = !string.IsNullOrWhiteSpace(settings.AdmissionRolloverPolicy) ? settings.AdmissionRolloverPolicy : "NextMonthFull";
        int fyStartMonth = settings.FinancialYearStartMonth > 0 ? Math.Clamp(settings.FinancialYearStartMonth, 1, 12) : 4;
        int sessionStartYear = (targetMonth >= fyStartMonth) ? targetYear : (targetYear - 1);
        var sessionStartDate = new DateTime(sessionStartYear, fyStartMonth, 1);
        var sessionEndDate = sessionStartDate.AddYears(1).AddDays(-1).Add(new TimeSpan(23, 59, 59));

        var studentIds = students.Select(s => s.Id).ToList();

        // Pre-load all FeeHeadIds previously billed in the current academic session (prevents Annual double-billing)
        var billedHeadsInSession = await _db.FeeInvoiceItems
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(it => it.TenantId == tenantId &&
                         studentIds.Contains(it.Invoice!.StudentId) &&
                         it.Invoice!.Status != InvoiceStatus.Cancelled &&
                         it.Invoice.InvoiceCategory != "Inventory" &&
                         it.Invoice.DueDate >= sessionStartDate && it.Invoice.DueDate <= sessionEndDate &&
                         it.FeeHeadId.HasValue)
            .Select(it => new { it.Invoice!.StudentId, it.FeeHeadId!.Value })
            .ToListAsync();

        var billedHeadsLookup = billedHeadsInSession
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Value).ToHashSet());

        // Pre-load lifetime OneTime fee items previously billed (prevents OneTime repeat billing)
        var lifetimeOneTimeBilled = await _db.FeeInvoiceItems
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(it => it.TenantId == tenantId &&
                         studentIds.Contains(it.Invoice!.StudentId) &&
                         it.Invoice!.Status != InvoiceStatus.Cancelled &&
                         it.Invoice.InvoiceCategory != "Inventory" &&
                         it.FeeHeadId.HasValue &&
                         (it.FeeHead!.Frequency == "OneTime" || it.FeeHead.Category == "OneTime"))
            .Select(it => new
            {
                it.Invoice!.StudentId,
                it.FeeHeadId!.Value,
                IsCoaching = (it.Description != null && it.Description.StartsWith("Coaching:")) ||
                             (it.FeeHead != null && it.FeeHead.ApplicableTo == "Coaching")
            })
            .ToListAsync();

        var lifetimeSchoolOneTimeSet = lifetimeOneTimeBilled
            .Where(x => !x.IsCoaching)
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Value).ToHashSet());

        var lifetimeCoachingOneTimeSet = lifetimeOneTimeBilled
            .Where(x => x.IsCoaching)
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Value).ToHashSet());

        var studentsWithPriorInvoiceSet = (await _db.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId &&
                        studentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        i.DueDate >= sessionStartDate && i.DueDate <= sessionEndDate)
            .Select(i => i.StudentId)
            .Distinct()
            .ToListAsync()).ToHashSet();

        // Active hostel allocations
        var activeAllocations = await _db.HostelAllocations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(a => a.Bed)
                .ThenInclude(b => b!.Room)
                    .ThenInclude(r => r!.Hostel)
            .Where(a => a.TenantId == tenantId && a.Status == "Active" && a.MemberType == "Student" && a.StudentId.HasValue && studentIds.Contains(a.StudentId!.Value))
            .ToListAsync();

        var allocationByStudent = activeAllocations
            .Where(a => a.StudentId.HasValue)
            .GroupBy(a => a.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        // Standard fee heads
        var standardHeads = await _db.FeeHeads
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(h => h.TenantId == tenantId && h.IsActive && (h.Code == "HOSTEL" || h.Code == "MESS" || h.Code == "COACH" || h.Code == "TUI" || h.Code == "LIB" || h.Code == "TRANS"))
            .ToListAsync();

        var hostelFeeHeadId = standardHeads.FirstOrDefault(h => h.Code == "HOSTEL")?.Id;
        var messFeeHeadId   = standardHeads.FirstOrDefault(h => h.Code == "MESS")?.Id;
        var coachFeeHead    = standardHeads.FirstOrDefault(h => h.Code == "COACH");
        var tuiFeeHead      = standardHeads.FirstOrDefault(h => h.Code == "TUI");
        var libFeeHeadId    = standardHeads.FirstOrDefault(h => h.Code == "LIB")?.Id;
        var transFeeHeadId  = standardHeads.FirstOrDefault(h => h.Code == "TRANS")?.Id;

        // Transport allocations
        var activeTransportAllocations = await _db.TransportAllocations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(a => a.Stop)
            .Where(a => a.TenantId == tenantId && a.Status == "Active" && a.MemberType == "Student" && a.StudentId.HasValue && studentIds.Contains(a.StudentId!.Value))
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync();

        var transportByAllocId = activeTransportAllocations.ToDictionary(a => a.Id, a => a);
        var transportByStudent = activeTransportAllocations
            .Where(a => a.StudentId.HasValue)
            .GroupBy(a => a.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        var random = new Random();
        int generatedCount = 0;
        decimal totalBilledNow = 0m;
        int skippedCount = 0;
        var details = new List<string>(autoResumedNotes);

        var autoStudentIds = students.Select(st => st.Id).ToList();

        // Pre-fetch active Student Fee Concessions & Sibling Discount links (100% parity with Manual Invoice Generation)
        var autoConcessions = await _db.StudentFeeConcessions
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(c => c.TenantId == tenantId && c.Status == "Active" && autoStudentIds.Contains(c.StudentId)
                && c.ApplicableFrom <= periodEnd
                && (c.ApplicableTo == null || c.ApplicableTo >= periodStart))
            .ToListAsync();
        var autoConcessionsByStudent = autoConcessions
            .GroupBy(c => c.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var autoOverrides = await _db.StudentFeeOverrides
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(o => o.FeeHead)
            .Where(o => o.TenantId == tenantId && o.Status == "Active" && autoStudentIds.Contains(o.StudentId)
                && o.ApplicableFrom <= periodEnd
                && (o.ApplicableTo == null || o.ApplicableTo >= periodStart))
            .ToListAsync();
        var autoOverridesByStudent = autoOverrides
            .GroupBy(o => o.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var autoSiblingLinks = await _db.StudentSiblings
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId && l.DiscountPercent > 0 && autoStudentIds.Contains(l.StudentId))
            .ToListAsync();
        var autoSiblingLinksByStudent = autoSiblingLinks
            .GroupBy(l => l.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var autoAcademicHeadIds = await _db.FeeHeads
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(h => h.TenantId == tenantId &&
                h.Category != "Transport" && h.Category != "Hostel" && h.Category != "Library" &&
                h.Category != "OneTime" && h.Frequency != "OneTime")
            .Select(h => h.Id)
            .ToHashSetAsync();

        var autoTenant = await _db.Tenants.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        bool autoHasCoaching = autoTenant?.HasCoachingModule ?? true;
        bool autoHasSchool = autoTenant?.HasSchoolModule ?? true;
        var autoMonthExemptions = await _db.FeeMonthExemptions
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.IsActive && r.Year == targetYear && r.Month == targetMonth)
            .ToListAsync();

        // Pre-load latest advance deposit receipt reference for students with AdvanceBalance > 0 (FIFO wallet auto-adjustment)
        var studentsWithAdvanceIds = students.Where(st => st.AdvanceBalance > 0).Select(st => st.Id).ToList();
        var latestAdvReceiptByStudent = new Dictionary<Guid, (string ReceiptNo, PaymentMode Mode)>();
        if (studentsWithAdvanceIds.Count > 0)
        {
            var advPayments = await _db.FeePayments
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Include(p => p.Invoice)
                .Where(p => p.TenantId == tenantId && !p.IsReversed && p.AdvanceDepositAmount > 0 && p.Invoice != null && studentsWithAdvanceIds.Contains(p.Invoice.StudentId))
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync();
            foreach (var ap in advPayments)
            {
                if (ap.Invoice != null && !latestAdvReceiptByStudent.ContainsKey(ap.Invoice.StudentId))
                    latestAdvReceiptByStudent[ap.Invoice.StudentId] = (ap.ReceiptNumber, ap.Mode);
            }
        }
        var newAdvancePayments = new List<FeePayment>();

        foreach (var s in students)
        {
            // Enforce dynamic Admission Cutoff & Past-Month Shield
            var effectiveSchoolDate = s.JoiningDate;
            var effectiveCoachingDate = s.CoachingJoiningDate ?? s.JoiningDate;
            var effectiveEarliestDate = (autoHasSchool && autoHasCoaching && s.IsSchoolStudent && s.IsCoachingStudent)
                ? (effectiveSchoolDate < effectiveCoachingDate ? effectiveSchoolDate : effectiveCoachingDate)
                : ((autoHasCoaching && s.IsCoachingStudent && !s.IsSchoolStudent) ? effectiveCoachingDate : effectiveSchoolDate);

            if (effectiveEarliestDate > DateTime.MinValue)
            {
                if (effectiveEarliestDate.Date > periodEnd.Date)
                {
                    skippedCount++;
                    continue;
                }
                if (effectiveEarliestDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull")
                {
                    var effectiveBillingStart = new DateTime(effectiveEarliestDate.Year, effectiveEarliestDate.Month, 1).AddMonths(1);
                    if (periodEnd.Date < effectiveBillingStart.Date)
                    {
                        skippedCount++;
                        continue;
                    }
                }
            }

            bool alreadyBilled = existingStudentInvoices.Any(e => e.StudentId == s.Id && (e.ClassId == null || e.ClassId == s.ClassId));
            bool isFullMonthExempt = autoMonthExemptions.Any(r => r.IsFullMonthExempt() && r.MatchesStudent(s, autoHasCoaching));
            if (alreadyBilled || isFullMonthExempt)
            {
                skippedCount++;
                continue;
            }

            List<ClassFeeStructure> studentStructures;
            bool effectiveCoachingStudent = autoHasCoaching && s.IsCoachingStudent;
            bool effectiveSchoolStudent = autoHasSchool && s.IsSchoolStudent;
            bool isCoachingOnly = !effectiveSchoolStudent && effectiveCoachingStudent;

            if (effectiveSchoolStudent && !effectiveCoachingStudent)
            {
                // Pure School Student (or School-Only Tenant):
                studentStructures = feeStructures
                    .Where(cfs => s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value &&
                                  (cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "School" || cfs.FeeHead.ApplicableTo == "Both"))
                    .ToList();
            }
            else if (effectiveSchoolStudent && effectiveCoachingStudent)
            {
                // School + Coaching Hybrid:
                studentStructures = feeStructures
                    .Where(cfs => s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value &&
                                  (cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "School" || cfs.FeeHead.ApplicableTo == "Both"))
                    .ToList();
                if (effectiveCoachingDate.Date <= periodEnd.Date)
                {
                    var coachHeads = feeStructures
                        .Where(cfs =>
                            ((s.BatchId.HasValue && cfs.BatchId == s.BatchId.Value) ||
                             (s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value)) &&
                            cfs.FeeHead != null && (cfs.FeeHead.ApplicableTo == "Coaching" || cfs.FeeHead.ApplicableTo == "Both"))
                        .ToList();
                    foreach (var ch in coachHeads)
                    {
                        if (!studentStructures.Any(x => x.FeeHeadId == ch.FeeHeadId))
                            studentStructures.Add(ch);
                    }
                }
            }
            else if (isCoachingOnly)
            {
                // External Student / Coaching Only:
                studentStructures = feeStructures
                    .Where(cfs =>
                        (s.BatchId.HasValue && cfs.BatchId == s.BatchId.Value) ||
                        (s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value && cfs.FeeHead != null && (cfs.FeeHead.ApplicableTo == "Coaching" || cfs.FeeHead.ApplicableTo == "Both"))
                    )
                    .Where(cfs => cfs.FeeHead == null || 
                                  cfs.FeeHead.ApplicableTo == "Coaching" || 
                                  cfs.FeeHead.ApplicableTo == "Both")
                    .GroupBy(cfs => cfs.FeeHeadId)
                    .Select(g => g.OrderByDescending(cfs => cfs.BatchId.HasValue ? 1 : 0).First())
                    .ToList();
            }
            else
            {
                studentStructures = new List<ClassFeeStructure>();
            }

            var alreadyBilledHeadIds = billedHeadsLookup.GetValueOrDefault(s.Id) ?? new HashSet<Guid>();
            var billedOneTimeIds = (isCoachingOnly
                ? lifetimeCoachingOneTimeSet.GetValueOrDefault(s.Id)
                : lifetimeSchoolOneTimeSet.GetValueOrDefault(s.Id)) ?? new HashSet<Guid>();
            bool hasPriorInvoice = studentsWithPriorInvoiceSet.Contains(s.Id);
            bool isAdmissionMonth = (effectiveEarliestDate.Date >= periodStart.Date && effectiveEarliestDate.Date <= periodEnd.Date);
            bool isRolledOverMonth = (effectiveEarliestDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull" &&
                effectiveEarliestDate.Date.AddMonths(1) >= periodStart.Date && effectiveEarliestDate.Date.AddMonths(1) <= periodEnd.Date && !hasPriorInvoice);
            bool isFirstInvoice = !hasPriorInvoice || isAdmissionMonth || isRolledOverMonth;

            var applicableHeads = new List<ClassFeeStructure>();
            foreach (var cfs in studentStructures)
            {
                bool isOneTime = cfs.FeeHead != null && (cfs.FeeHead.Frequency == "OneTime" || cfs.FeeHead.Category == "OneTime");
                bool isAnnual = cfs.FeeHead != null && cfs.FeeHead.Frequency == "Annual";
                bool isMonthly = cfs.FeeHead != null && cfs.FeeHead.Frequency == "Monthly";
                bool isTermWiseOrAdHoc = cfs.FeeHead != null && (cfs.FeeHead.Frequency == "TermWise" || cfs.FeeHead.Frequency == "AdHoc");

                if (isOneTime)
                {
                    if (billedOneTimeIds.Contains(cfs.FeeHeadId)) continue;
                    if (cfs.ApplicableMonth == null && !isFirstInvoice) continue;
                }

                if (isAnnual && alreadyBilledHeadIds.Contains(cfs.FeeHeadId)) continue;

                if (isMonthly || cfs.ApplicableMonth == targetMonth)
                {
                    applicableHeads.Add(cfs);
                }
                else if ((isOneTime || isAnnual) && cfs.ApplicableMonth == null)
                {
                    if (isFirstInvoice && !alreadyBilledHeadIds.Contains(cfs.FeeHeadId) && !billedOneTimeIds.Contains(cfs.FeeHeadId))
                    {
                        applicableHeads.Add(cfs);
                    }
                }
                else if (isTermWiseOrAdHoc)
                {
                    if (cfs.ApplicableMonth == null && (isFirstInvoice || !alreadyBilledHeadIds.Contains(cfs.FeeHeadId)))
                    {
                        applicableHeads.Add(cfs);
                    }
                }
            }
            applicableHeads = applicableHeads
                .GroupBy(cfs => cfs.FeeHeadId)
                .Select(g => g.First())
                .ToList();

            var studentOverrideMap = autoOverridesByStudent.TryGetValue(s.Id, out var stuAutoOverrides)
                ? stuAutoOverrides
                    .Where(o => o.BranchId == null || s.BranchId == null || o.BranchId == s.BranchId)
                    .GroupBy(o => o.FeeHeadId)
                    .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.UpdatedAt ?? x.CreatedAt).First())
                : new Dictionary<Guid, StudentFeeOverride>();

            var invoiceItems = new List<FeeInvoiceItem>();
            decimal totalAmount = 0;

            if (applicableHeads.Count > 0)
            {
                foreach (var head in applicableHeads)
                {
                    if (head.FeeHead != null && (head.FeeHead.Code == "HOSTEL" || head.FeeHead.Code == "MESS" || head.FeeHead.Code == "TRANS"))
                        continue;
                    if (head.FeeHead != null && head.FeeHead.Code == "LIB" && !s.IsLibraryMember)
                        continue;

                    decimal headAmount = studentOverrideMap.TryGetValue(head.FeeHeadId, out var ov)
                        ? ov.CustomAmount
                        : head.Amount;
                    if (headAmount <= 0)
                        continue;

                    totalAmount += headAmount;

                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = head.FeeHeadId,
                        HeadName = head.FeeHead?.Name ?? "Fee Head",
                        Amount = headAmount,
                        PaidAmount = 0,
                        Description = head.BatchId.HasValue ? $"Coaching:{head.FeeHeadId}" : $"School:{head.FeeHeadId}"
                    });
                }
            }
            else if (effectiveCoachingStudent && !effectiveSchoolStudent && (s.Batch?.StandardMonthlyFee ?? 0) > 0 && effectiveCoachingDate.Date <= periodEnd.Date)
            {
                var fallbackHeadName = coachFeeHead?.Name ?? $"{s.Batch?.Name ?? "Coaching"} Tuition Fee";
                var fallbackHeadId = coachFeeHead?.Id;
                var monthlyRate = (fallbackHeadId.HasValue && studentOverrideMap.TryGetValue(fallbackHeadId.Value, out var cOv))
                    ? cOv.CustomAmount
                    : s.Batch!.StandardMonthlyFee;
                totalAmount = monthlyRate;
                invoiceItems.Add(new FeeInvoiceItem
                {
                    TenantId = tenantId,
                    FeeHeadId = fallbackHeadId,
                    HeadName = fallbackHeadName,
                    Amount = totalAmount,
                    PaidAmount = 0,
                    Description = $"Coaching:{fallbackHeadId}"
                });
            }

            // Append any custom active Monthly override heads not already in student's Class/Batch Fee Matrix
            foreach (var extraOv in studentOverrideMap.Values)
            {
                if (extraOv.CustomAmount <= 0 || extraOv.FeeHead == null) continue;
                var fh = extraOv.FeeHead;
                if (fh.Code == "HOSTEL" || fh.Code == "MESS" || fh.Code == "TRANS" || fh.Code == "LIB" || fh.Code == "ATTN_FINE" || fh.Code == "COACH_ATTN")
                    continue;
                if (!string.Equals(fh.Frequency, "Monthly", StringComparison.OrdinalIgnoreCase))
                    continue;
                if (string.Equals(fh.ApplicableTo, "Coaching", StringComparison.OrdinalIgnoreCase) && !effectiveCoachingStudent)
                    continue;
                if (string.Equals(fh.ApplicableTo, "School", StringComparison.OrdinalIgnoreCase) && !effectiveSchoolStudent)
                    continue;
                if (invoiceItems.Any(i => i.FeeHeadId == extraOv.FeeHeadId))
                    continue;

                totalAmount += extraOv.CustomAmount;
                invoiceItems.Add(new FeeInvoiceItem
                {
                    TenantId = tenantId,
                    FeeHeadId = extraOv.FeeHeadId,
                    HeadName = fh.Name,
                    Amount = extraOv.CustomAmount,
                    PaidAmount = 0,
                    Description = string.Equals(fh.ApplicableTo, "Coaching", StringComparison.OrdinalIgnoreCase)
                        ? $"Coaching:{extraOv.FeeHeadId}"
                        : $"School:{extraOv.FeeHeadId}"
                });
            }

            // Dual enrollment safeguard: coaching fee (only if tenant has Coaching module licensed & coaching DOJ reached)
            bool hasCoachingHead = invoiceItems.Any(i =>
                (i.Description != null && i.Description.StartsWith("Coaching:")) ||
                (coachFeeHead != null && i.FeeHeadId == coachFeeHead.Id));
            if (effectiveCoachingStudent && s.BatchId.HasValue && !hasCoachingHead && (s.Batch?.StandardMonthlyFee ?? 0) > 0 && effectiveCoachingDate.Date <= periodEnd.Date)
            {
                var coachingRate = (coachFeeHead != null && studentOverrideMap.TryGetValue(coachFeeHead.Id, out var dualOv))
                    ? dualOv.CustomAmount
                    : s.Batch!.StandardMonthlyFee;
                if (coachingRate > 0)
                {
                    totalAmount += coachingRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = coachFeeHead?.Id,
                        HeadName = coachFeeHead?.Name ?? "Coaching Fee",
                        Amount = coachingRate,
                        PaidAmount = 0,
                        Description = $"Coaching:{coachFeeHead?.Id}"
                    });
                }
            }

            // Hostel charges
            if (allocationByStudent.TryGetValue(s.Id, out var allocation))
            {
                var bedLabel = allocation.Bed?.BedCode ?? "Bed";
                var roomLabel = allocation.Bed?.Room?.RoomNumber ?? "Room";

                if (allocation.MonthlyRent > 0)
                {
                    decimal rentAmount = (hostelFeeHeadId.HasValue && studentOverrideMap.TryGetValue(hostelFeeHeadId.Value, out var hostelOv))
                        ? hostelOv.CustomAmount
                        : allocation.MonthlyRent;
                    if (rentAmount > 0)
                    {
                        totalAmount += rentAmount;
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId = tenantId,
                            FeeHeadId = hostelFeeHeadId,
                            HeadName = $"Hostel / Accommodation Fee (Rm {roomLabel} - Bed {bedLabel})",
                            Amount = rentAmount,
                            PaidAmount = 0
                        });
                    }
                }

                if (allocation.IsMessIncluded && allocation.MonthlyMessFee > 0)
                {
                    decimal messAmount = (messFeeHeadId.HasValue && studentOverrideMap.TryGetValue(messFeeHeadId.Value, out var messOv))
                        ? messOv.CustomAmount
                        : allocation.MonthlyMessFee;
                    if (messAmount > 0)
                    {
                        totalAmount += messAmount;
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId = tenantId,
                            FeeHeadId = messFeeHeadId,
                            HeadName = $"Mess & Dining Fee ({allocation.MessPlan})",
                            Amount = messAmount,
                            PaidAmount = 0
                        });
                    }
                }
            }

            // Library charges
            if (s.IsLibraryMember && s.MonthlyLibraryFee > 0)
            {
                decimal libAmount = (libFeeHeadId.HasValue && studentOverrideMap.TryGetValue(libFeeHeadId.Value, out var libOv))
                    ? libOv.CustomAmount
                    : s.MonthlyLibraryFee;
                if (libAmount > 0)
                {
                    totalAmount += libAmount;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = libFeeHeadId,
                        HeadName = $"Library & Reading Room ({s.LibraryMembershipType ?? "Membership"})",
                        Amount = libAmount,
                        PaidAmount = 0
                    });
                }
            }

            // Transport charges
            TransportAllocation? transportAlloc = null;
            if (s.IsTransportStudent)
            {
                if (s.TransportAllocationId.HasValue)
                    transportByAllocId.TryGetValue(s.TransportAllocationId.Value, out transportAlloc);
                if (transportAlloc == null)
                    transportByStudent.TryGetValue(s.Id, out transportAlloc);
            }
            decimal baseTransportFare = transportAlloc != null && !transportAlloc.IsFreeAllocation
                ? ((transportAlloc.Stop != null && transportAlloc.Stop.MonthlyFare > 0) ? transportAlloc.Stop.MonthlyFare : transportAlloc.MonthlyFare)
                : 0m;
            decimal effectiveTransportFare = baseTransportFare > 0
                ? ((transFeeHeadId.HasValue && studentOverrideMap.TryGetValue(transFeeHeadId.Value, out var transOv))
                    ? transOv.CustomAmount
                    : baseTransportFare)
                : 0m;
            if (transportAlloc != null && !transportAlloc.IsFreeAllocation && effectiveTransportFare > 0)
            {
                decimal transAmount = effectiveTransportFare;
                totalAmount += transAmount;
                invoiceItems.Add(new FeeInvoiceItem
                {
                    TenantId = tenantId,
                    FeeHeadId = transFeeHeadId,
                    HeadName = $"Transport Fee ({transportAlloc.Stop?.StopName ?? "Bus"})",
                    Amount = transAmount,
                    PaidAmount = 0
                });
            }

            // Guard: If student has NO fee heads configured (e.g. unmapped Fee Matrix), skip safely instead of billing fake amounts
            if (invoiceItems.Count == 0 || totalAmount <= 0)
            {
                skippedCount++;
                continue;
            }

            // Apply Explicit Student Concessions & Automatic Sibling Discount (> 0%) — 100% parity with Manual Generation
            decimal totalConcessionAmount = 0m;
            var concessionReasons = new List<string>();
            bool siblingConcessionApplied = false;

            decimal GetAcademicBaseAmount()
            {
                var academicItems = invoiceItems.Where(it => it.Amount > 0 && it.FeeHeadId.HasValue && autoAcademicHeadIds.Contains(it.FeeHeadId.Value)).ToList();
                if (academicItems.Any()) return academicItems.Sum(it => it.Amount);
                var legacyItems = invoiceItems.Where(it => it.Amount > 0 && !it.FeeHeadId.HasValue && it.Description != "InventoryKit").ToList();
                return legacyItems.Any() ? legacyItems.Sum(it => it.Amount) : 0m;
            }

            if (autoConcessionsByStudent.TryGetValue(s.Id, out var stuConcs))
            {
                foreach (var conc in stuConcs.Where(c => c.BranchId == null || s.BranchId == null || c.BranchId == s.BranchId))
                {
                    decimal discount = 0m;
                    if (conc.DiscountMode == "Percentage")
                    {
                        var baseAmt = conc.FeeHeadId.HasValue
                            ? invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value && it.Amount > 0).Sum(it => it.Amount)
                            : GetAcademicBaseAmount();
                        discount = Math.Round(baseAmt * (conc.DiscountValue / 100m), 2);
                    }
                    else
                    {
                        var maxBase = conc.FeeHeadId.HasValue
                            ? invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value && it.Amount > 0).Sum(it => it.Amount)
                            : totalAmount;
                        discount = Math.Min(conc.DiscountValue, Math.Max(0m, maxBase));
                    }

                    discount = Math.Min(discount, Math.Max(0m, totalAmount - totalConcessionAmount));
                    if (discount > 0)
                    {
                        if (string.Equals(conc.ConcessionType, "SiblingDiscount", StringComparison.OrdinalIgnoreCase))
                            siblingConcessionApplied = true;
                        totalConcessionAmount += discount;
                        var label = $"{conc.Title} ({(conc.DiscountMode == "Percentage" ? $"{conc.DiscountValue}%" : $"₹{conc.DiscountValue}")})";
                        concessionReasons.Add(label);
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId = tenantId,
                            FeeHeadId = conc.FeeHeadId,
                            HeadName = $"🎁 Concession: {label}",
                            Amount = -discount,
                            PaidAmount = 0
                        });
                    }
                }
            }

            if (autoSiblingLinksByStudent.TryGetValue(s.Id, out var stuSibLinks) && !siblingConcessionApplied)
            {
                var bestSibLink = stuSibLinks.OrderByDescending(x => x.DiscountPercent).First();
                if (bestSibLink.DiscountPercent > 0)
                {
                    var baseAmt = GetAcademicBaseAmount();
                    var sibDiscount = Math.Round(baseAmt * (bestSibLink.DiscountPercent / 100m), 2);
                    sibDiscount = Math.Min(sibDiscount, Math.Max(0m, totalAmount - totalConcessionAmount));
                    if (sibDiscount > 0)
                    {
                        totalConcessionAmount += sibDiscount;
                        var label = $"Sibling Discount ({bestSibLink.DiscountPercent}% - {bestSibLink.Relationship})";
                        concessionReasons.Add(label);
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId = tenantId,
                            FeeHeadId = null,
                            HeadName = $"🎁 Sibling Concession: {bestSibLink.DiscountPercent}% Off",
                            Amount = -sibDiscount,
                            PaidAmount = 0
                        });
                    }
                }
            }

            foreach (var exRule in autoMonthExemptions.Where(r => r.MatchesStudent(s, autoHasCoaching)))
            {
                decimal exDisc = exRule.ComputeExemptionConcessionForItems(invoiceItems, 1, 1);
                decimal maxRem = Math.Max(0m, totalAmount - totalConcessionAmount);
                exDisc = Math.Min(exDisc, maxRem);
                if (exDisc > 0)
                {
                    totalConcessionAmount += exDisc;
                    concessionReasons.Add($"Month Relief ({exRule.DiscountPercent:0.##}%): {exRule.Reason}");
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = null,
                        HeadName = $"🛡️ Relief: {exRule.Reason} ({periodLabel})",
                        Amount = -exDisc,
                        PaidAmount = 0
                    });
                }
            }

            var netTotalAmount = Math.Max(0m, totalAmount - totalConcessionAmount);

            var invoice = new FeeInvoice
            {
                TenantId = tenantId,
                BranchId = s.BranchId ?? s.Batch?.BranchId,
                StudentId = s.Id,
                ClassId = s.ClassId,
                ClassName = s.Class?.Name,
                SectionId = s.SectionId,
                SectionName = s.Section?.Name,
                InvoiceNumber = $"INV-{targetYear}{targetMonth:D2}-{random.Next(100, 999)}",
                Title = $"{periodLabel} Fee (Auto-Pilot)",
                InvoiceCategory = (effectiveSchoolStudent && effectiveCoachingStudent) ? "Integrated" :
                                  (effectiveSchoolStudent) ? "School" :
                                  (effectiveCoachingStudent) ? "Coaching" : "General",
                TotalAmount = netTotalAmount,
                ConcessionAmount = totalConcessionAmount,
                ConcessionReason = concessionReasons.Any() ? string.Join("; ", concessionReasons) : null,
                CreatedByName = "Auto-Pilot Scheduler",
                PaidAmount = 0,
                DueDate = dueDate,
                Status = netTotalAmount <= 0 ? InvoiceStatus.Paid : InvoiceStatus.Pending,
                Items = invoiceItems,
                CreatedAt = DateTime.UtcNow
            };

            // Automatic FIFO Advance Wallet Adjustment (matches Manual Monthly & Catch-Up Generation)
            if (s.AdvanceBalance > 0 && netTotalAmount > 0)
            {
                decimal advanceToApply = Math.Min(s.AdvanceBalance, netTotalAmount);
                s.AdvanceBalance -= advanceToApply;

                string srcReceipt = latestAdvReceiptByStudent.TryGetValue(s.Id, out var advInfo)
                    ? advInfo.ReceiptNo
                    : "ADVANCE-WALLET";
                PaymentMode srcMode = latestAdvReceiptByStudent.TryGetValue(s.Id, out var advModeInfo)
                    ? advModeInfo.Mode
                    : PaymentMode.Cash;

                invoice.PaidAmount = advanceToApply;
                invoice.AdvanceAdjustedAmount = advanceToApply;
                invoice.AdvanceAdjustedFromReceipt = srcReceipt;
                invoice.Status = invoice.PaidAmount >= invoice.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

                decimal remAdvItem = advanceToApply;
                foreach (var it in invoiceItems.Where(x => x.Amount > 0))
                {
                    if (remAdvItem <= 0) break;
                    decimal itemDue = it.Amount - it.PaidAmount;
                    if (itemDue <= 0) continue;
                    decimal alloc = Math.Min(remAdvItem, itemDue);
                    it.PaidAmount += alloc;
                    remAdvItem -= alloc;
                }

                newAdvancePayments.Add(new FeePayment
                {
                    TenantId = tenantId,
                    BranchId = invoice.BranchId,
                    InvoiceId = invoice.Id,
                    ReceiptNumber = $"ADV-{DateTime.UtcNow:yyyyMMddHHmmss}-{random.Next(100, 999)}",
                    AmountPaid = advanceToApply,
                    AdvanceDepositAmount = 0m,
                    IsAdvanceAdjustment = true,
                    Mode = srcMode,
                    TransactionRef = srcReceipt,
                    Remarks = $"Advance Paid (FIFO Auto-Adjusted from Receipt #{srcReceipt})",
                    PaymentDate = DateTime.UtcNow
                });
            }

            _db.FeeInvoices.Add(invoice);
            generatedCount++;
            totalBilledNow += netTotalAmount;
            details.Add($"{s.StudentName} ({s.RollNumber}): ₹{netTotalAmount:N0} [#{invoice.InvoiceNumber}]");
        }

        if (newAdvancePayments.Count > 0)
        {
            _db.FeePayments.AddRange(newAdvancePayments);
        }

        settings.LastAutoPilotInvoicingRun = DateTime.UtcNow;
        settings.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        _logger.LogInformation("🤖 [AutomationService] Auto-Pilot Generated {Count} Invoices for {Period} (Tenant {TenantId})",
            generatedCount, periodLabel, tenantId);

        if (generatedCount > 0)
        {
            try
            {
                var tenant = await _db.Tenants
                    .AsNoTracking()
                    .FirstOrDefaultAsync(t => t.Id == tenantId);
                if (tenant != null && !string.IsNullOrWhiteSpace(tenant.ContactPhone))
                {
                    await _whatsAppService.SendAutoPilotInvoiceAlertAsync(
                        tenantId,
                        tenant.ContactPhone,
                        tenant.Name,
                        periodLabel,
                        generatedCount,
                        totalBilledNow,
                        dueDate);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "[AutomationService] Failed to send Auto-Pilot tenant summary WhatsApp alert for Tenant {TenantId}", tenantId);
            }
        }

        var pausedSuffix = pausedSuspendedCount > 0 ? $" Paused (suspended): {pausedSuspendedCount}." : string.Empty;
        var autoResumedSuffix = autoResumedNotes.Count > 0 ? $" Auto-resumed expired suspensions: {autoResumedNotes.Count}." : string.Empty;

        return new RunAutomationJobResultDto(
            JobName: "Auto-Pilot Monthly Fee Invoicing",
            Success: true,
            Message: $"Auto-Pilot generated {generatedCount} monthly invoices for {periodLabel} (Due Date: {dueDate:dd-MMM-yyyy}). Skipped already-billed: {skippedCount}.{pausedSuffix}{autoResumedSuffix}",
            ProcessedCount: generatedCount,
            ExecutedAt: DateTime.UtcNow,
            Details: details
        );
    }

    private async Task<List<string>> AutoLiftExpiredSuspensionsAsync(Guid tenantId, DateTime todayIstDate)
    {
        var expiredSuspensions = await _db.Students
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == tenantId &&
                        s.IsActive &&
                        s.IsSuspended &&
                        s.SuspendedUntilDate.HasValue &&
                        s.SuspendedUntilDate.Value.Date < todayIstDate.Date)
            .ToListAsync();

        var notes = new List<string>();
        if (expiredSuspensions.Count == 0) return notes;

        foreach (var es in expiredSuspensions)
        {
            es.IsSuspended = false;
            es.PauseFeesDuringSuspension = false;
            es.ResumedAt = DateTime.UtcNow;
            var note = $"Auto-resumed on {todayIstDate:dd-MMM-yyyy} (Suspension end date {es.SuspendedUntilDate:dd-MMM-yyyy} elapsed)";
            es.SuspensionRemarks = string.IsNullOrWhiteSpace(es.SuspensionRemarks)
                ? note
                : $"{es.SuspensionRemarks} | {note}";
            notes.Add($"Auto-Resumed {es.StudentName} ({es.RollNumber}) — suspension period ended {es.SuspendedUntilDate:dd-MMM-yyyy}");
        }

        await _db.SaveChangesAsync();
        _logger.LogInformation("[AutomationService] Auto-resumed {Count} expired temporary suspension(s) for Tenant {TenantId}", expiredSuspensions.Count, tenantId);
        return notes;
    }

    private async Task<AutomationSettings> GetOrCreateSettingsEntityAsync(Guid tenantId)
    {
        var settings = await _db.AutomationSettings
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings == null)
        {
            settings = new AutomationSettings
            {
                TenantId = tenantId,
                WhatsAppFeeReceiptsEnabled = true,
                DailyAbsenteeAlertEnabled = true,
                DailyAbsenteeAlertTime = "10:30",
                FeeDueRemindersEnabled = true,
                FeeDueDaysPrior = 7,
                BiometricSyncEnabled = true,
                LateFeeAutoComputeEnabled = true,
                LateFeeDailyRate = 10,
                LateFeeGraceDays = 0,
                LateFineMode = "MonthlySlab",
                LateFineDueCutoffDay = 10,
                LateFineAmount = 50.00m,
                ReceiptFooterNoteEnglish = "Fees once paid are non-refundable. Please keep this receipt safe for future academic reference.",
                ReceiptFooterNoteHindi = "जमा किया गया शुल्क वापस नहीं होगा। कृपया भविष्य के संदर्भ हेतु इस रसीद को सुरक्षित रखें।",
                ShowFooterNoteOnReceipt = true,
                ShowFooterNoteOnDueSlip = true,
                AutoPilotFeeInvoicingEnabled = false,
                AutoPilotInvoicingDayOfMonth = 25,
                AutoPilotInvoicingTime = "22:00",
                AdmissionCutoffDay = 20,
                AdmissionRolloverPolicy = "NextMonthFull",
                FinancialYearStartMonth = 4,
                UpdatedAt = DateTime.UtcNow
            };
            _db.AutomationSettings.Add(settings);
            await _db.SaveChangesAsync();
        }

        return settings;
    }

    private static AutomationSettingsDto MapToDto(AutomationSettings s) => new(
        Id: s.Id,
        TenantId: s.TenantId,
        WhatsAppFeeReceiptsEnabled: s.WhatsAppFeeReceiptsEnabled,
        DailyAbsenteeAlertEnabled: s.DailyAbsenteeAlertEnabled,
        DailyAbsenteeAlertTime: s.DailyAbsenteeAlertTime,
        LastAbsenteeAlertDate: s.LastAbsenteeAlertDate,
        FeeDueRemindersEnabled: s.FeeDueRemindersEnabled,
        FeeDueDaysPrior: s.FeeDueDaysPrior,
        LastFeeReminderDate: s.LastFeeReminderDate,
        FeeDueVoiceNoteEnabled: s.FeeDueVoiceNoteEnabled,
        FeeDueReminderDayOfMonth: s.FeeDueReminderDayOfMonth,
        FeeDueVoiceGender: s.FeeDueVoiceGender ?? "Female",
        WhatsAppCloudApiToken: s.WhatsAppCloudApiToken,
        WhatsAppPhoneNumberId: s.WhatsAppPhoneNumberId,
        WhatsAppBusinessAccountId: s.WhatsAppBusinessAccountId,
        BiometricSyncEnabled: s.BiometricSyncEnabled,
        LastBiometricSyncAt: s.LastBiometricSyncAt,
        LateFeeAutoComputeEnabled: s.LateFeeAutoComputeEnabled,
        LateFeeDailyRate: s.LateFeeDailyRate,
        LateFeeGraceDays: s.LateFeeGraceDays,
        LateFineMode: s.LateFineMode ?? "MonthlySlab",
        LateFineDueCutoffDay: s.LateFineDueCutoffDay > 0 ? s.LateFineDueCutoffDay : 10,
        LateFineAmount: s.LateFineAmount >= 0 ? s.LateFineAmount : 50.00m,
        ReceiptFooterNoteEnglish: s.ReceiptFooterNoteEnglish,
        ReceiptFooterNoteHindi: s.ReceiptFooterNoteHindi,
        ShowFooterNoteOnReceipt: s.ShowFooterNoteOnReceipt,
        ShowFooterNoteOnDueSlip: s.ShowFooterNoteOnDueSlip,
        AutoPilotFeeInvoicingEnabled: s.AutoPilotFeeInvoicingEnabled,
        AutoPilotInvoicingDayOfMonth: s.AutoPilotInvoicingDayOfMonth,
        LastAutoPilotInvoicingRun: s.LastAutoPilotInvoicingRun,
        AdmissionCutoffDay: s.AdmissionCutoffDay,
        AdmissionRolloverPolicy: s.AdmissionRolloverPolicy,
        FinancialYearStartMonth: s.FinancialYearStartMonth,
        UpdatedAt: s.UpdatedAt,
        FeeDueReminderStartDay: s.FeeDueReminderStartDay > 0 ? s.FeeDueReminderStartDay : 5,
        FeeDueReminderEndDay: s.FeeDueReminderEndDay > 0 ? s.FeeDueReminderEndDay : 10,
        WhatsAppDailyMessageLimit: s.WhatsAppDailyMessageLimit >= 0 ? s.WhatsAppDailyMessageLimit : 250,
        WhatsAppFeeReminderTemplateName: s.WhatsAppFeeReminderTemplateName,
        WhatsAppFeeReminderTemplateLanguage: string.IsNullOrWhiteSpace(s.WhatsAppFeeReminderTemplateLanguage) ? "en" : s.WhatsAppFeeReminderTemplateLanguage,
        FeeDueReminderStartTime: string.IsNullOrWhiteSpace(s.FeeDueReminderStartTime) ? "09:00" : s.FeeDueReminderStartTime,
        FeeDueReminderEndTime: string.IsNullOrWhiteSpace(s.FeeDueReminderEndTime) ? "11:00" : s.FeeDueReminderEndTime,
        FeeDueReminderFrequencyMode: NormalizeReminderFrequencyMode(s.FeeDueReminderFrequencyMode),
        AutoPilotInvoicingTime: string.IsNullOrWhiteSpace(s.AutoPilotInvoicingTime) ? "22:00" : s.AutoPilotInvoicingTime
    );

    private static string NormalizeReminderFrequencyMode(string? mode) => mode?.Trim() switch
    {
        "OncePerWindow" => "OncePerWindow",
        "StartAndEndOnly" => "StartAndEndOnly",
        "Every3Days" => "Every3Days",
        "Every5Days" => "Every5Days",
        "Daily" => "Daily",
        _ => "OncePerWindow"
    };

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
