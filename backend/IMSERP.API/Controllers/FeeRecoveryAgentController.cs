using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Enums;
using IMSERP.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/finance/fee-recovery-agent")]
[Authorize]
public class FeeRecoveryAgentController : ControllerBase
{
    private readonly IFeeRecoveryAgentService _agentService;
    private readonly IAiVoiceService _voiceService;
    private readonly IWhatsAppService _whatsAppService;
    private readonly IAutomationService _automationService;
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    public FeeRecoveryAgentController(
        IFeeRecoveryAgentService agentService,
        IAiVoiceService voiceService,
        IWhatsAppService whatsAppService,
        IAutomationService automationService,
        IIMSERPDbContext dbContext,
        ICurrentUserService currentUser)
    {
        _agentService = agentService;
        _voiceService = voiceService;
        _whatsAppService = whatsAppService;
        _automationService = automationService;
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    [HttpGet("automation-status")]
    public async Task<ActionResult<FeeDueAutomationStatusDto>> GetAutomationStatus()
    {
        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        var tenantCreds = await _dbContext.Tenants
            .AsNoTracking()
            .Where(t => t.Id == _currentUser.TenantId)
            .Select(t => new { t.WhatsAppPhoneId, t.WhatsAppAccessToken })
            .FirstOrDefaultAsync();
        var effectivePhoneId = !string.IsNullOrWhiteSpace(tenantCreds?.WhatsAppPhoneId)
            ? tenantCreds.WhatsAppPhoneId.Trim()
            : settings?.WhatsAppPhoneNumberId?.Trim();
        var effectiveToken = !string.IsNullOrWhiteSpace(tenantCreds?.WhatsAppAccessToken)
            ? tenantCreds.WhatsAppAccessToken.Trim()
            : settings?.WhatsAppCloudApiToken?.Trim();

        var isSuperAdmin = string.Equals(_currentUser.UserRole, nameof(UserRole.SuperAdmin), StringComparison.OrdinalIgnoreCase);

        return Ok(new FeeDueAutomationStatusDto(
            FeeDueRemindersEnabled: settings?.FeeDueRemindersEnabled ?? true,
            FeeDueVoiceNoteEnabled: settings?.FeeDueVoiceNoteEnabled ?? true,
            FeeDueVoiceGender: settings?.FeeDueVoiceGender ?? "Female",
            FeeDueReminderDayOfMonth: settings?.FeeDueReminderDayOfMonth ?? 10,
            FeeDueDaysPrior: settings?.FeeDueDaysPrior ?? 7,
            HasMetaCloudApiConfigured: !string.IsNullOrWhiteSpace(effectiveToken) && !string.IsNullOrWhiteSpace(effectivePhoneId),
            WhatsAppPhoneNumberId: isSuperAdmin ? effectivePhoneId : null,
            LastFeeReminderDate: settings?.LastFeeReminderDate
        ));
    }

    [HttpPut("automation-settings")]
    public async Task<ActionResult<FeeDueAutomationStatusDto>> UpdateAutomationSettings([FromBody] UpdateFeeDueAutomationSettingsDto dto)
    {
        var settings = await _dbContext.AutomationSettings
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        if (settings == null)
        {
            settings = new Domain.Entities.AutomationSettings
            {
                TenantId = _currentUser.TenantId,
                UpdatedAt = DateTime.UtcNow
            };
            _dbContext.AutomationSettings.Add(settings);
        }

        settings.FeeDueRemindersEnabled = dto.FeeDueRemindersEnabled;
        settings.FeeDueVoiceNoteEnabled = dto.FeeDueVoiceNoteEnabled;
        settings.FeeDueVoiceGender = dto.FeeDueVoiceGender ?? "Female";
        settings.FeeDueReminderDayOfMonth = dto.FeeDueReminderDayOfMonth > 0 ? dto.FeeDueReminderDayOfMonth : 10;
        if (dto.FeeDueDaysPrior.HasValue) settings.FeeDueDaysPrior = dto.FeeDueDaysPrior.Value;
        var isSuperAdmin = string.Equals(_currentUser.UserRole, nameof(UserRole.SuperAdmin), StringComparison.OrdinalIgnoreCase);
        if (isSuperAdmin)
        {
            if (dto.WhatsAppCloudApiToken != null) settings.WhatsAppCloudApiToken = dto.WhatsAppCloudApiToken.Trim();
            if (dto.WhatsAppPhoneNumberId != null) settings.WhatsAppPhoneNumberId = dto.WhatsAppPhoneNumberId.Trim();
            if (dto.WhatsAppBusinessAccountId != null) settings.WhatsAppBusinessAccountId = dto.WhatsAppBusinessAccountId.Trim();

            // Sync back to Tenant profile so Company / Tenant page and AutomationSettings always stay identical
            if (!string.IsNullOrWhiteSpace(dto.WhatsAppPhoneNumberId) || !string.IsNullOrWhiteSpace(dto.WhatsAppCloudApiToken))
            {
                var tenantEntity = await _dbContext.Tenants.FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
                if (tenantEntity != null)
                {
                    if (!string.IsNullOrWhiteSpace(dto.WhatsAppPhoneNumberId)) tenantEntity.WhatsAppPhoneId = dto.WhatsAppPhoneNumberId.Trim();
                    if (!string.IsNullOrWhiteSpace(dto.WhatsAppCloudApiToken)) tenantEntity.WhatsAppAccessToken = dto.WhatsAppCloudApiToken.Trim();
                }
            }
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new FeeDueAutomationStatusDto(
            FeeDueRemindersEnabled: settings.FeeDueRemindersEnabled,
            FeeDueVoiceNoteEnabled: settings.FeeDueVoiceNoteEnabled,
            FeeDueVoiceGender: settings.FeeDueVoiceGender,
            FeeDueReminderDayOfMonth: settings.FeeDueReminderDayOfMonth,
            FeeDueDaysPrior: settings.FeeDueDaysPrior,
            HasMetaCloudApiConfigured: !string.IsNullOrWhiteSpace(settings.WhatsAppCloudApiToken) && !string.IsNullOrWhiteSpace(settings.WhatsAppPhoneNumberId),
            WhatsAppPhoneNumberId: isSuperAdmin ? settings.WhatsAppPhoneNumberId : null,
            LastFeeReminderDate: settings.LastFeeReminderDate
        ));
    }

    [HttpPost("send-test-whatsapp")]
    public async Task<ActionResult<object>> SendTestWhatsApp([FromBody] SendDuesTestWhatsAppRequestDto request)
    {
        if (string.IsNullOrWhiteSpace(request.RecipientPhone))
            return BadRequest(new { message = "Recipient WhatsApp mobile number is required." });

        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        var instName = !string.IsNullOrWhiteSpace(tenant?.Name) ? tenant.Name : "विद्यालय प्रशासन";
        var amount = request.DueAmount > 0 ? request.DueAmount : 2500m;
        var sName = !string.IsNullOrWhiteSpace(request.StudentName) ? request.StudentName : "रोहित कुमार";
        var pName = !string.IsNullOrWhiteSpace(request.ParentName) ? request.ParentName : "राजेश कुमार";
        var cName = !string.IsNullOrWhiteSpace(request.ClassName) ? request.ClassName : "Class 10 (PCM)";
        var gender = !string.IsNullOrWhiteSpace(request.VoiceGender) ? request.VoiceGender : "Female";

        var ok = await _whatsAppService.SendFeeDueWithVoiceAsync(
            _currentUser.TenantId,
            request.RecipientPhone,
            sName,
            pName,
            cName,
            $"TEST-{DateTime.UtcNow:MMddHHmm}",
            amount,
            DateTime.UtcNow.Date.AddDays(3),
            null,
            true,
            gender
        );

        return Ok(new
        {
            success = ok,
            message = $"Test Dues Reminder with AI Hindi Voice ({gender}) successfully dispatched to {request.RecipientPhone}!"
        });
    }

    [HttpPost("trigger-automated-reminders")]
    public async Task<ActionResult<RunAutomationJobResultDto>> TriggerAutomatedReminders([FromQuery] int? daysPrior)
    {
        var result = await _automationService.ExecuteFeeDueRemindersAsync(_currentUser.TenantId, daysPrior);
        return Ok(result);
    }

    [HttpPost("preview-voice")]
    public async Task<ActionResult<PreviewDuesVoiceResultDto>> PreviewVoice([FromBody] PreviewDuesVoiceRequestDto request)
    {
        var dueDay = request.DueDay > 0 ? request.DueDay : 10;
        var month = !string.IsNullOrWhiteSpace(request.MonthName) ? request.MonthName : DateTime.UtcNow.ToString("MMMM yyyy");
        var instName = !string.IsNullOrWhiteSpace(request.InstituteName) ? request.InstituteName : "विद्यालय प्रशासन";

        var hasCustomScript = !string.IsNullOrWhiteSpace(request.CustomScript);
        var script = hasCustomScript
            ? request.CustomScript!.Trim()
            : _voiceService.BuildHindiScript(
                request.ParentName ?? "",
                request.StudentName ?? "",
                request.ClassName ?? "",
                request.DueAmount,
                month,
                dueDay,
                instName
            );

        byte[] audioBytes;
        if (hasCustomScript)
        {
            var voiceName = string.Equals(request.VoiceGender, "Male", StringComparison.OrdinalIgnoreCase)
                ? "hi-IN-MadhurNeural"
                : "hi-IN-SwaraNeural";
            audioBytes = await _voiceService.SynthesizeSpeechAsync(script, voiceName);
        }
        else
        {
            audioBytes = await _voiceService.GenerateDuesReminderVoiceAsync(
                request.ParentName ?? "",
                request.StudentName ?? "",
                request.ClassName ?? "",
                request.DueAmount,
                month,
                dueDay,
                instName,
                request.VoiceGender ?? "Female"
            );
        }

        var base64 = Convert.ToBase64String(audioBytes);
        return Ok(new PreviewDuesVoiceResultDto(
            HindiScript: script,
            AudioBase64: base64,
            ContentType: "audio/mpeg",
            ByteLength: audioBytes.Length
        ));
    }

    private record FeeVoiceSiblingInfo(
        string StudentName,
        string ClassName,
        decimal PreviousDue,
        decimal CurrentMonthDue,
        decimal DueAmount
    );

    private record FeeVoiceTargetDetails(
        Guid TenantId,
        Guid StudentId,
        string InstName,
        string StudentName,
        string ParentName,
        string ClassName,
        decimal PreviousDue,
        decimal CurrentMonthDue,
        decimal DueAmount,
        string PrevPeriodLabel,
        string CurrPeriodLabel,
        DateTime DueDate,
        string? ContactPhone,
        List<FeeVoiceSiblingInfo>? FamilySiblings = null,
        string? CustomHindiScript = null
    );

    private static string FormatInvoiceRangeLabel(IReadOnlyList<DateTime> dueDates)
    {
        if (dueDates.Count == 0) return string.Empty;
        var first = dueDates[0];
        var last = dueDates[^1];
        if (first.Year == last.Year && first.Month == last.Month)
            return first.ToString("MMMM yyyy");
        if (first.Year == last.Year)
            return $"{first:MMM}–{last:MMM yyyy}";
        return $"{first:MMM yyyy}–{last:MMM yyyy}";
    }

    private async Task<(decimal PreviousDue, decimal CurrentMonthDue, decimal DueAmount, string PrevPeriodLabel, string CurrPeriodLabel, DateTime? OldestDueDate, DateTime CurrentDueDate)> GetStudentFeeSummaryAsync(Guid studentId, decimal fallbackDue)
    {
        var istToday = DateTime.UtcNow.AddHours(5.5).Date;
        var currentMonthStart = new DateTime(istToday.Year, istToday.Month, 1);
        var currentMonthEnd = currentMonthStart.AddMonths(1).AddDays(-1);
        var fallbackCurrLabel = istToday.ToString("MMMM yyyy");

        if (studentId == Guid.Empty)
            return (0m, fallbackDue, fallbackDue, string.Empty, fallbackCurrLabel, null, istToday);

        var unpaid = await _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => i.StudentId == studentId &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0 &&
                        i.DueDate.Date <= currentMonthEnd)
            .OrderBy(i => i.DueDate)
            .Select(i => new { i.TotalAmount, i.PaidAmount, i.DueDate })
            .ToListAsync();

        if (unpaid.Count == 0)
            return (0m, fallbackDue, fallbackDue, string.Empty, fallbackCurrLabel, null, istToday);

        var prevUnpaid = unpaid.Where(i => i.DueDate.Date < currentMonthStart).ToList();
        var currUnpaid = unpaid.Where(i => i.DueDate.Date >= currentMonthStart && i.DueDate.Date <= currentMonthEnd).ToList();

        var previousDue = prevUnpaid.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
        var currentDue = currUnpaid.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
        var totalDue = previousDue + currentDue;

        var prevLabel = FormatInvoiceRangeLabel(prevUnpaid.Select(x => x.DueDate).ToList());
        var currLabel = currUnpaid.Count > 0
            ? FormatInvoiceRangeLabel(currUnpaid.Select(x => x.DueDate).ToList())
            : fallbackCurrLabel;
        var oldestDueDate = unpaid.FirstOrDefault()?.DueDate;
        var currentDueDate = currUnpaid.LastOrDefault()?.DueDate ?? unpaid.LastOrDefault()?.DueDate ?? istToday;

        return totalDue > 0
            ? (previousDue, currentDue, totalDue, prevLabel, currLabel, oldestDueDate, currentDueDate)
            : (0m, fallbackDue, fallbackDue, string.Empty, fallbackCurrLabel, null, istToday);
    }

