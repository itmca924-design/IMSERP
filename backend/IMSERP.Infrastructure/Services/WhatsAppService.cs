using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace IMSERP.Infrastructure.Services;

public class WhatsAppService : IWhatsAppService
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ILogger<WhatsAppService> _logger;
    private readonly IAiVoiceService _voiceService;
    private readonly HttpClient _httpClient;

    public WhatsAppService(
        IIMSERPDbContext dbContext,
        ILogger<WhatsAppService> logger,
        IAiVoiceService voiceService,
        HttpClient httpClient)
    {
        _dbContext = dbContext;
        _logger = logger;
        _voiceService = voiceService;
        _httpClient = httpClient;
    }

        private static bool IncludesSupportPhoneVariable(string? templateName) =>
            !string.IsNullOrWhiteSpace(templateName) &&
            (templateName.StartsWith("edu_desk_", StringComparison.OrdinalIgnoreCase) ||
             templateName.StartsWith("edu_dek_", StringComparison.OrdinalIgnoreCase) ||
             templateName.Contains("_v2", StringComparison.OrdinalIgnoreCase));

        /// <summary>
        /// Combines the dynamic support phone number and dynamic institute/school name
        /// (e.g. "9876543210 (RN Mission Public School)") for all Meta templates and alerts.
        /// </summary>
        private static string FormatSupportContactWithSchool(string? schoolName, string? contactPhone)
        {
            var cleanName = !string.IsNullOrWhiteSpace(schoolName) ? schoolName.Trim() : string.Empty;
            var cleanPhone = !string.IsNullOrWhiteSpace(contactPhone) ? contactPhone.Trim() : string.Empty;

            if (!string.IsNullOrWhiteSpace(cleanPhone) &&
                !string.Equals(cleanPhone, "N/A", StringComparison.OrdinalIgnoreCase))
            {
                return !string.IsNullOrWhiteSpace(cleanName)
                    ? $"{cleanPhone} ({cleanName})"
                    : cleanPhone;
            }

            return !string.IsNullOrWhiteSpace(cleanName) ? cleanName : "Administration Desk";
        }

        public async Task<bool> SendFeeReceiptAsync(Guid tenantId, string recipientPhone, string studentName, string receiptNo, decimal amount, decimal balanceDue, string? receiptUrl = null)
        {
            if (string.IsNullOrWhiteSpace(recipientPhone)) return false;
            var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
            var instName = tenantMeta.Name;
            var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
            var linkLine = !string.IsNullOrWhiteSpace(receiptUrl) ? $" Download Receipt: {receiptUrl}" : "";
            var content = $"*FEE RECEIPT ACKNOWLEDGMENT*\nDear Parent, We have received payment of *₹{amount:N2}* for *{studentName}*. Receipt No: #{receiptNo}. Remaining Balance Due: ₹{balanceDue:N2}.{linkLine}\nSupport: {supportContact}\nThank you!";

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings != null && !settings.WhatsAppFeeReceiptsEnabled) return false;
        var istNow = DateTime.UtcNow.AddHours(5).AddMinutes(30);

        var useLinkTemplate = (settings?.WhatsAppFeeReceiptLinkEnabled ?? true) &&
                              !string.IsNullOrWhiteSpace(settings?.WhatsAppFeeReceiptLinkTemplateName) &&
                              !string.IsNullOrWhiteSpace(receiptUrl);

        var templateName = useLinkTemplate
            ? settings!.WhatsAppFeeReceiptLinkTemplateName
            : settings?.WhatsAppFeeReceiptTemplateName;

        var templateLang = useLinkTemplate
            ? (settings!.WhatsAppFeeReceiptLinkTemplateLanguage ?? settings.WhatsAppFeeReceiptTemplateLanguage)
            : settings?.WhatsAppFeeReceiptTemplateLanguage;

        var hasSupportPhoneVar = IncludesSupportPhoneVariable(templateName);

        // edu_desk_fee_receipt_link_utility / _v2 (7 vars): [paid_amount, student_name, receipt_no, payment_date, school_name, receipt_link, contact_phone]
        // edu_desk_fee_receipt_confirmation_utility / _v2 (6 vars): [paid_amount, student_name, receipt_no, payment_date, school_name, contact_phone]
        // Legacy v1 templates keep their original 6 / 5 var counts for zero-downtime backward compatibility.
        var templateParams = useLinkTemplate
            ? (hasSupportPhoneVar
                ? new[]
                {
                    $"₹{amount:N0}",
                    studentName,
                    receiptNo,
                    istNow.ToString("dd-MMM-yyyy"),
                    instName,
                    receiptUrl!,
                    supportContact
                }
                : new[]
                {
                    $"₹{amount:N0}",
                    studentName,
                    receiptNo,
                    istNow.ToString("dd-MMM-yyyy"),
                    instName,
                    receiptUrl!
                })
            : (hasSupportPhoneVar
                ? new[]
                {
                    $"₹{amount:N0}",
                    studentName,
                    receiptNo,
                    istNow.ToString("dd-MMM-yyyy"),
                    instName,
                    supportContact
                }
                : new[]
                {
                    $"₹{amount:N0}",
                    studentName,
                    receiptNo,
                    istNow.ToString("dd-MMM-yyyy"),
                    instName
                });

        return await SendMetaOrLogAsync(
            tenantId,
            recipientPhone,
            studentName,
            MessageType.FeeReceipt,
            content,
            templateName,
            templateLang,
            templateParams,
            settings);
    }

    public async Task<bool> SendFeeReminderAsync(Guid tenantId, string recipientPhone, string studentName, string invoiceNo, decimal amountDue, DateTime dueDate)
    {
        if (string.IsNullOrWhiteSpace(recipientPhone)) return false;
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var content = $"*FEE DUE REMINDER*\nDear Parent, This is a gentle reminder that fee of *₹{amountDue:N2}* for *{studentName}* (Inv: #{invoiceNo}) is due on *{dueDate:dd-MMM-yyyy}*. Kindly pay at the earliest.\nSupport: {supportContact}";

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings != null && !settings.FeeDueRemindersEnabled) return false;

        // edu_desk_due_reminder_utility (7 vars): [due_amount, student_name, class_section, fee_month, due_date, school_name, contact_phone]
        // Legacy school_fee_due_utility (6 vars): [due_amount, student_name, class_section, fee_month, due_date, school_name]
        var templateParams = IncludesSupportPhoneVariable(settings?.WhatsAppFeeReminderTemplateName)
            ? new[]
            {
                $"₹{amountDue:N0}",
                studentName,
                "School",
                dueDate.ToString("MMMM yyyy"),
                dueDate.ToString("dd-MMM-yyyy"),
                instName,
                supportContact
            }
            : new[]
            {
                $"₹{amountDue:N0}",
                studentName,
                "School",
                dueDate.ToString("MMMM yyyy"),
                dueDate.ToString("dd-MMM-yyyy"),
                instName
            };

        return await SendMetaOrLogAsync(
            tenantId,
            recipientPhone,
            studentName,
            MessageType.FeeReminder,
            content,
            settings?.WhatsAppFeeReminderTemplateName,
            settings?.WhatsAppFeeReminderTemplateLanguage,
            templateParams,
            settings);
    }

    public async Task<bool> SendAutoPilotInvoiceAlertAsync(
        Guid tenantId,
        string recipientPhone,
        string instituteName,
        string periodLabel,
        int generatedCount,
        decimal totalBilledAmount,
        DateTime dueDate)
    {
        if (string.IsNullOrWhiteSpace(recipientPhone)) return false;

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings != null && !settings.WhatsAppAutoPilotInvoiceAlertEnabled) return false;

        var instName = !string.IsNullOrWhiteSpace(instituteName) ? instituteName.Trim() : "Institute";
        var countStr = generatedCount.ToString();
        var totalStr = $"₹{totalBilledAmount:N0}";
        var dueStr = dueDate.ToString("dd-MMM-yyyy");

        var content = $"Hello {instName}, Auto-Pilot monthly fee invoicing for {periodLabel} is complete. Total Invoices Generated: {countStr}, Total Billed Amount: {totalStr}, Due Date: {dueStr}. Please review in your ERP Fee Collection dashboard.";

        var templateName = !string.IsNullOrWhiteSpace(settings?.WhatsAppAutoPilotInvoiceTemplateName)
            ? settings.WhatsAppAutoPilotInvoiceTemplateName.Trim()
            : null;
        var templateLang = !string.IsNullOrWhiteSpace(settings?.WhatsAppAutoPilotInvoiceTemplateLanguage)
            ? settings.WhatsAppAutoPilotInvoiceTemplateLanguage.Trim()
            : "en";

        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var resolvedInstName = !string.IsNullOrWhiteSpace(instituteName) ? instName : tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(resolvedInstName, tenantMeta.ContactPhone);
        content = $"Hello {instName}, Auto-Pilot monthly fee invoicing for {periodLabel} is complete. Total Invoices Generated: {countStr}, Total Billed Amount: {totalStr}, Due Date: {dueStr}. Please review in your ERP Fee Collection dashboard.\nSupport: {supportContact}";
        // edu_desk_autopilot_utility (6 vars): [institute_name, period_label, invoice_count, total_billed_amount, due_date, contact_phone]
        // Legacy monthly_autopilot_invoice_alert (5 vars): [institute_name, period_label, invoice_count, total_billed_amount, due_date]
        var templateParams = IncludesSupportPhoneVariable(templateName)
            ? new[] { instName, periodLabel, countStr, totalStr, dueStr, supportContact }
            : new[] { instName, periodLabel, countStr, totalStr, dueStr };

        return await SendMetaOrLogAsync(
            tenantId,
            recipientPhone,
            instName,
            MessageType.FeeReminder,
            content,
            templateName,
            templateLang,
            templateParams,
            settings);
    }

    public async Task<bool> SendDemandBillAsync(
        Guid tenantId,
        string recipientPhone,
        string studentNames,
        string classNames,
        string periodLabel,
        decimal totalDue,
        string? demandBillUrl = null)
    {
        if (string.IsNullOrWhiteSpace(recipientPhone)) return false;

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings == null || !settings.WhatsAppDemandBillOnPrintEnabled) return false;

        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var amountStr = $"₹{totalDue:N0}";
        var linkLine = !string.IsNullOrWhiteSpace(demandBillUrl) ? $" View/Download Demand Bill: {demandBillUrl}" : "";
        var content = $"*FEE DEMAND BILL ({periodLabel})*\nDear Parent, Total fee due for *{studentNames}* ({classNames}) is *{amountStr}*.{linkLine}\nSupport: {supportContact}";

        var hasDedicatedTemplate = !string.IsNullOrWhiteSpace(settings.WhatsAppDemandBillTemplateName);
        var templateName = hasDedicatedTemplate
            ? settings.WhatsAppDemandBillTemplateName!.Trim()
            : settings.WhatsAppFeeReminderTemplateName;
        var templateLang = hasDedicatedTemplate
            ? (!string.IsNullOrWhiteSpace(settings.WhatsAppDemandBillTemplateLanguage) ? settings.WhatsAppDemandBillTemplateLanguage.Trim() : "en")
            : (!string.IsNullOrWhiteSpace(settings.WhatsAppFeeReminderTemplateLanguage) ? settings.WhatsAppFeeReminderTemplateLanguage.Trim() : "en");

        // Dedicated template school_demand_bill_link_v1 (7 vars):
        // [total_due, student_names, class_names, period_label, school_name, demand_bill_link, contact_phone]
        // Fallback school_fee_due_msg (6 vars):
        // [due_amount, student_name, class_section, fee_month, due_date, school_name]
        var templateParams = hasDedicatedTemplate
            ? new[]
            {
                amountStr,
                studentNames,
                classNames,
                periodLabel,
                instName,
                demandBillUrl ?? "-",
                supportContact
            }
            : (IncludesSupportPhoneVariable(templateName)
                ? new[]
                {
                    amountStr,
                    studentNames,
                    classNames,
                    periodLabel,
                    "Immediate / Due Now",
                    instName,
                    supportContact
                }
                : new[]
                {
                    amountStr,
                    studentNames,
                    classNames,
                    periodLabel,
                    "Immediate / Due Now",
                    instName
                });

        return await SendMetaOrLogAsync(
            tenantId,
            recipientPhone,
            studentNames,
            MessageType.FeeReminder,
            content,
            templateName,
            templateLang,
            templateParams,
            settings);
    }

    public async Task<bool> SendFeeDueWithVoiceAsync(
        Guid tenantId,
        string recipientPhone,
        string studentName,
        string? parentName,
        string? className,
        string invoiceNo,
        decimal amountDue,
        DateTime dueDate,
        string? upiPaymentUrl = null,
        bool includeVoiceNote = true,
        string voiceGender = "Female",
        Guid? targetId = null,
        decimal? previousDueAmount = null,
        decimal? currentMonthDueAmount = null,
        string? previousPeriodLabel = null,
        string? currentPeriodLabel = null,
        string? fullPeriodLabel = null,
        bool isFamilyCombined = false,
        string? customDuesSection = null,
        string? customTemplateAmountText = null)
    {
        var result = await SendFeeDueWithVoiceDetailedAsync(
            tenantId,
            recipientPhone,
            studentName,
            parentName,
            className,
            invoiceNo,
            amountDue,
            dueDate,
            upiPaymentUrl,
            includeVoiceNote,
            voiceGender,
            targetId,
            previousDueAmount,
            currentMonthDueAmount,
            previousPeriodLabel,
            currentPeriodLabel,
            fullPeriodLabel,
            isFamilyCombined,
            customDuesSection,
            customTemplateAmountText);
        return result.Success;
    }

    public async Task<WhatsAppDispatchResultDto> SendFeeDueWithVoiceDetailedAsync(
        Guid tenantId,
        string recipientPhone,
        string studentName,
        string? parentName,
        string? className,
        string invoiceNo,
        decimal amountDue,
        DateTime dueDate,
        string? upiPaymentUrl = null,
        bool includeVoiceNote = true,
        string voiceGender = "Female",
        Guid? targetId = null,
        decimal? previousDueAmount = null,
        decimal? currentMonthDueAmount = null,
        string? previousPeriodLabel = null,
        string? currentPeriodLabel = null,
        string? fullPeriodLabel = null,
        bool isFamilyCombined = false,
        string? customDuesSection = null,
        string? customTemplateAmountText = null,
        CancellationToken cancellationToken = default)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var pName = !string.IsNullOrWhiteSpace(parentName) ? parentName : "अभिभावक";
        var cName = !string.IsNullOrWhiteSpace(className) ? className : "कक्षा";
        var monthName = !string.IsNullOrWhiteSpace(fullPeriodLabel) ? fullPeriodLabel : dueDate.ToString("MMMM yyyy");
        var dueDay = dueDate.Day;

        var prevDue = previousDueAmount ?? 0m;
        var currDue = currentMonthDueAmount ?? (prevDue > 0 ? Math.Max(0m, amountDue - prevDue) : amountDue);
        var prevLabel = !string.IsNullOrWhiteSpace(previousPeriodLabel) ? previousPeriodLabel : "Previous Months";
        var currLabel = !string.IsNullOrWhiteSpace(currentPeriodLabel) ? currentPeriodLabel : dueDate.ToString("MMMM yyyy");

        var upiBlock = !string.IsNullOrWhiteSpace(upiPaymentUrl)
            ? $"\n📲 त्वरित UPI भुगतान लिंक: {upiPaymentUrl}\n"
            : "";

        string duesSection;
        if (!string.IsNullOrWhiteSpace(customDuesSection))
        {
            duesSection = customDuesSection;
        }
        else if (prevDue > 0 && currDue > 0)
        {
            duesSection =
                $"आपके सुपुत्र/सुपुत्री *{studentName}* ({cName}) की कुल देय फीस का विवरण नीचे दिया गया है:\n\n" +
                $"📊 *बकाया फीस विवरण (Dues Breakdown):*\n" +
                $"• पिछला बकाया ({prevLabel}): *₹{prevDue:N0}*\n" +
                $"• वर्तमान माह ({currLabel}): *₹{currDue:N0}*\n" +
                $"━━━━━━━━━━━━━━━━━━\n" +
                $"💰 *कुल देय राशि (Total Due till {currLabel}): ₹{amountDue:N0}*";
        }
        else if (prevDue > 0 && currDue <= 0)
        {
            duesSection =
                $"आपके सुपुत्र/सुपुत्री *{studentName}* ({cName}) की बकाया फीस का विवरण नीचे दिया गया है:\n\n" +
                $"📊 *बकाया फीस विवरण (Dues Breakdown):*\n" +
                $"• पिछला बकाया ({prevLabel}): *₹{prevDue:N0}*\n" +
                $"• वर्तमान माह ({currLabel}): *₹0 (जमा)*\n" +
                $"━━━━━━━━━━━━━━━━━━\n" +
                $"💰 *कुल देय राशि (Total Due till {currLabel}): ₹{amountDue:N0}*";
        }
        else
        {
            duesSection =
                $"आपके सुपुत्र/सुपुत्री *{studentName}* ({cName}) की *{currLabel}* तक देय फीस का विवरण नीचे दिया गया है:\n\n" +
                $"📊 *बकाया फीस विवरण (Dues Breakdown):*\n" +
                $"• पिछला बकाया: *₹0 (कोई पिछला बकाया नहीं)*\n" +
                $"• वर्तमान माह ({currLabel}): *₹{currDue:N0}*\n" +
                $"━━━━━━━━━━━━━━━━━━\n" +
                $"💰 *कुल देय राशि (Total Due till {currLabel}): ₹{amountDue:N0}*";
        }

        var content = $"🔔 *फीस भुगतान अनुस्मारक | FEE PAYMENT NOTICE*\n\n" +
                      $"नमस्ते {pName} जी,\n" +
                      $"{instName} से सादर अनुरोध है कि {duesSection}\n\n" +
                      $"📅 नियत देय तिथि: *{dueDate:dd-MMM-yyyy}*\n" +
                      $"🧾 इनवॉइस संख्या: *#{invoiceNo}*{upiBlock}\n\n" +
                      (includeVoiceNote ? "🎙️ *(कृपया इस संदेश के साथ प्रेषित AI वॉयस मैसेज भी अवश्य सुनें)*\n\n" : "") +
                      $"कृपया समय पर फीस जमा कराकर सहयोग प्रदान करें।\nधन्यवाद,\n*{instName}*\n📞 सहायता / Support: {supportContact}";

        var templateAmountText = !string.IsNullOrWhiteSpace(customTemplateAmountText)
            ? customTemplateAmountText
            : (prevDue > 0 && currDue > 0
                ? $"₹{amountDue:N0} (Prev {prevLabel}: ₹{prevDue:N0} + Curr {currLabel}: ₹{currDue:N0})"
                : (prevDue > 0
                    ? $"₹{amountDue:N0} (Prev {prevLabel}: ₹{prevDue:N0} + Curr {currLabel}: ₹0)"
                    : $"₹{amountDue:N0} (Prev: ₹0 + Curr {currLabel}: ₹{currDue:N0})"));

        byte[]? audioBytes = null;
        if (includeVoiceNote)
        {
            try
            {
                if (!isFamilyCombined && (previousDueAmount.HasValue || currentMonthDueAmount.HasValue))
                {
                    audioBytes = await _voiceService.GenerateDuesBreakdownVoiceAsync(
                        pName,
                        studentName,
                        cName,
                        prevDue,
                        currDue,
                        prevLabel,
                        currLabel,
                        dueDate,
                        instName,
                        voiceGender
                    );
                }
                else
                {
                    audioBytes = await _voiceService.GenerateDuesReminderVoiceAsync(
                        pName,
                        studentName,
                        cName,
                        amountDue,
                        monthName,
                        dueDay,
                        instName,
                        voiceGender
                    );
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "[WhatsAppService] AI Voice note generation error for {StudentName}", studentName);
            }
        }

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        if (settings != null && !settings.FeeDueRemindersEnabled)
        {
            return new WhatsAppDispatchResultDto(
                Success: false,
                SentViaMeta: false,
                HttpStatusCode: null,
                MetaErrorCode: null,
                MetaErrorSubcode: null,
                ErrorSummary: "Fee due reminders are disabled for this tenant.",
                RawMetaResponse: null,
                ShouldAbortBatch: false,
                Wamid: null);
        }

        var normalizedPhone = NormalizePhone(recipientPhone);
        string deliveryStatus = "Delivered (Gateway Logged)";
        string? capturedWamid = null;
        string deliveryState = "Accepted";
        string? failureReason = null;
        bool sentViaMeta = false;
        MetaApiSendResult? detailedMetaResult = null;

        // Try Meta Cloud API if configured (prioritizing Company / Tenant page credentials, fallback to AutomationSettings)
        var (metaPhoneId, metaAccessToken) = await ResolveMetaCredentialsAsync(tenantId, settings);
        if (!string.IsNullOrWhiteSpace(metaAccessToken) &&
            !string.IsNullOrWhiteSpace(metaPhoneId))
        {
            sentViaMeta = true;
            bool usedVoiceLinkTemplate = false;
            var useVoiceTemplate = includeVoiceNote &&
                                   (settings?.FeeDueVoiceNoteEnabled ?? false) &&
                                   !string.IsNullOrWhiteSpace(settings?.WhatsAppFeeDueVoiceTemplateName) &&
                                   targetId.HasValue &&
                                   !string.IsNullOrWhiteSpace(tenantMeta.Website);

            if (useVoiceTemplate)
            {
                var voiceLangCode = !string.IsNullOrWhiteSpace(settings!.WhatsAppFeeDueVoiceTemplateLanguage)
                    ? settings.WhatsAppFeeDueVoiceTemplateLanguage.Trim()
                    : "en";
                var voiceUrl = $"{tenantMeta.Website}/api/finance/fee-recovery-agent/listen/{targetId!.Value}?gender={Uri.EscapeDataString(voiceGender)}{(isFamilyCombined ? "&family=true" : "")}";
                // edu_desk_fee_due_voice_link_utility (8 vars): [due_amount, student, class, month, due_date, school_name, voice_link, contact_phone]
                var voiceTemplateParams = new[]
                {
                    templateAmountText,
                    studentName,
                    cName,
                    monthName,
                    dueDate.ToString("dd-MMM-yyyy"),
                    instName,
                    voiceUrl,
                    supportContact
                };
                detailedMetaResult = await DispatchMetaCloudTemplateDetailedAsync(
                    metaPhoneId,
                    metaAccessToken,
                    normalizedPhone,
                    settings.WhatsAppFeeDueVoiceTemplateName!.Trim(),
                    voiceLangCode,
                    voiceTemplateParams,
                    cancellationToken
                );
                usedVoiceLinkTemplate = detailedMetaResult.Success;
            }
            else if (!string.IsNullOrWhiteSpace(settings?.WhatsAppFeeReminderTemplateName))
            {
                var langCode = !string.IsNullOrWhiteSpace(settings!.WhatsAppFeeReminderTemplateLanguage)
                    ? settings.WhatsAppFeeReminderTemplateLanguage.Trim()
                    : "en";
                // edu_desk_due_reminder_utility (7 vars) vs legacy school_fee_due_utility (6 vars)
                var templateParams = IncludesSupportPhoneVariable(settings.WhatsAppFeeReminderTemplateName)
                    ? new[]
                    {
                        templateAmountText,
                        studentName,
                        cName,
                        monthName,
                        dueDate.ToString("dd-MMM-yyyy"),
                        instName,
                        supportContact
                    }
                    : new[]
                    {
                        templateAmountText,
                        studentName,
                        cName,
                        monthName,
                        dueDate.ToString("dd-MMM-yyyy"),
                        instName
                    };
                detailedMetaResult = await DispatchMetaCloudTemplateDetailedAsync(
                    metaPhoneId,
                    metaAccessToken,
                    normalizedPhone,
                    settings.WhatsAppFeeReminderTemplateName.Trim(),
                    langCode,
                    templateParams,
                    cancellationToken
                );
            }
            else
            {
                detailedMetaResult = await DispatchMetaCloudApiDetailedAsync(
                    metaPhoneId,
                    metaAccessToken,
                    normalizedPhone,
                    content,
                    cancellationToken
                );
            }

            capturedWamid = detailedMetaResult.Wamid;
            deliveryState = detailedMetaResult.Success ? "Accepted" : "Failed";
            failureReason = detailedMetaResult.ErrorSummary;
            if (!string.IsNullOrWhiteSpace(failureReason) && failureReason.Length > 490)
            {
                failureReason = failureReason[..490];
            }

            deliveryStatus = usedVoiceLinkTemplate
                ? "Delivered (Meta Cloud API + Voice Link)"
                : (detailedMetaResult.Success
                    ? "Delivered (Meta Cloud API)"
                    : (detailedMetaResult.ShouldAbortBatch ? "Failed (Meta Kill-Switch)" : "Failed (Meta API Rejected)"));

            if (detailedMetaResult.Success && !usedVoiceLinkTemplate && includeVoiceNote && audioBytes != null && audioBytes.Length > 0)
            {
                var voiceSent = await DispatchMetaCloudAudioAsync(
                    metaPhoneId,
                    metaAccessToken,
                    normalizedPhone,
                    audioBytes
                );
                if (voiceSent)
                {
                    deliveryStatus = "Delivered (Meta Cloud API + Voice)";
                }
            }
        }

        var voiceLogSuffix = audioBytes != null
            ? $"\n[AI Voice Note Attached: {audioBytes.Length / 1024} KB, Voice: {voiceGender}]"
            : (deliveryStatus.Contains("Voice", StringComparison.OrdinalIgnoreCase)
                ? $"\n[AI Voice Note Attached: Voice Link, Voice: {voiceGender}]"
                : "");
        var logContent = content + voiceLogSuffix;

        var log = new WhatsAppLog
        {
            TenantId = tenantId,
            RecipientPhone = recipientPhone,
            StudentName = studentName,
            MessageType = MessageType.FeeReminder,
            Content = logContent,
            Status = deliveryStatus,
            SentAt = DateTime.UtcNow,
            MetaMessageId = capturedWamid,
            DeliveryState = deliveryState,
            FailureReason = failureReason
        };

        _dbContext.WhatsAppLogs.Add(log);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return new WhatsAppDispatchResultDto(
            Success: !sentViaMeta || (detailedMetaResult?.Success ?? false),
            SentViaMeta: sentViaMeta,
            HttpStatusCode: detailedMetaResult?.HttpStatusCode,
            MetaErrorCode: detailedMetaResult?.MetaErrorCode,
            MetaErrorSubcode: detailedMetaResult?.MetaErrorSubcode,
            ErrorSummary: detailedMetaResult?.ErrorSummary,
            RawMetaResponse: detailedMetaResult?.RawBody,
            ShouldAbortBatch: detailedMetaResult?.ShouldAbortBatch ?? false,
            Wamid: capturedWamid);
    }

    public async Task<WhatsAppTestResultDto> TestWhatsAppGatewayAsync(Guid tenantId, string recipientPhone, string? testMessage = null)
    {
        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var normPhone = NormalizePhone(recipientPhone);
        var rawMsg = testMessage ?? $"*IMSERP WhatsApp Gateway Test*\nInstitute: {instName}\nTime: {DateTime.UtcNow:dd-MMM-yyyy HH:mm:ss} UTC\nStatus: Active and Ready for Automated Dues & AI Voice Reminders.";
        var msg = rawMsg.Contains("Support:", StringComparison.OrdinalIgnoreCase)
            ? rawMsg
            : $"{rawMsg}\n📞 Support: {supportContact}";

        var (metaPhoneId, metaAccessToken) = await ResolveMetaCredentialsAsync(tenantId, settings);
        bool hasMeta = !string.IsNullOrWhiteSpace(metaAccessToken) &&
            !string.IsNullOrWhiteSpace(metaPhoneId);

        if (hasMeta)
        {
            var sent = await DispatchMetaCloudApiAsync(metaPhoneId!, metaAccessToken!, normPhone, msg);
            var mode = sent ? "Meta WhatsApp Cloud API (Active Live Dispatch)" : "Meta Cloud API (Error - Token/Phone ID validation failed)";
            
            var log = new WhatsAppLog
            {
                TenantId = tenantId,
                RecipientPhone = recipientPhone,
                StudentName = "Gateway Health Check",
                MessageType = MessageType.Announcement,
                Content = msg,
                Status = sent ? "Delivered (Meta Cloud API)" : "Failed (Meta API)",
                SentAt = DateTime.UtcNow
            };
            _dbContext.WhatsAppLogs.Add(log);
            await _dbContext.SaveChangesAsync();

            return new WhatsAppTestResultDto(
                Success: sent,
                Message: sent ? $"Test WhatsApp successfully sent to {normPhone} via Meta Cloud API." : "Meta Cloud API dispatch failed. Please verify Phone Number ID and Access Token in Automation Settings.",
                RecipientPhone: normPhone,
                GatewayMode: mode,
                SentAt: DateTime.UtcNow
            );
        }
        else
        {
            // Fallback simulated gateway mode
            var log = new WhatsAppLog
            {
                TenantId = tenantId,
                RecipientPhone = recipientPhone,
                StudentName = "Gateway Health Check",
                MessageType = MessageType.Announcement,
                Content = msg,
                Status = "Delivered (Gateway Logged)",
                SentAt = DateTime.UtcNow
            };
            _dbContext.WhatsAppLogs.Add(log);
            await _dbContext.SaveChangesAsync();

            return new WhatsAppTestResultDto(
                Success: true,
                Message: $"WhatsApp Gateway logger is ACTIVE. (Meta Cloud API credentials not configured yet — logged internally with audit trail. Add Meta Cloud API Token & Phone ID in Settings to enable direct mobile delivery).",
                RecipientPhone: recipientPhone,
                GatewayMode: "Simulated Gateway Logger",
                SentAt: DateTime.UtcNow
            );
        }
    }

    public async Task<bool> SendTestMarksReportAsync(Guid tenantId, string recipientPhone, string studentName, string testTitle, decimal marksObtained, decimal maxMarks, int rank)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var supportContact = FormatSupportContactWithSchool(tenantMeta.Name, tenantMeta.ContactPhone);
        var percentage = maxMarks > 0 ? (marksObtained / maxMarks) * 100 : 0;
        var content = $"*TEST PERFORMANCE REPORT*\nDear Parent, *{studentName}* scored *{marksObtained}/{maxMarks}* ({percentage:F1}%) in *{testTitle}*. Class Rank: *#{rank}*. Keep supporting your child's learning!\n📞 Support: {supportContact}";
        
        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.TestMarks, content);
    }

    public async Task<bool> SendAnnualExamReportAsync(Guid tenantId, string recipientPhone, string studentName, string examTitle, string academicYear, decimal totalObtained, decimal totalMax, decimal percentage, string grade, string resultStatus, int? rank)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var supportContact = FormatSupportContactWithSchool(tenantMeta.Name, tenantMeta.ContactPhone);
        var rankStr = rank.HasValue && rank.Value > 0 ? $" | Class Rank: #{rank.Value}" : "";
        var content = $"*ANNUAL EXAM REPORT CARD & RESULT ({academicYear})*\nDear Parent, the final performance for *{studentName}* in *{examTitle}*:\n" +
                      $"• Total Marks: *{totalObtained:N1} / {totalMax:N1}* ({percentage:F1}%)\n" +
                      $"• Grade: *{grade}*{rankStr}\n" +
                      $"• Final Verdict: *{resultStatus}*\n" +
                      $"Congratulations on completing the academic session!\n📞 Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.TestMarks, content);
    }

    public async Task<bool> SendTeacherSalarySlipAsync(Guid tenantId, string recipientPhone, string teacherName, string monthName, int year, decimal netPaid, string receiptNo)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var supportContact = FormatSupportContactWithSchool(tenantMeta.Name, tenantMeta.ContactPhone);
        var content = $"*SALARY DISBURSEMENT ADVICE ({monthName} {year})*\n" +
                      $"Dear Faculty/Staff member *{teacherName}*,\n" +
                      $"Your monthly salary for *{monthName} {year}* has been successfully processed.\n" +
                      $"• Net Disbursed: *₹{netPaid:N2}*\n" +
                      $"• Voucher / Slip No: *#{receiptNo}*\n" +
                      $"Thank you for your dedication and contributions to our institution!\n📞 Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, teacherName, MessageType.SalarySlip, content);
    }

    public async Task<bool> SendTransportBoardingAlertAsync(Guid tenantId, string recipientPhone, string studentName, string busNumber, string stopName, string timeStr, string departureType, string? instituteName = null)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instFooter = !string.IsNullOrWhiteSpace(instituteName) ? instituteName : tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instFooter, tenantMeta.ContactPhone);
        var content = $"*SAFE TRANSIT ALERT • {departureType.ToUpper()} BOARDING*\n" +
                      $"Dear Parent,\n" +
                      $"*{studentName}* has safely boarded Campus Bus *{busNumber}* at *{stopName}* at *{timeStr}*.\n" +
                      $"Verified safe transit via {instFooter}.\n📞 Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.Announcement, content);
    }

    public async Task<bool> SendTransportDropAlertAsync(Guid tenantId, string recipientPhone, string studentName, string busNumber, string stopName, string timeStr, string? instituteName = null)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instFooter = !string.IsNullOrWhiteSpace(instituteName) ? instituteName : tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instFooter, tenantMeta.ContactPhone);
        var content = $"*SAFE TRANSIT ALERT • EVENING DROP COMPLETED*\n" +
                      $"Dear Parent,\n" +
                      $"Your ward *{studentName}* has been safely dropped off by Campus Bus *{busNumber}* at *{stopName}* at *{timeStr}*.\n" +
                      $"Safe arrival verified via {instFooter}.\n📞 Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.Announcement, content);
    }

    public async Task<bool> SendTransportAbsentAlertAsync(Guid tenantId, string recipientPhone, string studentName, string busNumber, string stopName, string timeStr, string departureType, string? instituteName = null)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instFooter = !string.IsNullOrWhiteSpace(instituteName) ? instituteName : tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instFooter, tenantMeta.ContactPhone);
        var content = $"*TRANSIT NOTICE • COMMUTER NOT AT STOP*\n" +
                      $"Dear Parent,\n" +
                      $"Your ward *{studentName}* was marked *NOT AT STOP / MISSED* for Campus Bus *{busNumber}* at *{stopName}* ({timeStr}) during {departureType} run.\n" +
                      $"If your ward is travelling via self-conveyance today, kindly acknowledge with {instFooter}.\n📞 Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.Announcement, content);
    }

    private async Task<string> GetTenantNameAsync(Guid tenantId)
    {
        var meta = await GetTenantMetaDetailsAsync(tenantId);
        return meta.Name;
    }

    private async Task<(string Name, string ContactPhone, string Website)> GetTenantMetaDetailsAsync(Guid tenantId)
    {
        var tenant = await _dbContext.Tenants
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(t => t.Id == tenantId)
            .Select(t => new { t.Name, t.ContactPhone, t.Website })
            .FirstOrDefaultAsync();

        var name = !string.IsNullOrWhiteSpace(tenant?.Name) ? tenant.Name.Trim() : "Administration Desk";
        var phone = !string.IsNullOrWhiteSpace(tenant?.ContactPhone) ? tenant.ContactPhone.Trim() : string.Empty;
        if (string.IsNullOrWhiteSpace(phone))
        {
            var branchPhone = await _dbContext.Branches
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(b => b.TenantId == tenantId && b.IsActive && !string.IsNullOrEmpty(b.ContactPhone))
                .OrderByDescending(b => b.IsMainBranch)
                .Select(b => b.ContactPhone)
                .FirstOrDefaultAsync();
            phone = !string.IsNullOrWhiteSpace(branchPhone) ? branchPhone.Trim() : "N/A";
        }

        var rawSite = (tenant?.Website ?? string.Empty).Trim().TrimEnd('/');
        if (!string.IsNullOrWhiteSpace(rawSite) &&
            !rawSite.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
            !rawSite.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            rawSite = $"https://{rawSite}";
        }

        return (name, phone, rawSite);
    }

    /// <summary>
    /// Resolves the active Meta WhatsApp Cloud API credentials for a tenant.
    /// Prioritizes the Company / Tenant profile (Tenants.WhatsAppPhoneId &amp; Tenants.WhatsAppAccessToken)
    /// and falls back to AutomationSettings if not set on the Tenant record.
    /// </summary>
    private async Task<(string? PhoneNumberId, string? AccessToken)> ResolveMetaCredentialsAsync(
        Guid tenantId,
        AutomationSettings? settings)
    {
        var tenantCreds = await _dbContext.Tenants
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(t => t.Id == tenantId)
            .Select(t => new { t.WhatsAppPhoneId, t.WhatsAppAccessToken })
            .FirstOrDefaultAsync();

        var phoneId = !string.IsNullOrWhiteSpace(tenantCreds?.WhatsAppPhoneId)
            ? tenantCreds.WhatsAppPhoneId.Trim()
            : settings?.WhatsAppPhoneNumberId?.Trim();

        var accessToken = !string.IsNullOrWhiteSpace(tenantCreds?.WhatsAppAccessToken)
            ? tenantCreds.WhatsAppAccessToken.Trim()
            : settings?.WhatsAppCloudApiToken?.Trim();

        return (phoneId, accessToken);
    }

    public async Task<bool> SendAbsenteeAlertAsync(Guid tenantId, string recipientPhone, string studentName, string rollNumber, string dateStr)
    {
        if (string.IsNullOrWhiteSpace(recipientPhone)) return false;
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var classOrRoll = !string.IsNullOrWhiteSpace(rollNumber) ? rollNumber : "School";
        var content = $"*DAILY ABSENTEE ALERT*\n" +
                      $"Dear Parent,\n" +
                      $"Your ward *{studentName}* ({classOrRoll}) has been marked *ABSENT* on *{dateStr}*.\n" +
                      $"If this absence is unplanned or unexplained, kindly contact the institute desk immediately.\n" +
                      $"{instName} • Support: {supportContact}";

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings != null && !settings.DailyAbsenteeAlertEnabled) return false;

        // edu_dek_student_absent_alert_utility (5 vars): [student_name, class_section, date, school_name, contact_phone]
        // Legacy school_absent_utility (4 vars): [student_name, class_section, date, school_name]
        var templateParams = IncludesSupportPhoneVariable(settings?.WhatsAppAbsentAlertTemplateName)
            ? new[]
            {
                studentName,
                classOrRoll,
                dateStr,
                instName,
                supportContact
            }
            : new[]
            {
                studentName,
                classOrRoll,
                dateStr,
                instName
            };

        return await SendMetaOrLogAsync(
            tenantId,
            recipientPhone,
            studentName,
            MessageType.Announcement,
            content,
            settings?.WhatsAppAbsentAlertTemplateName,
            settings?.WhatsAppAbsentAlertTemplateLanguage,
            templateParams,
            settings);
    }

    private async Task<bool> SendMetaOrLogAsync(
        Guid tenantId,
        string recipientPhone,
        string studentName,
        MessageType type,
        string fallbackContent,
        string? templateName,
        string? templateLanguage,
        string[] templateParams,
        AutomationSettings? settings)
    {
        var normalizedPhone = NormalizePhone(recipientPhone);
        string deliveryStatus = "Delivered (Gateway Logged)";
        string? capturedWamid = null;
        string deliveryState = "Accepted";
        string? failureReason = null;

        var (metaPhoneId, metaAccessToken) = await ResolveMetaCredentialsAsync(tenantId, settings);
        if (!string.IsNullOrWhiteSpace(metaAccessToken) &&
            !string.IsNullOrWhiteSpace(metaPhoneId))
        {
            (bool Success, string? Wamid, string? Error) metaResult;
            if (!string.IsNullOrWhiteSpace(templateName))
            {
                var langCode = !string.IsNullOrWhiteSpace(templateLanguage) ? templateLanguage.Trim() : "en";
                metaResult = await DispatchMetaCloudTemplateWithResultAsync(
                    metaPhoneId,
                    metaAccessToken,
                    normalizedPhone,
                    templateName.Trim(),
                    langCode,
                    templateParams);
            }
            else
            {
                metaResult = await DispatchMetaCloudApiWithResultAsync(
                    metaPhoneId,
                    metaAccessToken,
                    normalizedPhone,
                    fallbackContent);
            }

            capturedWamid = metaResult.Wamid;
            deliveryState = metaResult.Success ? "Accepted" : "Failed";
            failureReason = metaResult.Error;
            deliveryStatus = metaResult.Success ? "Delivered (Meta Cloud API)" : "Failed (Meta API Rejected)";
        }

        var log = new WhatsAppLog
        {
            TenantId = tenantId,
            RecipientPhone = recipientPhone,
            StudentName = studentName,
            MessageType = type,
            Content = fallbackContent,
            Status = deliveryStatus,
            SentAt = DateTime.UtcNow,
            MetaMessageId = capturedWamid,
            DeliveryState = deliveryState,
            FailureReason = failureReason
        };

        _dbContext.WhatsAppLogs.Add(log);
        await _dbContext.SaveChangesAsync();

        return true;
    }

    public async Task<bool> SendLeaveStatusAlertAsync(Guid tenantId, string recipientPhone, string studentName, string status, DateTime fromDate, DateTime toDate, string? remarks, string reviewerName)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var durationStr = fromDate.Date == toDate.Date 
            ? fromDate.ToString("dd MMM yyyy") 
            : $"{fromDate:dd MMM yyyy} to {toDate:dd MMM yyyy}";

        var statusUpper = status.ToUpper();
        var icon = statusUpper == "APPROVED" ? "✅" : "❌";
        var remarkText = !string.IsNullOrWhiteSpace(remarks) ? $"\n*Remarks:* {remarks}" : "";

        var content = $"{icon} *STUDENT LEAVE APPLICATION: {statusUpper}*\n" +
                      $"Dear Parent,\n" +
                      $"Leave request for *{studentName}* for the period *{durationStr}* has been *{statusUpper}*.\n" +
                      $"*Processed By:* {reviewerName}" +
                      $"{remarkText}\n" +
                      (statusUpper == "APPROVED" ? "Leave status has been synchronized with the school attendance register.\n" : "") +
                      $"{instName} • Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.Announcement, content);
    }

    public async Task<bool> SendTeacherLeaveDecisionAlertAsync(Guid tenantId, string recipientPhone, string teacherName, string leaveType, string status, DateTime fromDate, DateTime toDate, string? remarks, string reviewerName)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var instName = tenantMeta.Name;
        var supportContact = FormatSupportContactWithSchool(instName, tenantMeta.ContactPhone);
        var durationStr = fromDate.Date == toDate.Date 
            ? fromDate.ToString("dd MMM yyyy") 
            : $"{fromDate:dd MMM yyyy} to {toDate:dd MMM yyyy}";

        var statusUpper = status.ToUpper();
        var icon = statusUpper == "APPROVED" ? "✅" : "❌";
        var remarkText = !string.IsNullOrWhiteSpace(remarks) ? $"\n*Decision Remarks:* {remarks}" : "";

        var content = $"{icon} *FACULTY LEAVE SANCTION: {statusUpper}*\n" +
                      $"Dear {teacherName},\n" +
                      $"Your leave request (*{leaveType}*) for the period *{durationStr}* has been *{statusUpper}*.\n" +
                      $"*Sanctioned / Reviewed By:* {reviewerName}" +
                      $"{remarkText}\n" +
                      (statusUpper == "APPROVED" ? "Attendance roster has been updated as Sanctioned Leave.\n" : "") +
                      $"{instName} HRMS • Support: {supportContact}";

        return await LogAndSend(tenantId, recipientPhone, teacherName, MessageType.Announcement, content);
    }

    public async Task<bool> SendDailyDiaryAlertAsync(Guid tenantId, string recipientPhone, string studentName, string rollNumber, string dateStr, string messageContent)
    {
        var tenantMeta = await GetTenantMetaDetailsAsync(tenantId);
        var supportContact = FormatSupportContactWithSchool(tenantMeta.Name, tenantMeta.ContactPhone);
        var finalMessage = messageContent.Contains("Support:", StringComparison.OrdinalIgnoreCase)
            ? messageContent
            : $"{messageContent}\n📞 Support: {supportContact}";
        return await LogAndSend(tenantId, recipientPhone, studentName, MessageType.Announcement, finalMessage);
    }

    private static string NormalizePhone(string phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return "919999999999";
        var digits = new string(phone.Where(char.IsDigit).ToArray());
        if (digits.Length == 10) return "91" + digits;
        if (digits.Length == 12 && digits.StartsWith("91")) return digits;
        return digits;
    }

    private static string? TryExtractWamid(string? responseBody)
    {
        if (string.IsNullOrWhiteSpace(responseBody)) return null;
        try
        {
            using var doc = JsonDocument.Parse(responseBody);
            if (doc.RootElement.TryGetProperty("messages", out var msgs) &&
                msgs.ValueKind == JsonValueKind.Array &&
                msgs.GetArrayLength() > 0 &&
                msgs[0].TryGetProperty("id", out var idEl))
            {
                return idEl.GetString();
            }
        }
        catch { }
        return null;
    }

    private sealed record MetaApiSendResult(
        bool Success,
        int? HttpStatusCode,
        int? MetaErrorCode,
        int? MetaErrorSubcode,
        string? ErrorSummary,
        string? RawBody,
        bool ShouldAbortBatch,
        string? Wamid);

    private static readonly HashSet<int> FatalMetaErrorCodes = new()
    {
        4,      // Application request limit reached
        10,     // Application does not have permission
        17,     // User request limit reached
        190,    // Invalid OAuth 2.0 Access Token (expired/revoked/disabled)
        200,    // Permissions error
        299,    // API permission denied
        368,    // Temporarily blocked for policies violations
        80007,  // Rate limit issues
        130429, // Cloud API rate limit hit
        131031, // Account has been locked / restricted
        131042, // Business eligibility payment issue (account disabled)
        131048, // Spam rate limit hit
        131057, // Account in maintenance mode
        132015, // Template is paused
        132016  // Template is disabled
    };

    private static MetaApiSendResult EvaluateMetaFailure(System.Net.HttpStatusCode statusCode, string? errBody)
    {
        int httpCode = (int)statusCode;
        int? metaCode = null;
        int? metaSubcode = null;
        string? rawMsg = null;

        if (!string.IsNullOrWhiteSpace(errBody))
        {
            try
            {
                using var doc = JsonDocument.Parse(errBody);
                if (doc.RootElement.TryGetProperty("error", out var err))
                {
                    if (err.TryGetProperty("code", out var cEl) && cEl.ValueKind == JsonValueKind.Number)
                        metaCode = cEl.GetInt32();
                    if (err.TryGetProperty("error_subcode", out var scEl) && scEl.ValueKind == JsonValueKind.Number)
                        metaSubcode = scEl.GetInt32();
                    if (err.TryGetProperty("message", out var mEl))
                        rawMsg = mEl.GetString();
                }
            }
            catch { }
        }

        string summary = ParseMetaErrorSummary(errBody, statusCode);
        bool isFatalStatus = httpCode == 429 || httpCode == 401 || httpCode == 403;
        bool isFatalCode = metaCode.HasValue && FatalMetaErrorCodes.Contains(metaCode.Value);
        bool isFatalText = !string.IsNullOrWhiteSpace(rawMsg) && (
            rawMsg.Contains("account has been locked", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("restricted", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("disabled", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("spam", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("rate limit", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("too many", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("blocked", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("access token", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("session has expired", StringComparison.OrdinalIgnoreCase) ||
            rawMsg.Contains("oauth", StringComparison.OrdinalIgnoreCase));

        bool shouldAbort = isFatalStatus || isFatalCode || isFatalText;
        return new MetaApiSendResult(false, httpCode, metaCode, metaSubcode, summary, errBody, shouldAbort, null);
    }

    private static string ParseMetaErrorSummary(string? errBody, System.Net.HttpStatusCode statusCode)
    {
        if (string.IsNullOrWhiteSpace(errBody)) return $"HTTP {(int)statusCode} Error";
        try
        {
            using var doc = JsonDocument.Parse(errBody);
            if (doc.RootElement.TryGetProperty("error", out var err))
            {
                var code = err.TryGetProperty("code", out var cEl) ? cEl.GetInt32() : (int)statusCode;
                var msg = err.TryGetProperty("message", out var mEl) ? mEl.GetString() : null;
                if (code == 131026) return "Not on WhatsApp / Undeliverable (131026)";
                if (code == 131030) return "Invalid / Unregistered Mobile Number (131030)";
                if (code == 131047) return "24-hour window / Re-engagement required (131047)";
                if (code == 131031) return "Meta Account Locked / Restricted (131031)";
                if (code == 131048) return "Meta Spam Rate Limit Hit (131048)";
                if (code == 130429 || (int)statusCode == 429) return $"Meta Rate Limit Exceeded (#{code})";
                if (code == 190 || (int)statusCode == 401) return $"Meta Auth / Token Expired or Disabled (#{code})";
                return string.IsNullOrWhiteSpace(msg) ? $"Meta Error #{code}" : $"Meta #{code}: {msg}";
            }
        }
        catch { }
        return errBody.Length > 200 ? errBody[..200] : errBody;
    }

    private async Task<bool> DispatchMetaCloudTemplateAsync(
        string phoneNumberId,
        string token,
        string recipientPhone,
        string templateName,
        string languageCode,
        string[] bodyParameters)
    {
        var result = await DispatchMetaCloudTemplateDetailedAsync(phoneNumberId, token, recipientPhone, templateName, languageCode, bodyParameters);
        return result.Success;
    }

    private async Task<(bool Success, string? Wamid, string? Error)> DispatchMetaCloudTemplateWithResultAsync(
        string phoneNumberId,
        string token,
        string recipientPhone,
        string templateName,
        string languageCode,
        string[] bodyParameters)
    {
        var res = await DispatchMetaCloudTemplateDetailedAsync(phoneNumberId, token, recipientPhone, templateName, languageCode, bodyParameters);
        return (res.Success, res.Wamid, res.ErrorSummary);
    }

    private async Task<MetaApiSendResult> DispatchMetaCloudTemplateDetailedAsync(
        string phoneNumberId,
        string token,
        string recipientPhone,
        string templateName,
        string languageCode,
        string[] bodyParameters,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var url = $"https://graph.facebook.com/v21.0/{phoneNumberId}/messages";
            using var request = new HttpRequestMessage(HttpMethod.Post, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = recipientPhone,
                type = "template",
                template = new
                {
                    name = templateName,
                    language = new { code = languageCode },
                    components = bodyParameters.Length > 0
                        ? new[]
                        {
                            new
                            {
                                type = "body",
                                parameters = bodyParameters.Select(p => new { type = "text", text = p }).ToArray()
                            }
                        }
                        : Array.Empty<object>()
                }
            };

            request.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

            var response = await _httpClient.SendAsync(request, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            if (response.IsSuccessStatusCode)
            {
                var wamid = TryExtractWamid(body);
                _logger.LogInformation("✅ [Meta Cloud API Template] '{Template}' sent successfully to {Phone} (wamid: {Wamid})", templateName, recipientPhone, wamid ?? "-");
                return new MetaApiSendResult(true, (int)response.StatusCode, null, null, null, body, false, wamid);
            }

            var evaluated = EvaluateMetaFailure(response.StatusCode, body);
            if (evaluated.ShouldAbortBatch)
            {
                _logger.LogError("🛑 [Meta Cloud API KILL-SWITCH] Template '{Template}' triggered fatal abort ({HttpCode} / Meta #{MetaCode}): {RawMetaBody}",
                    templateName, evaluated.HttpStatusCode, evaluated.MetaErrorCode, body);
            }
            else
            {
                _logger.LogWarning("⚠️ [Meta Cloud API Template] '{Template}' failed with status {Code}: {Error}", templateName, response.StatusCode, body);
            }
            return evaluated;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "❌ [Meta Cloud API Template] Exception occurred while dispatching '{Template}' to {Phone}", templateName, recipientPhone);
            return new MetaApiSendResult(false, null, null, null, ex.Message, ex.Message, false, null);
        }
    }

    private async Task<bool> DispatchMetaCloudAudioAsync(
        string phoneNumberId,
        string token,
        string recipientPhone,
        byte[] audioBytes)
    {
        try
        {
            var mediaUrl = $"https://graph.facebook.com/v21.0/{phoneNumberId}/media";
            using var form = new MultipartFormDataContent();
            form.Add(new StringContent("whatsapp"), "messaging_product");
            var fileContent = new ByteArrayContent(audioBytes);
            fileContent.Headers.ContentType = new MediaTypeHeaderValue("audio/mpeg");
            form.Add(fileContent, "file", "fee_reminder.mp3");

            using var uploadReq = new HttpRequestMessage(HttpMethod.Post, mediaUrl) { Content = form };
            uploadReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            var uploadResp = await _httpClient.SendAsync(uploadReq);
            var uploadBody = await uploadResp.Content.ReadAsStringAsync();
            if (!uploadResp.IsSuccessStatusCode)
            {
                _logger.LogWarning("⚠️ [Meta Cloud API Media Upload] Failed {Code}: {Error}", uploadResp.StatusCode, uploadBody);
                return false;
            }

            using var doc = JsonDocument.Parse(uploadBody);
            if (!doc.RootElement.TryGetProperty("id", out var idProp) || string.IsNullOrWhiteSpace(idProp.GetString()))
            {
                return false;
            }
            var mediaId = idProp.GetString()!;

            var msgUrl = $"https://graph.facebook.com/v21.0/{phoneNumberId}/messages";
            using var msgReq = new HttpRequestMessage(HttpMethod.Post, msgUrl);
            msgReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = recipientPhone,
                type = "audio",
                audio = new { id = mediaId }
            };
            msgReq.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

            var msgResp = await _httpClient.SendAsync(msgReq);
            if (msgResp.IsSuccessStatusCode)
            {
                _logger.LogInformation("✅ [Meta Cloud API Audio] Voice note sent successfully to {Phone}", recipientPhone);
                return true;
            }

            var errBody = await msgResp.Content.ReadAsStringAsync();
            _logger.LogWarning("⚠️ [Meta Cloud API Audio] Failed {Code}: {Error}", msgResp.StatusCode, errBody);
            return false;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "❌ [Meta Cloud API Audio] Exception sending voice note to {Phone}", recipientPhone);
            return false;
        }
    }

    private async Task<bool> DispatchMetaCloudApiAsync(string phoneNumberId, string token, string recipientPhone, string messageBody)
    {
        var result = await DispatchMetaCloudApiDetailedAsync(phoneNumberId, token, recipientPhone, messageBody);
        return result.Success;
    }

    private async Task<(bool Success, string? Wamid, string? Error)> DispatchMetaCloudApiWithResultAsync(string phoneNumberId, string token, string recipientPhone, string messageBody)
    {
        var result = await DispatchMetaCloudApiDetailedAsync(phoneNumberId, token, recipientPhone, messageBody);
        return (result.Success, result.Wamid, result.ErrorSummary);
    }

    private async Task<MetaApiSendResult> DispatchMetaCloudApiDetailedAsync(
        string phoneNumberId,
        string token,
        string recipientPhone,
        string messageBody,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var url = $"https://graph.facebook.com/v21.0/{phoneNumberId}/messages";
            using var request = new HttpRequestMessage(HttpMethod.Post, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = recipientPhone,
                type = "text",
                text = new { preview_url = false, body = messageBody }
            };

            request.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

            var response = await _httpClient.SendAsync(request, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            if (response.IsSuccessStatusCode)
            {
                var wamid = TryExtractWamid(body);
                _logger.LogInformation("✅ [Meta Cloud API] Message sent successfully to {Phone} (wamid: {Wamid})", recipientPhone, wamid ?? "-");
                return new MetaApiSendResult(true, (int)response.StatusCode, null, null, null, body, false, wamid);
            }

            var evaluated = EvaluateMetaFailure(response.StatusCode, body);
            if (evaluated.ShouldAbortBatch)
            {
                _logger.LogError("🛑 [Meta Cloud API KILL-SWITCH] Raw text message triggered fatal abort ({HttpCode} / Meta #{MetaCode}): {RawMetaBody}",
                    evaluated.HttpStatusCode, evaluated.MetaErrorCode, body);
            }
            else
            {
                _logger.LogWarning("⚠️ [Meta Cloud API] Failed with status {Code}: {Error}", response.StatusCode, body);
            }
            return evaluated;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "❌ [Meta Cloud API] Exception occurred while dispatching to {Phone}", recipientPhone);
            return new MetaApiSendResult(false, null, null, null, ex.Message, ex.Message, false, null);
        }
    }

    private async Task<bool> LogAndSend(Guid tenantId, string phone, string studentName, MessageType type, string content)
    {
        _logger.LogInformation("[WhatsApp Gateway Dispatch] To: {Phone} | Student: {Student} | Type: {Type} | Content: {Content}", phone, studentName, type, content);

        var log = new WhatsAppLog
        {
            TenantId = tenantId,
            RecipientPhone = phone,
            StudentName = studentName,
            MessageType = type,
            Content = content,
            Status = "Delivered",
            SentAt = DateTime.UtcNow
        };

        _dbContext.WhatsAppLogs.Add(log);
        await _dbContext.SaveChangesAsync();

        return true;
    }
}
