using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/fees/concessions")]
[Authorize]
public class FeeConcessionsController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    public FeeConcessionsController(IIMSERPDbContext dbContext, ICurrentUserService currentUser)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    [HttpGet]
    public async Task<ActionResult<List<StudentFeeConcessionDto>>> GetConcessions(
        [FromQuery] string? search = null,
        [FromQuery] string? concessionType = null,
        [FromQuery] string? status = null,
        [FromQuery] Guid? branchId = null)
    {
        var targetBranchId = branchId ?? _currentUser.BranchId;
        var query = _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Include(c => c.Student)
                .ThenInclude(s => s!.Class)
            .Include(c => c.Student)
                .ThenInclude(s => s!.Section)
            .Include(c => c.Student)
                .ThenInclude(s => s!.Batch)
            .Include(c => c.Branch)
            .Include(c => c.FeeHead)
            .AsQueryable();

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            query = query.Where(c => c.BranchId == null || c.BranchId == targetBranchId.Value);
        }

        if (!string.IsNullOrWhiteSpace(concessionType) && concessionType != "all")
        {
            query = query.Where(c => c.ConcessionType == concessionType);
        }

        if (!string.IsNullOrWhiteSpace(status) && status != "all")
        {
            query = query.Where(c => c.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(c =>
                c.Title.ToLower().Contains(s) ||
                (c.Student != null && (
                    c.Student.StudentName.ToLower().Contains(s) ||
                    (c.Student.RollNumber != null && c.Student.RollNumber.ToLower().Contains(s)) ||
                    (c.Student.AdmissionNumber != null && c.Student.AdmissionNumber.ToLower().Contains(s))
                ))
            );
        }

        var list = await query
            .OrderByDescending(c => c.CreatedAt)
            .Select(c => new StudentFeeConcessionDto(
                c.Id,
                c.StudentId,
                c.Student != null ? c.Student.StudentName : "Unknown",
                c.Student != null ? c.Student.RollNumber : "N/A",
                c.Student != null ? c.Student.AdmissionNumber : null,
                c.Student != null
                    ? (c.Student.Class != null
                        ? $"{c.Student.Class.Name}{(c.Student.Section != null ? " - " + c.Student.Section.Name : "")}"
                        : (c.Student.Batch != null ? c.Student.Batch.Name : "N/A"))
                    : "N/A",
                c.BranchId,
                c.Branch != null ? c.Branch.Name : null,
                c.ConcessionType,
                c.Title,
                c.DiscountMode,
                c.DiscountValue,
                c.FeeHeadId,
                c.FeeHead != null ? c.FeeHead.Name : null,
                c.ApplicableFrom,
                c.ApplicableTo,
                c.Status,
                c.ApprovedBy,
                c.Remarks,
                c.CreatedAt
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("stats")]
    public async Task<ActionResult<FeeConcessionStatsDto>> GetConcessionStats([FromQuery] Guid? branchId = null)
    {
        var targetBranchId = branchId ?? _currentUser.BranchId;
        var query = _dbContext.StudentFeeConcessions.AsNoTracking().AsQueryable();

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            query = query.Where(c => c.BranchId == null || c.BranchId == targetBranchId.Value);
        }

        var activeList = await query.Where(c => c.Status == "Active").ToListAsync();
        var totalActive = activeList.Count;
        var siblingCount = activeList.Count(c => c.ConcessionType == "SiblingDiscount");
        var meritCount = activeList.Count(c => c.ConcessionType == "MeritScholarship");
        var ewsCount = activeList.Count(c => c.ConcessionType == "EWS_RTE");

        // Sum concession amount from FeeInvoices
        var invoiceQuery = _dbContext.FeeInvoices.AsNoTracking().Where(i => i.Status != Domain.Enums.InvoiceStatus.Cancelled);
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            invoiceQuery = invoiceQuery.Where(i => i.BranchId == null || i.BranchId == targetBranchId.Value);
        }
        var totalConcessionBilled = await invoiceQuery.SumAsync(i => i.ConcessionAmount);

        return Ok(new FeeConcessionStatsDto(
            totalActive,
            siblingCount,
            meritCount,
            ewsCount,
            totalConcessionBilled
        ));
    }

    [HttpPost]
    public async Task<ActionResult<StudentFeeConcessionDto>> CreateConcession([FromBody] CreateFeeConcessionDto dto)
    {
        if (dto.StudentId == Guid.Empty)
            return BadRequest("StudentId is required.");

        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest("Title is required.");

        if (dto.DiscountValue <= 0)
            return BadRequest("Discount value must be greater than zero.");

        var student = await _dbContext.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == dto.StudentId);

        if (student == null)
            return NotFound("Student not found.");

        var feeHead = dto.FeeHeadId.HasValue
            ? await _dbContext.FeeHeads.FindAsync(dto.FeeHeadId.Value)
            : null;

        var concession = new StudentFeeConcession
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = student.BranchId ?? _currentUser.BranchId,
            StudentId = student.Id,
            ConcessionType = !string.IsNullOrWhiteSpace(dto.ConcessionType) ? dto.ConcessionType : "SpecialManagement",
            Title = dto.Title.Trim(),
            DiscountMode = dto.DiscountMode == "FixedAmount" ? "FixedAmount" : "Percentage",
            DiscountValue = dto.DiscountValue,
            FeeHeadId = dto.FeeHeadId,
            ApplicableFrom = dto.ApplicableFrom ?? DateTime.UtcNow,
            ApplicableTo = dto.ApplicableTo,
            Status = "Active",
            ApprovedBy = !string.IsNullOrWhiteSpace(dto.ApprovedBy) ? dto.ApprovedBy.Trim() : "Administration",
            Remarks = dto.Remarks?.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.StudentFeeConcessions.Add(concession);
        await _dbContext.SaveChangesAsync();

        var resultDto = new StudentFeeConcessionDto(
            concession.Id,
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.AdmissionNumber,
            student.Class != null
                ? $"{student.Class.Name}{(student.Section != null ? " - " + student.Section.Name : "")}"
                : (student.Batch != null ? student.Batch.Name : "N/A"),
            concession.BranchId,
            student.Branch?.Name,
            concession.ConcessionType,
            concession.Title,
            concession.DiscountMode,
            concession.DiscountValue,
            concession.FeeHeadId,
            feeHead?.Name,
            concession.ApplicableFrom,
            concession.ApplicableTo,
            concession.Status,
            concession.ApprovedBy,
            concession.Remarks,
            concession.CreatedAt
        );

        return Ok(resultDto);
    }

    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateFeeConcessionStatusDto dto)
    {
        var concession = await _dbContext.StudentFeeConcessions.FirstOrDefaultAsync(c => c.Id == id);
        if (concession == null)
            return NotFound("Concession not found.");

        concession.Status = dto.Status;
        if (!string.IsNullOrWhiteSpace(dto.Remarks))
        {
            concession.Remarks = dto.Remarks.Trim();
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Concession status updated to {dto.Status}." });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteConcession(Guid id)
    {
        var concession = await _dbContext.StudentFeeConcessions.FirstOrDefaultAsync(c => c.Id == id);
        if (concession == null)
            return NotFound("Concession not found.");

        _dbContext.StudentFeeConcessions.Remove(concession);
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = "Concession removed successfully." });
    }

    // =========================================================================
    // CLASS-WISE / MONTH EMERGENCY FEE EXEMPTION & BULK WAIVER ENGINE
    // =========================================================================

    private static string FormatPeriodLabel(int year, int month) =>
        new DateTime(year, Math.Clamp(month, 1, 12), 1).ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);

    private static TimeZoneInfo ResolveIstTz()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        catch
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
            catch { return TimeZoneInfo.Utc; }
        }
    }

    private static int EstimateCoveredMonthsCount(string? invoiceNumber, string? title)
    {
        if (!string.IsNullOrWhiteSpace(title))
        {
            var rangeMatch = System.Text.RegularExpressions.Regex.Match(
                title,
                @"([A-Za-z]+)\s+(\d{4})\s*[–\-]\s*([A-Za-z]+)\s+(\d{4})",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (rangeMatch.Success &&
                DateTime.TryParseExact($"{rangeMatch.Groups[1].Value} {rangeMatch.Groups[2].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" }, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var rs) &&
                DateTime.TryParseExact($"{rangeMatch.Groups[3].Value} {rangeMatch.Groups[4].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" }, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var re))
            {
                int diff = ((re.Year - rs.Year) * 12) + (re.Month - rs.Month) + 1;
                if (diff >= 1 && diff <= 24) return diff;
            }
        }

        if (!string.IsNullOrWhiteSpace(invoiceNumber))
        {
            var match = System.Text.RegularExpressions.Regex.Match(
                invoiceNumber,
                @"^INV-(?:HOSTEL-)?\d{6}([QHY])?-",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (match.Success)
            {
                return match.Groups[1].Value.ToUpperInvariant() switch
                {
                    "Q" => 3,
                    "H" => 6,
                    "Y" => 12,
                    _ => 1
                };
            }
        }
        return 1;
    }

    private async Task<(
        bool HasSchoolModule,
        bool HasCoachingModule,
        Guid? TargetBranchId,
        string NormalizedScope,
        List<Guid> TargetClassIds,
        List<Student> Students,
        List<FeeInvoice> MatchingInvoices,
        List<int> AvailableYears,
        int AlreadyExemptedCount,
        HashSet<Guid> SelectedHeadIds,
        decimal EffectiveDiscountPercent,
        string EffectiveWaiverScope
    )> LoadExemptionScopeAsync(CreateMonthExemptionRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        bool hasSchoolModule = tenant?.HasSchoolModule ?? true;
        bool hasCoachingModule = tenant?.HasCoachingModule ?? true;

        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;
        string scope = (dto.ScopeMode ?? "school").Trim().ToLowerInvariant();
        if (!hasCoachingModule && scope == "coaching") scope = "school";
        if (!hasSchoolModule && scope == "school") scope = "coaching";

        var targetClassIds = (dto.ClassIds ?? new List<Guid>()).Where(id => id != Guid.Empty).Distinct().ToList();

        var studentQuery = _dbContext.Students
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Where(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted)
            .AsQueryable();

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            studentQuery = studentQuery.Where(s => s.BranchId == targetBranchId.Value || (s.Batch != null && s.Batch.BranchId == targetBranchId.Value));
        }

        if (scope == "school" || (!hasCoachingModule && hasSchoolModule))
        {
            studentQuery = studentQuery.Where(s => s.IsSchoolStudent);
            if (targetClassIds.Count > 0)
                studentQuery = studentQuery.Where(s => s.ClassId.HasValue && targetClassIds.Contains(s.ClassId.Value));
        }
        else if (scope == "coaching" && hasCoachingModule)
        {
            studentQuery = studentQuery.Where(s => s.IsCoachingStudent);
            if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
                studentQuery = studentQuery.Where(s => s.BatchId == dto.BatchId.Value);
            else if (targetClassIds.Count > 0)
                studentQuery = studentQuery.Where(s => s.ClassId.HasValue && targetClassIds.Contains(s.ClassId.Value));
        }
        else
        {
            if (targetClassIds.Count > 0)
                studentQuery = studentQuery.Where(s => s.ClassId.HasValue && targetClassIds.Contains(s.ClassId.Value));
            if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
                studentQuery = studentQuery.Where(s => s.BatchId == dto.BatchId.Value);
        }

        var students = await studentQuery.ToListAsync();
        var studentIds = students.Select(s => s.Id).ToList();

        // Compute dynamic years from actual tenant students (zero hardcoding)
        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz());
        var studentYears = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive && s.JoiningDate > DateTime.MinValue)
            .Select(s => s.JoiningDate.Year)
            .Distinct()
            .ToListAsync();
        int minYr = studentYears.Count > 0 ? Math.Min(studentYears.Where(y => y >= 2015 && y <= 2050).DefaultIfEmpty(istNow.Year).Min(), istNow.Year - 1) : istNow.Year - 1;
        int maxYr = Math.Max(studentYears.Where(y => y >= 2015 && y <= 2050).DefaultIfEmpty(istNow.Year).Max(), istNow.Year + 1);
        var availableYears = Enumerable.Range(minYr, maxYr - minYr + 1).ToList();
        if (!availableYears.Contains(dto.Year) && dto.Year >= 2015 && dto.Year <= 2050)
            availableYears = availableYears.Append(dto.Year).Distinct().OrderBy(y => y).ToList();

        // Candidate active non-inventory invoices overlapping target (Year, Month)
        var targetStart = new DateTime(dto.Year, dto.Month, 1);
        var windowStart = targetStart.AddMonths(-12);
        var windowEnd = targetStart.AddMonths(13);

        var candidateInvoices = studentIds.Count == 0
            ? new List<FeeInvoice>()
            : await _dbContext.FeeInvoices
                .Include(i => i.Items)
                .Where(i => i.TenantId == tenantId &&
                            studentIds.Contains(i.StudentId) &&
                            i.Status != Domain.Enums.InvoiceStatus.Cancelled &&
                            i.InvoiceCategory != "Inventory" &&
                            ((i.DueDate >= windowStart && i.DueDate <= windowEnd) ||
                             (i.CreatedAt >= windowStart && i.CreatedAt <= windowEnd)))
                .ToListAsync();

        var matchingInvoices = candidateInvoices
            .Where(i => FeeInvoice.CheckCoversPeriod(i.InvoiceNumber, i.Title, i.DueDate, dto.Year, dto.Month))
            .ToList();

        // Existing active exemption rules overlapping this period & scope
        var existingRules = await _dbContext.FeeMonthExemptions
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.IsActive && r.Year == dto.Year && r.Month == dto.Month)
            .ToListAsync();

        int alreadyExemptedCount = existingRules.Count(r =>
            (!r.BranchId.HasValue || !targetBranchId.HasValue || r.BranchId == targetBranchId) &&
            (r.ScopeMode == "all" || r.ScopeMode == scope) &&
            (r.ClassId == null || targetClassIds.Count == 0 || targetClassIds.Contains(r.ClassId.Value)));

        var selectedHeadIds = (dto.FeeHeadIds ?? new List<Guid>()).Where(id => id != Guid.Empty).ToHashSet();
        string effScope = (dto.WaiverScope ?? "FullMonth").Trim();
        if (selectedHeadIds.Count > 0 && effScope != "SpecificHeads")
            effScope = "SpecificHeads";
        decimal effPct = string.Equals(effScope, "FullMonth", StringComparison.OrdinalIgnoreCase)
            ? 100m
            : Math.Clamp(dto.DiscountPercent <= 0 ? 100m : dto.DiscountPercent, 1m, 100m);

        return (hasSchoolModule, hasCoachingModule, targetBranchId, scope, targetClassIds, students, matchingInvoices, availableYears, alreadyExemptedCount, selectedHeadIds, effPct, effScope);
    }

    private static decimal ComputeMonthlyExemptionAmountForInvoice(
        FeeInvoice inv,
        int spanMonths,
        string waiverScope,
        decimal discountPct,
        HashSet<Guid> selectedHeadIds)
    {
        decimal eligibleBase = 0m;
        if (inv.Items != null && inv.Items.Count > 0)
        {
            var positiveItems = inv.Items.Where(it => it.Amount > 0 && it.Description != "InventoryKit");
            if (string.Equals(waiverScope, "SpecificHeads", StringComparison.OrdinalIgnoreCase) && selectedHeadIds.Count > 0)
            {
                positiveItems = positiveItems.Where(it => it.FeeHeadId.HasValue && selectedHeadIds.Contains(it.FeeHeadId.Value));
            }
            eligibleBase = positiveItems.Sum(it => it.Amount);
        }
        else
        {
            eligibleBase = inv.TotalAmount;
        }

        if (eligibleBase <= 0) return 0m;
        decimal monthShare = spanMonths > 1 ? Math.Round(eligibleBase / spanMonths, 2) : eligibleBase;
        if (spanMonths == 1 && eligibleBase > inv.TotalAmount && string.Equals(waiverScope, "FullMonth", StringComparison.OrdinalIgnoreCase))
            monthShare = inv.TotalAmount;

        decimal rawWaive = Math.Round(monthShare * (discountPct / 100m), 2);
        return Math.Min(inv.TotalAmount, Math.Max(0m, rawWaive));
    }

    [HttpGet("month-exemptions")]
    public async Task<ActionResult<List<FeeMonthExemptionDto>>> GetMonthExemptions(
        [FromQuery] Guid? branchId = null,
        [FromQuery] int? year = null,
        [FromQuery] bool activeOnly = false)
    {
        var targetBranchId = branchId ?? _currentUser.BranchId;
        var query = _dbContext.FeeMonthExemptions
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Class)
            .Include(x => x.Batch)
            .Where(x => x.TenantId == _currentUser.TenantId)
            .AsQueryable();

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            query = query.Where(x => x.BranchId == null || x.BranchId == targetBranchId.Value);

        if (year.HasValue)
            query = query.Where(x => x.Year == year.Value);

        if (activeOnly)
            query = query.Where(x => x.IsActive);

        var rows = await query
            .OrderByDescending(x => x.IsActive)
            .ThenByDescending(x => x.CreatedAt)
            .ToListAsync();

        var result = rows.Select(r => new FeeMonthExemptionDto(
            r.Id,
            r.BranchId,
            r.Branch?.Name,
            r.ClassId,
            r.Class?.Name,
            r.BatchId,
            r.Batch?.Name,
            r.ScopeMode,
            r.Year,
            r.Month,
            FormatPeriodLabel(r.Year, r.Month),
            r.WaiverScope,
            r.DiscountPercent,
            r.GetExemptedHeadIds().ToList(),
            r.InvoiceAction,
            r.CreditPaidToAdvance,
            r.Reason,
            r.AffectedInvoicesCount,
            r.TotalWaivedAmount,
            r.AdvanceCreditedStudentsCount,
            r.IsActive,
            r.CreatedBy,
            r.CreatedAt,
            r.RevertedAt,
            r.RevertedBy
        )).ToList();

        return Ok(result);
    }

    [HttpPost("month-exemptions/preview")]
    public async Task<ActionResult<MonthExemptionPreviewDto>> PreviewMonthExemption([FromBody] CreateMonthExemptionRequestDto dto)
    {
        if (dto.Year < 2015 || dto.Year > 2050 || dto.Month < 1 || dto.Month > 12)
            return BadRequest(new { message = "Invalid month or year." });

        var scopeData = await LoadExemptionScopeAsync(dto);

        int unpaidMonthlyCount = 0;
        decimal unpaidMonthlyAmt = 0m;
        int paidOrPartialCount = 0;
        decimal refundableToAdvAmt = 0m;
        int consolidatedCount = 0;

        foreach (var inv in scopeData.MatchingInvoices)
        {
            int spanMonths = EstimateCoveredMonthsCount(inv.InvoiceNumber, inv.Title);
            decimal waiveAmt = ComputeMonthlyExemptionAmountForInvoice(
                inv, spanMonths, scopeData.EffectiveWaiverScope, scopeData.EffectiveDiscountPercent, scopeData.SelectedHeadIds);
            if (waiveAmt <= 0) continue;

            if (spanMonths > 1)
            {
                consolidatedCount++;
                decimal remainingDue = Math.Max(0m, inv.TotalAmount - inv.PaidAmount);
                if (waiveAmt > remainingDue && dto.CreditPaidToAdvance)
                    refundableToAdvAmt += (waiveAmt - remainingDue);
            }
            else if (inv.PaidAmount <= 0)
            {
                unpaidMonthlyCount++;
                unpaidMonthlyAmt += waiveAmt;
            }
            else
            {
                paidOrPartialCount++;
                decimal remainingDue = Math.Max(0m, inv.TotalAmount - inv.PaidAmount);
                if (waiveAmt > remainingDue && dto.CreditPaidToAdvance)
                    refundableToAdvAmt += (waiveAmt - remainingDue);
            }
        }

        return Ok(new MonthExemptionPreviewDto(
            scopeData.Students.Count,
            unpaidMonthlyCount,
            Math.Round(unpaidMonthlyAmt, 2),
            paidOrPartialCount,
            Math.Round(refundableToAdvAmt, 2),
            consolidatedCount,
            scopeData.AlreadyExemptedCount,
            scopeData.AvailableYears
        ));
    }

    [HttpPost("month-exemptions/apply")]
    public async Task<ActionResult<MonthExemptionApplyResultDto>> ApplyMonthExemption([FromBody] CreateMonthExemptionRequestDto dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent") || User.IsInRole("Teacher"))
            return Forbid();

        if (dto.Year < 2015 || dto.Year > 2050 || dto.Month < 1 || dto.Month > 12)
            return BadRequest(new { message = "Invalid month or year." });

        var cleanReason = (dto.Reason ?? "").Trim();
        if (string.IsNullOrWhiteSpace(cleanReason))
            return BadRequest(new { message = "Please enter an official reason for this emergency month waiver (e.g. Flood Emergency Relief)." });

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<ActionResult<MonthExemptionApplyResultDto>>(async () =>
        {
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var scopeData = await LoadExemptionScopeAsync(dto);
            var tenantId = _currentUser.TenantId;
            string actor = _currentUser.Username ?? "Admin";
            string periodLabel = FormatPeriodLabel(dto.Year, dto.Month);
            string? headsJson = scopeData.SelectedHeadIds.Count > 0
                ? System.Text.Json.JsonSerializer.Serialize(scopeData.SelectedHeadIds.ToList())
                : null;
            string cleanAction = string.Equals(dto.InvoiceAction, "WaiveToZero", StringComparison.OrdinalIgnoreCase)
                ? "WaiveToZero"
                : "CancelUnpaid";

            var studentsById = scopeData.Students.ToDictionary(s => s.Id);
            int cancelledCount = 0;
            int waivedCount = 0;
            decimal totalWaived = 0m;
            var advCreditedStudents = new HashSet<Guid>();
            decimal totalAdvCredited = 0m;

            var classBucketIds = scopeData.TargetClassIds.Count > 0
                ? scopeData.TargetClassIds.Cast<Guid?>().ToList()
                : new List<Guid?> { null };

            // Supersede any conflicting prior active rules for exact same period/scope/branch/class
            var priorConflicts = await _dbContext.FeeMonthExemptions
                .Where(r => r.TenantId == tenantId && r.IsActive && r.Year == dto.Year && r.Month == dto.Month &&
                            r.BranchId == scopeData.TargetBranchId && r.ScopeMode == scopeData.NormalizedScope &&
                            (r.ClassId == null || classBucketIds.Contains(r.ClassId)))
                .ToListAsync();
            foreach (var oldRule in priorConflicts)
            {
                oldRule.IsActive = false;
                oldRule.RevertedAt = DateTime.UtcNow;
                oldRule.RevertedBy = $"{actor} (Superseded)";
            }

            foreach (var inv in scopeData.MatchingInvoices)
            {
                int spanMonths = EstimateCoveredMonthsCount(inv.InvoiceNumber, inv.Title);
                decimal waiveAmt = ComputeMonthlyExemptionAmountForInvoice(
                    inv, spanMonths, scopeData.EffectiveWaiverScope, scopeData.EffectiveDiscountPercent, scopeData.SelectedHeadIds);
                if (waiveAmt <= 0) continue;

                studentsById.TryGetValue(inv.StudentId, out var stu);

                if (spanMonths == 1 && inv.PaidAmount <= 0 &&
                    string.Equals(scopeData.EffectiveWaiverScope, "FullMonth", StringComparison.OrdinalIgnoreCase) &&
                    cleanAction == "CancelUnpaid")
                {
                    if (inv.AdvanceAdjustedAmount > 0 && stu != null)
                    {
                        stu.AdvanceBalance += inv.AdvanceAdjustedAmount;
                        inv.AdvanceAdjustedAmount = 0m;
                    }
                    inv.Status = Domain.Enums.InvoiceStatus.Cancelled;
                    inv.CancelledAt = DateTime.UtcNow;
                    inv.CancellationReason = $"Emergency Month Exemption ({periodLabel}): {cleanReason}";
                    cancelledCount++;
                    totalWaived += waiveAmt;
                    continue;
                }

                // Deduct / waive from matching invoice items & total
                decimal remainingDue = Math.Max(0m, inv.TotalAmount - inv.PaidAmount);
                decimal itemDeductLeft = waiveAmt;
                if (inv.Items != null && inv.Items.Count > 0)
                {
                    var targetItems = inv.Items
                        .Where(it => it.Amount > 0 && it.Description != "InventoryKit")
                        .Where(it => !string.Equals(scopeData.EffectiveWaiverScope, "SpecificHeads", StringComparison.OrdinalIgnoreCase) ||
                                     scopeData.SelectedHeadIds.Count == 0 ||
                                     (it.FeeHeadId.HasValue && scopeData.SelectedHeadIds.Contains(it.FeeHeadId.Value)))
                        .ToList();

                    foreach (var it in targetItems)
                    {
                        if (itemDeductLeft <= 0) break;
                        decimal cut = spanMonths > 1
                            ? Math.Min(it.Amount, Math.Round((it.Amount / spanMonths) * (scopeData.EffectiveDiscountPercent / 100m), 2))
                            : Math.Min(it.Amount, Math.Round(it.Amount * (scopeData.EffectiveDiscountPercent / 100m), 2));
                        cut = Math.Min(cut, itemDeductLeft);
                        if (cut <= 0) continue;
                        it.Amount = Math.Max(0m, it.Amount - cut);
                        if (it.PaidAmount > it.Amount) it.PaidAmount = it.Amount;
                        itemDeductLeft -= cut;
                    }
                }

                inv.TotalAmount = Math.Max(0m, inv.TotalAmount - waiveAmt);
                inv.ConcessionAmount += waiveAmt;

                if (waiveAmt > remainingDue && dto.CreditPaidToAdvance && stu != null)
                {
                    decimal creditToAdv = Math.Round(waiveAmt - remainingDue, 2);
                    if (creditToAdv > 0)
                    {
                        stu.AdvanceBalance += creditToAdv;
                        inv.PaidAmount = Math.Min(inv.PaidAmount, inv.TotalAmount);
                        advCreditedStudents.Add(stu.Id);
                        totalAdvCredited += creditToAdv;
                    }
                }

                if (inv.TotalAmount <= inv.PaidAmount)
                    inv.Status = Domain.Enums.InvoiceStatus.Paid;
                else if (inv.PaidAmount > 0)
                    inv.Status = Domain.Enums.InvoiceStatus.Partial;

                string reasonNote = $"Emergency Waiver ({periodLabel} - ₹{waiveAmt:N0}): {cleanReason}";
                inv.ConcessionReason = string.IsNullOrWhiteSpace(inv.ConcessionReason)
                    ? reasonNote
                    : $"{inv.ConcessionReason}; {reasonNote}";

                waivedCount++;
                totalWaived += waiveAmt;
            }

            // Create clean audit exemption lock rules (so future Catch-Up / Billing / Auto-Pilot respect it!)
            var rules = new List<FeeMonthExemption>();
            foreach (var cid in classBucketIds)
            {
                int classInvCount = cid.HasValue
                    ? scopeData.MatchingInvoices.Count(i => i.ClassId == cid.Value)
                    : (cancelledCount + waivedCount);
                decimal classWaived = cid.HasValue ? 0m : totalWaived;

                rules.Add(new FeeMonthExemption
                {
                    TenantId = tenantId,
                    BranchId = scopeData.TargetBranchId,
                    ClassId = cid,
                    BatchId = scopeData.HasCoachingModule ? dto.BatchId : null,
                    ScopeMode = scopeData.NormalizedScope,
                    Year = dto.Year,
                    Month = dto.Month,
                    WaiverScope = scopeData.EffectiveWaiverScope,
                    DiscountPercent = scopeData.EffectiveDiscountPercent,
                    ExemptedHeadIdsJson = headsJson,
                    InvoiceAction = cleanAction,
                    CreditPaidToAdvance = dto.CreditPaidToAdvance,
                    Reason = cleanReason,
                    AffectedInvoicesCount = classInvCount,
                    TotalWaivedAmount = Math.Round(classWaived > 0 ? classWaived : (totalWaived / classBucketIds.Count), 2),
                    AdvanceCreditedStudentsCount = advCreditedStudents.Count,
                    IsActive = true,
                    CreatedBy = actor,
                    CreatedAt = DateTime.UtcNow
                });
            }

            _dbContext.FeeMonthExemptions.AddRange(rules);
            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            string msgEn = $"Month Exemption applied for {periodLabel} ({cleanReason}): Voided {cancelledCount} unpaid invoice(s), waived {waivedCount} invoice(s) totaling ₹{totalWaived:N0}." +
                (advCreditedStudents.Count > 0 ? $" Credited ₹{totalAdvCredited:N0} to Advance Wallet for {advCreditedStudents.Count} paid student(s)." : "");
            string msgHi = $"{periodLabel} ({cleanReason}) के लिए माफी नियम लागू हो गया: {cancelledCount} अनपेड इनवॉइस रद्द और {waivedCount} इनवॉइस पर कुल ₹{totalWaived:N0} की छूट दी गई।" +
                (advCreditedStudents.Count > 0 ? $" पहले से जमा करने वाले {advCreditedStudents.Count} छात्रों के एडवांस वॉलेट में ₹{totalAdvCredited:N0} क्रेडिट किए गए।" : "");

            return Ok(new MonthExemptionApplyResultDto(
                rules.Count,
                cancelledCount,
                waivedCount,
                Math.Round(totalWaived, 2),
                advCreditedStudents.Count,
                Math.Round(totalAdvCredited, 2),
                msgEn,
                msgHi
            ));
        });
    }

    [HttpPost("month-exemptions/{id}/revert")]
    public async Task<IActionResult> RevertMonthExemption(Guid id)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent") || User.IsInRole("Teacher"))
            return Forbid();

        var rule = await _dbContext.FeeMonthExemptions.FirstOrDefaultAsync(x => x.TenantId == _currentUser.TenantId && x.Id == id);
        if (rule == null)
            return NotFound("Month exemption rule not found.");

        if (!rule.IsActive)
            return BadRequest(new { message = "This exemption rule is already reverted." });

        rule.IsActive = false;
        rule.RevertedAt = DateTime.UtcNow;
        rule.RevertedBy = _currentUser.Username ?? "Admin";
        await _dbContext.SaveChangesAsync();

        var label = FormatPeriodLabel(rule.Year, rule.Month);
        return Ok(new
        {
            message = $"Exemption rule for {label} reverted. You can now use Auto-DOJ Catch-Up or Generate Monthly Invoices to bill unbilled students for {label}."
        });
    }
}