    private static string NormalizeLast10Digits(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;
        var digits = new string(phone.Where(char.IsDigit).ToArray());
        return digits.Length >= 10 ? digits[^10..] : digits;
    }

    private static string CleanClassLabelForVoice(string? cls)
    {
        if (string.IsNullOrWhiteSpace(cls)) return string.Empty;
        var trimmed = cls.Trim();
        if (trimmed.StartsWith("Class ", StringComparison.OrdinalIgnoreCase))
            trimmed = trimmed.Substring(6).Trim();
        return trimmed;
    }

    private async Task<FeeVoiceTargetDetails?> ResolveVoiceTargetAsync(Guid targetId, bool includeFamily = false)
    {
        Guid studentId = Guid.Empty;
        Guid tenantId = Guid.Empty;
        decimal fallbackDue = 0m;
        DateTime fallbackDueDate = DateTime.UtcNow.Date.AddDays(7);
        string? classOverride = null;

        // 1. Check FeeRecoveryPlans by Id, InvoiceId, or StudentId
        var plan = await _dbContext.FeeRecoveryPlans
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(p => p.Invoice)
            .FirstOrDefaultAsync(p => p.Id == targetId || p.InvoiceId == targetId || p.StudentId == targetId);

        if (plan != null)
        {
            studentId = plan.StudentId;
            tenantId = plan.TenantId;
            fallbackDue = plan.TotalOverdueAmount;
            fallbackDueDate = plan.Invoice?.DueDate ?? fallbackDueDate;
            classOverride = plan.Invoice?.ClassName;
        }
        else
        {
            // 2. Check FeeInvoices directly by Id
            var invoice = await _dbContext.FeeInvoices
                .IgnoreQueryFilters()
                .AsNoTracking()
                .FirstOrDefaultAsync(i => i.Id == targetId);

            if (invoice != null)
            {
                studentId = invoice.StudentId;
                tenantId = invoice.TenantId;
                fallbackDue = invoice.DueAmount;
                fallbackDueDate = invoice.DueDate;
                classOverride = invoice.ClassName;
            }
            else
            {
                // 3. Fallback to Students directly by Id
                studentId = targetId;
            }
        }

        var student = await _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .FirstOrDefaultAsync(s => s.Id == studentId);

        if (student == null) return null;
        if (tenantId == Guid.Empty) tenantId = student.TenantId;

        var tenantObj = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == tenantId);
        var instName = !string.IsNullOrWhiteSpace(tenantObj?.Name) ? tenantObj.Name : "विद्यालय प्रशासन";
        var parentName = !string.IsNullOrWhiteSpace(student.ParentName) ? student.ParentName : "अभिभावक";
        var primaryClsRaw = !string.IsNullOrWhiteSpace(classOverride)
            ? classOverride
            : (student.Class != null
                ? (student.Section != null ? $"{student.Class.Name}-{student.Section.Name}" : student.Class.Name)
                : "General");
        var primaryCls = CleanClassLabelForVoice(primaryClsRaw);

