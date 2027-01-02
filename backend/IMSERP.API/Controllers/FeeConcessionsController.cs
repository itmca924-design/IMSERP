using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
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
                    (c.Student.ParentName != null && c.Student.ParentName.ToLower().Contains(s)) ||
                    (c.Student.ParentWhatsAppPhone != null && c.Student.ParentWhatsAppPhone.ToLower().Contains(s)) ||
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
                c.CreatedAt,
                0,
                0m,
                c.Student != null ? c.Student.ParentName : null,
                c.Student != null ? c.Student.ParentWhatsAppPhone : null
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResultDto<StudentFeeConcessionDto>>> GetConcessionsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? concessionType = null,
        [FromQuery] string? status = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] string? sortBy = "createdAt",
        [FromQuery] bool sortDescending = true)
    {
        if (pageNumber < 1) pageNumber = 1;
        pageSize = Math.Clamp(pageSize, 1, 500);

        var targetBranchId = branchId ?? _currentUser.BranchId;
        var query = _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Include(c => c.Student).ThenInclude(s => s!.Class)
            .Include(c => c.Student).ThenInclude(s => s!.Section)
            .Include(c => c.Student).ThenInclude(s => s!.Batch)
            .Include(c => c.Branch)
            .Include(c => c.FeeHead)
            .Where(c => c.TenantId == _currentUser.TenantId)
            .AsQueryable();

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            query = query.Where(c => c.BranchId == null || c.BranchId == targetBranchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            query = query.Where(c => c.Student != null && c.Student.ClassId == classId.Value);

        if (!string.IsNullOrWhiteSpace(concessionType) && concessionType != "all")
            query = query.Where(c => c.ConcessionType == concessionType);

        if (!string.IsNullOrWhiteSpace(status) && status != "all")
            query = query.Where(c => c.Status == status);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(c =>
                c.Title.ToLower().Contains(s) ||
                (c.Remarks != null && c.Remarks.ToLower().Contains(s)) ||
                (c.ApprovedBy != null && c.ApprovedBy.ToLower().Contains(s)) ||
                (c.FeeHead != null && c.FeeHead.Name.ToLower().Contains(s)) ||
                (c.Student != null && (
                    c.Student.StudentName.ToLower().Contains(s) ||
                    (c.Student.ParentName != null && c.Student.ParentName.ToLower().Contains(s)) ||
                    (c.Student.ParentWhatsAppPhone != null && c.Student.ParentWhatsAppPhone.ToLower().Contains(s)) ||
                    (c.Student.RollNumber != null && c.Student.RollNumber.ToLower().Contains(s)) ||
                    (c.Student.AdmissionNumber != null && c.Student.AdmissionNumber.ToLower().Contains(s))
                ))
            );
        }

        IOrderedQueryable<StudentFeeConcession> ordered = (sortBy ?? "createdAt").Trim().ToLowerInvariant() switch
        {
            "student" or "studentname" => sortDescending
                ? query.OrderByDescending(c => c.Student != null ? c.Student.StudentName : "")
                : query.OrderBy(c => c.Student != null ? c.Student.StudentName : ""),
            "title" or "concessiontype" => sortDescending
                ? query.OrderByDescending(c => c.Title)
                : query.OrderBy(c => c.Title),
            "discountvalue" or "discount" => sortDescending
                ? query.OrderByDescending(c => c.DiscountValue)
                : query.OrderBy(c => c.DiscountValue),
            "applicablefrom" or "validity" => sortDescending
                ? query.OrderByDescending(c => c.ApplicableFrom)
                : query.OrderBy(c => c.ApplicableFrom),
            "status" => sortDescending
                ? query.OrderByDescending(c => c.Status)
                : query.OrderBy(c => c.Status),
            "approvedby" => sortDescending
                ? query.OrderByDescending(c => c.ApprovedBy ?? "")
                : query.OrderBy(c => c.ApprovedBy ?? ""),
            _ => sortDescending
                ? query.OrderByDescending(c => c.CreatedAt)
                : query.OrderBy(c => c.CreatedAt)
        };

        var totalCount = await ordered.CountAsync();
        var items = await ordered
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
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
                c.CreatedAt,
                0,
                0m,
                c.Student != null ? c.Student.ParentName : null,
                c.Student != null ? c.Student.ParentWhatsAppPhone : null
            ))
            .ToListAsync();

        return Ok(new PagedResultDto<StudentFeeConcessionDto>(items, totalCount, pageNumber, pageSize));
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

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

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
                ApplicableFrom = NormalizeFromDate(dto.ApplicableFrom) ?? TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date,
                ApplicableTo = NormalizeToDate(dto.ApplicableTo),
                Status = "Active",
                ApprovedBy = !string.IsNullOrWhiteSpace(dto.ApprovedBy) ? dto.ApprovedBy.Trim() : "Administration",
                Remarks = dto.Remarks?.Trim(),
                CreatedAt = DateTime.UtcNow
            };

            _dbContext.StudentFeeConcessions.Add(concession);
            await _dbContext.SaveChangesAsync();

            int retroUpdated = 0;
            decimal retroTotal = 0m;
            if (dto.ApplyToExistingPendingInvoices)
            {
                var label = $"{concession.Title} ({(concession.DiscountMode == "Percentage" ? $"{concession.DiscountValue}%" : $"₹{concession.DiscountValue}")})";
                (retroUpdated, retroTotal, _) = await ApplyStudentDiscountToInvoicesAsync(
                    student.Id,
                    dto.FeeHeadId,
                    feeHead?.Name,
                    concession.DiscountMode,
                    concession.DiscountValue,
                    label,
                    concession.Id.ToString(),
                    dto.TargetInvoiceIds,
                    dto.TargetInvoiceIds is { Count: > 0 } ? null : concession.ApplicableFrom,
                    dto.TargetInvoiceIds is { Count: > 0 } ? null : concession.ApplicableTo
                );
            }

            await transaction.CommitAsync();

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
                concession.CreatedAt,
                retroUpdated,
                retroTotal
            );

            return Ok(resultDto);
        });
    }

    [HttpGet("session-info")]
    public async Task<IActionResult> GetFeeSessionInfo()
    {
        var (_, fyStartMonth, sessionStart, sessionEnd, sessionLabel) = await ResolveCurrentSessionWindowAsync();
        return Ok(new
        {
            fyStartMonth,
            sessionStartDate = sessionStart.ToString("yyyy-MM-dd"),
            sessionEndDate = sessionEnd.ToString("yyyy-MM-dd"),
            sessionLabel
        });
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<StudentFeeConcessionDto>> UpdateConcession(Guid id, [FromBody] UpdateFeeConcessionDto dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        var concession = await _dbContext.StudentFeeConcessions
            .Include(c => c.Student).ThenInclude(s => s!.Class)
            .Include(c => c.Student).ThenInclude(s => s!.Section)
            .Include(c => c.Student).ThenInclude(s => s!.Batch)
            .Include(c => c.Branch)
            .FirstOrDefaultAsync(c => c.Id == id && c.TenantId == _currentUser.TenantId);

        if (concession == null)
            return NotFound("Concession not found.");

        if (_currentUser.BranchId.HasValue && concession.BranchId.HasValue && concession.BranchId != _currentUser.BranchId.Value)
            return Forbid();

        if (!string.IsNullOrWhiteSpace(dto.Title))
            concession.Title = dto.Title.Trim();

        if (!string.IsNullOrWhiteSpace(dto.DiscountMode))
            concession.DiscountMode = dto.DiscountMode == "FixedAmount" ? "FixedAmount" : "Percentage";

        if (dto.DiscountValue.HasValue)
        {
            if (dto.DiscountValue.Value <= 0)
                return BadRequest(new { message = "Discount value must be greater than zero." });
            if (concession.DiscountMode == "Percentage" && dto.DiscountValue.Value > 100m)
                return BadRequest(new { message = "Percentage discount cannot exceed 100%." });
            concession.DiscountValue = dto.DiscountValue.Value;
        }

        if (dto.UpdateFeeHead)
            concession.FeeHeadId = dto.FeeHeadId;

        if (dto.ApplicableFrom.HasValue)
            concession.ApplicableFrom = NormalizeFromDate(dto.ApplicableFrom)!.Value;

        if (dto.ClearApplicableTo)
            concession.ApplicableTo = null;
        else if (dto.ApplicableTo.HasValue)
            concession.ApplicableTo = NormalizeToDate(dto.ApplicableTo);

        if (!string.IsNullOrWhiteSpace(dto.Status) && (dto.Status == "Active" || dto.Status == "Suspended" || dto.Status == "Expired"))
            concession.Status = dto.Status;

        if (dto.ApprovedBy != null)
            concession.ApprovedBy = string.IsNullOrWhiteSpace(dto.ApprovedBy) ? concession.ApprovedBy : dto.ApprovedBy.Trim();

        if (dto.Remarks != null)
            concession.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();

        await _dbContext.SaveChangesAsync();

        var feeHead = concession.FeeHeadId.HasValue
            ? await _dbContext.FeeHeads.AsNoTracking().FirstOrDefaultAsync(h => h.Id == concession.FeeHeadId.Value && h.TenantId == _currentUser.TenantId)
            : null;

        if (concession.Status == "Active")
        {
            var autoLabel = $"{concession.Title} ({(concession.DiscountMode == "Percentage" ? $"{concession.DiscountValue:0.##}%" : $"₹{concession.DiscountValue:0.##}")})";
            string autoMode = (concession.DiscountMode == "Percentage" && concession.DiscountValue >= 100m && concession.FeeHeadId.HasValue)
                ? "RemoveHead"
                : "ConcessionItem";
            await ApplyConcessionToMatchingUnpaidInvoicesAsync(
                concession.StudentId,
                concession.FeeHeadId,
                feeHead?.Name,
                concession.DiscountMode,
                concession.DiscountValue,
                autoLabel,
                concession.Id.ToString(),
                concession.ApplicableFrom,
                concession.ApplicableTo,
                autoMode,
                new HashSet<Guid>(),
                futureGeneratedMonthsOnly: true
            );
            await _dbContext.SaveChangesAsync();
        }

        var s = concession.Student;
        return Ok(new StudentFeeConcessionDto(
            concession.Id,
            concession.StudentId,
            s?.StudentName ?? "Student",
            s?.RollNumber ?? "",
            s?.AdmissionNumber,
            s?.Class != null
                ? $"{s.Class.Name}{(s.Section != null ? " - " + s.Section.Name : "")}"
                : (s?.Batch != null ? s.Batch.Name : "N/A"),
            concession.BranchId,
            concession.Branch?.Name,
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
        ));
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

    [HttpGet("month-exemptions/paged")]
    public async Task<ActionResult<FeeMonthExemptionsPagedResponseDto>> GetMonthExemptionsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] Guid? branchId = null,
        [FromQuery] int? year = null,
        [FromQuery] string? status = null,
        [FromQuery] string? waiverScope = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "createdAt",
        [FromQuery] bool sortDescending = true)
    {
        if (pageNumber < 1) pageNumber = 1;
        pageSize = Math.Clamp(pageSize, 1, 500);

        var targetBranchId = branchId ?? _currentUser.BranchId;
        var baseQuery = _dbContext.FeeMonthExemptions
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Class)
            .Include(x => x.Batch)
            .Where(x => x.TenantId == _currentUser.TenantId)
            .AsQueryable();

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            baseQuery = baseQuery.Where(x => x.BranchId == null || x.BranchId == targetBranchId.Value);

        var activeCount = await baseQuery.CountAsync(x => x.IsActive);
        var availableYears = await baseQuery
            .Select(x => x.Year)
            .Distinct()
            .OrderByDescending(y => y)
            .ToListAsync();

        var query = baseQuery;

        if (year.HasValue)
            query = query.Where(x => x.Year == year.Value);

        if (!string.IsNullOrWhiteSpace(status) && status != "all")
        {
            if (status.Equals("Active", StringComparison.OrdinalIgnoreCase))
                query = query.Where(x => x.IsActive);
            else if (status.Equals("Reverted", StringComparison.OrdinalIgnoreCase))
                query = query.Where(x => !x.IsActive);
        }

        if (!string.IsNullOrWhiteSpace(waiverScope) && waiverScope != "all")
            query = query.Where(x => x.WaiverScope == waiverScope);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(x =>
                x.Reason.ToLower().Contains(s) ||
                x.WaiverScope.ToLower().Contains(s) ||
                (x.Class != null && x.Class.Name.ToLower().Contains(s)) ||
                (x.Batch != null && x.Batch.Name.ToLower().Contains(s)) ||
                (x.Branch != null && x.Branch.Name.ToLower().Contains(s)) ||
                (x.CreatedBy != null && x.CreatedBy.ToLower().Contains(s)) ||
                x.Year.ToString().Contains(s)
            );
        }

        IOrderedQueryable<FeeMonthExemption> ordered = (sortBy ?? "createdAt").Trim().ToLowerInvariant() switch
        {
            "period" or "year" => sortDescending
                ? query.OrderByDescending(x => x.Year).ThenByDescending(x => x.Month)
                : query.OrderBy(x => x.Year).ThenBy(x => x.Month),
            "classname" or "scope" => sortDescending
                ? query.OrderByDescending(x => x.Class != null ? x.Class.Name : "")
                : query.OrderBy(x => x.Class != null ? x.Class.Name : ""),
            "discountpercent" or "waiverscope" => sortDescending
                ? query.OrderByDescending(x => x.DiscountPercent).ThenByDescending(x => x.CreatedAt)
                : query.OrderBy(x => x.DiscountPercent).ThenByDescending(x => x.CreatedAt),
            "reason" => sortDescending
                ? query.OrderByDescending(x => x.Reason)
                : query.OrderBy(x => x.Reason),
            "totalwaivedamount" or "impact" => sortDescending
                ? query.OrderByDescending(x => x.TotalWaivedAmount)
                : query.OrderBy(x => x.TotalWaivedAmount),
            "isactive" or "status" => sortDescending
                ? query.OrderByDescending(x => x.IsActive).ThenByDescending(x => x.CreatedAt)
                : query.OrderBy(x => x.IsActive).ThenByDescending(x => x.CreatedAt),
            _ => sortDescending
                ? query.OrderByDescending(x => x.CreatedAt)
                : query.OrderBy(x => x.CreatedAt)
        };

        var totalCount = await ordered.CountAsync();
        var rows = await ordered
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var items = rows.Select(r => new FeeMonthExemptionDto(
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

        return Ok(new FeeMonthExemptionsPagedResponseDto(
            items,
            totalCount,
            pageNumber,
            pageSize,
            activeCount,
            availableYears
        ));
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

    // =========================================================================
    // STUDENT POST-INVOICE DISCOUNT & RETROACTIVE CONCESSION ENGINE
    // =========================================================================

    private static int EstimateMonthsInInvoice(FeeInvoice inv, IReadOnlyCollection<FeeInvoiceItem>? targetItems = null)
    {
        int distinctKeys = 0;
        bool allHaveMonthKey = false;
        if (targetItems != null && targetItems.Count > 0)
        {
            var posItems = targetItems.Where(it => it.Amount > 0).ToList();
            allHaveMonthKey = posItems.Count > 0 && posItems.All(it => !string.IsNullOrWhiteSpace(it.TargetMonthKey));
            distinctKeys = targetItems
                .Select(it => it.TargetMonthKey)
                .Where(k => !string.IsNullOrWhiteSpace(k))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Count();
            if (allHaveMonthKey && distinctKeys > 0)
                return distinctKeys;
        }

        int headerMonths = 1;
        if (!string.IsNullOrEmpty(inv.InvoiceNumber))
        {
            var match = System.Text.RegularExpressions.Regex.Match(
                inv.InvoiceNumber,
                @"^INV-(?:HOSTEL-)?\d{6}([QHY])-",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (match.Success)
            {
                headerMonths = match.Groups[1].Value.ToUpperInvariant() switch
                {
                    "Q" => 3,
                    "H" => 6,
                    "Y" => 12,
                    _ => 1
                };
            }
        }

        if (headerMonths == 1 && !string.IsNullOrEmpty(inv.Title))
        {
            var rangeMatch = System.Text.RegularExpressions.Regex.Match(
                inv.Title,
                @"([A-Za-z]+)\s+(\d{4})\s*[–\-]\s*([A-Za-z]+)\s+(\d{4})",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (rangeMatch.Success &&
                DateTime.TryParseExact($"{rangeMatch.Groups[1].Value} {rangeMatch.Groups[2].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" },
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var rStart) &&
                DateTime.TryParseExact($"{rangeMatch.Groups[3].Value} {rangeMatch.Groups[4].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" },
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var rEnd))
            {
                int months = ((rEnd.Year - rStart.Year) * 12) + (rEnd.Month - rStart.Month) + 1;
                if (months >= 1 && months <= 24)
                    headerMonths = months;
            }

            if (headerMonths == 1)
            {
                if (inv.Title.Contains("Quarterly", StringComparison.OrdinalIgnoreCase) || inv.Title.Contains("3 Mos", StringComparison.OrdinalIgnoreCase))
                    headerMonths = 3;
                else if (inv.Title.Contains("Half-Yearly", StringComparison.OrdinalIgnoreCase) || inv.Title.Contains("6 Mos", StringComparison.OrdinalIgnoreCase))
                    headerMonths = 6;
                else if (inv.Title.Contains("Yearly", StringComparison.OrdinalIgnoreCase) || inv.Title.Contains("Annual", StringComparison.OrdinalIgnoreCase))
                    headerMonths = 12;
            }
        }

        return Math.Max(distinctKeys, headerMonths);
    }

    private async Task<(int InvoicesUpdated, decimal TotalDiscountApplied, int HeadsRemoved)> ApplyStudentDiscountToInvoicesAsync(
        Guid studentId,
        Guid? feeHeadId,
        string? targetHeadName,
        string discountMode,
        decimal discountValue,
        string discountLabel,
        string referenceTag,
        IReadOnlyCollection<Guid>? explicitInvoiceIds,
        DateTime? filterFromDate,
        DateTime? filterToDate,
        string pendingBillMode = "ConcessionItem",
        HashSet<Guid>? trackedUpdatedInvoiceIds = null)
    {
        var invQuery = _dbContext.FeeInvoices
            .Include(i => i.Items)
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        i.StudentId == studentId &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        i.TotalAmount > i.PaidAmount);

        if (_currentUser.BranchId.HasValue)
            invQuery = invQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

        if (explicitInvoiceIds != null && explicitInvoiceIds.Count > 0)
            invQuery = invQuery.Where(i => explicitInvoiceIds.Contains(i.Id));

        var candidates = await invQuery
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        DateTime? fromMonthStart = filterFromDate.HasValue
            ? new DateTime(filterFromDate.Value.Year, filterFromDate.Value.Month, 1)
            : null;
        DateTime? toMonthEnd = filterToDate.HasValue
            ? new DateTime(filterToDate.Value.Year, filterToDate.Value.Month, 1).AddMonths(1).AddDays(-1)
            : null;

        bool wantsRemoveHead = string.Equals(pendingBillMode, "RemoveHead", StringComparison.OrdinalIgnoreCase) &&
                               (feeHeadId.HasValue || !string.IsNullOrWhiteSpace(targetHeadName));

        int updatedCount = 0;
        int headsRemovedCount = 0;
        decimal totalApplied = 0m;

        foreach (var inv in candidates)
        {
            if (explicitInvoiceIds == null || explicitInvoiceIds.Count == 0)
            {
                var invMonthEnd = new DateTime(inv.DueDate.Year, inv.DueDate.Month, 1).AddMonths(1).AddDays(-1);
                var invMonthStart = new DateTime(inv.DueDate.Year, inv.DueDate.Month, 1);
                if (fromMonthStart.HasValue && invMonthEnd < fromMonthStart.Value && !FeeInvoice.CheckCoversPeriod(inv.InvoiceNumber, inv.Title, inv.DueDate, fromMonthStart.Value.Year, fromMonthStart.Value.Month))
                    continue;
                if (toMonthEnd.HasValue && invMonthStart > toMonthEnd.Value)
                    continue;
            }

            var invItems = inv.Items.ToList();
            List<FeeInvoiceItem> targetPosItems;
            List<FeeInvoiceItem> matchingNegItems;
            decimal alreadyDiscountedOnTarget;

            if (feeHeadId.HasValue)
            {
                targetPosItems = invItems
                    .Where(it => it.Amount > 0 && (
                        it.FeeHeadId == feeHeadId.Value ||
                        (!it.FeeHeadId.HasValue && !string.IsNullOrWhiteSpace(targetHeadName) &&
                         string.Equals(it.HeadName?.Trim(), targetHeadName.Trim(), StringComparison.OrdinalIgnoreCase))))
                    .ToList();
                if (targetPosItems.Count == 0)
                    continue;

                matchingNegItems = invItems
                    .Where(it => it.Amount < 0 && it.FeeHeadId == feeHeadId.Value)
                    .ToList();
                alreadyDiscountedOnTarget = matchingNegItems.Sum(it => -it.Amount);
            }
            else if (!string.IsNullOrWhiteSpace(targetHeadName))
            {
                targetPosItems = invItems
                    .Where(it => it.Amount > 0 && string.Equals(it.HeadName?.Trim(), targetHeadName.Trim(), StringComparison.OrdinalIgnoreCase))
                    .ToList();
                if (targetPosItems.Count == 0)
                    continue;

                matchingNegItems = invItems
                    .Where(it => it.Amount < 0 && it.HeadName.Contains(targetHeadName.Trim(), StringComparison.OrdinalIgnoreCase))
                    .ToList();
                alreadyDiscountedOnTarget = matchingNegItems.Sum(it => -it.Amount);
            }
            else
            {
                targetPosItems = invItems
                    .Where(it => it.Amount > 0 && it.Description != "InventoryKit" && it.Description != "LateFeeFine")
                    .ToList();
                if (targetPosItems.Count == 0)
                    continue;

                matchingNegItems = invItems
                    .Where(it => it.Amount < 0)
                    .ToList();
                alreadyDiscountedOnTarget = matchingNegItems.Sum(it => -it.Amount);
            }

            decimal targetGross = targetPosItems.Sum(it => it.Amount);
            decimal targetRemaining = Math.Max(0m, targetGross - alreadyDiscountedOnTarget);
            if (targetRemaining <= 0m)
                continue;

            int monthsInTarget = EstimateMonthsInInvoice(inv, targetPosItems);
            decimal desiredTotalDiscount = string.Equals(discountMode, "Percentage", StringComparison.OrdinalIgnoreCase)
                ? Math.Round(targetGross * (discountValue / 100m), 2)
                : Math.Min(targetGross, Math.Round(discountValue * monthsInTarget, 2));

            decimal additionalNeeded = Math.Max(0m, Math.Round(desiredTotalDiscount - alreadyDiscountedOnTarget, 2));
            decimal invBalanceDue = Math.Max(0m, inv.TotalAmount - inv.PaidAmount);
            decimal finalDiscount = Math.Round(Math.Min(additionalNeeded, Math.Min(targetRemaining, invBalanceDue)), 2);
            if (finalDiscount <= 0m)
                continue;

            // If RemoveHead requested AND waiver covers full remaining head AND no item payment recorded AND safe for invoice PaidAmount
            bool canRemoveTargetHead = wantsRemoveHead &&
                desiredTotalDiscount >= targetGross &&
                targetPosItems.All(it => it.PaidAmount <= 0m) &&
                (inv.TotalAmount - targetRemaining) >= inv.PaidAmount;

            if (canRemoveTargetHead)
            {
                _dbContext.FeeInvoiceItems.RemoveRange(targetPosItems);
                if (matchingNegItems.Count > 0)
                    _dbContext.FeeInvoiceItems.RemoveRange(matchingNegItems);

                inv.ConcessionAmount = Math.Max(0m, inv.ConcessionAmount - alreadyDiscountedOnTarget);
                inv.TotalAmount = Math.Max(inv.PaidAmount, inv.TotalAmount - targetRemaining);

                string headTitle = !string.IsNullOrWhiteSpace(targetHeadName) ? targetHeadName.Trim() : targetPosItems[0].HeadName;
                string removedNote = $"{discountLabel} [Head Removed: {headTitle}]";
                inv.ConcessionReason = string.IsNullOrWhiteSpace(inv.ConcessionReason)
                    ? removedNote
                    : (inv.ConcessionReason.Contains(removedNote, StringComparison.OrdinalIgnoreCase)
                        ? inv.ConcessionReason
                        : $"{inv.ConcessionReason}; {removedNote}");

                if (inv.TotalAmount <= inv.PaidAmount)
                    inv.Status = InvoiceStatus.Paid;
                else if (inv.PaidAmount > 0m)
                    inv.Status = InvoiceStatus.Partial;
                else
                    inv.Status = InvoiceStatus.Pending;

                headsRemovedCount += targetPosItems.Count;
                updatedCount++;
                trackedUpdatedInvoiceIds?.Add(inv.Id);
                totalApplied += targetRemaining;
                continue;
            }

            var discountItem = new FeeInvoiceItem
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                InvoiceId = inv.Id,
                FeeHeadId = feeHeadId,
                HeadName = $"🎁 Concession: {discountLabel}",
                Description = $"PostInvoiceDiscount:{referenceTag}",
                Amount = -finalDiscount,
                PaidAmount = 0m,
                CreatedAt = DateTime.UtcNow
            };
            _dbContext.FeeInvoiceItems.Add(discountItem);

            inv.ConcessionAmount += finalDiscount;
            inv.TotalAmount = Math.Max(inv.PaidAmount, inv.TotalAmount - finalDiscount);
            inv.ConcessionReason = string.IsNullOrWhiteSpace(inv.ConcessionReason)
                ? discountLabel
                : (inv.ConcessionReason.Contains(discountLabel, StringComparison.OrdinalIgnoreCase)
                    ? inv.ConcessionReason
                    : $"{inv.ConcessionReason}; {discountLabel}");

            if (inv.TotalAmount <= inv.PaidAmount)
                inv.Status = InvoiceStatus.Paid;
            else if (inv.PaidAmount > 0m)
                inv.Status = InvoiceStatus.Partial;
            else
                inv.Status = InvoiceStatus.Pending;

            updatedCount++;
            trackedUpdatedInvoiceIds?.Add(inv.Id);
            totalApplied += finalDiscount;
        }

        if (updatedCount > 0)
            await _dbContext.SaveChangesAsync();

        return (updatedCount, totalApplied, headsRemovedCount);
    }

    [HttpGet("student/{studentId}/discount-context")]
    public async Task<ActionResult<StudentDiscountContextDto>> GetStudentDiscountContext(
        Guid studentId,
        [FromQuery] string? dueFrom = null,
        [FromQuery] string? dueTo = null,
        [FromQuery] bool tillCurrentMonth = false)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        var student = await _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == studentId && s.TenantId == _currentUser.TenantId);

        if (student == null)
            return NotFound("Student not found.");

        if (_currentUser.BranchId.HasValue && student.BranchId.HasValue && student.BranchId != _currentUser.BranchId.Value)
            return Forbid();

        var invQuery = _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        i.StudentId == studentId &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        i.TotalAmount > i.PaidAmount);

        if (_currentUser.BranchId.HasValue)
            invQuery = invQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

        if (!string.IsNullOrWhiteSpace(dueFrom) && DateTime.TryParseExact(
            dueFrom.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out var parsedFrom))
        {
            var fromUtc = new DateTime(parsedFrom.Year, parsedFrom.Month, parsedFrom.Day, 0, 0, 0, DateTimeKind.Utc).AddHours(-5.5);
            invQuery = invQuery.Where(i => i.DueDate >= fromUtc);
        }

        if (!string.IsNullOrWhiteSpace(dueTo) && DateTime.TryParseExact(
            dueTo.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out var parsedTo))
        {
            var toUtc = new DateTime(parsedTo.Year, parsedTo.Month, parsedTo.Day, 18, 29, 59, 999, DateTimeKind.Utc);
            invQuery = invQuery.Where(i => i.DueDate <= toUtc);
        }
        else if (tillCurrentMonth)
        {
            var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz());
            var lastDay = DateTime.DaysInMonth(nowIst.Year, nowIst.Month);
            var toUtc = new DateTime(nowIst.Year, nowIst.Month, lastDay, 18, 29, 59, 999, DateTimeKind.Utc);
            invQuery = invQuery.Where(i => i.DueDate <= toUtc);
        }

        var pendingInvoices = await invQuery
            .OrderBy(i => i.DueDate)
            .ThenBy(i => i.CreatedAt)
            .ToListAsync();

        var pendingDtos = pendingInvoices.Select(inv =>
        {
            var itemsList = inv.Items.ToList();
            return new StudentDiscountInvoiceOptionDto(
                inv.Id,
                inv.InvoiceNumber,
                inv.Title,
                inv.InvoiceCategory,
                inv.DueDate,
                inv.TotalAmount,
                inv.PaidAmount,
                Math.Max(0m, inv.TotalAmount - inv.PaidAmount),
                inv.ConcessionAmount,
                inv.ConcessionReason,
                EstimateMonthsInInvoice(inv, itemsList),
                itemsList.Select(it => new FeeInvoiceItemDto(
                    it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey
                )).ToList()
            );
        }).ToList();

        var activeConcessions = await _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Include(c => c.FeeHead)
            .Include(c => c.Branch)
            .Where(c => c.TenantId == _currentUser.TenantId && c.StudentId == studentId && (c.Status == "Active" || c.Status == "Suspended"))
            .OrderByDescending(c => c.Status == "Active")
            .ThenByDescending(c => c.CreatedAt)
            .Select(c => new StudentFeeConcessionDto(
                c.Id,
                student.Id,
                student.StudentName,
                student.RollNumber,
                student.AdmissionNumber,
                student.Class != null ? $"{student.Class.Name}{(student.Section != null ? " - " + student.Section.Name : "")}" : (student.Batch != null ? student.Batch.Name : "N/A"),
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
                c.CreatedAt,
                0,
                0m
            ))
            .ToListAsync();

        var (tenantHasSchool, tenantHasCoaching) = await ResolveTenantModulesAsync();
        bool allowCoachingHeads = tenantHasCoaching && !(student.IsSchoolStudent && !student.IsCoachingStudent);
        bool allowSchoolHeads = tenantHasSchool && !(!student.IsSchoolStudent && student.IsCoachingStudent);

        var feeHeads = await _dbContext.FeeHeads
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive)
            .OrderBy(h => h.Name)
            .ToListAsync();

        var headById = feeHeads.ToDictionary(h => h.Id, h => h);
        var activeRuleHeadIds = activeConcessions
            .Where(c => c.Status == "Active" && c.FeeHeadId.HasValue)
            .Select(c => c.FeeHeadId!.Value)
            .ToHashSet();

        // Dynamically resolve Fee Head monthly rates from student's Class / Batch Fee Structure (never hardcoded)
        var matrixRateByHeadId = new Dictionary<Guid, decimal>();
        if (student.ClassId.HasValue || student.BatchId.HasValue)
        {
            var matrixStructures = await _dbContext.ClassFeeStructures
                .AsNoTracking()
                .Where(cfs => cfs.TenantId == _currentUser.TenantId && cfs.IsActive &&
                    ((student.ClassId.HasValue && cfs.ClassId == student.ClassId.Value) ||
                     (student.BatchId.HasValue && cfs.BatchId == student.BatchId.Value)))
                .ToListAsync();
            foreach (var grp in matrixStructures.GroupBy(cfs => cfs.FeeHeadId))
            {
                var maxRate = grp.Max(x => x.Amount);
                if (maxRate > 0m)
                    matrixRateByHeadId[grp.Key] = maxRate;
            }
        }

        var nowIstOv = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date;
        var activeStudentOverrides = await _dbContext.StudentFeeOverrides
            .AsNoTracking()
            .Where(o => o.TenantId == _currentUser.TenantId &&
                        o.StudentId == student.Id &&
                        o.Status == "Active" &&
                        o.ApplicableFrom <= nowIstOv &&
                        (o.ApplicableTo == null || o.ApplicableTo >= nowIstOv))
            .ToListAsync();
        foreach (var ov in activeStudentOverrides.Where(x => x.CustomAmount > 0m))
        {
            matrixRateByHeadId[ov.FeeHeadId] = ov.CustomAmount;
        }

        var headOptions = new List<StudentDiscountHeadOptionDto>();
        var seenHeadKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // First surface heads actually appearing in student's pending invoices with exact per-month amount
        foreach (var invDto in pendingDtos)
        {
            int months = Math.Max(1, invDto.MonthsCovered);
            foreach (var it in invDto.Items.Where(x => x.Amount > 0 && x.Description != "InventoryKit" && x.Description != "LateFeeFine"))
            {
                string key = it.FeeHeadId.HasValue ? $"ID:{it.FeeHeadId.Value}" : $"NAME:{it.HeadName.Trim()}";
                if (!seenHeadKeys.Add(key))
                    continue;

                FeeHead? fh = null;
                if (it.FeeHeadId.HasValue)
                    headById.TryGetValue(it.FeeHeadId.Value, out fh);
                int itemMonths = !string.IsNullOrWhiteSpace(it.TargetMonthKey) ? 1 : months;
                decimal perMonth = itemMonths > 1 ? Math.Round(it.Amount / itemMonths, 2) : it.Amount;
                decimal matrixAmt = (it.FeeHeadId.HasValue && matrixRateByHeadId.TryGetValue(it.FeeHeadId.Value, out var mr)) ? mr : perMonth;
                bool hasRule = it.FeeHeadId.HasValue && activeRuleHeadIds.Contains(it.FeeHeadId.Value);
                headOptions.Add(new StudentDiscountHeadOptionDto(it.FeeHeadId, fh?.Name ?? it.HeadName, fh?.Code ?? "CUSTOM", perMonth, matrixAmt, hasRule));
            }
        }

        // Also append active recurring heads not currently on pending bills (filtered by licensed modules & student division)
        foreach (var fh in feeHeads)
        {
            if (!IsFeeHeadAllowedForScope(fh, allowSchoolHeads, allowCoachingHeads))
                continue;
            string key = $"ID:{fh.Id}";
            if (!seenHeadKeys.Add(key))
                continue;
            matrixRateByHeadId.TryGetValue(fh.Id, out decimal matrixAmt);
            bool hasRule = activeRuleHeadIds.Contains(fh.Id);
            headOptions.Add(new StudentDiscountHeadOptionDto(fh.Id, fh.Name, fh.Code, 0m, matrixAmt, hasRule));
        }

        var (_, _, _, currentSessionEnd, currentSessionLabel) = await ResolveCurrentSessionWindowAsync();

        return Ok(new StudentDiscountContextDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.AdmissionNumber,
            student.Class?.Name,
            student.Section?.Name,
            student.Batch?.Name,
            student.BranchId ?? _currentUser.BranchId,
            student.Branch?.Name,
            pendingDtos,
            activeConcessions,
            headOptions,
            currentSessionEnd,
            currentSessionLabel
        ));
    }

    private static DateTime? NormalizeFromDate(DateTime? dt) =>
        dt.HasValue ? dt.Value.Date : null;

    private async Task<(bool HasSchool, bool HasCoaching)> ResolveTenantModulesAsync()
    {
        var mods = await _dbContext.Tenants
            .AsNoTracking()
            .Where(t => t.Id == _currentUser.TenantId)
            .Select(t => new { t.HasSchoolModule, t.HasCoachingModule })
            .FirstOrDefaultAsync();
        return (mods?.HasSchoolModule ?? true, mods?.HasCoachingModule ?? true);
    }

    private static bool IsFeeHeadAllowedForScope(FeeHead h, bool allowSchool, bool allowCoaching)
    {
        var scope = (h.ApplicableTo ?? "Both").Trim();
        var code = (h.Code ?? string.Empty).Trim();
        bool isCoachingHead = string.Equals(scope, "Coaching", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(code, "COACH", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(code, "COACHING", StringComparison.OrdinalIgnoreCase) ||
            code.StartsWith("COACH_", StringComparison.OrdinalIgnoreCase);
        bool isSchoolHead = string.Equals(scope, "School", StringComparison.OrdinalIgnoreCase) ||
            code.StartsWith("SCH_", StringComparison.OrdinalIgnoreCase);

        if (!allowCoaching && isCoachingHead) return false;
        if (!allowSchool && isSchoolHead) return false;
        return true;
    }

    private static DateTime? NormalizeToDate(DateTime? dt) =>
        dt.HasValue ? dt.Value.Date.AddHours(23).AddMinutes(59).AddSeconds(59) : null;

    private async Task<(DateTime NowIst, int FyStartMonth, DateTime SessionStart, DateTime SessionEnd, string SessionLabel)> ResolveCurrentSessionWindowAsync()
    {
        var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz());
        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        int fyStartMonth = settings?.FinancialYearStartMonth ?? 4;
        int startYear = nowIst.Month >= fyStartMonth ? nowIst.Year : nowIst.Year - 1;
        var sessionStart = new DateTime(startYear, fyStartMonth, 1);
        var sessionEnd = sessionStart.AddYears(1).AddDays(-1);
        return (nowIst, fyStartMonth, sessionStart, sessionEnd, $"{startYear}-{startYear + 1}");
    }

    [HttpPost("apply-student-discount")]
    public async Task<ActionResult<ApplyStudentDiscountResultDto>> ApplyStudentDiscount([FromBody] ApplyStudentDiscountRequestDto dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        if (dto.StudentId == Guid.Empty)
            return BadRequest(new { message = "StudentId is required." });

        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest(new { message = "Discount / Concession title is required." });

        if (dto.DiscountValue <= 0)
            return BadRequest(new { message = "Discount value must be greater than zero." });

        string mode = dto.DiscountMode == "Percentage" ? "Percentage" : "FixedAmount";
        if (mode == "Percentage" && dto.DiscountValue > 100m)
            return BadRequest(new { message = "Percentage discount cannot exceed 100%." });

        string scope = string.IsNullOrWhiteSpace(dto.ApplicationScope) ? "PendingAndFuture" : dto.ApplicationScope.Trim();
        bool saveFutureRule = scope is "PendingAndFuture" or "FutureOnly";
        bool applyToPending = scope is "PendingAndFuture" or "SelectedPendingInvoices";

        if (scope == "SelectedPendingInvoices" && (dto.InvoiceIds == null || dto.InvoiceIds.Count == 0))
            return BadRequest(new { message = "Please select at least one pending invoice to apply discount." });

        var student = await _dbContext.Students
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == dto.StudentId && s.TenantId == _currentUser.TenantId);

        if (student == null)
            return NotFound(new { message = "Student not found." });

        if (_currentUser.BranchId.HasValue && student.BranchId.HasValue && student.BranchId != _currentUser.BranchId.Value)
            return Forbid();

        var rawTargets = (dto.TargetHeads != null && dto.TargetHeads.Count > 0)
            ? dto.TargetHeads
            : new List<ApplyStudentDiscountTargetHeadDto> { new(dto.FeeHeadId, dto.TargetHeadName) };

        var targetSpecs = rawTargets
            .GroupBy(t => $"{(t.FeeHeadId.HasValue ? t.FeeHeadId.Value.ToString() : "NONE")}|{(t.TargetHeadName ?? "").Trim().ToLowerInvariant()}")
            .Select(g => g.First())
            .ToList();

        var tenantHeads = await _dbContext.FeeHeads
            .Where(h => h.TenantId == _currentUser.TenantId)
            .ToDictionaryAsync(h => h.Id, h => h);

        string cleanTitle = dto.Title.Trim();
        string valueSuffix = mode == "Percentage" ? $"{dto.DiscountValue:0.##}%" : $"₹{dto.DiscountValue:0.##}";

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            Guid? firstCreatedConcessionId = null;
            var updatedInvoiceIdsSet = new HashSet<Guid>();
            int headsRemovedCount = 0;
            decimal totalDiscount = 0m;
            int rulesSaved = 0;

            foreach (var spec in targetSpecs)
            {
                var specFeeHead = spec.FeeHeadId.HasValue && tenantHeads.TryGetValue(spec.FeeHeadId.Value, out var fhFound)
                    ? fhFound
                    : null;
                string resolvedSpecHeadName = specFeeHead?.Name ?? spec.TargetHeadName?.Trim() ?? string.Empty;
                string specTitle = (targetSpecs.Count > 1 && !string.IsNullOrWhiteSpace(resolvedSpecHeadName))
                    ? $"{resolvedSpecHeadName} Waiver"
                    : cleanTitle;
                string fullSpecLabel = specTitle.Contains(valueSuffix, StringComparison.OrdinalIgnoreCase)
                    ? specTitle
                    : $"{specTitle} ({valueSuffix})";

                Guid? createdConcessionId = null;
                if (saveFutureRule)
                {
                    StudentFeeConcession? existingToUpdate = (targetSpecs.Count == 1 && dto.ReplaceExistingConcessionId.HasValue)
                        ? await _dbContext.StudentFeeConcessions.FirstOrDefaultAsync(c =>
                            c.Id == dto.ReplaceExistingConcessionId.Value &&
                            c.TenantId == _currentUser.TenantId &&
                            c.StudentId == student.Id)
                        : (spec.FeeHeadId.HasValue
                            ? await _dbContext.StudentFeeConcessions.FirstOrDefaultAsync(c =>
                                c.TenantId == _currentUser.TenantId &&
                                c.StudentId == student.Id &&
                                c.FeeHeadId == spec.FeeHeadId.Value &&
                                (c.Status == "Active" || c.Status == "Suspended"))
                            : null);

                    if (existingToUpdate != null)
                    {
                        existingToUpdate.ConcessionType = !string.IsNullOrWhiteSpace(dto.ConcessionType) ? dto.ConcessionType.Trim() : existingToUpdate.ConcessionType;
                        existingToUpdate.Title = specTitle;
                        existingToUpdate.DiscountMode = mode;
                        existingToUpdate.DiscountValue = dto.DiscountValue;
                        existingToUpdate.FeeHeadId = spec.FeeHeadId;
                        if (dto.ApplicableFrom.HasValue)
                            existingToUpdate.ApplicableFrom = NormalizeFromDate(dto.ApplicableFrom)!.Value;
                        existingToUpdate.ApplicableTo = NormalizeToDate(dto.ApplicableTo);
                        existingToUpdate.Status = "Active";
                        if (!string.IsNullOrWhiteSpace(dto.ApprovedBy))
                            existingToUpdate.ApprovedBy = dto.ApprovedBy.Trim();
                        existingToUpdate.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();
                        await _dbContext.SaveChangesAsync();
                        createdConcessionId = existingToUpdate.Id;
                    }
                    else
                    {
                        var concession = new StudentFeeConcession
                        {
                            Id = Guid.NewGuid(),
                            TenantId = _currentUser.TenantId,
                            BranchId = student.BranchId ?? _currentUser.BranchId,
                            StudentId = student.Id,
                            ConcessionType = !string.IsNullOrWhiteSpace(dto.ConcessionType) ? dto.ConcessionType.Trim() : "SpecialManagement",
                            Title = specTitle,
                            DiscountMode = mode,
                            DiscountValue = dto.DiscountValue,
                            FeeHeadId = spec.FeeHeadId,
                            ApplicableFrom = NormalizeFromDate(dto.ApplicableFrom) ?? TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date,
                            ApplicableTo = NormalizeToDate(dto.ApplicableTo),
                            Status = "Active",
                            ApprovedBy = !string.IsNullOrWhiteSpace(dto.ApprovedBy) ? dto.ApprovedBy.Trim() : (_currentUser.Username ?? "Administration"),
                            Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim(),
                            CreatedAt = DateTime.UtcNow
                        };
                        _dbContext.StudentFeeConcessions.Add(concession);
                        await _dbContext.SaveChangesAsync();
                        createdConcessionId = concession.Id;
                    }
                    firstCreatedConcessionId ??= createdConcessionId;
                    rulesSaved++;
                }

                if (applyToPending && dto.InvoiceIds != null && dto.InvoiceIds.Count > 0)
                {
                    var (_, specDisc, specRem) = await ApplyStudentDiscountToInvoicesAsync(
                        student.Id,
                        spec.FeeHeadId,
                        string.IsNullOrWhiteSpace(resolvedSpecHeadName) ? null : resolvedSpecHeadName,
                        mode,
                        dto.DiscountValue,
                        fullSpecLabel,
                        createdConcessionId?.ToString() ?? "OneTime",
                        dto.InvoiceIds,
                        null,
                        null,
                        dto.PendingBillMode,
                        updatedInvoiceIdsSet
                    );
                    totalDiscount += specDisc;
                    headsRemovedCount += specRem;
                }

                // Also catch any pre-generated future Auto-Pilot / upcoming unpaid invoices inside the new rule's active window
                if (saveFutureRule)
                {
                    var ruleFrom = NormalizeFromDate(dto.ApplicableFrom) ?? TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date;
                    var ruleTo = NormalizeToDate(dto.ApplicableTo);
                    string syncMode = !string.IsNullOrWhiteSpace(dto.PendingBillMode)
                        ? dto.PendingBillMode
                        : ((mode == "Percentage" && dto.DiscountValue >= 100m && spec.FeeHeadId.HasValue) ? "RemoveHead" : "ConcessionItem");
                    var (_, futDisc, futRem) = await ApplyConcessionToMatchingUnpaidInvoicesAsync(
                        student.Id,
                        spec.FeeHeadId,
                        string.IsNullOrWhiteSpace(resolvedSpecHeadName) ? null : resolvedSpecHeadName,
                        mode,
                        dto.DiscountValue,
                        fullSpecLabel,
                        createdConcessionId?.ToString() ?? "FutureSync",
                        ruleFrom,
                        ruleTo,
                        syncMode,
                        updatedInvoiceIdsSet,
                        futureGeneratedMonthsOnly: true
                    );
                    totalDiscount += futDisc;
                    headsRemovedCount += futRem;
                }
            }

            int updatedCount = updatedInvoiceIdsSet.Count;
            await transaction.CommitAsync();

            string actionDesc = headsRemovedCount > 0
                ? $"removed {headsRemovedCount} fee head item(s) across {updatedCount} pending invoice(s) (-₹{totalDiscount:N0})"
                : $"updated {updatedCount} pending invoice(s) (-₹{totalDiscount:N0})";

            string msgEn = saveFutureRule && updatedCount > 0
                ? $"Applied ({targetSpecs.Count} fee head(s)) for {student.StudentName}: {actionDesc} AND saved {rulesSaved} future rule(s)."
                : saveFutureRule
                    ? $"Saved {rulesSaved} future concession rule(s) for {student.StudentName}."
                    : $"Successfully {actionDesc} for {student.StudentName}.";

            string msgHi = saveFutureRule && updatedCount > 0
                ? $"{student.StudentName} के {targetSpecs.Count} फीस मदों पर छूट लागू हो गई: {updatedCount} बिलों में ₹{totalDiscount:N0} कम हुए और आगे के महीनों के नियम सेव हो गए।"
                : saveFutureRule
                    ? $"{student.StudentName} के लिए आगे के महीनों के स्थायी छूट नियम सेव हो गए।"
                    : $"{student.StudentName} के {updatedCount} चुने गए बिलों पर ₹{totalDiscount:N0} की छूट लागू हो गई।";

            return Ok(new ApplyStudentDiscountResultDto(
                firstCreatedConcessionId,
                updatedCount,
                Math.Round(totalDiscount, 2),
                msgEn,
                msgHi,
                headsRemovedCount
            ));
        });
    }

    [HttpGet("bulk-poor-students-roster")]
    public async Task<ActionResult<BulkPoorStudentRosterResponseDto>> GetBulkPoorStudentsRoster(
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] string? scopeMode = null,
        [FromQuery] Guid? feeHeadId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? ruleStatus = null,
        [FromQuery] string? sortBy = "studentName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 20)
    {
        if (pageNumber < 1) pageNumber = 1;
        pageSize = Math.Clamp(pageSize, 1, 500);
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        bool hasSchool = tenant?.HasSchoolModule ?? true;
        bool hasCoaching = tenant?.HasCoachingModule ?? true;

        var studentsQuery = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .Where(s => s.TenantId == _currentUser.TenantId && s.IsActive);

        if (_currentUser.BranchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BranchId == _currentUser.BranchId.Value || s.BranchId == null);

        string normalizedScope = (scopeMode ?? "").Trim().ToLowerInvariant();
        if (normalizedScope == "school" || !hasCoaching)
            studentsQuery = studentsQuery.Where(s => s.IsSchoolStudent);
        else if (normalizedScope == "coaching" && hasCoaching)
            studentsQuery = studentsQuery.Where(s => s.IsCoachingStudent);

        if (classId.HasValue && classId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.ClassId == classId.Value);

        if (batchId.HasValue && batchId.Value != Guid.Empty && hasCoaching)
            studentsQuery = studentsQuery.Where(s => s.BatchId == batchId.Value);

        if (!string.IsNullOrWhiteSpace(search))
        {
            string term = search.Trim().ToLowerInvariant();
            studentsQuery = studentsQuery.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                s.RollNumber.ToLower().Contains(term) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.ParentName != null && s.ParentName.ToLower().Contains(term)) ||
                (s.ParentWhatsAppPhone != null && s.ParentWhatsAppPhone.ToLower().Contains(term)));
        }

        var students = await studentsQuery
            .OrderBy(s => s.Class != null ? s.Class.Name : "")
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        var (bulkHasSchool, bulkHasCoaching) = await ResolveTenantModulesAsync();
        var allBulkHeads = await _dbContext.FeeHeads
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive)
            .OrderBy(h => h.Name)
            .ToListAsync();
        var feeHeads = allBulkHeads
            .Where(h => IsFeeHeadAllowedForScope(h, bulkHasSchool, bulkHasCoaching))
            .ToList();

        Guid? selectedHeadId = feeHeadId ?? feeHeads.FirstOrDefault(h => h.Code == "TUI" || h.Name.Contains("Tuition", StringComparison.OrdinalIgnoreCase))?.Id;

        var pendingInvoices = studentIds.Count > 0
            ? await _dbContext.FeeInvoices
                .AsNoTracking()
                .Include(i => i.Items)
                .Where(i => i.TenantId == _currentUser.TenantId &&
                            studentIds.Contains(i.StudentId) &&
                            i.Status != InvoiceStatus.Cancelled &&
                            i.InvoiceCategory != "Inventory" &&
                            i.TotalAmount > i.PaidAmount)
                .ToListAsync()
            : new List<FeeInvoice>();

        var pendingByStudent = pendingInvoices
            .GroupBy(i => i.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var concessionsByStudent = studentIds.Count > 0
            ? (await _dbContext.StudentFeeConcessions
                .AsNoTracking()
                .Include(c => c.FeeHead)
                .Where(c => c.TenantId == _currentUser.TenantId &&
                            studentIds.Contains(c.StudentId) &&
                            (c.Status == "Active" || c.Status == "Suspended"))
                .ToListAsync())
                .GroupBy(c => c.StudentId)
                .ToDictionary(g => g.Key, g => g.ToList())
            : new Dictionary<Guid, List<StudentFeeConcession>>();

        var classIds = students.Where(s => s.ClassId.HasValue).Select(s => s.ClassId!.Value).Distinct().ToList();
        var batchIds = students.Where(s => s.BatchId.HasValue).Select(s => s.BatchId!.Value).Distinct().ToList();
        var structures = (classIds.Count > 0 || batchIds.Count > 0)
            ? await _dbContext.ClassFeeStructures
                .AsNoTracking()
                .Where(cfs => cfs.TenantId == _currentUser.TenantId && cfs.IsActive &&
                    ((cfs.ClassId.HasValue && classIds.Contains(cfs.ClassId.Value)) ||
                     (cfs.BatchId.HasValue && batchIds.Contains(cfs.BatchId.Value))))
                .ToListAsync()
            : new List<ClassFeeStructure>();

        var nowIstRoster = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date;
        var rosterOverridesByStudent = (studentIds.Count > 0 && selectedHeadId.HasValue)
            ? (await _dbContext.StudentFeeOverrides
                .AsNoTracking()
                .Where(o => o.TenantId == _currentUser.TenantId &&
                            o.Status == "Active" &&
                            o.FeeHeadId == selectedHeadId.Value &&
                            studentIds.Contains(o.StudentId) &&
                            o.ApplicableFrom <= nowIstRoster &&
                            (o.ApplicableTo == null || o.ApplicableTo >= nowIstRoster))
                .ToListAsync())
                .GroupBy(o => o.StudentId)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.UpdatedAt ?? x.CreatedAt).First().CustomAmount)
            : new Dictionary<Guid, decimal>();

        var rows = students.Select(s =>
        {
            pendingByStudent.TryGetValue(s.Id, out var stuInvs);
            int pCount = stuInvs?.Count ?? 0;
            decimal pDue = stuInvs?.Sum(x => Math.Max(0m, x.TotalAmount - x.PaidAmount)) ?? 0m;

            decimal headRate = 0m;
            if (selectedHeadId.HasValue)
            {
                if (stuInvs != null)
                {
                    foreach (var inv in stuInvs)
                    {
                        var matchedIt = inv.Items.FirstOrDefault(it => it.Amount > 0 && it.FeeHeadId == selectedHeadId.Value);
                        if (matchedIt != null)
                        {
                            int mCount = !string.IsNullOrWhiteSpace(matchedIt.TargetMonthKey) ? 1 : Math.Max(1, EstimateMonthsInInvoice(inv, inv.Items.ToList()));
                            headRate = mCount > 1 ? Math.Round(matchedIt.Amount / mCount, 2) : matchedIt.Amount;
                            break;
                        }
                    }
                }
                if (headRate <= 0m && rosterOverridesByStudent.TryGetValue(s.Id, out var ovRate) && ovRate > 0m)
                {
                    headRate = ovRate;
                }
                if (headRate <= 0m)
                {
                    var stStruct = structures.FirstOrDefault(cfs =>
                        cfs.FeeHeadId == selectedHeadId.Value &&
                        ((s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value) ||
                         (s.BatchId.HasValue && cfs.BatchId == s.BatchId.Value)));
                    if (stStruct != null) headRate = stStruct.Amount;
                }
            }

            concessionsByStudent.TryGetValue(s.Id, out var stuConcs);
            var summaries = stuConcs != null
                ? stuConcs.Select(c =>
                {
                    string v = c.DiscountMode == "Percentage" ? $"{c.DiscountValue:0.##}%" : $"₹{c.DiscountValue:0.##}";
                    string h = c.FeeHead?.Name ?? "Recurring";
                    string st = c.Status == "Suspended" ? "Paused" : "Active";
                    return $"{h}: {v} ({st})";
                }).ToList()
                : new List<string>();

            return new BulkPoorStudentRowDto(
                s.Id,
                s.StudentName,
                s.RollNumber,
                s.AdmissionNumber,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.ClassId,
                s.Class?.Name,
                s.Section?.Name,
                hasCoaching ? s.BatchId : null,
                hasCoaching ? s.Batch?.Name : null,
                s.BranchId,
                s.Branch?.Name,
                pCount,
                Math.Round(pDue, 2),
                Math.Round(headRate, 2),
                summaries
            );
        }).ToList();

        string normalizedRuleFilter = (ruleStatus ?? "").Trim().ToLowerInvariant();
        if (normalizedRuleFilter == "withdues")
            rows = rows.Where(r => r.TotalPendingDue > 0m).ToList();
        else if (normalizedRuleFilter == "withrules")
            rows = rows.Where(r => r.ExistingRuleSummaries.Count > 0).ToList();
        else if (normalizedRuleFilter == "norules")
            rows = rows.Where(r => r.ExistingRuleSummaries.Count == 0).ToList();

        rows = (sortBy ?? "studentName").Trim().ToLowerInvariant() switch
        {
            "classname" or "class" => (sortDescending
                ? rows.OrderByDescending(r => r.ClassName ?? "").ThenByDescending(r => r.StudentName)
                : rows.OrderBy(r => r.ClassName ?? "").ThenBy(r => r.StudentName)).ToList(),
            "parentname" or "guardian" => (sortDescending
                ? rows.OrderByDescending(r => r.ParentName ?? "").ThenByDescending(r => r.StudentName)
                : rows.OrderBy(r => r.ParentName ?? "").ThenBy(r => r.StudentName)).ToList(),
            "activeheadrate" or "headrate" => (sortDescending
                ? rows.OrderByDescending(r => r.ActiveHeadRate).ThenBy(r => r.StudentName)
                : rows.OrderBy(r => r.ActiveHeadRate).ThenBy(r => r.StudentName)).ToList(),
            "totalpendingdue" or "pendingdue" => (sortDescending
                ? rows.OrderByDescending(r => r.TotalPendingDue).ThenBy(r => r.StudentName)
                : rows.OrderBy(r => r.TotalPendingDue).ThenBy(r => r.StudentName)).ToList(),
            _ => (sortDescending
                ? rows.OrderByDescending(r => r.StudentName)
                : rows.OrderBy(r => r.StudentName)).ToList()
        };

        int totalCount = rows.Count;
        decimal totalPendingDueAll = Math.Round(rows.Sum(r => r.TotalPendingDue), 2);
        var pagedRows = rows
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        var headOptions = feeHeads
            .Select(h => new StudentDiscountHeadOptionDto(h.Id, h.Name, h.Code, 0m))
            .ToList();

        var (_, _, _, sessionEnd, sessionLabel) = await ResolveCurrentSessionWindowAsync();

        return Ok(new BulkPoorStudentRosterResponseDto(
            pagedRows,
            headOptions,
            sessionEnd,
            sessionLabel,
            totalCount,
            pageNumber,
            pageSize,
            totalPendingDueAll
        ));
    }

    [HttpPost("bulk-apply-student-discount")]
    public async Task<ActionResult<BulkApplyStudentDiscountResultDto>> BulkApplyStudentDiscount([FromBody] BulkApplyStudentDiscountRequestDto dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        if (dto.StudentIds == null || dto.StudentIds.Count == 0)
            return BadRequest(new { message = "Please select at least one student." });

        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest(new { message = "Waiver / Concession title is required." });

        if (dto.DiscountValue <= 0)
            return BadRequest(new { message = "Discount value must be greater than zero." });

        string mode = dto.DiscountMode == "Percentage" ? "Percentage" : "FixedAmount";
        if (mode == "Percentage" && dto.DiscountValue > 100m)
            return BadRequest(new { message = "Percentage discount cannot exceed 100%." });

        string scope = string.IsNullOrWhiteSpace(dto.ApplicationScope) ? "PendingAndFuture" : dto.ApplicationScope.Trim();
        bool saveFutureRule = scope is "PendingAndFuture" or "FutureOnly";
        bool applyToPending = scope is "PendingAndFuture" or "SelectedPendingInvoices";

        var feeHead = dto.FeeHeadId.HasValue
            ? await _dbContext.FeeHeads.AsNoTracking().FirstOrDefaultAsync(h => h.Id == dto.FeeHeadId.Value && h.TenantId == _currentUser.TenantId)
            : null;

        string resolvedHeadName = feeHead?.Name ?? dto.TargetHeadName?.Trim() ?? string.Empty;
        string cleanTitle = dto.Title.Trim();
        string valueSuffix = mode == "Percentage" ? $"{dto.DiscountValue:0.##}%" : $"₹{dto.DiscountValue:0.##}";
        string fullLabel = cleanTitle.Contains(valueSuffix, StringComparison.OrdinalIgnoreCase)
            ? cleanTitle
            : $"{cleanTitle} ({valueSuffix})";

        var targetStudentIds = dto.StudentIds.Distinct().ToList();
        var studentsQuery = _dbContext.Students
            .Where(s => s.TenantId == _currentUser.TenantId && s.IsActive && targetStudentIds.Contains(s.Id));
        if (_currentUser.BranchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BranchId == _currentUser.BranchId.Value || s.BranchId == null);

        var targetStudents = await studentsQuery.ToListAsync();
        if (targetStudents.Count == 0)
            return NotFound(new { message = "No eligible students found in active tenant/branch." });

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var existingRules = saveFutureRule
                ? await _dbContext.StudentFeeConcessions
                    .Where(c => c.TenantId == _currentUser.TenantId &&
                                targetStudentIds.Contains(c.StudentId) &&
                                c.FeeHeadId == dto.FeeHeadId &&
                                (c.Status == "Active" || c.Status == "Suspended"))
                    .ToListAsync()
                : new List<StudentFeeConcession>();

            var ruleByStudent = existingRules
                .GroupBy(c => c.StudentId)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.Status == "Active").ThenByDescending(x => x.CreatedAt).First());

            int concessionsSaved = 0;
            int totalInvoicesUpdated = 0;
            int totalHeadsRemoved = 0;
            decimal totalDiscountApplied = 0m;

            foreach (var stu in targetStudents)
            {
                Guid? refRuleId = null;
                if (saveFutureRule)
                {
                    if (ruleByStudent.TryGetValue(stu.Id, out var existingRule))
                    {
                        existingRule.ConcessionType = !string.IsNullOrWhiteSpace(dto.ConcessionType) ? dto.ConcessionType.Trim() : existingRule.ConcessionType;
                        existingRule.Title = cleanTitle;
                        existingRule.DiscountMode = mode;
                        existingRule.DiscountValue = dto.DiscountValue;
                        if (dto.ApplicableFrom.HasValue)
                            existingRule.ApplicableFrom = NormalizeFromDate(dto.ApplicableFrom)!.Value;
                        existingRule.ApplicableTo = NormalizeToDate(dto.ApplicableTo);
                        existingRule.Status = "Active";
                        if (!string.IsNullOrWhiteSpace(dto.ApprovedBy))
                            existingRule.ApprovedBy = dto.ApprovedBy.Trim();
                        if (dto.Remarks != null)
                            existingRule.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();
                        refRuleId = existingRule.Id;
                    }
                    else
                    {
                        var concession = new StudentFeeConcession
                        {
                            Id = Guid.NewGuid(),
                            TenantId = _currentUser.TenantId,
                            BranchId = stu.BranchId ?? _currentUser.BranchId,
                            StudentId = stu.Id,
                            ConcessionType = !string.IsNullOrWhiteSpace(dto.ConcessionType) ? dto.ConcessionType.Trim() : "EWS_RTE",
                            Title = cleanTitle,
                            DiscountMode = mode,
                            DiscountValue = dto.DiscountValue,
                            FeeHeadId = dto.FeeHeadId,
                            ApplicableFrom = NormalizeFromDate(dto.ApplicableFrom) ?? TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date,
                            ApplicableTo = NormalizeToDate(dto.ApplicableTo),
                            Status = "Active",
                            ApprovedBy = !string.IsNullOrWhiteSpace(dto.ApprovedBy) ? dto.ApprovedBy.Trim() : (_currentUser.Username ?? "Administration"),
                            Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim(),
                            CreatedAt = DateTime.UtcNow
                        };
                        _dbContext.StudentFeeConcessions.Add(concession);
                        refRuleId = concession.Id;
                    }
                    concessionsSaved++;
                }

                if (applyToPending)
                {
                    var (upd, disc, rem) = await ApplyStudentDiscountToInvoicesAsync(
                        stu.Id,
                        dto.FeeHeadId,
                        string.IsNullOrWhiteSpace(resolvedHeadName) ? null : resolvedHeadName,
                        mode,
                        dto.DiscountValue,
                        fullLabel,
                        refRuleId?.ToString() ?? "BulkFreeShip",
                        null,
                        null,
                        null,
                        dto.PendingBillMode
                    );
                    totalInvoicesUpdated += upd;
                    totalDiscountApplied += disc;
                    totalHeadsRemoved += rem;
                }
                else if (saveFutureRule)
                {
                    var ruleFrom = NormalizeFromDate(dto.ApplicableFrom) ?? TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date;
                    var ruleTo = NormalizeToDate(dto.ApplicableTo);
                    var (upd, disc, rem) = await ApplyConcessionToMatchingUnpaidInvoicesAsync(
                        stu.Id,
                        dto.FeeHeadId,
                        string.IsNullOrWhiteSpace(resolvedHeadName) ? null : resolvedHeadName,
                        mode,
                        dto.DiscountValue,
                        fullLabel,
                        refRuleId?.ToString() ?? "BulkFreeShipFutureSync",
                        ruleFrom,
                        ruleTo,
                        dto.PendingBillMode,
                        new HashSet<Guid>(),
                        futureGeneratedMonthsOnly: true
                    );
                    totalInvoicesUpdated += upd;
                    totalDiscountApplied += disc;
                    totalHeadsRemoved += rem;
                }
            }

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            string headLabel = !string.IsNullOrWhiteSpace(resolvedHeadName) ? resolvedHeadName : "Selected Fee";
            string msgEn = $"Applied {headLabel} ({valueSuffix} Off) for {targetStudents.Count} student(s): " +
                (totalHeadsRemoved > 0
                    ? $"removed {totalHeadsRemoved} head item(s) across {totalInvoicesUpdated} pending invoice(s) (-₹{totalDiscountApplied:N0})"
                    : $"updated {totalInvoicesUpdated} pending invoice(s) (-₹{totalDiscountApplied:N0})") +
                (concessionsSaved > 0 ? $" and saved/updated {concessionsSaved} future free-ship rule(s)." : ".");

            string msgHi = $"{targetStudents.Count} छात्रों के लिए {headLabel} ({valueSuffix} छूट) लागू हो गई: " +
                $"{totalInvoicesUpdated} पुराने बिलों में ₹{totalDiscountApplied:N0} कम हुए" +
                (concessionsSaved > 0 ? $" और {concessionsSaved} छात्रों के आगे के महीनों का स्थायी नियम सेव हो गया।" : "।");

            return Ok(new BulkApplyStudentDiscountResultDto(
                targetStudents.Count,
                concessionsSaved,
                totalInvoicesUpdated,
                totalHeadsRemoved,
                Math.Round(totalDiscountApplied, 2),
                msgEn,
                msgHi
            ));
        });
    }

    /// <summary>
    /// Synchronizes saved Active StudentFeeConcessions onto already-generated unpaid invoices (e.g. Auto-Pilot next-month bills)
    /// whose DueDate falls within each rule's [ApplicableFrom .. ApplicableTo] window. Strictly idempotent and tenant/branch scoped.
    /// </summary>
    [HttpPost("sync-active-to-invoices")]
    public async Task<ActionResult<SyncActiveConcessionsResultDto>> SyncActiveConcessionsToInvoices([FromBody] SyncActiveConcessionsRequestDto? dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId ?? dto?.BranchId;
        string requestedMode = (dto?.PendingBillMode ?? "Auto").Trim();

        var rulesQuery = _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Include(c => c.FeeHead)
            .Include(c => c.Student)
            .Where(c => c.TenantId == tenantId && c.Status == "Active" && c.Student != null && c.Student.IsActive && !c.Student.IsDeleted);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
            rulesQuery = rulesQuery.Where(c => c.BranchId == branchId.Value || c.BranchId == null);

        if (dto?.StudentId.HasValue == true && dto.StudentId.Value != Guid.Empty)
            rulesQuery = rulesQuery.Where(c => c.StudentId == dto.StudentId.Value);

        var activeRules = await rulesQuery
            .OrderBy(c => c.CreatedAt)
            .ToListAsync();

        if (activeRules.Count == 0)
        {
            return Ok(new SyncActiveConcessionsResultDto(
                0, 0, 0, 0, 0m,
                "No active student concession rules found to synchronize.",
                "सिंक करने के लिए कोई सक्रिय छात्र छूट नियम नहीं मिला।"
            ));
        }

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var updatedInvoiceIds = new HashSet<Guid>();
            var affectedStudentIds = new HashSet<Guid>();
            int totalHeadsRemoved = 0;
            decimal totalDiscountApplied = 0m;

            foreach (var rule in activeRules)
            {
                string valueSuffix = rule.DiscountMode == "Percentage" ? $"{rule.DiscountValue:0.##}%" : $"₹{rule.DiscountValue:0.##}";
                string label = rule.Title.Contains(valueSuffix, StringComparison.OrdinalIgnoreCase)
                    ? rule.Title
                    : $"{rule.Title} ({valueSuffix})";

                string billMode = string.Equals(requestedMode, "RemoveHead", StringComparison.OrdinalIgnoreCase)
                    ? "RemoveHead"
                    : string.Equals(requestedMode, "ConcessionItem", StringComparison.OrdinalIgnoreCase)
                        ? "ConcessionItem"
                        : ((rule.DiscountMode == "Percentage" && rule.DiscountValue >= 100m && rule.FeeHeadId.HasValue) ? "RemoveHead" : "ConcessionItem");

                var (upd, disc, rem) = await ApplyConcessionToMatchingUnpaidInvoicesAsync(
                    rule.StudentId,
                    rule.FeeHeadId,
                    rule.FeeHead?.Name,
                    rule.DiscountMode,
                    rule.DiscountValue,
                    label,
                    rule.Id.ToString(),
                    rule.ApplicableFrom,
                    rule.ApplicableTo,
                    billMode,
                    updatedInvoiceIds,
                    futureGeneratedMonthsOnly: false
                );

                if (upd > 0)
                {
                    affectedStudentIds.Add(rule.StudentId);
                    totalHeadsRemoved += rem;
                    totalDiscountApplied += disc;
                }
            }

            await transaction.CommitAsync();

            int invCount = updatedInvoiceIds.Count;
            string msgEn = invCount > 0
                ? $"Checked {activeRules.Count} active concession rule(s): synced {invCount} unpaid invoice(s) across {affectedStudentIds.Count} student(s) (removed {totalHeadsRemoved} fee head(s), reduced ₹{totalDiscountApplied:N0})."
                : $"Checked {activeRules.Count} active concession rule(s): all matching unpaid bills are already up to date.";

            string msgHi = invCount > 0
                ? $"{activeRules.Count} सक्रिय छूट नियमों को सिंक किया गया: {affectedStudentIds.Count} छात्रों के {invCount} बकाया बिल अपडेट हुए ({totalHeadsRemoved} फीस मद हटे, कुल ₹{totalDiscountApplied:N0} कम हुए)।"
                : $"{activeRules.Count} सक्रिय छूट नियम जांचे गए — सभी बकाया बिल पहले से अपडेट हैं।";

            return Ok(new SyncActiveConcessionsResultDto(
                activeRules.Count,
                affectedStudentIds.Count,
                invCount,
                totalHeadsRemoved,
                Math.Round(totalDiscountApplied, 2),
                msgEn,
                msgHi
            ));
        });
    }

    private async Task<(int UpdatedCount, decimal TotalDiscount, int HeadsRemoved)> ApplyConcessionToMatchingUnpaidInvoicesAsync(
        Guid studentId,
        Guid? feeHeadId,
        string? targetHeadName,
        string discountMode,
        decimal discountValue,
        string discountLabel,
        string referenceTag,
        DateTime ruleFrom,
        DateTime? ruleTo,
        string pendingBillMode,
        HashSet<Guid> trackedUpdatedInvoiceIds,
        bool futureGeneratedMonthsOnly)
    {
        var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz());
        var currentMonthEndUtc = new DateTime(nowIst.Year, nowIst.Month, DateTime.DaysInMonth(nowIst.Year, nowIst.Month), 18, 29, 59, 999, DateTimeKind.Utc);
        var fromUtc = new DateTime(ruleFrom.Year, ruleFrom.Month, ruleFrom.Day, 0, 0, 0, DateTimeKind.Utc).AddHours(-5.5);
        DateTime? toUtc = ruleTo.HasValue
            ? new DateTime(ruleTo.Value.Year, ruleTo.Value.Month, ruleTo.Value.Day, 18, 29, 59, 999, DateTimeKind.Utc)
            : null;

        var invQuery = _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        i.StudentId == studentId &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        i.TotalAmount > i.PaidAmount &&
                        i.DueDate >= fromUtc);

        if (_currentUser.BranchId.HasValue)
            invQuery = invQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

        if (toUtc.HasValue)
            invQuery = invQuery.Where(i => i.DueDate <= toUtc.Value);

        if (futureGeneratedMonthsOnly)
            invQuery = invQuery.Where(i => i.DueDate > currentMonthEndUtc);

        var matchingIds = await invQuery
            .Select(i => i.Id)
            .ToListAsync();

        matchingIds = matchingIds.Where(id => !trackedUpdatedInvoiceIds.Contains(id)).ToList();
        if (matchingIds.Count == 0)
            return (0, 0m, 0);

        return await ApplyStudentDiscountToInvoicesAsync(
            studentId,
            feeHeadId,
            targetHeadName,
            discountMode,
            discountValue,
            discountLabel,
            referenceTag,
            matchingIds,
            null,
            null,
            pendingBillMode,
            trackedUpdatedInvoiceIds
        );
    }

    // ─── Student Custom Fee Rate Overrides (Per-Student Head Rate > / ≠ Class Matrix) ─────

    [HttpGet("student/{studentId}/fee-overrides")]
    public async Task<ActionResult<StudentFeeOverrideContextDto>> GetStudentFeeOverrides(Guid studentId)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        var student = await _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == studentId && s.TenantId == _currentUser.TenantId);

        if (student == null)
            return NotFound(new { message = "Student not found." });

        if (_currentUser.BranchId.HasValue && student.BranchId.HasValue && student.BranchId != _currentUser.BranchId.Value)
            return Forbid();

        var (tenantHasSchool, tenantHasCoaching) = await ResolveTenantModulesAsync();
        bool allowCoachingHeads = tenantHasCoaching && !(student.IsSchoolStudent && !student.IsCoachingStudent);
        bool allowSchoolHeads = tenantHasSchool && !(!student.IsSchoolStudent && student.IsCoachingStudent);

        var excludedSystemCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "ATTN_FINE", "COACH_ATTN"
        };

        // Resolve student's active Transport, Hostel, Mess & Library baseline rates so those facilities
        // only appear for students who actually use them — leaving all master tables & other students untouched.
        decimal? studentTransportBaseFare = null;
        if (student.IsTransportStudent)
        {
            var trAlloc = student.TransportAllocationId.HasValue
                ? await _dbContext.TransportAllocations
                    .AsNoTracking()
                    .Include(t => t.Stop)
                    .FirstOrDefaultAsync(t => t.Id == student.TransportAllocationId.Value && t.Status == "Active")
                : null;
            trAlloc ??= await _dbContext.TransportAllocations
                .AsNoTracking()
                .Include(t => t.Stop)
                .Where(t => t.StudentId == student.Id && t.Status == "Active")
                .OrderByDescending(t => t.CreatedAt)
                .FirstOrDefaultAsync();
            if (trAlloc != null && !trAlloc.IsFreeAllocation)
            {
                decimal trFare = (trAlloc.Stop != null && trAlloc.Stop.MonthlyFare > 0)
                    ? trAlloc.Stop.MonthlyFare
                    : trAlloc.MonthlyFare;
                if (trFare > 0m) studentTransportBaseFare = trFare;
            }
        }

        decimal? studentHostelBaseRent = null;
        decimal? studentMessBaseFee = null;
        var hostelAlloc = await _dbContext.HostelAllocations
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.TenantId == _currentUser.TenantId && a.StudentId == student.Id && a.Status == "Active");
        if (hostelAlloc != null)
        {
            if (hostelAlloc.MonthlyRent > 0m) studentHostelBaseRent = hostelAlloc.MonthlyRent;
            if (hostelAlloc.IsMessIncluded && hostelAlloc.MonthlyMessFee > 0m) studentMessBaseFee = hostelAlloc.MonthlyMessFee;
        }

        decimal? studentLibraryBaseFee = (student.IsLibraryMember && student.MonthlyLibraryFee > 0m)
            ? student.MonthlyLibraryFee
            : null;

        var existingOverrides = await _dbContext.StudentFeeOverrides
            .AsNoTracking()
            .Where(o => o.TenantId == _currentUser.TenantId && o.StudentId == student.Id && o.Status == "Active")
            .ToListAsync();
        var overrideByHeadId = existingOverrides
            .GroupBy(o => o.FeeHeadId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.UpdatedAt ?? x.CreatedAt).First());

        var allHeads = await _dbContext.FeeHeads
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive)
            .OrderBy(h => h.SortOrder)
            .ThenBy(h => h.Name)
            .ToListAsync();

        bool IsEligibleFacilityHead(FeeHead h)
        {
            var code = (h.Code ?? string.Empty).Trim();
            if (string.Equals(code, "TRANS", StringComparison.OrdinalIgnoreCase))
                return studentTransportBaseFare.HasValue || overrideByHeadId.ContainsKey(h.Id);
            if (string.Equals(code, "HOSTEL", StringComparison.OrdinalIgnoreCase))
                return studentHostelBaseRent.HasValue || overrideByHeadId.ContainsKey(h.Id);
            if (string.Equals(code, "MESS", StringComparison.OrdinalIgnoreCase))
                return studentMessBaseFee.HasValue || overrideByHeadId.ContainsKey(h.Id);
            if (string.Equals(code, "LIB", StringComparison.OrdinalIgnoreCase))
                return studentLibraryBaseFee.HasValue || overrideByHeadId.ContainsKey(h.Id);
            return true;
        }

        var eligibleHeads = allHeads
            .Where(h => !excludedSystemCodes.Contains(h.Code ?? string.Empty) &&
                        IsEligibleFacilityHead(h) &&
                        IsFeeHeadAllowedForScope(h, allowSchoolHeads, allowCoachingHeads))
            .ToList();

        var matrixRateByHeadId = new Dictionary<Guid, decimal>();
        if (student.ClassId.HasValue || student.BatchId.HasValue)
        {
            var matrixStructures = await _dbContext.ClassFeeStructures
                .AsNoTracking()
                .Where(cfs => cfs.TenantId == _currentUser.TenantId && cfs.IsActive &&
                    ((student.ClassId.HasValue && cfs.ClassId == student.ClassId.Value) ||
                     (student.BatchId.HasValue && cfs.BatchId == student.BatchId.Value)))
                .ToListAsync();
            foreach (var grp in matrixStructures.GroupBy(cfs => cfs.FeeHeadId))
            {
                var maxRate = grp.Max(x => x.Amount);
                if (maxRate > 0m)
                    matrixRateByHeadId[grp.Key] = maxRate;
            }
        }

        // Populate true facility baseline rates (from Transport Stop, Hostel Allocation, Library plan) without overwriting with saved overrides
        foreach (var h in eligibleHeads)
        {
            var code = (h.Code ?? string.Empty).Trim();
            if (string.Equals(code, "TRANS", StringComparison.OrdinalIgnoreCase) && studentTransportBaseFare.HasValue)
                matrixRateByHeadId[h.Id] = studentTransportBaseFare.Value;
            else if (string.Equals(code, "HOSTEL", StringComparison.OrdinalIgnoreCase) && studentHostelBaseRent.HasValue)
                matrixRateByHeadId[h.Id] = studentHostelBaseRent.Value;
            else if (string.Equals(code, "MESS", StringComparison.OrdinalIgnoreCase) && studentMessBaseFee.HasValue)
                matrixRateByHeadId[h.Id] = studentMessBaseFee.Value;
            else if (string.Equals(code, "LIB", StringComparison.OrdinalIgnoreCase) && studentLibraryBaseFee.HasValue)
                matrixRateByHeadId[h.Id] = studentLibraryBaseFee.Value;
        }

        var rows = eligibleHeads
            .Select(h =>
            {
                matrixRateByHeadId.TryGetValue(h.Id, out decimal matrixAmt);
                overrideByHeadId.TryGetValue(h.Id, out var ov);
                return new StudentFeeOverrideHeadRowDto(
                    h.Id,
                    h.Name,
                    h.Code,
                    h.Frequency,
                    h.Category,
                    matrixAmt,
                    ov?.Id,
                    ov?.CustomAmount,
                    ov?.ApplicableFrom,
                    ov?.ApplicableTo,
                    ov?.Status,
                    ov?.ApprovedBy,
                    ov?.Remarks
                );
            })
            .OrderByDescending(r => r.CustomAmount.HasValue)
            .ThenByDescending(r => r.MatrixAmount > 0m)
            .ThenBy(r => r.HeadName)
            .ToList();

        var unpaidQuery = _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        i.StudentId == student.Id &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        i.PaidAmount == 0m &&
                        i.TotalAmount > 0m);

        if (_currentUser.BranchId.HasValue)
            unpaidQuery = unpaidQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

        var unpaidInvoices = await unpaidQuery
            .OrderBy(i => i.DueDate)
            .ThenBy(i => i.CreatedAt)
            .ToListAsync();

        var unpaidDtos = unpaidInvoices.Select(inv =>
        {
            var itemsList = inv.Items.ToList();
            return new StudentDiscountInvoiceOptionDto(
                inv.Id,
                inv.InvoiceNumber,
                inv.Title,
                inv.InvoiceCategory,
                inv.DueDate,
                inv.TotalAmount,
                inv.PaidAmount,
                Math.Max(0m, inv.TotalAmount - inv.PaidAmount),
                inv.ConcessionAmount,
                inv.ConcessionReason,
                EstimateMonthsInInvoice(inv, itemsList),
                itemsList.Select(it => new FeeInvoiceItemDto(
                    it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey
                )).ToList()
            );
        }).ToList();

        var (_, _, _, currentSessionEnd, currentSessionLabel) = await ResolveCurrentSessionWindowAsync();

        return Ok(new StudentFeeOverrideContextDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.AdmissionNumber,
            student.Class?.Name,
            student.Section?.Name,
            student.Batch?.Name,
            student.BranchId ?? _currentUser.BranchId,
            student.Branch?.Name,
            currentSessionEnd,
            currentSessionLabel,
            rows,
            unpaidDtos
        ));
    }

    [HttpPost("save-fee-overrides")]
    public async Task<ActionResult<SaveStudentFeeOverridesResultDto>> SaveStudentFeeOverrides([FromBody] SaveStudentFeeOverridesRequestDto dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        if (dto == null || dto.StudentId == Guid.Empty)
            return BadRequest(new { message = "StudentId is required." });

        var student = await _dbContext.Students
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == dto.StudentId && s.TenantId == _currentUser.TenantId);

        if (student == null)
            return NotFound(new { message = "Student not found." });

        if (_currentUser.BranchId.HasValue && student.BranchId.HasValue && student.BranchId != _currentUser.BranchId.Value)
            return Forbid();

        var normalizedInputs = (dto.Overrides ?? new List<SaveStudentFeeOverrideItemDto>())
            .Where(o => o.FeeHeadId != Guid.Empty && o.CustomAmount > 0m)
            .GroupBy(o => o.FeeHeadId)
            .Select(g => new SaveStudentFeeOverrideItemDto(g.Key, Math.Round(g.Last().CustomAmount, 2)))
            .ToList();

        var headIds = normalizedInputs.Select(x => x.FeeHeadId).ToList();
        var validHeads = headIds.Count > 0
            ? await _dbContext.FeeHeads
                .AsNoTracking()
                .Where(h => h.TenantId == _currentUser.TenantId && headIds.Contains(h.Id))
                .ToDictionaryAsync(h => h.Id, h => h)
            : new Dictionary<Guid, FeeHead>();

        if (validHeads.Count != headIds.Count)
            return BadRequest(new { message = "One or more selected Fee Heads are invalid for this institution." });

        var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz());
        var fromDate = NormalizeFromDate(dto.ApplicableFrom) ?? nowIst.Date;
        var toDate = NormalizeToDate(dto.ApplicableTo);
        var approvedBy = !string.IsNullOrWhiteSpace(dto.ApprovedBy)
            ? dto.ApprovedBy.Trim()
            : (_currentUser.Username ?? "Administration");
        var remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var existingOverrides = await _dbContext.StudentFeeOverrides
                .Where(o => o.TenantId == _currentUser.TenantId && o.StudentId == student.Id)
                .ToListAsync();

            var existingByHead = existingOverrides
                .GroupBy(o => o.FeeHeadId)
                .ToDictionary(g => g.Key, g => g.ToList());

            var desiredHeadSet = normalizedInputs.Select(x => x.FeeHeadId).ToHashSet();
            int removedCount = 0;
            int savedCount = 0;

            foreach (var oldOv in existingOverrides.Where(o => !desiredHeadSet.Contains(o.FeeHeadId)))
            {
                _dbContext.StudentFeeOverrides.Remove(oldOv);
                removedCount++;
            }

            foreach (var item in normalizedInputs)
            {
                if (existingByHead.TryGetValue(item.FeeHeadId, out var matches) && matches.Count > 0)
                {
                    var primary = matches[0];
                    primary.CustomAmount = item.CustomAmount;
                    primary.ApplicableFrom = fromDate;
                    primary.ApplicableTo = toDate;
                    primary.Status = "Active";
                    primary.ApprovedBy = approvedBy;
                    primary.Remarks = remarks;
                    primary.UpdatedAt = DateTime.UtcNow;
                    foreach (var dup in matches.Skip(1))
                        _dbContext.StudentFeeOverrides.Remove(dup);
                }
                else
                {
                    _dbContext.StudentFeeOverrides.Add(new StudentFeeOverride
                    {
                        Id = Guid.NewGuid(),
                        TenantId = _currentUser.TenantId,
                        BranchId = student.BranchId ?? _currentUser.BranchId,
                        StudentId = student.Id,
                        FeeHeadId = item.FeeHeadId,
                        CustomAmount = item.CustomAmount,
                        ApplicableFrom = fromDate,
                        ApplicableTo = toDate,
                        Status = "Active",
                        ApprovedBy = approvedBy,
                        Remarks = remarks,
                        CreatedAt = DateTime.UtcNow
                    });
                }
                savedCount++;
            }

            await _dbContext.SaveChangesAsync();

            int invoicesUpdated = 0;
            if (dto.SyncToUnpaidInvoices && normalizedInputs.Count > 0)
            {
                var unpaidInvQuery = _dbContext.FeeInvoices
                    .Include(i => i.Items)
                    .Where(i => i.TenantId == _currentUser.TenantId &&
                                i.StudentId == student.Id &&
                                i.Status != InvoiceStatus.Cancelled &&
                                i.InvoiceCategory != "Inventory" &&
                                i.PaidAmount == 0m &&
                                i.TotalAmount > 0m);

                if (_currentUser.BranchId.HasValue)
                    unpaidInvQuery = unpaidInvQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

                if (dto.UnpaidInvoiceIds != null && dto.UnpaidInvoiceIds.Count > 0)
                {
                    var selectedInvSet = dto.UnpaidInvoiceIds.Where(id => id != Guid.Empty).ToHashSet();
                    unpaidInvQuery = unpaidInvQuery.Where(i => selectedInvSet.Contains(i.Id));
                }
                else
                {
                    var fromUtc = new DateTime(fromDate.Year, fromDate.Month, fromDate.Day, 0, 0, 0, DateTimeKind.Utc).AddHours(-5.5);
                    unpaidInvQuery = unpaidInvQuery.Where(i => i.DueDate >= fromUtc);
                    if (toDate.HasValue)
                    {
                        var toUtc = new DateTime(toDate.Value.Year, toDate.Value.Month, toDate.Value.Day, 18, 29, 59, 999, DateTimeKind.Utc);
                        unpaidInvQuery = unpaidInvQuery.Where(i => i.DueDate <= toUtc);
                    }
                }

                var unpaidInvoices = await unpaidInvQuery.OrderBy(i => i.DueDate).ToListAsync();
                foreach (var inv in unpaidInvoices)
                {
                    bool changed = false;
                    var invItems = inv.Items.ToList();
                    int invMonths = Math.Max(1, EstimateMonthsInInvoice(inv, invItems));

                    foreach (var ovInput in normalizedInputs)
                    {
                        if (!validHeads.TryGetValue(ovInput.FeeHeadId, out var fh)) continue;
                        bool isRecurring = string.Equals(fh.Frequency, "Monthly", StringComparison.OrdinalIgnoreCase) ||
                                           string.Equals(fh.Frequency, "Quarterly", StringComparison.OrdinalIgnoreCase);

                        var matchingItems = invItems
                            .Where(it => it.Amount > 0m && it.PaidAmount <= 0m && it.FeeHeadId == ovInput.FeeHeadId)
                            .ToList();

                        if (matchingItems.Count == 1)
                        {
                            decimal targetLineAmt = !string.IsNullOrWhiteSpace(matchingItems[0].TargetMonthKey)
                                ? ovInput.CustomAmount
                                : (isRecurring ? Math.Round(ovInput.CustomAmount * invMonths, 2) : ovInput.CustomAmount);
                            if (Math.Abs(matchingItems[0].Amount - targetLineAmt) >= 0.01m)
                            {
                                matchingItems[0].Amount = targetLineAmt;
                                changed = true;
                            }
                        }
                        else if (matchingItems.Count > 1)
                        {
                            foreach (var mItem in matchingItems)
                            {
                                if (Math.Abs(mItem.Amount - ovInput.CustomAmount) >= 0.01m)
                                {
                                    mItem.Amount = ovInput.CustomAmount;
                                    changed = true;
                                }
                            }
                        }
                        else if (string.Equals(fh.Frequency, "Monthly", StringComparison.OrdinalIgnoreCase) &&
                                 !string.Equals(fh.Code, "HOSTEL", StringComparison.OrdinalIgnoreCase) &&
                                 !string.Equals(fh.Code, "MESS", StringComparison.OrdinalIgnoreCase) &&
                                 !string.Equals(fh.Code, "TRANS", StringComparison.OrdinalIgnoreCase) &&
                                 !string.Equals(fh.Code, "LIB", StringComparison.OrdinalIgnoreCase))
                        {
                            decimal lineAmt = Math.Round(ovInput.CustomAmount * invMonths, 2);
                            var newLine = new FeeInvoiceItem
                            {
                                TenantId = _currentUser.TenantId,
                                InvoiceId = inv.Id,
                                FeeHeadId = fh.Id,
                                HeadName = fh.Name,
                                Amount = lineAmt,
                                PaidAmount = 0m,
                                Description = string.Equals(fh.ApplicableTo, "Coaching", StringComparison.OrdinalIgnoreCase)
                                    ? $"Coaching:{fh.Id}"
                                    : $"School:{fh.Id}"
                            };
                            inv.Items.Add(newLine);
                            _dbContext.FeeInvoiceItems.Add(newLine);
                            changed = true;
                        }
                    }

                    if (changed)
                    {
                        inv.TotalAmount = Math.Max(0m, Math.Round(inv.Items.Sum(x => x.Amount), 2));
                        inv.Status = inv.TotalAmount <= 0m ? InvoiceStatus.Paid : InvoiceStatus.Pending;
                        invoicesUpdated++;
                    }
                }

                if (invoicesUpdated > 0)
                    await _dbContext.SaveChangesAsync();
            }

            await transaction.CommitAsync();

            string msgEn = savedCount == 0 && removedCount > 0
                ? $"Removed {removedCount} custom fee override(s) for {student.StudentName}. Future bills will use the standard Class Fee Matrix."
                : invoicesUpdated > 0
                    ? $"Saved {savedCount} custom fee rate(s) for {student.StudentName} and updated {invoicesUpdated} unpaid invoice(s)."
                    : $"Saved {savedCount} custom fee rate(s) for {student.StudentName}. Upcoming Auto-Pilot & monthly bills will use these rates automatically.";

            string msgHi = savedCount == 0 && removedCount > 0
                ? $"{student.StudentName} के कस्टम फीस नियम हटा दिए गए हैं। अब आगे से क्लास मैट्रिक्स की सामान्य फीस लगेगी।"
                : invoicesUpdated > 0
                    ? $"{student.StudentName} के {savedCount} कस्टम फीस रेट सेव हो गए और {invoicesUpdated} अनपेड बिल अपडेट हो गए।"
                    : $"{student.StudentName} के {savedCount} कस्टम फीस रेट सेव हो गए। 28 तारीख का Auto-Pilot और आने वाले बिल इसी रेट से बनेंगे।";

            return Ok(new SaveStudentFeeOverridesResultDto(
                savedCount,
                removedCount,
                invoicesUpdated,
                msgEn,
                msgHi
            ));
        });
    }

    // =========================================================================
    // DYNAMIC ADMISSION OFFERS & EARLY BIRD CAMPAIGN ENGINE
    // Supports: DateRangeWaiver | PhaseWiseSlabs | FirstNMonthsFree
    // =========================================================================

    private static DateTime NormalizeIstDateOnly(DateTime dt) =>
        dt.Kind == DateTimeKind.Utc ? dt.AddMinutes(330).Date : dt.Date;

    [HttpGet("admission-offers")]
    public async Task<ActionResult<List<AdmissionOfferCampaignDto>>> GetAdmissionOfferCampaigns(
        [FromQuery] Guid? branchId = null,
        [FromQuery] bool activeOnly = false)
    {
        var targetBranchId = branchId ?? _currentUser.BranchId;
        var query = _dbContext.AdmissionOfferCampaigns
            .AsNoTracking()
            .Include(c => c.Branch)
            .Include(c => c.Slabs)
                .ThenInclude(s => s.FeeHead)
            .Where(c => c.TenantId == _currentUser.TenantId);

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            query = query.Where(c => c.BranchId == null || c.BranchId == targetBranchId.Value);
        }

        if (activeOnly)
        {
            query = query.Where(c => c.IsActive);
        }

        var rows = await query
            .OrderByDescending(c => c.IsActive)
            .ThenByDescending(c => c.CreatedAt)
            .ToListAsync();

        return Ok(rows.Select(MapCampaignDto).ToList());
    }

    [HttpPost("admission-offers")]
    public async Task<ActionResult<AdmissionOfferCampaignDto>> CreateAdmissionOfferCampaign([FromBody] CreateAdmissionOfferCampaignDto dto)
    {
        var validationError = ValidateCampaignInput(dto);
        if (validationError != null) return BadRequest(new { message = validationError });

        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;
        var startDate = NormalizeIstDateOnly(dto.OfferStartDate);
        var endDate = NormalizeIstDateOnly(dto.OfferEndDate).AddHours(23).AddMinutes(59).AddSeconds(59);

        var campaign = new AdmissionOfferCampaign
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId == Guid.Empty ? null : targetBranchId,
            Title = dto.Title.Trim(),
            PromoCode = string.IsNullOrWhiteSpace(dto.PromoCode) ? null : dto.PromoCode.Trim().ToUpperInvariant(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            ApproachType = NormalizeApproachType(dto.ApproachType),
            ScopeMode = string.IsNullOrWhiteSpace(dto.ScopeMode) ? "all" : dto.ScopeMode.Trim().ToLowerInvariant(),
            TargetClassIdsJson = dto.TargetClassIds != null && dto.TargetClassIds.Count > 0
                ? System.Text.Json.JsonSerializer.Serialize(dto.TargetClassIds.Distinct().ToList())
                : null,
            TargetBatchIdsJson = dto.TargetBatchIds != null && dto.TargetBatchIds.Count > 0
                ? System.Text.Json.JsonSerializer.Serialize(dto.TargetBatchIds.Distinct().ToList())
                : null,
            EligibleAdmissionType = string.Equals(dto.EligibleAdmissionType, "NewAndReAdmission", StringComparison.OrdinalIgnoreCase)
                ? "NewAndReAdmission"
                : "NewAdmissionOnly",
            OfferStartDate = startDate,
            OfferEndDate = endDate,
            MaxSeatsLimit = dto.MaxSeatsLimit.HasValue && dto.MaxSeatsLimit.Value > 0 ? dto.MaxSeatsLimit.Value : null,
            RedeemedCount = 0,
            StackableWithSibling = dto.StackableWithSibling,
            IsActive = true,
            CreatedBy = _currentUser.Username ?? "Administration",
            CreatedAt = DateTime.UtcNow
        };

        int orderIdx = 1;
        foreach (var s in dto.Slabs)
        {
            var sFrom = NormalizeIstDateOnly(s.SlabFromDate == default ? startDate : s.SlabFromDate);
            var sTo = NormalizeIstDateOnly(s.SlabToDate == default ? endDate : s.SlabToDate).AddHours(23).AddMinutes(59).AddSeconds(59);
            if (sTo < sFrom) (sFrom, sTo) = (sTo.Date, sFrom.Date.AddHours(23).AddMinutes(59).AddSeconds(59));

            campaign.Slabs.Add(new AdmissionOfferSlab
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = campaign.BranchId,
                CampaignId = campaign.Id,
                SlabOrder = s.SlabOrder > 0 ? s.SlabOrder : orderIdx,
                SlabName = string.IsNullOrWhiteSpace(s.SlabName) ? $"Offer Rule {orderIdx}" : s.SlabName.Trim(),
                SlabFromDate = sFrom,
                SlabToDate = sTo,
                FeeHeadId = s.FeeHeadId.HasValue && s.FeeHeadId.Value != Guid.Empty ? s.FeeHeadId.Value : null,
                DiscountMode = string.Equals(s.DiscountMode, "FixedAmount", StringComparison.OrdinalIgnoreCase) ? "FixedAmount" : "Percentage",
                DiscountValue = s.DiscountMode == "FixedAmount" ? Math.Max(0m, s.DiscountValue) : Math.Clamp(s.DiscountValue, 0m, 100m),
                DurationScope = NormalizeDurationScope(s.DurationScope, campaign.ApproachType),
                FreeMonthsCount = Math.Clamp(s.FreeMonthsCount <= 0 ? 1 : s.FreeMonthsCount, 1, 24)
            });
            orderIdx++;
        }

        _dbContext.AdmissionOfferCampaigns.Add(campaign);
        await _dbContext.SaveChangesAsync();

        var created = await _dbContext.AdmissionOfferCampaigns
            .AsNoTracking()
            .Include(c => c.Branch)
            .Include(c => c.Slabs)
                .ThenInclude(s => s.FeeHead)
            .FirstAsync(c => c.Id == campaign.Id);

        return Ok(MapCampaignDto(created));
    }

    [HttpPut("admission-offers/{id}")]
    public async Task<ActionResult<AdmissionOfferCampaignDto>> UpdateAdmissionOfferCampaign(Guid id, [FromBody] CreateAdmissionOfferCampaignDto dto)
    {
        var validationError = ValidateCampaignInput(dto);
        if (validationError != null) return BadRequest(new { message = validationError });

        var campaign = await _dbContext.AdmissionOfferCampaigns
            .Include(c => c.Slabs)
            .FirstOrDefaultAsync(c => c.Id == id && c.TenantId == _currentUser.TenantId);

        if (campaign == null) return NotFound(new { message = "Admission offer campaign not found." });

        var startDate = NormalizeIstDateOnly(dto.OfferStartDate);
        var endDate = NormalizeIstDateOnly(dto.OfferEndDate).AddHours(23).AddMinutes(59).AddSeconds(59);

        campaign.BranchId = dto.BranchId == Guid.Empty ? null : (dto.BranchId ?? campaign.BranchId);
        campaign.Title = dto.Title.Trim();
        campaign.PromoCode = string.IsNullOrWhiteSpace(dto.PromoCode) ? null : dto.PromoCode.Trim().ToUpperInvariant();
        campaign.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        campaign.ApproachType = NormalizeApproachType(dto.ApproachType);
        campaign.ScopeMode = string.IsNullOrWhiteSpace(dto.ScopeMode) ? "all" : dto.ScopeMode.Trim().ToLowerInvariant();
        campaign.TargetClassIdsJson = dto.TargetClassIds != null && dto.TargetClassIds.Count > 0
            ? System.Text.Json.JsonSerializer.Serialize(dto.TargetClassIds.Distinct().ToList())
            : null;
        campaign.TargetBatchIdsJson = dto.TargetBatchIds != null && dto.TargetBatchIds.Count > 0
            ? System.Text.Json.JsonSerializer.Serialize(dto.TargetBatchIds.Distinct().ToList())
            : null;
        campaign.EligibleAdmissionType = string.Equals(dto.EligibleAdmissionType, "NewAndReAdmission", StringComparison.OrdinalIgnoreCase)
            ? "NewAndReAdmission"
            : "NewAdmissionOnly";
        campaign.OfferStartDate = startDate;
        campaign.OfferEndDate = endDate;
        campaign.MaxSeatsLimit = dto.MaxSeatsLimit.HasValue && dto.MaxSeatsLimit.Value > 0 ? dto.MaxSeatsLimit.Value : null;
        campaign.StackableWithSibling = dto.StackableWithSibling;
        campaign.UpdatedAt = DateTime.UtcNow;

        _dbContext.AdmissionOfferSlabs.RemoveRange(campaign.Slabs);
        campaign.Slabs.Clear();

        int orderIdx = 1;
        foreach (var s in dto.Slabs)
        {
            var sFrom = NormalizeIstDateOnly(s.SlabFromDate == default ? startDate : s.SlabFromDate);
            var sTo = NormalizeIstDateOnly(s.SlabToDate == default ? endDate : s.SlabToDate).AddHours(23).AddMinutes(59).AddSeconds(59);
            if (sTo < sFrom) (sFrom, sTo) = (sTo.Date, sFrom.Date.AddHours(23).AddMinutes(59).AddSeconds(59));

            var slab = new AdmissionOfferSlab
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = campaign.BranchId,
                CampaignId = campaign.Id,
                SlabOrder = s.SlabOrder > 0 ? s.SlabOrder : orderIdx,
                SlabName = string.IsNullOrWhiteSpace(s.SlabName) ? $"Offer Rule {orderIdx}" : s.SlabName.Trim(),
                SlabFromDate = sFrom,
                SlabToDate = sTo,
                FeeHeadId = s.FeeHeadId.HasValue && s.FeeHeadId.Value != Guid.Empty ? s.FeeHeadId.Value : null,
                DiscountMode = string.Equals(s.DiscountMode, "FixedAmount", StringComparison.OrdinalIgnoreCase) ? "FixedAmount" : "Percentage",
                DiscountValue = s.DiscountMode == "FixedAmount" ? Math.Max(0m, s.DiscountValue) : Math.Clamp(s.DiscountValue, 0m, 100m),
                DurationScope = NormalizeDurationScope(s.DurationScope, campaign.ApproachType),
                FreeMonthsCount = Math.Clamp(s.FreeMonthsCount <= 0 ? 1 : s.FreeMonthsCount, 1, 24)
            };
            campaign.Slabs.Add(slab);
            _dbContext.AdmissionOfferSlabs.Add(slab);
            orderIdx++;
        }

        await _dbContext.SaveChangesAsync();

        var updated = await _dbContext.AdmissionOfferCampaigns
            .AsNoTracking()
            .Include(c => c.Branch)
            .Include(c => c.Slabs)
                .ThenInclude(s => s.FeeHead)
            .FirstAsync(c => c.Id == campaign.Id);

        return Ok(MapCampaignDto(updated));
    }

    [HttpPut("admission-offers/{id}/status")]
    public async Task<ActionResult<object>> ToggleAdmissionOfferStatus(Guid id, [FromBody] UpdateFeeConcessionStatusDto dto)
    {
        var campaign = await _dbContext.AdmissionOfferCampaigns
            .FirstOrDefaultAsync(c => c.Id == id && c.TenantId == _currentUser.TenantId);
        if (campaign == null) return NotFound(new { message = "Admission offer campaign not found." });

        campaign.IsActive = string.Equals(dto.Status, "Active", StringComparison.OrdinalIgnoreCase);
        campaign.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Admission offer '{campaign.Title}' is now {(campaign.IsActive ? "Active" : "Paused")}.", isActive = campaign.IsActive });
    }

    [HttpDelete("admission-offers/{id}")]
    public async Task<ActionResult<object>> DeleteAdmissionOfferCampaign(Guid id)
    {
        var campaign = await _dbContext.AdmissionOfferCampaigns
            .Include(c => c.Slabs)
            .FirstOrDefaultAsync(c => c.Id == id && c.TenantId == _currentUser.TenantId);
        if (campaign == null) return NotFound(new { message = "Admission offer campaign not found." });

        _dbContext.AdmissionOfferCampaigns.Remove(campaign);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Admission offer '{campaign.Title}' deleted cleanly (existing student redemptions remain intact)." });
    }

    [HttpGet("admission-offers/analytics")]
    public async Task<ActionResult<AdmissionOfferAnalyticsDto>> GetAdmissionOfferAnalytics([FromQuery] Guid? branchId = null)
    {
        var targetBranchId = branchId ?? _currentUser.BranchId;

        var campQuery = _dbContext.AdmissionOfferCampaigns
            .AsNoTracking()
            .Where(c => c.TenantId == _currentUser.TenantId);
        var redQuery = _dbContext.AdmissionOfferRedemptions
            .AsNoTracking()
            .Include(r => r.Student)
                .ThenInclude(s => s!.Class)
            .Include(r => r.Student)
                .ThenInclude(s => s!.Batch)
            .Include(r => r.Branch)
            .Where(r => r.TenantId == _currentUser.TenantId);

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            campQuery = campQuery.Where(c => c.BranchId == null || c.BranchId == targetBranchId.Value);
            redQuery = redQuery.Where(r => r.BranchId == null || r.BranchId == targetBranchId.Value);
        }

        var totalCampaigns = await campQuery.CountAsync();
        var activeCampaigns = await campQuery.CountAsync(c => c.IsActive);
        var redemptions = await redQuery.OrderByDescending(r => r.RedeemedAt).Take(100).ToListAsync();
        var totalRedemptions = await redQuery.CountAsync();
        var totalSavings = await redQuery.SumAsync(r => (decimal?)r.EstimatedFirstBillSavings) ?? 0m;

        var mapped = redemptions.Select(r => new AdmissionOfferRedemptionDto(
            r.Id,
            r.CampaignId,
            r.StudentId,
            r.Student != null ? r.Student.StudentName : "Student",
            r.Student?.AdmissionNumber,
            r.Student != null ? (r.Student.Class?.Name ?? r.Student.Batch?.Name ?? "N/A") : "N/A",
            r.Branch?.Name,
            r.ApproachType,
            r.CampaignTitle,
            r.SlabName,
            r.FeeHeadName,
            r.DiscountMode,
            r.DiscountValue,
            r.DurationScope,
            r.FreeMonthsCount,
            r.AdmissionDate,
            r.ApplicableFrom,
            r.ApplicableTo,
            r.EstimatedFirstBillSavings,
            r.IsCustomDeskOffer,
            r.AppliedBy,
            r.RedeemedAt
        )).ToList();

        return Ok(new AdmissionOfferAnalyticsDto(totalCampaigns, activeCampaigns, totalRedemptions, totalSavings, mapped));
    }

    [HttpGet("admission-offers/eligible")]
    public async Task<ActionResult<EligibleAdmissionOffersResponseDto>> GetEligibleAdmissionOffers(
        [FromQuery] string? joiningDate = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] bool isSchoolStudent = true,
        [FromQuery] bool isCoachingStudent = false)
    {
        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTz()).Date;
        DateTime evalDate = istNow;
        if (!string.IsNullOrWhiteSpace(joiningDate) && DateTime.TryParse(joiningDate, out var parsedDoj))
        {
            evalDate = NormalizeIstDateOnly(parsedDoj);
        }

        var targetBranchId = branchId ?? _currentUser.BranchId;

        // 1. Load active Fee Heads and resolve active Class/Batch matrix amounts for live preview
        var feeHeads = await _dbContext.FeeHeads
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive &&
                        h.Category != "Transport" && h.Category != "Hostel" && h.Category != "Library")
            .OrderBy(h => h.Name)
            .ToListAsync();

        var matrixRatesByHead = new Dictionary<Guid, decimal>();
        if (classId.HasValue && classId.Value != Guid.Empty && isSchoolStudent)
        {
            var classStructures = await _dbContext.ClassFeeStructures
                .AsNoTracking()
                .Where(cfs => cfs.TenantId == _currentUser.TenantId && cfs.ClassId == classId.Value && cfs.BatchId == null)
                .ToListAsync();
            foreach (var cs in classStructures)
            {
                if (!matrixRatesByHead.ContainsKey(cs.FeeHeadId) || cs.Amount > 0)
                    matrixRatesByHead[cs.FeeHeadId] = cs.Amount;
            }
        }
        if (batchId.HasValue && batchId.Value != Guid.Empty && isCoachingStudent)
        {
            var batchStructures = await _dbContext.ClassFeeStructures
                .AsNoTracking()
                .Where(cfs => cfs.TenantId == _currentUser.TenantId && cfs.BatchId == batchId.Value)
                .ToListAsync();
            foreach (var bs in batchStructures)
            {
                if (!matrixRatesByHead.ContainsKey(bs.FeeHeadId) || bs.Amount > 0)
                    matrixRatesByHead[bs.FeeHeadId] = bs.Amount;
            }
        }

        var availableHeadDtos = feeHeads.Select(h => new AdmissionOfferFeeHeadRateDto(
            h.Id,
            h.Name,
            h.Frequency,
            h.Category,
            h.ApplicableTo,
            matrixRatesByHead.GetValueOrDefault(h.Id, 0m)
        )).ToList();

        var headRateLookup = availableHeadDtos.ToDictionary(x => x.FeeHeadId);

        // 2. Match Active Campaigns for evalDate, Branch, Division & Class/Batch
        var campaigns = await _dbContext.AdmissionOfferCampaigns
            .AsNoTracking()
            .Include(c => c.Slabs)
                .ThenInclude(s => s.FeeHead)
            .Where(c => c.TenantId == _currentUser.TenantId && c.IsActive)
            .ToListAsync();

        var eligibleCampaigns = new List<EligibleAdmissionOfferDto>();
        foreach (var c in campaigns)
        {
            if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty && c.BranchId.HasValue && c.BranchId.Value != targetBranchId.Value)
                continue;

            var cStart = NormalizeIstDateOnly(c.OfferStartDate);
            var cEnd = NormalizeIstDateOnly(c.OfferEndDate);
            if (evalDate < cStart || evalDate > cEnd)
                continue;

            if (c.MaxSeatsLimit.HasValue && c.RedeemedCount >= c.MaxSeatsLimit.Value)
                continue;

            var scope = (c.ScopeMode ?? "all").Trim().ToLowerInvariant();
            if (scope == "school" && !isSchoolStudent) continue;
            if (scope == "coaching" && !isCoachingStudent) continue;

            var clsIds = c.GetTargetClassIds();
            if (clsIds.Count > 0 && (!classId.HasValue || !clsIds.Contains(classId.Value)))
                continue;

            var bchIds = c.GetTargetBatchIds();
            if (bchIds.Count > 0 && (!batchId.HasValue || !bchIds.Contains(batchId.Value)))
                continue;

            // Match slabs valid on evalDate
            var matchingSlabs = c.Slabs
                .Where(s => evalDate >= NormalizeIstDateOnly(s.SlabFromDate) && evalDate <= NormalizeIstDateOnly(s.SlabToDate))
                .OrderBy(s => s.SlabOrder)
                .ToList();

            if (matchingSlabs.Count == 0) continue;

            // If PhaseWiseSlabs, keep earliest/tightest slab order unless user configured separate heads inside the same slab window
            var matchedRules = new List<EligibleAdmissionOfferSlabMatchDto>();
            decimal totalSavings = 0m;

            foreach (var slab in matchingSlabs)
            {
                decimal baseAmt = 0m;
                string headName = "All Academic Heads";
                if (slab.FeeHeadId.HasValue && headRateLookup.TryGetValue(slab.FeeHeadId.Value, out var hr))
                {
                    baseAmt = hr.MatrixAmount;
                    headName = hr.Name;
                }
                else if (slab.FeeHead != null)
                {
                    baseAmt = matrixRatesByHead.GetValueOrDefault(slab.FeeHead.Id, 0m);
                    headName = slab.FeeHead.Name;
                }
                else
                {
                    baseAmt = availableHeadDtos
                        .Where(h => h.Frequency == "Monthly" || h.Frequency == "OneTime")
                        .Sum(h => h.MatrixAmount);
                }

                decimal calcDisc = slab.DiscountMode == "Percentage"
                    ? Math.Round(baseAmt * (slab.DiscountValue / 100m), 2)
                    : Math.Min(slab.DiscountValue, baseAmt > 0 ? baseAmt : slab.DiscountValue);

                totalSavings += calcDisc;
                matchedRules.Add(new EligibleAdmissionOfferSlabMatchDto(
                    slab.Id,
                    slab.SlabName,
                    slab.FeeHeadId,
                    headName,
                    baseAmt,
                    slab.DiscountMode,
                    slab.DiscountValue,
                    calcDisc,
                    slab.DurationScope,
                    slab.FreeMonthsCount
                ));
            }

            eligibleCampaigns.Add(new EligibleAdmissionOfferDto(
                c.Id,
                c.Title,
                c.PromoCode,
                c.Description,
                c.ApproachType,
                c.MaxSeatsLimit,
                c.RedeemedCount,
                c.MaxSeatsLimit.HasValue ? Math.Max(0, c.MaxSeatsLimit.Value - c.RedeemedCount) : null,
                c.StackableWithSibling,
                matchedRules,
                Math.Round(totalSavings, 2)
            ));
        }

        return Ok(new EligibleAdmissionOffersResponseDto(evalDate, availableHeadDtos, eligibleCampaigns));
    }

    private static string NormalizeApproachType(string? raw)
    {
        return (raw ?? "").Trim() switch
        {
            "PhaseWiseSlabs" => "PhaseWiseSlabs",
            "FirstNMonthsFree" => "FirstNMonthsFree",
            _ => "DateRangeWaiver"
        };
    }

    private static string NormalizeDurationScope(string? raw, string approachType)
    {
        if (approachType == "FirstNMonthsFree") return "FirstNMonths";
        return (raw ?? "").Trim() switch
        {
            "FirstNMonths" => "FirstNMonths",
            "TillSessionEnd" => "TillSessionEnd",
            "Ongoing" => "Ongoing",
            _ => "AdmissionMonthOnly"
        };
    }

    private static string? ValidateCampaignInput(CreateAdmissionOfferCampaignDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Title))
            return "Offer / Campaign title is required.";
        if (dto.OfferEndDate.Date < dto.OfferStartDate.Date)
            return "Offer End Date cannot be earlier than Start Date.";
        if (dto.Slabs == null || dto.Slabs.Count == 0)
            return "Please define at least one offer slab / fee head rule.";
        foreach (var s in dto.Slabs)
        {
            if (s.DiscountValue <= 0)
                return $"Discount value must be greater than 0 for slab '{s.SlabName}'.";
            if (s.DiscountMode != "FixedAmount" && s.DiscountValue > 100)
                return $"Percentage discount cannot exceed 100% for slab '{s.SlabName}'.";
        }
        return null;
    }

    private static AdmissionOfferCampaignDto MapCampaignDto(AdmissionOfferCampaign c) => new(
        c.Id,
        c.BranchId,
        c.Branch?.Name,
        c.Title,
        c.PromoCode,
        c.Description,
        c.ApproachType,
        c.ScopeMode,
        c.GetTargetClassIds(),
        c.GetTargetBatchIds(),
        c.EligibleAdmissionType,
        c.OfferStartDate,
        c.OfferEndDate,
        c.MaxSeatsLimit,
        c.RedeemedCount,
        c.StackableWithSibling,
        c.IsActive,
        c.CreatedBy,
        c.CreatedAt,
        c.Slabs
            .OrderBy(s => s.SlabOrder)
            .ThenBy(s => s.SlabFromDate)
            .Select(s => new AdmissionOfferSlabDto(
                s.Id,
                s.SlabOrder,
                s.SlabName,
                s.SlabFromDate,
                s.SlabToDate,
                s.FeeHeadId,
                s.FeeHead?.Name ?? "All Academic Heads",
                s.DiscountMode,
                s.DiscountValue,
                s.DurationScope,
                s.FreeMonthsCount
            )).ToList()
    );
}
