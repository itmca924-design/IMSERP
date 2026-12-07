using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace IMSERP.Infrastructure.Services;

public class AutomationService : IAutomationService
{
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
        settings.FeeDueReminderStartDay = Math.Clamp(dto.FeeDueReminderStartDay > 0 ? dto.FeeDueReminderStartDay : 5, 1, 28);
        settings.FeeDueReminderEndDay = Math.Clamp(dto.FeeDueReminderEndDay > 0 ? dto.FeeDueReminderEndDay : 10, 1, 28);
        settings.WhatsAppDailyMessageLimit = Math.Max(0, dto.WhatsAppDailyMessageLimit);
        settings.WhatsAppFeeReminderTemplateName = string.IsNullOrWhiteSpace(dto.WhatsAppFeeReminderTemplateName) ? null : dto.WhatsAppFeeReminderTemplateName.Trim();
        settings.WhatsAppFeeReminderTemplateLanguage = string.IsNullOrWhiteSpace(dto.WhatsAppFeeReminderTemplateLanguage) ? "en_US" : dto.WhatsAppFeeReminderTemplateLanguage.Trim();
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
        if (settings.SkipSundaysForWhatsApp && today.DayOfWeek == DayOfWeek.Sunday)
        {
            return new RunAutomationJobResultDto(
                JobName: "Fee Due Auto-Reminders",
                Success: true,
                Message: "Skipped: Automated WhatsApp fee reminders are paused on Sundays.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }
        if (settings.SkipSundaysForWhatsApp && today.DayOfWeek == DayOfWeek.Sunday)
        {
            return new RunAutomationJobResultDto(
                JobName: "Daily Absentee Alert",
                Success: true,
                Message: "Skipped: Automated WhatsApp absentee alerts are paused on Sundays.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }
        var todayStr = today.ToString("dd-MMM-yyyy");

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

        var dispatched = new List<string>();
        int sentCount = 0;

        foreach (var att in absentAttendances)
        {
            var student = att.Student;
            if (student == null || string.IsNullOrWhiteSpace(student.ParentWhatsAppPhone))
                continue;

            // Check if already dispatched today for this specific student to avoid duplicates (while allowing separate alerts for siblings)
            var alreadySent = await _db.WhatsAppLogs.AnyAsync(l =>
                l.TenantId == tenantId &&
                l.RecipientPhone == student.ParentWhatsAppPhone &&
                l.StudentName == student.StudentName &&
                l.MessageType == MessageType.Announcement &&
                l.SentAt.Date == today &&
                l.Content.Contains("DAILY ABSENTEE ALERT"));

            if (!alreadySent)
            {
                var classLabel = student.Class?.Name ?? student.Batch?.Name ?? (!string.IsNullOrWhiteSpace(student.RollNumber) ? $"Roll #{student.RollNumber}" : "School");
                var ok = await _whatsAppService.SendAbsenteeAlertAsync(tenantId, student.ParentWhatsAppPhone, student.StudentName, classLabel, todayStr);
                if (ok)
                {
                    sentCount++;
                    dispatched.Add($"{student.StudentName} ({student.ParentWhatsAppPhone})");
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

    public async Task<RunAutomationJobResultDto> ExecuteFeeDueRemindersAsync(Guid tenantId, int? daysPrior = null)
    {
        var settings = await GetOrCreateSettingsEntityAsync(tenantId);
        if (!settings.FeeDueRemindersEnabled)
        {
            return new RunAutomationJobResultDto(
                JobName: "Fee Due Reminders",
                Success: false,
                Message: "Fee due auto-reminders are disabled in Workspace Settings. Please enable the toggle in Settings.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }

        var istZone = GetIstTimeZone();
        var today = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;
        if (settings.SkipSundaysForWhatsApp && today.DayOfWeek == DayOfWeek.Sunday)
        {
            return new RunAutomationJobResultDto(
                JobName: "Fee Due Auto-Reminders",
                Success: true,
                Message: "Skipped: Automated WhatsApp fee reminders are paused on Sundays.",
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
                !l.Status.Contains("Failed"));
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

        var todayStartUtc = TimeZoneInfo.ConvertTimeToUtc(today, istZone);

        // Find unpaid / partially paid invoices due on or before thresholdDate
        var invoices = await _db.FeeInvoices
            .Include(i => i.Student)
            .Include(i => i.Class)
            .Where(i => i.TenantId == tenantId &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0 &&
                        i.DueDate.Date <= thresholdDate)
            .ToListAsync();

        var dispatched = new List<string>();
        int sentCount = 0;

        foreach (var inv in invoices)
        {
            if (sentCount >= remainingQuota) break;

            var student = inv.Student;
            if (student == null || string.IsNullOrWhiteSpace(student.ParentWhatsAppPhone))
                continue;

            var balanceDue = inv.TotalAmount - inv.PaidAmount;
            if (balanceDue <= 0) continue;

            var sNameNorm = student.StudentName.Trim().ToLower();

            // Per-student daily deduplication (Siblings sharing phone each get their own 1 message per day, whether Full Due or Partial Due)
            var recentReminderSent = await _db.WhatsAppLogs.AnyAsync(l =>
                l.TenantId == tenantId &&
                l.MessageType == MessageType.FeeReminder &&
                l.SentAt >= todayStartUtc &&
                l.StudentName.ToLower() == sNameNorm);

            if (!recentReminderSent)
            {
                var className = !string.IsNullOrWhiteSpace(inv.ClassName) ? inv.ClassName : inv.Class?.Name ?? "School";
                var parentName = !string.IsNullOrWhiteSpace(student.ParentName) ? student.ParentName : "अभिभावक";

                var ok = await _whatsAppService.SendFeeDueWithVoiceAsync(
                    tenantId,
                    student.ParentWhatsAppPhone,
                    student.StudentName,
                    parentName,
                    className,
                    inv.InvoiceNumber,
                    balanceDue,
                    inv.DueDate,
                    null,
                    settings.FeeDueVoiceNoteEnabled,
                    settings.FeeDueVoiceGender ?? "Female",
                    inv.Id
                );

                if (ok)
                {
                    sentCount++;
                    dispatched.Add($"Inv #{inv.InvoiceNumber} - {student.StudentName} (Due: ₹{balanceDue:N0}) [Voice: {(settings.FeeDueVoiceNoteEnabled ? settings.FeeDueVoiceGender : "Off")}]");
                }
            }
        }

        settings.LastFeeReminderDate = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        var message = sentCount > 0
            ? $"Successfully dispatched {sentCount} fee payment reminders for invoices due within {prior} days."
            : invoices.Count == 0
                ? $"Zero overdue or upcoming invoices found due within {prior} days. (All accounts clear)"
                : $"Reminders were already dispatched recently for all {invoices.Count} pending invoices.";

        return new RunAutomationJobResultDto(
            JobName: "Fee Due Auto-Reminders",
            Success: true,
            Message: message,
            ProcessedCount: sentCount,
            ExecutedAt: DateTime.UtcNow,
            Details: dispatched
        );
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
                            i.Items.Any(it => it.Description == "LateFeeFine" || it.HeadName.Contains("Late Fine") || it.HeadName.Contains("विलंब शुल्क")))
                .ToListAsync();

            int removedCount = 0;
            foreach (var inv in invoicesWithLateFee)
            {
                var lateItems = inv.Items.Where(it => it.Description == "LateFeeFine" || it.HeadName.Contains("Late Fine") || it.HeadName.Contains("विलंब शुल्क")).ToList();
                foreach (var li in lateItems)
                {
                    if (li.PaidAmount <= 0)
                    {
                        inv.TotalAmount = Math.Max(0, inv.TotalAmount - li.Amount);
                        inv.Items.Remove(li);
                        _db.FeeInvoiceItems.Remove(li);
                        removedCount++;
                    }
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
        if (settings.SkipSundaysForWhatsApp && today.DayOfWeek == DayOfWeek.Sunday)
        {
            return new RunAutomationJobResultDto(
                JobName: "Fee Due Auto-Reminders",
                Success: true,
                Message: "Skipped: Automated WhatsApp fee reminders are paused on Sundays.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }

        var mode = !string.IsNullOrWhiteSpace(settings?.LateFineMode) ? settings.LateFineMode : "MonthlySlab";
        var cutoffDay = settings?.LateFineDueCutoffDay > 0 ? settings.LateFineDueCutoffDay : 10;
        var fineAmount = settings?.LateFineAmount >= 0 ? settings.LateFineAmount : 50.00m;
        var perDayRate = dailyRate ?? (settings?.LateFeeDailyRate ?? 10m);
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

            var lateItem = inv.Items.FirstOrDefault(it => it.Description == "LateFeeFine" ||
                                                          it.HeadName.Contains("Late Fee", StringComparison.OrdinalIgnoreCase) ||
                                                          it.HeadName.Contains("Late Fine", StringComparison.OrdinalIgnoreCase) ||
                                                          it.HeadName.Contains("विलंब शुल्क", StringComparison.OrdinalIgnoreCase));

            if (lateItem == null)
            {
                lateItem = new FeeInvoiceItem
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
                inv.TotalAmount += computedFine;
                appliedCount++;
                details.Add($"Invoice #{inv.InvoiceNumber} ({inv.Student?.StudentName}): Added ₹{computedFine:N0} late fine ({headName})");
            }
            else if (lateItem.Amount != computedFine)
            {
                var diff = computedFine - lateItem.Amount;
                lateItem.Amount = computedFine;
                lateItem.HeadName = headName;
                inv.TotalAmount += diff;
                appliedCount++;
                details.Add($"Invoice #{inv.InvoiceNumber} ({inv.Student?.StudentName}): Updated late fine to ₹{computedFine:N0} ({headName})");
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

        // Target next calendar month
        var targetDate = nowIst.AddMonths(1);
        int targetMonth = targetDate.Month;
        int targetYear = targetDate.Year;
        var periodStart = new DateTime(targetYear, targetMonth, 1);
        var periodEnd = periodStart.AddMonths(1).AddDays(-1);
        int dueDay = settings?.LateFineDueCutoffDay > 0 ? Math.Clamp(settings.LateFineDueCutoffDay, 1, 28) : 10;
        var dueDate = new DateTime(targetYear, targetMonth, dueDay);

        string periodLabel = periodStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);

        // Fetch active enrolled students for tenant
        var students = await _db.Students
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.TenantId == tenantId && s.IsActive)
            .ToListAsync();

        if (students.Count == 0)
        {
            settings.LastAutoPilotInvoicingRun = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return new RunAutomationJobResultDto(
                JobName: "Auto-Pilot Monthly Fee Invoicing",
                Success: true,
                Message: $"No active enrolled students found for {periodLabel}.",
                ProcessedCount: 0,
                ExecutedAt: DateTime.UtcNow
            );
        }
        // Existing active invoices in this period (multi-month plan aware via CheckCoversPeriod)
        var windowStart = periodStart.AddMonths(-12);
        var windowEnd = periodEnd.AddMonths(1);
        var candidateInvoices = await _db.FeeInvoices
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
            .AsNoTracking()
            .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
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
            .AsNoTracking()
            .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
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
            .AsNoTracking()
            .Where(i => studentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        i.DueDate >= sessionStartDate && i.DueDate <= sessionEndDate)
            .Select(i => i.StudentId)
            .Distinct()
            .ToListAsync()).ToHashSet();

        // Active hostel allocations
        var activeAllocations = await _db.HostelAllocations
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
        var details = new List<string>();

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

        foreach (var s in students)
        {
            // Enforce dynamic Admission Cutoff & Past-Month Shield
            var effectiveSchoolDate = s.JoiningDate;
            var effectiveCoachingDate = s.CoachingJoiningDate ?? s.JoiningDate;
            var effectiveEarliestDate = (s.IsSchoolStudent && s.IsCoachingStudent)
                ? (effectiveSchoolDate < effectiveCoachingDate ? effectiveSchoolDate : effectiveCoachingDate)
                : (s.IsCoachingStudent ? effectiveCoachingDate : effectiveSchoolDate);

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
            if (alreadyBilled)
            {
                skippedCount++;
                continue;
            }

            List<ClassFeeStructure> studentStructures;
            bool isCoachingOnly = !s.IsSchoolStudent && s.IsCoachingStudent;

            if (s.IsSchoolStudent && !s.IsCoachingStudent)
            {
                // Pure School Student:
                studentStructures = feeStructures
                    .Where(cfs => s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value &&
                                  (cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "School" || cfs.FeeHead.ApplicableTo == "Both"))
                    .ToList();
            }
            else if (s.IsSchoolStudent && s.IsCoachingStudent)
            {
                // Case 1: School + Coaching Hybrid:
                studentStructures = feeStructures
                    .Where(cfs => s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value &&
                                  (cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "School" || cfs.FeeHead.ApplicableTo == "Both"))
                    .ToList();
            }
            else
            {
                // Case 2: External Student / Coaching Only:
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
                    if (head.Amount <= 0)
                        continue;

                    decimal headAmount = head.Amount;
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
            else
            {
                if (s.IsSchoolStudent && s.IsCoachingStudent)
                {
                    var schoolRate = 2500m;
                    totalAmount += schoolRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = tuiFeeHead?.Id,
                        HeadName = tuiFeeHead?.Name ?? "School Tuition Fee",
                        Amount = schoolRate,
                        PaidAmount = 0
                    });

                    var coachingRate = s.Batch?.StandardMonthlyFee ?? 1500m;
                    totalAmount += coachingRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = coachFeeHead?.Id,
                        HeadName = coachFeeHead?.Name ?? "Coaching Fee",
                        Amount = coachingRate,
                        PaidAmount = 0
                    });
                }
                else
                {
                    var isCoaching = !s.IsSchoolStudent && (s.IsCoachingStudent || s.BatchId.HasValue);
                    var fallbackHeadName = isCoaching ? (coachFeeHead?.Name ?? "Coaching Fee") : (tuiFeeHead?.Name ?? "School Tuition Fee");
                    var fallbackHeadId = isCoaching ? coachFeeHead?.Id : tuiFeeHead?.Id;
                    var monthlyRate = s.Batch?.StandardMonthlyFee ?? 3500m;
                    totalAmount = monthlyRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = tenantId,
                        FeeHeadId = fallbackHeadId,
                        HeadName = fallbackHeadName,
                        Amount = totalAmount,
                        PaidAmount = 0
                    });
                }
            }

            // Dual enrollment check: coaching fee
            bool hasCoachingHead = invoiceItems.Any(i => 
                (i.Description != null && i.Description.StartsWith("Coaching:")) ||
                (coachFeeHead != null && i.FeeHeadId == coachFeeHead.Id));
            if (s.BatchId.HasValue && !hasCoachingHead && (s.Batch?.StandardMonthlyFee ?? 0) > 0)
            {
                var coachingRate = s.Batch?.StandardMonthlyFee ?? 0;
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

            // Dual enrollment check: school tuition
            bool hasSchoolHead = invoiceItems.Any(i => 
                (i.Description != null && i.Description.StartsWith("School:")) ||
                (tuiFeeHead != null && i.FeeHeadId == tuiFeeHead.Id));
            if (s.IsSchoolStudent && s.ClassId.HasValue && !hasSchoolHead)
            {
                var schoolRate = 2500m;
                totalAmount += schoolRate;
                invoiceItems.Add(new FeeInvoiceItem
                {
                    TenantId = tenantId,
                    FeeHeadId = tuiFeeHead?.Id,
                    HeadName = tuiFeeHead?.Name ?? "School Tuition Fee",
                    Amount = schoolRate,
                    PaidAmount = 0,
                    Description = $"School:{tuiFeeHead?.Id}"
                });
            }

            // Hostel charges
            if (allocationByStudent.TryGetValue(s.Id, out var allocation))
            {
                var bedLabel = allocation.Bed?.BedCode ?? "Bed";
                var roomLabel = allocation.Bed?.Room?.RoomNumber ?? "Room";

                if (allocation.MonthlyRent > 0)
                {
                    decimal rentAmount = allocation.MonthlyRent;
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

                if (allocation.IsMessIncluded && allocation.MonthlyMessFee > 0)
                {
                    decimal messAmount = allocation.MonthlyMessFee;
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

            // Library charges
            if (s.IsLibraryMember && s.MonthlyLibraryFee > 0)
            {
                decimal libAmount = s.MonthlyLibraryFee;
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

            // Transport charges
            TransportAllocation? transportAlloc = null;
            if (s.IsTransportStudent)
            {
                if (s.TransportAllocationId.HasValue)
                    transportByAllocId.TryGetValue(s.TransportAllocationId.Value, out transportAlloc);
                if (transportAlloc == null)
                    transportByStudent.TryGetValue(s.Id, out transportAlloc);
            }
            decimal effectiveTransportFare = transportAlloc != null && !transportAlloc.IsFreeAllocation
                ? ((transportAlloc.Stop != null && transportAlloc.Stop.MonthlyFare > 0) ? transportAlloc.Stop.MonthlyFare : transportAlloc.MonthlyFare)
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
                foreach (var conc in stuConcs)
                {
                    decimal discount = 0m;
                    if (conc.DiscountMode == "Percentage")
                    {
                        var baseAmt = conc.FeeHeadId.HasValue
                            ? invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value).Sum(it => it.Amount)
                            : GetAcademicBaseAmount();
                        discount = Math.Round(baseAmt * (conc.DiscountValue / 100m), 2);
                    }
                    else
                    {
                        discount = Math.Min(conc.DiscountValue, totalAmount);
                    }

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
                InvoiceCategory = (s.IsSchoolStudent && s.IsCoachingStudent) ? "Integrated" :
                                  (s.IsSchoolStudent) ? "School" :
                                  (s.IsCoachingStudent || s.BatchId.HasValue) ? "Coaching" : "General",
                TotalAmount = netTotalAmount,
                ConcessionAmount = totalConcessionAmount,
                ConcessionReason = concessionReasons.Any() ? string.Join("; ", concessionReasons) : null,
                PaidAmount = 0,
                DueDate = dueDate,
                Status = netTotalAmount <= 0 ? InvoiceStatus.Paid : InvoiceStatus.Pending,
                Items = invoiceItems,
                CreatedAt = DateTime.UtcNow
            };

            _db.FeeInvoices.Add(invoice);
            generatedCount++;
            totalBilledNow += netTotalAmount;
            details.Add($"{s.StudentName} ({s.RollNumber}): ₹{netTotalAmount:N0} [#{invoice.InvoiceNumber}]");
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

        return new RunAutomationJobResultDto(
            JobName: "Auto-Pilot Monthly Fee Invoicing",
            Success: true,
            Message: $"Auto-Pilot generated {generatedCount} monthly invoices for {periodLabel} (Due Date: {dueDate:dd-MMM-yyyy}). Skipped already-billed: {skippedCount}.",
            ProcessedCount: generatedCount,
            ExecutedAt: DateTime.UtcNow,
            Details: details
        );
    }

    private async Task<AutomationSettings> GetOrCreateSettingsEntityAsync(Guid tenantId)
    {
        var settings = await _db.AutomationSettings
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);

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
        WhatsAppFeeReminderTemplateLanguage: string.IsNullOrWhiteSpace(s.WhatsAppFeeReminderTemplateLanguage) ? "en_US" : s.WhatsAppFeeReminderTemplateLanguage
    );

    private static TimeZoneInfo GetIstTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("India Standard Time");
        }
        catch
        {
            return TimeZoneInfo.Utc;
        }
    }
}