        var primarySummary = await GetStudentFeeSummaryAsync(student.Id, fallbackDue);
        var primaryDueDate = primarySummary.OldestDueDate ?? fallbackDueDate;
        var currHindiLabel = AiHindiVoiceService.FormatPeriodRangeToHindi(primarySummary.CurrPeriodLabel);

        if (includeFamily)
        {
            var normPhone = NormalizeLast10Digits(student.ParentWhatsAppPhone);
            if (normPhone.Length == 10)
            {
                var candidateSiblings = await _dbContext.Students
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Where(s => s.TenantId == tenantId && s.Id != student.Id && s.IsActive)
                    .ToListAsync();

                var matchedSiblings = candidateSiblings
                    .Where(s => NormalizeLast10Digits(s.ParentWhatsAppPhone) == normPhone)
                    .ToList();

                var familyList = new List<FeeVoiceSiblingInfo>
                {
                    new(student.StudentName ?? "छात्र", primaryCls, primarySummary.PreviousDue, primarySummary.CurrentMonthDue, primarySummary.DueAmount)
                };

                DateTime earliestFamilyDue = primaryDueDate;
                foreach (var sib in matchedSiblings)
                {
                    var sibSummary = await GetStudentFeeSummaryAsync(sib.Id, 0m);
                    if (sibSummary.DueAmount <= 0) continue;
                    var sibCls = CleanClassLabelForVoice(sib.Class != null
                        ? (sib.Section != null ? $"{sib.Class.Name}-{sib.Section.Name}" : sib.Class.Name)
                        : "General");
                    familyList.Add(new FeeVoiceSiblingInfo(sib.StudentName ?? "छात्र", sibCls, sibSummary.PreviousDue, sibSummary.CurrentMonthDue, sibSummary.DueAmount));
                    if (sibSummary.OldestDueDate.HasValue && sibSummary.OldestDueDate.Value < earliestFamilyDue)
                    {
                        earliestFamilyDue = sibSummary.OldestDueDate.Value;
                    }
                }

                if (familyList.Count > 1)
                {
                    var famPrevTotal = Math.Round(familyList.Sum(x => x.PreviousDue));
                    var famCurrTotal = Math.Round(familyList.Sum(x => x.CurrentMonthDue));
                    var famTotalDue = Math.Round(familyList.Sum(x => x.DueAmount));
                    var parts = familyList.Select(m =>
                    {
                        var spokenCls = AiHindiVoiceService.FormatClassForHindiSpeech(m.ClassName);
                        var spokenStu = AiHindiVoiceService.NormalizePersonNameForHindiSpeech(m.StudentName, "छात्र");
                        var cStr = !string.IsNullOrWhiteSpace(spokenCls) ? $", {spokenCls}," : "";
                        var pAmt = Math.Round(m.PreviousDue);
                        var cAmt = Math.Round(m.CurrentMonthDue);
                        var tAmt = Math.Round(m.DueAmount);
                        if (pAmt > 0 && cAmt > 0)
                            return $"{spokenStu}{cStr} जिनका पिछला बकाया {pAmt} रुपए और वर्तमान माह की फीस {cAmt} रुपए, कुल {tAmt} रुपए है";
                        if (pAmt > 0)
                            return $"{spokenStu}{cStr} जिनका पिछला बकाया {pAmt} रुपए है";
                        return $"{spokenStu}{cStr} जिनकी वर्तमान माह ({currHindiLabel}) की फीस {cAmt} रुपए है";
                    }).ToList();
                    var spokenMembers = parts.Count > 1
                        ? $"{string.Join(", ", parts.Take(parts.Count - 1))} और {parts[^1]}"
                        : parts[0];

                    string totalClause;
                    if (famPrevTotal > 0 && famCurrTotal > 0)
                        totalClause = $"इस प्रकार सभी बच्चों का कुल पिछला बकाया {famPrevTotal} रुपए और वर्तमान माह ({currHindiLabel}) की फीस {famCurrTotal} रुपए मिलाकर कुल संयुक्त देय बकाया राशि {famTotalDue} रुपए देय है।";
                    else if (famPrevTotal > 0)
                        totalClause = $"इस प्रकार सभी बच्चों का कुल पिछला बकाया {famPrevTotal} रुपए देय है।";
                    else
                        totalClause = $"पिछले महीनों का कोई बकाया नहीं है, और वर्तमान माह ({currHindiLabel}) की कुल संयुक्त पारिवारिक देय राशि {famTotalDue} रुपए देय है।";

                    var cleanInstName = AiHindiVoiceService.PhoneticNormalize(instName);
                    var spokenParent = AiHindiVoiceService.NormalizePersonNameForHindiSpeech(parentName, "अभिभावक");
                    var familyScript = $"नमस्ते {spokenParent} जी! {cleanInstName} से सादर अनुरोध है। संस्थान रिकॉर्ड के अनुसार, आपके बच्चों — {spokenMembers}। {totalClause} कृपया बच्चों की नियमित पढ़ाई के लिए बकाया फीस समय पर संस्थान काउंटर पर या ऑनलाइन यू पी आई के माध्यम से जमा कराने का कष्ट करें। धन्यवाद!";

                    return new FeeVoiceTargetDetails(
                        TenantId: tenantId,
                        StudentId: student.Id,
                        InstName: instName,
                        StudentName: string.Join(" + ", familyList.Select(x => x.StudentName)),
                        ParentName: parentName,
                        ClassName: $"{familyList.Count} Siblings Combined",
                        PreviousDue: famPrevTotal,
                        CurrentMonthDue: famCurrTotal,
                        DueAmount: famTotalDue,
                        PrevPeriodLabel: famPrevTotal > 0 ? "Previous Months" : string.Empty,
                        CurrPeriodLabel: primarySummary.CurrPeriodLabel,
                        DueDate: earliestFamilyDue,
                        ContactPhone: tenantObj?.ContactPhone,
                        FamilySiblings: familyList,
                        CustomHindiScript: familyScript
                    );
                }
            }
        }

        var singleCustomScript = _voiceService.BuildDuesBreakdownHindiScript(
            parentName,
            student.StudentName ?? "प्रिय छात्र",
            primaryCls,
            primarySummary.PreviousDue,
            primarySummary.CurrentMonthDue,
            primarySummary.PrevPeriodLabel,
            primarySummary.CurrPeriodLabel,
            primarySummary.CurrentDueDate,
            instName
        );

        return new FeeVoiceTargetDetails(
            TenantId: tenantId,
            StudentId: student.Id,
            InstName: instName,
            StudentName: student.StudentName ?? "प्रिय छात्र",
            ParentName: parentName,
            ClassName: string.IsNullOrWhiteSpace(primaryCls) ? "General" : primaryCls,
            PreviousDue: primarySummary.PreviousDue,
            CurrentMonthDue: primarySummary.CurrentMonthDue,
            DueAmount: primarySummary.DueAmount,
            PrevPeriodLabel: primarySummary.PrevPeriodLabel,
            CurrPeriodLabel: primarySummary.CurrPeriodLabel,
            DueDate: primarySummary.CurrentDueDate,
            ContactPhone: tenantObj?.ContactPhone,
            FamilySiblings: null,
            CustomHindiScript: singleCustomScript
        );
    }

    [HttpGet("voice-script/{planId}")]
    public async Task<IActionResult> GetStudentVoiceScript(Guid planId, [FromQuery] bool family = false)
    {
        var target = await ResolveVoiceTargetAsync(planId, family);
        if (target == null)
            return NotFound(new { message = "Recovery plan, invoice, or student not found." });

        var monthName = target.DueDate.ToString("MMMM yyyy");
        var script = !string.IsNullOrWhiteSpace(target.CustomHindiScript)
            ? target.CustomHindiScript
            : _voiceService.BuildHindiScript(target.ParentName, target.StudentName, target.ClassName, target.DueAmount, monthName, target.DueDate.Day, target.InstName);

        return Ok(new
        {
            script,
            parentName = target.ParentName,
            studentName = target.StudentName,
            className = target.ClassName,
            dueAmount = target.DueAmount,
            previousDue = target.PreviousDue,
            currentMonthDue = target.CurrentMonthDue,
            dueDate = target.DueDate
        });
    }

    [AllowAnonymous]
    [HttpGet("student-voice/{planId}")]
    public async Task<IActionResult> GetStudentVoiceAudio(Guid planId, [FromQuery] string? gender = "Female", [FromQuery] bool family = false)
    {
        Response.Headers.CacheControl = "no-store, no-cache, must-revalidate";
        var target = await ResolveVoiceTargetAsync(planId, family);
        if (target == null)
            return NotFound(new { message = "Recovery plan, invoice, or student not found." });

        var monthName = target.DueDate.ToString("MMMM yyyy");
        var voiceGender = string.Equals(gender, "Male", StringComparison.OrdinalIgnoreCase) ? "Male" : "Female";

        byte[] audioBytes;
        if (!string.IsNullOrWhiteSpace(target.CustomHindiScript))
        {
            var voiceName = voiceGender == "Male" ? "hi-IN-MadhurNeural" : "hi-IN-SwaraNeural";
            audioBytes = await _voiceService.SynthesizeSpeechAsync(target.CustomHindiScript, voiceName);
        }
        else
        {
            audioBytes = await _voiceService.GenerateDuesReminderVoiceAsync(
                target.ParentName,
                target.StudentName,
                target.ClassName,
                target.DueAmount,
                monthName,
                target.DueDate.Day,
                target.InstName,
                voiceGender
            );
        }

        return File(audioBytes, "audio/mpeg", $"{target.StudentName}_fee_reminder.mp3", enableRangeProcessing: true);
    }

    [AllowAnonymous]
    [HttpGet("listen/{planId}")]
    public async Task<IActionResult> ListenStudentVoice(
        Guid planId, 
        [FromQuery] string? gender = "Female", 
        [FromQuery] string? format = null,
        [FromQuery] bool family = false)
    {
        // Publicly accessed from WhatsApp / external link: must bypass tenant query filters
        var target = await ResolveVoiceTargetAsync(planId, family);
        if (target == null)
            return NotFound("Fee reminder audio note not found.");

        var monthName = target.DueDate.ToString("MMMM yyyy");
        var voiceGender = string.Equals(gender, "Male", StringComparison.OrdinalIgnoreCase) ? "Male" : "Female";

        var isAudioStream = (format == "audio") ||
                            Request.Query.ContainsKey("audio") ||
                            Request.Query.ContainsKey("raw") ||
                            Request.Headers.Accept.ToString().StartsWith("audio/", StringComparison.OrdinalIgnoreCase);

        if (isAudioStream)
        {
            byte[] audioBytes;
            if (!string.IsNullOrWhiteSpace(target.CustomHindiScript))
            {
                var voiceName = voiceGender == "Male" ? "hi-IN-MadhurNeural" : "hi-IN-SwaraNeural";
                audioBytes = await _voiceService.SynthesizeSpeechAsync(target.CustomHindiScript, voiceName);
            }
            else
            {
                audioBytes = await _voiceService.GenerateDuesReminderVoiceAsync(
                    target.ParentName,
                    target.StudentName,
                    target.ClassName,
                    target.DueAmount,
                    monthName,
                    target.DueDate.Day,
                    target.InstName,
                    voiceGender
                );
            }

            return File(audioBytes, "audio/mpeg", $"{target.StudentName}_fee_reminder.mp3", enableRangeProcessing: true);
        }

        // Pre-warm audio cache in the background so <audio> starts playing immediately on click
        var prewarmScript = !string.IsNullOrWhiteSpace(target.CustomHindiScript)
            ? target.CustomHindiScript
            : _voiceService.BuildHindiScript(target.ParentName, target.StudentName, target.ClassName, target.DueAmount, monthName, target.DueDate.Day, target.InstName);
        var prewarmVoice = voiceGender == "Male" ? "hi-IN-MadhurNeural" : "hi-IN-SwaraNeural";
        _ = Task.Run(async () =>
        {
            try { await _voiceService.SynthesizeSpeechAsync(prewarmScript, prewarmVoice); }
            catch { /* ignore background prewarm failure */ }
        });

        // Return a modern, mobile-friendly HTML audio player page
        var html = GetBrandedAudioPlayerHtml(target, planId, voiceGender, family);
        return Content(html, "text/html; charset=utf-8");
    }

    private static string GetBrandedAudioPlayerHtml(
        FeeVoiceTargetDetails target,
        Guid planId,
        string gender,
        bool family)
    {
        var instName = target.InstName;
        var studentName = target.StudentName;
        var className = target.ClassName;
        var dueAmount = target.DueAmount;
        var prevDue = target.PreviousDue;
        var currDue = target.CurrentMonthDue;
        var prevLabel = string.IsNullOrWhiteSpace(target.PrevPeriodLabel) ? "Previous" : target.PrevPeriodLabel;
        var currLabel = string.IsNullOrWhiteSpace(target.CurrPeriodLabel) ? DateTime.UtcNow.AddHours(5.5).ToString("MMMM yyyy") : target.CurrPeriodLabel;
        var femaleActive = gender == "Female" ? "active" : "";
        var maleActive = gender == "Male" ? "active" : "";
        var familyQuery = family ? "&family=true" : "";
        var phoneHtml = !string.IsNullOrWhiteSpace(target.ContactPhone)
            ? $"<a href=\"tel:{target.ContactPhone}\" class=\"btn phone-btn\">📞 संस्थान से संपर्क करें ({target.ContactPhone})</a>"
            : "";
        var breakdownGridHtml = $@"<div class=""detail-item"">
          <span class=""detail-label"">पिछला बकाया ({prevLabel})</span>
          <span class=""detail-val"">₹{prevDue:N0}</span>
        </div>
        <div class=""detail-item"">
          <span class=""detail-label"">वर्तमान माह ({currLabel})</span>
          <span class=""detail-val"">₹{currDue:N0}</span>
        </div>
        <div class=""detail-item"" style=""grid-column: span 2; border-top: 1px dashed #cbd5e1; padding-top: 8px;"">
          <span class=""detail-label"">कुल देय बकाया ({currLabel} तक)</span>
          <span class=""detail-val due-amount"">₹{dueAmount:N0}</span>
        </div>";

        return $@"<!DOCTYPE html>
<html lang=""hi"">
<head>
  <meta charset=""UTF-8"">
  <meta name=""viewport"" content=""width=device-width, initial-scale=1.0"">
  <title>फीस भुगतान अनुस्मारक | {instName}</title>
  <link rel=""preconnect"" href=""https://fonts.googleapis.com"">
  <link rel=""preconnect"" href=""https://fonts.gstatic.com"" crossorigin>
  <link href=""https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"" rel=""stylesheet"">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      padding: 16px;
    }}
    .player-card {{
      background: #ffffff;
      border-radius: 20px;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04);
      max-width: 480px;
      width: 100%;
      overflow: hidden;
      border: 1px solid #e2e8f0;
    }}
    .card-header {{
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 24px;
      text-align: center;
      position: relative;
    }}
    .icon-badge {{
      width: 56px;
      height: 56px;
      background: #2563eb;
      color: #ffffff;
      border-radius: 16px;
      box-shadow: 0 8px 16px -2px rgba(37, 99, 235, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      margin: 0 auto 12px;
    }}
    .inst-name {{
      color: #1e3a8a;
      font-weight: 700;
      font-size: 1.25rem;
      letter-spacing: -0.01em;
      margin-bottom: 4px;
    }}
    .sub-title {{
      color: #3b82f6;
      font-size: 0.875rem;
      font-weight: 500;
    }}
    .card-body {{
      padding: 24px;
    }}
    .details-grid {{
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 20px;
    }}
    .detail-item {{
      display: flex;
      flex-direction: column;
    }}
    .detail-label {{
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      font-weight: 600;
      margin-bottom: 2px;
    }}
    .detail-val {{
      font-size: 0.95rem;
      font-weight: 700;
      color: #0f172a;
    }}
    .due-amount {{
      color: #dc2626;
      font-size: 1.15rem;
    }}
    .audio-wrapper {{
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      border: 1px solid #bbf7d0;
      border-radius: 16px;
      padding: 16px;
      margin-bottom: 20px;
      text-align: center;
    }}
    .audio-label {{
      font-size: 0.85rem;
      font-weight: 600;
      color: #166534;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }}
    audio {{
      width: 100%;
      height: 48px;
      border-radius: 30px;
      outline: none;
    }}
    .voice-toggles {{
      display: flex;
      gap: 8px;
      justify-content: center;
      margin-top: 12px;
    }}
    .voice-pill {{
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 0.78rem;
      font-weight: 600;
      text-decoration: none;
      color: #475569;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      transition: all 0.2s ease;
    }}
    .voice-pill.active {{
      background: #2563eb;
      color: #ffffff;
      border-color: #2563eb;
      box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
    }}
    .actions-list {{
      display: flex;
      flex-direction: column;
      gap: 10px;
    }}
    .btn {{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 18px;
      border-radius: 12px;
      font-size: 0.9rem;
      font-weight: 600;
      text-decoration: none;
      transition: all 0.2s ease;
      cursor: pointer;
    }}
    .download-btn {{
      background: #1e293b;
      color: #ffffff;
    }}
    .download-btn:hover {{
      background: #0f172a;
    }}
    .phone-btn {{
      background: #f8fafc;
      color: #0284c7;
      border: 1px solid #bae6fd;
    }}
    .phone-btn:hover {{
      background: #f0f9ff;
    }}
    .card-footer {{
      padding: 16px 24px;
      background: #f8fafc;
      border-top: 1px solid #f1f5f9;
      text-align: center;
      font-size: 0.75rem;
      color: #94a3b8;
    }}
  </style>
</head>
<body>
  <div class=""player-card"">
    <div class=""card-header"">
      <div class=""icon-badge"">🎙️</div>
      <div class=""inst-name"">{instName}</div>
      <div class=""sub-title"">आधिकारिक फीस अनुस्मारक वॉयस नोट</div>
    </div>
    <div class=""card-body"">
      <div class=""details-grid"">
        <div class=""detail-item"">
          <span class=""detail-label"">छात्र का नाम</span>
          <span class=""detail-val"">{studentName}</span>
        </div>
        <div class=""detail-item"">
          <span class=""detail-label"">कक्षा / क्लास</span>
          <span class=""detail-val"">{className}</span>
        </div>
        {breakdownGridHtml}
      </div>

      <div class=""audio-wrapper"">
        <div class=""audio-label"">
          <span>🔊</span> AI वॉयस संदेश सुनें
        </div>
        <audio controls autoplay preload=""auto"" src=""/api/finance/fee-recovery-agent/listen/{planId}?gender={gender}{familyQuery}&format=audio"">
          Your browser does not support the audio element.
        </audio>
        <div class=""voice-toggles"">
          <a href=""/api/finance/fee-recovery-agent/listen/{planId}?gender=Female{familyQuery}"" class=""voice-pill {femaleActive}"">♀️ Swara (महिला)</a>
          <a href=""/api/finance/fee-recovery-agent/listen/{planId}?gender=Male{familyQuery}"" class=""voice-pill {maleActive}"">♂️ Madhur (पुरुष)</a>
        </div>
      </div>

      <div class=""actions-list"">
        <a href=""/api/finance/fee-recovery-agent/listen/{planId}?gender={gender}{familyQuery}&format=audio"" download=""{studentName}_fee_reminder.mp3"" class=""btn download-btn"">
          📥 वॉयस नोट डाउनलोड करें (.mp3)
        </a>
        {phoneHtml}
      </div>
    </div>
    <div class=""card-footer"">
      © {DateTime.UtcNow.Year} {instName} • Autonomous AI Voice Reminder Engine
    </div>
  </div>
</body>
</html>";
    }

    [HttpGet("summary")]
    public async Task<ActionResult<FeeRecoverySummaryKpiDto>> GetSummary(
        [FromQuery] Guid? branchId,
        [FromQuery] string? academicScope = "All")
    {
        var targetBranch = branchId ?? _currentUser.BranchId;
        var summary = await _agentService.GetSummaryKpisAsync(_currentUser.TenantId, targetBranch, academicScope);
        return Ok(summary);
    }

    [HttpGet("plans")]
    public async Task<IActionResult> GetPlans(
        [FromQuery] Guid? branchId,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? batchId,
        [FromQuery] string? riskLevel,
        [FromQuery] string? status,
        [FromQuery] string? academicScope = "All",
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "overdue",
        [FromQuery] string? sortDirection = "desc",
        [FromQuery] int? pageNumber = null,
        [FromQuery] int? pageSize = null)
    {
        var targetBranch = branchId ?? _currentUser.BranchId;
        var pNum = pageNumber ?? 1;
        var pSize = pageSize ?? (pageNumber.HasValue ? 10 : 1000);
        var plans = await _agentService.GetPlansAsync(
            _currentUser.TenantId, targetBranch, classId, batchId, riskLevel, status,
            academicScope, search, sortBy, sortDirection, pNum, pSize);

        // Backward compatibility: If client did not send pageNumber (e.g. cached client expecting raw array), return Items directly
        if (!pageNumber.HasValue)
        {
            return Ok(plans.Items);
        }

        return Ok(plans);
    }

    [HttpPost("run-analysis")]
    public async Task<ActionResult<PagedResult<FeeRecoveryPlanItemDto>>> RunAnalysis([FromBody] RunFeeRecoveryAnalysisRequestDto request)
    {
        var targetBranch = request.BranchId ?? _currentUser.BranchId;
        var plans = await _agentService.RunAnalysisAsync(_currentUser.TenantId, targetBranch, request);
        return Ok(plans);
    }

    [HttpPost("dispatch-nudge")]
    public async Task<ActionResult<bool>> DispatchNudge([FromBody] DispatchRecoveryNudgeRequestDto request)
    {
        var ok = await _agentService.DispatchNudgeAsync(_currentUser.TenantId, _currentUser.BranchId, request);
        return Ok(ok);
    }

    [HttpPost("batch-dispatch-nudges")]
    public async Task<ActionResult<int>> BatchDispatchNudges([FromBody] BatchDispatchNudgesRequestDto request)
    {
        var count = await _agentService.BatchDispatchNudgesAsync(_currentUser.TenantId, _currentUser.BranchId, request);
        return Ok(count);
    }

    [HttpPost("record-promise")]
    public async Task<ActionResult<FeePromiseItemDto>> RecordPromise([FromBody] RecordPromiseToPayDto request)
    {
        string recorder = _currentUser.Username ?? _currentUser.UserRole ?? "Accounts Staff";
        var promise = await _agentService.RecordPromiseAsync(_currentUser.TenantId, _currentUser.BranchId, request, recorder);
        return Ok(promise);
    }

    [HttpGet("promises")]
    public async Task<ActionResult<List<FeePromiseItemDto>>> GetPromises(
        [FromQuery] Guid? branchId,
        [FromQuery] bool? pendingOnly,
        [FromQuery] string? academicScope = "All")
    {
        var targetBranch = branchId ?? _currentUser.BranchId;
        var promises = await _agentService.GetPromisesAsync(_currentUser.TenantId, targetBranch, pendingOnly, academicScope);
        return Ok(promises);
    }

    [HttpPut("promises/{id}")]
    public async Task<ActionResult<bool>> UpdatePromiseStatus(Guid id, [FromBody] UpdatePromiseStatusDto request)
    {
        var ok = await _agentService.UpdatePromiseStatusAsync(_currentUser.TenantId, id, request);
        return Ok(ok);
    }
}

