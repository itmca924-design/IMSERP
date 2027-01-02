using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using IMSERP.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class FeesController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly IWhatsAppService _whatsAppService;
    private readonly ICurrentUserService _currentUser;
    private readonly IMenuPermissionService _menuPermissions;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConfiguration _configuration;

    public FeesController(
        IIMSERPDbContext dbContext,
        IWhatsAppService whatsAppService,
        ICurrentUserService currentUser,
        IMenuPermissionService menuPermissions,
        IHttpClientFactory httpClientFactory,
        IConfiguration configuration)
    {
        _dbContext = dbContext;
        _whatsAppService = whatsAppService;
        _currentUser = currentUser;
        _menuPermissions = menuPermissions;
        _httpClientFactory = httpClientFactory;
        _configuration = configuration;
    }

    [HttpGet("invoices/paged")]
    public async Task<ActionResult<PagedResultDto<FeeInvoicePagedItemDto>>> GetInvoicesPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] string? status = null,
        [FromQuery] string? sortBy = "dueDate",
        [FromQuery] bool sortDescending = true,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] string? rollNumber = null,
        [FromQuery] string? billingCycle = null,
        [FromQuery] int? month = null,
        [FromQuery] int? year = null,
        [FromQuery] Guid? studentId = null,
        [FromQuery] bool siblingsOnly = false,
        [FromQuery] bool suspendedOnly = false,
        [FromQuery] string? dueFrom = null,
        [FromQuery] string? dueTo = null,
        [FromQuery] bool tillCurrentMonth = false)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        // Base query: include navigation properties needed for filtering/sorting.
        // Do NOT eagerly include Items here — they are projected via Select() below,
        // which allows EF Core to use AsSplitQuery() and avoid a Cartesian product.
        var query = _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId)
            .Include(i => i.Branch)
            .Include(i => i.Student)
                .ThenInclude(s => s.Branch)
            .Include(i => i.Student)
                .ThenInclude(s => s.Batch)
                    .ThenInclude(b => b.Branch)
            .Include(i => i.Student)
                .ThenInclude(s => s.Class)
            .Include(i => i.Student)
                .ThenInclude(s => s.Section)
            .AsSplitQuery()
            .AsQueryable();



        // Filtering
        if (studentId.HasValue && studentId != Guid.Empty)
        {
            query = query.Where(i => i.StudentId == studentId.Value);
        }

        if (batchId.HasValue && batchId != Guid.Empty)
        {
            query = query.Where(i => i.Student != null && i.Student.BatchId == batchId.Value);
        }

        if (classId.HasValue && classId != Guid.Empty)
        {
            query = query.Where(i => i.ClassId.HasValue ? i.ClassId == classId.Value : (i.Student != null && i.Student.ClassId == classId.Value));
        }

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            query = query.Where(i => i.SectionId.HasValue ? i.SectionId == sectionId.Value : (i.Student != null && i.Student.SectionId == sectionId.Value));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            if (string.Equals(status, "Unpaid", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(i => i.Status == InvoiceStatus.Pending || i.Status == InvoiceStatus.Partial || i.Status == InvoiceStatus.Overdue);
            }
            else if (Enum.TryParse<InvoiceStatus>(status, true, out var invoiceStatus))
            {
                query = query.Where(i => i.Status == invoiceStatus);
            }
        }

        if (!string.IsNullOrWhiteSpace(rollNumber))
        {
            var rNorm = rollNumber.Trim().ToLower();
            query = query.Where(i => i.Student != null && i.Student.RollNumber != null && i.Student.RollNumber.ToLower().Contains(rNorm));
        }

        if (!string.IsNullOrWhiteSpace(billingCycle))
        {
            var cyc = billingCycle.Trim().ToLowerInvariant();
            if (cyc == "quarterly")
                query = query.Where(i => i.InvoiceNumber.Contains("Q-") || i.Title.Contains("Quarterly"));
            else if (cyc == "halfyearly" || cyc == "half-yearly")
                query = query.Where(i => i.InvoiceNumber.Contains("H-") || i.Title.Contains("Half-Yearly"));
            else if (cyc == "yearly")
                query = query.Where(i => i.InvoiceNumber.Contains("Y-") || i.Title.Contains("Yearly"));
            else if (cyc == "monthly")
                query = query.Where(i =>
                    !i.InvoiceNumber.Contains("Q-") &&
                    !i.InvoiceNumber.Contains("H-") &&
                    !i.InvoiceNumber.Contains("Y-") &&
                    !i.Title.Contains("Quarterly") &&
                    !i.Title.Contains("Half-Yearly") &&
                    !i.Title.Contains("Yearly"));
        }

        int priorYearArrearCount = 0;
        decimal priorYearArrearAmount = 0m;
        if (year.HasValue && !month.HasValue)
        {
            var curYPrefix = $"INV-{year.Value}";
            var priorAgg = await query
                .Where(i => i.Status != InvoiceStatus.Cancelled &&
                            i.Status != InvoiceStatus.Paid &&
                            i.TotalAmount > i.PaidAmount &&
                            i.DueDate.Year < year.Value &&
                            !i.InvoiceNumber.StartsWith(curYPrefix))
                .GroupBy(_ => 1)
                .Select(g => new
                {
                    Cnt = g.Count(),
                    Amt = g.Sum(x => x.TotalAmount - x.PaidAmount)
                })
                .FirstOrDefaultAsync();
            priorYearArrearCount = priorAgg?.Cnt ?? 0;
            priorYearArrearAmount = priorAgg?.Amt ?? 0m;
        }

        if (year.HasValue && month.HasValue && month.Value >= 1 && month.Value <= 12)
        {
            var ymPrefix = $"INV-{year.Value}{month.Value:D2}";
            var mName = System.Globalization.CultureInfo.InvariantCulture.DateTimeFormat.GetMonthName(month.Value);
            var mYearText = $"{mName} {year.Value}";
            query = query.Where(i =>
                i.InvoiceNumber.StartsWith(ymPrefix) ||
                (i.DueDate.Year == year.Value && i.DueDate.Month == month.Value) ||
                i.Title.Contains(mYearText));
        }
        else if (year.HasValue)
        {
            var yPrefix = $"INV-{year.Value}";
            query = query.Where(i => i.InvoiceNumber.StartsWith(yPrefix) || i.DueDate.Year == year.Value);
        }
        else if (month.HasValue && month.Value >= 1 && month.Value <= 12)
        {
            var mName = System.Globalization.CultureInfo.InvariantCulture.DateTimeFormat.GetMonthName(month.Value);
            query = query.Where(i => i.DueDate.Month == month.Value || i.Title.Contains(mName));
        }

        var term = !string.IsNullOrWhiteSpace(searchTerm) ? searchTerm.Trim().ToLower() : null;
        if (!string.IsNullOrEmpty(term))
        {
            var tokens = term.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            foreach (var tok in tokens)
            {
                var t = tok;
                var tDigits = new string(t.Where(char.IsDigit).ToArray());
                var tPhone10 = tDigits.Length > 10 ? tDigits.Substring(tDigits.Length - 10) : tDigits;
                var hasPhoneDigits = tPhone10.Length >= 4;

                query = query.Where(i =>
                    (i.Student != null && i.Student.StudentName.ToLower().Contains(t)) ||
                    (i.Student != null && i.Student.ParentName.ToLower().Contains(t)) ||
                    (i.Student != null && i.Student.RollNumber.ToLower().Contains(t)) ||
                    (i.Student != null && i.Student.ParentWhatsAppPhone.Contains(t)) ||
                    (hasPhoneDigits && i.Student != null && i.Student.ParentWhatsAppPhone.Replace("+", "").Replace(" ", "").Replace("-", "").Contains(tPhone10)) ||
                    (i.ClassName != null && i.ClassName.ToLower().Contains(t)) ||
                    (i.Student != null && i.Student.Class != null && i.Student.Class.Name.ToLower().Contains(t)) ||
                    (i.SectionName != null && i.SectionName.ToLower().Contains(t)) ||
                    (i.Student != null && i.Student.Section != null && i.Student.Section.Name.ToLower().Contains(t)) ||
                    i.InvoiceNumber.ToLower().Contains(t) ||
                    i.Title.ToLower().Contains(t) ||
                    i.Items.Any(it => it.HeadName.ToLower().Contains(t))
                );
            }
        }

        // Compute sibling students & family counts across the current base query (before siblingsOnly filter)
        static string NormFeePhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            var d = new string(raw.Where(char.IsDigit).ToArray());
            if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
            return d.Length == 10 && d[0] >= '6' && d[0] <= '9' ? d : "";
        }

        var activeStudentsForSib = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive)
            .Select(s => new { s.Id, s.ParentWhatsAppPhone })
            .ToListAsync();

        var explicitSibEdges = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId)
            .Select(l => new { l.StudentId, l.SiblingStudentId })
            .ToListAsync();

        var allSiblingIds = new HashSet<Guid>();
        var feeSibAdj = new Dictionary<Guid, HashSet<Guid>>();
        void AddFeeSibEdge(Guid a, Guid b)
        {
            if (a == b) return;
            if (!feeSibAdj.TryGetValue(a, out var sa)) feeSibAdj[a] = sa = new HashSet<Guid>();
            sa.Add(b);
            if (!feeSibAdj.TryGetValue(b, out var sb)) feeSibAdj[b] = sb = new HashSet<Guid>();
            sb.Add(a);
        }

        foreach (var l in explicitSibEdges)
        {
            allSiblingIds.Add(l.StudentId);
            allSiblingIds.Add(l.SiblingStudentId);
            AddFeeSibEdge(l.StudentId, l.SiblingStudentId);
        }

        foreach (var grp in activeStudentsForSib
            .Select(s => new { s.Id, Phone = NormFeePhone10(s.ParentWhatsAppPhone) })
            .Where(x => x.Phone.Length == 10)
            .GroupBy(x => x.Phone)
            .Where(g => g.Count() >= 2))
        {
            var members = grp.Select(x => x.Id).ToList();
            for (int mIdx = 0; mIdx < members.Count; mIdx++)
            {
                allSiblingIds.Add(members[mIdx]);
                if (mIdx > 0) AddFeeSibEdge(members[0], members[mIdx]);
            }
        }

        var allSiblingIdList = allSiblingIds.ToList();
        var matchingSiblingInvoicesQuery = allSiblingIdList.Count > 0
            ? query.Where(i => allSiblingIdList.Contains(i.StudentId))
            : query.Where(i => false);

        var matchedSiblingStudentIds = await matchingSiblingInvoicesQuery
            .Select(i => i.StudentId)
            .Distinct()
            .ToListAsync();
        var siblingStudentCount = matchedSiblingStudentIds.Count;
        var siblingInvoiceCount = siblingStudentCount > 0
            ? await matchingSiblingInvoicesQuery.CountAsync()
            : 0;

        int siblingFamilyCount = 0;
        var matchedSibSet = matchedSiblingStudentIds.ToHashSet();
        var visitedFeeSib = new HashSet<Guid>();
        foreach (var sid in matchedSiblingStudentIds)
        {
            if (!visitedFeeSib.Add(sid)) continue;
            siblingFamilyCount++;
            if (feeSibAdj.TryGetValue(sid, out var neighbors))
            {
                var q = new Queue<Guid>();
                foreach (var nb in neighbors) q.Enqueue(nb);
                while (q.Count > 0)
                {
                    var cur = q.Dequeue();
                    if (!visitedFeeSib.Add(cur)) continue;
                    if (feeSibAdj.TryGetValue(cur, out var nextSet))
                    {
                        foreach (var nx in nextSet)
                            if (!visitedFeeSib.Contains(nx)) q.Enqueue(nx);
                    }
                }
            }
        }
        // Only count families that actually appear in the matching invoices set
        if (siblingFamilyCount == 0 && matchedSibSet.Count > 0) siblingFamilyCount = matchedSibSet.Count;

        var suspendedInvoiceCount = await query
            .CountAsync(i => i.Student != null && i.Student.IsSuspended && !i.Student.IsDeleted && i.Student.IsActive);

        var suspendedStudentCount = await _dbContext.Students
            .AsNoTracking()
            .CountAsync(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted && s.IsSuspended);

        if (suspendedOnly)
        {
            query = query.Where(i => i.Student != null && i.Student.IsSuspended && !i.Student.IsDeleted && i.Student.IsActive);
        }

        if (siblingsOnly)
        {
            query = allSiblingIdList.Count > 0
                ? query.Where(i => allSiblingIdList.Contains(i.StudentId))
                : query.Where(i => false);
        }

        // Billing Period Range / Due Cutoff Filter (IST calendar-aware; zero breaking impact on existing filters)
        var (effectiveDueFrom, effectiveDueTo, effectiveCutoffLabel) = (month.HasValue || year.HasValue)
            ? ResolveDueDateWindow(dueFrom, dueTo, false)
            : ResolveDueDateWindow(dueFrom, dueTo, tillCurrentMonth);

        int hiddenFutureCount = 0;
        decimal hiddenFutureDue = 0m;
        if (effectiveDueTo.HasValue)
        {
            var futureAgg = await query
                .Where(i => i.DueDate > effectiveDueTo.Value && i.Status != InvoiceStatus.Cancelled)
                .GroupBy(_ => 1)
                .Select(g => new
                {
                    Cnt = g.Count(),
                    Due = g.Sum(x => x.TotalAmount > x.PaidAmount ? x.TotalAmount - x.PaidAmount : 0m)
                })
                .FirstOrDefaultAsync();
            hiddenFutureCount = futureAgg?.Cnt ?? 0;
            hiddenFutureDue = futureAgg?.Due ?? 0m;
        }

        if (effectiveDueFrom.HasValue)
            query = query.Where(i => i.DueDate >= effectiveDueFrom.Value);
        if (effectiveDueTo.HasValue)
            query = query.Where(i => i.DueDate <= effectiveDueTo.Value);

        // Sorting: when searching, prioritize Exact Match (Rank 0) -> StartsWith (Rank 1) -> Contains (Rank 2),
        // and group each student's invoices consecutively together so another student never breaks in between.
        if (!string.IsNullOrEmpty(term))
        {
            var rankedQuery = query
                .OrderBy(i =>
                    (i.Student != null && (i.Student.StudentName.ToLower() == term || i.Student.RollNumber.ToLower() == term)) || i.InvoiceNumber.ToLower() == term
                        ? 0
                        : (i.Student != null && i.Student.StudentName.ToLower().StartsWith(term) ? 1 : 2))
                .ThenBy(i => i.Student != null ? i.Student.StudentName.Length : 999)
                .ThenBy(i => i.Student != null ? i.Student.StudentName : "")
                .ThenBy(i => i.StudentId);

            query = (sortBy?.ToLower()) switch
            {
                "studentname" => sortDescending ? rankedQuery.ThenByDescending(i => i.DueDate).ThenByDescending(i => i.CreatedAt) : rankedQuery.ThenBy(i => i.DueDate).ThenBy(i => i.CreatedAt),
                "invoicenumber" => sortDescending ? rankedQuery.ThenByDescending(i => i.InvoiceNumber) : rankedQuery.ThenBy(i => i.InvoiceNumber),
                "totalamount" => sortDescending ? rankedQuery.ThenByDescending(i => i.TotalAmount) : rankedQuery.ThenBy(i => i.TotalAmount),
                "dueamount" => sortDescending ? rankedQuery.ThenByDescending(i => i.TotalAmount - i.PaidAmount) : rankedQuery.ThenBy(i => i.TotalAmount - i.PaidAmount),
                "status" => sortDescending ? rankedQuery.ThenByDescending(i => i.Status) : rankedQuery.ThenBy(i => i.Status),
                "duedate" => sortDescending
                    ? rankedQuery.ThenByDescending(i => i.DueDate).ThenByDescending(i => i.CreatedAt)
                    : rankedQuery.ThenBy(i => i.DueDate).ThenBy(i => i.CreatedAt),
                _ => sortDescending
                    ? rankedQuery.ThenByDescending(i => i.DueDate).ThenByDescending(i => i.CreatedAt)
                    : rankedQuery.ThenBy(i => i.DueDate).ThenBy(i => i.CreatedAt)
            };
        }
        else if (siblingsOnly && (string.IsNullOrWhiteSpace(sortBy) || sortBy.Equals("dueDate", StringComparison.OrdinalIgnoreCase) || sortBy.Equals("createdAt", StringComparison.OrdinalIgnoreCase)))
        {
            // Group sibling students of the same family right next to each other for fast fee collection
            query = query
                .OrderBy(i => i.Student != null ? i.Student.ParentWhatsAppPhone : "")
                .ThenBy(i => i.Student != null ? i.Student.StudentName : "")
                .ThenByDescending(i => i.DueDate)
                .ThenByDescending(i => i.CreatedAt);
        }
        else
        {
            query = (sortBy?.ToLower()) switch
            {
                "studentname" => sortDescending ? query.OrderByDescending(i => i.Student!.StudentName) : query.OrderBy(i => i.Student!.StudentName),
                "invoicenumber" => sortDescending ? query.OrderByDescending(i => i.InvoiceNumber) : query.OrderBy(i => i.InvoiceNumber),
                "totalamount" => sortDescending ? query.OrderByDescending(i => i.TotalAmount) : query.OrderBy(i => i.TotalAmount),
                "dueamount" => sortDescending ? query.OrderByDescending(i => i.TotalAmount - i.PaidAmount) : query.OrderBy(i => i.TotalAmount - i.PaidAmount),
                "status" => sortDescending ? query.OrderByDescending(i => i.Status) : query.OrderBy(i => i.Status),
                "createdat" => sortDescending
                    ? query.OrderByDescending(i => i.CreatedAt)
                           .ThenByDescending(i => i.Student!.JoiningDate)
                           .ThenByDescending(i => i.Student!.RollNumber)
                    : query.OrderBy(i => i.CreatedAt)
                           .ThenBy(i => i.Student!.JoiningDate),
                "duedate" => sortDescending
                    ? query.OrderByDescending(i => i.DueDate)
                           .ThenByDescending(i => i.CreatedAt)
                           .ThenByDescending(i => i.Student!.JoiningDate)
                           .ThenByDescending(i => i.Student!.RollNumber)
                    : query.OrderBy(i => i.DueDate)
                           .ThenBy(i => i.CreatedAt),
                _ => sortDescending
                    ? query.OrderByDescending(i => i.DueDate)
                           .ThenByDescending(i => i.CreatedAt)
                           .ThenByDescending(i => i.Student!.JoiningDate)
                           .ThenByDescending(i => i.Student!.RollNumber)
                    : query.OrderBy(i => i.DueDate)
                           .ThenBy(i => i.CreatedAt)
            };
        }

        var summaryAgg = await query
            .GroupBy(_ => 1)
            .Select(g => new
            {
                Count = g.Count(),
                TotalBilled = g.Sum(i => i.Status == InvoiceStatus.Cancelled ? 0m : i.TotalAmount),
                TotalPaid = g.Sum(i => i.Status == InvoiceStatus.Cancelled ? 0m : i.PaidAmount),
                TotalDue = g.Sum(i => i.Status == InvoiceStatus.Cancelled ? 0m : (i.TotalAmount > i.PaidAmount ? i.TotalAmount - i.PaidAmount : 0m)),
                PendingCount = g.Count(i => i.Status == InvoiceStatus.Pending || i.Status == InvoiceStatus.Partial || i.Status == InvoiceStatus.Overdue)
            })
            .FirstOrDefaultAsync();

        var totalCount = summaryAgg?.Count ?? 0;
        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(i => new FeeInvoicePagedItemDto(
                i.Id,
                i.StudentId,
                i.Student != null ? i.Student.StudentName : "",
                i.Student != null ? i.Student.RollNumber : "",
                i.Student != null && i.Student.Batch != null ? i.Student.Batch.Name : "",
                i.Student != null ? i.Student.ParentWhatsAppPhone : "",
                i.InvoiceNumber,
                i.Title,
                i.TotalAmount,
                i.PaidAmount,
                i.Status == InvoiceStatus.Cancelled ? 0m : (i.TotalAmount - i.PaidAmount),
                i.DueDate,
                i.Status.ToString(),
                i.CancellationReason,
                i.CancelledAt,
                i.Items.Select(it => new FeeInvoiceItemDto(it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey)).ToList(),
                i.ClassName ?? (i.Student != null && i.Student.Class != null ? i.Student.Class.Name : null),
                i.SectionName ?? (i.Student != null && i.Student.Section != null ? i.Student.Section.Name : null),
                i.Student != null && i.Student.IsSchoolStudent,
                i.Student != null && i.Student.IsCoachingStudent,
                i.Student != null && i.Student.Class != null ? i.Student.Class.Name : null,
                i.Student != null && i.Student.Section != null ? i.Student.Section.Name : null,
                i.Branch != null ? i.Branch.Name : (i.Student != null && i.Student.Branch != null ? i.Student.Branch.Name : (i.Student != null && i.Student.Batch != null && i.Student.Batch.Branch != null ? i.Student.Batch.Branch.Name : null)),
                i.Student != null ? i.Student.ParentName : null,
                i.Student != null
                    ? (i.Student.IsCoachingStudent && !i.Student.IsSchoolStudent && i.Student.CoachingJoiningDate != null
                        ? i.Student.CoachingJoiningDate
                        : i.Student.JoiningDate)
                    : (DateTime?)null,
                i.CreatedAt,
                i.ClassId.HasValue && i.Student != null && i.Student.ClassId.HasValue && i.ClassId != i.Student.ClassId &&
                    _dbContext.StudentPromotionHistories.Any(p =>
                        p.StudentId == i.StudentId &&
                        p.FromClassId == i.ClassId &&
                        p.ToClassId == i.Student.ClassId &&
                        p.ResultStatus == "Promoted"),
                0m,
                false,
                null,
                0m,
                0m,
                0m,
                i.Student != null && i.Student.IsSuspended,
                i.Student != null ? i.Student.SuspensionReason : null,
                i.Student != null && i.Student.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(i.Student.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                i.Student != null && i.Student.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(i.Student.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                i.Student != null ? i.Student.SuspensionRemarks : null,
                i.Student != null && i.Student.PauseFeesDuringSuspension
            ))
            .ToListAsync();

        if (items.Count > 0)
        {
            var pageStudentIds = items.Select(x => x.StudentId).Distinct().ToList();
            var siblingMap = await BuildStudentSiblingFamilyMapAsync(tenantId, pageStudentIds, effectiveDueFrom, effectiveDueTo);

            var unpaidQ = _dbContext.FeeInvoices
                .AsNoTracking()
                .Where(inv => inv.TenantId == tenantId &&
                              pageStudentIds.Contains(inv.StudentId) &&
                              inv.Status != InvoiceStatus.Cancelled &&
                              inv.Status != InvoiceStatus.Paid &&
                              inv.TotalAmount > inv.PaidAmount);

            if (effectiveDueFrom.HasValue)
                unpaidQ = unpaidQ.Where(inv => inv.DueDate >= effectiveDueFrom.Value);
            if (effectiveDueTo.HasValue)
                unpaidQ = unpaidQ.Where(inv => inv.DueDate <= effectiveDueTo.Value);

            var unpaidInvoicesForPage = await unpaidQ
                .OrderBy(inv => inv.DueDate)
                .Select(inv => new { inv.StudentId, inv.DueDate })
                .ToListAsync();

            var unpaidSummaryByStudent = unpaidInvoicesForPage
                .GroupBy(x => x.StudentId)
                .ToDictionary(g => g.Key, g =>
                {
                    var distinctMonths = g
                        .Select(x => new DateTime(x.DueDate.Year, x.DueDate.Month, 1))
                        .Distinct()
                        .OrderBy(d => d)
                        .ToList();
                    var labels = distinctMonths.Select(d => d.ToString("MMM yyyy")).ToList();
                    var summaryText = labels.Count <= 3
                        ? (distinctMonths.Select(d => d.Year).Distinct().Count() == 1 && labels.Count > 1
                            ? $"{string.Join(", ", distinctMonths.Select(d => d.ToString("MMM")))} {distinctMonths[0].Year}"
                            : string.Join(", ", labels))
                        : $"{labels.First()} – {labels.Last()}";
                    return (Count: distinctMonths.Count, Summary: summaryText);
                });

            for (int idx = 0; idx < items.Count; idx++)
            {
                var it = items[idx];
                siblingMap.TryGetValue(it.StudentId, out var enrich);
                var hasUnpaid = unpaidSummaryByStudent.TryGetValue(it.StudentId, out var unpaidInfo);
                items[idx] = it with
                {
                    SiblingDiscountPercent = enrich?.OwnDiscountPercent ?? it.SiblingDiscountPercent,
                    HasSiblings = enrich != null ? enrich.SiblingsInfo.Count > 0 : it.HasSiblings,
                    SiblingsInfo = enrich?.SiblingsInfo ?? it.SiblingsInfo,
                    FamilyTotalDue = enrich?.FamilyTotalDue ?? it.FamilyTotalDue,
                    StudentAdvanceBalance = enrich?.StudentAdvanceBalance ?? it.StudentAdvanceBalance,
                    StudentTotalDue = enrich?.StudentTotalDue ?? it.StudentTotalDue,
                    UnpaidMonthCount = hasUnpaid ? unpaidInfo.Count : 0,
                    UnpaidMonthsSummary = hasUnpaid ? unpaidInfo.Summary : null
                };
            }
        }

        return Ok(new PagedResultDto<FeeInvoicePagedItemDto>(
            items,
            totalCount,
            pageNumber,
            pageSize,
            summaryAgg?.TotalBilled ?? 0m,
            summaryAgg?.TotalPaid ?? 0m,
            summaryAgg?.TotalDue ?? 0m,
            summaryAgg?.PendingCount ?? 0,
            siblingInvoiceCount,
            siblingStudentCount,
            siblingFamilyCount,
            suspendedInvoiceCount,
            suspendedStudentCount,
            hiddenFutureCount,
            hiddenFutureDue,
            effectiveCutoffLabel,
            priorYearArrearCount,
            priorYearArrearAmount
        ));
    }

    [HttpGet("my-ledger")]
    public async Task<ActionResult<StudentLedgerDto>> GetMyLedger()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Direct link by UserId (Student)
        var student = await _dbContext.Students.AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);

        // 2. Direct link by ParentUserId (Parent)
        if (student == null)
        {
            student = await _dbContext.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.ParentUserId == userId && s.TenantId == tenantId);
        }

        // 3. Fallback: match by user's phone or name
        if (student == null)
        {
            var user = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                student = await _dbContext.Students.AsNoTracking().FirstOrDefaultAsync(s =>
                    s.TenantId == tenantId && (
                        (!string.IsNullOrEmpty(user.PhoneNumber) && (s.ParentWhatsAppPhone == user.PhoneNumber || s.EmergencyContactPhone == user.PhoneNumber)) ||
                        (!string.IsNullOrEmpty(user.FullName) && s.StudentName == user.FullName)
                    ));
            }
        }

        // 4. Fallback for staff/admin preview: first active student
        if (student == null)
        {
            student = await _dbContext.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive);
        }

        if (student == null) return NotFound(new { message = "No student record associated with this account." });

        return await GetStudentLedger(student.Id);
    }

    [HttpGet("student-ledger/{studentId}")]
    public async Task<ActionResult<StudentLedgerDto>> GetStudentLedger(
        Guid studentId,
        [FromQuery] string? dueFrom = null,
        [FromQuery] string? dueTo = null,
        [FromQuery] bool tillCurrentMonth = false)
    {
        var student = await _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Branch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
                .ThenInclude(b => b!.Branch)
            .FirstOrDefaultAsync(s => s.Id == studentId);

        if (student == null) return NotFound("Student not found");

        // Self-service ownership check — student/parent can only see their own ledger
        var isLinkedStudentOrParent = student.UserId == _currentUser.UserId || student.ParentUserId == _currentUser.UserId;
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View) || isLinkedStudentOrParent)
        {
            if (!await IsOwnStudentRecordAsync(student))
            {
                return Forbid();
            }
        }

        // If student has an AdvanceBalance credit and any unpaid invoices exist, auto-settle them in FIFO order immediately
        if (student.AdvanceBalance > 0)
        {
            bool settledAny = await AutoSettleStudentAdvanceFifoAsync(studentId);
            if (settledAny)
            {
                student = await _dbContext.Students
                    .AsNoTracking()
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Include(s => s.Batch)
                        .ThenInclude(b => b!.Branch)
                    .Include(s => s.Branch)
                    .FirstOrDefaultAsync(s => s.Id == studentId) ?? student;
            }
        }

        var ledgerBranchName = student.Branch?.Name ?? student.Batch?.Branch?.Name;
        if (string.IsNullOrEmpty(ledgerBranchName))
        {
            var mainBr = await _dbContext.Branches.AsNoTracking()
                .Where(b => b.TenantId == student.TenantId && b.IsActive)
                .OrderByDescending(b => b.IsMainBranch)
                .FirstOrDefaultAsync();
            ledgerBranchName = mainBr?.Name;
        }

        var (effectiveFromUtc, effectiveToUtc, effectiveCutoffLabel) = ResolveDueDateWindow(dueFrom, dueTo, tillCurrentMonth);

        var allInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Where(i => i.StudentId == studentId)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        int hiddenFutureCount = 0;
        decimal hiddenFutureDue = 0m;
        if (effectiveToUtc.HasValue)
        {
            var futureInvs = allInvoices
                .Where(i => i.Status != InvoiceStatus.Cancelled && i.DueDate > effectiveToUtc.Value)
                .ToList();
            hiddenFutureCount = futureInvs.Count;
            hiddenFutureDue = futureInvs.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
        }

        var invoices = allInvoices
            .Where(i => (!effectiveFromUtc.HasValue || i.DueDate >= effectiveFromUtc.Value) &&
                        (!effectiveToUtc.HasValue || i.DueDate <= effectiveToUtc.Value))
            .ToList();

        // Separate active and cancelled invoices for correct calculation
        var activeInvoices = invoices.Where(i => i.Status != InvoiceStatus.Cancelled).ToList();
        var cancelledInvoices = invoices.Where(i => i.Status == InvoiceStatus.Cancelled).ToList();

        var allInvoiceIds = allInvoices.Select(i => i.Id).ToList();
        var allInvById = allInvoices.ToDictionary(i => i.Id);

        // Always load ALL receipts for the student (never hide future-month or advance-deposit receipts)
        var payments = await _dbContext.FeePayments
            .AsNoTracking()
            .Where(p => allInvoiceIds.Contains(p.InvoiceId))
            .OrderByDescending(p => p.PaymentDate)
            .ToListAsync();

        var invoiceDtos = invoices.Select(i => new StudentLedgerInvoiceItemDto(
            i.Id,
            i.InvoiceNumber,
            i.Title,
            i.TotalAmount,
            i.PaidAmount,
            i.Status == InvoiceStatus.Cancelled ? 0m : (i.TotalAmount - i.PaidAmount),
            i.DueDate,
            i.Status.ToString(),
            i.CancellationReason,
            i.CancelledAt,
            i.Items.Select(it => new FeeInvoiceItemDto(it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey)).ToList(),
            i.AdvanceAdjustedAmount,
            i.AdvanceAdjustedFromReceipt
        )).ToList();

        var activePayments = payments.Where(p => !p.IsReversed).ToList();
        var reversedPayments = payments.Where(p => p.IsReversed).ToList();

        var paymentDtos = activePayments.Select(p =>
        {
            allInvById.TryGetValue(p.InvoiceId, out var linkedInv);
            return new StudentLedgerPaymentItemDto(
                p.Id,
                p.ReceiptNumber,
                linkedInv?.InvoiceNumber ?? "",
                p.AmountPaid,
                p.Mode,
                p.TransactionRef,
                p.Remarks,
                DateTime.SpecifyKind(p.PaymentDate, DateTimeKind.Utc),
                p.IsReversed,
                p.ReversedAt.HasValue ? DateTime.SpecifyKind(p.ReversedAt.Value, DateTimeKind.Utc) : null,
                p.ReversedBy,
                p.ReversalReason,
                p.ReversalType,
                p.RefundMode,
                p.RefundRecipient,
                p.RefundReference,
                p.AdvanceDepositAmount,
                p.IsAdvanceAdjustment,
                linkedInv?.Title,
                linkedInv?.DueDate
            );
        }).ToList();

        var reversedPaymentDtos = reversedPayments.Select(p =>
        {
            allInvById.TryGetValue(p.InvoiceId, out var linkedInv);
            return new StudentLedgerPaymentItemDto(
                p.Id,
                p.ReceiptNumber,
                linkedInv?.InvoiceNumber ?? "",
                p.AmountPaid,
                p.Mode,
                p.TransactionRef,
                p.Remarks,
                DateTime.SpecifyKind(p.PaymentDate, DateTimeKind.Utc),
                p.IsReversed,
                p.ReversedAt.HasValue ? DateTime.SpecifyKind(p.ReversedAt.Value, DateTimeKind.Utc) : null,
                p.ReversedBy,
                p.ReversalReason,
                p.ReversalType,
                p.RefundMode,
                p.RefundRecipient,
                p.RefundReference,
                p.AdvanceDepositAmount,
                p.IsAdvanceAdjustment,
                linkedInv?.Title,
                linkedInv?.DueDate
            );
        }).ToList();

        // Calculations exclude Cancelled invoices — cancelled invoices show in ledger but don't affect totals
        var totalCharged = activeInvoices.Sum(i => i.TotalAmount);
        var totalSettledOnInvoices = activeInvoices.Sum(i => i.PaidAmount);
        var totalPaid = totalSettledOnInvoices + student.AdvanceBalance;
        var totalDue = Math.Max(0m, totalCharged - totalSettledOnInvoices);

        var pendingLibFine = await _dbContext.LibraryCirculations
            .Where(c => c.StudentId == studentId && c.FineStatus == "Pending")
            .SumAsync(c => c.FineAmount);

        var siblingInfoMap = await BuildSiblingFeeSummaryMapAsync(student.TenantId, [student.Id], effectiveFromUtc, effectiveToUtc);
        var siblingsList = siblingInfoMap.TryGetValue(student.Id, out var foundSiblings)
            ? foundSiblings
            : new List<SiblingFeeSummaryDto>();
        var familyTotalDue = totalDue + siblingsList.Sum(s => s.BalanceDue);

        return Ok(new StudentLedgerDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.Batch != null ? student.Batch.Name : "",
            student.ParentName,
            student.ParentWhatsAppPhone,
            student.Batch != null ? student.Batch.StandardMonthlyFee : 3500m,
            totalCharged,
            totalPaid,
            totalDue,
            invoiceDtos,
            paymentDtos,
            pendingLibFine,
            ledgerBranchName,
            reversedPaymentDtos,
            student.AdvanceBalance,
            student.Class?.Name,
            student.Section?.Name,
            siblingsList,
            familyTotalDue,
            student.IsSuspended,
            student.SuspensionReason,
            student.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(student.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
            student.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(student.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null,
            student.SuspensionRemarks,
            student.PauseFeesDuringSuspension,
            hiddenFutureCount,
            hiddenFutureDue,
            effectiveCutoffLabel
        ));
    }

    [HttpGet("ledger-students-search")]
    public async Task<ActionResult<IEnumerable<LedgerStudentSearchItemDto>>> SearchLedgerStudents(
        [FromQuery] string? searchTerm = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] bool includeSiblings = true,
        [FromQuery] int limit = 30)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var effectiveBranchId = branchId ?? _currentUser.BranchId;
        var clampedLimit = Math.Clamp(limit, 5, 60);

        var query = _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive);

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BranchId == effectiveBranchId.Value);
        }

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value);
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId.Value);
        }

        var rawTerm = searchTerm?.Trim() ?? string.Empty;
        if (!string.IsNullOrWhiteSpace(rawTerm))
        {
            var term = rawTerm.ToLower();
            var digits = new string(rawTerm.Where(char.IsDigit).ToArray());
            var last10 = digits.Length >= 10 ? digits[^10..] : digits;

            query = query.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                s.ParentName.ToLower().Contains(term) ||
                (s.MotherName != null && s.MotherName.ToLower().Contains(term)) ||
                s.RollNumber.ToLower().Contains(term) ||
                (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                (s.CoachingRollNumber != null && s.CoachingRollNumber.ToLower().Contains(term)) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.Class != null && s.Class.Name.ToLower().Contains(term)) ||
                (s.Batch != null && s.Batch.Name.ToLower().Contains(term)) ||
                s.ParentWhatsAppPhone.ToLower().Contains(term) ||
                (last10.Length >= 4 && s.ParentWhatsAppPhone.Replace(" ", "").Replace("-", "").Replace("+", "").Contains(last10))
            );
        }

        var directMatches = await query
            .OrderBy(s => s.StudentName)
            .Take(clampedLimit)
            .ToListAsync();

        var directIds = directMatches.Select(s => s.Id).ToHashSet();
        var siblingMap = await BuildSiblingFeeSummaryMapAsync(tenantId, directIds.ToList());

        // Pull all sibling StudentIds into result set together when requested
        var extraSiblingIds = new HashSet<Guid>();
        if (includeSiblings && directMatches.Count > 0)
        {
            foreach (var st in directMatches)
            {
                if (siblingMap.TryGetValue(st.Id, out var sibs))
                {
                    foreach (var sib in sibs)
                    {
                        if (!directIds.Contains(sib.StudentId))
                        {
                            extraSiblingIds.Add(sib.StudentId);
                        }
                    }
                }
            }
        }

        var extraSiblings = extraSiblingIds.Count > 0
            ? await _dbContext.Students
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .Where(s => s.TenantId == tenantId && s.IsActive && extraSiblingIds.Contains(s.Id))
                .ToListAsync()
            : new List<Student>();

        if (extraSiblings.Count > 0)
        {
            var extraMap = await BuildSiblingFeeSummaryMapAsync(tenantId, extraSiblings.Select(s => s.Id).ToList());
            foreach (var kv in extraMap)
            {
                siblingMap[kv.Key] = kv.Value;
            }
        }

        var allStudents = directMatches.Concat(extraSiblings).ToList();
        var allIds = allStudents.Select(s => s.Id).Distinct().ToList();

        var duesByStudent = allIds.Count > 0
            ? await _dbContext.FeeInvoices
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(i => i.TenantId == tenantId &&
                            allIds.Contains(i.StudentId) &&
                            i.Status != InvoiceStatus.Paid &&
                            i.Status != InvoiceStatus.Cancelled &&
                            (i.TotalAmount - i.PaidAmount) > 0)
                .GroupBy(i => i.StudentId)
                .Select(g => new { StudentId = g.Key, Due = g.Sum(x => x.TotalAmount - x.PaidAmount) })
                .ToDictionaryAsync(x => x.StudentId, x => x.Due)
            : new Dictionary<Guid, decimal>();

        // Group each matched student right beside all of their linked/phone-matched siblings
        var directMatchFamilies = new HashSet<string>();
        string GetFamilyKey(Student st)
        {
            var ids = new List<Guid> { st.Id };
            if (siblingMap.TryGetValue(st.Id, out var sibs))
            {
                ids.AddRange(sibs.Select(x => x.StudentId));
            }
            return ids.Min().ToString("N");
        }
        foreach (var dm in directMatches) directMatchFamilies.Add(GetFamilyKey(dm));

        var dtos = allStudents.Select(s =>
        {
            duesByStudent.TryGetValue(s.Id, out var ownDue);
            var sibs = siblingMap.TryGetValue(s.Id, out var sList) ? sList : new List<SiblingFeeSummaryDto>();
            var familyDue = ownDue + sibs.Sum(x => x.BalanceDue);
            var roll = !string.IsNullOrWhiteSpace(s.SchoolRollNumber)
                ? s.SchoolRollNumber!
                : (!string.IsNullOrWhiteSpace(s.CoachingRollNumber) ? s.CoachingRollNumber! : s.RollNumber);

            return new
            {
                FamilyKey = GetFamilyKey(s),
                Dto = new LedgerStudentSearchItemDto(
                    s.Id,
                    s.StudentName,
                    roll,
                    s.AdmissionNumber,
                    s.ClassId,
                    s.Class?.Name,
                    s.Section?.Name,
                    s.BatchId,
                    s.Batch?.Name,
                    s.ParentName,
                    s.MotherName,
                    s.ParentWhatsAppPhone,
                    ownDue,
                    s.AdvanceBalance,
                    sibs.Count > 0,
                    !directIds.Contains(s.Id),
                    familyDue,
                    sibs
                )
            };
        })
        .OrderBy(x => x.FamilyKey)
        .ThenBy(x => x.Dto.MatchedViaSibling ? 1 : 0)
        .ThenBy(x => x.Dto.StudentName)
        .Select(x => x.Dto)
        .ToList();

        return Ok(dtos);
    }

    /// <summary>
    /// Returns class/batch-wise consolidated pending dues per active student across all unpaid invoices,
    /// partitioned strictly by TenantId and active BranchId, for manual WhatsApp Class Group dispatches.
    /// </summary>
    [HttpGet("class-dues-summary")]
    public async Task<ActionResult<IEnumerable<ClassDueSummaryItemDto>>> GetClassDuesSummary(
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? academicScope = "All",
        [FromQuery] string? suspendedFilter = "active",
        [FromQuery] bool onlyOverdue = false)
    {
        bool canViewFees = await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View)
            || await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View);
        if (!canViewFees)
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var effectiveBranchId = branchId ?? _currentUser.BranchId;

        var studentsQuery = _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted);

        var suspNorm = (suspendedFilter ?? "active").Trim().ToLowerInvariant();
        if (suspNorm == "active")
        {
            studentsQuery = studentsQuery.Where(s => !s.IsSuspended);
        }
        else if (suspNorm == "only")
        {
            studentsQuery = studentsQuery.Where(s => s.IsSuspended);
        }

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BranchId == effectiveBranchId.Value);
        }

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.ClassId == classId.Value);
        }

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BatchId == batchId.Value);
        }

        var scopeNorm = (academicScope ?? "All").Trim();
        if (string.Equals(scopeNorm, "School", StringComparison.OrdinalIgnoreCase))
        {
            studentsQuery = studentsQuery.Where(s => s.IsSchoolStudent);
        }
        else if (string.Equals(scopeNorm, "Coaching", StringComparison.OrdinalIgnoreCase))
        {
            studentsQuery = studentsQuery.Where(s => s.IsCoachingStudent);
        }

        var students = await studentsQuery.ToListAsync();
        if (students.Count == 0)
            return Ok(Array.Empty<ClassDueSummaryItemDto>());

        var studentIds = students.Select(s => s.Id).ToList();

        var unpaidQuery = _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId
                     && studentIds.Contains(i.StudentId)
                     && i.Status != InvoiceStatus.Cancelled
                     && i.Status != InvoiceStatus.Paid
                     && (i.TotalAmount - i.PaidAmount) > 0);

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
        {
            unpaidQuery = unpaidQuery.Where(i => i.BranchId == effectiveBranchId.Value);
        }

        var unpaidInvoices = await unpaidQuery
            .Select(i => new
            {
                i.StudentId,
                i.TotalAmount,
                i.PaidAmount,
                i.DueDate
            })
            .ToListAsync();

        if (unpaidInvoices.Count == 0)
            return Ok(Array.Empty<ClassDueSummaryItemDto>());

        var istOffset = TimeSpan.FromMinutes(330);
        var todayIstDate = DateTime.UtcNow.Add(istOffset).Date;
        var hindiMonths = new[]
        {
            "", "जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून",
            "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"
        };

        static string FormatEnMonth(DateTime utcOrUnspecified, TimeSpan offset)
        {
            var dt = utcOrUnspecified.Kind == DateTimeKind.Utc
                ? utcOrUnspecified.Add(offset)
                : utcOrUnspecified;
            return dt.ToString("MMM yyyy", System.Globalization.CultureInfo.InvariantCulture);
        }

        static string FormatHiMonth(DateTime utcOrUnspecified, TimeSpan offset, string[] hiMonths)
        {
            var dt = utcOrUnspecified.Kind == DateTimeKind.Utc
                ? utcOrUnspecified.Add(offset)
                : utcOrUnspecified;
            return $"{hiMonths[dt.Month]} {dt.Year}";
        }

        var studentMap = students.ToDictionary(s => s.Id);
        var grouped = unpaidInvoices
            .GroupBy(i => i.StudentId)
            .Select(g =>
            {
                var st = studentMap[g.Key];
                var ordered = g.OrderBy(x => x.DueDate).ToList();
                var oldestDue = ordered.First().DueDate;
                var newestDue = ordered.Last().DueDate;
                var oldestIst = (oldestDue.Kind == DateTimeKind.Utc ? oldestDue.Add(istOffset) : oldestDue).Date;
                int overdueDays = Math.Max(0, (int)(todayIstDate - oldestIst).TotalDays);

                var totalBilled = ordered.Sum(x => x.TotalAmount);
                var totalPaid = ordered.Sum(x => x.PaidAmount);
                var totalDue = Math.Max(0m, totalBilled - totalPaid);

                var fromEn = FormatEnMonth(oldestDue, istOffset);
                var toEn = FormatEnMonth(newestDue, istOffset);
                var fromHi = FormatHiMonth(oldestDue, istOffset, hindiMonths);
                var toHi = FormatHiMonth(newestDue, istOffset, hindiMonths);

                string periodEn = ordered.Count == 1 || fromEn == toEn ? fromEn : $"{fromEn} – {toEn}";
                string periodHi = ordered.Count == 1 || fromHi == toHi ? fromHi : $"{fromHi} – {toHi}";

                var roll = !string.IsNullOrWhiteSpace(st.SchoolRollNumber)
                    ? st.SchoolRollNumber!
                    : (!string.IsNullOrWhiteSpace(st.CoachingRollNumber) ? st.CoachingRollNumber! : st.RollNumber);

                return new ClassDueSummaryItemDto(
                    st.Id,
                    st.StudentName,
                    roll,
                    st.ParentName,
                    st.ParentWhatsAppPhone,
                    st.ClassId,
                    st.Class?.Name,
                    st.Section?.Name,
                    st.BatchId,
                    st.Batch?.Name,
                    totalBilled,
                    totalPaid,
                    totalDue,
                    ordered.Count,
                    DateTime.SpecifyKind(oldestDue, DateTimeKind.Utc),
                    overdueDays,
                    periodEn,
                    periodHi,
                    st.IsSchoolStudent,
                    st.IsCoachingStudent,
                    st.IsSuspended
                );
            })
            .Where(x => x.TotalDue > 0m && (!onlyOverdue || x.OverdueDays > 0))
            .OrderBy(x => int.TryParse(x.RollNumber, out var n) ? 0 : 1)
            .ThenBy(x => int.TryParse(x.RollNumber, out var n) ? n : int.MaxValue)
            .ThenBy(x => x.RollNumber)
            .ThenBy(x => x.StudentName)
            .ToList();

        return Ok(grouped);
    }

    private static string NormalizePhone10Digits(string? rawPhone)
    {
        if (string.IsNullOrWhiteSpace(rawPhone)) return string.Empty;
        var digits = new string(rawPhone.Where(char.IsDigit).ToArray());
        if (digits.Length == 12 && digits.StartsWith("91")) digits = digits[2..];
        else if (digits.Length > 10) digits = digits[^10..];
        return digits.Length == 10 ? digits : string.Empty;
    }

    private async Task<Dictionary<Guid, List<SiblingFeeSummaryDto>>> BuildSiblingFeeSummaryMapAsync(
        Guid tenantId,
        IReadOnlyCollection<Guid> targetStudentIds,
        DateTime? dueFrom = null,
        DateTime? dueTo = null)
    {
        var result = new Dictionary<Guid, List<SiblingFeeSummaryDto>>();
        if (targetStudentIds.Count == 0) return result;

        var sibLinks = await _dbContext.StudentSiblings
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId && (targetStudentIds.Contains(l.StudentId) || targetStudentIds.Contains(l.SiblingStudentId)))
            .ToListAsync();

        var activeStudents = await _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? "",
                ClassName = s.Class != null ? s.Class.Name : "",
                SectionName = s.Section != null ? s.Section.Name : "",
                BatchName = s.Batch != null ? s.Batch.Name : "",
                s.ParentWhatsAppPhone
            })
            .ToListAsync();

        var studentById = activeStudents.ToDictionary(s => s.Id);
        var byNormPhone = activeStudents
            .Select(s => new { Student = s, Phone10 = NormalizePhone10Digits(s.ParentWhatsAppPhone) })
            .Where(x => x.Phone10.Length == 10)
            .GroupBy(x => x.Phone10)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Student).ToList());

        var siblingIdsByStudent = new Dictionary<Guid, HashSet<Guid>>();
        var allSiblingIds = new HashSet<Guid>();

        foreach (var stId in targetStudentIds)
        {
            var sibSet = new HashSet<Guid>();
            foreach (var link in sibLinks)
            {
                if (link.StudentId == stId) sibSet.Add(link.SiblingStudentId);
                else if (link.SiblingStudentId == stId) sibSet.Add(link.StudentId);
            }

            if (studentById.TryGetValue(stId, out var stObj))
            {
                var p10 = NormalizePhone10Digits(stObj.ParentWhatsAppPhone);
                if (p10.Length == 10 && byNormPhone.TryGetValue(p10, out var samePhoneList))
                {
                    foreach (var sp in samePhoneList)
                    {
                        if (sp.Id != stId) sibSet.Add(sp.Id);
                    }
                }
            }

            siblingIdsByStudent[stId] = sibSet;
            foreach (var sid in sibSet) allSiblingIds.Add(sid);
        }

        var sibDueQuery = _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId &&
                        allSiblingIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0);
        if (dueFrom.HasValue)
            sibDueQuery = sibDueQuery.Where(i => i.DueDate >= dueFrom.Value);
        if (dueTo.HasValue)
            sibDueQuery = sibDueQuery.Where(i => i.DueDate <= dueTo.Value);

        var duesBySibling = allSiblingIds.Count > 0
            ? await sibDueQuery
                .GroupBy(i => i.StudentId)
                .Select(g => new { StudentId = g.Key, Due = g.Sum(x => x.TotalAmount - x.PaidAmount) })
                .ToDictionaryAsync(x => x.StudentId, x => x.Due)
            : new Dictionary<Guid, decimal>();

        foreach (var stId in targetStudentIds)
        {
            if (!siblingIdsByStudent.TryGetValue(stId, out var sibIds) || sibIds.Count == 0)
            {
                result[stId] = new List<SiblingFeeSummaryDto>();
                continue;
            }

            result[stId] = sibIds
                .Where(sid => studentById.ContainsKey(sid))
                .Select(sid =>
                {
                    var sib = studentById[sid];
                    duesBySibling.TryGetValue(sid, out var balDue);
                    return new SiblingFeeSummaryDto(
                        sib.Id,
                        sib.StudentName,
                        sib.RollNumber,
                        sib.ClassName,
                        sib.SectionName,
                        sib.BatchName,
                        balDue,
                        0m
                    );
                })
                .OrderBy(x => x.StudentName)
                .ToList();
        }

        return result;
    }

    private async Task<bool> AutoSettleStudentAdvanceFifoAsync(Guid studentId)
    {
        var trackedStudent = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == studentId);
        if (trackedStudent == null || trackedStudent.AdvanceBalance <= 0) return false;

        var unpaidInvoices = await _dbContext.FeeInvoices
            .Include(i => i.Items)
            .Where(i => i.StudentId == studentId &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0)
            .OrderBy(i => i.DueDate)
            .ThenBy(i => i.CreatedAt)
            .ToListAsync();

        if (unpaidInvoices.Count == 0) return false;

        var latestAdvPayment = await _dbContext.FeePayments
            .AsNoTracking()
            .Include(p => p.Invoice)
            .Where(p => !p.IsReversed && p.AdvanceDepositAmount > 0 && p.Invoice != null && p.Invoice.StudentId == studentId)
            .OrderByDescending(p => p.PaymentDate)
            .FirstOrDefaultAsync();

        string srcReceipt = latestAdvPayment?.ReceiptNumber ?? "ADVANCE-WALLET";
        PaymentMode srcMode = latestAdvPayment?.Mode ?? PaymentMode.Cash;

        bool modified = false;
        foreach (var inv in unpaidInvoices)
        {
            if (trackedStudent.AdvanceBalance <= 0) break;
            decimal due = inv.TotalAmount - inv.PaidAmount;
            if (due <= 0) continue;

            decimal apply = Math.Min(trackedStudent.AdvanceBalance, due);
            trackedStudent.AdvanceBalance -= apply;
            inv.PaidAmount += apply;
            inv.AdvanceAdjustedAmount += apply;
            if (string.IsNullOrWhiteSpace(inv.AdvanceAdjustedFromReceipt))
            {
                inv.AdvanceAdjustedFromReceipt = srcReceipt;
            }
            inv.Status = inv.PaidAmount >= inv.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

            if (inv.Items != null && inv.Items.Count > 0)
            {
                decimal remItem = apply;
                foreach (var it in inv.Items.Where(x => x.Amount > 0))
                {
                    if (remItem <= 0) break;
                    decimal itDue = it.Amount - it.PaidAmount;
                    if (itDue <= 0) continue;
                    decimal alloc = Math.Min(remItem, itDue);
                    it.PaidAmount += alloc;
                    remItem -= alloc;
                }
            }

            _dbContext.FeePayments.Add(new FeePayment
            {
                TenantId = trackedStudent.TenantId,
                BranchId = inv.BranchId ?? trackedStudent.BranchId,
                InvoiceId = inv.Id,
                ReceiptNumber = $"ADV-{DateTime.UtcNow:yyyyMMddHHmmss}-{Random.Shared.Next(100, 999)}",
                AmountPaid = apply,
                AdvanceDepositAmount = 0m,
                IsAdvanceAdjustment = true,
                Mode = srcMode,
                TransactionRef = srcReceipt,
                Remarks = $"Advance Paid (FIFO Auto-Adjusted from Receipt #{srcReceipt})",
                PaymentDate = DateTime.UtcNow
            });
            modified = true;
        }

        if (modified)
        {
            await _dbContext.SaveChangesAsync();
        }
        return modified;
    }

    [HttpGet("student-fee-card/{studentId}")]
    public async Task<ActionResult<StudentFeeCardDto>> GetStudentFeeCard(Guid studentId, [FromQuery] int? sessionStartYear)
    {
        await AutoSettleStudentAdvanceFifoAsync(studentId);

        var student = await _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Branch)
            .Include(s => s.Batch)
                .ThenInclude(b => b!.Branch)
            .FirstOrDefaultAsync(s => s.Id == studentId);

        if (student == null) return NotFound("Student not found");

        var card = await BuildFeeCardForStudentAsync(student, sessionStartYear);
        return Ok(card);
    }

    [HttpGet("student-fee-cards-by-class")]
    public async Task<ActionResult<List<StudentFeeCardDto>>> GetStudentFeeCardsByClass(
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId,
        [FromQuery] int? sessionStartYear)
    {
        var query = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Branch)
            .Include(s => s.Batch)
                .ThenInclude(b => b!.Branch)
            .Where(s => s.IsActive != false);

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value);
        }
        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            query = query.Where(s => s.SectionId == sectionId.Value);
        }
        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId.Value);
        }

        var students = await query
            .OrderBy(s => !string.IsNullOrEmpty(s.CoachingRollNumber) && batchId.HasValue ? s.CoachingRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();
        var cards = new List<StudentFeeCardDto>();
        foreach (var s in students)
        {
            cards.Add(await BuildFeeCardForStudentAsync(s, sessionStartYear));
        }
        return Ok(cards);
    }

    private class MonthInvoiceAllocation
    {
        public FeeInvoice Invoice { get; set; } = null!;
        public FeePayment? Payment { get; set; }
        public decimal GrossPayable { get; set; }
        public decimal MonthConcession { get; set; }
        public decimal Payable { get; set; }
        public decimal Paid { get; set; }
        public decimal Balance { get; set; }
        public string Status { get; set; } = "Due";
        public decimal OneTimeCharges { get; set; }
        public string? OneTimeChargesNote { get; set; }
        public string Remarks { get; set; } = "";
        public int MonthIndexInCycle { get; set; }
        public int TotalCycleMonths { get; set; }
        public string? BillingCycleTag { get; set; }
    }

    private async Task<StudentFeeCardDto> BuildFeeCardForStudentAsync(Student student, int? sessionStartYear)
    {
        var now = DateTime.UtcNow;
        int startYear = sessionStartYear ?? (now.Month >= 4 ? now.Year : now.Year - 1);
        string sessionName = $"{startYear}-{startYear + 1}";

        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == student.TenantId);
        var branchName = student.Branch?.Name ?? student.Batch?.Branch?.Name;

        var invoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
                .ThenInclude(it => it.FeeHead)
            .Where(i => i.StudentId == student.Id && i.Status != InvoiceStatus.Cancelled)
            .ToListAsync();

        var invoiceIds = invoices.Select(i => i.Id).ToList();

        var payments = await _dbContext.FeePayments
            .AsNoTracking()
            .Where(p => invoiceIds.Contains(p.InvoiceId))
            .OrderByDescending(p => p.PaymentDate)
            .ToListAsync();

        var monthsList = new List<FeeCardMonthEntryDto>();
        decimal schoolMonthlyRate = 0m;
        decimal coachingMonthlyRate = 0m;
        decimal transportMonthlyRate = 0m;
        decimal hostelMonthlyRate = 0m;
        decimal libraryMonthlyRate = 0m;

        var nowIstSummary = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata")).Date;
        var summaryOverrideMap = (await _dbContext.StudentFeeOverrides
            .AsNoTracking()
            .Include(o => o.FeeHead)
            .Where(o => o.TenantId == student.TenantId &&
                        o.StudentId == student.Id &&
                        o.Status == "Active" &&
                        o.ApplicableFrom <= nowIstSummary &&
                        (o.ApplicableTo == null || o.ApplicableTo >= nowIstSummary))
            .ToListAsync())
            .GroupBy(o => o.FeeHeadId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.UpdatedAt ?? x.CreatedAt).First());

        if (student.IsSchoolStudent && student.ClassId.HasValue)
        {
            var schoolMonthlyRows = await _dbContext.ClassFeeStructures
                .AsNoTracking()
                .Include(c => c.FeeHead)
                .Where(c => c.ClassId == student.ClassId.Value && c.IsActive)
                .Where(c => c.FeeHead != null &&
                            c.FeeHead.Frequency == "Monthly" &&
                            c.FeeHead.Category != "OneTime")
                .ToListAsync();
            schoolMonthlyRate = schoolMonthlyRows.Sum(c =>
                summaryOverrideMap.TryGetValue(c.FeeHeadId, out var ov) ? ov.CustomAmount : c.Amount);
            var schoolRowIds = schoolMonthlyRows.Select(c => c.FeeHeadId).ToHashSet();
            schoolMonthlyRate += summaryOverrideMap.Values
                .Where(o => o.CustomAmount > 0 && o.FeeHead != null &&
                            !schoolRowIds.Contains(o.FeeHeadId) &&
                            string.Equals(o.FeeHead.Frequency, "Monthly", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(o.FeeHead.ApplicableTo, "Coaching", StringComparison.OrdinalIgnoreCase) &&
                            o.FeeHead.Code != "HOSTEL" && o.FeeHead.Code != "MESS" && o.FeeHead.Code != "TRANS" && o.FeeHead.Code != "LIB" && o.FeeHead.Code != "ATTN_FINE")
                .Sum(o => o.CustomAmount);
        }

        if (student.IsCoachingStudent && student.BatchId.HasValue)
        {
            coachingMonthlyRate = student.Batch?.StandardMonthlyFee ?? 0m;
            if (coachingMonthlyRate == 0m)
            {
                var coachMonthlyRows = await _dbContext.ClassFeeStructures
                    .AsNoTracking()
                    .Include(c => c.FeeHead)
                    .Where(c => c.BatchId == student.BatchId.Value && c.IsActive)
                    .Where(c => c.FeeHead != null &&
                                c.FeeHead.Frequency == "Monthly" &&
                                c.FeeHead.Category != "OneTime")
                    .ToListAsync();
                coachingMonthlyRate = coachMonthlyRows.Sum(c =>
                    summaryOverrideMap.TryGetValue(c.FeeHeadId, out var ov) ? ov.CustomAmount : c.Amount);
            }
        }

        var facilityOverrideByCode = summaryOverrideMap.Values
            .Where(o => o.CustomAmount > 0m && o.FeeHead != null && !string.IsNullOrWhiteSpace(o.FeeHead.Code))
            .GroupBy(o => o.FeeHead!.Code!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().CustomAmount, StringComparer.OrdinalIgnoreCase);

        if (student.IsTransportStudent)
        {
            var transAlloc = student.TransportAllocationId.HasValue
                ? await _dbContext.TransportAllocations
                    .AsNoTracking()
                    .Include(t => t.Stop)
                    .FirstOrDefaultAsync(t => t.Id == student.TransportAllocationId.Value && t.Status == "Active")
                : null;
            transAlloc ??= await _dbContext.TransportAllocations
                .AsNoTracking()
                .Include(t => t.Stop)
                .Where(t => t.StudentId == student.Id && t.Status == "Active")
                .OrderByDescending(t => t.CreatedAt)
                .FirstOrDefaultAsync();
            if (transAlloc != null && !transAlloc.IsFreeAllocation)
            {
                decimal effectiveFare = (transAlloc.Stop != null && transAlloc.Stop.MonthlyFare > 0)
                    ? transAlloc.Stop.MonthlyFare
                    : transAlloc.MonthlyFare;
                if (effectiveFare > 0)
                {
                    transportMonthlyRate = facilityOverrideByCode.TryGetValue("TRANS", out var customTrans)
                        ? customTrans
                        : effectiveFare;
                }
            }
        }

        if (student.IsHostelStudent)
        {
            var hostelAlloc = await _dbContext.HostelAllocations
                .AsNoTracking()
                .FirstOrDefaultAsync(a => a.StudentId == student.Id && a.Status == "Active");
            if (hostelAlloc != null)
            {
                decimal rentPart = hostelAlloc.MonthlyRent > 0m
                    ? (facilityOverrideByCode.TryGetValue("HOSTEL", out var customHostel) ? customHostel : hostelAlloc.MonthlyRent)
                    : 0m;
                decimal messPart = (hostelAlloc.IsMessIncluded && hostelAlloc.MonthlyMessFee > 0m)
                    ? (facilityOverrideByCode.TryGetValue("MESS", out var customMess) ? customMess : hostelAlloc.MonthlyMessFee)
                    : 0m;
                hostelMonthlyRate = rentPart + messPart;
            }
        }

        if (student.IsLibraryMember && student.MonthlyLibraryFee > 0)
        {
            libraryMonthlyRate = facilityOverrideByCode.TryGetValue("LIB", out var customLib)
                ? customLib
                : student.MonthlyLibraryFee;
        }

        decimal monthlyFeeRate = schoolMonthlyRate + coachingMonthlyRate + transportMonthlyRate + hostelMonthlyRate + libraryMonthlyRate;

        var monthlyItemsList = new List<string>();
        if (schoolMonthlyRate > 0) monthlyItemsList.Add($"School Tuition Fee: ₹{schoolMonthlyRate:N0}");
        if (coachingMonthlyRate > 0) monthlyItemsList.Add($"Coaching Fee: ₹{coachingMonthlyRate:N0}");
        if (transportMonthlyRate > 0) monthlyItemsList.Add($"Transport Fee: ₹{transportMonthlyRate:N0}");
        if (hostelMonthlyRate > 0) monthlyItemsList.Add($"Hostel / Accommodation Fee: ₹{hostelMonthlyRate:N0}");
        if (libraryMonthlyRate > 0) monthlyItemsList.Add($"Library Fee: ₹{libraryMonthlyRate:N0}");
        string? monthlyBreakdownNote = monthlyItemsList.Any()
            ? string.Join("\n", monthlyItemsList.Select((item, idx) => $"{idx + 1}. {item}"))
            : null;

        // Automated Sibling Discount & Concession Detection for Recurring Monthly Fees
        var sessionStart = new DateTime(startYear, 4, 1);
        var sessionEnd = new DateTime(startYear + 1, 3, 31);

        var studentSib = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(s => s.DiscountPercent > 0 && s.StudentId == student.Id)
            .OrderByDescending(s => s.DiscountPercent)
            .FirstOrDefaultAsync();

        var activeConcession = await _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Where(c => c.TenantId == student.TenantId &&
                        c.StudentId == student.Id &&
                        c.Status == "Active" &&
                        c.ApplicableFrom <= sessionEnd &&
                        (c.ApplicableTo == null || c.ApplicableTo >= sessionStart))
            .OrderByDescending(c => c.DiscountValue)
            .FirstOrDefaultAsync();

        decimal grossMonthlyFeeRate = monthlyFeeRate;
        decimal academicMonthlyRate = schoolMonthlyRate + coachingMonthlyRate;
        decimal academicConcessionBase = academicMonthlyRate > 0 ? academicMonthlyRate : grossMonthlyFeeRate;
        decimal recurringMonthlyConcession = 0m;

        if (studentSib != null && studentSib.DiscountPercent > 0)
        {
            // Sibling discount applies strictly to Academic Base Fee (School + Coaching), matching GenerateMonthlyInvoices
            recurringMonthlyConcession = Math.Round(academicConcessionBase * (studentSib.DiscountPercent / 100m), 2);
        }
        else if (activeConcession != null)
        {
            if (activeConcession.DiscountMode == "Percentage")
            {
                var targetBase = activeConcession.FeeHeadId == null ? academicConcessionBase : grossMonthlyFeeRate;
                recurringMonthlyConcession = Math.Round(targetBase * (activeConcession.DiscountValue / 100m), 2);
            }
            else
            {
                recurringMonthlyConcession = Math.Min(grossMonthlyFeeRate, activeConcession.DiscountValue);
            }
        }

        decimal netMonthlyFeeRate = Math.Max(0m, grossMonthlyFeeRate - recurringMonthlyConcession);

        DateTime joinRefDate = student.JoiningDate != default 
            ? student.JoiningDate 
            : new DateTime(startYear, 4, 1);

        // Dynamic Admission Cutoff Rule from AutomationSettings
        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == student.TenantId);
        int cutoffDay = autoSettings?.AdmissionCutoffDay ?? 20;
        string rolloverPolicy = autoSettings?.AdmissionRolloverPolicy ?? "NextMonthFull";

        // If admission takes place after cutoff day (e.g. Day 21-31), and no invoice was intentionally billed for that joining month,
        // the remaining days are treated as orientation/grace period, and regular monthly billing starts from the 1st of the next month.
        bool hasInvoiceInJoiningMonth = invoices.Any(iv => iv.DueDate.Year == joinRefDate.Year && iv.DueDate.Month == joinRefDate.Month);
        DateTime studentEnrollmentStart;
        if (joinRefDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull" && !hasInvoiceInJoiningMonth)
        {
            studentEnrollmentStart = new DateTime(joinRefDate.Year, joinRefDate.Month, 1).AddMonths(1);
        }
        else
        {
            studentEnrollmentStart = new DateTime(joinRefDate.Year, joinRefDate.Month, 1);
        }

        var currentMonthStart = new DateTime(now.Year, now.Month, 1);

        // Multi-Month Invoicing Distribution Engine:
        // Seamlessly maps Monthly, Quarterly (3m), Half-Yearly (6m), and Yearly (12m) invoices across their
        // covered passbook months. Places one-time charges (Registration/Admission/Kit) in the first month,
        // distributes recurring tuition evenly, and prevents skipping middle months or double-counting totals.
        var invoiceAllocationsByMonth = new Dictionary<(int Year, int Month), List<MonthInvoiceAllocation>>();

        foreach (var inv in invoices.OrderBy(iv => iv.DueDate).ThenBy(iv => iv.CreatedAt))
        {
            int invStartYear = inv.DueDate.Year;
            int invStartMonth = inv.DueDate.Month;
            int cycleMonths = 1;

            if (!string.IsNullOrEmpty(inv.InvoiceNumber))
            {
                var match = System.Text.RegularExpressions.Regex.Match(
                    inv.InvoiceNumber,
                    @"^INV-(?:HOSTEL-)?(\d{4})(\d{2})([QHY])?-",
                    System.Text.RegularExpressions.RegexOptions.IgnoreCase);

                if (match.Success)
                {
                    invStartYear = int.Parse(match.Groups[1].Value);
                    invStartMonth = int.Parse(match.Groups[2].Value);
                    string code = match.Groups[3].Value.ToUpperInvariant();
                    cycleMonths = code switch
                    {
                        "Q" => 3,
                        "H" => 6,
                        "Y" => 12,
                        _ => 1
                    };
                }
            }

            if (cycleMonths == 1 && !string.IsNullOrEmpty(inv.Title))
            {
                if (inv.Title.Contains("Quarterly", StringComparison.OrdinalIgnoreCase) || inv.Title.Contains("3 Mos", StringComparison.OrdinalIgnoreCase))
                    cycleMonths = 3;
                else if (inv.Title.Contains("Half-Yearly", StringComparison.OrdinalIgnoreCase) || inv.Title.Contains("6 Mos", StringComparison.OrdinalIgnoreCase))
                    cycleMonths = 6;
                else if (inv.Title.Contains("Yearly", StringComparison.OrdinalIgnoreCase) || inv.Title.Contains("Annual", StringComparison.OrdinalIgnoreCase))
                    cycleMonths = 12;
            }

            bool IsRecurringMonthlyHead(FeeInvoiceItem it)
            {
                if (it.FeeHead != null)
                {
                    if (it.FeeHead.Frequency == "Monthly" || it.FeeHead.Frequency == "Quarterly")
                    {
                        return it.FeeHead.Category != "OneTime" && it.FeeHead.Category != "Admission" && it.FeeHead.Category != "Supplies";
                    }
                    return false;
                }
                if (!string.IsNullOrEmpty(it.HeadName))
                {
                    var name = it.HeadName;
                    if (name.Contains("Tuition", StringComparison.OrdinalIgnoreCase) ||
                        name.Contains("Transport", StringComparison.OrdinalIgnoreCase) ||
                        name.Contains("Hostel", StringComparison.OrdinalIgnoreCase) ||
                        name.Contains("Mess", StringComparison.OrdinalIgnoreCase) ||
                        name.Contains("Library", StringComparison.OrdinalIgnoreCase) ||
                        name.Contains("Coaching Fee", StringComparison.OrdinalIgnoreCase))
                    {
                        return true;
                    }
                }
                return false;
            }

            var otItems = inv.Items?.Where(it => it.Amount > 0 && !IsRecurringMonthlyHead(it)).ToList() ?? new List<FeeInvoiceItem>();

            decimal totalOneTime = otItems.Sum(it => it.Amount);
            string? oneTimeNote = inv.Items != null && inv.Items.Any()
                ? string.Join("\n", inv.Items
                    .Where(it => it.Amount > 0)
                    .OrderByDescending(it => IsRecurringMonthlyHead(it))
                    .ThenBy(it => it.HeadName)
                    .Select((it, idx) => $"{idx + 1}. {it.HeadName}: ₹{it.Amount:N0}"))
                : (otItems.Any() ? string.Join("\n", otItems.Select((it, idx) => $"{idx + 1}. {it.HeadName}: ₹{it.Amount:N0}")) : null);

            decimal invConcession = inv.Items?.Where(it => it.Amount < 0).Sum(it => -it.Amount) ?? 0m;
            decimal totalInvoicePayable = inv.TotalAmount;
            decimal totalInvoicePaid = inv.PaidAmount;

            // Recurring amount is total invoice minus one-time heads
            decimal totalRecurring = Math.Max(0m, totalInvoicePayable - totalOneTime);
            decimal baseMonthlyRecurring = cycleMonths > 0 ? Math.Round(totalRecurring / cycleMonths, 2) : totalRecurring;
            decimal lastMonthlyRecurring = cycleMonths > 1 ? (totalRecurring - (baseMonthlyRecurring * (cycleMonths - 1))) : baseMonthlyRecurring;

            decimal baseMonthlyConcession = cycleMonths > 0 ? Math.Round(invConcession / cycleMonths, 2) : invConcession;
            decimal lastMonthlyConcession = cycleMonths > 1 ? (invConcession - (baseMonthlyConcession * (cycleMonths - 1))) : baseMonthlyConcession;

            var pmt = payments.FirstOrDefault(p => p.InvoiceId == inv.Id);
            decimal remainingPaidToDistribute = totalInvoicePaid;

            DateTime cycleStart = new DateTime(invStartYear, invStartMonth, 1);
            string cycleLabel = cycleMonths switch
            {
                3 => "Quarterly",
                6 => "Half-Yearly",
                12 => "Yearly",
                _ => "Monthly"
            };

            for (int m = 1; m <= cycleMonths; m++)
            {
                DateTime coveredMonthDate = cycleStart.AddMonths(m - 1);
                var key = (coveredMonthDate.Year, coveredMonthDate.Month);

                decimal monthlyRecurring = (m == cycleMonths) ? lastMonthlyRecurring : baseMonthlyRecurring;
                decimal monthlyConcession = (m == cycleMonths) ? lastMonthlyConcession : baseMonthlyConcession;

                // Month 1 carries the one-time charges; subsequent months carry only recurring monthly fee
                decimal monthOneTime = (m == 1) ? totalOneTime : 0m;
                string? monthOneTimeNote = (m == 1) ? oneTimeNote : null;

                decimal monthGrossPayable = monthlyRecurring + monthOneTime + monthlyConcession;
                decimal monthPayable = monthlyRecurring + monthOneTime;

                // Distribute payments FIFO across the cycle months
                decimal monthPaid = Math.Min(monthPayable, remainingPaidToDistribute);
                remainingPaidToDistribute = Math.Max(0m, remainingPaidToDistribute - monthPaid);
                decimal monthBalance = Math.Max(0m, monthPayable - monthPaid);

                string monthStatus;
                if (monthPaid >= monthPayable && monthPayable > 0)
                    monthStatus = "Paid";
                else if (monthPaid > 0 && monthPaid < monthPayable)
                    monthStatus = "PartiallyPaid";
                else if (inv.DueDate < now && monthPaid == 0)
                    monthStatus = "Overdue";
                else if (monthPaid == 0)
                    monthStatus = "Due";
                else
                    monthStatus = inv.Status.ToString();

                if (!string.IsNullOrWhiteSpace(inv.CancellationReason) && inv.CancellationReason.Contains("[BALANCE WAIVED & SETTLED]"))
                {
                    monthStatus = "Settled";
                }

                string monthRemarks;
                if (!string.IsNullOrWhiteSpace(inv.CancellationReason))
                {
                    monthRemarks = inv.CancellationReason;
                }
                else if (m == 1 && monthOneTime > 0)
                {
                    monthRemarks = cycleMonths > 1
                        ? $"Mo ₹{monthlyRecurring:N0} + One-Time: ₹{monthOneTime:N0} ({monthOneTimeNote}) [{cycleLabel}]"
                        : $"Monthly: ₹{monthlyRecurring:N0} + One-Time: ₹{monthOneTime:N0} ({monthOneTimeNote})";
                }
                else if (cycleMonths > 1)
                {
                    monthRemarks = $"Covered under {cycleLabel} Invoice ({inv.InvoiceNumber})";
                }
                else if (!string.IsNullOrWhiteSpace(pmt?.Remarks))
                {
                    monthRemarks = pmt.Remarks;
                }
                else
                {
                    monthRemarks = inv.Title;
                }

                if (!invoiceAllocationsByMonth.ContainsKey(key))
                {
                    invoiceAllocationsByMonth[key] = new List<MonthInvoiceAllocation>();
                }

                invoiceAllocationsByMonth[key].Add(new MonthInvoiceAllocation
                {
                    Invoice = inv,
                    Payment = pmt,
                    GrossPayable = monthGrossPayable,
                    MonthConcession = monthlyConcession,
                    Payable = monthPayable,
                    Paid = monthPaid,
                    Balance = monthBalance,
                    Status = monthStatus,
                    OneTimeCharges = monthOneTime,
                    OneTimeChargesNote = monthOneTimeNote,
                    Remarks = monthRemarks,
                    MonthIndexInCycle = m,
                    TotalCycleMonths = cycleMonths,
                    BillingCycleTag = cycleMonths > 1 ? cycleLabel : null
                });
            }
        }

        decimal remainingAdvanceForPassbook = student.AdvanceBalance;
        var latestAdvForPassbook = student.AdvanceBalance > 0
            ? payments.FirstOrDefault(p => !p.IsReversed && p.AdvanceDepositAmount > 0)
            : null;

        for (int i = 1; i <= 12; i++)
        {
            int calMonth = i <= 9 ? i + 3 : i - 9;
            int calYear = i <= 9 ? startYear : startYear + 1;
            var monthDate = new DateTime(calYear, calMonth, 1);
            string monthName = monthDate.ToString("MMMM yyyy");
            string monthShort = monthDate.ToString("MMM yyyy");

            var key = (calYear, calMonth);
            if (invoiceAllocationsByMonth.TryGetValue(key, out var allocations) && allocations.Count > 0)
            {
                decimal grossPayable = allocations.Sum(a => a.GrossPayable);
                decimal monthConcession = allocations.Sum(a => a.MonthConcession);
                decimal payable = allocations.Sum(a => a.Payable);
                decimal paid = allocations.Sum(a => a.Paid);
                decimal balance = allocations.Sum(a => a.Balance);
                decimal oneTimeCharges = allocations.Sum(a => a.OneTimeCharges);
                string? oneTimeChargesNote = string.Join("\n", allocations.Where(a => !string.IsNullOrEmpty(a.OneTimeChargesNote)).Select(a => a.OneTimeChargesNote));
                if (string.IsNullOrWhiteSpace(oneTimeChargesNote))
                {
                    oneTimeChargesNote = monthlyBreakdownNote;
                }

                string status;
                if (balance <= 0 && payable > 0) status = "Paid";
                else if (paid > 0 && balance > 0) status = "PartiallyPaid";
                else if (allocations.Any(a => a.Status == "Settled")) status = "Settled";
                else if (allocations.Any(a => a.Status == "Overdue")) status = "Overdue";
                else status = "Due";

                string invoiceNumber = string.Join(", ", allocations.Select(a => a.Invoice.InvoiceNumber).Distinct());
                string? receiptNumber = string.Join(", ", allocations.Where(a => a.Paid > 0 && a.Payment != null && !string.IsNullOrEmpty(a.Payment.ReceiptNumber)).Select(a => a.Payment!.ReceiptNumber).Distinct());
                if (string.IsNullOrWhiteSpace(receiptNumber)) receiptNumber = null;

                DateTime? paymentDate = allocations.Where(a => a.Paid > 0 && a.Payment != null).OrderByDescending(a => a.Payment!.PaymentDate).FirstOrDefault()?.Payment?.PaymentDate;
                var paymentObj = allocations.FirstOrDefault(a => a.Paid > 0 && a.Payment != null)?.Payment;
                string? paymentMode = paymentObj == null ? null : FormatPaymentMode(paymentObj.Mode);
                string remarks = string.Join(" | ", allocations.Select(a => a.Remarks).Distinct());
                string? billingCycleTag = allocations.FirstOrDefault(a => !string.IsNullOrEmpty(a.BillingCycleTag))?.BillingCycleTag;

                monthsList.Add(new FeeCardMonthEntryDto(
                    i,
                    monthName,
                    monthShort,
                    calMonth,
                    calYear,
                    status,
                    grossPayable,
                    monthConcession,
                    payable,
                    paid,
                    balance,
                    invoiceNumber,
                    receiptNumber,
                    paymentDate.HasValue ? DateTime.SpecifyKind(paymentDate.Value, DateTimeKind.Utc) : null,
                    paymentMode,
                    remarks,
                    oneTimeCharges,
                    oneTimeChargesNote,
                    billingCycleTag
                ));
            }
            else if (monthDate < studentEnrollmentStart)
            {
                // Month prior to student admission — no fees applicable for pre-admission period
                monthsList.Add(new FeeCardMonthEntryDto(
                    i,
                    monthName,
                    monthShort,
                    calMonth,
                    calYear,
                    "N/A",
                    0m,
                    0m,
                    0m,
                    0m,
                    0m,
                    null,
                    null,
                    null,
                    null,
                    "Pre-Admission (पूर्व नामांकन)"
                ));
            }
            else
            {
                bool isFuture = monthDate > currentMonthStart;
                decimal advAppliedToMonth = 0m;
                if (remainingAdvanceForPassbook > 0 && netMonthlyFeeRate > 0)
                {
                    advAppliedToMonth = Math.Min(remainingAdvanceForPassbook, netMonthlyFeeRate);
                    remainingAdvanceForPassbook -= advAppliedToMonth;
                }

                string status;
                decimal balanceDue;
                string? monthAdvRemarks = null;
                string? monthAdvReceipt = null;
                DateTime? monthAdvDate = null;
                string? monthAdvMode = null;

                if (advAppliedToMonth > 0)
                {
                    status = advAppliedToMonth >= netMonthlyFeeRate ? "Paid" : "PartiallyPaid";
                    balanceDue = Math.Max(0m, netMonthlyFeeRate - advAppliedToMonth);
                    monthAdvReceipt = latestAdvForPassbook?.ReceiptNumber;
                    monthAdvDate = latestAdvForPassbook != null ? DateTime.SpecifyKind(latestAdvForPassbook.PaymentDate, DateTimeKind.Utc) : null;
                    monthAdvMode = latestAdvForPassbook != null ? FormatPaymentMode(latestAdvForPassbook.Mode) : "Advance";
                    monthAdvRemarks = $"Advance Paid (FIFO Credit: ₹{advAppliedToMonth:N0})" + (!string.IsNullOrWhiteSpace(monthAdvReceipt) ? $" [Ref: #{monthAdvReceipt}]" : "");
                }
                else
                {
                    status = isFuture ? "Upcoming" : "Due";
                    balanceDue = isFuture ? 0m : netMonthlyFeeRate;
                }

                monthsList.Add(new FeeCardMonthEntryDto(
                    i,
                    monthName,
                    monthShort,
                    calMonth,
                    calYear,
                    status,
                    grossMonthlyFeeRate,
                    recurringMonthlyConcession,
                    netMonthlyFeeRate,
                    advAppliedToMonth,
                    balanceDue,
                    null,
                    monthAdvReceipt,
                    monthAdvDate,
                    monthAdvMode,
                    monthAdvRemarks,
                    0m,
                    monthlyBreakdownNote
                ));
            }
        }

        decimal totalAnnualFee = monthsList.Sum(m => m.AmountPayable);
        decimal totalConcession = monthsList.Sum(m => m.ConcessionAmount);
        decimal totalPaid = monthsList.Sum(m => m.AmountPaid);
        decimal totalBalanceDue = monthsList.Sum(m => m.BalanceDue);

        decimal pendingLibFine = await _dbContext.LibraryCirculations
            .Where(c => c.StudentId == student.Id && c.FineStatus == "Pending")
            .SumAsync(c => c.FineAmount);

        decimal totalOneTimeFee = monthsList.Sum(m => m.OneTimeCharges);

        return new StudentFeeCardDto(
            student.Id,
            student.StudentName,
            student.AdmissionNumber,
            student.RollNumber,
            student.Class?.Name,
            student.Section?.Name,
            student.Batch?.Name,
            student.Gender,
            student.JoiningDate,
            student.ParentName,
            student.MotherName,
            student.ParentWhatsAppPhone,
            student.EmergencyContactPhone,
            student.Address,
            student.ProfilePhoto,
            netMonthlyFeeRate > 0 ? netMonthlyFeeRate : grossMonthlyFeeRate,
            sessionName,
            tenant?.Name ?? "Institute Management ERP",
            tenant?.Address ?? "",
            tenant?.ContactPhone,
            null,
            tenant?.ProfilePhoto,
            branchName,
            monthsList,
            totalAnnualFee,
            totalConcession,
            totalPaid,
            totalBalanceDue,
            pendingLibFine,
            student.SchoolRollNumber,
            student.CoachingRollNumber,
            student.IsSchoolStudent,
            student.IsCoachingStudent,
            totalOneTimeFee,
            student.CoachingJoiningDate,
            student.IsSuspended,
            student.SuspensionReason,
            student.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(student.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
            student.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(student.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null,
            student.SuspensionRemarks,
            student.PauseFeesDuringSuspension
        );
    }

    private static string FormatPaymentMode(PaymentMode mode)
    {
        return (int)mode switch
        {
            0 => "Cash",
            1 => "UPI",
            2 => "Bank Transfer",
            3 => "Cheque",
            4 => "Card",
            5 => "Net Banking",
            _ => mode.ToString() == "0" ? "Cash" : mode.ToString()
        };
    }

    [HttpGet("student/{studentId:guid}/library-dues")]
    public async Task<ActionResult<StudentLibraryDuesDto>> GetStudentLibraryDues(Guid studentId)
    {
        var now = DateTime.UtcNow;

        // 1. Pending fines from already-returned books
        var returnedPendingList = await _dbContext.LibraryCirculations
            .AsNoTracking()
            .Include(c => c.BookCopy)
                .ThenInclude(bc => bc!.Book)
            .Where(c => c.StudentId == studentId && c.FineStatus == "Pending" && c.FineAmount > 0)
            .OrderBy(c => c.DueDate)
            .ToListAsync();

        var pendingItems = returnedPendingList.Select(c => new StudentPendingFineItemDto(
            c.Id,
            c.BookCopy?.AccessionNumber ?? "N/A",
            c.BookCopy?.Book?.Title ?? "Book",
            c.OverdueDays,
            c.FineAmount,
            c.DueDate,
            c.ReturnDate
        )).ToList();

        // 2. Active borrowed books that have passed due date (Unreturned Overdue Books)
        var activeOverdueList = await _dbContext.LibraryCirculations
            .AsNoTracking()
            .Include(c => c.BookCopy)
                .ThenInclude(bc => bc!.Book)
            .Where(c => c.StudentId == studentId
                     && (c.Status == "Issued" || c.Status == "Overdue")
                     && c.DueDate.Date < now.Date
                     && c.FineStatus != "Paid")
            .OrderBy(c => c.DueDate)
            .ToListAsync();

        foreach (var active in activeOverdueList)
        {
            int overdueDays = (int)(now.Date - active.DueDate.Date).TotalDays;
            decimal finePerDay = active.FinePerDay > 0 ? active.FinePerDay : 2.0m;
            decimal calculatedFine = overdueDays * finePerDay;

            pendingItems.Add(new StudentPendingFineItemDto(
                active.Id,
                active.BookCopy?.AccessionNumber ?? "N/A",
                active.BookCopy?.Book?.Title ?? "Book",
                overdueDays,
                calculatedFine,
                active.DueDate,
                null // Still with student
            ));
        }

        var totalPendingFine = pendingItems.Sum(x => x.FineAmount);

        return Ok(new StudentLibraryDuesDto(
            studentId,
            totalPendingFine,
            pendingItems.Count,
            pendingItems,
            activeOverdueList.Count
        ));
    }

    private static (DateTime? FromUtc, DateTime? ToUtc, string? CutoffLabel) ResolveDueDateWindow(
        string? dueFrom,
        string? dueTo,
        bool tillCurrentMonth)
    {
        DateTime? fromUtc = null;
        DateTime? toUtc = null;
        string? cutoffLabel = null;

        if (!string.IsNullOrWhiteSpace(dueFrom) && DateTime.TryParseExact(
            dueFrom.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out var parsedFrom))
        {
            fromUtc = new DateTime(parsedFrom.Year, parsedFrom.Month, parsedFrom.Day, 0, 0, 0, DateTimeKind.Utc).AddHours(-5.5);
        }

        if (!string.IsNullOrWhiteSpace(dueTo) && DateTime.TryParseExact(
            dueTo.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.None, out var parsedTo))
        {
            toUtc = new DateTime(parsedTo.Year, parsedTo.Month, parsedTo.Day, 18, 29, 59, 999, DateTimeKind.Utc);
            cutoffLabel = parsedTo.ToString("dd MMM yyyy");
        }
        else if (tillCurrentMonth)
        {
            var nowIst = DateTime.UtcNow.AddHours(5.5);
            var lastDay = DateTime.DaysInMonth(nowIst.Year, nowIst.Month);
            toUtc = new DateTime(nowIst.Year, nowIst.Month, lastDay, 18, 29, 59, 999, DateTimeKind.Utc);
            cutoffLabel = new DateTime(nowIst.Year, nowIst.Month, 1).ToString("MMM yyyy");
        }

        return (fromUtc, toUtc, cutoffLabel);
    }

    [HttpGet("student/{studentId:guid}/sibling-dues")]
    public async Task<ActionResult<List<SiblingPendingDueDto>>> GetStudentSiblingDues(
        Guid studentId,
        [FromQuery] string? dueFrom = null,
        [FromQuery] string? dueTo = null,
        [FromQuery] bool tillCurrentMonth = false)
    {
        var primaryStudent = await _dbContext.Students.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == studentId && s.TenantId == _currentUser.TenantId);
        if (primaryStudent == null) return Ok(new List<SiblingPendingDueDto>());

        // 1. Explicit StudentSiblings links
        var siblingLinks = await _dbContext.StudentSiblings.AsNoTracking()
            .Where(l => l.TenantId == _currentUser.TenantId && (l.StudentId == studentId || l.SiblingStudentId == studentId))
            .ToListAsync();

        var explicitSiblingIds = siblingLinks
            .Select(l => l.StudentId == studentId ? l.SiblingStudentId : l.StudentId)
            .Distinct()
            .ToHashSet();

        // 2. Also match active siblings sharing the same 10-digit ParentWhatsAppPhone
        var cleanPhone = (primaryStudent.ParentWhatsAppPhone ?? "").Trim().Replace(" ", "").Replace("-", "");
        var withPrefix = !string.IsNullOrEmpty(cleanPhone) ? (cleanPhone.StartsWith("+91") ? cleanPhone : "+91" + cleanPhone) : "";
        var withoutPrefix = !string.IsNullOrEmpty(cleanPhone) ? (cleanPhone.StartsWith("+91") ? cleanPhone.Substring(3) : cleanPhone) : "";

        var siblings = await _dbContext.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == _currentUser.TenantId && s.Id != studentId && s.IsActive &&
                        (explicitSiblingIds.Contains(s.Id) ||
                         (withoutPrefix.Length == 10 &&
                          (s.ParentWhatsAppPhone == cleanPhone ||
                           s.ParentWhatsAppPhone == withPrefix ||
                           s.ParentWhatsAppPhone == withoutPrefix))))
            .OrderBy(s => s.JoiningDate)
            .ToListAsync();

        if (!siblings.Any()) return Ok(new List<SiblingPendingDueDto>());

        var sibIds = siblings.Select(s => s.Id).ToList();
        var (effectiveDueFrom, effectiveDueTo, _) = ResolveDueDateWindow(dueFrom, dueTo, tillCurrentMonth);

        // Fetch all discount links owned by these siblings
        var allSibDiscounts = await _dbContext.StudentSiblings.AsNoTracking()
            .Where(l => l.TenantId == _currentUser.TenantId && (sibIds.Contains(l.StudentId) || sibIds.Contains(l.SiblingStudentId)))
            .ToListAsync();

        // Fetch session ledger totals (respecting optional due range cutoff so Grand Total matches Demand Bill)
        var ledgerQuery = _dbContext.FeeInvoices.AsNoTracking()
            .Where(i => sibIds.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled);
        if (effectiveDueFrom.HasValue)
            ledgerQuery = ledgerQuery.Where(i => i.DueDate >= effectiveDueFrom.Value);
        if (effectiveDueTo.HasValue)
            ledgerQuery = ledgerQuery.Where(i => i.DueDate <= effectiveDueTo.Value);

        var ledgerTotalsByStudent = await ledgerQuery
            .GroupBy(i => i.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                TotalCharged = g.Sum(x => x.TotalAmount),
                TotalPaid = g.Sum(x => x.PaidAmount)
            })
            .ToDictionaryAsync(x => x.StudentId);

        // Fetch unpaid/partial invoices for all siblings in a single query
        var unpaidQuery = _dbContext.FeeInvoices.AsNoTracking()
            .Include(i => i.Items)
            .Where(i => sibIds.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount);
        if (effectiveDueFrom.HasValue)
            unpaidQuery = unpaidQuery.Where(i => i.DueDate >= effectiveDueFrom.Value);
        if (effectiveDueTo.HasValue)
            unpaidQuery = unpaidQuery.Where(i => i.DueDate <= effectiveDueTo.Value);

        var unpaidInvoices = await unpaidQuery
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        var invoicesByStudent = unpaidInvoices
            .GroupBy(i => i.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var result = new List<SiblingPendingDueDto>();
        foreach (var sib in siblings)
        {
            if (!invoicesByStudent.TryGetValue(sib.Id, out var sibInvs) || !sibInvs.Any())
                continue;

            var ownDiscountLink = allSibDiscounts
                .Where(l => l.StudentId == sib.Id)
                .OrderByDescending(l => l.DiscountPercent)
                .FirstOrDefault();
            var anyLink = ownDiscountLink ?? allSibDiscounts.FirstOrDefault(l => l.SiblingStudentId == sib.Id);

            var dueItems = sibInvs.Select(i => new FeeDueSlipItemDto(
                i.Id,
                i.InvoiceNumber,
                i.Title,
                i.DueDate,
                i.TotalAmount,
                i.PaidAmount,
                i.TotalAmount - i.PaidAmount,
                i.Items.Select(it => new FeeInvoiceItemDto(it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey)).ToList(),
                i.AdvanceAdjustedAmount,
                i.AdvanceAdjustedFromReceipt,
                i.ConcessionAmount,
                i.ConcessionReason
            )).ToList();

            var totalDue = dueItems.Sum(d => d.DueAmount);
            if (totalDue <= 0) continue;

            ledgerTotalsByStudent.TryGetValue(sib.Id, out var sibLedger);
            var totalCharged = sibLedger?.TotalCharged ?? dueItems.Sum(d => d.TotalAmount);
            var totalPaid = sibLedger?.TotalPaid ?? dueItems.Sum(d => d.PaidAmount);

            result.Add(new SiblingPendingDueDto(
                sib.Id,
                sib.StudentName,
                sib.SchoolRollNumber ?? sib.RollNumber,
                sib.AdmissionNumber,
                sib.Class?.Name,
                sib.Section?.Name,
                sib.Batch?.Name,
                anyLink?.Relationship ?? (sib.Gender?.StartsWith("F", StringComparison.OrdinalIgnoreCase) == true ? "Sister" : "Brother"),
                ownDiscountLink?.DiscountPercent ?? 0m,
                totalDue,
                dueItems,
                sib.ParentName,
                sib.ParentWhatsAppPhone,
                totalCharged,
                totalPaid
            ));
        }

        return Ok(result);
    }

    [HttpPost("collect-fifo")]
    public async Task<ActionResult<FeePaymentReceiptDto>> CollectFeeFifo([FromBody] CollectFifoFeeDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<ActionResult<FeePaymentReceiptDto>>(async () =>
        {
            var now = DateTime.UtcNow;
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var student = await _dbContext.Students
                .Include(s => s.Branch)
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                    .ThenInclude(b => b!.Branch)
                .FirstOrDefaultAsync(s => s.Id == dto.StudentId);

            if (student == null) return NotFound("Student not found");

            // Fetch unpaid/partial invoices chronologically (FIFO by DueDate) — skip Cancelled
            var unpaidInvoices = await _dbContext.FeeInvoices
                .Include(i => i.Items)
                .Where(i => i.StudentId == dto.StudentId
                         && i.Status != InvoiceStatus.Paid
                         && i.Status != InvoiceStatus.Cancelled)
                .OrderBy(i => i.DueDate)
                .ToListAsync();

            if (dto.ItemPayments != null && dto.ItemPayments.Count > 0)
            {
                var selectedItemIds = dto.ItemPayments.Select(p => p.ItemId).ToHashSet();
                unpaidInvoices = unpaidInvoices
                    .OrderByDescending(i => i.Items != null && i.Items.Any(it => selectedItemIds.Contains(it.Id)))
                    .ThenBy(i => i.DueDate)
                    .ToList();
            }

            // Check student's pending library fines (Both returned pending & active unreturned overdue)
            var pendingLibCirculations = await _dbContext.LibraryCirculations
                .Include(c => c.BookCopy)
                    .ThenInclude(bc => bc!.Book)
                .Where(c => c.StudentId == dto.StudentId
                         && (
                             (c.FineStatus == "Pending" && c.FineAmount > 0) ||
                             ((c.Status == "Issued" || c.Status == "Overdue") && c.DueDate.Date < now.Date && c.FineStatus != "Paid")
                         ))
                .OrderBy(c => c.DueDate)
                .ToListAsync();

            List<LibraryCirculation> selectedCirculations = new();
            decimal libraryFineToCollect = 0;

            if (dto.IncludeLibraryFine && pendingLibCirculations.Count > 0)
            {
                if (dto.LibraryCirculationIds != null && dto.LibraryCirculationIds.Count > 0)
                {
                    selectedCirculations = pendingLibCirculations
                        .Where(c => dto.LibraryCirculationIds.Contains(c.Id))
                        .ToList();
                }
                else
                {
                    selectedCirculations = pendingLibCirculations;
                }

                foreach (var circ in selectedCirculations)
                {
                    if (circ.Status == "Issued" || circ.Status == "Overdue")
                    {
                        int overdueDays = (int)(now.Date - circ.DueDate.Date).TotalDays;
                        decimal finePerDay = circ.FinePerDay > 0 ? circ.FinePerDay : 2.0m;
                        circ.OverdueDays = overdueDays;
                        circ.FineAmount = overdueDays * finePerDay;
                    }
                }

                libraryFineToCollect = selectedCirculations.Sum(c => c.FineAmount);
            }

            if (unpaidInvoices.Count == 0 && libraryFineToCollect == 0 && dto.AmountPaid <= 0)
            {
                return BadRequest(new { message = "This student has zero outstanding due fees or library fines!" });
            }

            decimal totalAmountPaid = dto.AmountPaid;
            decimal finePaidNow = 0;
            decimal tuitionToAllocate = totalAmountPaid;

            if (libraryFineToCollect > 0)
            {
                finePaidNow = Math.Min(totalAmountPaid, libraryFineToCollect);
                tuitionToAllocate = totalAmountPaid - finePaidNow;
            }

            var receiptNo = "REC-" + DateTime.UtcNow.ToString("yyyyMMddHHmmss");
            FeePayment? lastPayment = null;
            decimal tuitionAllocatedTotal = 0;
            var allocatedInvoicesList = new List<(FeeInvoice Invoice, decimal AllocatedAmount)>();

            // Build tender breakdown queue (single tender by default; multi-mode Split Payments when provided)
            decimal sibTotalForSplit = dto.SiblingPayments?
                .Where(sp => sp.StudentId != Guid.Empty && sp.StudentId != dto.StudentId && sp.AmountPaid > 0)
                .Sum(sp => sp.AmountPaid) ?? 0m;
            decimal grandExpectedForSplit = totalAmountPaid + sibTotalForSplit;

            var validSplitInputs = dto.SplitPayments?
                .Where(sp => sp.Amount > 0)
                .ToList() ?? new List<SplitPaymentPartDto>();

            var tenderQueue = new List<(PaymentMode Mode, decimal Remaining, string? TxRef)>();
            string? splitModeSummary = null;
            if (validSplitInputs.Count > 1)
            {
                decimal splitSum = Math.Round(validSplitInputs.Sum(sp => sp.Amount), 2);
                if (Math.Abs(splitSum - Math.Round(grandExpectedForSplit, 2)) > 0.50m)
                {
                    return BadRequest(new { message = $"Split payment amounts total (₹{splitSum:N2}) must match total collected amount (₹{grandExpectedForSplit:N2})." });
                }
                foreach (var sp in validSplitInputs)
                {
                    tenderQueue.Add((sp.Mode, sp.Amount, !string.IsNullOrWhiteSpace(sp.TransactionRef) ? sp.TransactionRef.Trim() : dto.TransactionRef));
                }
                splitModeSummary = "Split: " + string.Join(" + ", validSplitInputs.Select(sp =>
                    $"{(sp.Mode == PaymentMode.Cash ? "Cash" : sp.Mode == PaymentMode.UPI ? "UPI" : sp.Mode == PaymentMode.BankTransfer ? "Bank" : "Cheque")} ₹{sp.Amount:N0}"));
            }
            else if (validSplitInputs.Count == 1)
            {
                tenderQueue.Add((validSplitInputs[0].Mode, grandExpectedForSplit, !string.IsNullOrWhiteSpace(validSplitInputs[0].TransactionRef) ? validSplitInputs[0].TransactionRef!.Trim() : dto.TransactionRef));
            }
            else
            {
                tenderQueue.Add((dto.Mode, grandExpectedForSplit, dto.TransactionRef));
            }

            if (finePaidNow > 0)
            {
                // Deduct library fine from tender queue first so remaining matches FeePayment rows
                decimal remFineConsume = finePaidNow;
                for (int tIdx = 0; tIdx < tenderQueue.Count && remFineConsume > 0; tIdx++)
                {
                    var t = tenderQueue[tIdx];
                    if (t.Remaining <= 0) continue;
                    decimal take = Math.Min(t.Remaining, remFineConsume);
                    tenderQueue[tIdx] = (t.Mode, t.Remaining - take, t.TxRef);
                    remFineConsume -= take;
                }
            }

            List<FeePayment> EmitSplitPaymentsForInvoice(Guid? pBranchId, Guid pInvoiceId, decimal totalRowAmount, string? pRemarks, decimal advPart = 0m)
            {
                var emitted = new List<FeePayment>();
                if (totalRowAmount <= 0) return emitted;
                decimal remToConsume = totalRowAmount;
                for (int tIdx = 0; tIdx < tenderQueue.Count && remToConsume > 0; tIdx++)
                {
                    var t = tenderQueue[tIdx];
                    if (t.Remaining <= 0) continue;
                    decimal take = Math.Min(t.Remaining, remToConsume);
                    tenderQueue[tIdx] = (t.Mode, t.Remaining - take, t.TxRef);
                    remToConsume -= take;

                    bool isLastSlice = remToConsume <= 0.001m;
                    var p = new FeePayment
                    {
                        TenantId = _currentUser.TenantId,
                        BranchId = pBranchId,
                        InvoiceId = pInvoiceId,
                        ReceiptNumber = receiptNo,
                        AmountPaid = take,
                        AdvanceDepositAmount = isLastSlice ? advPart : 0m,
                        IsAdvanceAdjustment = false,
                        Mode = t.Mode,
                        TransactionRef = t.TxRef,
                        Remarks = pRemarks,
                        ChequeNumber = t.Mode == PaymentMode.Cheque ? (!string.IsNullOrWhiteSpace(dto.ChequeNumber) ? dto.ChequeNumber.Trim() : t.TxRef) : null,
                        ChequeBankName = t.Mode == PaymentMode.Cheque && !string.IsNullOrWhiteSpace(dto.ChequeBankName) ? dto.ChequeBankName.Trim() : null,
                        ChequeStatus = t.Mode == PaymentMode.Cheque ? "Pending" : null,
                        PaymentDate = DateTime.UtcNow
                    };
                    _dbContext.FeePayments.Add(p);
                    emitted.Add(p);
                }
                if (remToConsume > 0.01m)
                {
                    var p = new FeePayment
                    {
                        TenantId = _currentUser.TenantId,
                        BranchId = pBranchId,
                        InvoiceId = pInvoiceId,
                        ReceiptNumber = receiptNo,
                        AmountPaid = remToConsume,
                        AdvanceDepositAmount = advPart,
                        IsAdvanceAdjustment = false,
                        Mode = dto.Mode,
                        TransactionRef = dto.TransactionRef,
                        Remarks = pRemarks,
                        ChequeNumber = dto.Mode == PaymentMode.Cheque ? (!string.IsNullOrWhiteSpace(dto.ChequeNumber) ? dto.ChequeNumber.Trim() : dto.TransactionRef) : null,
                        ChequeBankName = dto.Mode == PaymentMode.Cheque && !string.IsNullOrWhiteSpace(dto.ChequeBankName) ? dto.ChequeBankName.Trim() : null,
                        ChequeStatus = dto.Mode == PaymentMode.Cheque ? "Pending" : null,
                        PaymentDate = DateTime.UtcNow
                    };
                    _dbContext.FeePayments.Add(p);
                    emitted.Add(p);
                }
                return emitted;
            }

            if (tuitionToAllocate > 0 && unpaidInvoices.Count > 0)
            {
                decimal remainingTuition = tuitionToAllocate;
                foreach (var inv in unpaidInvoices)
                {
                    if (remainingTuition <= 0) break;

                    decimal invoiceDue = inv.TotalAmount - inv.PaidAmount;
                    decimal allocateForThisInv = Math.Min(remainingTuition, invoiceDue);
                    if (allocateForThisInv <= 0) continue;

                    inv.PaidAmount += allocateForThisInv;
                    tuitionAllocatedTotal += allocateForThisInv;
                    if (inv.PaidAmount >= inv.TotalAmount)
                    {
                        inv.Status = InvoiceStatus.Paid;
                    }
                    else
                    {
                        inv.Status = InvoiceStatus.Partial;
                    }

                    // Update invoice items' PaidAmount as well
                    if (inv.Items != null && inv.Items.Count > 0)
                    {
                        var itemPaymentDict = (dto.ItemPayments != null && dto.ItemPayments.Count > 0)
                            ? dto.ItemPayments.ToDictionary(p => p.ItemId, p => p.Amount)
                            : null;

                        if (itemPaymentDict != null && inv.Items.Any(it => itemPaymentDict.ContainsKey(it.Id)))
                        {
                            foreach (var it in inv.Items)
                            {
                                if (itemPaymentDict.TryGetValue(it.Id, out var itPaidAmt) && itPaidAmt > 0)
                                {
                                    it.PaidAmount += itPaidAmt;
                                }
                            }
                        }
                        else
                        {
                            decimal itemRemaining = allocateForThisInv;
                            foreach (var it in inv.Items)
                            {
                                if (itemRemaining <= 0) break;
                                decimal itemDue = it.Amount - it.PaidAmount;
                                if (itemDue <= 0) continue;
                                decimal itemAlloc = Math.Min(itemRemaining, itemDue);
                                it.PaidAmount += itemAlloc;
                                itemRemaining -= itemAlloc;
                            }
                        }
                    }

                    remainingTuition -= allocateForThisInv;
                    allocatedInvoicesList.Add((inv, allocateForThisInv));

                    var emittedRows = EmitSplitPaymentsForInvoice(
                        inv.BranchId ?? student.BranchId ?? _currentUser.BranchId,
                        inv.Id,
                        allocateForThisInv,
                        dto.Remarks);
                    if (emittedRows.Count > 0) lastPayment = emittedRows.Last();
                }
            }

            decimal advanceDepositNow = Math.Max(0m, tuitionToAllocate - tuitionAllocatedTotal);
            if (advanceDepositNow > 0)
            {
                student.AdvanceBalance += advanceDepositNow;
                if (lastPayment != null)
                {
                    string advNote = $"Includes Advance Paid ₹{advanceDepositNow:N2} (FIFO Carry-Forward)";
                    string advRemarks = string.IsNullOrWhiteSpace(lastPayment.Remarks)
                        ? advNote
                        : (lastPayment.Remarks.Contains("Advance", StringComparison.OrdinalIgnoreCase) ? lastPayment.Remarks : $"{lastPayment.Remarks} | {advNote}");

                    var remainingTenderTotal = tenderQueue.Sum(t => t.Remaining);
                    var advRows = remainingTenderTotal >= advanceDepositNow - 0.5m
                        ? EmitSplitPaymentsForInvoice(lastPayment.BranchId, lastPayment.InvoiceId, advanceDepositNow, advRemarks, advanceDepositNow)
                        : new List<FeePayment>();

                    if (advRows.Count > 0)
                    {
                        lastPayment = advRows.Last();
                    }
                    else
                    {
                        lastPayment.AmountPaid += advanceDepositNow;
                        lastPayment.AdvanceDepositAmount += advanceDepositNow;
                        lastPayment.Remarks = advRemarks;
                    }
                }
                else
                {
                    // Student had zero unpaid invoices and made a pure Advance Fee deposit
                    var (_, currentCutoffUtc, _) = ResolveDueDateWindow(null, null, true);
                    var latestInv = await _dbContext.FeeInvoices
                        .Where(i => i.StudentId == student.Id && i.Status != InvoiceStatus.Cancelled && (!currentCutoffUtc.HasValue || i.DueDate <= currentCutoffUtc.Value))
                        .OrderByDescending(i => i.DueDate)
                        .FirstOrDefaultAsync()
                        ?? await _dbContext.FeeInvoices
                            .Where(i => i.StudentId == student.Id && i.Status != InvoiceStatus.Cancelled)
                            .OrderBy(i => i.DueDate)
                            .FirstOrDefaultAsync();

                    if (latestInv == null)
                    {
                        latestInv = new FeeInvoice
                        {
                            TenantId = _currentUser.TenantId,
                            BranchId = student.BranchId ?? _currentUser.BranchId,
                            StudentId = student.Id,
                            ClassId = student.ClassId,
                            ClassName = student.Class?.Name,
                            SectionId = student.SectionId,
                            SectionName = student.Section?.Name,
                            InvoiceNumber = $"INV-ADV-{DateTime.UtcNow:yyyyMMdd}-{new Random().Next(100, 999)}",
                            Title = $"{DateTime.UtcNow:MMMM yyyy} Advance Fee Wallet",
                            InvoiceCategory = student.IsSchoolStudent && student.IsCoachingStudent ? "Integrated" : (student.IsSchoolStudent ? "School" : "Coaching"),
                            TotalAmount = 0m,
                            PaidAmount = 0m,
                            DueDate = DateTime.UtcNow,
                            Status = InvoiceStatus.Paid,
                            CreatedAt = DateTime.UtcNow,
                            CreatedByName = _currentUser.Username ?? "System"
                        };
                        _dbContext.FeeInvoices.Add(latestInv);
                        await _dbContext.SaveChangesAsync();
                    }

                    var advRemarksText = !string.IsNullOrWhiteSpace(dto.Remarks) ? dto.Remarks : $"Advance Fee Deposit ₹{advanceDepositNow:N2} (Auto-adjusts in next month's bill via FIFO)";
                    var advEmitted = EmitSplitPaymentsForInvoice(
                        latestInv.BranchId ?? student.BranchId ?? _currentUser.BranchId,
                        latestInv.Id,
                        advanceDepositNow,
                        advRemarksText,
                        advanceDepositNow);
                    if (advEmitted.Count > 0) lastPayment = advEmitted.Last();
                }
            }

            // ── Optional Counter Settlement Waiver / One-Time Discount (Full & Final — No Dues) ──
            // Keeps FeePayments strictly equal to actual cash/UPI collected (Day Book & P&L 100% tally),
            // while recording the waived balance on FeeInvoice.ConcessionAmount & marking invoice Paid.
            decimal totalWaivedPrimary = 0m;
            decimal remainingWaiverBudget = (dto.WaiverAmount.HasValue && dto.WaiverAmount.Value > 0)
                ? dto.WaiverAmount.Value
                : (dto.WaiveRemainingBalance ? decimal.MaxValue : 0m);

            if (remainingWaiverBudget > 0 && unpaidInvoices.Count > 0)
            {
                var cleanWaiverReason = !string.IsNullOrWhiteSpace(dto.WaiverReason)
                    ? dto.WaiverReason.Trim()
                    : "Counter Settlement Discount";
                var waivedBy = _currentUser.Username ?? "Staff";

                foreach (var inv in unpaidInvoices)
                {
                    if (remainingWaiverBudget <= 0) break;
                    decimal remainingInvDue = inv.TotalAmount - inv.PaidAmount;
                    if (remainingInvDue <= 0) continue;

                    decimal waiveNow = Math.Min(remainingInvDue, remainingWaiverBudget);
                    inv.ConcessionAmount += waiveNow;
                    var note = $"Counter Adjustment/Waiver (₹{waiveNow:N0} by {waivedBy}): {cleanWaiverReason}";
                    inv.ConcessionReason = string.IsNullOrWhiteSpace(inv.ConcessionReason)
                        ? note
                        : $"{inv.ConcessionReason}; {note}";

                    if (inv.Items != null && inv.Items.Count > 0)
                    {
                        decimal itemWaiveLeft = waiveNow;
                        foreach (var it in inv.Items)
                        {
                            if (itemWaiveLeft <= 0) break;
                            decimal itemDue = it.Amount - it.PaidAmount;
                            if (itemDue > 0)
                            {
                                decimal deduct = Math.Min(itemDue, itemWaiveLeft);
                                it.Amount -= deduct;
                                itemWaiveLeft -= deduct;
                            }
                        }
                    }

                    inv.TotalAmount = Math.Max(inv.PaidAmount, inv.TotalAmount - waiveNow);
                    if (inv.TotalAmount <= inv.PaidAmount)
                    {
                        inv.Status = InvoiceStatus.Paid;
                    }
                    else if (inv.PaidAmount > 0)
                    {
                        inv.Status = InvoiceStatus.Partial;
                    }

                    if (remainingWaiverBudget != decimal.MaxValue)
                        remainingWaiverBudget -= waiveNow;
                    totalWaivedPrimary += waiveNow;
                }

                if (totalWaivedPrimary > 0 && lastPayment != null)
                {
                    var waiverTag = $"Counter Adjustment/Waiver: ₹{totalWaivedPrimary:N2} ({cleanWaiverReason})";
                    lastPayment.Remarks = string.IsNullOrWhiteSpace(lastPayment.Remarks)
                        ? waiverTag
                        : $"{lastPayment.Remarks} | {waiverTag}";
                }
            }

            if (finePaidNow > 0)
            {
                foreach (var circ in selectedCirculations)
                {
                    circ.FineStatus = "Paid";
                    circ.FinePaymentReceiptNumber = receiptNo;
                    circ.FinePaidAt = DateTime.UtcNow;
                }
            }

            // ── Combined Family / Sibling Fee Collection (Same Transaction & Shared Receipt Number) ──
            var validSiblingPayments = dto.SiblingPayments?
                .Where(sp => sp.StudentId != Guid.Empty && sp.StudentId != dto.StudentId && sp.AmountPaid > 0)
                .ToList() ?? new List<SiblingFeeCollectionItemDto>();

            var siblingAllocatedRecords = new List<(Student Sibling, decimal AmountPaid, List<(FeeInvoice Invoice, decimal AllocatedAmount)> AllocatedInvoices, Dictionary<Guid, decimal>? ItemPaymentDict, decimal AdvanceDeposited)>();

            foreach (var sibReq in validSiblingPayments)
            {
                var sibStudent = await _dbContext.Students
                    .Include(s => s.Branch)
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Include(s => s.Batch)
                        .ThenInclude(b => b!.Branch)
                    .FirstOrDefaultAsync(s => s.Id == sibReq.StudentId && s.TenantId == _currentUser.TenantId);
                if (sibStudent == null) continue;

                var sibUnpaidInvoices = await _dbContext.FeeInvoices
                    .Include(i => i.Items)
                    .Where(i => i.StudentId == sibStudent.Id
                             && i.Status != InvoiceStatus.Paid
                             && i.Status != InvoiceStatus.Cancelled)
                    .OrderBy(i => i.DueDate)
                    .ToListAsync();

                var sibItemDict = (sibReq.ItemPayments != null && sibReq.ItemPayments.Count > 0)
                    ? sibReq.ItemPayments.GroupBy(p => p.ItemId).ToDictionary(g => g.Key, g => g.Sum(x => x.Amount))
                    : null;

                if (sibItemDict != null && sibItemDict.Count > 0)
                {
                    sibUnpaidInvoices = sibUnpaidInvoices
                        .OrderByDescending(i => i.Items != null && i.Items.Any(it => sibItemDict.ContainsKey(it.Id)))
                        .ThenBy(i => i.DueDate)
                        .ToList();
                }

                decimal sibRemaining = sibReq.AmountPaid;
                decimal sibAllocatedTotal = 0m;
                var sibAllocInvs = new List<(FeeInvoice Invoice, decimal AllocatedAmount)>();
                FeePayment? sibLastPayment = null;

                foreach (var sibInv in sibUnpaidInvoices)
                {
                    if (sibRemaining <= 0) break;
                    decimal sibInvDue = sibInv.TotalAmount - sibInv.PaidAmount;
                    decimal sibAlloc = Math.Min(sibRemaining, sibInvDue);
                    if (sibAlloc <= 0) continue;

                    sibInv.PaidAmount += sibAlloc;
                    sibAllocatedTotal += sibAlloc;
                    sibInv.Status = sibInv.PaidAmount >= sibInv.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

                    if (sibInv.Items != null && sibInv.Items.Count > 0)
                    {
                        if (sibItemDict != null && sibInv.Items.Any(it => sibItemDict.ContainsKey(it.Id)))
                        {
                            foreach (var it in sibInv.Items)
                            {
                                if (sibItemDict.TryGetValue(it.Id, out var itPaidAmt) && itPaidAmt > 0)
                                {
                                    it.PaidAmount += itPaidAmt;
                                }
                            }
                        }
                        else
                        {
                            decimal itemRem = sibAlloc;
                            foreach (var it in sibInv.Items)
                            {
                                if (itemRem <= 0) break;
                                decimal itemDue = it.Amount - it.PaidAmount;
                                if (itemDue <= 0) continue;
                                decimal itemAlloc = Math.Min(itemRem, itemDue);
                                it.PaidAmount += itemAlloc;
                                itemRem -= itemAlloc;
                            }
                        }
                    }

                    sibRemaining -= sibAlloc;
                    sibAllocInvs.Add((sibInv, sibAlloc));

                    var sibRows = EmitSplitPaymentsForInvoice(
                        sibInv.BranchId ?? sibStudent.BranchId ?? _currentUser.BranchId,
                        sibInv.Id,
                        sibAlloc,
                        string.IsNullOrWhiteSpace(dto.Remarks) ? $"Combined Family Fee Payment ({sibStudent.StudentName})" : dto.Remarks);
                    if (sibRows.Count > 0)
                    {
                        sibLastPayment = sibRows.Last();
                        lastPayment ??= sibLastPayment;
                    }
                }

                decimal sibAdvNow = Math.Max(0m, sibReq.AmountPaid - sibAllocatedTotal);
                if (sibAdvNow > 0 && sibLastPayment != null)
                {
                    sibStudent.AdvanceBalance += sibAdvNow;
                    sibLastPayment.AmountPaid += sibAdvNow;
                    sibLastPayment.AdvanceDepositAmount = sibAdvNow;
                }

                if (remainingWaiverBudget > 0 && sibUnpaidInvoices.Count > 0)
                {
                    var cleanWaiverReason = !string.IsNullOrWhiteSpace(dto.WaiverReason)
                        ? dto.WaiverReason.Trim()
                        : "Counter Settlement Discount";
                    var waivedBy = _currentUser.Username ?? "Staff";
                    decimal sibWaivedTotal = 0m;

                    foreach (var sibInv in sibUnpaidInvoices)
                    {
                        if (remainingWaiverBudget <= 0) break;
                        decimal remSibDue = sibInv.TotalAmount - sibInv.PaidAmount;
                        if (remSibDue <= 0) continue;

                        decimal waiveNow = Math.Min(remSibDue, remainingWaiverBudget);
                        sibInv.ConcessionAmount += waiveNow;
                        var note = $"Counter Adjustment/Waiver (₹{waiveNow:N0} by {waivedBy}): {cleanWaiverReason}";
                        sibInv.ConcessionReason = string.IsNullOrWhiteSpace(sibInv.ConcessionReason)
                            ? note
                            : $"{sibInv.ConcessionReason}; {note}";

                        if (sibInv.Items != null && sibInv.Items.Count > 0)
                        {
                            decimal itemWaiveLeft = waiveNow;
                            foreach (var it in sibInv.Items)
                            {
                                if (itemWaiveLeft <= 0) break;
                                decimal itemDue = it.Amount - it.PaidAmount;
                                if (itemDue > 0)
                                {
                                    decimal deduct = Math.Min(itemDue, itemWaiveLeft);
                                    it.Amount -= deduct;
                                    itemWaiveLeft -= deduct;
                                }
                            }
                        }

                        sibInv.TotalAmount = Math.Max(sibInv.PaidAmount, sibInv.TotalAmount - waiveNow);
                        if (sibInv.TotalAmount <= sibInv.PaidAmount)
                            sibInv.Status = InvoiceStatus.Paid;
                        else if (sibInv.PaidAmount > 0)
                            sibInv.Status = InvoiceStatus.Partial;

                        if (remainingWaiverBudget != decimal.MaxValue)
                            remainingWaiverBudget -= waiveNow;
                        sibWaivedTotal += waiveNow;
                    }

                    if (sibWaivedTotal > 0 && sibLastPayment != null)
                    {
                        var waiverTag = $"Settlement Waiver: ₹{sibWaivedTotal:N2} ({cleanWaiverReason})";
                        sibLastPayment.Remarks = string.IsNullOrWhiteSpace(sibLastPayment.Remarks)
                            ? waiverTag
                            : $"{sibLastPayment.Remarks} | {waiverTag}";
                    }
                }

                siblingAllocatedRecords.Add((sibStudent, sibReq.AmountPaid, sibAllocInvs, sibItemDict, sibAdvNow));
            }

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            // Calculate remaining total outstanding balance — exclude Cancelled invoices & respect active period cutoff (unless this payment settled an invoice beyond cutoff)
            var (reqFromUtc, reqToUtc, _) = ResolveDueDateWindow(dto.DueFrom, dto.DueTo, dto.TillCurrentMonth);
            var maxPaidDueDate = allocatedInvoicesList.Select(x => x.Invoice.DueDate).DefaultIfEmpty(DateTime.MinValue).Max();
            var receiptEffectiveToUtc = (reqToUtc.HasValue && maxPaidDueDate > reqToUtc.Value) ? (DateTime?)null : reqToUtc;

            var remDueQuery = _dbContext.FeeInvoices
                .Where(i => i.StudentId == dto.StudentId && i.Status != InvoiceStatus.Cancelled);
            if (reqFromUtc.HasValue) remDueQuery = remDueQuery.Where(i => i.DueDate >= reqFromUtc.Value);
            if (receiptEffectiveToUtc.HasValue) remDueQuery = remDueQuery.Where(i => i.DueDate <= receiptEffectiveToUtc.Value);

            var totalOutstandingDue = await remDueQuery
                .SumAsync(i => i.TotalAmount - i.PaidAmount);

            var remainingPendingLibFine = await _dbContext.LibraryCirculations
                .Where(c => c.StudentId == dto.StudentId && c.FineStatus == "Pending")
                .SumAsync(c => c.FineAmount);

            var arrearsQuery = _dbContext.FeeInvoices
                .AsNoTracking()
                .Where(i => i.StudentId == dto.StudentId 
                         && i.Status != InvoiceStatus.Paid 
                         && i.Status != InvoiceStatus.Cancelled
                         && (i.TotalAmount - i.PaidAmount) > 0);
            if (reqFromUtc.HasValue) arrearsQuery = arrearsQuery.Where(i => i.DueDate >= reqFromUtc.Value);
            if (receiptEffectiveToUtc.HasValue) arrearsQuery = arrearsQuery.Where(i => i.DueDate <= receiptEffectiveToUtc.Value);

            var pendingArrearsInvoices = await arrearsQuery
                .OrderBy(i => i.DueDate)
                .ToListAsync();

            var pendingArrears = pendingArrearsInvoices
                .Select(i => new FeeReceiptArrearDto(
                    i.DueDate.ToString("MMMM yyyy"),
                    i.InvoiceNumber,
                    i.Title ?? "Fee Bill",
                    i.TotalAmount - i.PaidAmount
                ))
                .ToList();

            decimal totalDemandBeforePayment = (dto.AmountPaid - advanceDepositNow) + totalOutstandingDue;

            // Construct Line Items for Receipt with actual Fee Heads
            var lineItems = new List<FeeReceiptLineItemDto>();
            if (tuitionAllocatedTotal > 0)
            {
                var itemPaymentDict = dto.ItemPayments != null && dto.ItemPayments.Count > 0
                    ? dto.ItemPayments.ToDictionary(p => p.ItemId, p => p.Amount)
                    : null;

                foreach (var (inv, allocAmt) in allocatedInvoicesList.OrderBy(x => x.Item1.DueDate).ThenBy(x => x.Item1.InvoiceNumber))
                {
                    if (inv.Items != null && inv.Items.Count > 0)
                    {
                        if (itemPaymentDict != null && inv.Items.Any(it => itemPaymentDict.ContainsKey(it.Id)))
                        {
                            foreach (var it in inv.Items)
                            {
                                if (itemPaymentDict.TryGetValue(it.Id, out var itPaidAmt) && itPaidAmt > 0)
                                {
                                    lineItems.Add(new FeeReceiptLineItemDto(
                                        lineItems.Count + 1,
                                        it.HeadName,
                                        FormatReceiptItemSubtitle(it.HeadName, inv.Title, it.Description),
                                        inv.InvoiceNumber,
                                        itPaidAmt
                                    ));
                                }
                            }
                        }
                        else
                        {
                            decimal remainingInvAlloc = allocAmt;
                            var itemsList = inv.Items.Where(it => it.Amount > 0).ToList();
                            decimal totalPositiveAmt = itemsList.Sum(it => it.Amount);
                            for (int idx = 0; idx < itemsList.Count; idx++)
                            {
                                var it = itemsList[idx];
                                decimal itShare;
                                if (idx == itemsList.Count - 1)
                                {
                                    itShare = remainingInvAlloc;
                                }
                                else
                                {
                                    itShare = totalPositiveAmt > 0
                                        ? Math.Round(allocAmt * (it.Amount / totalPositiveAmt), 2)
                                        : it.Amount;
                                    if (itShare > remainingInvAlloc) itShare = remainingInvAlloc;
                                }
                                remainingInvAlloc -= itShare;

                                if (itShare > 0)
                                {
                                    lineItems.Add(new FeeReceiptLineItemDto(
                                        lineItems.Count + 1,
                                        it.HeadName,
                                        FormatReceiptItemSubtitle(it.HeadName, inv.Title, it.Description),
                                        inv.InvoiceNumber,
                                        itShare
                                    ));
                                }
                            }
                        }
                    }
                    else
                    {
                        lineItems.Add(new FeeReceiptLineItemDto(
                            lineItems.Count + 1,
                            inv.Title ?? "Tuition & Coaching Fee Settlement",
                            dto.Remarks ?? "Standard Tuition Fee installment",
                            inv.InvoiceNumber,
                            allocAmt
                        ));
                    }
                }
            }

            string? libraryFineParticulars = null;
            if (finePaidNow > 0)
            {
                var bookTitles = string.Join(", ", selectedCirculations.Select(c => c.BookCopy?.Book?.Title ?? c.BookCopy?.AccessionNumber ?? "Book"));
                var refAcc = string.Join(", ", selectedCirculations.Select(c => c.BookCopy?.AccessionNumber ?? "ACC"));
                libraryFineParticulars = $"Late Return Fine ({bookTitles})";
                lineItems.Add(new FeeReceiptLineItemDto(
                    lineItems.Count + 1,
                    "Library Overdue Fine Settlement",
                    libraryFineParticulars,
                    refAcc,
                    finePaidNow
                ));
            }

            if (advanceDepositNow > 0)
            {
                lineItems.Add(new FeeReceiptLineItemDto(
                    lineItems.Count + 1,
                    "Advance Fee Paid (Carried Forward)",
                    "Excess Advance Credit — Auto-Adjusts in Next Month's Fee Bill (FIFO)",
                    receiptNo,
                    advanceDepositNow
                ));
            }

            var autoSettings = await _dbContext.AutomationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
            bool isWhatsAppReceiptActive = autoSettings?.WhatsAppFeeReceiptsEnabled ?? true;

            if (dto.SendWhatsAppReceipt && isWhatsAppReceiptActive && student != null)
            {
                var receiptUrl = await BuildTenantReceiptUrlAsync(_currentUser.TenantId, receiptNo);
                var waStudentNames = siblingAllocatedRecords.Count > 0
                    ? string.Join(" + ", new[] { student.StudentName }.Concat(siblingAllocatedRecords.Select(x => x.Sibling.StudentName)))
                    : student.StudentName;
                var waTotalPaid = dto.AmountPaid + siblingAllocatedRecords.Sum(x => x.AmountPaid);
                var waBalanceDue = totalOutstandingDue + remainingPendingLibFine;
                if (siblingAllocatedRecords.Count > 0)
                {
                    var sibIdsForWa = siblingAllocatedRecords.Select(x => x.Sibling.Id).Distinct().ToList();
                    var sibWaQuery = _dbContext.FeeInvoices
                        .AsNoTracking()
                        .Where(i => sibIdsForWa.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount);
                    if (reqFromUtc.HasValue) sibWaQuery = sibWaQuery.Where(i => i.DueDate >= reqFromUtc.Value);
                    if (receiptEffectiveToUtc.HasValue) sibWaQuery = sibWaQuery.Where(i => i.DueDate <= receiptEffectiveToUtc.Value);

                    var sibRemainingForWa = await sibWaQuery
                        .SumAsync(i => (decimal?)(i.TotalAmount - i.PaidAmount)) ?? 0m;
                    waBalanceDue += sibRemainingForWa;
                }

                await _whatsAppService.SendFeeReceiptAsync(
                    _currentUser.TenantId,
                    student.ParentWhatsAppPhone,
                    waStudentNames,
                    receiptNo,
                    waTotalPaid,
                    waBalanceDue,
                    receiptUrl
                );
            }

            // Resolve hostel bed info for the receipt
            var hostelAlloc = await _dbContext.HostelAllocations
                .AsNoTracking()
                .Include(a => a.Bed)
                    .ThenInclude(b => b!.Room)
                        .ThenInclude(r => r!.Hostel)
                .Where(a => a.StudentId == dto.StudentId && a.Status == "Active")
                .FirstOrDefaultAsync();

            string? hostelInfo = hostelAlloc != null
                ? $"{hostelAlloc.Bed?.Room?.Hostel?.Name} - Rm {hostelAlloc.Bed?.Room?.RoomNumber} (Bed {hostelAlloc.Bed?.BedCode})"
                : null;

            string? collectBranchName = student.Branch?.Name ?? student.Batch?.Branch?.Name;
            if (string.IsNullOrEmpty(collectBranchName))
            {
                var mainBr = await _dbContext.Branches.AsNoTracking()
                    .Where(b => b.TenantId == student.TenantId && b.IsActive)
                    .OrderByDescending(b => b.IsMainBranch)
                    .FirstOrDefaultAsync();
                collectBranchName = mainBr?.Name;
            }

            var tenant = await _dbContext.Tenants.AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == student.TenantId);

            int recStartYear = DateTime.UtcNow.Month >= 4 ? DateTime.UtcNow.Year : DateTime.UtcNow.Year - 1;
            string academicSession = $"{recStartYear}-{recStartYear + 1}";

            var paidPeriods = allocatedInvoicesList
                .Select(x => !string.IsNullOrWhiteSpace(x.Invoice.Title) ? x.Invoice.Title : x.Invoice.DueDate.ToString("MMMM yyyy"))
                .Distinct()
                .ToList();
            if (paidPeriods.Count == 0 && unpaidInvoices.Count > 0)
            {
                paidPeriods = unpaidInvoices
                    .Select(x => !string.IsNullOrWhiteSpace(x.Title) ? x.Title : x.DueDate.ToString("MMMM yyyy"))
                    .Distinct()
                    .ToList();
            }
            string feePeriod = paidPeriods.Count > 0 ? string.Join(", ", paidPeriods) : DateTime.UtcNow.ToString("MMMM yyyy");

            decimal totalAdvAdjustedOnPaidInvoices = allocatedInvoicesList
                .Select(x => x.Invoice)
                .DistinctBy(i => i.Id)
                .Sum(i => i.AdvanceAdjustedAmount);
            string? advAdjustedRefOnPaidInvoices = string.Join(", ", allocatedInvoicesList
                .Select(x => x.Invoice.AdvanceAdjustedFromReceipt)
                .Where(r => !string.IsNullOrWhiteSpace(r))
                .Distinct());

            // ── Build Combined Family / Sibling Receipt Breakdowns if Siblings were included ──
            bool isFamilyReceipt = siblingAllocatedRecords.Count > 0;
            List<SiblingReceiptSummaryDto>? siblingBreakdowns = null;
            decimal grandTotalFamilyAmountPaid = dto.AmountPaid;
            decimal grandTotalFamilyRemainingDue = totalOutstandingDue;

            if (isFamilyReceipt)
            {
                var primarySibLink = await _dbContext.StudentSiblings.AsNoTracking()
                    .Where(l => l.TenantId == _currentUser.TenantId && l.StudentId == student.Id)
                    .OrderByDescending(l => l.DiscountPercent)
                    .FirstOrDefaultAsync();

                var primaryItemsClone = lineItems.Select((li, idx) => new FeeReceiptLineItemDto(
                    idx + 1,
                    li.Particulars,
                    li.SubTitle,
                    li.Reference,
                    li.Amount
                )).ToList();

                siblingBreakdowns = new List<SiblingReceiptSummaryDto>
                {
                    new SiblingReceiptSummaryDto(
                        student.Id,
                        student.StudentName,
                        student.SchoolRollNumber ?? student.RollNumber,
                        student.AdmissionNumber,
                        student.Class?.Name,
                        student.Section?.Name,
                        student.Batch?.Name,
                        "Primary Student",
                        primarySibLink?.DiscountPercent ?? 0m,
                        dto.AmountPaid,
                        totalOutstandingDue,
                        primaryItemsClone
                    )
                };

                // Prefix primary student's items in the combined lineItems list so the combined table is 100% clear
                for (int i = 0; i < lineItems.Count; i++)
                {
                    var li = lineItems[i];
                    var stLabel = $"{student.StudentName} ({student.Class?.Name ?? student.Batch?.Name ?? student.RollNumber})";
                    lineItems[i] = new FeeReceiptLineItemDto(
                        li.ItemIndex,
                        li.Particulars,
                        string.IsNullOrWhiteSpace(li.SubTitle) ? stLabel : $"{stLabel} • {li.SubTitle}",
                        li.Reference,
                        li.Amount
                    );
                }

                foreach (var (sibSt, sibPaidAmt, sibAllocInvs, sibItemDict, sibAdvDep) in siblingAllocatedRecords)
                {
                    grandTotalFamilyAmountPaid += sibPaidAmt;
                    var sibMaxPaidDue = sibAllocInvs.Select(x => x.Item1.DueDate).DefaultIfEmpty(DateTime.MinValue).Max();
                    var sibToUtc = (reqToUtc.HasValue && sibMaxPaidDue > reqToUtc.Value) ? (DateTime?)null : reqToUtc;
                    var sibRemQuery = _dbContext.FeeInvoices
                        .Where(i => i.StudentId == sibSt.Id && i.Status != InvoiceStatus.Cancelled);
                    if (reqFromUtc.HasValue) sibRemQuery = sibRemQuery.Where(i => i.DueDate >= reqFromUtc.Value);
                    if (sibToUtc.HasValue) sibRemQuery = sibRemQuery.Where(i => i.DueDate <= sibToUtc.Value);

                    var sibRemDue = await sibRemQuery
                        .SumAsync(i => i.TotalAmount - i.PaidAmount);
                    grandTotalFamilyRemainingDue += sibRemDue;
                    totalDemandBeforePayment += (sibPaidAmt - sibAdvDep) + sibRemDue;

                    var sibOwnLink = await _dbContext.StudentSiblings.AsNoTracking()
                        .Where(l => l.TenantId == _currentUser.TenantId && (l.StudentId == sibSt.Id || l.SiblingStudentId == sibSt.Id))
                        .OrderByDescending(l => l.StudentId == sibSt.Id)
                        .FirstOrDefaultAsync();

                    var sibItems = new List<FeeReceiptLineItemDto>();
                    foreach (var (sibInv, sibAllocAmt) in sibAllocInvs.OrderBy(x => x.Item1.DueDate).ThenBy(x => x.Item1.InvoiceNumber))
                    {
                        if (sibInv.Items != null && sibInv.Items.Count > 0)
                        {
                            if (sibItemDict != null && sibInv.Items.Any(it => sibItemDict.ContainsKey(it.Id)))
                            {
                                foreach (var it in sibInv.Items)
                                {
                                    if (sibItemDict.TryGetValue(it.Id, out var itPaidAmt) && itPaidAmt > 0)
                                    {
                                        var sub = FormatReceiptItemSubtitle(it.HeadName, sibInv.Title, it.Description);
                                        sibItems.Add(new FeeReceiptLineItemDto(sibItems.Count + 1, it.HeadName, sub, sibInv.InvoiceNumber, itPaidAmt));
                                        var stLabel = $"{sibSt.StudentName} ({sibSt.Class?.Name ?? sibSt.Batch?.Name ?? sibSt.RollNumber})";
                                        lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, it.HeadName, string.IsNullOrWhiteSpace(sub) ? stLabel : $"{stLabel} • {sub}", sibInv.InvoiceNumber, itPaidAmt));
                                    }
                                }
                            }
                            else
                            {
                                decimal remAlloc = sibAllocAmt;
                                var posItems = sibInv.Items.Where(it => it.Amount > 0).ToList();
                                decimal totPos = posItems.Sum(it => it.Amount);
                                for (int idx = 0; idx < posItems.Count; idx++)
                                {
                                    var it = posItems[idx];
                                    decimal itShare = idx == posItems.Count - 1
                                        ? remAlloc
                                        : Math.Min(remAlloc, totPos > 0 ? Math.Round(sibAllocAmt * (it.Amount / totPos), 2) : it.Amount);
                                    remAlloc -= itShare;
                                    if (itShare > 0)
                                    {
                                        var sub = FormatReceiptItemSubtitle(it.HeadName, sibInv.Title, it.Description);
                                        sibItems.Add(new FeeReceiptLineItemDto(sibItems.Count + 1, it.HeadName, sub, sibInv.InvoiceNumber, itShare));
                                        var stLabel = $"{sibSt.StudentName} ({sibSt.Class?.Name ?? sibSt.Batch?.Name ?? sibSt.RollNumber})";
                                        lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, it.HeadName, string.IsNullOrWhiteSpace(sub) ? stLabel : $"{stLabel} • {sub}", sibInv.InvoiceNumber, itShare));
                                    }
                                }
                            }
                        }
                        else
                        {
                            sibItems.Add(new FeeReceiptLineItemDto(sibItems.Count + 1, sibInv.Title ?? "Tuition & Coaching Fee Settlement", "Standard Tuition Fee installment", sibInv.InvoiceNumber, sibAllocAmt));
                            var stLabel = $"{sibSt.StudentName} ({sibSt.Class?.Name ?? sibSt.Batch?.Name ?? sibSt.RollNumber})";
                            lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, sibInv.Title ?? "Tuition & Coaching Fee Settlement", stLabel, sibInv.InvoiceNumber, sibAllocAmt));
                        }
                    }

                    if (sibAdvDep > 0)
                    {
                        sibItems.Add(new FeeReceiptLineItemDto(sibItems.Count + 1, "Advance Fee Paid (Carried Forward)", "Excess Advance Credit", receiptNo, sibAdvDep));
                        var stLabel = $"{sibSt.StudentName} ({sibSt.Class?.Name ?? sibSt.Batch?.Name ?? sibSt.RollNumber})";
                        lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, "Advance Fee Paid (Carried Forward)", $"{stLabel} • Excess Advance Credit", receiptNo, sibAdvDep));
                    }

                    siblingBreakdowns.Add(new SiblingReceiptSummaryDto(
                        sibSt.Id,
                        sibSt.StudentName,
                        sibSt.SchoolRollNumber ?? sibSt.RollNumber,
                        sibSt.AdmissionNumber,
                        sibSt.Class?.Name,
                        sibSt.Section?.Name,
                        sibSt.Batch?.Name,
                        sibOwnLink?.Relationship ?? (sibSt.Gender?.StartsWith("F", StringComparison.OrdinalIgnoreCase) == true ? "Sister" : "Brother"),
                        sibOwnLink != null && sibOwnLink.StudentId == sibSt.Id ? sibOwnLink.DiscountPercent : 0m,
                        sibPaidAmt,
                        sibRemDue,
                        sibItems
                    ));
                }
            }

            return Ok(new FeePaymentReceiptDto(
                lastPayment?.Id ?? (selectedCirculations.FirstOrDefault()?.Id ?? Guid.NewGuid()),
                receiptNo,
                student.StudentName,
                student.RollNumber,
                student.Batch?.Name ?? "",
                student.ParentName,
                student.ParentWhatsAppPhone,
                isFamilyReceipt ? $"Combined Family Settlement ({siblingBreakdowns!.Count} Siblings)" : (unpaidInvoices.Count > 1 ? "FIFO Multi-Invoice Settlement" : (unpaidInvoices.FirstOrDefault()?.InvoiceNumber ?? (advanceDepositNow > 0 ? "Advance Fee Deposit" : "Library Fine Settlement"))),
                grandTotalFamilyAmountPaid,
                grandTotalFamilyRemainingDue,
                DateTime.UtcNow,
                dto.Mode,
                dto.TransactionRef,
                lastPayment?.Remarks ?? dto.Remarks,
                tuitionAllocatedTotal,
                finePaidNow,
                libraryFineParticulars,
                remainingPendingLibFine,
                lineItems,
                hostelInfo,
                collectBranchName,
                student.Class?.Name,
                student.Section?.Name,
                tenant?.Name,
                tenant?.ProfilePhoto,
                tenant?.ContactPhone,
                tenant?.Address,
                student.Id,
                unpaidInvoices.FirstOrDefault()?.Id,
                academicSession,
                pendingArrears,
                totalDemandBeforePayment,
                feePeriod,
                tenant?.OfficialSeal,
                tenant?.DigitalSignature,
                advanceDepositNow,
                totalAdvAdjustedOnPaidInvoices,
                !string.IsNullOrWhiteSpace(advAdjustedRefOnPaidInvoices) ? advAdjustedRefOnPaidInvoices : null,
                student.AdvanceBalance,
                (autoSettings?.ShowFooterNoteOnReceipt ?? true) ? autoSettings?.ReceiptFooterNoteEnglish : null,
                (autoSettings?.ShowFooterNoteOnReceipt ?? true) ? autoSettings?.ReceiptFooterNoteHindi : null,
                student.JoiningDate,
                student.AdmissionNumber,
                isFamilyReceipt,
                siblingBreakdowns,
                null,
                null,
                student.IsSuspended,
                splitModeSummary
            ));
        });
    }

    private async Task<string> BuildTenantReceiptUrlAsync(Guid tenantId, string receiptNo)
    {
        var baseUrl = await _dbContext.Tenants
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(t => t.Id == tenantId)
            .Select(t => t.Website)
            .FirstOrDefaultAsync();

        var normalizedBase = (baseUrl ?? string.Empty).Trim().TrimEnd('/');
        if (!string.IsNullOrWhiteSpace(normalizedBase))
        {
            if (!normalizedBase.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
                !normalizedBase.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                normalizedBase = $"https://{normalizedBase}";
            }
            return $"{normalizedBase}/receipt/{receiptNo}";
        }

        return $"{Request.Scheme}://{Request.Host}/receipt/{receiptNo}";
    }

    private async Task<bool> IsOwnStudentRecordAsync(Student student)
    {
        if (student.UserId == _currentUser.UserId || student.ParentUserId == _currentUser.UserId)
        {
            return true;
        }

        var user = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        return user != null && !string.IsNullOrEmpty(user.PhoneNumber) &&
               (student.ParentWhatsAppPhone == user.PhoneNumber || student.EmergencyContactPhone == user.PhoneNumber);
    }

    private async Task<bool> IsOwnStudentRecordAsync(Guid studentId)
    {
        var student = await _dbContext.Students.AsNoTracking().FirstOrDefaultAsync(s => s.Id == studentId);
        return student != null && await IsOwnStudentRecordAsync(student);
    }

    [HttpGet("receipt/{receiptNumber}")]
    public async Task<ActionResult<FeePaymentReceiptDto>> GetReceiptByNumber(
        string receiptNumber,
        [FromQuery] string? dueFrom = null,
        [FromQuery] string? dueTo = null,
        [FromQuery] bool tillCurrentMonth = false)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
        {
            if (!await _menuPermissions.HasPermissionAsync("/my-fees", MenuPermissionOperation.View))
                return Forbid();

            var receiptStudentIds = await _dbContext.FeePayments.AsNoTracking()
                .Where(p => p.ReceiptNumber == receiptNumber && p.Invoice != null)
                .Select(p => p.Invoice!.StudentId)
                .Distinct()
                .ToListAsync();

            if (receiptStudentIds.Count == 0)
            {
                receiptStudentIds = await _dbContext.LibraryCirculations.AsNoTracking()
                    .Where(c => c.FinePaymentReceiptNumber == receiptNumber && c.StudentId.HasValue)
                    .Select(c => c.StudentId!.Value)
                    .Distinct()
                    .ToListAsync();
            }

            if (receiptStudentIds.Count == 0) return NotFound("Receipt not found");

            foreach (var sid in receiptStudentIds)
            {
                if (!await IsOwnStudentRecordAsync(sid))
                    return Forbid();
            }
        }

        return await BuildReceiptDtoAsync(receiptNumber, ignoreQueryFilters: false, dueFrom, dueTo, tillCurrentMonth);
    }

    [HttpGet("public-receipt/{receiptNumber}")]
    [AllowAnonymous]
    public async Task<ActionResult<FeePaymentReceiptDto>> GetPublicReceiptByNumber(string receiptNumber)
    {
        return await BuildReceiptDtoAsync(receiptNumber, ignoreQueryFilters: true);
    }

    private async Task<ActionResult<FeePaymentReceiptDto>> BuildReceiptDtoAsync(
        string receiptNumber,
        bool ignoreQueryFilters,
        string? dueFrom = null,
        string? dueTo = null,
        bool tillCurrentMonth = false)
    {
        var paymentsQuery = _dbContext.FeePayments.AsNoTracking();
        if (ignoreQueryFilters)
            paymentsQuery = paymentsQuery.IgnoreQueryFilters();

        var payments = await paymentsQuery
            .Include(p => p.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Items)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Batch)
                        .ThenInclude(b => b!.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Class)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Section)
            .Where(p => p.ReceiptNumber == receiptNumber)
            .OrderBy(p => p.Invoice != null ? p.Invoice.DueDate : DateTime.MaxValue)
            .ThenBy(p => p.Invoice != null ? p.Invoice.InvoiceNumber : "")
            .ToListAsync();

        var circQuery = _dbContext.LibraryCirculations.AsNoTracking();
        if (ignoreQueryFilters) circQuery = circQuery.IgnoreQueryFilters();

        var circulations = await circQuery
            .Include(c => c.BookCopy)
                .ThenInclude(bc => bc!.Book)
            .Include(c => c.Student)
                .ThenInclude(s => s!.Batch)
            .Include(c => c.Student)
                .ThenInclude(s => s!.Class)
            .Include(c => c.Student)
                .ThenInclude(s => s!.Section)
            .Where(c => c.FinePaymentReceiptNumber == receiptNumber)
            .ToListAsync();

        if (payments.Count == 0 && circulations.Count == 0) return NotFound("Receipt not found");

        var firstPayment = payments.FirstOrDefault();
        var student = firstPayment?.Invoice?.Student ?? circulations.FirstOrDefault()?.Student;

        decimal totalAdvanceDeposit = payments.Sum(p => p.AdvanceDepositAmount);
        decimal totalTuitionPaid = payments.Sum(p => Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount));
        decimal totalFinePaid = circulations.Sum(c => c.FineAmount);
        decimal grandTotalPaid = payments.Sum(p => p.AmountPaid) + totalFinePaid;

        var invQuery = _dbContext.FeeInvoices.AsNoTracking();
        if (ignoreQueryFilters) invQuery = invQuery.IgnoreQueryFilters();

        var (rcptFromUtc, rcptToUtc, _) = ResolveDueDateWindow(dueFrom, dueTo, tillCurrentMonth);
        var maxPaidInvDueRec = payments.Where(p => p.Invoice != null).Select(p => p.Invoice!.DueDate).DefaultIfEmpty(DateTime.MinValue).Max();
        var effectiveRcptToUtc = (rcptToUtc.HasValue && maxPaidInvDueRec > rcptToUtc.Value) ? (DateTime?)null : rcptToUtc;

        var filteredInvQuery = invQuery;
        if (rcptFromUtc.HasValue) filteredInvQuery = filteredInvQuery.Where(i => i.DueDate >= rcptFromUtc.Value);
        if (effectiveRcptToUtc.HasValue) filteredInvQuery = filteredInvQuery.Where(i => i.DueDate <= effectiveRcptToUtc.Value);

        var remainingDue = student != null
            ? await filteredInvQuery
                .Where(i => i.StudentId == student.Id && i.Status != InvoiceStatus.Cancelled)
                .SumAsync(i => i.TotalAmount - i.PaidAmount)
            : 0m;

        var remainingLibFine = student != null
            ? await circQuery
                .Where(c => c.StudentId == student.Id && c.FineStatus == "Pending")
                .SumAsync(c => c.FineAmount)
            : 0m;

        var pendingArrearsInvoices = student != null
            ? await filteredInvQuery
                .Where(i => i.StudentId == student.Id 
                         && i.Status != InvoiceStatus.Paid 
                         && i.Status != InvoiceStatus.Cancelled
                         && (i.TotalAmount - i.PaidAmount) > 0)
                .OrderBy(i => i.DueDate)
                .ToListAsync()
            : new List<FeeInvoice>();

        var pendingArrears = pendingArrearsInvoices
            .Select(i => new FeeReceiptArrearDto(
                i.DueDate.ToString("MMMM yyyy"),
                i.InvoiceNumber,
                i.Title ?? "Fee Bill",
                i.TotalAmount - i.PaidAmount
            ))
            .ToList();

        decimal totalDemandBeforePayment = (grandTotalPaid - totalAdvanceDeposit) + remainingDue;

        var lineItems = new List<FeeReceiptLineItemDto>();
        if (totalTuitionPaid > 0)
        {
            // Group split payment rows on the same InvoiceId so itemized heads are never duplicated on split receipts
            foreach (var invGrp in payments.GroupBy(p => p.InvoiceId))
            {
                var repPay = invGrp.First();
                decimal invoiceAllocPart = invGrp.Sum(p => Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount));
                if (invoiceAllocPart <= 0) continue;

                if (repPay.Invoice?.Items != null && repPay.Invoice.Items.Count > 0)
                {
                    decimal remainingAlloc = invoiceAllocPart;
                    var itemsList = repPay.Invoice.Items.Where(it => it.Amount > 0).ToList();
                    decimal totalPositiveAmt = itemsList.Sum(it => it.Amount);
                    for (int idx = 0; idx < itemsList.Count; idx++)
                    {
                        var it = itemsList[idx];
                        decimal itShare;
                        if (idx == itemsList.Count - 1)
                        {
                            itShare = remainingAlloc;
                        }
                        else
                        {
                            itShare = totalPositiveAmt > 0
                                ? Math.Round(invoiceAllocPart * (it.Amount / totalPositiveAmt), 2)
                                : it.Amount;
                            if (itShare > remainingAlloc) itShare = remainingAlloc;
                        }
                        remainingAlloc -= itShare;

                        if (itShare > 0)
                        {
                            string baseSub = FormatReceiptItemSubtitle(it.HeadName, repPay.Invoice.Title, it.Description);
                            if (invGrp.Any(p => p.IsAdvanceAdjustment))
                            {
                                baseSub = $"{baseSub} • Advance Paid (FIFO Auto-Adjusted)";
                            }
                            lineItems.Add(new FeeReceiptLineItemDto(
                                lineItems.Count + 1,
                                it.HeadName,
                                baseSub,
                                repPay.Invoice.InvoiceNumber,
                                itShare
                            ));
                        }
                    }
                }
                else
                {
                    lineItems.Add(new FeeReceiptLineItemDto(
                        lineItems.Count + 1,
                        repPay.Invoice?.Title ?? "Tuition & Coaching Fee Settlement",
                        invGrp.Any(p => p.IsAdvanceAdjustment) ? "Advance Paid (FIFO Auto-Adjusted)" : (repPay.Remarks ?? "Monthly Tuition Fee installment"),
                        repPay.Invoice?.InvoiceNumber ?? "Tuition Fee",
                        invoiceAllocPart
                    ));
                }
            }
        }

        if (totalAdvanceDeposit > 0)
        {
            lineItems.Add(new FeeReceiptLineItemDto(
                lineItems.Count + 1,
                "Advance Fee Paid (Carried Forward)",
                "Excess Advance Credit — Auto-Adjusts in Next Month's Fee Bill (FIFO)",
                receiptNumber,
                totalAdvanceDeposit
            ));
        }

        if (totalFinePaid > 0)
        {
            var bookTitles = string.Join(", ", circulations.Select(c => c.BookCopy?.Book?.Title ?? c.BookCopy?.AccessionNumber ?? "Book"));
            var refAcc = string.Join(", ", circulations.Select(c => c.BookCopy?.AccessionNumber ?? "ACC"));
            lineItems.Add(new FeeReceiptLineItemDto(
                lineItems.Count + 1,
                "Library Overdue Fine Settlement",
                $"Late Return Fine ({bookTitles})",
                refAcc,
                totalFinePaid
            ));
        }

        // Resolve hostel bed info for the receipt
        string? receiptHostelInfo = null;
        if (student != null)
        {
            var hostelQuery = _dbContext.HostelAllocations.AsNoTracking();
            if (ignoreQueryFilters) hostelQuery = hostelQuery.IgnoreQueryFilters();

            var receiptHostelAlloc = await hostelQuery
                .Include(a => a.Bed)
                    .ThenInclude(b => b!.Room)
                        .ThenInclude(r => r!.Hostel)
                .Where(a => a.StudentId == student.Id && a.Status == "Active")
                .FirstOrDefaultAsync();

            receiptHostelInfo = receiptHostelAlloc != null
                ? $"{receiptHostelAlloc.Bed?.Room?.Hostel?.Name} - Rm {receiptHostelAlloc.Bed?.Room?.RoomNumber} (Bed {receiptHostelAlloc.Bed?.BedCode})"
                : null;
        }

        var tenantId = student?.TenantId ?? firstPayment?.TenantId ?? circulations.FirstOrDefault()?.TenantId ?? _currentUser.TenantId;
        var tenantQuery = _dbContext.Tenants.AsNoTracking();
        if (ignoreQueryFilters) tenantQuery = tenantQuery.IgnoreQueryFilters();
        var tenant = tenantId != Guid.Empty
            ? await tenantQuery.FirstOrDefaultAsync(t => t.Id == tenantId)
            : null;

        DateTime refDt = firstPayment?.PaymentDate ?? DateTime.UtcNow;
        int rcptStartYear = refDt.Month >= 4 ? refDt.Year : refDt.Year - 1;
        string academicSession = $"{rcptStartYear}-{rcptStartYear + 1}";

        var receiptPeriods = payments
            .Select(p => p.Invoice != null ? (!string.IsNullOrWhiteSpace(p.Invoice.Title) ? p.Invoice.Title : p.Invoice.DueDate.ToString("MMMM yyyy")) : null)
            .Where(p => !string.IsNullOrWhiteSpace(p))
            .Distinct()
            .ToList();
        string feePeriodRec = receiptPeriods.Count > 0 ? string.Join(", ", receiptPeriods) : (firstPayment?.PaymentDate ?? DateTime.UtcNow).ToString("MMMM yyyy");

        decimal totalAdvAdjustedRec = payments
            .Where(p => p.Invoice != null)
            .Select(p => p.Invoice!)
            .DistinctBy(i => i.Id)
            .Sum(i => i.AdvanceAdjustedAmount);
        string? advAdjustedRefRec = string.Join(", ", payments
            .Where(p => p.Invoice != null && !string.IsNullOrWhiteSpace(p.Invoice.AdvanceAdjustedFromReceipt))
            .Select(p => p.Invoice!.AdvanceAdjustedFromReceipt)
            .Distinct());

        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);

        // Check if this receipt spans multiple sibling students (Combined Family Receipt)
        var distinctStudentsInReceipt = payments
            .Where(p => p.Invoice?.Student != null)
            .Select(p => p.Invoice!.Student!)
            .DistinctBy(s => s.Id)
            .ToList();

        bool isFamilyReceiptRec = distinctStudentsInReceipt.Count > 1;
        List<SiblingReceiptSummaryDto>? siblingBreakdownsRec = null;

        if (isFamilyReceiptRec)
        {
            var distinctStIds = distinctStudentsInReceipt.Select(s => s.Id).ToList();
            var sibQuery = _dbContext.StudentSiblings.AsNoTracking();
            if (ignoreQueryFilters) sibQuery = sibQuery.IgnoreQueryFilters();
            var sibLinksRec = await sibQuery
                .Where(l => l.TenantId == tenantId && (distinctStIds.Contains(l.StudentId) || distinctStIds.Contains(l.SiblingStudentId)))
                .ToListAsync();

            var duesByStRec = await filteredInvQuery
                .Where(i => distinctStIds.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled)
                .GroupBy(i => i.StudentId)
                .Select(g => new { StudentId = g.Key, RemainingDue = g.Sum(x => x.TotalAmount - x.PaidAmount) })
                .ToDictionaryAsync(x => x.StudentId, x => x.RemainingDue);

            remainingDue = duesByStRec.Values.Sum();
            totalDemandBeforePayment = (grandTotalPaid - totalAdvanceDeposit) + remainingDue;
            siblingBreakdownsRec = new List<SiblingReceiptSummaryDto>();
            lineItems.Clear();

            foreach (var sibSt in distinctStudentsInReceipt)
            {
                var stPayments = payments.Where(p => p.Invoice?.StudentId == sibSt.Id).ToList();
                decimal stPaidTotal = stPayments.Sum(p => p.AmountPaid);
                duesByStRec.TryGetValue(sibSt.Id, out var stRemDue);

                var ownLink = sibLinksRec
                    .Where(l => l.StudentId == sibSt.Id)
                    .OrderByDescending(l => l.DiscountPercent)
                    .FirstOrDefault();
                var anyLink = ownLink ?? sibLinksRec.FirstOrDefault(l => l.SiblingStudentId == sibSt.Id);

                var stItems = new List<FeeReceiptLineItemDto>();
                var stLabel = $"{sibSt.StudentName} ({sibSt.Class?.Name ?? sibSt.Batch?.Name ?? sibSt.RollNumber})";

                foreach (var p in stPayments)
                {
                    decimal invAlloc = Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount);
                    if (invAlloc > 0 && p.Invoice?.Items != null && p.Invoice.Items.Count > 0)
                    {
                        decimal remAlloc = invAlloc;
                        var posItems = p.Invoice.Items.Where(it => it.Amount > 0).ToList();
                        decimal totPos = posItems.Sum(it => it.Amount);
                        for (int idx = 0; idx < posItems.Count; idx++)
                        {
                            var it = posItems[idx];
                            decimal itShare = idx == posItems.Count - 1
                                ? remAlloc
                                : Math.Min(remAlloc, totPos > 0 ? Math.Round(invAlloc * (it.Amount / totPos), 2) : it.Amount);
                            remAlloc -= itShare;
                            if (itShare > 0)
                            {
                                var sub = FormatReceiptItemSubtitle(it.HeadName, p.Invoice.Title, it.Description);
                                stItems.Add(new FeeReceiptLineItemDto(stItems.Count + 1, it.HeadName, sub, p.Invoice.InvoiceNumber, itShare));
                                lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, it.HeadName, string.IsNullOrWhiteSpace(sub) ? stLabel : $"{stLabel} • {sub}", p.Invoice.InvoiceNumber, itShare));
                            }
                        }
                    }
                    else if (invAlloc > 0)
                    {
                        var title = p.Invoice?.Title ?? "Tuition & Coaching Fee Settlement";
                        stItems.Add(new FeeReceiptLineItemDto(stItems.Count + 1, title, p.Remarks ?? "Monthly Tuition Fee installment", p.Invoice?.InvoiceNumber ?? "Tuition Fee", invAlloc));
                        lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, title, stLabel, p.Invoice?.InvoiceNumber ?? "Tuition Fee", invAlloc));
                    }

                    if (p.AdvanceDepositAmount > 0)
                    {
                        stItems.Add(new FeeReceiptLineItemDto(stItems.Count + 1, "Advance Fee Paid (Carried Forward)", "Excess Advance Credit", receiptNumber, p.AdvanceDepositAmount));
                        lineItems.Add(new FeeReceiptLineItemDto(lineItems.Count + 1, "Advance Fee Paid (Carried Forward)", $"{stLabel} • Excess Advance Credit", receiptNumber, p.AdvanceDepositAmount));
                    }
                }

                siblingBreakdownsRec.Add(new SiblingReceiptSummaryDto(
                    sibSt.Id,
                    sibSt.StudentName,
                    sibSt.SchoolRollNumber ?? sibSt.RollNumber,
                    sibSt.AdmissionNumber,
                    sibSt.Class?.Name,
                    sibSt.Section?.Name,
                    sibSt.Batch?.Name,
                    anyLink?.Relationship ?? (sibSt.Gender?.StartsWith("F", StringComparison.OrdinalIgnoreCase) == true ? "Sister" : "Brother"),
                    ownLink?.DiscountPercent ?? 0m,
                    stPaidTotal,
                    stRemDue,
                    stItems
                ));
            }
        }

        var receiptBranch = firstPayment?.Branch ?? firstPayment?.Invoice?.Branch ?? student?.Branch ?? student?.Batch?.Branch;
        if (receiptBranch == null)
        {
            var branchQuery = _dbContext.Branches.AsNoTracking();
            if (ignoreQueryFilters) branchQuery = branchQuery.IgnoreQueryFilters();
            var branchTenantId = student != null ? student.TenantId : _currentUser.TenantId;
            receiptBranch = await branchQuery
                .Where(b => b.TenantId == branchTenantId && b.IsActive)
                .OrderByDescending(b => b.IsMainBranch)
                .FirstOrDefaultAsync();
        }
        string? effectivePayeeUpiId = !string.IsNullOrWhiteSpace(receiptBranch?.UpiId)
            ? receiptBranch.UpiId.Trim()
            : (!string.IsNullOrWhiteSpace(tenant?.UpiId) ? tenant.UpiId.Trim() : null);
        string? effectivePayeeMerchant = !string.IsNullOrWhiteSpace(receiptBranch?.UpiMerchantName)
            ? receiptBranch.UpiMerchantName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant?.UpiMerchantName) ? tenant.UpiMerchantName.Trim() : tenant?.Name);

        string? buildSplitSummary = null;
        var modeTotalsRec = payments
            .Where(p => !p.IsReversed && p.AmountPaid > 0)
            .GroupBy(p => p.Mode)
            .Select(g => new { Mode = g.Key, Total = g.Sum(x => x.AmountPaid) })
            .Where(x => x.Total > 0)
            .ToList();
        if (modeTotalsRec.Count > 1)
        {
            buildSplitSummary = "Split: " + string.Join(" + ", modeTotalsRec.Select(m =>
                $"{(m.Mode == PaymentMode.Cash ? "Cash" : m.Mode == PaymentMode.UPI ? "UPI" : m.Mode == PaymentMode.BankTransfer ? "Bank" : "Cheque")} ₹{m.Total:N0}"));
        }

        return Ok(new FeePaymentReceiptDto(
            firstPayment?.Id ?? (circulations.FirstOrDefault()?.Id ?? Guid.NewGuid()),
            receiptNumber,
            student?.StudentName ?? "",
            student?.RollNumber ?? "",
            student?.Batch?.Name ?? "",
            student?.ParentName ?? "",
            student?.ParentWhatsAppPhone ?? "",
            isFamilyReceiptRec ? $"Combined Family Settlement ({siblingBreakdownsRec!.Count} Siblings)" : (payments.Count > 1 ? "FIFO Multi-Invoice Settlement" : (firstPayment?.Invoice?.InvoiceNumber ?? "Library Fine Settlement")),
            grandTotalPaid,
            remainingDue,
            firstPayment != null ? DateTime.SpecifyKind(firstPayment.PaymentDate, DateTimeKind.Utc) : (circulations.FirstOrDefault()?.FinePaidAt ?? DateTime.UtcNow),
            firstPayment?.Mode ?? PaymentMode.Cash,
            firstPayment?.TransactionRef,
            payments.Any(p => !string.IsNullOrWhiteSpace(p.Remarks))
                ? string.Join(" | ", payments.Where(p => !string.IsNullOrWhiteSpace(p.Remarks)).Select(p => p.Remarks!.Trim()).Distinct())
                : firstPayment?.Remarks,
            totalTuitionPaid,
            totalFinePaid,
            totalFinePaid > 0 ? string.Join(", ", circulations.Select(c => $"{c.BookCopy?.Book?.Title} ({c.BookCopy?.AccessionNumber})")) : null,
            remainingLibFine,
            lineItems,
            receiptHostelInfo,
            receiptBranch?.Name,
            student?.Class?.Name,
            student?.Section?.Name,
            tenant?.Name,
            tenant?.ProfilePhoto,
            tenant?.ContactPhone,
            tenant?.Address,
            student?.Id,
            firstPayment?.InvoiceId,
            academicSession,
            pendingArrears,
            totalDemandBeforePayment,
            feePeriodRec,
            tenant?.OfficialSeal,
            tenant?.DigitalSignature,
            totalAdvanceDeposit,
            totalAdvAdjustedRec,
            !string.IsNullOrWhiteSpace(advAdjustedRefRec) ? advAdjustedRefRec : null,
            student?.AdvanceBalance ?? 0m,
            (autoSettings?.ShowFooterNoteOnReceipt ?? true) ? autoSettings?.ReceiptFooterNoteEnglish : null,
            (autoSettings?.ShowFooterNoteOnReceipt ?? true) ? autoSettings?.ReceiptFooterNoteHindi : null,
            student?.JoiningDate,
            student?.AdmissionNumber,
            isFamilyReceiptRec,
            siblingBreakdownsRec,
            effectivePayeeUpiId,
            effectivePayeeMerchant,
            student?.IsSuspended ?? false,
            buildSplitSummary
        ));
    }

    private static string FormatReceiptItemSubtitle(string headName, string? invoiceTitle, string? itemDescription = null)
    {
        if (!string.IsNullOrWhiteSpace(itemDescription))
        {
            var desc = itemDescription.Trim();
            // Suppress internal system tags like Coaching:<guid>, School:<guid>, or raw GUIDs
            if (desc.StartsWith("Coaching:", StringComparison.OrdinalIgnoreCase) ||
                desc.StartsWith("School:", StringComparison.OrdinalIgnoreCase))
            {
                var afterColon = desc.Substring(desc.IndexOf(':') + 1).Trim();
                if (Guid.TryParse(afterColon, out _) || afterColon.Length >= 32)
                {
                    desc = null;
                }
            }
            else if (Guid.TryParse(desc, out _))
            {
                desc = null;
            }
            else if (desc.Equals("LateFeeFine", StringComparison.OrdinalIgnoreCase))
            {
                desc = "Late Payment Penalty";
            }

            if (!string.IsNullOrWhiteSpace(desc))
                return desc;
        }

        if (!string.IsNullOrWhiteSpace(invoiceTitle) && !invoiceTitle.Equals(headName, StringComparison.OrdinalIgnoreCase))
            return invoiceTitle;

        return "";
    }

    [HttpGet("due-slip/{studentId}")]
    public async Task<ActionResult<FeeDueSlipDto>> GetDueSlip(
        Guid studentId,
        [FromQuery] Guid? invoiceId = null,
        [FromQuery] string? dueFrom = null,
        [FromQuery] string? dueTo = null,
        [FromQuery] bool tillCurrentMonth = false)
    {
        var student = await _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Branch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
                .ThenInclude(b => b!.Branch)
            .FirstOrDefaultAsync(s => s.Id == studentId);

        if (student == null) return NotFound("Student not found");

        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View) &&
            !await _menuPermissions.HasPermissionAsync("/coaching/fee-vouchers", MenuPermissionOperation.View))
        {
            if (!await _menuPermissions.HasPermissionAsync("/my-fees", MenuPermissionOperation.View) ||
                !await IsOwnStudentRecordAsync(student))
            {
                return Forbid();
            }
        }

        if (student.AdvanceBalance > 0)
        {
            await AutoSettleStudentAdvanceFifoAsync(studentId);
        }

        var query = _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Where(i => i.StudentId == studentId && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount);

        if (invoiceId.HasValue && invoiceId.Value != Guid.Empty)
        {
            query = query.Where(i => i.Id == invoiceId.Value);
        }
        else
        {
            var (effectiveDueFrom, effectiveDueTo, _) = ResolveDueDateWindow(dueFrom, dueTo, tillCurrentMonth);
            if (effectiveDueFrom.HasValue)
                query = query.Where(i => i.DueDate >= effectiveDueFrom.Value);
            if (effectiveDueTo.HasValue)
                query = query.Where(i => i.DueDate <= effectiveDueTo.Value);
        }

        var dueInvoices = await query.OrderBy(i => i.DueDate).ToListAsync();

        var items = dueInvoices.Select(i => new FeeDueSlipItemDto(
            i.Id,
            i.InvoiceNumber,
            i.Title,
            i.DueDate,
            i.TotalAmount,
            i.PaidAmount,
            i.TotalAmount - i.PaidAmount,
            i.Items.Select(it => new FeeInvoiceItemDto(it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey)).ToList(),
            i.AdvanceAdjustedAmount,
            i.AdvanceAdjustedFromReceipt,
            i.ConcessionAmount,
            i.ConcessionReason
        )).ToList();

        var totalDue = items.Sum(i => i.DueAmount);

        var pendingLibFine = await _dbContext.LibraryCirculations
            .Where(c => c.StudentId == studentId && c.FineStatus == "Pending")
            .SumAsync(c => c.FineAmount);

        var activeOverdueCount = await _dbContext.LibraryCirculations
            .CountAsync(c => c.StudentId == studentId && (c.Status == "Issued" || c.Status == "Overdue") && c.DueDate < DateTime.UtcNow);

        // Resolve hostel bed info for the due slip
        var dueSlipHostelAlloc = await _dbContext.HostelAllocations
            .AsNoTracking()
            .Include(a => a.Bed)
                .ThenInclude(b => b!.Room)
                    .ThenInclude(r => r!.Hostel)
            .Where(a => a.StudentId == studentId && a.Status == "Active")
            .FirstOrDefaultAsync();

        string? dueSlipHostelInfo = dueSlipHostelAlloc != null
            ? $"{dueSlipHostelAlloc.Bed?.Room?.Hostel?.Name} - Rm {dueSlipHostelAlloc.Bed?.Room?.RoomNumber} (Bed {dueSlipHostelAlloc.Bed?.BedCode})"
            : null;

        string? dueSlipBranch = student?.Branch?.Name ?? student?.Batch?.Branch?.Name;
        if (string.IsNullOrEmpty(dueSlipBranch) && student != null)
        {
            var mainBr = await _dbContext.Branches.AsNoTracking()
                .Where(b => b.TenantId == student.TenantId && b.IsActive)
                .OrderByDescending(b => b.IsMainBranch)
                .FirstOrDefaultAsync();
            dueSlipBranch = mainBr?.Name;
        }

        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == student.TenantId);

        string? noteEn = (autoSettings?.ShowFooterNoteOnDueSlip ?? true) ? autoSettings?.ReceiptFooterNoteEnglish : null;
        string? noteHi = (autoSettings?.ShowFooterNoteOnDueSlip ?? true) ? autoSettings?.ReceiptFooterNoteHindi : null;

        var effectiveAdmissionDate = (student.IsCoachingStudent && !student.IsSchoolStudent && student.CoachingJoiningDate.HasValue)
            ? student.CoachingJoiningDate.Value
            : student.JoiningDate;

        return Ok(new FeeDueSlipDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.Batch?.Name ?? "",
            student.ParentName,
            student.ParentWhatsAppPhone,
            totalDue,
            DateTime.UtcNow,
            items,
            pendingLibFine,
            activeOverdueCount,
            dueSlipHostelInfo,
            dueSlipBranch,
            student.AdvanceBalance,
            noteEn,
            noteHi,
            effectiveAdmissionDate,
            student.AdmissionNumber,
            student.Class?.Name,
            student.Section?.Name,
            student.IsSchoolStudent,
            student.IsCoachingStudent
        ));
    }

    private static string ResolveInvoicePeriod(string? title, string? invoiceNumber, DateTime dueDate, string[] monthNames)
    {
        if (!string.IsNullOrWhiteSpace(title))
        {
            var cleanTitle = title.Trim();

            // For Quarterly / Half-Yearly / Yearly / Annual: return full title as-is
            // e.g. "November 2026 – January 2027 Fee (Quarterly)" → unchanged
            if (System.Text.RegularExpressions.Regex.IsMatch(
                    cleanTitle,
                    @"(Quarterly|Half-Yearly|Yearly|Annual)",
                    System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            {
                return cleanTitle;
            }

            // For Monthly: strip "(Monthly)" suffix → return just "Month Year"
            if (System.Text.RegularExpressions.Regex.IsMatch(
                    cleanTitle,
                    @"\(Monthly\)",
                    System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            {
                // e.g. "October 2026 Fee (Monthly)" → "October 2026"
                var stripped = System.Text.RegularExpressions.Regex.Replace(
                    cleanTitle, @"\s*\(Monthly\)\s*$", "", System.Text.RegularExpressions.RegexOptions.IgnoreCase).Trim();
                if (stripped.EndsWith(" Fee", StringComparison.OrdinalIgnoreCase))
                    stripped = stripped.Substring(0, stripped.Length - 4).Trim();
                return stripped;
            }

            // Any other title with a range (–) return as-is
            if (cleanTitle.Contains("–") || cleanTitle.Contains(" - "))
            {
                return cleanTitle;
            }
        }

        // Parse InvoiceNumber format: INV-yyyyMM[QHY]?-...
        if (!string.IsNullOrEmpty(invoiceNumber))
        {
            var match = System.Text.RegularExpressions.Regex.Match(
                invoiceNumber,
                @"^INV-(?:HOSTEL-)?(\d{4})(\d{2})([QHY])?-",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);

            if (match.Success)
            {
                int invYear = int.Parse(match.Groups[1].Value);
                int invMonth = int.Parse(match.Groups[2].Value);
                string cycleType = match.Groups[3].Value.ToUpperInvariant();

                if (invMonth >= 1 && invMonth <= 12)
                {
                    if (cycleType == "Q")
                    {
                        var startDt = new DateTime(invYear, invMonth, 1);
                        var endDt = startDt.AddMonths(2);
                        return $"{monthNames[startDt.Month]} {startDt.Year} – {monthNames[endDt.Month]} {endDt.Year} Fee (Quarterly)";
                    }
                    else if (cycleType == "H")
                    {
                        var startDt = new DateTime(invYear, invMonth, 1);
                        var endDt = startDt.AddMonths(5);
                        return $"{monthNames[startDt.Month]} {startDt.Year} – {monthNames[endDt.Month]} {endDt.Year} Fee (Half-Yearly)";
                    }
                    else if (cycleType == "Y")
                    {
                        var startDt = new DateTime(invYear, invMonth, 1);
                        var endDt = startDt.AddMonths(11);
                        return $"{monthNames[startDt.Month]} {startDt.Year} – {monthNames[endDt.Month]} {endDt.Year} Fee (Yearly)";
                    }
                }
            }
        }

        int m = Math.Clamp(dueDate.Month, 1, 12);
        return $"{monthNames[m]} {dueDate.Year}";
    }

    // ─── Bulk Class-Wise & All Students Fee Receipts & Due Slips (Monthly, Quarterly, Half-Yearly, Yearly) ───
    [HttpGet("bulk-print-data")]
    public async Task<ActionResult> GetBulkPrintData(
        [FromQuery] string cycleType = "Monthly", // Monthly, Quarterly, HalfYearly, Yearly
        [FromQuery] int? year = null,
        [FromQuery] int? month = null,
        [FromQuery] int? quarter = null, // 1=Apr-Jun, 2=Jul-Sep, 3=Oct-Dec, 4=Jan-Mar
        [FromQuery] int? halfYear = null, // 1=Apr-Sep, 2=Oct-Mar
        [FromQuery] string? division = null, // all, school, coaching
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] bool includeArrears = true,
        [FromQuery] bool includeSuspended = false,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] bool fetchAll = false,
        [FromQuery] bool groupSiblingsFirst = false,
        [FromQuery] bool includePaidInRegister = false)
    {
        var tenantId = _currentUser.TenantId;
        var effectiveBranchId = branchId ?? _currentUser.BranchId;
        var nowIst = DateTime.UtcNow.AddHours(5.5);
        int baseYear = year ?? (nowIst.Month >= 4 ? nowIst.Year : nowIst.Year - 1);

        var targetMonths = new List<(int Month, int Year)>();
        string periodLabel = "";
        var monthNames = new[] { "", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" };

        string cycleNorm = (cycleType ?? "Monthly").Trim().ToLowerInvariant();
        if (cycleNorm == "quarterly")
        {
            int q = quarter ?? 1;
            if (q == 1)
            {
                targetMonths.AddRange(new[] { (4, baseYear), (5, baseYear), (6, baseYear) });
                periodLabel = $"Quarter 1 (Apr – Jun {baseYear})";
            }
            else if (q == 2)
            {
                targetMonths.AddRange(new[] { (7, baseYear), (8, baseYear), (9, baseYear) });
                periodLabel = $"Quarter 2 (Jul – Sep {baseYear})";
            }
            else if (q == 3)
            {
                targetMonths.AddRange(new[] { (10, baseYear), (11, baseYear), (12, baseYear) });
                periodLabel = $"Quarter 3 (Oct – Dec {baseYear})";
            }
            else
            {
                targetMonths.AddRange(new[] { (1, baseYear + 1), (2, baseYear + 1), (3, baseYear + 1) });
                periodLabel = $"Quarter 4 (Jan – Mar {baseYear + 1})";
            }
        }
        else if (cycleNorm == "halfyearly" || cycleNorm == "half-yearly")
        {
            int hy = halfYear ?? 1;
            if (hy == 1)
            {
                for (int m = 4; m <= 9; m++) targetMonths.Add((m, baseYear));
                periodLabel = $"Half-Yearly Term 1 (Apr – Sep {baseYear})";
            }
            else
            {
                for (int m = 10; m <= 12; m++) targetMonths.Add((m, baseYear));
                for (int m = 1; m <= 3; m++) targetMonths.Add((m, baseYear + 1));
                periodLabel = $"Half-Yearly Term 2 (Oct {baseYear} – Mar {baseYear + 1})";
            }
        }
        else if (cycleNorm == "yearly" || cycleNorm == "annual")
        {
            for (int m = 4; m <= 12; m++) targetMonths.Add((m, baseYear));
            for (int m = 1; m <= 3; m++) targetMonths.Add((m, baseYear + 1));
            periodLabel = $"Annual Session ({baseYear}–{(baseYear + 1) % 100:D2})";
        }
        else
        {
            int m = month ?? nowIst.Month;
            int y = year ?? nowIst.Year;
            targetMonths.Add((m, y));
            periodLabel = $"{monthNames[Math.Clamp(m, 1, 12)]} {y}";
        }

        var firstPair = targetMonths.First();
        var lastPair = targetMonths.Last();
        var periodStartUtc = new DateTime(firstPair.Year, firstPair.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var periodEndUtc = new DateTime(lastPair.Year, lastPair.Month, DateTime.DaysInMonth(lastPair.Year, lastPair.Month), 23, 59, 59, DateTimeKind.Utc);

        string? resolvedBranchName = null;
        if (effectiveBranchId.HasValue)
        {
            resolvedBranchName = await _dbContext.Branches.AsNoTracking()
                .Where(b => b.Id == effectiveBranchId.Value && b.TenantId == tenantId)
                .Select(b => b.Name)
                .FirstOrDefaultAsync();
        }
        if (string.IsNullOrWhiteSpace(resolvedBranchName))
        {
            resolvedBranchName = await _dbContext.Branches.AsNoTracking()
                .Where(b => b.TenantId == tenantId)
                .OrderByDescending(b => b.IsMainBranch)
                .Select(b => b.Name)
                .FirstOrDefaultAsync();
        }

        var studentsQuery = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive);

        if (effectiveBranchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BranchId == effectiveBranchId.Value);

        if (!string.IsNullOrWhiteSpace(division) && !division.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            if (division.Equals("school", StringComparison.OrdinalIgnoreCase))
                studentsQuery = studentsQuery.Where(s => s.IsSchoolStudent);
            else if (division.Equals("coaching", StringComparison.OrdinalIgnoreCase))
                studentsQuery = studentsQuery.Where(s => s.IsCoachingStudent);
        }

        if (classId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.ClassId == classId.Value || (s.Batch != null && s.Batch.ClassId == classId.Value));

        if (sectionId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);

        if (batchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BatchId == batchId.Value);

        var allScopedStudents = await studentsQuery
            .OrderBy(s => s.Class != null ? s.Class.DisplayOrder : 999)
            .ThenBy(s => s.Class != null ? s.Class.Name : "")
            .ThenBy(s => s.Section != null ? s.Section.Name : "")
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        int suspendedStudentsInScope = allScopedStudents.Count(s => s.IsSuspended);
        var students = includeSuspended
            ? allScopedStudents
            : allScopedStudents.Where(s => !s.IsSuspended).ToList();

        var studentIds = students.Select(s => s.Id).ToList();
        var studentMap = students.ToDictionary(s => s.Id);

        if (!studentIds.Any())
        {
            return Ok(new
            {
                cycleType,
                periodLabel,
                branchName = resolvedBranchName,
                summary = new
                {
                    totalStudents = 0,
                    studentsWithDues = 0,
                    receiptsCount = 0,
                    suspendedCount = suspendedStudentsInScope,
                    totalInvoiced = 0m,
                    totalAdvanceAdjusted = 0m,
                    totalPaid = 0m,
                    totalBalanceDue = 0m
                },
                dueSlips = new List<object>(),
                receipts = new List<object>(),
                registerRows = new List<object>()
            });
        }

        var allInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Where(i => i.TenantId == tenantId && studentIds.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        bool IsInvoiceInCycle(FeeInvoice inv)
        {
            return targetMonths.Any(tm => FeeInvoice.CheckCoversPeriod(inv.InvoiceNumber, inv.Title, inv.DueDate, tm.Year, tm.Month));
        }

        bool IsInvoiceBeforeOrInCycle(FeeInvoice inv)
        {
            if (IsInvoiceInCycle(inv)) return true;
            return inv.DueDate <= periodEndUtc;
        }

        var relevantInvoices = allInvoices
            .Where(inv => includeArrears ? IsInvoiceBeforeOrInCycle(inv) : IsInvoiceInCycle(inv))
            .ToList();

        var invoiceIds = allInvoices.Select(i => i.Id).ToList();
        var allPayments = await _dbContext.FeePayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && invoiceIds.Contains(p.InvoiceId))
            .OrderByDescending(p => p.PaymentDate)
            .ToListAsync();

        var invoiceById = allInvoices.ToDictionary(i => i.Id);

        var cyclePayments = allPayments
            .Where(p =>
                (p.PaymentDate >= periodStartUtc.AddHours(-6) && p.PaymentDate <= periodEndUtc.AddHours(6)) ||
                (invoiceById.TryGetValue(p.InvoiceId, out var inv) && IsInvoiceInCycle(inv)))
            .ToList();

        var dueSlipEntries = new List<(object Dto, string StudentName, string RollNumber, string ClassName, string ParentName, decimal TotalInvoiced, decimal AdvanceAdjusted, decimal PaidAmount, decimal BalanceDue, string SearchBlob, bool HasSiblingDues, string FamilyGroupKey, decimal FamilyTotalDue)>();
        var registerEntries = new List<(object Dto, string StudentName, string RollNumber, string ClassName, string ParentName, int MonthsCount, decimal TotalInvoiced, decimal AdvanceAdjusted, decimal TotalPaid, decimal BalanceDue, string Status, string SearchBlob, bool HasSiblingDues, string FamilyGroupKey, decimal FamilyTotalDue)>();

        // ── Sibling & Family Dues Lookup across all active students of the tenant ──
        static string NormalizePhone10(string? rawPhone)
        {
            if (string.IsNullOrWhiteSpace(rawPhone)) return "";
            var digits = new string(rawPhone.Where(char.IsDigit).ToArray());
            if (digits.Length == 12 && digits.StartsWith("91")) digits = digits.Substring(2);
            return digits.Length == 10 ? digits : "";
        }

        var allTenantActiveStudents = await _dbContext.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive && (includeSuspended || !s.IsSuspended))
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? "",
                AdmissionNumber = s.AdmissionNumber ?? s.SchoolRollNumber ?? s.RollNumber ?? "",
                ClassName = s.Class != null ? s.Class.Name : "",
                SectionName = s.Section != null ? s.Section.Name : "",
                BatchName = s.Batch != null ? s.Batch.Name : "",
                s.ParentWhatsAppPhone
            })
            .ToListAsync();

        var allTenantSibLinks = await _dbContext.StudentSiblings.AsNoTracking()
            .Where(l => l.TenantId == tenantId)
            .ToListAsync();

        var rawTenantUnpaidInvoicesList = await _dbContext.FeeInvoices.AsNoTracking()
            .Where(i => i.TenantId == tenantId && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount)
            .Include(i => i.Items)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        // Keep sibling family dues strictly aligned with the selected demand bill cutoff (excludes future Auto-Pilot bills like Jan 2027)
        var allTenantUnpaidInvoicesList = rawTenantUnpaidInvoicesList
            .Where(inv => includeArrears ? IsInvoiceBeforeOrInCycle(inv) : IsInvoiceInCycle(inv))
            .ToList();

        var allTenantUnpaidInvoicesByStudent = allTenantUnpaidInvoicesList
            .GroupBy(i => i.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var allTenantUnpaidDues = allTenantUnpaidInvoicesByStudent
            .ToDictionary(kv => kv.Key, kv => kv.Value.Sum(x => x.TotalAmount - x.PaidAmount));

        var phoneToStudentsMap = allTenantActiveStudents
            .Select(s => new { Student = s, NormPhone = NormalizePhone10(s.ParentWhatsAppPhone) })
            .Where(x => x.NormPhone.Length == 10)
            .GroupBy(x => x.NormPhone)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Student).ToList());

        var activeStudentById = allTenantActiveStudents.ToDictionary(s => s.Id);

        decimal grandInvoiced = 0m;
        decimal grandAdvanceAdj = 0m;
        decimal grandPaid = 0m;
        decimal grandDue = 0m;

        foreach (var st in students)
        {
            var stInvoices = relevantInvoices.Where(i => i.StudentId == st.Id).ToList();
            if (!stInvoices.Any()) continue;

            decimal stInvoiced = stInvoices.Sum(i => i.TotalAmount);
            decimal stAdvAdj = stInvoices.Sum(i => i.AdvanceAdjustedAmount);
            decimal stCashPaid = stInvoices.Sum(i => Math.Max(0m, i.PaidAmount - i.AdvanceAdjustedAmount));
            decimal stDue = stInvoices.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));

            grandInvoiced += stInvoiced;
            grandAdvanceAdj += stAdvAdj;
            grandPaid += stCashPaid;
            grandDue += stDue;

            string divLabel = st.IsSchoolStudent && st.IsCoachingStudent ? "Hybrid"
                : st.IsCoachingStudent ? "Coaching" : "School";

            var unpaidInvoices = stInvoices
                .Where(i => (i.TotalAmount - i.PaidAmount) > 0)
                .ToList();

            var invoiceBreakdowns = stInvoices.Select(inv =>
            {
                int m = inv.DueDate.Month;
                int y = inv.DueDate.Year;
                decimal bal = Math.Max(0m, inv.TotalAmount - inv.PaidAmount);
                decimal cashPaidOnInv = Math.Max(0m, inv.PaidAmount - inv.AdvanceAdjustedAmount);
                string resolvedPeriod = ResolveInvoicePeriod(inv.Title, inv.InvoiceNumber, inv.DueDate, monthNames);
                var heads = inv.Items != null && inv.Items.Any()
                    ? inv.Items.Select(li => new
                    {
                        headName = li.HeadName,
                        amount = li.Amount
                    }).ToList<object>()
                    : new List<object>
                    {
                        new { headName = string.IsNullOrWhiteSpace(inv.Title) ? $"Fee ({resolvedPeriod})" : inv.Title, amount = inv.TotalAmount }
                    };

                return new
                {
                    invoiceId = inv.Id,
                    invoiceNumber = inv.InvoiceNumber,
                    title = string.IsNullOrWhiteSpace(inv.Title) ? $"Tuition & Academic Fee ({resolvedPeriod})" : inv.Title,
                    period = resolvedPeriod,
                    isArrear = !IsInvoiceInCycle(inv),
                    dueDate = inv.DueDate,
                    baseAmount = inv.TotalAmount,
                    discountAmount = 0m,
                    lateFeeAmount = 0m,
                    finalAmount = inv.TotalAmount,
                    advanceAdjustedAmount = inv.AdvanceAdjustedAmount,
                    advanceAdjustedFromReceipt = inv.AdvanceAdjustedFromReceipt,
                    paidAmount = cashPaidOnInv,
                    balanceDue = bal,
                    status = inv.Status.ToString(),
                    heads
                };
            }).ToList();

            string statusStr = stDue <= 0 ? "Paid" : (stCashPaid > 0 || stAdvAdj > 0 ? "Partial" : "Unpaid");
            string periodsSummaryStr = string.Join(", ", invoiceBreakdowns.Select(b => b.period).Distinct());
            string invNumsBlob = string.Join(" ", invoiceBreakdowns.Select(b => b.invoiceNumber));

            // Resolve Siblings & Family Due Summary for this student
            var normPhone = NormalizePhone10(st.ParentWhatsAppPhone);
            var siblingIdsSet = new HashSet<Guid>();
            foreach (var link in allTenantSibLinks)
            {
                if (link.StudentId == st.Id) siblingIdsSet.Add(link.SiblingStudentId);
                else if (link.SiblingStudentId == st.Id) siblingIdsSet.Add(link.StudentId);
            }
            if (normPhone.Length == 10 && phoneToStudentsMap.TryGetValue(normPhone, out var samePhoneList))
            {
                foreach (var sp in samePhoneList)
                {
                    if (sp.Id != st.Id) siblingIdsSet.Add(sp.Id);
                }
            }

            var ownDiscountPct = allTenantSibLinks
                .Where(l => l.StudentId == st.Id)
                .Select(l => (decimal?)l.DiscountPercent)
                .Max() ?? 0m;

            var siblingsInfoList = siblingIdsSet
                .Where(sid => activeStudentById.ContainsKey(sid))
                .Select(sid =>
                {
                    var sibObj = activeStudentById[sid];
                    allTenantUnpaidDues.TryGetValue(sid, out var sibBalDue);
                    var sibDisc = allTenantSibLinks
                        .Where(l => l.StudentId == sid)
                        .Select(l => (decimal?)l.DiscountPercent)
                        .Max() ?? 0m;
                    var sibUnpaidInvs = allTenantUnpaidInvoicesByStudent.TryGetValue(sid, out var sInvList)
                        ? sInvList.Select(inv =>
                        {
                            decimal bal = Math.Max(0m, inv.TotalAmount - inv.PaidAmount);
                            decimal cashPaidOnInv = Math.Max(0m, inv.PaidAmount - inv.AdvanceAdjustedAmount);
                            string resolvedPeriod = ResolveInvoicePeriod(inv.Title, inv.InvoiceNumber, inv.DueDate, monthNames);
                            var heads = inv.Items != null && inv.Items.Any()
                                ? inv.Items.Select(li => new
                                {
                                    headName = li.HeadName,
                                    amount = li.Amount
                                }).ToList<object>()
                                : new List<object>
                                {
                                    new { headName = string.IsNullOrWhiteSpace(inv.Title) ? $"Fee ({resolvedPeriod})" : inv.Title, amount = inv.TotalAmount }
                                };
                            return new
                            {
                                invoiceId = inv.Id,
                                invoiceNumber = inv.InvoiceNumber,
                                title = string.IsNullOrWhiteSpace(inv.Title) ? $"Tuition & Academic Fee ({resolvedPeriod})" : inv.Title,
                                period = resolvedPeriod,
                                isArrear = !IsInvoiceInCycle(inv),
                                dueDate = inv.DueDate,
                                baseAmount = inv.TotalAmount,
                                discountAmount = 0m,
                                lateFeeAmount = 0m,
                                finalAmount = inv.TotalAmount,
                                advanceAdjustedAmount = inv.AdvanceAdjustedAmount,
                                advanceAdjustedFromReceipt = inv.AdvanceAdjustedFromReceipt,
                                paidAmount = cashPaidOnInv,
                                balanceDue = bal,
                                status = inv.Status.ToString(),
                                heads
                            };
                        }).ToList()
                        : new();
                    return new
                    {
                        studentId = sibObj.Id,
                        studentName = sibObj.StudentName,
                        rollNumber = sibObj.RollNumber,
                        admissionNumber = sibObj.AdmissionNumber,
                        className = sibObj.ClassName,
                        sectionName = sibObj.SectionName,
                        batchName = sibObj.BatchName,
                        balanceDue = sibBalDue,
                        discountPercent = sibDisc,
                        invoices = sibUnpaidInvs
                    };
                })
                .OrderBy(s => s.studentName)
                .ToList();

            decimal siblingsDueSum = siblingsInfoList.Sum(s => s.balanceDue);
            decimal familyTotalDue = stDue + siblingsDueSum;
            bool hasSiblingDues = siblingsInfoList.Any(s => s.balanceDue > 0);
            var allFamilyIds = siblingIdsSet.Append(st.Id).OrderBy(id => id).ToList();
            string familyGroupKey = siblingsInfoList.Count > 0
                ? string.Join("_", allFamilyIds)
                : st.Id.ToString();
            string sibNamesBlob = string.Join(" ", siblingsInfoList.Select(s => $"{s.studentName} {s.className}"));
            string stSearchBlob = $"{st.StudentName} {st.RollNumber} {st.AdmissionNumber} {st.Class?.Name} {st.Section?.Name} {st.Batch?.Name} {st.ParentName} {st.ParentWhatsAppPhone} {divLabel} {statusStr} {periodsSummaryStr} {invNumsBlob} {sibNamesBlob}".ToLowerInvariant();

            var regDto = new
            {
                studentId = st.Id,
                studentName = st.StudentName,
                rollNumber = st.RollNumber,
                admissionNumber = st.AdmissionNumber ?? st.RollNumber,
                className = st.Class?.Name ?? "",
                sectionName = st.Section?.Name ?? "",
                batchName = st.Batch?.Name ?? "",
                division = divLabel,
                parentName = st.ParentName,
                parentPhone = st.ParentWhatsAppPhone,
                monthsCount = stInvoices.Count,
                periodsSummary = periodsSummaryStr,
                totalInvoiced = stInvoiced,
                advanceAdjusted = stAdvAdj,
                totalPaid = stCashPaid,
                balanceDue = stDue,
                advanceWalletBalance = st.AdvanceBalance,
                status = statusStr,
                isSuspended = st.IsSuspended,
                suspensionReason = st.SuspensionReason,
                siblingDiscountPercent = ownDiscountPct,
                familyGroupKey,
                familyTotalDue,
                hasSiblings = siblingsInfoList.Count > 0,
                hasSiblingDues,
                siblingsInfo = siblingsInfoList
            };
            if (includePaidInRegister || stDue > 0)
            {
                registerEntries.Add((regDto, st.StudentName ?? "", st.RollNumber ?? "", st.Class?.Name ?? "", st.ParentName ?? "", stInvoices.Count, stInvoiced, stAdvAdj, stCashPaid, stDue, statusStr, stSearchBlob, hasSiblingDues, familyGroupKey, familyTotalDue));
            }

            if (unpaidInvoices.Any())
            {
                var unpaidBreakdowns = invoiceBreakdowns.Where(b => b.balanceDue > 0).ToList();
                decimal slipInvoiced = unpaidInvoices.Sum(i => i.TotalAmount);
                decimal slipAdv = unpaidInvoices.Sum(i => i.AdvanceAdjustedAmount);
                decimal slipPaid = unpaidInvoices.Sum(i => Math.Max(0m, i.PaidAmount - i.AdvanceAdjustedAmount));
                var dueDto = new
                {
                    studentId = st.Id,
                    studentName = st.StudentName,
                    rollNumber = st.RollNumber,
                    admissionNumber = st.AdmissionNumber ?? st.RollNumber,
                    className = st.Class?.Name ?? "",
                    sectionName = st.Section?.Name ?? "",
                    batchName = st.Batch?.Name ?? "",
                    division = divLabel,
                    parentName = st.ParentName,
                    parentPhone = st.ParentWhatsAppPhone,
                    branchName = resolvedBranchName,
                    periodLabel,
                    totalInvoiced = slipInvoiced,
                    advanceAdjusted = slipAdv,
                    paidAmount = slipPaid,
                    totalBalanceDue = stDue,
                    advanceWalletBalance = st.AdvanceBalance,
                    isSuspended = st.IsSuspended,
                    suspensionReason = st.SuspensionReason,
                    siblingDiscountPercent = ownDiscountPct,
                    familyGroupKey,
                    familyTotalDue,
                    hasSiblings = siblingsInfoList.Count > 0,
                    hasSiblingDues,
                    siblingsInfo = siblingsInfoList,
                    invoices = unpaidBreakdowns
                };
                dueSlipEntries.Add((dueDto, st.StudentName ?? "", st.RollNumber ?? "", st.Class?.Name ?? "", st.ParentName ?? "", slipInvoiced, slipAdv, slipPaid, stDue, stSearchBlob, hasSiblingDues, familyGroupKey, familyTotalDue));
            }
        }

        var receiptEntries = cyclePayments
            .GroupBy(p => string.IsNullOrWhiteSpace(p.ReceiptNumber) ? p.Id.ToString() : p.ReceiptNumber)
            .Select(g =>
            {
                var firstPay = g.First();
                invoiceById.TryGetValue(firstPay.InvoiceId, out var firstInv);
                var st = firstInv != null && studentMap.TryGetValue(firstInv.StudentId, out var s) ? s : null;
                if (st == null) return default;

                string divLabel = st.IsSchoolStudent && st.IsCoachingStudent ? "Hybrid"
                    : st.IsCoachingStudent ? "Coaching" : "School";

                var lineItems = new List<object>();
                int idx = 1;
                decimal totalInvDemand = 0m;
                decimal totalAdvAdjOnInv = 0m;
                string? advRef = null;
                var coveredPeriods = new List<string>();

                foreach (var p in g)
                {
                    if (invoiceById.TryGetValue(p.InvoiceId, out var inv))
                    {
                        int m = inv.DueDate.Month;
                        int y = inv.DueDate.Year;
                        string per = ResolveInvoicePeriod(inv.Title, inv.InvoiceNumber, inv.DueDate, monthNames);
                        if (!coveredPeriods.Contains(per)) coveredPeriods.Add(per);

                        totalInvDemand += inv.TotalAmount;
                        totalAdvAdjOnInv += inv.AdvanceAdjustedAmount;
                        if (string.IsNullOrWhiteSpace(advRef) && !string.IsNullOrWhiteSpace(inv.AdvanceAdjustedFromReceipt))
                            advRef = inv.AdvanceAdjustedFromReceipt;

                        if (inv.Items != null && inv.Items.Any() && g.Count() == 1 && Math.Abs(p.AmountPaid - p.AdvanceDepositAmount - (inv.TotalAmount - inv.AdvanceAdjustedAmount)) < 1m)
                        {
                            foreach (var li in inv.Items)
                            {
                                lineItems.Add(new
                                {
                                    index = idx++,
                                    particulars = $"{li.HeadName} ({per})",
                                    invoiceNumber = inv.InvoiceNumber,
                                    amount = li.Amount
                                });
                            }
                        }
                        else
                        {
                            decimal allocatedToBill = Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount);
                            lineItems.Add(new
                            {
                                index = idx++,
                                particulars = string.IsNullOrWhiteSpace(inv.Title) ? $"Academic & Tuition Fee ({per})" : inv.Title,
                                invoiceNumber = inv.InvoiceNumber,
                                amount = allocatedToBill > 0 ? allocatedToBill : p.AmountPaid
                            });
                        }
                    }
                }

                decimal totalAdvanceDeposit = g.Sum(x => x.AdvanceDepositAmount);
                if (totalAdvanceDeposit > 0)
                {
                    lineItems.Add(new
                    {
                        index = idx++,
                        particulars = "Advance Fee Paid (अग्रिम शुल्क जमा — Auto-Adjusts in Next Month Bill)",
                        invoiceNumber = "ADV-WALLET",
                        amount = totalAdvanceDeposit
                    });
                }

                decimal studentRemainingDue = allInvoices
                    .Where(i => i.StudentId == st.Id)
                    .Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));

                string rcpPeriodLbl = coveredPeriods.Any() ? string.Join(", ", coveredPeriods) : periodLabel;
                string invNums = string.Join(", ", g.Select(p => invoiceById.TryGetValue(p.InvoiceId, out var iv) ? iv.InvoiceNumber : "").Where(s => !string.IsNullOrEmpty(s)).Distinct());
                decimal rcpPaid = g.Sum(x => x.AmountPaid);
                string modeStr = firstPay.Mode.ToString();
                string rcpBlob = $"{firstPay.ReceiptNumber} {st.StudentName} {st.RollNumber} {st.AdmissionNumber} {st.Class?.Name} {st.Section?.Name} {st.Batch?.Name} {st.ParentName} {st.ParentWhatsAppPhone} {rcpPeriodLbl} {invNums} {modeStr} {firstPay.TransactionRef}".ToLowerInvariant();

                object dtoObj = new
                {
                    paymentId = firstPay.Id,
                    receiptNumber = firstPay.ReceiptNumber,
                    paymentDate = firstPay.PaymentDate,
                    paymentMode = modeStr,
                    transactionRef = firstPay.TransactionRef ?? "",
                    remarks = firstPay.Remarks ?? "",
                    studentId = st.Id,
                    studentName = st.StudentName,
                    rollNumber = st.RollNumber,
                    admissionNumber = st.AdmissionNumber ?? st.RollNumber,
                    isSuspended = st.IsSuspended,
                    suspensionReason = st.SuspensionReason,
                    className = st.Class?.Name ?? "",
                    sectionName = st.Section?.Name ?? "",
                    batchName = st.Batch?.Name ?? "",
                    division = divLabel,
                    parentName = st.ParentName,
                    parentPhone = st.ParentWhatsAppPhone,
                    branchName = resolvedBranchName,
                    periodLabel = rcpPeriodLbl,
                    invoiceNumbers = invNums,
                    amountPaid = rcpPaid,
                    advanceDepositAmount = totalAdvanceDeposit,
                    advanceAdjustedAmount = totalAdvAdjOnInv,
                    advanceAdjustedFromReceipt = advRef,
                    remainingDue = studentRemainingDue,
                    studentAdvanceBalance = st.AdvanceBalance,
                    lineItems
                };

                return (
                    Valid: true,
                    Dto: dtoObj,
                    ReceiptNumber: firstPay.ReceiptNumber ?? "",
                    PaymentDate: firstPay.PaymentDate,
                    StudentName: st.StudentName ?? "",
                    ClassName: st.Class?.Name ?? "",
                    PeriodLabel: rcpPeriodLbl,
                    PaymentMode: modeStr,
                    AmountPaid: rcpPaid,
                    AdvanceDeposit: totalAdvanceDeposit,
                    RemainingDue: studentRemainingDue,
                    SearchBlob: rcpBlob
                );
            })
            .Where(r => r.Valid)
            .ToList();

        // 1. Server-Side Search Filtering
        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            string q = searchTerm.Trim().ToLowerInvariant();
            dueSlipEntries = dueSlipEntries.Where(x => x.SearchBlob.Contains(q)).ToList();
            receiptEntries = receiptEntries.Where(x => x.SearchBlob.Contains(q)).ToList();
            registerEntries = registerEntries.Where(x => x.SearchBlob.Contains(q)).ToList();
        }

        // 2. Server-Side Column Sorting & Sibling Family Grouping
        if (groupSiblingsFirst)
        {
            dueSlipEntries = dueSlipEntries
                .OrderByDescending(x => x.HasSiblingDues)
                .ThenByDescending(x => x.FamilyTotalDue)
                .ThenBy(x => x.FamilyGroupKey)
                .ThenByDescending(x => x.BalanceDue)
                .ThenBy(x => x.StudentName)
                .ToList();

            registerEntries = registerEntries
                .OrderByDescending(x => x.HasSiblingDues)
                .ThenByDescending(x => x.FamilyTotalDue)
                .ThenBy(x => x.FamilyGroupKey)
                .ThenByDescending(x => x.BalanceDue)
                .ThenBy(x => x.StudentName)
                .ToList();
        }
        else
        {
            dueSlipEntries = dueSlipEntries.OrderByDescending(x => x.BalanceDue).ThenByDescending(x => x.TotalInvoiced).ThenBy(x => x.StudentName).ToList();
            registerEntries = registerEntries.OrderByDescending(x => x.BalanceDue).ThenByDescending(x => x.TotalInvoiced).ThenBy(x => x.StudentName).ToList();
        }
        receiptEntries = receiptEntries.OrderByDescending(x => x.RemainingDue).ThenByDescending(x => x.AmountPaid).ThenByDescending(x => x.PaymentDate).ToList();

        // Direct Search Priority: when user searches a name (e.g. "Shivani kumari"), bring direct StudentName matches to the very top above sibling/parent matches
        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            string qRank = searchTerm.Trim().ToLowerInvariant();
            int GetNameMatchRank(string? candidateName)
            {
                string n = (candidateName ?? "").Trim().ToLowerInvariant();
                if (n == qRank) return 0;
                if (n.StartsWith(qRank)) return 1;
                if (n.Contains(qRank)) return 2;
                return 3;
            }
            dueSlipEntries = dueSlipEntries.OrderBy(x => GetNameMatchRank(x.StudentName)).ToList();
            registerEntries = registerEntries.OrderBy(x => GetNameMatchRank(x.StudentName)).ToList();
            receiptEntries = receiptEntries.OrderBy(x => GetNameMatchRank(x.StudentName)).ToList();
        }

        string sortKey = (sortBy ?? "").Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(sortKey))
        {
            dueSlipEntries = (sortKey, sortDescending) switch
            {
                ("studentname", false) => dueSlipEntries.OrderBy(x => x.StudentName).ToList(),
                ("studentname", true) => dueSlipEntries.OrderByDescending(x => x.StudentName).ToList(),
                ("rollnumber", false) => dueSlipEntries.OrderBy(x => x.RollNumber).ToList(),
                ("rollnumber", true) => dueSlipEntries.OrderByDescending(x => x.RollNumber).ToList(),
                ("classname", false) => dueSlipEntries.OrderBy(x => x.ClassName).ThenBy(x => x.StudentName).ToList(),
                ("classname", true) => dueSlipEntries.OrderByDescending(x => x.ClassName).ThenBy(x => x.StudentName).ToList(),
                ("parentname", false) => dueSlipEntries.OrderBy(x => x.ParentName).ToList(),
                ("parentname", true) => dueSlipEntries.OrderByDescending(x => x.ParentName).ToList(),
                ("totalinvoiced", false) => dueSlipEntries.OrderBy(x => x.TotalInvoiced).ToList(),
                ("totalinvoiced", true) => dueSlipEntries.OrderByDescending(x => x.TotalInvoiced).ToList(),
                ("advanceadjusted", false) => dueSlipEntries.OrderBy(x => x.AdvanceAdjusted).ToList(),
                ("advanceadjusted", true) => dueSlipEntries.OrderByDescending(x => x.AdvanceAdjusted).ToList(),
                ("paidamount", false) => dueSlipEntries.OrderBy(x => x.PaidAmount).ToList(),
                ("paidamount", true) => dueSlipEntries.OrderByDescending(x => x.PaidAmount).ToList(),
                ("totalbalancedue" or "balancedue", false) => dueSlipEntries.OrderBy(x => x.BalanceDue).ToList(),
                ("totalbalancedue" or "balancedue", true) => dueSlipEntries.OrderByDescending(x => x.BalanceDue).ToList(),
                _ => dueSlipEntries
            };

            receiptEntries = (sortKey, sortDescending) switch
            {
                ("receiptnumber", false) => receiptEntries.OrderBy(x => x.ReceiptNumber).ToList(),
                ("receiptnumber", true) => receiptEntries.OrderByDescending(x => x.ReceiptNumber).ToList(),
                ("paymentdate", false) => receiptEntries.OrderBy(x => x.PaymentDate).ToList(),
                ("paymentdate", true) => receiptEntries.OrderByDescending(x => x.PaymentDate).ToList(),
                ("studentname", false) => receiptEntries.OrderBy(x => x.StudentName).ToList(),
                ("studentname", true) => receiptEntries.OrderByDescending(x => x.StudentName).ToList(),
                ("classname", false) => receiptEntries.OrderBy(x => x.ClassName).ThenBy(x => x.StudentName).ToList(),
                ("classname", true) => receiptEntries.OrderByDescending(x => x.ClassName).ThenBy(x => x.StudentName).ToList(),
                ("periodlabel", false) => receiptEntries.OrderBy(x => x.PeriodLabel).ToList(),
                ("periodlabel", true) => receiptEntries.OrderByDescending(x => x.PeriodLabel).ToList(),
                ("paymentmode", false) => receiptEntries.OrderBy(x => x.PaymentMode).ToList(),
                ("paymentmode", true) => receiptEntries.OrderByDescending(x => x.PaymentMode).ToList(),
                ("amountpaid", false) => receiptEntries.OrderBy(x => x.AmountPaid).ToList(),
                ("amountpaid", true) => receiptEntries.OrderByDescending(x => x.AmountPaid).ToList(),
                ("advancedepositamount", false) => receiptEntries.OrderBy(x => x.AdvanceDeposit).ToList(),
                ("advancedepositamount", true) => receiptEntries.OrderByDescending(x => x.AdvanceDeposit).ToList(),
                ("remainingdue", false) => receiptEntries.OrderBy(x => x.RemainingDue).ToList(),
                ("remainingdue", true) => receiptEntries.OrderByDescending(x => x.RemainingDue).ToList(),
                _ => receiptEntries
            };

            registerEntries = (sortKey, sortDescending) switch
            {
                ("studentname", false) => registerEntries.OrderBy(x => x.StudentName).ToList(),
                ("studentname", true) => registerEntries.OrderByDescending(x => x.StudentName).ToList(),
                ("rollnumber", false) => registerEntries.OrderBy(x => x.RollNumber).ToList(),
                ("rollnumber", true) => registerEntries.OrderByDescending(x => x.RollNumber).ToList(),
                ("classname", false) => registerEntries.OrderBy(x => x.ClassName).ThenBy(x => x.StudentName).ToList(),
                ("classname", true) => registerEntries.OrderByDescending(x => x.ClassName).ThenBy(x => x.StudentName).ToList(),
                ("parentname", false) => registerEntries.OrderBy(x => x.ParentName).ToList(),
                ("parentname", true) => registerEntries.OrderByDescending(x => x.ParentName).ToList(),
                ("monthscount", false) => registerEntries.OrderBy(x => x.MonthsCount).ToList(),
                ("monthscount", true) => registerEntries.OrderByDescending(x => x.MonthsCount).ToList(),
                ("totalinvoiced", false) => registerEntries.OrderBy(x => x.TotalInvoiced).ToList(),
                ("totalinvoiced", true) => registerEntries.OrderByDescending(x => x.TotalInvoiced).ToList(),
                ("advanceadjusted", false) => registerEntries.OrderBy(x => x.AdvanceAdjusted).ToList(),
                ("advanceadjusted", true) => registerEntries.OrderByDescending(x => x.AdvanceAdjusted).ToList(),
                ("totalpaid" or "paidamount", false) => registerEntries.OrderBy(x => x.TotalPaid).ToList(),
                ("totalpaid" or "paidamount", true) => registerEntries.OrderByDescending(x => x.TotalPaid).ToList(),
                ("balancedue" or "totalbalancedue", false) => registerEntries.OrderBy(x => x.BalanceDue).ToList(),
                ("balancedue" or "totalbalancedue", true) => registerEntries.OrderByDescending(x => x.BalanceDue).ToList(),
                ("status", false) => registerEntries.OrderBy(x => x.Status).ToList(),
                ("status", true) => registerEntries.OrderByDescending(x => x.Status).ToList(),
                _ => registerEntries
            };
        }

        int dueSlipsTotalCount = dueSlipEntries.Count;
        int receiptsTotalCount = receiptEntries.Count;
        int registerTotalCount = registerEntries.Count;

        int safePage = Math.Max(1, pageNumber);
        int safeSize = Math.Clamp(pageSize, 1, 1000);
        int skip = (safePage - 1) * safeSize;

        var pagedDueSlips = fetchAll
            ? dueSlipEntries.Select(x => x.Dto).ToList()
            : dueSlipEntries.Skip(skip).Take(safeSize).Select(x => x.Dto).ToList();

        var pagedReceipts = fetchAll
            ? receiptEntries.Select(x => x.Dto).ToList()
            : receiptEntries.Skip(skip).Take(safeSize).Select(x => x.Dto).ToList();

        var pagedRegisterRows = fetchAll
            ? registerEntries.Select(x => x.Dto).ToList()
            : registerEntries.Skip(skip).Take(safeSize).Select(x => x.Dto).ToList();

        // Dynamic Available Years from Database (Zero Hardcoding)
        var invoiceYears = await _dbContext.FeeInvoices.AsNoTracking()
            .Where(i => i.TenantId == tenantId)
            .Select(i => i.DueDate.Year)
            .Distinct()
            .ToListAsync();

        var paymentYears = await _dbContext.FeePayments.AsNoTracking()
            .Where(p => p.TenantId == tenantId)
            .Select(p => p.PaymentDate.Year)
            .Distinct()
            .ToListAsync();

        int currentSessionStart = nowIst.Month >= 4 ? nowIst.Year : nowIst.Year - 1;
        var dynamicYears = invoiceYears
            .Concat(paymentYears)
            .Append(nowIst.Year)
            .Append(currentSessionStart)
            .Append(currentSessionStart + 1)
            .Distinct()
            .OrderByDescending(y => y)
            .ToList();

        return Ok(new
        {
            cycleType,
            periodLabel,
            branchName = resolvedBranchName,
            availableYears = dynamicYears,
            summary = new
            {
                totalStudents = registerTotalCount,
                studentsWithDues = dueSlipsTotalCount,
                receiptsCount = receiptsTotalCount,
                suspendedCount = suspendedStudentsInScope,
                totalInvoiced = grandInvoiced,
                totalAdvanceAdjusted = grandAdvanceAdj,
                totalPaid = grandPaid,
                totalBalanceDue = grandDue
            },
            pagination = new
            {
                pageNumber = safePage,
                pageSize = safeSize,
                dueSlipsTotalCount,
                receiptsTotalCount,
                registerTotalCount
            },
            dueSlips = pagedDueSlips,
            receipts = pagedReceipts,
            registerRows = pagedRegisterRows
        });
    }

    private async Task<string> BuildTenantDemandBillUrlAsync(
        Guid tenantId,
        Guid studentId,
        string cycleType,
        int? year,
        int? month,
        int? quarter,
        int? halfYear,
        bool includeArrears,
        bool family)
    {
        var baseUrl = await _dbContext.Tenants
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(t => t.Id == tenantId)
            .Select(t => t.Website)
            .FirstOrDefaultAsync();

        var normalizedBase = (baseUrl ?? string.Empty).Trim().TrimEnd('/');
        if (!string.IsNullOrWhiteSpace(normalizedBase))
        {
            if (!normalizedBase.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
                !normalizedBase.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                normalizedBase = $"https://{normalizedBase}";
            }
        }
        else
        {
            normalizedBase = $"{Request.Scheme}://{Request.Host}";
        }

        var qs = new List<string>
        {
            $"cycle={Uri.EscapeDataString(cycleType ?? "Monthly")}",
            $"includeArrears={(includeArrears ? "true" : "false")}",
            $"family={(family ? "1" : "0")}"
        };
        if (year.HasValue) qs.Add($"year={year.Value}");
        if (month.HasValue) qs.Add($"month={month.Value}");
        if (quarter.HasValue) qs.Add($"quarter={quarter.Value}");
        if (halfYear.HasValue) qs.Add($"halfYear={halfYear.Value}");

        return $"{normalizedBase}/demand-bill/{studentId}?{string.Join("&", qs)}";
    }

    [HttpGet("demand-bill-whatsapp-status")]
    public async Task<ActionResult> GetDemandBillWhatsAppStatus()
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        return Ok(new
        {
            enabled = settings?.WhatsAppDemandBillOnPrintEnabled ?? false,
            templateName = settings?.WhatsAppDemandBillTemplateName,
            fallbackTemplateName = settings?.WhatsAppFeeReminderTemplateName,
            hasTemplate = !string.IsNullOrWhiteSpace(settings?.WhatsAppDemandBillTemplateName)
                || !string.IsNullOrWhiteSpace(settings?.WhatsAppFeeReminderTemplateName)
        });
    }

    [HttpGet("public-demand-bill/{studentId:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult> GetPublicDemandBill(
        Guid studentId,
        [FromQuery] string cycleType = "Monthly",
        [FromQuery] int? year = null,
        [FromQuery] int? month = null,
        [FromQuery] int? quarter = null,
        [FromQuery] int? halfYear = null,
        [FromQuery] bool includeArrears = true,
        [FromQuery] bool family = true)
    {
        var primary = await _dbContext.Students
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == studentId && s.IsActive);

        if (primary == null)
            return NotFound(new { message = "Demand Bill not found or student is inactive." });

        var tenantId = primary.TenantId;
        var tenant = await _dbContext.Tenants
            .AsNoTracking()
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.Id == tenantId);

        var nowIst = DateTime.UtcNow.AddHours(5.5);
        int baseYear = year ?? (nowIst.Month >= 4 ? nowIst.Year : nowIst.Year - 1);
        var monthNames = new[] { "", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" };
        var targetMonths = new List<(int Month, int Year)>();
        string periodLabel;

        string cycleNorm = (cycleType ?? "Monthly").Trim().ToLowerInvariant();
        if (cycleNorm == "quarterly")
        {
            int q = quarter ?? 1;
            if (q == 1) { targetMonths.AddRange(new[] { (4, baseYear), (5, baseYear), (6, baseYear) }); periodLabel = $"Quarter 1 (Apr – Jun {baseYear})"; }
            else if (q == 2) { targetMonths.AddRange(new[] { (7, baseYear), (8, baseYear), (9, baseYear) }); periodLabel = $"Quarter 2 (Jul – Sep {baseYear})"; }
            else if (q == 3) { targetMonths.AddRange(new[] { (10, baseYear), (11, baseYear), (12, baseYear) }); periodLabel = $"Quarter 3 (Oct – Dec {baseYear})"; }
            else { targetMonths.AddRange(new[] { (1, baseYear + 1), (2, baseYear + 1), (3, baseYear + 1) }); periodLabel = $"Quarter 4 (Jan – Mar {baseYear + 1})"; }
        }
        else if (cycleNorm == "halfyearly" || cycleNorm == "half-yearly")
        {
            int hy = halfYear ?? 1;
            if (hy == 1) { for (int m = 4; m <= 9; m++) targetMonths.Add((m, baseYear)); periodLabel = $"Half-Yearly Term 1 (Apr – Sep {baseYear})"; }
            else { for (int m = 10; m <= 12; m++) targetMonths.Add((m, baseYear)); for (int m = 1; m <= 3; m++) targetMonths.Add((m, baseYear + 1)); periodLabel = $"Half-Yearly Term 2 (Oct {baseYear} – Mar {baseYear + 1})"; }
        }
        else if (cycleNorm == "yearly" || cycleNorm == "annual")
        {
            for (int m = 4; m <= 12; m++) targetMonths.Add((m, baseYear));
            for (int m = 1; m <= 3; m++) targetMonths.Add((m, baseYear + 1));
            periodLabel = $"Annual Session ({baseYear}–{(baseYear + 1) % 100:D2})";
        }
        else
        {
            int m = month ?? nowIst.Month;
            int y = year ?? nowIst.Year;
            targetMonths.Add((m, y));
            periodLabel = $"{monthNames[Math.Clamp(m, 1, 12)]} {y}";
        }

        var lastPair = targetMonths.Last();
        var periodEndUtc = new DateTime(lastPair.Year, lastPair.Month, DateTime.DaysInMonth(lastPair.Year, lastPair.Month), 23, 59, 59, DateTimeKind.Utc);

        var familyStudentIds = new HashSet<Guid> { primary.Id };
        if (family)
        {
            static string NormPhone(string? raw)
            {
                if (string.IsNullOrWhiteSpace(raw)) return "";
                var d = new string(raw.Where(char.IsDigit).ToArray());
                if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
                return d.Length == 10 ? d : "";
            }

            var sibLinks = await _dbContext.StudentSiblings
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(l => l.TenantId == tenantId && (l.StudentId == primary.Id || l.SiblingStudentId == primary.Id))
                .ToListAsync();

            foreach (var l in sibLinks)
            {
                familyStudentIds.Add(l.StudentId);
                familyStudentIds.Add(l.SiblingStudentId);
            }

            var pNorm = NormPhone(primary.ParentWhatsAppPhone);
            if (pNorm.Length == 10)
            {
                var samePhoneIds = await _dbContext.Students
                    .AsNoTracking()
                    .IgnoreQueryFilters()
                    .Where(s => s.TenantId == tenantId && s.IsActive && s.ParentWhatsAppPhone != null)
                    .Select(s => new { s.Id, s.ParentWhatsAppPhone })
                    .ToListAsync();

                foreach (var sp in samePhoneIds)
                {
                    if (NormPhone(sp.ParentWhatsAppPhone) == pNorm)
                        familyStudentIds.Add(sp.Id);
                }
            }
        }

        var familyStudents = await _dbContext.Students
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive && familyStudentIds.Contains(s.Id))
            .OrderBy(s => s.Id == primary.Id ? 0 : 1)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var invs = await _dbContext.FeeInvoices
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Include(i => i.Items)
            .Where(i => i.TenantId == tenantId && familyStudentIds.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        bool CoversTarget(FeeInvoice inv) =>
            targetMonths.Any(tm => FeeInvoice.CheckCoversPeriod(inv.InvoiceNumber, inv.Title, inv.DueDate, tm.Year, tm.Month));

        var filteredInvs = invs
            .Where(inv => includeArrears ? (CoversTarget(inv) || inv.DueDate <= periodEndUtc) : CoversTarget(inv))
            .ToList();

        var studentPayloads = familyStudents.Select(st =>
        {
            var stInvs = filteredInvs.Where(i => i.StudentId == st.Id).ToList();
            var invItems = stInvs.Select(i => new
            {
                invoiceId = i.Id,
                invoiceNumber = i.InvoiceNumber,
                title = string.IsNullOrWhiteSpace(i.Title) ? "Monthly Fee" : i.Title,
                periodLabel = ResolveInvoicePeriod(i.Title, i.InvoiceNumber, i.DueDate, monthNames),
                dueDate = i.DueDate,
                totalAmount = i.TotalAmount,
                advanceAdjusted = i.AdvanceAdjustedAmount,
                paidAmount = i.PaidAmount,
                balanceDue = Math.Max(0m, i.TotalAmount - i.PaidAmount),
                isArrear = !CoversTarget(i),
                items = (i.Items ?? new List<FeeInvoiceItem>()).Select(li => new
                {
                    headName = li.HeadName,
                    amount = li.Amount
                }).ToList()
            }).ToList();

            return new
            {
                studentId = st.Id,
                studentName = st.StudentName,
                admissionNumber = st.AdmissionNumber ?? st.RollNumber,
                rollNumber = st.SchoolRollNumber ?? st.RollNumber,
                className = st.Class?.Name ?? "",
                sectionName = st.Section?.Name ?? "",
                batchName = st.Batch?.Name ?? "",
                totalInvoiced = invItems.Sum(x => x.totalAmount),
                totalPaid = invItems.Sum(x => x.paidAmount),
                totalBalanceDue = invItems.Sum(x => x.balanceDue),
                invoices = invItems
            };
        }).Where(s => s.invoices.Any()).ToList();

        return Ok(new
        {
            instituteName = tenant?.Name ?? "Institute",
            instituteLogoUrl = tenant?.ProfilePhoto,
            instituteAddress = primary.Branch?.Address ?? tenant?.Address,
            institutePhone = primary.Branch?.ContactPhone ?? tenant?.ContactPhone,
            branchName = primary.Branch?.Name,
            upiId = tenant?.UpiId,
            parentName = primary.ParentName,
            parentPhone = primary.ParentWhatsAppPhone,
            periodLabel,
            generatedAtIst = nowIst,
            isCombinedFamily = studentPayloads.Count > 1,
            grandTotalDue = studentPayloads.Sum(s => s.totalBalanceDue),
            students = studentPayloads
        });
    }

    [HttpPost("send-bulk-demand-bills-whatsapp")]
    public async Task<ActionResult<SendBulkDemandBillsWhatsAppResultDto>> SendBulkDemandBillsWhatsApp(
        [FromBody] SendBulkDemandBillsWhatsAppRequest request)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        if (request.StudentIds == null || request.StudentIds.Count == 0)
            return BadRequest(new { message = "Please select at least one student." });

        var tenantId = _currentUser.TenantId;
        var effectiveBranchId = request.BranchId ?? _currentUser.BranchId;

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        if (settings == null || !settings.WhatsAppDemandBillOnPrintEnabled)
        {
            return Ok(new SendBulkDemandBillsWhatsAppResultDto(
                Enabled: false,
                TotalStudents: request.StudentIds.Count,
                UniqueFamilies: 0,
                SentCount: 0,
                SkippedNoPhoneCount: 0,
                FailedCount: 0,
                Message: "Demand Bill WhatsApp dispatch is currently OFF in Admin Settings."
            ));
        }

        var nowIst = DateTime.UtcNow.AddHours(5.5);
        int baseYear = request.Year ?? (nowIst.Month >= 4 ? nowIst.Year : nowIst.Year - 1);
        var monthNames = new[] { "", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" };
        var targetMonths = new List<(int Month, int Year)>();
        string periodLabel;

        string cycleNorm = (request.CycleType ?? "Monthly").Trim().ToLowerInvariant();
        if (cycleNorm == "quarterly")
        {
            int q = request.Quarter ?? 1;
            if (q == 1) { targetMonths.AddRange(new[] { (4, baseYear), (5, baseYear), (6, baseYear) }); periodLabel = $"Quarter 1 (Apr – Jun {baseYear})"; }
            else if (q == 2) { targetMonths.AddRange(new[] { (7, baseYear), (8, baseYear), (9, baseYear) }); periodLabel = $"Quarter 2 (Jul – Sep {baseYear})"; }
            else if (q == 3) { targetMonths.AddRange(new[] { (10, baseYear), (11, baseYear), (12, baseYear) }); periodLabel = $"Quarter 3 (Oct – Dec {baseYear})"; }
            else { targetMonths.AddRange(new[] { (1, baseYear + 1), (2, baseYear + 1), (3, baseYear + 1) }); periodLabel = $"Quarter 4 (Jan – Mar {baseYear + 1})"; }
        }
        else if (cycleNorm == "halfyearly" || cycleNorm == "half-yearly")
        {
            int hy = request.HalfYear ?? 1;
            if (hy == 1) { for (int m = 4; m <= 9; m++) targetMonths.Add((m, baseYear)); periodLabel = $"Half-Yearly Term 1 (Apr – Sep {baseYear})"; }
            else { for (int m = 10; m <= 12; m++) targetMonths.Add((m, baseYear)); for (int m = 1; m <= 3; m++) targetMonths.Add((m, baseYear + 1)); periodLabel = $"Half-Yearly Term 2 (Oct {baseYear} – Mar {baseYear + 1})"; }
        }
        else if (cycleNorm == "yearly" || cycleNorm == "annual")
        {
            for (int m = 4; m <= 12; m++) targetMonths.Add((m, baseYear));
            for (int m = 1; m <= 3; m++) targetMonths.Add((m, baseYear + 1));
            periodLabel = $"Annual Session ({baseYear}–{(baseYear + 1) % 100:D2})";
        }
        else
        {
            int m = request.Month ?? nowIst.Month;
            int y = request.Year ?? nowIst.Year;
            targetMonths.Add((m, y));
            periodLabel = $"{monthNames[Math.Clamp(m, 1, 12)]} {y}";
        }

        var lastPair = targetMonths.Last();
        var periodEndUtc = new DateTime(lastPair.Year, lastPair.Month, DateTime.DaysInMonth(lastPair.Year, lastPair.Month), 23, 59, 59, DateTimeKind.Utc);

        var selectedIds = request.StudentIds.Distinct().ToList();
        var studentsQuery = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.TenantId == tenantId && s.IsActive && selectedIds.Contains(s.Id));

        if (effectiveBranchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BranchId == effectiveBranchId.Value);

        var selectedStudents = await studentsQuery.OrderBy(s => s.StudentName).ToListAsync();
        if (!selectedStudents.Any())
        {
            return Ok(new SendBulkDemandBillsWhatsAppResultDto(true, 0, 0, 0, 0, 0, "No matching active students found."));
        }

        var selectedIdSet = selectedStudents.Select(s => s.Id).ToHashSet();
        var invoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId && selectedIdSet.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount)
            .ToListAsync();

        bool CoversTarget(FeeInvoice inv) =>
            targetMonths.Any(tm => FeeInvoice.CheckCoversPeriod(inv.InvoiceNumber, inv.Title, inv.DueDate, tm.Year, tm.Month));

        var dueByStudent = invoices
            .Where(inv => request.IncludeArrears ? (CoversTarget(inv) || inv.DueDate <= periodEndUtc) : CoversTarget(inv))
            .GroupBy(i => i.StudentId)
            .ToDictionary(g => g.Key, g => g.Sum(x => Math.Max(0m, x.TotalAmount - x.PaidAmount)));

        var sibLinks = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId)
            .ToListAsync();

        static string Normalize10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            var d = new string(raw.Where(char.IsDigit).ToArray());
            if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
            return d.Length == 10 ? d : "";
        }

        // Union-Find style family grouping among selected students: linked siblings OR shared 10-digit parent WhatsApp phone
        var parentByStudent = selectedStudents.ToDictionary(s => s.Id, s => s.Id);
        Guid FindRoot(Guid id)
        {
            while (parentByStudent[id] != id)
            {
                parentByStudent[id] = parentByStudent[parentByStudent[id]];
                id = parentByStudent[id];
            }
            return id;
        }
        void Union(Guid a, Guid b)
        {
            var ra = FindRoot(a);
            var rb = FindRoot(b);
            if (ra != rb)
            {
                if (ra.CompareTo(rb) < 0) parentByStudent[rb] = ra;
                else parentByStudent[ra] = rb;
            }
        }

        foreach (var link in sibLinks)
        {
            if (selectedIdSet.Contains(link.StudentId) && selectedIdSet.Contains(link.SiblingStudentId))
                Union(link.StudentId, link.SiblingStudentId);
        }

        foreach (var phoneGrp in selectedStudents
            .Select(s => new { s.Id, Phone = Normalize10(s.ParentWhatsAppPhone) })
            .Where(x => x.Phone.Length == 10)
            .GroupBy(x => x.Phone))
        {
            var firstId = phoneGrp.First().Id;
            foreach (var item in phoneGrp.Skip(1))
                Union(firstId, item.Id);
        }

        var familyGroups = selectedStudents
            .Where(s => dueByStudent.TryGetValue(s.Id, out var due) && due > 0)
            .GroupBy(s => FindRoot(s.Id))
            .ToList();

        // Cycle-wise duplicate guard: skip any family phone that already received a non-failed Demand Bill for this periodLabel
        var demandMarker = $"FEE DEMAND BILL ({periodLabel})";
        var priorLogs = await _dbContext.WhatsAppLogs
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId
                && l.MessageType == MessageType.FeeReminder
                && !l.Status.Contains("Failed")
                && l.Content.Contains(demandMarker))
            .Select(l => l.RecipientPhone)
            .ToListAsync();

        var alreadySentPhones = priorLogs
            .Select(Normalize10)
            .Where(p => p.Length == 10)
            .ToHashSet();

        int sentCount = 0;
        int skippedNoPhoneCount = 0;
        int skippedAlreadySentCount = 0;
        int failedCount = 0;

        foreach (var fam in familyGroups)
        {
            var members = fam.OrderBy(s => s.StudentName).ToList();
            var phone = members
                .Select(m => m.ParentWhatsAppPhone)
                .FirstOrDefault(p => Normalize10(p).Length == 10);

            if (string.IsNullOrWhiteSpace(phone))
            {
                skippedNoPhoneCount++;
                continue;
            }

            var normPhone = Normalize10(phone);
            if (alreadySentPhones.Contains(normPhone))
            {
                skippedAlreadySentCount++;
                continue;
            }

            var primaryMember = members.First();
            var studentNames = string.Join(" & ", members.Select(m => m.StudentName));
            var classNames = string.Join(", ", members.Select(m => m.Class != null ? m.Class.Name : "Class").Distinct());
            var totalFamilyDue = members.Sum(m => dueByStudent.TryGetValue(m.Id, out var d) ? d : 0m);
            var isFamily = members.Count > 1;

            var demandBillUrl = await BuildTenantDemandBillUrlAsync(
                tenantId,
                primaryMember.Id,
                request.CycleType,
                request.Year,
                request.Month,
                request.Quarter,
                request.HalfYear,
                request.IncludeArrears,
                isFamily);

            var ok = await _whatsAppService.SendDemandBillAsync(
                tenantId,
                phone,
                studentNames,
                classNames,
                periodLabel,
                totalFamilyDue,
                demandBillUrl);

            if (ok)
            {
                sentCount++;
                alreadySentPhones.Add(normPhone);
            }
            else failedCount++;
        }

        return Ok(new SendBulkDemandBillsWhatsAppResultDto(
            Enabled: true,
            TotalStudents: selectedStudents.Count,
            UniqueFamilies: familyGroups.Count,
            SentCount: sentCount,
            SkippedNoPhoneCount: skippedNoPhoneCount,
            FailedCount: failedCount,
            Message: $"Demand Bill WhatsApp dispatch complete: {sentCount} newly sent, {skippedAlreadySentCount} already sent earlier (duplicate skipped) across {familyGroups.Count} unique families.",
            SkippedAlreadySentCount: skippedAlreadySentCount
        ));
    }

    [HttpPost("send-reminder/{invoiceId}")]
    public async Task<ActionResult> SendWhatsAppReminder(Guid invoiceId)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        var invoice = await _dbContext.FeeInvoices
            .Include(i => i.Student)
                .ThenInclude(s => s!.Class)
            .FirstOrDefaultAsync(i => i.Id == invoiceId);

        if (invoice == null || invoice.Student == null) return NotFound("Invoice or Student not found");

        // Deduplication check: enforce maximum 1 reminder message per student per day in IST
        var todayStartUtc = GetTodayStartUtcInIst();
        var rawPhone = invoice.Student.ParentWhatsAppPhone ?? "";
        var phoneDigits = new string(rawPhone.Where(char.IsDigit).ToArray());
        var normPhone = phoneDigits.Length == 12 && phoneDigits.StartsWith("91") ? phoneDigits.Substring(2) : (phoneDigits.Length == 11 && phoneDigits.StartsWith("0") ? phoneDigits.Substring(1) : phoneDigits);
        var sName = (invoice.Student.StudentName ?? "").Trim().ToLower();

        var alreadySentToday = await _dbContext.WhatsAppLogs
            .AsNoTracking()
            .AnyAsync(l => l.TenantId == _currentUser.TenantId &&
                           l.MessageType == MessageType.FeeReminder &&
                           l.SentAt >= todayStartUtc &&
                           ((normPhone != "" && l.RecipientPhone.Contains(normPhone)) ||
                            (sName != "" && l.StudentName.ToLower() == sName)));

        if (alreadySentToday)
        {
            return BadRequest(new { message = "Fee reminder has already been dispatched to this student today. Per-day single message limit enforced." });
        }

        var istNow = DateTime.UtcNow.AddHours(5.5);
        var currentMonthStart = new DateTime(istNow.Year, istNow.Month, 1);
        var currentMonthEnd = currentMonthStart.AddMonths(1).AddDays(-1);
        var unpaidStudentInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        i.StudentId == invoice.StudentId &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0 &&
                        i.DueDate.Date <= currentMonthEnd)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        var prevInvs = unpaidStudentInvoices.Where(i => i.DueDate.Date < currentMonthStart).ToList();
        var currInvs = unpaidStudentInvoices.Where(i => i.DueDate.Date >= currentMonthStart && i.DueDate.Date <= currentMonthEnd).ToList();
        var prevDue = prevInvs.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
        var currDue = currInvs.Sum(i => Math.Max(0m, i.TotalAmount - i.PaidAmount));
        var totalDue = prevDue + currDue > 0 ? prevDue + currDue : invoice.DueAmount;

        static string FormatRangeLabel(List<FeeInvoice> list)
        {
            if (list.Count == 0) return string.Empty;
            var first = list.First().DueDate;
            var last = list.Last().DueDate;
            if (first.Year == last.Year && first.Month == last.Month)
                return first.ToString("MMMM yyyy");
            return first.Year == last.Year ? $"{first:MMM}–{last:MMM yyyy}" : $"{first:MMM yyyy}–{last:MMM yyyy}";
        }

        var prevLabel = FormatRangeLabel(prevInvs);
        var currLabel = currInvs.Count > 0 ? FormatRangeLabel(currInvs) : istNow.ToString("MMMM yyyy");
        var fullLabel = unpaidStudentInvoices.Count > 0 ? FormatRangeLabel(unpaidStudentInvoices) : invoice.DueDate.ToString("MMMM yyyy");
        var invSummary = unpaidStudentInvoices.Count > 1
            ? $"{unpaidStudentInvoices.Last().InvoiceNumber} (+{unpaidStudentInvoices.Count - 1} previous)"
            : invoice.InvoiceNumber;

        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync();

        await _whatsAppService.SendFeeDueWithVoiceAsync(
            _currentUser.TenantId,
            invoice.Student.ParentWhatsAppPhone!,
            invoice.Student.StudentName,
            invoice.Student.ParentName,
            invoice.Student.Class?.Name ?? invoice.ClassName,
            invSummary,
            totalDue,
            invoice.DueDate,
            null,
            autoSettings?.FeeDueVoiceNoteEnabled ?? false,
            autoSettings?.FeeDueVoiceGender ?? "Female",
            invoice.StudentId,
            previousDueAmount: prevDue,
            currentMonthDueAmount: currDue,
            previousPeriodLabel: prevLabel,
            currentPeriodLabel: currLabel,
            fullPeriodLabel: fullLabel
        );

        return Ok(new { message = "WhatsApp Fee Reminder dispatched successfully!" });
    }

    private static DateTime GetTodayStartUtcInIst()
    {
        TimeZoneInfo istZone;
        try
        {
            istZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time");
        }
        catch
        {
            istZone = TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "India Standard Time", "IST");
        }
        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone);
        var istMidnight = new DateTime(istNow.Year, istNow.Month, istNow.Day, 0, 0, 0, DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(istMidnight, istZone);
    }

    [HttpGet("pending-invoicing-students")]
    public async Task<ActionResult<IEnumerable<PendingInvoicingStudentDto>>> GetPendingInvoicingStudents(
        [FromQuery] int? month = null,
        [FromQuery] int? year = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] bool? newAdmissionsOnly = null)
    {
        var targetMonth = month ?? DateTime.UtcNow.Month;
        var targetYear = year ?? DateTime.UtcNow.Year;
        var tenantId = _currentUser.TenantId;
        var targetBranchId = branchId ?? _currentUser.BranchId;

        // Window for the target month
        var periodStart = new DateTime(targetYear, targetMonth, 1);
        var periodEnd = periodStart.AddMonths(1).AddDays(-1);

        // Broad window for candidate active invoices that could cover target month (up to 12 months prior for yearly/half-yearly/quarterly)
        var windowStart = periodStart.AddMonths(-12);
        var windowEnd = periodEnd.AddMonths(1);

        var candidateInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        ((i.DueDate >= windowStart && i.DueDate <= windowEnd) ||
                         (i.CreatedAt >= windowStart && i.CreatedAt <= windowEnd)))
            .Select(i => new { i.StudentId, i.InvoiceNumber, i.Title, i.DueDate })
            .ToListAsync();

        var invoicedStudentIds = candidateInvoices
            .Where(i => FeeInvoice.CheckCoversPeriod(i.InvoiceNumber, i.Title, i.DueDate, targetYear, targetMonth))
            .Select(i => i.StudentId)
            .Distinct()
            .ToHashSet();

        // All students who have at least one active non-cancelled, non-inventory fee invoice
        var studentsWithAnyActiveInvoice = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory")
            .Select(i => i.StudentId)
            .Distinct()
            .ToHashSetAsync();

        // Active students who had already joined by this billing period (using stream-specific effective DOJ)
        // Exclude students whose fee billing is actively paused during temporary suspension overlapping this period
        var studentsQuery = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.IsActive &&
                (s.JoiningDate.Date <= periodEnd.Date ||
                 (s.IsCoachingStudent && s.CoachingJoiningDate != null && s.CoachingJoiningDate.Value.Date <= periodEnd.Date)) &&
                !(s.IsSuspended && s.PauseFeesDuringSuspension &&
                  (s.SuspendedFromDate == null || s.SuspendedFromDate.Value.Date <= periodEnd.Date) &&
                  (s.SuspendedUntilDate == null || s.SuspendedUntilDate.Value.Date >= periodStart.Date)));

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BranchId == targetBranchId.Value || (s.Batch != null && s.Batch.BranchId == targetBranchId.Value));
        }

        bool isNewAdmissionsMode = newAdmissionsOnly.GetValueOrDefault(true);
        if (isNewAdmissionsMode)
        {
            // For New Admissions awaiting invoicing: ONLY return students who have NEVER had an active fee invoice generated!
            studentsQuery = studentsQuery.Where(s => !studentsWithAnyActiveInvoice.Contains(s.Id));
        }
        else
        {
            // For upcoming billing cycle: exclude students who have an invoice covering target month
            studentsQuery = studentsQuery.Where(s => !invoicedStudentIds.Contains(s.Id));
        }

        var pendingStudents = await studentsQuery
            .OrderByDescending(s => (s.IsCoachingStudent && s.CoachingJoiningDate != null && s.CoachingJoiningDate.Value < s.JoiningDate) ? s.CoachingJoiningDate.Value : s.JoiningDate)
            .Select(s => new PendingInvoicingStudentDto(
                s.Id,
                s.StudentName,
                s.RollNumber,
                s.AdmissionNumber,
                s.ClassId,
                s.Class != null ? s.Class.Name : null,
                s.BatchId,
                s.Batch != null ? s.Batch.Name : null,
                s.JoiningDate,
                s.Batch != null ? s.Batch.StandardMonthlyFee : 3500m,
                false,
                null,
                s.CoachingJoiningDate,
                s.IsSchoolStudent,
                s.IsCoachingStudent
            ))
            .ToListAsync();

        if (pendingStudents.Count > 0)
        {
            var pIds = pendingStudents.Select(p => p.StudentId).ToList();
            var kitOutwards = await _dbContext.InventoryOutwards
                .AsNoTracking()
                .Where(o => o.TenantId == tenantId && o.StudentId.HasValue && pIds.Contains(o.StudentId.Value))
                .Select(o => new { o.StudentId, o.PaymentStatus })
                .ToListAsync();

            var kitLookup = kitOutwards
                .GroupBy(o => o.StudentId!.Value)
                .ToDictionary(g => g.Key, g => g.First().PaymentStatus);

            pendingStudents = pendingStudents.Select(p => kitLookup.TryGetValue(p.StudentId, out var status)
                ? p with { HasAdmissionKit = true, KitStatus = status }
                : p
            ).ToList();
        }

        return Ok(pendingStudents);
    }

    [HttpPost("generate-monthly-invoices")]
    public async Task<ActionResult<GenerateMonthlyInvoicesResultDto>> GenerateMonthlyInvoices([FromBody] GenerateMonthlyInvoicesRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        if (dto.Year < 2020 || dto.Year > 2050 || dto.Month < 1 || dto.Month > 12)
        {
            return BadRequest("Invalid year or month.");
        }

        var basePeriodStart = new DateTime(dto.Year, dto.Month, 1);
        var basePeriodEnd = basePeriodStart.AddMonths(1).AddDays(-1);

        var studentsQuery = _dbContext.Students
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.IsActive)
            .AsQueryable();

        if (dto.StudentId.HasValue && dto.StudentId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.Id == dto.StudentId.Value);
        }

        var selectedClassIds = (dto.ClassIds ?? new List<Guid>())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        if (selectedClassIds.Count == 0 && dto.ClassId.HasValue && dto.ClassId.Value != Guid.Empty)
        {
            selectedClassIds.Add(dto.ClassId.Value);
        }

        if (selectedClassIds.Count > 0)
        {
            studentsQuery = studentsQuery.Where(s => s.ClassId.HasValue && selectedClassIds.Contains(s.ClassId.Value));
        }

        if (dto.BatchId.HasValue && dto.BatchId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BatchId == dto.BatchId.Value);
        }

        if (dto.BranchId.HasValue && dto.BranchId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BranchId == dto.BranchId.Value || (s.Batch != null && s.Batch.BranchId == dto.BranchId.Value));
        }

        if (!dto.StudentId.HasValue && !string.IsNullOrWhiteSpace(dto.DivisionScope))
        {
            if (string.Equals(dto.DivisionScope, "school", StringComparison.OrdinalIgnoreCase))
            {
                studentsQuery = studentsQuery.Where(s => s.IsSchoolStudent);
            }
            else if (string.Equals(dto.DivisionScope, "coaching", StringComparison.OrdinalIgnoreCase))
            {
                studentsQuery = studentsQuery.Where(s => s.IsCoachingStudent);
            }
        }

        var candidateStudents = await studentsQuery.ToListAsync();
        int pausedSuspendedCount = candidateStudents.Count(s => IsStudentBillingPausedForPeriod(s, basePeriodStart, basePeriodEnd));
        var students = candidateStudents.Where(s => !IsStudentBillingPausedForPeriod(s, basePeriodStart, basePeriodEnd)).ToList();

        if (students.Count == 0)
        {
            if (pausedSuspendedCount > 0)
            {
                var pauseMsg = dto.StudentId.HasValue
                    ? "Invoice generation paused: Student is temporarily suspended with fee billing paused for this period. Old pending dues remain active in Fee Collection."
                    : $"No invoices generated: {pausedSuspendedCount} matching student(s) are temporarily suspended with monthly fee billing paused for this period.";
                return Ok(new GenerateMonthlyInvoicesResultDto(0, pausedSuspendedCount, pauseMsg));
            }
            return Ok(new GenerateMonthlyInvoicesResultDto(0, 0, "No active students found for the selected criteria."));
        }

        // Map per-student billing cycle overrides if any
        var overridesLookup = dto.StudentCycleOverrides?
            .GroupBy(o => o.StudentId)
            .ToDictionary(g => g.Key, g => g.Last())
            ?? new Dictionary<Guid, StudentBillingCycleOverrideDto>();

        // Build overall search window for candidate existing invoices
        int maxCycleMonths = overridesLookup.Any()
            ? Math.Max((int)dto.BillingCycle, overridesLookup.Values.Max(c => (int)c.BillingCycle))
            : (int)dto.BillingCycle;
        var maxPeriodEnd = basePeriodStart.AddMonths(maxCycleMonths).AddDays(-1);

        // Broaden duplicate-check search window for new admissions joining earlier in session
        var earliestAdmission = students.Where(s => s.JoiningDate > DateTime.MinValue).Select(s => s.JoiningDate).DefaultIfEmpty(basePeriodStart).Min();
        var effectiveWindowStart = earliestAdmission < basePeriodStart ? earliestAdmission : basePeriodStart;
        var windowStart = effectiveWindowStart.AddMonths(-12);
        var windowEnd = maxPeriodEnd.AddMonths(1);
        var candidateExistingInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                       ((i.DueDate >= windowStart && i.DueDate <= windowEnd) ||
                        (i.CreatedAt >= windowStart && i.CreatedAt <= windowEnd)))
            .Select(i => new { i.StudentId, i.ClassId, i.InvoiceNumber, i.Title, i.DueDate })
            .ToListAsync();

        // Load active class / batch fee structures
        var classIds = students.Where(s => s.ClassId.HasValue).Select(s => s.ClassId!.Value).Distinct().ToList();
        var batchIds = students.Where(s => s.BatchId.HasValue).Select(s => s.BatchId!.Value).Distinct().ToList();

        var feeStructures = await _dbContext.ClassFeeStructures
            .AsNoTracking()
            .Include(cfs => cfs.FeeHead)
            .Where(cfs => cfs.IsActive &&
                ((cfs.ClassId.HasValue && classIds.Contains(cfs.ClassId.Value)) ||
                 (cfs.BatchId.HasValue && batchIds.Contains(cfs.BatchId.Value))))
            .ToListAsync();

        // ── Validation Guard: If specific class(es) requested, ensure fee matrix is configured ──
        if (selectedClassIds.Count > 0)
        {
            var missingClassIds = selectedClassIds
                .Where(cid => !feeStructures.Any(cfs => cfs.ClassId == cid && cfs.IsActive && cfs.Amount > 0))
                .ToList();

            if (missingClassIds.Count > 0)
            {
                var missingNames = await _dbContext.SchoolClasses
                    .AsNoTracking()
                    .Where(c => missingClassIds.Contains(c.Id))
                    .Select(c => c.Name)
                    .ToListAsync();
                var namesLabel = missingNames.Count > 0 ? string.Join(", ", missingNames) : "Selected Class";
                return BadRequest(new { message = $"Cannot generate invoices: Fee structure has not been configured in Fee Matrix for '{namesLabel}'. Please configure and save the Fee Structure Matrix first." });
            }
        }

        // ── Validation Guard: If specific coaching batch requested, ensure fee is configured ──
        if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
        {
            var targetBatch = await _dbContext.Batches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == dto.BatchId.Value);
            bool hasBatchMatrixStructure = feeStructures.Any(cfs => cfs.BatchId == dto.BatchId.Value && cfs.IsActive && cfs.Amount > 0);
            bool hasBatchStandardFee = (targetBatch?.StandardMonthlyFee ?? 0) > 0;
            if (!hasBatchMatrixStructure && !hasBatchStandardFee)
            {
                return BadRequest(new { message = $"Cannot generate invoices: Neither standard monthly fee nor fee structure matrix has been configured for Coaching Batch '{targetBatch?.Name ?? "Selected Batch"}'. Please configure the batch fee first." });
            }
        }

        // ── Hostel Fee Engine ────────────────────────────────────────────────
        // Load all active hostel allocations for these students (bulk, pre-loop)
        var studentIds = students.Select(s => s.Id).ToList();
        var activeAllocations = await _dbContext.HostelAllocations
            .AsNoTracking()
            .Include(a => a.Bed)
                .ThenInclude(b => b!.Room)
                    .ThenInclude(r => r!.Hostel)
            .Where(a => a.Status == "Active" && a.MemberType == "Student" && a.StudentId.HasValue && studentIds.Contains(a.StudentId!.Value))
            .ToListAsync();

        // Key: StudentId → HostelAllocation (one active allocation per student)
        var allocationByStudent = activeAllocations
            .Where(a => a.StudentId.HasValue)
            .GroupBy(a => a.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        // Resolve Standard & Residential FeeHead IDs by Code (HOSTEL / MESS / COACH / TUI / LIB / TRANS / ATTN_FINE)
        var standardHeads = await _dbContext.FeeHeads
            .AsNoTracking()
            .Where(h => h.IsActive && (h.Code == "HOSTEL" || h.Code == "MESS" || h.Code == "COACH" || h.Code == "TUI" || h.Code == "LIB" || h.Code == "TRANS" || h.Code == "ATTN_FINE"))
            .ToListAsync();

        var hostelFeeHeadId = standardHeads.FirstOrDefault(h => h.Code == "HOSTEL")?.Id;
        var messFeeHeadId   = standardHeads.FirstOrDefault(h => h.Code == "MESS")?.Id;
        var coachFeeHead    = standardHeads.FirstOrDefault(h => h.Code == "COACH");
        var tuiFeeHead      = standardHeads.FirstOrDefault(h => h.Code == "TUI");
        var libFeeHeadId    = standardHeads.FirstOrDefault(h => h.Code == "LIB")?.Id;
        var transFeeHeadId  = standardHeads.FirstOrDefault(h => h.Code == "TRANS")?.Id;
        var attnFineFeeHead = standardHeads.FirstOrDefault(h => h.Code == "ATTN_FINE");
        if (attnFineFeeHead == null)
        {
            var existingHead = await _dbContext.FeeHeads.FirstOrDefaultAsync(h => h.TenantId == _currentUser.TenantId && h.Code == "ATTN_FINE");
            if (existingHead == null)
            {
                existingHead = new FeeHead
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = _currentUser.BranchId,
                    Name = "Attendance Absence Fine",
                    Code = "ATTN_FINE",
                    Description = "Attendance Absence Penalty",
                    Category = "Fine",
                    Frequency = "Monthly",
                    IsActive = true
                };
                _dbContext.FeeHeads.Add(existingHead);
                await _dbContext.SaveChangesAsync();
            }
            attnFineFeeHead = existingHead;
        }

        // Dynamic Attendance Absence Fine Policy Settings (100% UI Configurable, Zero Hardcoding)
        var attSettings = await _dbContext.AttendanceSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(st => st.TenantId == _currentUser.TenantId);
        bool fineEnabled = attSettings?.EnableStudentAbsenceFine ?? true;
        int fineThreshold = (attSettings != null && attSettings.AbsenceFineDaysThreshold > 0) ? attSettings.AbsenceFineDaysThreshold : 3;
        decimal fineUnitAmount = (attSettings != null && attSettings.AbsenceFineAmount >= 0) ? attSettings.AbsenceFineAmount : 10.00m;
        string fineMode = attSettings?.AbsenceFineMode ?? "PerBlock"; // "PerBlock" (e.g. ₹10 per 3 days) or "Flat" (e.g. ₹10 once threshold met)

        // Bulk Pre-fetch student absent counts for the billing month window
        var studentAbsences = new Dictionary<Guid, int>();
        if (fineEnabled && fineUnitAmount > 0 && fineThreshold > 0)
        {
            var absencesList = await _dbContext.StudentAttendances
                .AsNoTracking()
                .Where(a => a.TenantId == _currentUser.TenantId &&
                            studentIds.Contains(a.StudentId) &&
                            a.AttendanceDate >= basePeriodStart &&
                            a.AttendanceDate <= maxPeriodEnd &&
                            a.Status == TeacherAttendanceStatus.Absent)
                .GroupBy(a => a.StudentId)
                .Select(g => new { StudentId = g.Key, AbsentCount = g.Count() })
                .ToListAsync();

            studentAbsences = absencesList.ToDictionary(a => a.StudentId, a => a.AbsentCount);
        }

        // Load active transport allocations for these students (bulk, pre-loop)
        var activeTransportAllocations = await _dbContext.TransportAllocations
            .AsNoTracking()
            .Include(a => a.Stop)
            .Where(a => a.Status == "Active" && a.MemberType == "Student" && a.StudentId.HasValue && studentIds.Contains(a.StudentId!.Value))
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync();
        var transportByAllocId = activeTransportAllocations.ToDictionary(a => a.Id, a => a);
        var transportByStudent = activeTransportAllocations
            .Where(a => a.StudentId.HasValue)
            .GroupBy(a => a.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        // ── Load Tenant Automation & Admission Billing Settings ──
        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        int cutoffDay = autoSettings?.AdmissionCutoffDay ?? 20;
        string rolloverPolicy = autoSettings?.AdmissionRolloverPolicy ?? "NextMonthFull";
        int fyStartMonth = autoSettings?.FinancialYearStartMonth ?? 4;

        // ── Academic Session Window (April 1 to March 31 in Indian Curriculum) ──
        int sessionStartYear = (dto.Month >= fyStartMonth) ? dto.Year : (dto.Year - 1);
        var sessionStartDate = new DateTime(sessionStartYear, fyStartMonth, 1);
        var sessionEndDate = sessionStartDate.AddYears(1).AddDays(-1).Add(new TimeSpan(23, 59, 59));

        // Pre-load all FeeHeadIds previously billed to these students in the current academic session (exclude Inventory kits!)
        var billedHeadsInSession = await _dbContext.FeeInvoiceItems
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

        // Pre-load all OneTime fee items previously billed across the student's lifetime (pure DB Frequency == OneTime)
        var lifetimeOneTimeBilled = await _dbContext.FeeInvoiceItems
            .AsNoTracking()
            .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
                         it.Invoice!.Status != InvoiceStatus.Cancelled &&
                         it.Invoice.InvoiceCategory != "Inventory" &&
                         it.FeeHeadId.HasValue &&
                         (it.FeeHead!.Frequency == "OneTime" || it.FeeHead.Category == "OneTime"))
            .Select(it => new { 
                it.Invoice!.StudentId, 
                it.FeeHeadId!.Value,
                Description = it.Description ?? "",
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

        // Students who already have at least one active invoice in this academic session (exclude Inventory kits!)
        var studentIdsWithSessionInvoice = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => studentIds.Contains(i.StudentId) &&
                         i.Status != InvoiceStatus.Cancelled &&
                         i.InvoiceCategory != "Inventory" &&
                         i.DueDate >= sessionStartDate && i.DueDate <= sessionEndDate)
            .Select(i => i.StudentId)
            .Distinct()
            .ToListAsync();
        var studentsWithPriorInvoiceSet = studentIdsWithSessionInvoice.ToHashSet();

        // Students who already have at least one coaching item billed in this academic session (pure DB ApplicableTo / Description / FeeHeadId)
        var studentIdsWithSessionCoachingInvoice = await _dbContext.FeeInvoiceItems
            .AsNoTracking()
            .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
                         it.Invoice!.Status != InvoiceStatus.Cancelled &&
                         it.Invoice.InvoiceCategory != "Inventory" &&
                         it.Invoice.DueDate >= sessionStartDate && it.Invoice.DueDate <= sessionEndDate &&
                         ((it.Description != null && it.Description.StartsWith("Coaching:")) ||
                          (it.FeeHead != null && it.FeeHead.ApplicableTo == "Coaching") ||
                          (coachFeeHead != null && it.FeeHeadId == coachFeeHead.Id)))
            .Select(it => it.Invoice!.StudentId)
            .Distinct()
            .ToListAsync();
        var studentsWithPriorCoachingInvoiceSet = studentIdsWithSessionCoachingInvoice.ToHashSet();

        // Students who already have at least one school item billed in this academic session (pure DB ApplicableTo / Description / FeeHeadId)
        var studentIdsWithSessionSchoolInvoice = await _dbContext.FeeInvoiceItems
            .AsNoTracking()
            .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
                         it.Invoice!.Status != InvoiceStatus.Cancelled &&
                         it.Invoice.InvoiceCategory != "Inventory" &&
                         it.Invoice.DueDate >= sessionStartDate && it.Invoice.DueDate <= sessionEndDate &&
                         ((it.FeeHead != null && (it.FeeHead.ApplicableTo == "School" || it.FeeHead.ApplicableTo == "Both")) ||
                          (tuiFeeHead != null && it.FeeHeadId == tuiFeeHead.Id) ||
                          (it.Description != null && !it.Description.StartsWith("Coaching:"))))
            .Select(it => it.Invoice!.StudentId)
            .Distinct()
            .ToListAsync();
        var studentsWithPriorSchoolInvoiceSet = studentIdsWithSessionSchoolInvoice.ToHashSet();
        // ────────────────────────────────────────────────────────────────────

        // ── Load Active Fee Concessions & Sibling Discounts for Target Students ──
        var activeConcessions = await _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Include(c => c.FeeHead)
            .Where(c => c.Status == "Active" &&
                        c.ApplicableFrom <= maxPeriodEnd &&
                        (c.ApplicableTo == null || c.ApplicableTo >= basePeriodStart) &&
                        studentIds.Contains(c.StudentId))
            .ToListAsync();
        var concessionsByStudent = activeConcessions
            .GroupBy(c => c.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var activeFeeOverrides = await _dbContext.StudentFeeOverrides
            .AsNoTracking()
            .Include(o => o.FeeHead)
            .Where(o => o.TenantId == _currentUser.TenantId &&
                        o.Status == "Active" &&
                        o.ApplicableFrom <= maxPeriodEnd &&
                        (o.ApplicableTo == null || o.ApplicableTo >= basePeriodStart) &&
                        studentIds.Contains(o.StudentId))
            .ToListAsync();
        var overridesByStudent = activeFeeOverrides
            .GroupBy(o => o.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var siblingLinks = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(s => s.DiscountPercent > 0 && studentIds.Contains(s.StudentId))
            .ToListAsync();
        var siblingLinksByStudent = siblingLinks
            .GroupBy(s => s.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var tenantForExemption = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);
        bool manualHasCoaching = tenantForExemption?.HasCoachingModule ?? true;
        var activeMonthExemptions = await _dbContext.FeeMonthExemptions
            .AsNoTracking()
            .Where(r => r.TenantId == _currentUser.TenantId && r.IsActive)
            .ToListAsync();

        // ── Inventory Kit Auto-Safeguard (Zero Manual Memory Needed) ──
        // Pre-load all students who have already received an Admission Kit from store/inventory
        var studentsWithKitOutward = await _dbContext.InventoryOutwards
            .AsNoTracking()
            .Where(o => o.TenantId == _currentUser.TenantId &&
                        o.StudentId.HasValue &&
                        studentIds.Contains(o.StudentId.Value) &&
                        o.IssueType == "StudentKitSale")
            .Select(o => o.StudentId!.Value)
            .Distinct()
            .ToListAsync();

        var studentsWithKitInvoice = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        studentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory == "Inventory")
            .Select(i => i.StudentId)
            .Distinct()
            .ToListAsync();

        var studentsWithKitSet = studentsWithKitOutward.Concat(studentsWithKitInvoice).ToHashSet();

        // Pre-load all pending unbilled Admission Kit outwards marked 'AddedToFeeBill' (excluding any that already have a standalone INV-STK invoice)
        var existingStkInvoiceTitles = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        studentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory == "Inventory")
            .Select(i => new { i.StudentId, i.Title })
            .ToListAsync();

        var pendingKitOutwardsRaw = await _dbContext.InventoryOutwards
            .Include(o => o.Items)
                .ThenInclude(oi => oi.Item)
            .Where(o => o.TenantId == _currentUser.TenantId &&
                        o.StudentId.HasValue &&
                        studentIds.Contains(o.StudentId.Value) &&
                        o.PaymentStatus == "AddedToFeeBill")
            .ToListAsync();

        var pendingKitOutwards = new List<InventoryOutward>();
        foreach (var ko in pendingKitOutwardsRaw)
        {
            if (existingStkInvoiceTitles.Any(st => st.StudentId == ko.StudentId && st.Title != null && st.Title.Contains(ko.IssueNumber)))
            {
                ko.PaymentStatus = "BilledInFeeInvoice";
            }
            else
            {
                pendingKitOutwards.Add(ko);
            }
        }

        var pendingKitsByStudent = pendingKitOutwards
            .GroupBy(o => o.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        var defaultPeriodStart = new DateTime(dto.Year, dto.Month, 1);
        var defaultPeriodEnd = defaultPeriodStart.AddMonths((int)dto.BillingCycle).AddDays(-1);
        string defaultPeriodLabel = (int)dto.BillingCycle == 1
            ? defaultPeriodStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture)
            : $"{defaultPeriodStart:MMMM yyyy} – {defaultPeriodEnd:MMMM yyyy}";

        // Pre-fetch latest advance deposit receipt number per student for FIFO Advance Adjustment audit trail
        var studentsWithAdvanceIds = students.Where(st => st.AdvanceBalance > 0).Select(st => st.Id).ToList();
        var latestAdvReceiptByStudent = new Dictionary<Guid, (string ReceiptNo, PaymentMode Mode)>();
        if (studentsWithAdvanceIds.Count > 0)
        {
            var advPayments = await _dbContext.FeePayments
                .AsNoTracking()
                .Include(p => p.Invoice)
                .Where(p => !p.IsReversed && p.AdvanceDepositAmount > 0 && p.Invoice != null && studentsWithAdvanceIds.Contains(p.Invoice.StudentId))
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync();

            foreach (var ap in advPayments)
            {
                if (ap.Invoice != null && !latestAdvReceiptByStudent.ContainsKey(ap.Invoice.StudentId))
                {
                    latestAdvReceiptByStudent[ap.Invoice.StudentId] = (ap.ReceiptNumber, ap.Mode);
                }
            }
        }

        var newInvoices = new List<FeeInvoice>();
        var newAdvancePayments = new List<FeePayment>();
        int skippedCount = 0;
        var skipReasonsEn = new List<string>();
        var skipReasonsHi = new List<string>();
        var random = new Random();

        foreach (var s in students)
        {
            // Per-student billing cycle (custom override or default)
            var hasOverride = overridesLookup.TryGetValue(s.Id, out var customOverride);
            var studentCycle = hasOverride ? customOverride!.BillingCycle : dto.BillingCycle;
            int studentCycleMonths = (int)studentCycle;

            // Determine starting billing period for this student
            int studentStartYear = dto.Year;
            int studentStartMonth = dto.Month;

            bool isNewAdmission = !studentsWithPriorInvoiceSet.Contains(s.Id);

            var effectiveSchoolDate = s.JoiningDate;
            var effectiveCoachingDate = s.CoachingJoiningDate ?? s.JoiningDate;

            var effectiveEarliestDate = (s.IsSchoolStudent && s.IsCoachingStudent)
                ? (effectiveSchoolDate < effectiveCoachingDate ? effectiveSchoolDate : effectiveCoachingDate)
                : (s.IsCoachingStudent ? effectiveCoachingDate : effectiveSchoolDate);

            // Dynamic Admission Cutoff Billing Start Date (always enforced from tenant settings, unless BypassAdmissionCutoff is explicitly requested)
            DateTime effectiveBillingStartDate = effectiveEarliestDate > DateTime.MinValue
                ? (!dto.BypassAdmissionCutoff && effectiveEarliestDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull"
                    ? new DateTime(effectiveEarliestDate.Year, effectiveEarliestDate.Month, 1).AddMonths(1)
                    : new DateTime(effectiveEarliestDate.Year, effectiveEarliestDate.Month, 1))
                : DateTime.MinValue;

            if (hasOverride && customOverride!.StartMonth.HasValue && customOverride.StartYear.HasValue)
            {
                studentStartMonth = customOverride.StartMonth.Value;
                studentStartYear = customOverride.StartYear.Value;
            }
            else if (!dto.StudentId.HasValue && dto.AutoBillNewAdmissionsFromDoj && isNewAdmission && effectiveEarliestDate > DateTime.MinValue && effectiveEarliestDate.Year <= dto.Year)
            {
                // Dynamic Admission Cutoff Rule (Day 1 to CutoffDay = Same Month; Day > CutoffDay = Next Month)
                studentStartMonth = effectiveBillingStartDate.Month;
                studentStartYear = effectiveBillingStartDate.Year;
            }
            else if (effectiveEarliestDate > DateTime.MinValue && effectiveEarliestDate.Year == dto.Year && effectiveEarliestDate.Month == dto.Month)
            {
                // Even if AutoBillNewAdmissionsFromDoj is unchecked or other months' invoices already exist,
                // if target month is student's joining month and they joined after cutoffDay, billing rolls over to next month!
                if (!dto.BypassAdmissionCutoff && effectiveEarliestDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull")
                {
                    if (dto.StudentId.HasValue && dto.StudentId.Value == s.Id)
                    {
                        // Targeted single student invoice: automatically roll over to next month!
                        studentStartMonth = effectiveBillingStartDate.Month;
                        studentStartYear = effectiveBillingStartDate.Year;
                    }
                    else
                    {
                        string rollMonthName = effectiveBillingStartDate.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);
                        string targetMonthName = new DateTime(dto.Year, dto.Month, 1).ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);
                        skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): Admitted on {effectiveEarliestDate:dd MMM yyyy} (after the {cutoffDay}th monthly cutoff). {targetMonthName} tuition is waived as orientation period; billing begins in {rollMonthName}. (Please select Month: {effectiveBillingStartDate:MMMM} to generate).");
                        skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): एडमिशन {effectiveEarliestDate:dd MMM yyyy} को हुआ ({cutoffDay} तारीख कट-ऑफ के बाद)। {targetMonthName} की फीस वेव (माफ़) है; बिलिंग {rollMonthName} से शुरू होगी। (कृपया इनवॉइस बनाने हेतु महीना: {effectiveBillingStartDate:MMMM} चुनें)।");
                        skippedCount++;
                        continue;
                    }
                }
            }

            var studentPeriodStart = new DateTime(studentStartYear, studentStartMonth, 1);
            var studentPeriodEnd = studentPeriodStart.AddMonths(studentCycleMonths).AddDays(-1);

            string studentCycleLabel = studentCycle switch
            {
                BillingCycle.Quarterly   => "Quarterly",
                BillingCycle.HalfYearly  => "Half-Yearly",
                BillingCycle.Yearly      => "Yearly",
                _                        => "Monthly"
            };

            string studentPeriodLabel = studentCycleMonths == 1
                ? studentPeriodStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture)
                : $"{studentPeriodStart:MMMM yyyy} – {studentPeriodEnd:MMMM yyyy}";

            var studentCycleSuffix = studentCycle switch
            {
                BillingCycle.Quarterly  => "Q",
                BillingCycle.HalfYearly => "H",
                BillingCycle.Yearly     => "Y",
                _                       => ""
            };

            // Safeguard 1: Past-Month & Cutoff-Rollover Invoicing Shield
            // If student took admission AFTER this billing window ends, or before their dynamic cutoff rollover start date, skip!
            if (effectiveEarliestDate.Date > studentPeriodEnd.Date)
            {
                skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): Admitted on {effectiveEarliestDate:dd MMM yyyy}, which is after {studentPeriodLabel}. Cannot bill prior to admission date.");
                skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): एडमिशन {effectiveEarliestDate:dd MMM yyyy} को हुआ, जो {studentPeriodLabel} के बाद है। एडमिशन से पहले के महीने का बिल नहीं बन सकता।");
                skippedCount++;
                continue;
            }
            if (!dto.BypassAdmissionCutoff &&
                !(hasOverride && customOverride!.StartMonth.HasValue && customOverride.StartYear.HasValue) &&
                effectiveBillingStartDate > DateTime.MinValue &&
                studentPeriodEnd.Date < effectiveBillingStartDate.Date)
            {
                string rollMonthName = effectiveBillingStartDate.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);
                skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): Admitted on {effectiveEarliestDate:dd MMM yyyy} (after the {cutoffDay}th monthly cutoff). Billing starts from {rollMonthName}, cannot bill for {studentPeriodLabel}.");
                skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): एडमिशन {effectiveEarliestDate:dd MMM yyyy} को हुआ ({cutoffDay} तारीख कट-ऑफ के बाद)। बिलिंग {rollMonthName} से शुरू होगी, {studentPeriodLabel} का बिल नहीं बन सकता।");
                skippedCount++;
                continue;
            }

            // Safeguard 2: Duplicate Invoicing Shield for this specific student's month / window
            bool alreadyBilled = candidateExistingInvoices.Any(e =>
                e.StudentId == s.Id &&
                (e.ClassId == null || s.ClassId == null || e.ClassId == s.ClassId) &&
                FeeInvoice.CheckCoversPeriod(e.InvoiceNumber, e.Title, e.DueDate, studentStartYear, studentStartMonth));
            if (alreadyBilled)
            {
                skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): Active invoice for {defaultPeriodLabel} already exists.");
                skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): {defaultPeriodLabel} का इनवॉइस पहले से बना हुआ है।");
                skippedCount++;
                continue;
            }

            // Safeguard 3: Emergency / Month Fee Exemption Lock Shield
            var matchingExemptionsForStart = activeMonthExemptions
                .Where(r => r.Year == studentStartYear && r.Month == studentStartMonth && r.MatchesStudent(s, manualHasCoaching))
                .ToList();
            if (studentCycleMonths == 1 && matchingExemptionsForStart.Any(r => r.IsFullMonthExempt()))
            {
                var exRule = matchingExemptionsForStart.First(r => r.IsFullMonthExempt());
                skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): {studentPeriodLabel} is exempted ({exRule.Reason}).");
                skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): {studentPeriodLabel} माफ किया गया है ({exRule.Reason})।");
                skippedCount++;
                continue;
            }

            var schoolStructures = new List<ClassFeeStructure>();
            var coachingStructures = new List<ClassFeeStructure>();

            if (s.IsSchoolStudent && s.ClassId.HasValue && effectiveSchoolDate.Date <= studentPeriodEnd.Date)
            {
                schoolStructures = feeStructures
                    .Where(cfs => cfs.ClassId.HasValue && cfs.ClassId == s.ClassId.Value &&
                                  (cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "School" || cfs.FeeHead.ApplicableTo == "Both"))
                    .ToList();
            }

            if (s.IsCoachingStudent && effectiveCoachingDate.Date <= studentPeriodEnd.Date)
            {
                coachingStructures = feeStructures
                    .Where(cfs =>
                        (s.BatchId.HasValue && cfs.BatchId == s.BatchId.Value) ||
                        (!s.IsSchoolStudent && s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value && cfs.FeeHead != null && (cfs.FeeHead.ApplicableTo == "Coaching" || cfs.FeeHead.ApplicableTo == "Both"))
                    )
                    .Where(cfs => cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "Coaching" || cfs.FeeHead.ApplicableTo == "Both")
                    .GroupBy(cfs => cfs.FeeHeadId)
                    .Select(g => g.OrderByDescending(cfs => cfs.BatchId.HasValue ? 1 : 0).First())
                    .ToList();
            }

            var alreadyBilledHeadIds = billedHeadsLookup.GetValueOrDefault(s.Id) ?? new HashSet<Guid>();
            var schoolBilledOneTime = lifetimeSchoolOneTimeSet.GetValueOrDefault(s.Id) ?? new HashSet<Guid>();
            var coachingBilledOneTime = lifetimeCoachingOneTimeSet.GetValueOrDefault(s.Id) ?? new HashSet<Guid>();

            // School admission checks (date-only comparison prevents time-of-day cutoff edge cases)
            bool hasPriorSchoolInvoice = studentsWithPriorSchoolInvoiceSet.Contains(s.Id);
            bool isSchoolAdmissionMonth = (effectiveSchoolDate.Date >= studentPeriodStart.Date && effectiveSchoolDate.Date <= studentPeriodEnd.Date);
            bool isRolledOverSchoolMonth = (effectiveSchoolDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull" &&
                effectiveSchoolDate.Date.AddMonths(1) >= studentPeriodStart.Date && effectiveSchoolDate.Date.AddMonths(1) <= studentPeriodEnd.Date && !hasPriorSchoolInvoice);
            bool isFirstSchoolInvoice = !hasPriorSchoolInvoice || isSchoolAdmissionMonth || isRolledOverSchoolMonth;

            List<ClassFeeStructure> SelectApplicableFeeHeads(
                List<ClassFeeStructure> structures,
                bool isFirstInvoice,
                HashSet<Guid> billedOneTimeIds)
            {
                var selected = new List<ClassFeeStructure>();
                foreach (var cfs in structures)
                {
                    bool isOneTime = cfs.FeeHead != null && (cfs.FeeHead.Frequency == "OneTime" || cfs.FeeHead.Category == "OneTime");
                    bool isAnnual = cfs.FeeHead != null && cfs.FeeHead.Frequency == "Annual";

                    if (isOneTime)
                    {
                        if (billedOneTimeIds.Contains(cfs.FeeHeadId)) continue;
                        if (cfs.ApplicableMonth == null && !isFirstInvoice) continue;
                    }

                    if (isAnnual && alreadyBilledHeadIds.Contains(cfs.FeeHeadId)) continue;

                    bool isMonthly = cfs.FeeHead != null && cfs.FeeHead.Frequency == "Monthly";
                    bool isTermWiseOrAdHoc = cfs.FeeHead != null && (cfs.FeeHead.Frequency == "TermWise" || cfs.FeeHead.Frequency == "AdHoc");

                    // Monthly heads always apply; heads with a fixed ApplicableMonth apply ONLY in that configured month
                    if (isMonthly || cfs.ApplicableMonth == studentStartMonth)
                    {
                        selected.Add(cfs);
                    }
                    // Heads WITHOUT a fixed ApplicableMonth apply on first invoice (never hijack month-specific Annual/OneTime heads)
                    else if ((isOneTime || isAnnual) && cfs.ApplicableMonth == null)
                    {
                        if (isFirstInvoice && !alreadyBilledHeadIds.Contains(cfs.FeeHeadId) && !billedOneTimeIds.Contains(cfs.FeeHeadId))
                        {
                            selected.Add(cfs);
                        }
                    }
                    else if (isTermWiseOrAdHoc)
                    {
                        if (cfs.ApplicableMonth == null && (isFirstInvoice || !alreadyBilledHeadIds.Contains(cfs.FeeHeadId)))
                        {
                            selected.Add(cfs);
                        }
                    }
                }
                return selected.GroupBy(h => h.FeeHeadId).Select(g => g.First()).ToList();
            }

            var applicableSchoolHeads = SelectApplicableFeeHeads(schoolStructures, isFirstSchoolInvoice, schoolBilledOneTime);

            // Coaching registration checks (date-only comparison prevents time-of-day cutoff edge cases)
            bool hasPriorCoachingInvoice = studentsWithPriorCoachingInvoiceSet.Contains(s.Id);
            bool isCoachingAdmissionMonth = (effectiveCoachingDate.Date >= studentPeriodStart.Date && effectiveCoachingDate.Date <= studentPeriodEnd.Date);
            bool isRolledOverCoachingMonth = (effectiveCoachingDate.Day > cutoffDay && rolloverPolicy == "NextMonthFull" &&
                effectiveCoachingDate.Date.AddMonths(1) >= studentPeriodStart.Date && effectiveCoachingDate.Date.AddMonths(1) <= studentPeriodEnd.Date && !hasPriorCoachingInvoice);
            bool isFirstCoachingInvoice = !hasPriorCoachingInvoice || isCoachingAdmissionMonth || isRolledOverCoachingMonth;

            var applicableCoachingHeads = SelectApplicableFeeHeads(coachingStructures, isFirstCoachingInvoice, coachingBilledOneTime);

            var studentOverrideMap = ResolveStudentOverridesForPeriod(overridesByStudent, s, studentPeriodStart, studentPeriodEnd);
            var invoiceItems = new List<FeeInvoiceItem>();
            decimal totalAmount = 0;

            // Detect any shared fee heads between School and Coaching in this invoice to differentiate smoothly
            var sharedFeeHeadIds = applicableSchoolHeads.Select(h => h.FeeHeadId)
                .Intersect(applicableCoachingHeads.Select(h => h.FeeHeadId))
                .ToHashSet();

            if (applicableSchoolHeads.Count > 0 || applicableCoachingHeads.Count > 0)
            {
                // Add School items
                foreach (var head in applicableSchoolHeads)
                {
                    // Fail-Safe 1: Skip HOSTEL, MESS, and TRANS from class matrix because residential and
                    // transport charges are dynamically and exclusively computed from student's active
                    // HostelBed and TransportAllocation (prevents accidental double-charging or charging non-bus commuters).
                    if (head.FeeHead != null && (head.FeeHead.Code == "HOSTEL" || head.FeeHead.Code == "MESS" || head.FeeHead.Code == "TRANS"))
                    {
                        continue;
                    }

                    // Optional Library Safeguard: If student did not opt into library, never charge LIB from matrix
                    if (head.FeeHead != null && head.FeeHead.Code == "LIB" && !s.IsLibraryMember)
                    {
                        continue;
                    }

                    decimal unitAmt = studentOverrideMap.TryGetValue(head.FeeHeadId, out var scOv)
                        ? scOv.CustomAmount
                        : head.Amount;

                    // Fail-Safe 2: Skip non-positive amounts (e.g. ₹0 fee heads) so no empty invoice items are generated
                    if (unitAmt <= 0)
                    {
                        continue;
                    }

                    bool isRecurring = head.FeeHead == null || head.FeeHead.Frequency == "Monthly" || head.FeeHead.Frequency == "Quarterly";
                    decimal headAmount = isRecurring ? (unitAmt * studentCycleMonths) : unitAmt;
                    totalAmount += headAmount;

                    string headName = head.FeeHead?.Name ?? "Fee Head";

                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = head.FeeHeadId,
                        HeadName = headName,
                        Amount = headAmount,
                        PaidAmount = 0,
                        Description = $"School:{head.FeeHeadId}"
                    });
                }

                // Add Coaching items
                foreach (var head in applicableCoachingHeads)
                {
                    decimal unitAmt = studentOverrideMap.TryGetValue(head.FeeHeadId, out var coOv)
                        ? coOv.CustomAmount
                        : head.Amount;
                    if (unitAmt <= 0)
                    {
                        continue;
                    }

                    bool isRecurring = head.FeeHead == null || head.FeeHead.Frequency == "Monthly" || head.FeeHead.Frequency == "Quarterly";
                    decimal headAmount = isRecurring ? (unitAmt * studentCycleMonths) : unitAmt;
                    totalAmount += headAmount;

                    string headName = sharedFeeHeadIds.Contains(head.FeeHeadId)
                        ? $"{head.FeeHead?.Name ?? "Fee Head"} ({s.Batch?.Name ?? "Coaching"})"
                        : (head.FeeHead?.Name ?? "Fee Head");

                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = head.FeeHeadId,
                        HeadName = headName,
                        Amount = headAmount,
                        PaidAmount = 0,
                        Description = $"Coaching:{head.FeeHeadId}"
                    });
                }
            }
            else
            {
                // Fallback: If no fee structure is configured in ClassFeeStructures
                if (s.IsSchoolStudent && s.IsCoachingStudent)
                {
                    // Dual-enrolled: School + Coaching
                    var schoolRate = 2500m * studentCycleMonths;
                    totalAmount += schoolRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = tuiFeeHead?.Id,
                        HeadName = tuiFeeHead?.Name ?? "School Tuition Fee",
                        Amount = schoolRate,
                        PaidAmount = 0,
                        Description = $"School:{tuiFeeHead?.Id}"
                    });

                    var coachingRate = (s.Batch?.StandardMonthlyFee ?? 1500m) * studentCycleMonths;
                    totalAmount += coachingRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = coachFeeHead?.Id,
                        HeadName = coachFeeHead?.Name ?? $"{s.Batch?.Name ?? "Coaching"} Tuition Fee",
                        Amount = coachingRate,
                        PaidAmount = 0,
                        Description = $"Coaching:{coachFeeHead?.Id}"
                    });
                }
                else if (s.IsCoachingStudent && !s.IsSchoolStudent)
                {
                    if (s.Batch?.StandardMonthlyFee > 0)
                    {
                        var fallbackHeadName = coachFeeHead?.Name ?? $"{s.Batch?.Name ?? "Coaching"} Tuition Fee";
                        var fallbackHeadId = coachFeeHead?.Id;
                        var monthlyRate = s.Batch.StandardMonthlyFee;
                        var coachingTotal = monthlyRate * studentCycleMonths;
                        totalAmount = coachingTotal;
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId = _currentUser.TenantId,
                            FeeHeadId = fallbackHeadId,
                            HeadName = fallbackHeadName,
                            Amount = coachingTotal,
                            PaidAmount = 0,
                            Description = $"Coaching:{fallbackHeadId}"
                        });
                    }
                    else
                    {
                        skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): Standard monthly fee is ₹0 or not configured for coaching batch '{s.Batch?.Name ?? "General"}'. Please configure fees in Fee Matrix.");
                        skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): कोचिंग बैच '{s.Batch?.Name ?? "General"}' की मासिक फीस सेट नहीं है। कृपया Fee Matrix में फीस सेट करें।");
                        skippedCount++;
                        continue;
                    }
                }
                else
                {
                    // Guard: Unconfigured school class fee structure — skip
                    skipReasonsEn.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): No fee matrix structure configured for Class '{s.Class?.Name ?? "School"}'. Please configure fees in Fee Matrix.");
                    skipReasonsHi.Add($"{s.StudentName} (Roll: {s.RollNumber ?? "N/A"}): कक्षा '{s.Class?.Name ?? "School"}' का फीस स्ट्रक्चर Fee Matrix में सेट नहीं है। कृपया Fee Matrix में फीस सेट करें।");
                    skippedCount++;
                    continue;
                }
            }

            totalAmount += AppendExtraMonthlyStudentOverrides(_currentUser.TenantId, invoiceItems, studentOverrideMap, studentCycleMonths, s.IsSchoolStudent, s.IsCoachingStudent);

            // Dual-enrollment safeguard: ensure Coaching Fee is present if student is enrolled in a Coaching Batch
            bool hasCoachingHead = invoiceItems.Any(i =>
                (i.Description != null && i.Description.StartsWith("Coaching:")) ||
                (coachFeeHead != null && i.FeeHeadId == coachFeeHead.Id));
            if (s.BatchId.HasValue && s.IsCoachingStudent && !hasCoachingHead && (s.Batch?.StandardMonthlyFee ?? 0) > 0 && effectiveCoachingDate.Date <= studentPeriodEnd.Date)
            {
                var unitCoach = (coachFeeHead != null && studentOverrideMap.TryGetValue(coachFeeHead.Id, out var dualOv))
                    ? dualOv.CustomAmount
                    : (s.Batch?.StandardMonthlyFee ?? 0);
                var coachingRate = unitCoach * studentCycleMonths;
                if (coachingRate > 0)
                {
                    totalAmount += coachingRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = coachFeeHead?.Id,
                        HeadName = coachFeeHead?.Name ?? $"{s.Batch?.Name ?? "Coaching"} Tuition Fee",
                        Amount = coachingRate,
                        PaidAmount = 0,
                        Description = $"Coaching:{coachFeeHead?.Id}"
                    });
                }
            }

            // Dual-enrollment safeguard: ensure School Tuition Fee is present ONLY if student is explicitly enrolled in School
            bool hasSchoolHead = invoiceItems.Any(i =>
                (i.Description != null && i.Description.StartsWith("School:")) ||
                (tuiFeeHead != null && i.FeeHeadId == tuiFeeHead.Id));
            if (s.IsSchoolStudent && s.ClassId.HasValue && !hasSchoolHead && effectiveSchoolDate.Date <= studentPeriodEnd.Date)
            {
                var schoolFee = feeStructures.FirstOrDefault(cfs => cfs.ClassId == s.ClassId.Value && cfs.FeeHead != null && (cfs.FeeHead.Frequency == "Monthly" || cfs.ApplicableMonth == null) && (cfs.FeeHead.Code == "TUI" || cfs.FeeHead.ApplicableTo == "School"))?.Amount ?? 0m;
                if (schoolFee > 0)
                {
                    var schoolRate = schoolFee * studentCycleMonths;
                    totalAmount += schoolRate;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = tuiFeeHead?.Id,
                        HeadName = tuiFeeHead?.Name ?? "School Tuition Fee",
                        Amount = schoolRate,
                        PaidAmount = 0,
                        Description = $"School:{tuiFeeHead?.Id}"
                    });
                }
            }

            // ── Inject Hostel Charges (if this student has an active bed allocation) ──
            if (allocationByStudent.TryGetValue(s.Id, out var allocation))
            {
                var bedLabel  = allocation.Bed?.BedCode ?? "Bed";
                var roomLabel = allocation.Bed?.Room?.RoomNumber ?? "Room";
                var hostelLabel = allocation.Bed?.Room?.Hostel?.Name ?? "Hostel";

                if (allocation.MonthlyRent > 0)
                {
                    decimal unitRent = (hostelFeeHeadId.HasValue && studentOverrideMap.TryGetValue(hostelFeeHeadId.Value, out var hostelOv))
                        ? hostelOv.CustomAmount
                        : allocation.MonthlyRent;
                    decimal rentAmount = unitRent * studentCycleMonths;
                    if (rentAmount > 0)
                    {
                        totalAmount += rentAmount;
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId  = _currentUser.TenantId,
                            FeeHeadId = hostelFeeHeadId,
                            HeadName  = $"Hostel / Accommodation Fee (Rm {roomLabel} - Bed {bedLabel})",
                            Amount    = rentAmount,
                            PaidAmount = 0
                        });
                    }
                }

                if (allocation.IsMessIncluded && allocation.MonthlyMessFee > 0)
                {
                    decimal unitMess = (messFeeHeadId.HasValue && studentOverrideMap.TryGetValue(messFeeHeadId.Value, out var messOv))
                        ? messOv.CustomAmount
                        : allocation.MonthlyMessFee;
                    decimal messAmount = unitMess * studentCycleMonths;
                    if (messAmount > 0)
                    {
                        totalAmount += messAmount;
                        invoiceItems.Add(new FeeInvoiceItem
                        {
                            TenantId  = _currentUser.TenantId,
                            FeeHeadId = messFeeHeadId,
                            HeadName  = $"Mess & Dining Fee ({allocation.MessPlan})",
                            Amount    = messAmount,
                            PaidAmount = 0
                        });
                    }
                }
            }
            // ─────────────────────────────────────────────────────────────────────

            // ── Inject Optional Library / Reading Room Fee (if opted-in by this student) ──
            if (s.IsLibraryMember && s.MonthlyLibraryFee > 0)
            {
                decimal unitLib = (libFeeHeadId.HasValue && studentOverrideMap.TryGetValue(libFeeHeadId.Value, out var libOv))
                    ? libOv.CustomAmount
                    : s.MonthlyLibraryFee;
                decimal libAmount = unitLib * studentCycleMonths;
                if (libAmount > 0)
                {
                    totalAmount += libAmount;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId   = _currentUser.TenantId,
                        FeeHeadId  = libFeeHeadId,
                        HeadName   = $"Library & Reading Room ({s.LibraryMembershipType ?? "Membership"})",
                        Amount     = libAmount,
                        PaidAmount = 0
                    });
                }
            }

            // ── Inject Transport Fee (if student has active transport allocation) ──
            TransportAllocation? transportAlloc = null;
            if (s.IsTransportStudent)
            {
                if (s.TransportAllocationId.HasValue)
                    transportByAllocId.TryGetValue(s.TransportAllocationId.Value, out transportAlloc);
                if (transportAlloc == null)
                    transportByStudent.TryGetValue(s.Id, out transportAlloc);
            }
            decimal baseTransportMonthlyFare = transportAlloc != null && !transportAlloc.IsFreeAllocation
                ? ((transportAlloc.Stop != null && transportAlloc.Stop.MonthlyFare > 0) ? transportAlloc.Stop.MonthlyFare : transportAlloc.MonthlyFare)
                : 0m;
            decimal effectiveTransportMonthlyFare = baseTransportMonthlyFare > 0
                ? ((transFeeHeadId.HasValue && studentOverrideMap.TryGetValue(transFeeHeadId.Value, out var transOv))
                    ? transOv.CustomAmount
                    : baseTransportMonthlyFare)
                : 0m;
            if (transportAlloc != null && !transportAlloc.IsFreeAllocation && effectiveTransportMonthlyFare > 0)
            {
                decimal transAmount = effectiveTransportMonthlyFare * studentCycleMonths;
                totalAmount += transAmount;
                invoiceItems.Add(new FeeInvoiceItem
                {
                    TenantId   = _currentUser.TenantId,
                    FeeHeadId  = transFeeHeadId,
                    HeadName   = $"Transport Fee ({transportAlloc.Stop?.StopName ?? "Bus"})",
                    Amount     = transAmount,
                    PaidAmount = 0
                });
            }

            // ── Inject Dynamic Attendance Absence Fine (UI Configurable: PerBlock or Flat) ──
            if (fineEnabled && fineUnitAmount > 0 && fineThreshold > 0 && studentAbsences.TryGetValue(s.Id, out int absentDays) && absentDays >= fineThreshold)
            {
                decimal calculatedFine = 0;

                if (string.Equals(fineMode, "Flat", StringComparison.OrdinalIgnoreCase))
                {
                    // Option 1: Flat Fine once threshold met (e.g. 3+ days = flat ₹10)
                    calculatedFine = fineUnitAmount;
                }
                else
                {
                    // Option 2: Dynamic Multiplied Slab (e.g. every 3 days absent = ₹10, 6 days = ₹20, 9 days = ₹30)
                    int blocks = absentDays / fineThreshold;
                    calculatedFine = blocks * fineUnitAmount;
                }

                string headName = attnFineFeeHead?.Name ?? "Attendance Absence Fine";
                string fineDescription = $"Attendance Absence Penalty (Absent: {absentDays} days)";

                if (calculatedFine > 0)
                {
                    totalAmount += calculatedFine;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = attnFineFeeHead?.Id,
                        HeadName = headName,
                        Description = fineDescription,
                        Amount = calculatedFine,
                        PaidAmount = 0
                    });
                }
            }

            // ── Inject Admission Kit Items (Physical Kit items issued from store with 'Added to Fee Bill' that don't already have a standalone INV-STK invoice) ──
            if (pendingKitsByStudent.TryGetValue(s.Id, out var kitOutwardsForStudent))
            {
                foreach (var outward in kitOutwardsForStudent)
                {
                    bool alreadyHasStkInvoice = candidateExistingInvoices.Any(ci => ci.StudentId == s.Id && ci.Title != null && ci.Title.Contains(outward.IssueNumber));
                    if (alreadyHasStkInvoice)
                    {
                        outward.PaymentStatus = "BilledInFeeInvoice";
                        continue;
                    }
                    foreach (var oi in outward.Items)
                    {
                        var kitItemName = oi.Item?.ItemName ?? "Admission Kit Item";
                        var lineAmount = oi.TotalAmount;
                        if (lineAmount > 0)
                        {
                            totalAmount += lineAmount;
                            invoiceItems.Add(new FeeInvoiceItem
                            {
                                TenantId = _currentUser.TenantId,
                                HeadName = $"Kit: {kitItemName}",
                                Amount = lineAmount,
                                PaidAmount = 0,
                                Description = "InventoryKit"
                            });
                        }
                    }

                    // Mark outward as billed in fee invoice
                    outward.PaymentStatus = "BilledInFeeInvoice";
                    outward.Remarks = string.IsNullOrEmpty(outward.Remarks)
                        ? "Billed in Student Fee Invoice"
                        : $"{outward.Remarks} | Billed in Student Fee Invoice";
                }
            }

            // ── Automated Concession & Sibling Discount Engine ──
            decimal totalConcessionAmount = 0;
            var concessionReasons = new List<string>();
            bool siblingConcessionApplied = false;

            // Dynamic academic base: recurring academic heads configured in this student's own
            // School Class / Coaching Batch fee matrix + system-resolved TUI / COACH heads.
            // Residential, transport, library, fines and kit lines are never discounted here.
            var excludedHeadIds = new HashSet<Guid>(new[] { hostelFeeHeadId, messFeeHeadId, transFeeHeadId, libFeeHeadId, attnFineFeeHead?.Id }
                .Where(x => x.HasValue).Select(x => x!.Value));
            var academicHeadIds = schoolStructures.Concat(coachingStructures)
                .Where(cfs => cfs.FeeHead == null || cfs.FeeHead.Frequency == "Monthly" || cfs.FeeHead.Frequency == "Quarterly")
                .Select(cfs => cfs.FeeHeadId)
                .Where(id => !excludedHeadIds.Contains(id))
                .ToHashSet();
            if (coachFeeHead != null) academicHeadIds.Add(coachFeeHead.Id);
            if (tuiFeeHead != null) academicHeadIds.Add(tuiFeeHead.Id);

            decimal GetAcademicBaseAmount()
            {
                var academicItems = invoiceItems.Where(it => it.Amount > 0 && it.FeeHeadId.HasValue && academicHeadIds.Contains(it.FeeHeadId.Value)).ToList();
                if (academicItems.Any()) return academicItems.Sum(it => it.Amount);
                // Legacy fallback for items generated without a linked fee head
                var legacyItems = invoiceItems.Where(it => it.Amount > 0 && !it.FeeHeadId.HasValue &&
                    it.Description != "InventoryKit").ToList();
                return legacyItems.Any() ? legacyItems.Sum(it => it.Amount) : 0m;
            }

            // 1. Explicit Student Concessions (Merit, Staff Ward, RTE, etc.)
            if (concessionsByStudent.TryGetValue(s.Id, out var studentConcessions))
            {
                foreach (var conc in studentConcessions)
                {
                    decimal discount = 0;
                    if (conc.DiscountMode == "Percentage")
                    {
                        if (conc.FeeHeadId.HasValue)
                        {
                            var targetItems = invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value);
                            var baseAmt = targetItems.Sum(it => it.Amount);
                            discount = Math.Round(baseAmt * (conc.DiscountValue / 100m), 2);
                        }
                        else
                        {
                            var baseAmt = GetAcademicBaseAmount();
                            discount = Math.Round(baseAmt * (conc.DiscountValue / 100m), 2);
                        }
                    }
                    else
                    {
                        var maxBase = conc.FeeHeadId.HasValue
                            ? invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value && it.Amount > 0).Sum(it => it.Amount)
                            : totalAmount;
                        discount = Math.Min(conc.DiscountValue * studentCycleMonths, Math.Max(0m, maxBase));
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
                            TenantId = _currentUser.TenantId,
                            FeeHeadId = conc.FeeHeadId,
                            HeadName = $"🎁 Concession: {label}",
                            Amount = -discount,
                            PaidAmount = 0
                        });
                    }
                }
            }

            // 2. Automatic Sibling Discount (if not already granted via explicit concession)
            if (siblingLinksByStudent.TryGetValue(s.Id, out var sibLinks) && !siblingConcessionApplied)
            {
                var bestSibLink = sibLinks.OrderByDescending(x => x.DiscountPercent).First();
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
                            TenantId = _currentUser.TenantId,
                            FeeHeadId = null,
                            HeadName = $"🎁 Sibling Concession: {bestSibLink.DiscountPercent}% Off",
                            Amount = -sibDiscount,
                            PaidAmount = 0
                        });
                    }
                }
            }

            // 3. Month Exemption / Emergency Relief Waiver (partial or multi-month span exempt months)
            if (activeMonthExemptions.Count > 0)
            {
                for (int mi = 0; mi < studentCycleMonths; mi++)
                {
                    var mDate = studentPeriodStart.AddMonths(mi);
                    var monthRules = activeMonthExemptions
                        .Where(r => r.Year == mDate.Year && r.Month == mDate.Month && r.MatchesStudent(s, manualHasCoaching))
                        .ToList();
                    foreach (var exRule in monthRules)
                    {
                        decimal exDisc = exRule.ComputeExemptionConcessionForItems(invoiceItems, studentCycleMonths, 1);
                        decimal maxRem = Math.Max(0m, totalAmount - totalConcessionAmount);
                        exDisc = Math.Min(exDisc, maxRem);
                        if (exDisc > 0)
                        {
                            totalConcessionAmount += exDisc;
                            var lbl = $"Month Relief ({mDate:MMM yyyy} • {exRule.DiscountPercent:0.##}%): {exRule.Reason}";
                            concessionReasons.Add(lbl);
                            invoiceItems.Add(new FeeInvoiceItem
                            {
                                TenantId = _currentUser.TenantId,
                                FeeHeadId = null,
                                HeadName = $"🛡️ Relief: {exRule.Reason} ({mDate:MMM yyyy})",
                                Amount = -exDisc,
                                PaidAmount = 0
                            });
                        }
                    }
                }
            }

            var netTotalAmount = Math.Max(0, totalAmount - totalConcessionAmount);

            var invoice = new FeeInvoice
            {
                TenantId      = _currentUser.TenantId,
                BranchId      = s.BranchId ?? s.Batch?.BranchId ?? _currentUser.BranchId,
                StudentId     = s.Id,
                ClassId       = s.ClassId,
                ClassName     = s.Class?.Name,
                SectionId     = s.SectionId,
                SectionName   = s.Section?.Name,
                InvoiceNumber = $"INV-{studentStartYear}{studentStartMonth:D2}{studentCycleSuffix}-{random.Next(100, 999)}",
                Title         = $"{studentPeriodLabel} Fee ({studentCycleLabel})",
                InvoiceCategory = (s.IsSchoolStudent && s.IsCoachingStudent) ? "Integrated" :
                                  (s.IsSchoolStudent) ? "School" :
                                  (s.IsCoachingStudent || s.BatchId.HasValue) ? "Coaching" : "General",
                TotalAmount   = netTotalAmount,
                ConcessionAmount = totalConcessionAmount,
                ConcessionReason = concessionReasons.Any() ? string.Join("; ", concessionReasons) : null,
                CreatedByName = _currentUser.Username ?? "System",
                PaidAmount    = 0,
                DueDate       = (studentStartYear == dto.Year && studentStartMonth == dto.Month)
                    ? dto.DueDate
                    : new DateTime(studentStartYear, studentStartMonth, Math.Min(10, DateTime.DaysInMonth(studentStartYear, studentStartMonth))),
                Status        = InvoiceStatus.Pending,
                CreatedAt     = DateTime.UtcNow,
                Items         = invoiceItems
            };

            // ── Automatic FIFO Advance Fee Adjustment ────────────────────────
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

                // Distribute advance adjustment across positive invoice items in FIFO order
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
                    TenantId = _currentUser.TenantId,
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

            newInvoices.Add(invoice);
        }

        if (newInvoices.Count > 0)
        {
            _dbContext.FeeInvoices.AddRange(newInvoices);
            if (newAdvancePayments.Count > 0)
            {
                _dbContext.FeePayments.AddRange(newAdvancePayments);
            }
            await _dbContext.SaveChangesAsync();
        }

        string defaultCycleLabel = dto.BillingCycle switch
        {
            BillingCycle.Quarterly   => "Quarterly",
            BillingCycle.HalfYearly  => "Half-Yearly",
            BillingCycle.Yearly      => "Yearly",
            _                        => "Monthly"
        };

        string msg;
        string? msgHi = null;
        string invoiceWord = newInvoices.Count == 1 ? "invoice" : "invoices";
        string invoiceWordHi = "इनवॉइस";

        var totalConcessionsApplied = newInvoices.Sum(i => i.ConcessionAmount);
        var totalAdvanceAdjusted = newInvoices.Sum(i => i.AdvanceAdjustedAmount);
        var concessionSuffix = (totalConcessionsApplied > 0 ? $" (₹{totalConcessionsApplied:N2} in automatic sibling discounts & fee concessions applied!)" : "") +
                               (totalAdvanceAdjusted > 0 ? $" (₹{totalAdvanceAdjusted:N2} Advance Paid auto-adjusted via FIFO!)" : "");
        var concessionSuffixHi = (totalConcessionsApplied > 0 ? $" (₹{totalConcessionsApplied:N2} ऑटोमैटिक छूट/कंसेशन लागू किया गया!)" : "") +
                                 (totalAdvanceAdjusted > 0 ? $" (₹{totalAdvanceAdjusted:N2} एडवांस फीस FIFO से ऑटो-एडजस्ट की गई!)" : "");

        if (newInvoices.Count == 1 && dto.StudentId.HasValue)
        {
            var inv = newInvoices[0];
            var st = students.FirstOrDefault(x => x.Id == inv.StudentId);
            string studentName = st?.StudentName ?? "Student";

            // Extract period from invoice Title e.g. "November 2026 Fee (Monthly)" -> "November 2026"
            string invPeriod = inv.Title.Contains(" Fee")
                ? inv.Title.Substring(0, inv.Title.IndexOf(" Fee"))
                : defaultPeriodLabel;

            bool wasRolledOver = !invPeriod.Contains(defaultPeriodLabel, StringComparison.OrdinalIgnoreCase);
            string rolloverNote = wasRolledOver
                ? $" (billed from {invPeriod} as per admission cutoff policy)"
                : "";
            string rolloverNoteHi = wasRolledOver
                ? $" (एडमिशन कट-ऑफ नीति अनुसार {invPeriod} से बिलिंग)"
                : "";

            msg = $"Successfully generated {defaultCycleLabel} invoice for {studentName} for {invPeriod}{rolloverNote}.{concessionSuffix}";
            msgHi = $"{studentName} के लिए {invPeriod} का {defaultCycleLabel} इनवॉइस सफलतापूर्वक बनाया गया{rolloverNoteHi}।{concessionSuffixHi}";
        }
        else if (newInvoices.Count > 0 && skippedCount == 0)
        {
            msg = $"Successfully generated {newInvoices.Count} {defaultCycleLabel} {invoiceWord} for {defaultPeriodLabel}.{concessionSuffix}";
            msgHi = $"{defaultPeriodLabel} के लिए {newInvoices.Count} {defaultCycleLabel} {invoiceWordHi} सफलतापूर्वक बनाए गए।{concessionSuffixHi}";
        }
        else if (newInvoices.Count > 0 && skippedCount > 0)
        {
            msg = $"Successfully generated {newInvoices.Count} {defaultCycleLabel} {invoiceWord} for {defaultPeriodLabel}. ({skippedCount} already existed or outside enrollment window and were skipped).{concessionSuffix}";
            msgHi = $"{defaultPeriodLabel} के लिए {newInvoices.Count} {defaultCycleLabel} {invoiceWordHi} सफलतापूर्वक बनाए गए। ({skippedCount} छात्र पहले से बने होने या कट-ऑफ के कारण स्किप हुए)।{concessionSuffixHi}";
        }
        else if (newInvoices.Count == 0 && skippedCount > 0)
        {
            var summaryListEn = skipReasonsEn.Take(4).ToList();
            var summaryListHi = skipReasonsHi.Take(4).ToList();
            if (skipReasonsEn.Count > 4)
            {
                summaryListEn.Add($"...and {skipReasonsEn.Count - 4} more student(s)");
                summaryListHi.Add($"...और {skipReasonsHi.Count - 4} अन्य छात्र");
            }
            string reasonDetailsEn = summaryListEn.Any()
                ? "\n\nReason Details:\n• " + string.Join("\n• ", summaryListEn)
                : "";
            string reasonDetailsHi = summaryListHi.Any()
                ? "\n\nकारण विवरण:\n• " + string.Join("\n• ", summaryListHi)
                : "";
            msg = $"0 invoices generated ({skippedCount} student(s) skipped for {defaultPeriodLabel}):{reasonDetailsEn}";
            msgHi = $"कोई इनवॉइस जनरेट नहीं हुआ ({defaultPeriodLabel} के लिए {skippedCount} छात्र स्किप हुए):{reasonDetailsHi}";
        }
        else
        {
            msg = $"No eligible students found matching the selected scope for {defaultPeriodLabel}.";
            msgHi = $"{defaultPeriodLabel} के लिए चयनित स्कोप में कोई पात्र छात्र नहीं मिला।";
        }

        return Ok(new GenerateMonthlyInvoicesResultDto(
            newInvoices.Count,
            skippedCount,
            msg,
            msgHi
        ));
    }

    private static TimeZoneInfo ResolveIstTimeZone()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        catch
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
            catch { return TimeZoneInfo.Utc; }
        }
    }

    private static DateTime GetEffectiveStudentDoj(Student s, bool hasSchoolModule, bool hasCoachingModule, string scopeMode)
    {
        var schoolDate = s.JoiningDate;
        var coachDate = s.CoachingJoiningDate ?? s.JoiningDate;

        if (!hasCoachingModule || string.Equals(scopeMode, "school", StringComparison.OrdinalIgnoreCase))
            return schoolDate;
        if (!hasSchoolModule || string.Equals(scopeMode, "coaching", StringComparison.OrdinalIgnoreCase))
            return coachDate;

        if (s.IsSchoolStudent && s.IsCoachingStudent)
        {
            if (schoolDate > DateTime.MinValue && coachDate > DateTime.MinValue)
                return schoolDate <= coachDate ? schoolDate : coachDate;
            return schoolDate > DateTime.MinValue ? schoolDate : coachDate;
        }
        return s.IsCoachingStudent ? coachDate : schoolDate;
    }

    private static DateTime ComputeBillingStartMonth(DateTime effectiveDoj, int cutoffDay, string rolloverPolicy)
    {
        if (effectiveDoj <= DateTime.MinValue) return DateTime.MinValue;
        var monthStart = new DateTime(effectiveDoj.Year, effectiveDoj.Month, 1);
        return (effectiveDoj.Day > cutoffDay && string.Equals(rolloverPolicy, "NextMonthFull", StringComparison.OrdinalIgnoreCase))
            ? monthStart.AddMonths(1)
            : monthStart;
    }

    private sealed record CatchUpSpan(int StartYear, int StartMonth, int EndYear, int EndMonth, int MonthCount);

    private static List<CatchUpSpan> BuildCatchUpSpans(List<(int Year, int Month)> unbilledMonths, string catchUpMode)
    {
        var spans = new List<CatchUpSpan>();
        if (unbilledMonths.Count == 0) return spans;

        if (!string.Equals(catchUpMode, "YearlyConsolidated", StringComparison.OrdinalIgnoreCase))
        {
            foreach (var m in unbilledMonths)
                spans.Add(new CatchUpSpan(m.Year, m.Month, m.Year, m.Month, 1));
            return spans;
        }

        // Group by calendar year, and split into contiguous consecutive-month spans so
        // any pre-billed intermediate month is never overlapped or double-charged.
        foreach (var yearGroup in unbilledMonths.GroupBy(x => x.Year).OrderBy(g => g.Key))
        {
            var orderedMonths = yearGroup.Select(x => x.Month).Distinct().OrderBy(m => m).ToList();
            int runStart = orderedMonths[0];
            int prev = orderedMonths[0];

            for (int i = 1; i < orderedMonths.Count; i++)
            {
                int cur = orderedMonths[i];
                if (cur == prev + 1)
                {
                    prev = cur;
                }
                else
                {
                    spans.Add(new CatchUpSpan(yearGroup.Key, runStart, yearGroup.Key, prev, prev - runStart + 1));
                    runStart = cur;
                    prev = cur;
                }
            }
            spans.Add(new CatchUpSpan(yearGroup.Key, runStart, yearGroup.Key, prev, prev - runStart + 1));
        }
        return spans;
    }

    private sealed record CatchUpScopeContext(
        bool HasSchoolModule,
        bool HasCoachingModule,
        string NormalizedScope,
        List<Student> ScopeStudents,
        int SuspendedExcludedCount,
        List<Guid> SelectedClassIds,
        int CutoffDay,
        string RolloverPolicy,
        int FyStartMonth,
        int DueCutoffDay,
        List<ClassFeeStructure> FeeStructures,
        List<string> MissingMatrixClassNames,
        HashSet<Guid> UnconfiguredClassIds
    );

    private static bool IsStudentBillingPausedForPeriod(Student s, DateTime periodStart, DateTime periodEnd)
    {
        if (!s.IsSuspended || !s.PauseFeesDuringSuspension) return false;
        bool startsOnOrBeforePeriodEnd = !s.SuspendedFromDate.HasValue || s.SuspendedFromDate.Value.Date <= periodEnd.Date;
        bool endsOnOrAfterPeriodStart = !s.SuspendedUntilDate.HasValue || s.SuspendedUntilDate.Value.Date >= periodStart.Date;
        return startsOnOrBeforePeriodEnd && endsOnOrAfterPeriodStart;
    }

    private async Task<CatchUpScopeContext> LoadCatchUpScopeContextAsync(CatchUpInvoicesRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        bool hasSchoolModule = tenant?.HasSchoolModule ?? true;
        bool hasCoachingModule = tenant?.HasCoachingModule ?? true;

        string normalizedScope = (dto.ScopeMode ?? "all").Trim().ToLowerInvariant();
        if (!hasCoachingModule && normalizedScope == "coaching") normalizedScope = "school";
        if (!hasSchoolModule && normalizedScope == "school") normalizedScope = "coaching";

        var selectedClassIds = (dto.ClassIds ?? new List<Guid>())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        if (selectedClassIds.Count == 0 && dto.ClassId.HasValue && dto.ClassId.Value != Guid.Empty)
            selectedClassIds.Add(dto.ClassId.Value);

        var baseQuery = _dbContext.Students
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive)
            .AsQueryable();

        if (dto.StudentId.HasValue && dto.StudentId.Value != Guid.Empty)
        {
            baseQuery = baseQuery.Where(s => s.Id == dto.StudentId.Value);
        }

        if (normalizedScope == "school" || (!hasCoachingModule && hasSchoolModule))
        {
            baseQuery = baseQuery.Where(s => s.IsSchoolStudent);
            if (selectedClassIds.Count > 0)
                baseQuery = baseQuery.Where(s => s.ClassId.HasValue && selectedClassIds.Contains(s.ClassId.Value));
        }
        else if (normalizedScope == "coaching" && hasCoachingModule)
        {
            baseQuery = baseQuery.Where(s => s.IsCoachingStudent);
            if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
                baseQuery = baseQuery.Where(s => s.BatchId == dto.BatchId.Value);
            else if (selectedClassIds.Count > 0)
                baseQuery = baseQuery.Where(s => s.ClassId.HasValue && selectedClassIds.Contains(s.ClassId.Value));
        }
        else
        {
            if (selectedClassIds.Count > 0)
                baseQuery = baseQuery.Where(s => s.ClassId.HasValue && selectedClassIds.Contains(s.ClassId.Value));
            if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
                baseQuery = baseQuery.Where(s => s.BatchId == dto.BatchId.Value);
        }

        if (dto.BranchId.HasValue && dto.BranchId != Guid.Empty)
        {
            baseQuery = baseQuery.Where(s => s.BranchId == dto.BranchId.Value || (s.Batch != null && s.Batch.BranchId == dto.BranchId.Value));
        }

        var allMatching = await baseQuery.ToListAsync();
        int suspendedExcludedCount = allMatching.Count(s => s.IsSuspended && s.PauseFeesDuringSuspension);
        var scopeStudents = allMatching;

        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);
        int cutoffDay = autoSettings?.AdmissionCutoffDay > 0 ? Math.Clamp(autoSettings.AdmissionCutoffDay, 1, 28) : 20;
        string rolloverPolicy = !string.IsNullOrWhiteSpace(autoSettings?.AdmissionRolloverPolicy) ? autoSettings.AdmissionRolloverPolicy : "NextMonthFull";
        int fyStartMonth = autoSettings?.FinancialYearStartMonth > 0 ? Math.Clamp(autoSettings.FinancialYearStartMonth, 1, 12) : 4;
        int dueCutoffDay = autoSettings?.LateFineDueCutoffDay > 0 ? Math.Clamp(autoSettings.LateFineDueCutoffDay, 1, 28) : 10;

        var classIds = scopeStudents.Where(s => s.IsSchoolStudent && s.ClassId.HasValue).Select(s => s.ClassId!.Value).Distinct().ToList();
        foreach (var cid in selectedClassIds)
        {
            if (!classIds.Contains(cid)) classIds.Add(cid);
        }
        var batchIds = hasCoachingModule
            ? scopeStudents.Where(s => s.IsCoachingStudent && s.BatchId.HasValue).Select(s => s.BatchId!.Value).Distinct().ToList()
            : new List<Guid>();

        var feeStructures = await _dbContext.ClassFeeStructures
            .AsNoTracking()
            .Include(cfs => cfs.FeeHead)
            .Where(cfs => cfs.TenantId == tenantId && cfs.IsActive &&
                ((cfs.ClassId.HasValue && classIds.Contains(cfs.ClassId.Value)) ||
                 (cfs.BatchId.HasValue && batchIds.Contains(cfs.BatchId.Value))))
            .ToListAsync();

        var checkClassIds = selectedClassIds.Count > 0 ? selectedClassIds : classIds;
        var unconfiguredClassIds = checkClassIds
            .Where(cid => !feeStructures.Any(cfs => cfs.ClassId == cid && cfs.IsActive && cfs.Amount > 0))
            .ToHashSet();

        var missingMatrixNames = new List<string>();
        if (unconfiguredClassIds.Count > 0)
        {
            missingMatrixNames = await _dbContext.SchoolClasses
                .AsNoTracking()
                .Where(c => unconfiguredClassIds.Contains(c.Id))
                .OrderBy(c => c.Name)
                .Select(c => c.Name)
                .ToListAsync();
        }

        return new CatchUpScopeContext(
            hasSchoolModule,
            hasCoachingModule,
            normalizedScope,
            scopeStudents,
            suspendedExcludedCount,
            selectedClassIds,
            cutoffDay,
            rolloverPolicy,
            fyStartMonth,
            dueCutoffDay,
            feeStructures,
            missingMatrixNames,
            unconfiguredClassIds
        );
    }

    [HttpPost("catchup-from-doj/preview")]
    public async Task<ActionResult<CatchUpInvoicesPreviewDto>> PreviewCatchUpInvoices([FromBody] CatchUpInvoicesRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        if (dto.ToYear < 2015 || dto.ToYear > 2050 || dto.ToMonth < 1 || dto.ToMonth > 12)
            return BadRequest(new { message = "Invalid target month or year." });

        var ctx = await LoadCatchUpScopeContextAsync(dto);
        var istToday = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ResolveIstTimeZone());
        var targetEndMonth = new DateTime(dto.ToYear, dto.ToMonth, 1);

        var studentDojMap = new Dictionary<Guid, DateTime>();
        var validYears = new List<int>();
        foreach (var s in ctx.ScopeStudents)
        {
            var doj = GetEffectiveStudentDoj(s, ctx.HasSchoolModule, ctx.HasCoachingModule, ctx.NormalizedScope);
            studentDojMap[s.Id] = doj;
            if (doj > DateTime.MinValue && doj.Year >= 2015 && doj.Year <= 2050)
                validYears.Add(doj.Year);
        }

        int minAdmYear = validYears.Count > 0 ? validYears.Min() : istToday.Year;
        int maxAdmYear = validYears.Count > 0 ? validYears.Max() : istToday.Year;
        int rangeMinYear = Math.Min(minAdmYear, istToday.Year - 1);
        int rangeMaxYear = Math.Max(maxAdmYear, istToday.Year + 1);
        var availableYears = Enumerable.Range(rangeMinYear, rangeMaxYear - rangeMinYear + 1).ToList();
        if (!availableYears.Contains(dto.ToYear))
            availableYears = availableYears.Append(dto.ToYear).Distinct().OrderBy(y => y).ToList();

        var scopeStudentIds = ctx.ScopeStudents.Select(s => s.Id).ToList();
        var windowMinDoj = ctx.ScopeStudents
            .Select(s => studentDojMap[s.Id])
            .Where(d => d > DateTime.MinValue)
            .DefaultIfEmpty(targetEndMonth)
            .Min();
        var invoiceWindowStart = new DateTime(Math.Max(2015, windowMinDoj.Year - 1), 1, 1);
        var invoiceWindowEnd = targetEndMonth.AddMonths(2);

        var existingInvoices = scopeStudentIds.Count == 0
            ? new List<(Guid StudentId, Guid? ClassId, string InvoiceNumber, string Title, DateTime DueDate)>()
            : (await _dbContext.FeeInvoices
                .AsNoTracking()
                .Where(i => i.TenantId == _currentUser.TenantId &&
                            scopeStudentIds.Contains(i.StudentId) &&
                            i.Status != InvoiceStatus.Cancelled &&
                            i.InvoiceCategory != "Inventory" &&
                            ((i.DueDate >= invoiceWindowStart && i.DueDate <= invoiceWindowEnd) ||
                             (i.CreatedAt >= invoiceWindowStart && i.CreatedAt <= invoiceWindowEnd)))
                .Select(i => new { i.StudentId, i.ClassId, i.InvoiceNumber, i.Title, i.DueDate })
                .ToListAsync())
                .Select(x => (x.StudentId, x.ClassId, x.InvoiceNumber, x.Title, x.DueDate))
                .ToList();

        var existingByStudent = existingInvoices
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var activeMonthExemptions = await _dbContext.FeeMonthExemptions
            .AsNoTracking()
            .Where(r => r.TenantId == _currentUser.TenantId && r.IsActive && r.Year <= dto.ToYear)
            .ToListAsync();

        int totalCoveredMonths = 0;
        int filteredEligibleStudents = 0;
        int filteredEstimatedInvoices = 0;
        var yearGroups = new Dictionary<int, (int StudentCount, DateTime EarliestDoj, int EstInvoices)>();

        foreach (var s in ctx.ScopeStudents)
        {
            var doj = studentDojMap[s.Id];
            if (doj <= DateTime.MinValue) continue;

            bool hasSchoolMatrix = s.IsSchoolStudent && s.ClassId.HasValue && !ctx.UnconfiguredClassIds.Contains(s.ClassId.Value);
            bool hasCoachingPricing = ctx.HasCoachingModule && s.IsCoachingStudent &&
                ((s.Batch?.StandardMonthlyFee ?? 0) > 0 || ctx.FeeStructures.Any(cfs => cfs.BatchId == s.BatchId && cfs.Amount > 0));
            if (!hasSchoolMatrix && !hasCoachingPricing)
                continue;

            var billStart = dto.BypassAdmissionCutoff && doj > DateTime.MinValue
                ? new DateTime(doj.Year, doj.Month, 1)
                : ComputeBillingStartMonth(doj, ctx.CutoffDay, ctx.RolloverPolicy);
            var unbilledMonths = new List<(int Year, int Month)>();
            int studentCovered = 0;

            if (billStart != DateTime.MinValue && billStart <= targetEndMonth)
            {
                var studentExisting = existingByStudent.GetValueOrDefault(s.Id);
                for (var cur = billStart; cur <= targetEndMonth; cur = cur.AddMonths(1))
                {
                    var curEnd = cur.AddMonths(1).AddDays(-1);
                    bool covered = studentExisting != null && studentExisting.Any(e =>
                        (e.ClassId == null || s.ClassId == null || e.ClassId == s.ClassId) &&
                        FeeInvoice.CheckCoversPeriod(e.InvoiceNumber, e.Title, e.DueDate, cur.Year, cur.Month));
                    bool isFullExempt = activeMonthExemptions.Any(r =>
                        r.Year == cur.Year && r.Month == cur.Month && r.IsFullMonthExempt() && r.MatchesStudent(s, ctx.HasCoachingModule));
                    bool isPausedSuspended = IsStudentBillingPausedForPeriod(s, cur, curEnd);
                    if (covered || isFullExempt || isPausedSuspended)
                        studentCovered++;
                    else
                        unbilledMonths.Add((cur.Year, cur.Month));
                }
            }

            var spans = BuildCatchUpSpans(unbilledMonths, dto.CatchUpMode);
            int admYear = doj.Year;

            if (yearGroups.TryGetValue(admYear, out var curAgg))
            {
                yearGroups[admYear] = (
                    curAgg.StudentCount + 1,
                    doj < curAgg.EarliestDoj ? doj : curAgg.EarliestDoj,
                    curAgg.EstInvoices + spans.Count
                );
            }
            else
            {
                yearGroups[admYear] = (1, doj, spans.Count);
            }

            if (!dto.AdmissionYear.HasValue || dto.AdmissionYear.Value == admYear)
            {
                filteredEligibleStudents++;
                filteredEstimatedInvoices += spans.Count;
                totalCoveredMonths += studentCovered;
            }
        }

        var breakdown = yearGroups
            .OrderBy(kv => kv.Key)
            .Select(kv => new CatchUpYearBreakdownDto(kv.Key, kv.Value.StudentCount, kv.Value.EarliestDoj, kv.Value.EstInvoices))
            .ToList();

        return Ok(new CatchUpInvoicesPreviewDto(
            filteredEligibleStudents,
            ctx.SuspendedExcludedCount,
            filteredEstimatedInvoices,
            totalCoveredMonths,
            minAdmYear,
            maxAdmYear,
            availableYears,
            breakdown,
            ctx.MissingMatrixClassNames
        ));
    }

    [HttpPost("catchup-from-doj")]
    public async Task<ActionResult<CatchUpInvoicesResultDto>> ExecuteCatchUpInvoices([FromBody] CatchUpInvoicesRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        if (dto.ToYear < 2015 || dto.ToYear > 2050 || dto.ToMonth < 1 || dto.ToMonth > 12)
            return BadRequest(new { message = "Invalid target month or year." });

        var ctx = await LoadCatchUpScopeContextAsync(dto);

        if (ctx.SelectedClassIds.Count > 0 && ctx.MissingMatrixClassNames.Count > 0)
        {
            var namesLabel = string.Join(", ", ctx.MissingMatrixClassNames);
            return BadRequest(new { message = $"Cannot generate invoices: Fee structure has not been configured in Fee Matrix for '{namesLabel}'. Please configure and save the Fee Structure Matrix first." });
        }

        if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty && ctx.HasCoachingModule)
        {
            var targetBatch = await _dbContext.Batches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == dto.BatchId.Value);
            bool hasBatchMatrixStructure = ctx.FeeStructures.Any(cfs => cfs.BatchId == dto.BatchId.Value && cfs.IsActive && cfs.Amount > 0);
            bool hasBatchStandardFee = (targetBatch?.StandardMonthlyFee ?? 0) > 0;
            if (!hasBatchMatrixStructure && !hasBatchStandardFee)
            {
                return BadRequest(new { message = $"Cannot generate invoices: Fee structure has not been configured for Coaching Batch '{targetBatch?.Name ?? "Selected Batch"}'." });
            }
        }

        var targetStudents = ctx.ScopeStudents
            .Select(s => new { Student = s, Doj = GetEffectiveStudentDoj(s, ctx.HasSchoolModule, ctx.HasCoachingModule, ctx.NormalizedScope) })
            .Where(x => x.Doj > DateTime.MinValue && (!dto.AdmissionYear.HasValue || x.Doj.Year == dto.AdmissionYear.Value))
            .ToList();

        if (targetStudents.Count == 0)
        {
            return Ok(new CatchUpInvoicesResultDto(0, 0, 0,
                "No eligible active students found for the selected class/year filter.",
                "चयनित कक्षा/प्रवेश वर्ष में कोई पात्र छात्र नहीं मिला।"));
        }

        var studentIds = targetStudents.Select(x => x.Student.Id).ToList();
        var targetEndMonth = new DateTime(dto.ToYear, dto.ToMonth, 1);
        var minDoj = targetStudents.Min(x => x.Doj);
        var invoiceWindowStart = new DateTime(Math.Max(2015, minDoj.Year - 1), 1, 1);
        var invoiceWindowEnd = targetEndMonth.AddMonths(2);

        var candidateExistingInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId &&
                        studentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory" &&
                        ((i.DueDate >= invoiceWindowStart && i.DueDate <= invoiceWindowEnd) ||
                         (i.CreatedAt >= invoiceWindowStart && i.CreatedAt <= invoiceWindowEnd)))
            .Select(i => new { i.StudentId, i.ClassId, i.InvoiceNumber, i.Title, i.DueDate })
            .ToListAsync();
        var existingByStudent = candidateExistingInvoices.GroupBy(x => x.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        var sessionSourceItems = await _dbContext.FeeInvoiceItems
            .AsNoTracking()
            .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
                         it.Invoice!.Status != InvoiceStatus.Cancelled &&
                         it.Invoice.InvoiceCategory != "Inventory" &&
                         it.FeeHeadId.HasValue)
            .Select(it => new { it.Invoice!.StudentId, it.FeeHeadId!.Value, it.Invoice.DueDate })
            .ToListAsync();

        var billedHeadsByStudentSession = new Dictionary<(Guid StudentId, int SessionStartYear), HashSet<Guid>>();
        foreach (var item in sessionSourceItems)
        {
            int sy = item.DueDate.Month >= ctx.FyStartMonth ? item.DueDate.Year : item.DueDate.Year - 1;
            var key = (item.StudentId, sy);
            if (!billedHeadsByStudentSession.TryGetValue(key, out var set))
            {
                set = new HashSet<Guid>();
                billedHeadsByStudentSession[key] = set;
            }
            set.Add(item.Value);
        }

        var lifetimeOneTimeBilled = await _dbContext.FeeInvoiceItems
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

        var lifetimeSchoolOneTimeSet = lifetimeOneTimeBilled.Where(x => !x.IsCoaching)
            .GroupBy(x => x.StudentId).ToDictionary(g => g.Key, g => g.Select(x => x.Value).ToHashSet());
        var lifetimeCoachingOneTimeSet = lifetimeOneTimeBilled.Where(x => x.IsCoaching)
            .GroupBy(x => x.StudentId).ToDictionary(g => g.Key, g => g.Select(x => x.Value).ToHashSet());

        async Task<HashSet<Guid>> LoadPriorStreamStudentsAsync(bool coaching) =>
            (await _dbContext.FeeInvoiceItems
                .AsNoTracking()
                .Where(it => studentIds.Contains(it.Invoice!.StudentId) &&
                             it.Invoice!.Status != InvoiceStatus.Cancelled &&
                             it.Invoice.InvoiceCategory != "Inventory" &&
                             (coaching
                                 ? ((it.Description != null && it.Description.StartsWith("Coaching:")) || (it.FeeHead != null && it.FeeHead.ApplicableTo == "Coaching"))
                                 : ((it.FeeHead != null && (it.FeeHead.ApplicableTo == "School" || it.FeeHead.ApplicableTo == "Both")) || (it.Description != null && !it.Description.StartsWith("Coaching:")))))
                .Select(it => it.Invoice!.StudentId)
                .Distinct()
                .ToListAsync()).ToHashSet();

        var priorSchoolSet = await LoadPriorStreamStudentsAsync(false);
        var priorCoachingSet = ctx.HasCoachingModule ? await LoadPriorStreamStudentsAsync(true) : new HashSet<Guid>();

        var activeAllocations = await _dbContext.HostelAllocations
            .AsNoTracking()
            .Include(a => a.Bed).ThenInclude(b => b!.Room)
            .Where(a => a.TenantId == _currentUser.TenantId && a.Status == "Active" && a.MemberType == "Student" && a.StudentId.HasValue && studentIds.Contains(a.StudentId!.Value))
            .ToListAsync();
        var allocationByStudent = activeAllocations.Where(a => a.StudentId.HasValue)
            .GroupBy(a => a.StudentId!.Value).ToDictionary(g => g.Key, g => g.First());

        var standardHeads = await _dbContext.FeeHeads
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive &&
                (h.Code == "HOSTEL" || h.Code == "MESS" || h.Code == "COACH" || h.Code == "TUI" || h.Code == "LIB" || h.Code == "TRANS"))
            .ToListAsync();
        var hostelFeeHeadId = standardHeads.FirstOrDefault(h => h.Code == "HOSTEL")?.Id;
        var messFeeHeadId = standardHeads.FirstOrDefault(h => h.Code == "MESS")?.Id;
        var coachFeeHead = standardHeads.FirstOrDefault(h => h.Code == "COACH");
        var tuiFeeHead = standardHeads.FirstOrDefault(h => h.Code == "TUI");
        var libFeeHeadId = standardHeads.FirstOrDefault(h => h.Code == "LIB")?.Id;
        var transFeeHeadId = standardHeads.FirstOrDefault(h => h.Code == "TRANS")?.Id;

        var activeTransportAllocations = await _dbContext.TransportAllocations
            .AsNoTracking()
            .Include(a => a.Stop)
            .Where(a => a.TenantId == _currentUser.TenantId && a.Status == "Active" && a.MemberType == "Student" && a.StudentId.HasValue && studentIds.Contains(a.StudentId!.Value))
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync();
        var transportByAllocId = activeTransportAllocations.ToDictionary(a => a.Id, a => a);
        var transportByStudent = activeTransportAllocations.Where(a => a.StudentId.HasValue)
            .GroupBy(a => a.StudentId!.Value).ToDictionary(g => g.Key, g => g.First());

        var activeConcessions = await _dbContext.StudentFeeConcessions
            .AsNoTracking()
            .Include(c => c.FeeHead)
            .Where(c => c.TenantId == _currentUser.TenantId && c.Status == "Active" && studentIds.Contains(c.StudentId))
            .ToListAsync();
        var concessionsByStudent = activeConcessions.GroupBy(c => c.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        var catchUpOverridesByStudent = (await _dbContext.StudentFeeOverrides
            .AsNoTracking()
            .Include(o => o.FeeHead)
            .Where(o => o.TenantId == _currentUser.TenantId && o.Status == "Active" && studentIds.Contains(o.StudentId))
            .ToListAsync())
            .GroupBy(o => o.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var siblingLinksByStudent = (await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId && s.DiscountPercent > 0 && studentIds.Contains(s.StudentId))
            .ToListAsync())
            .GroupBy(s => s.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        var pendingKitsByStudent = (await _dbContext.InventoryOutwards
            .Include(o => o.Items).ThenInclude(oi => oi.Item)
            .Where(o => o.TenantId == _currentUser.TenantId && o.StudentId.HasValue && studentIds.Contains(o.StudentId.Value) && o.PaymentStatus == "AddedToFeeBill")
            .ToListAsync())
            .GroupBy(o => o.StudentId!.Value).ToDictionary(g => g.Key, g => g.ToList());

        var studentsWithAdvanceIds = targetStudents.Where(x => x.Student.AdvanceBalance > 0).Select(x => x.Student.Id).ToList();
        var latestAdvReceiptByStudent = new Dictionary<Guid, (string ReceiptNo, PaymentMode Mode)>();
        if (studentsWithAdvanceIds.Count > 0)
        {
            var advPayments = await _dbContext.FeePayments
                .AsNoTracking()
                .Include(p => p.Invoice)
                .Where(p => !p.IsReversed && p.AdvanceDepositAmount > 0 && p.Invoice != null && studentsWithAdvanceIds.Contains(p.Invoice.StudentId))
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync();
            foreach (var ap in advPayments)
            {
                if (ap.Invoice != null && !latestAdvReceiptByStudent.ContainsKey(ap.Invoice.StudentId))
                    latestAdvReceiptByStudent[ap.Invoice.StudentId] = (ap.ReceiptNumber, ap.Mode);
            }
        }

        var newInvoices = new List<FeeInvoice>();
        var newAdvancePayments = new List<FeePayment>();
        int skippedStudents = 0;
        int studentsGenerated = 0;
        var random = new Random();
        bool isConsolidated = string.Equals(dto.CatchUpMode, "YearlyConsolidated", StringComparison.OrdinalIgnoreCase);

        var activeCatchUpExemptions = await _dbContext.FeeMonthExemptions
            .AsNoTracking()
            .Where(r => r.TenantId == _currentUser.TenantId && r.IsActive && r.Year <= dto.ToYear)
            .ToListAsync();

        foreach (var entry in targetStudents)
        {
            var s = entry.Student;
            var doj = entry.Doj;
            var billStart = dto.BypassAdmissionCutoff && doj > DateTime.MinValue
                ? new DateTime(doj.Year, doj.Month, 1)
                : ComputeBillingStartMonth(doj, ctx.CutoffDay, ctx.RolloverPolicy);
            if (billStart == DateTime.MinValue || billStart > targetEndMonth)
            {
                skippedStudents++;
                continue;
            }

            var studentExisting = existingByStudent.GetValueOrDefault(s.Id);
            var unbilledMonths = new List<(int Year, int Month)>();
            for (var cur = billStart; cur <= targetEndMonth; cur = cur.AddMonths(1))
            {
                var curEnd = cur.AddMonths(1).AddDays(-1);
                bool covered = studentExisting != null && studentExisting.Any(e =>
                    (e.ClassId == null || s.ClassId == null || e.ClassId == s.ClassId) &&
                    FeeInvoice.CheckCoversPeriod(e.InvoiceNumber, e.Title, e.DueDate, cur.Year, cur.Month));
                bool isFullExempt = activeCatchUpExemptions.Any(r =>
                    r.Year == cur.Year && r.Month == cur.Month && r.IsFullMonthExempt() && r.MatchesStudent(s, ctx.HasCoachingModule));
                bool isPausedSuspended = IsStudentBillingPausedForPeriod(s, cur, curEnd);
                if (!covered && !isFullExempt && !isPausedSuspended)
                    unbilledMonths.Add((cur.Year, cur.Month));
            }

            if (unbilledMonths.Count == 0)
            {
                skippedStudents++;
                continue;
            }

            var spans = BuildCatchUpSpans(unbilledMonths, dto.CatchUpMode);
            var schoolOneTime = lifetimeSchoolOneTimeSet.GetValueOrDefault(s.Id) ?? new HashSet<Guid>();
            var coachOneTime = lifetimeCoachingOneTimeSet.GetValueOrDefault(s.Id) ?? new HashSet<Guid>();
            bool hasPriorSchool = priorSchoolSet.Contains(s.Id);
            bool hasPriorCoach = priorCoachingSet.Contains(s.Id);
            bool studentBilledAny = false;

            var effectiveSchoolDate = s.JoiningDate;
            var effectiveCoachDate = s.CoachingJoiningDate ?? s.JoiningDate;

            foreach (var span in spans)
            {
                var spanStart = new DateTime(span.StartYear, span.StartMonth, 1);
                var spanEnd = new DateTime(span.EndYear, span.EndMonth, 1).AddMonths(1).AddDays(-1);
                int spanCycleMonths = span.MonthCount;

                var schoolStructures = (s.IsSchoolStudent && s.ClassId.HasValue && effectiveSchoolDate.Date <= spanEnd.Date)
                    ? ctx.FeeStructures.Where(cfs => cfs.ClassId == s.ClassId.Value &&
                        (cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "School" || cfs.FeeHead.ApplicableTo == "Both")).ToList()
                    : new List<ClassFeeStructure>();

                var coachingStructures = (ctx.HasCoachingModule && s.IsCoachingStudent && effectiveCoachDate.Date <= spanEnd.Date && !string.Equals(ctx.NormalizedScope, "school", StringComparison.OrdinalIgnoreCase))
                    ? ctx.FeeStructures.Where(cfs =>
                        (s.BatchId.HasValue && cfs.BatchId == s.BatchId.Value) ||
                        (!s.IsSchoolStudent && s.ClassId.HasValue && cfs.ClassId == s.ClassId.Value && cfs.FeeHead != null && (cfs.FeeHead.ApplicableTo == "Coaching" || cfs.FeeHead.ApplicableTo == "Both")))
                        .Where(cfs => cfs.FeeHead == null || cfs.FeeHead.ApplicableTo == "Coaching" || cfs.FeeHead.ApplicableTo == "Both")
                        .GroupBy(cfs => cfs.FeeHeadId).Select(g => g.OrderByDescending(cfs => cfs.BatchId.HasValue ? 1 : 0).First()).ToList()
                    : new List<ClassFeeStructure>();

                int spanSessionYear = span.StartMonth >= ctx.FyStartMonth ? span.StartYear : span.StartYear - 1;
                if (!billedHeadsByStudentSession.TryGetValue((s.Id, spanSessionYear), out var sessionBilledHeads))
                {
                    sessionBilledHeads = new HashSet<Guid>();
                    billedHeadsByStudentSession[(s.Id, spanSessionYear)] = sessionBilledHeads;
                }

                bool isFirstSchool = !hasPriorSchool;
                bool isFirstCoach = !hasPriorCoach;

                List<ClassFeeStructure> PickHeadsForSpan(List<ClassFeeStructure> structures, bool isFirst, HashSet<Guid> billedOneTimeIds)
                {
                    var picked = new List<ClassFeeStructure>();
                    foreach (var cfs in structures)
                    {
                        bool isOneTime = cfs.FeeHead != null && (cfs.FeeHead.Frequency == "OneTime" || cfs.FeeHead.Category == "OneTime");
                        bool isAnnual = cfs.FeeHead != null && cfs.FeeHead.Frequency == "Annual";
                        bool isMonthly = cfs.FeeHead != null && cfs.FeeHead.Frequency == "Monthly";
                        bool isTermOrAdHoc = cfs.FeeHead != null && (cfs.FeeHead.Frequency == "TermWise" || cfs.FeeHead.Frequency == "AdHoc");

                        if (isOneTime)
                        {
                            if (billedOneTimeIds.Contains(cfs.FeeHeadId)) continue;
                            if (cfs.ApplicableMonth == null && !isFirst) continue;
                        }
                        if (isAnnual && sessionBilledHeads.Contains(cfs.FeeHeadId)) continue;

                        bool monthMatchesSpan = cfs.ApplicableMonth.HasValue && cfs.ApplicableMonth.Value >= span.StartMonth && cfs.ApplicableMonth.Value <= span.EndMonth;
                        if (isMonthly || monthMatchesSpan)
                        {
                            picked.Add(cfs);
                        }
                        else if ((isOneTime || isAnnual) && cfs.ApplicableMonth == null && isFirst && !sessionBilledHeads.Contains(cfs.FeeHeadId) && !billedOneTimeIds.Contains(cfs.FeeHeadId))
                        {
                            picked.Add(cfs);
                        }
                        else if (isTermOrAdHoc && cfs.ApplicableMonth == null && (isFirst || !sessionBilledHeads.Contains(cfs.FeeHeadId)))
                        {
                            picked.Add(cfs);
                        }
                    }
                    return picked.GroupBy(h => h.FeeHeadId).Select(g => g.First()).ToList();
                }

                var applicableSchoolHeads = PickHeadsForSpan(schoolStructures, isFirstSchool, schoolOneTime);
                var applicableCoachHeads = PickHeadsForSpan(coachingStructures, isFirstCoach, coachOneTime);

                if (applicableSchoolHeads.Count == 0 && applicableCoachHeads.Count == 0 && !(s.IsCoachingStudent && (s.Batch?.StandardMonthlyFee ?? 0) > 0))
                    continue;

                var spanOverrideMap = ResolveStudentOverridesForPeriod(catchUpOverridesByStudent, s, spanStart, spanEnd);
                var invoiceItems = new List<FeeInvoiceItem>();
                decimal totalAmount = 0m;
                var sharedIds = applicableSchoolHeads.Select(h => h.FeeHeadId).Intersect(applicableCoachHeads.Select(h => h.FeeHeadId)).ToHashSet();

                foreach (var head in applicableSchoolHeads)
                {
                    if (head.FeeHead != null && (head.FeeHead.Code == "HOSTEL" || head.FeeHead.Code == "MESS" || head.FeeHead.Code == "TRANS")) continue;
                    if (head.FeeHead != null && head.FeeHead.Code == "LIB" && !s.IsLibraryMember) continue;
                    decimal unitAmt = spanOverrideMap.TryGetValue(head.FeeHeadId, out var scOv) ? scOv.CustomAmount : head.Amount;
                    if (unitAmt <= 0) continue;

                    bool isRecurring = head.FeeHead == null || head.FeeHead.Frequency == "Monthly" || head.FeeHead.Frequency == "Quarterly";
                    decimal amt = isRecurring ? (unitAmt * spanCycleMonths) : unitAmt;
                    totalAmount += amt;
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = head.FeeHeadId,
                        HeadName = head.FeeHead?.Name ?? "Fee Head",
                        Amount = amt,
                        PaidAmount = 0,
                        Description = $"School:{head.FeeHeadId}"
                    });

                    sessionBilledHeads.Add(head.FeeHeadId);
                    if (head.FeeHead != null && (head.FeeHead.Frequency == "OneTime" || head.FeeHead.Category == "OneTime"))
                        schoolOneTime.Add(head.FeeHeadId);
                    hasPriorSchool = true;
                }

                foreach (var head in applicableCoachHeads)
                {
                    decimal unitAmt = spanOverrideMap.TryGetValue(head.FeeHeadId, out var coOv) ? coOv.CustomAmount : head.Amount;
                    if (unitAmt <= 0) continue;
                    bool isRecurring = head.FeeHead == null || head.FeeHead.Frequency == "Monthly" || head.FeeHead.Frequency == "Quarterly";
                    decimal amt = isRecurring ? (unitAmt * spanCycleMonths) : unitAmt;
                    totalAmount += amt;
                    string hName = sharedIds.Contains(head.FeeHeadId) ? $"{head.FeeHead?.Name ?? "Fee Head"} ({s.Batch?.Name ?? "Coaching"})" : (head.FeeHead?.Name ?? "Fee Head");
                    invoiceItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        FeeHeadId = head.FeeHeadId,
                        HeadName = hName,
                        Amount = amt,
                        PaidAmount = 0,
                        Description = $"Coaching:{head.FeeHeadId}"
                    });

                    sessionBilledHeads.Add(head.FeeHeadId);
                    if (head.FeeHead != null && (head.FeeHead.Frequency == "OneTime" || head.FeeHead.Category == "OneTime"))
                        coachOneTime.Add(head.FeeHeadId);
                    hasPriorCoach = true;
                }

                totalAmount += AppendExtraMonthlyStudentOverrides(_currentUser.TenantId, invoiceItems, spanOverrideMap, spanCycleMonths, s.IsSchoolStudent, s.IsCoachingStudent);

                if (ctx.HasCoachingModule && s.BatchId.HasValue && s.IsCoachingStudent && !string.Equals(ctx.NormalizedScope, "school", StringComparison.OrdinalIgnoreCase) && (s.Batch?.StandardMonthlyFee ?? 0) > 0 && effectiveCoachDate.Date <= spanEnd.Date)
                {
                    bool hasCoachLine = invoiceItems.Any(i => (i.Description != null && i.Description.StartsWith("Coaching:")) || (coachFeeHead != null && i.FeeHeadId == coachFeeHead.Id));
                    if (!hasCoachLine)
                    {
                        decimal unitCoach = (coachFeeHead != null && spanOverrideMap.TryGetValue(coachFeeHead.Id, out var dualOv))
                            ? dualOv.CustomAmount
                            : (s.Batch?.StandardMonthlyFee ?? 0m);
                        decimal cAmt = unitCoach * spanCycleMonths;
                        if (cAmt > 0)
                        {
                            totalAmount += cAmt;
                            invoiceItems.Add(new FeeInvoiceItem
                            {
                                TenantId = _currentUser.TenantId,
                                FeeHeadId = coachFeeHead?.Id,
                                HeadName = coachFeeHead?.Name ?? $"{s.Batch?.Name ?? "Coaching"} Tuition Fee",
                                Amount = cAmt,
                                PaidAmount = 0,
                                Description = $"Coaching:{coachFeeHead?.Id}"
                            });
                            hasPriorCoach = true;
                        }
                    }
                }

                // Hostel & Mess
                if (allocationByStudent.TryGetValue(s.Id, out var alloc))
                {
                    var bedLabel = alloc.Bed?.BedCode ?? "Bed";
                    var roomLabel = alloc.Bed?.Room?.RoomNumber ?? "Room";
                    if (alloc.MonthlyRent > 0)
                    {
                        decimal unitRent = (hostelFeeHeadId.HasValue && spanOverrideMap.TryGetValue(hostelFeeHeadId.Value, out var hostelOv))
                            ? hostelOv.CustomAmount
                            : alloc.MonthlyRent;
                        decimal rentAmt = unitRent * spanCycleMonths;
                        if (rentAmt > 0)
                        {
                            totalAmount += rentAmt;
                            invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, FeeHeadId = hostelFeeHeadId, HeadName = $"Hostel / Accommodation Fee (Rm {roomLabel} - Bed {bedLabel})", Amount = rentAmt, PaidAmount = 0 });
                        }
                    }
                    if (alloc.IsMessIncluded && alloc.MonthlyMessFee > 0)
                    {
                        decimal unitMess = (messFeeHeadId.HasValue && spanOverrideMap.TryGetValue(messFeeHeadId.Value, out var messOv))
                            ? messOv.CustomAmount
                            : alloc.MonthlyMessFee;
                        decimal messAmt = unitMess * spanCycleMonths;
                        if (messAmt > 0)
                        {
                            totalAmount += messAmt;
                            invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, FeeHeadId = messFeeHeadId, HeadName = $"Mess & Dining Fee ({alloc.MessPlan})", Amount = messAmt, PaidAmount = 0 });
                        }
                    }
                }

                // Library
                if (s.IsLibraryMember && s.MonthlyLibraryFee > 0)
                {
                    decimal unitLib = (libFeeHeadId.HasValue && spanOverrideMap.TryGetValue(libFeeHeadId.Value, out var libOv))
                        ? libOv.CustomAmount
                        : s.MonthlyLibraryFee;
                    decimal libAmt = unitLib * spanCycleMonths;
                    if (libAmt > 0)
                    {
                        totalAmount += libAmt;
                        invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, FeeHeadId = libFeeHeadId, HeadName = $"Library & Reading Room ({s.LibraryMembershipType ?? "Membership"})", Amount = libAmt, PaidAmount = 0 });
                    }
                }

                // Transport
                TransportAllocation? trAlloc = null;
                if (s.IsTransportStudent)
                {
                    if (s.TransportAllocationId.HasValue) transportByAllocId.TryGetValue(s.TransportAllocationId.Value, out trAlloc);
                    if (trAlloc == null) transportByStudent.TryGetValue(s.Id, out trAlloc);
                }
                decimal baseTrFare = trAlloc != null && !trAlloc.IsFreeAllocation
                    ? ((trAlloc.Stop != null && trAlloc.Stop.MonthlyFare > 0) ? trAlloc.Stop.MonthlyFare : trAlloc.MonthlyFare)
                    : 0m;
                decimal monthlyTrFare = baseTrFare > 0
                    ? ((transFeeHeadId.HasValue && spanOverrideMap.TryGetValue(transFeeHeadId.Value, out var trOv))
                        ? trOv.CustomAmount
                        : baseTrFare)
                    : 0m;
                if (trAlloc != null && !trAlloc.IsFreeAllocation && monthlyTrFare > 0)
                {
                    decimal trAmt = monthlyTrFare * spanCycleMonths;
                    totalAmount += trAmt;
                    invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, FeeHeadId = transFeeHeadId, HeadName = $"Transport Fee ({trAlloc.Stop?.StopName ?? "Bus"})", Amount = trAmt, PaidAmount = 0 });
                }

                // Pending Admission Kit (attach on student's first generated invoice only)
                if (!studentBilledAny && pendingKitsByStudent.TryGetValue(s.Id, out var kits))
                {
                    foreach (var outward in kits)
                    {
                        foreach (var oi in outward.Items)
                        {
                            if (oi.TotalAmount > 0)
                            {
                                totalAmount += oi.TotalAmount;
                                invoiceItems.Add(new FeeInvoiceItem
                                {
                                    TenantId = _currentUser.TenantId,
                                    HeadName = $"Kit: {oi.Item?.ItemName ?? "Admission Kit Item"}",
                                    Amount = oi.TotalAmount,
                                    PaidAmount = 0,
                                    Description = "InventoryKit"
                                });
                            }
                        }
                        outward.PaymentStatus = "BilledInFeeInvoice";
                        outward.Remarks = string.IsNullOrEmpty(outward.Remarks) ? "Billed in Student Fee Invoice" : $"{outward.Remarks} | Billed in Student Fee Invoice";
                    }
                }

                if (invoiceItems.Count == 0 || totalAmount <= 0)
                    continue;

                // Concessions & Sibling Discount
                decimal totalConc = 0m;
                var concReasons = new List<string>();
                bool sibApplied = false;
                var exclIds = new HashSet<Guid>(new[] { hostelFeeHeadId, messFeeHeadId, transFeeHeadId, libFeeHeadId }.Where(x => x.HasValue).Select(x => x!.Value));
                var acadIds = schoolStructures.Concat(coachingStructures)
                    .Where(cfs => cfs.FeeHead == null || cfs.FeeHead.Frequency == "Monthly" || cfs.FeeHead.Frequency == "Quarterly")
                    .Select(cfs => cfs.FeeHeadId).Where(id => !exclIds.Contains(id)).ToHashSet();
                if (coachFeeHead != null) acadIds.Add(coachFeeHead.Id);
                if (tuiFeeHead != null) acadIds.Add(tuiFeeHead.Id);

                decimal GetAcadBase()
                {
                    var ac = invoiceItems.Where(it => it.Amount > 0 && it.FeeHeadId.HasValue && acadIds.Contains(it.FeeHeadId.Value)).ToList();
                    if (ac.Any()) return ac.Sum(it => it.Amount);
                    return invoiceItems.Where(it => it.Amount > 0 && !it.FeeHeadId.HasValue && it.Description != "InventoryKit").Sum(it => it.Amount);
                }

                if (concessionsByStudent.TryGetValue(s.Id, out var stuConcs))
                {
                    foreach (var conc in stuConcs.Where(c => c.ApplicableFrom <= spanEnd && (c.ApplicableTo == null || c.ApplicableTo >= spanStart)))
                    {
                        decimal disc = conc.DiscountMode == "Percentage"
                            ? Math.Round((conc.FeeHeadId.HasValue ? invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value).Sum(it => it.Amount) : GetAcadBase()) * (conc.DiscountValue / 100m), 2)
                            : Math.Min(conc.DiscountValue * spanCycleMonths, Math.Max(0m, conc.FeeHeadId.HasValue ? invoiceItems.Where(it => it.FeeHeadId == conc.FeeHeadId.Value && it.Amount > 0).Sum(it => it.Amount) : totalAmount));
                        if (disc > 0)
                        {
                            if (string.Equals(conc.ConcessionType, "SiblingDiscount", StringComparison.OrdinalIgnoreCase)) sibApplied = true;
                            totalConc += disc;
                            var lbl = $"{conc.Title} ({(conc.DiscountMode == "Percentage" ? $"{conc.DiscountValue}%" : $"₹{conc.DiscountValue}")})";
                            concReasons.Add(lbl);
                            invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, FeeHeadId = conc.FeeHeadId, HeadName = $"🎁 Concession: {lbl}", Amount = -disc, PaidAmount = 0 });
                        }
                    }
                }

                if (!sibApplied && siblingLinksByStudent.TryGetValue(s.Id, out var sibs))
                {
                    var best = sibs.OrderByDescending(x => x.DiscountPercent).FirstOrDefault();
                    if (best != null && best.DiscountPercent > 0)
                    {
                        var sibDisc = Math.Round(GetAcadBase() * (best.DiscountPercent / 100m), 2);
                        if (sibDisc > 0)
                        {
                            totalConc += sibDisc;
                            concReasons.Add($"Sibling Discount ({best.DiscountPercent}% - {best.Relationship})");
                            invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, HeadName = $"🎁 Sibling Concession: {best.DiscountPercent}% Off", Amount = -sibDisc, PaidAmount = 0 });
                        }
                    }
                }

                if (activeCatchUpExemptions.Count > 0)
                {
                    for (int mi = 0; mi < spanCycleMonths; mi++)
                    {
                        var mDate = spanStart.AddMonths(mi);
                        var monthRules = activeCatchUpExemptions
                            .Where(r => r.Year == mDate.Year && r.Month == mDate.Month && r.MatchesStudent(s, ctx.HasCoachingModule))
                            .ToList();
                        foreach (var exRule in monthRules)
                        {
                            decimal exDisc = exRule.ComputeExemptionConcessionForItems(invoiceItems, spanCycleMonths, 1);
                            decimal maxRem = Math.Max(0m, totalAmount - totalConc);
                            exDisc = Math.Min(exDisc, maxRem);
                            if (exDisc > 0)
                            {
                                totalConc += exDisc;
                                concReasons.Add($"Month Relief ({mDate:MMM yyyy} • {exRule.DiscountPercent:0.##}%): {exRule.Reason}");
                                invoiceItems.Add(new FeeInvoiceItem { TenantId = _currentUser.TenantId, HeadName = $"🛡️ Relief: {exRule.Reason} ({mDate:MMM yyyy})", Amount = -exDisc, PaidAmount = 0 });
                            }
                        }
                    }
                }

                var netTotal = Math.Max(0, totalAmount - totalConc);
                string periodTitle = spanCycleMonths == 1
                    ? $"{spanStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture)} Fee (Monthly)"
                    : $"{spanStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture)} – {spanEnd.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture)} Fee ({spanCycleMonths} Months Consolidated)";
                string cycleSuffix = spanCycleMonths == 12 ? "Y" : (spanCycleMonths == 6 ? "H" : (spanCycleMonths == 3 ? "Q" : ""));

                DateTime invDueDate = isConsolidated
                    ? ((span.EndYear == dto.ToYear && span.EndMonth == dto.ToMonth && dto.DueDate.HasValue)
                        ? dto.DueDate.Value
                        : new DateTime(span.EndYear, span.EndMonth, Math.Min(ctx.DueCutoffDay, DateTime.DaysInMonth(span.EndYear, span.EndMonth))))
                    : ((span.StartYear == dto.ToYear && span.StartMonth == dto.ToMonth && dto.DueDate.HasValue)
                        ? dto.DueDate.Value
                        : new DateTime(span.StartYear, span.StartMonth, Math.Min(ctx.DueCutoffDay, DateTime.DaysInMonth(span.StartYear, span.StartMonth))));

                var invoice = new FeeInvoice
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = s.BranchId ?? s.Batch?.BranchId ?? _currentUser.BranchId,
                    StudentId = s.Id,
                    ClassId = s.ClassId,
                    ClassName = s.Class?.Name,
                    SectionId = s.SectionId,
                    SectionName = s.Section?.Name,
                    InvoiceNumber = $"INV-{span.StartYear}{span.StartMonth:D2}{cycleSuffix}-{random.Next(100, 999)}",
                    Title = periodTitle,
                    InvoiceCategory = (s.IsSchoolStudent && s.IsCoachingStudent) ? "Integrated"
                        : (s.IsSchoolStudent ? "School" : (s.IsCoachingStudent || s.BatchId.HasValue ? "Coaching" : "General")),
                    TotalAmount = netTotal,
                    ConcessionAmount = totalConc,
                    ConcessionReason = concReasons.Any() ? string.Join("; ", concReasons) : null,
                    CreatedByName = _currentUser.Username ?? "System",
                    PaidAmount = 0,
                    DueDate = invDueDate,
                    Status = InvoiceStatus.Pending,
                    CreatedAt = DateTime.UtcNow,
                    Items = invoiceItems
                };

                if (s.AdvanceBalance > 0 && netTotal > 0)
                {
                    decimal advApply = Math.Min(s.AdvanceBalance, netTotal);
                    s.AdvanceBalance -= advApply;
                    string srcRec = latestAdvReceiptByStudent.TryGetValue(s.Id, out var advInfo) ? advInfo.ReceiptNo : "ADVANCE-WALLET";
                    PaymentMode srcMod = latestAdvReceiptByStudent.TryGetValue(s.Id, out var advModeInfo) ? advModeInfo.Mode : PaymentMode.Cash;

                    invoice.PaidAmount = advApply;
                    invoice.AdvanceAdjustedAmount = advApply;
                    invoice.AdvanceAdjustedFromReceipt = srcRec;
                    invoice.Status = invoice.PaidAmount >= invoice.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

                    decimal rem = advApply;
                    foreach (var it in invoiceItems.Where(x => x.Amount > 0))
                    {
                        if (rem <= 0) break;
                        decimal due = it.Amount - it.PaidAmount;
                        if (due <= 0) continue;
                        decimal allocAmt = Math.Min(rem, due);
                        it.PaidAmount += allocAmt;
                        rem -= allocAmt;
                    }

                    newAdvancePayments.Add(new FeePayment
                    {
                        TenantId = _currentUser.TenantId,
                        BranchId = invoice.BranchId,
                        InvoiceId = invoice.Id,
                        ReceiptNumber = $"ADV-{DateTime.UtcNow:yyyyMMddHHmmss}-{random.Next(100, 999)}",
                        AmountPaid = advApply,
                        AdvanceDepositAmount = 0m,
                        IsAdvanceAdjustment = true,
                        Mode = srcMod,
                        TransactionRef = srcRec,
                        Remarks = $"Advance Paid (FIFO Auto-Adjusted from Receipt #{srcRec})",
                        PaymentDate = DateTime.UtcNow
                    });
                }

                newInvoices.Add(invoice);
                studentBilledAny = true;
            }

            if (studentBilledAny) studentsGenerated++;
            else skippedStudents++;
        }

        if (newInvoices.Count > 0)
        {
            _dbContext.FeeInvoices.AddRange(newInvoices);
            if (newAdvancePayments.Count > 0)
                _dbContext.FeePayments.AddRange(newAdvancePayments);
            await _dbContext.SaveChangesAsync();
        }

        string targetLabel = targetEndMonth.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);
        string modeLabelEn = isConsolidated ? "year-wise consolidated" : "monthly";
        string modeLabelHi = isConsolidated ? "ईयर-वाइज कंसोलिडेटेड" : "मंथली";

        string msgEn = newInvoices.Count > 0
            ? $"Successfully generated {newInvoices.Count} {modeLabelEn} invoice(s) for {studentsGenerated} student(s) (auto-started from each student's DOJ up to {targetLabel}; {skippedStudents} already up-to-date/outside cutoff)."
            : $"0 new invoices needed — all {skippedStudents} student(s) are already billed up to {targetLabel} or join after cutoff.";
        string msgHi = newInvoices.Count > 0
            ? $"{studentsGenerated} छात्रों के लिए उनकी एडमिशन तिथि (DOJ) से {targetLabel} तक के {newInvoices.Count} {modeLabelHi} इनवॉइस सफलतापूर्वक बनाए गए ({skippedStudents} पहले से अपडेटेड/कट-ऑफ के बाहर थे)।"
            : $"कोई नया इनवॉइस जरूरी नहीं — सभी {skippedStudents} छात्रों की बिलिंग {targetLabel} तक पहले से पूर्ण है या कट-ऑफ के बाद है।";

        return Ok(new CatchUpInvoicesResultDto(newInvoices.Count, skippedStudents, studentsGenerated, msgEn, msgHi));
    }

    private static Dictionary<Guid, StudentFeeOverride> ResolveStudentOverridesForPeriod(
        Dictionary<Guid, List<StudentFeeOverride>> overridesByStudent,
        Student student,
        DateTime periodStart,
        DateTime periodEnd)
    {
        if (!overridesByStudent.TryGetValue(student.Id, out var list) || list.Count == 0)
            return new Dictionary<Guid, StudentFeeOverride>();

        return list
            .Where(o => (o.BranchId == null || student.BranchId == null || o.BranchId == student.BranchId) &&
                        o.ApplicableFrom <= periodEnd &&
                        (o.ApplicableTo == null || o.ApplicableTo >= periodStart))
            .GroupBy(o => o.FeeHeadId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.UpdatedAt ?? x.CreatedAt).First());
    }

    private static decimal AppendExtraMonthlyStudentOverrides(
        Guid tenantId,
        List<FeeInvoiceItem> invoiceItems,
        Dictionary<Guid, StudentFeeOverride> studentOverrideMap,
        int cycleMonths,
        bool isSchoolStudent,
        bool isCoachingStudent)
    {
        decimal added = 0m;
        foreach (var extraOv in studentOverrideMap.Values)
        {
            if (extraOv.CustomAmount <= 0 || extraOv.FeeHead == null) continue;
            var fh = extraOv.FeeHead;
            if (fh.Code == "HOSTEL" || fh.Code == "MESS" || fh.Code == "TRANS" || fh.Code == "LIB" || fh.Code == "ATTN_FINE" || fh.Code == "COACH_ATTN")
                continue;
            if (!string.Equals(fh.Frequency, "Monthly", StringComparison.OrdinalIgnoreCase))
                continue;
            if (string.Equals(fh.ApplicableTo, "Coaching", StringComparison.OrdinalIgnoreCase) && !isCoachingStudent)
                continue;
            if (string.Equals(fh.ApplicableTo, "School", StringComparison.OrdinalIgnoreCase) && !isSchoolStudent)
                continue;
            if (invoiceItems.Any(i => i.FeeHeadId == extraOv.FeeHeadId))
                continue;

            decimal amt = extraOv.CustomAmount * Math.Max(1, cycleMonths);
            added += amt;
            invoiceItems.Add(new FeeInvoiceItem
            {
                TenantId = tenantId,
                FeeHeadId = extraOv.FeeHeadId,
                HeadName = fh.Name,
                Amount = amt,
                PaidAmount = 0,
                Description = string.Equals(fh.ApplicableTo, "Coaching", StringComparison.OrdinalIgnoreCase)
                    ? $"Coaching:{extraOv.FeeHeadId}"
                    : $"School:{extraOv.FeeHeadId}"
            });
        }
        return added;
    }

    [HttpPost("cancel-invoice/{invoiceId}")]
    public async Task<ActionResult> CancelInvoice(Guid invoiceId, [FromBody] CancelInvoiceDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Delete))
            return Forbid();

        var invoice = await _dbContext.FeeInvoices
            .Include(i => i.Student)
            .Include(i => i.Items)
            .Include(i => i.Payments)
            .FirstOrDefaultAsync(i => i.Id == invoiceId);

        if (invoice == null) return NotFound("Invoice not found.");

        if (invoice.Status == InvoiceStatus.Cancelled)
            return BadRequest(new { message = "This invoice is already cancelled." });

        // Only mark student as Left/Inactive when explicitly requested by user
        bool isStudentLeft = dto.MarkStudentLeft;

        // CASE 1: No payment received yet -> Standard void/cancellation
        if (invoice.PaidAmount <= 0)
        {
            invoice.Status = InvoiceStatus.Cancelled;
            invoice.CancellationReason = string.IsNullOrWhiteSpace(dto.Reason) ? "No reason provided" : dto.Reason.Trim();
            invoice.CancelledAt = DateTime.UtcNow;

            if (isStudentLeft && invoice.Student != null)
            {
                invoice.Student.IsActive = false;
                invoice.Student.LeavingDate = DateTime.UtcNow;
                invoice.Student.LeavingReason = invoice.CancellationReason;
            }

            await _dbContext.SaveChangesAsync();

            return Ok(new
            {
                message = $"Invoice {invoice.InvoiceNumber} has been cancelled successfully.",
                action = "VoidOnly",
                invoiceId = invoice.Id,
                reason = invoice.CancellationReason,
                cancelledAt = invoice.CancelledAt
            });
        }

        // CASE 2: Partial or Full payment recorded -> Must choose between RefundAndCancel vs WaiveAndClose
        if (string.IsNullOrWhiteSpace(dto.PartialAction))
        {
            return BadRequest(new { message = "This invoice has payments recorded. Please specify an action: 'RefundAndCancel' (reverses payments and voids invoice) or 'WaiveAndClose' (retains collected fee and waives remaining balance)." });
        }

        if (dto.PartialAction.Equals("RefundAndCancel", StringComparison.OrdinalIgnoreCase))
        {
            var payments = await _dbContext.FeePayments
                .Where(p => p.InvoiceId == invoice.Id)
                .ToListAsync();

            decimal refundedTotal = invoice.PaidAmount;
            int receiptCount = payments.Count;

            var receiptNumbers = payments.Select(p => p.ReceiptNumber).Where(r => !string.IsNullOrEmpty(r)).ToList();
            if (receiptNumbers.Any())
            {
                var associatedCircs = await _dbContext.LibraryCirculations
                    .Where(c => c.FinePaymentReceiptNumber != null && receiptNumbers.Contains(c.FinePaymentReceiptNumber))
                    .ToListAsync();

                foreach (var circ in associatedCircs)
                {
                    circ.FineStatus = "Pending";
                    circ.FinePaymentReceiptNumber = null;
                    circ.FinePaidAt = null;
                }
            }

            // Soft-reverse fee payment records so audit trail is preserved in Reversed & Refunded History
            string cleanReason = string.IsNullOrWhiteSpace(dto.Reason) ? "Administrative Cancellation" : dto.Reason.Trim();
            foreach (var p in payments.Where(x => !x.IsReversed))
            {
                if (invoice.Student != null)
                {
                    if (p.IsAdvanceAdjustment)
                    {
                        // Restore auto-adjusted advance back to student's AdvanceBalance wallet
                        invoice.Student.AdvanceBalance += p.AmountPaid;
                    }
                    else if (p.AdvanceDepositAmount > 0)
                    {
                        invoice.Student.AdvanceBalance = Math.Max(0m, invoice.Student.AdvanceBalance - p.AdvanceDepositAmount);
                    }
                }

                p.IsReversed = true;
                p.ReversedAt = DateTime.UtcNow;
                p.ReversedBy = User?.Identity?.Name ?? _currentUser.Username ?? "Admin";
                p.ReversalType = p.IsAdvanceAdjustment ? "ClericalCorrection" : "RefundToParent";
                p.ReversalReason = $"Invoice {invoice.InvoiceNumber} cancelled & refunded: {cleanReason}";
                p.RefundMode = p.Mode == PaymentMode.Cash ? "Cash" : (p.Mode == PaymentMode.UPI ? "UPI" : "Bank Transfer");
                p.RefundRecipient = invoice.Student != null ? $"{invoice.Student.ParentName ?? invoice.Student.StudentName} (Parent)" : "Parent";
            }

            // Reset invoice items paid amounts
            if (invoice.Items != null)
            {
                foreach (var it in invoice.Items)
                {
                    it.PaidAmount = 0m;
                }
            }

            invoice.PaidAmount = 0m;
            invoice.Status = InvoiceStatus.Cancelled;
            invoice.CancelledAt = DateTime.UtcNow;
            invoice.CancellationReason = $"[REFUNDED & VOIDED] {cleanReason} (Reversed ₹{refundedTotal:N2} across {receiptCount} receipt(s))";

            if (isStudentLeft && invoice.Student != null)
            {
                invoice.Student.IsActive = false;
                invoice.Student.LeavingDate = DateTime.UtcNow;
                invoice.Student.LeavingReason = invoice.CancellationReason;
            }

            await _dbContext.SaveChangesAsync();

            return Ok(new
            {
                message = $"Invoice {invoice.InvoiceNumber} cancelled. ₹{refundedTotal:N2} payment(s) reversed and removed from Day Book.",
                action = "RefundAndCancel",
                invoiceId = invoice.Id,
                refundedAmount = refundedTotal,
                reason = invoice.CancellationReason,
                cancelledAt = invoice.CancelledAt
            });
        }
        else if (dto.PartialAction.Equals("WaiveAndClose", StringComparison.OrdinalIgnoreCase))
        {
            decimal originalTotal = invoice.TotalAmount;
            decimal retainedPaid = invoice.PaidAmount;
            decimal waivedBalance = Math.Max(0m, originalTotal - retainedPaid);

            // Adjust invoice items: each item amount becomes equal to what was paid for it
            if (invoice.Items != null && invoice.Items.Any())
            {
                foreach (var it in invoice.Items)
                {
                    it.Amount = it.PaidAmount;
                }
            }

            invoice.TotalAmount = retainedPaid;
            invoice.Status = InvoiceStatus.Paid; // Fully settled
            invoice.CancelledAt = DateTime.UtcNow;
            string cleanReason = string.IsNullOrWhiteSpace(dto.Reason) ? "Management Concession / Discontinuation" : dto.Reason.Trim();
            invoice.CancellationReason = $"[BALANCE WAIVED & SETTLED] Retained ₹{retainedPaid:N2} collected. Waived pending balance ₹{waivedBalance:N2}. Reason: {cleanReason}";

            if (isStudentLeft && invoice.Student != null)
            {
                invoice.Student.IsActive = false;
                invoice.Student.LeavingDate = DateTime.UtcNow;
                invoice.Student.LeavingReason = invoice.CancellationReason;
            }

            await _dbContext.SaveChangesAsync();

            return Ok(new
            {
                message = $"Invoice {invoice.InvoiceNumber} settled successfully. Retained ₹{retainedPaid:N2} collected; waived remaining balance of ₹{waivedBalance:N2}.",
                action = "WaiveAndClose",
                invoiceId = invoice.Id,
                retainedAmount = retainedPaid,
                waivedAmount = waivedBalance,
                reason = invoice.CancellationReason,
                cancelledAt = invoice.CancelledAt
            });
        }
        else
        {
            return BadRequest(new { message = $"Unrecognized partial action '{dto.PartialAction}'. Supported actions are 'RefundAndCancel' and 'WaiveAndClose'." });
        }
    }

    [HttpPost("split-monthly/{invoiceId}")]
    public async Task<ActionResult<SplitMonthlyInvoicesResultDto>> SplitMultiMonthInvoice(Guid invoiceId)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create) ||
            !await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit))
            return Forbid();

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        ActionResult<SplitMonthlyInvoicesResultDto>? errorResult = null;
        SplitMonthlyInvoicesResultDto? successResult = null;

        await strategy.ExecuteAsync(async () =>
        {
            (_dbContext as DbContext)?.ChangeTracker.Clear();
            errorResult = null;
            await using var tx = await _dbContext.Database.BeginTransactionAsync();

            var invoice = await _dbContext.FeeInvoices
                .Include(i => i.Items)
                .Include(i => i.Payments)
                .FirstOrDefaultAsync(i => i.Id == invoiceId && i.TenantId == _currentUser.TenantId);

            if (invoice == null)
            {
                errorResult = NotFound(new { message = "Invoice not found." });
                return;
            }

            if (invoice.Status != InvoiceStatus.Pending || invoice.PaidAmount > 0m || invoice.AdvanceAdjustedAmount > 0m ||
                invoice.Payments.Any(p => !p.IsReversed))
            {
                errorResult = BadRequest(new
                {
                    message = "Only completely unpaid (Pending with ₹0 Paid) multi-month invoices can be split into separate monthly bills."
                });
                return;
            }

            if (string.Equals(invoice.InvoiceCategory, "Inventory", StringComparison.OrdinalIgnoreCase))
            {
                errorResult = BadRequest(new { message = "Inventory / Kit bills cannot be split monthly." });
                return;
            }

            var rangeMatch = System.Text.RegularExpressions.Regex.Match(
                invoice.Title ?? string.Empty,
                @"([A-Za-z]+)\s+(\d{4})\s*[–\-]\s*([A-Za-z]+)\s+(\d{4})",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);

            if (!rangeMatch.Success ||
                !DateTime.TryParseExact($"{rangeMatch.Groups[1].Value} {rangeMatch.Groups[2].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" },
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var rangeStart) ||
                !DateTime.TryParseExact($"{rangeMatch.Groups[3].Value} {rangeMatch.Groups[4].Value}",
                    new[] { "MMMM yyyy", "MMM yyyy" },
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var rangeEnd))
            {
                errorResult = BadRequest(new
                {
                    message = "This invoice title does not represent a multi-month period range (e.g., January 2027 – March 2027)."
                });
                return;
            }

            var startMonth = new DateTime(rangeStart.Year, rangeStart.Month, 1);
            var endMonth = new DateTime(rangeEnd.Year, rangeEnd.Month, 1);
            var targetMonths = new List<DateTime>();
            for (var cur = startMonth; cur <= endMonth && targetMonths.Count <= 13; cur = cur.AddMonths(1))
            {
                targetMonths.Add(cur);
            }

            if (targetMonths.Count < 2 || targetMonths.Count > 12)
            {
                errorResult = BadRequest(new
                {
                    message = $"Invoice period covers {targetMonths.Count} month(s). Splitting supports 2 to 12 months."
                });
                return;
            }

            int n = targetMonths.Count;
            var sourceItems = (invoice.Items ?? new List<FeeInvoiceItem>()).ToList();
            if (sourceItems.Count == 0)
            {
                sourceItems.Add(new FeeInvoiceItem
                {
                    Id = Guid.NewGuid(),
                    TenantId = invoice.TenantId,
                    HeadName = "Tuition Fee",
                    Amount = invoice.TotalAmount,
                    PaidAmount = 0m
                });
            }

            var allocatedBySourceItem = sourceItems.ToDictionary(it => it.Id, _ => 0m);
            decimal allocatedConcession = 0m;
            int dueDay = Math.Clamp(invoice.DueDate.Day, 1, 28);
            string actor = User?.Identity?.Name ?? _currentUser.Username ?? "Accounts";
            var createdDtos = new List<SplitMonthlyCreatedInvoiceDto>();

            for (int idx = 0; idx < n; idx++)
            {
                var tm = targetMonths[idx];
                int maxDays = DateTime.DaysInMonth(tm.Year, tm.Month);
                var dueDateUtc = new DateTime(tm.Year, tm.Month, Math.Min(dueDay, maxDays), invoice.DueDate.Hour, invoice.DueDate.Minute, invoice.DueDate.Second, DateTimeKind.Utc);
                decimal monthConcession = (idx == n - 1)
                    ? Math.Round(invoice.ConcessionAmount - allocatedConcession, 2)
                    : Math.Round(invoice.ConcessionAmount / n, 2, MidpointRounding.AwayFromZero);
                allocatedConcession = Math.Round(allocatedConcession + monthConcession, 2);

                var childInv = new FeeInvoice
                {
                    Id = Guid.NewGuid(),
                    TenantId = invoice.TenantId,
                    BranchId = invoice.BranchId,
                    StudentId = invoice.StudentId,
                    InvoiceNumber = $"INV-{tm:yyyyMM}-{Random.Shared.Next(100, 999)}-{idx + 1}",
                    Title = $"{tm:MMMM yyyy} Fee (Monthly)",
                    InvoiceCategory = invoice.InvoiceCategory,
                    DueDate = dueDateUtc,
                    Status = InvoiceStatus.Pending,
                    PaidAmount = 0m,
                    CreatedAt = DateTime.UtcNow,
                    CreatedByName = actor,
                    ClassId = invoice.ClassId,
                    SectionId = invoice.SectionId,
                    ClassName = invoice.ClassName,
                    SectionName = invoice.SectionName,
                    ConcessionAmount = monthConcession,
                    ConcessionReason = invoice.ConcessionReason
                };

                decimal childTotal = 0m;
                foreach (var srcItem in sourceItems)
                {
                    decimal share = (idx == n - 1)
                        ? Math.Round(srcItem.Amount - allocatedBySourceItem[srcItem.Id], 2)
                        : Math.Round(srcItem.Amount / n, 2, MidpointRounding.AwayFromZero);
                    allocatedBySourceItem[srcItem.Id] = Math.Round(allocatedBySourceItem[srcItem.Id] + share, 2);

                    if (share == 0m && srcItem.Amount == 0m) continue;

                    var childItem = new FeeInvoiceItem
                    {
                        Id = Guid.NewGuid(),
                        TenantId = invoice.TenantId,
                        InvoiceId = childInv.Id,
                        FeeHeadId = srcItem.FeeHeadId,
                        HeadName = srcItem.HeadName,
                        Description = srcItem.Description,
                        TargetMonthKey = $"{tm:yyyy-MM}",
                        Amount = share,
                        PaidAmount = 0m,
                        CreatedAt = DateTime.UtcNow
                    };
                    childInv.Items.Add(childItem);
                    childTotal = Math.Round(childTotal + share, 2);
                }

                childInv.TotalAmount = Math.Max(0m, childTotal);
                _dbContext.FeeInvoices.Add(childInv);
                createdDtos.Add(new SplitMonthlyCreatedInvoiceDto(
                    childInv.Id,
                    childInv.InvoiceNumber,
                    childInv.Title,
                    childInv.DueDate,
                    childInv.TotalAmount
                ));
            }

            invoice.Status = InvoiceStatus.Cancelled;
            invoice.CancelledAt = DateTime.UtcNow;
            invoice.CancellationReason = $"Split into {n} monthly invoices ({targetMonths[0]:MMM yyyy} – {targetMonths[^1]:MMM yyyy}) by {actor}";

            await _dbContext.SaveChangesAsync();
            await tx.CommitAsync();

            successResult = new SplitMonthlyInvoicesResultDto(
                $"Invoice {invoice.InvoiceNumber} split into {n} separate monthly bills totaling ₹{createdDtos.Sum(x => x.TotalAmount):N2}.",
                invoice.InvoiceNumber,
                createdDtos.Count,
                invoice.TotalAmount,
                createdDtos
            );
        });

        if (errorResult != null)
            return errorResult;

        return Ok(successResult!);
    }

    [HttpPost("invoices/{invoiceId}/items")]
    public async Task<ActionResult> AddInvoiceItem(Guid invoiceId, [FromBody] AddFeeInvoiceItemDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit) &&
            !await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        if (dto == null || string.IsNullOrWhiteSpace(dto.HeadName) || dto.Amount <= 0)
        {
            return BadRequest(new { message = "Valid fee head name and amount greater than 0 are required." });
        }

        decimal itemAmount = Math.Round(dto.Amount, 2);
        if (itemAmount <= 0m)
            return BadRequest(new { message = "Fee amount must be greater than ₹0." });

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync<ActionResult>(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var invoice = await _dbContext.FeeInvoices
                .IgnoreQueryFilters()
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.Id == invoiceId && i.TenantId == _currentUser.TenantId);

            if (invoice == null) return NotFound(new { message = "Invoice not found." });

            if (_currentUser.BranchId.HasValue && invoice.BranchId.HasValue && invoice.BranchId != _currentUser.BranchId.Value)
                return Forbid();

            if (invoice.Status == InvoiceStatus.Cancelled)
                return BadRequest(new { message = "Cannot modify a cancelled invoice." });

            Guid? validFeeHeadId = null;
            if (dto.FeeHeadId.HasValue && dto.FeeHeadId.Value != Guid.Empty)
            {
                var headExists = await _dbContext.FeeHeads
                    .AsNoTracking()
                    .AnyAsync(h => h.Id == dto.FeeHeadId.Value && h.TenantId == _currentUser.TenantId);
                if (headExists) validFeeHeadId = dto.FeeHeadId.Value;
            }

            string trimmedHeadName = dto.HeadName.Trim();
            var duplicateItem = invoice.Items.FirstOrDefault(it =>
                it.Amount > 0m && (
                    (validFeeHeadId.HasValue && it.FeeHeadId == validFeeHeadId.Value) ||
                    string.Equals(it.HeadName?.Trim(), trimmedHeadName, StringComparison.OrdinalIgnoreCase)
                ));
            if (duplicateItem != null)
            {
                return BadRequest(new
                {
                    message = $"Duplicate fee head not allowed: \"{duplicateItem.HeadName}\" (₹{duplicateItem.Amount:N2}) is already present on invoice {invoice.InvoiceNumber}. Please select a different fee head or remove the unpaid item first.",
                    code = "DUPLICATE_INVOICE_ITEM"
                });
            }

            // Safeguard: ensure already-collected invoice PaidAmount is reflected across existing positive items
            // before inserting the new unpaid item so Collect Fee allocates new payments strictly to the new charge.
            ReconcileLegacyItemPaidAmounts(invoice);

            decimal oldTotal = Math.Round(invoice.TotalAmount, 2);
            decimal beforeItemsSum = Math.Round(invoice.Items.Sum(x => x.Amount), 2);

            var newItem = new FeeInvoiceItem
            {
                TenantId = _currentUser.TenantId,
                InvoiceId = invoice.Id,
                FeeHeadId = validFeeHeadId,
                HeadName = trimmedHeadName,
                Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
                Amount = itemAmount,
                TargetMonthKey = string.IsNullOrWhiteSpace(dto.TargetMonthKey) ? null : dto.TargetMonthKey.Trim(),
                PaidAmount = 0m
            };

            invoice.Items.Add(newItem);
            _dbContext.FeeInvoiceItems.Add(newItem);

            // Preserve any historical header-level discrepancy while keeping exact item sums when synchronized
            invoice.TotalAmount = Math.Abs(beforeItemsSum - oldTotal) <= 0.01m
                ? Math.Max(0m, Math.Round(invoice.Items.Sum(x => x.Amount), 2))
                : Math.Max(0m, Math.Round(oldTotal + itemAmount, 2));

            UpdateInvoiceStatusFromPaidAndTotal(invoice);

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(BuildSingleItemMutationResponse(
                invoice,
                $"Added {newItem.HeadName} (₹{newItem.Amount:N2}) to {invoice.InvoiceNumber}. New balance due: ₹{Math.Max(0m, invoice.DueAmount):N2}.",
                newItem.Id));
        });
    }

    [HttpPut("invoices/{invoiceId}/items/{itemId}/amount")]
    public async Task<ActionResult> UpdateSingleInvoiceItemAmount(Guid invoiceId, Guid itemId, [FromBody] UpdateSingleInvoiceItemDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit))
            return Forbid();

        if (dto == null || dto.Amount <= 0m)
            return BadRequest(new { message = "Updated fee amount must be greater than ₹0." });

        decimal newAmount = Math.Round(dto.Amount, 2);
        if (newAmount <= 0m)
            return BadRequest(new { message = "Updated fee amount must be greater than ₹0." });

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync<ActionResult>(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var invoice = await _dbContext.FeeInvoices
                .IgnoreQueryFilters()
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.Id == invoiceId && i.TenantId == _currentUser.TenantId);

            if (invoice == null) return NotFound(new { message = "Invoice not found." });

            if (_currentUser.BranchId.HasValue && invoice.BranchId.HasValue && invoice.BranchId != _currentUser.BranchId.Value)
                return Forbid();

            if (invoice.Status == InvoiceStatus.Cancelled)
                return BadRequest(new { message = "Cannot modify a cancelled invoice." });

            ReconcileLegacyItemPaidAmounts(invoice);

            var item = invoice.Items.FirstOrDefault(it => it.Id == itemId);
            if (item == null) return NotFound(new { message = "Invoice item not found." });

            if (item.Amount <= 0m)
                return BadRequest(new { message = "Discount or adjustment lines cannot be edited directly here." });

            if (item.PaidAmount > 0m)
                return BadRequest(new { message = $"\"{item.HeadName}\" has already received ₹{item.PaidAmount:N2} payment and is locked." });

            decimal oldTotal = Math.Round(invoice.TotalAmount, 2);
            decimal beforeItemsSum = Math.Round(invoice.Items.Sum(x => x.Amount), 2);
            decimal delta = newAmount - item.Amount;
            decimal candidateItemsSum = Math.Round(beforeItemsSum + delta, 2);
            decimal candidateTotal = Math.Abs(beforeItemsSum - oldTotal) <= 0.01m
                ? Math.Round(candidateItemsSum, 2)
                : Math.Round(oldTotal + delta, 2);

            if (candidateItemsSum < 0m || candidateTotal < invoice.PaidAmount)
            {
                return BadRequest(new
                {
                    message = $"Cannot lower \"{item.HeadName}\" to ₹{newAmount:N2} because invoice total (₹{candidateTotal:N2}) cannot be less than already collected ₹{invoice.PaidAmount:N2}."
                });
            }

            decimal oldAmount = item.Amount;
            item.Amount = newAmount;
            if (!string.IsNullOrWhiteSpace(dto.Description))
                item.Description = dto.Description.Trim();

            invoice.TotalAmount = Math.Max(0m, candidateTotal);
            UpdateInvoiceStatusFromPaidAndTotal(invoice);

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(BuildSingleItemMutationResponse(
                invoice,
                $"Updated \"{item.HeadName}\" from ₹{oldAmount:N2} to ₹{newAmount:N2}. New balance due: ₹{Math.Max(0m, invoice.DueAmount):N2}.",
                item.Id));
        });
    }

    [HttpDelete("invoices/{invoiceId}/items/{itemId}")]
    public async Task<ActionResult> DeleteInvoiceItem(Guid invoiceId, Guid itemId)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit) &&
            !await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Delete))
            return Forbid();

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync<ActionResult>(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var invoice = await _dbContext.FeeInvoices
                .IgnoreQueryFilters()
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.Id == invoiceId && i.TenantId == _currentUser.TenantId);

            if (invoice == null) return NotFound(new { message = "Invoice not found." });

            if (_currentUser.BranchId.HasValue && invoice.BranchId.HasValue && invoice.BranchId != _currentUser.BranchId.Value)
                return Forbid();

            if (invoice.Status == InvoiceStatus.Cancelled)
                return BadRequest(new { message = "Cannot modify a cancelled invoice." });

            ReconcileLegacyItemPaidAmounts(invoice);

            var item = invoice.Items.FirstOrDefault(it => it.Id == itemId);
            if (item == null) return NotFound(new { message = "Invoice item not found." });

            if (item.PaidAmount > 0m)
                return BadRequest(new { message = "Cannot delete a fee item that has already received payments." });

            decimal oldTotal = Math.Round(invoice.TotalAmount, 2);
            decimal beforeItemsSum = Math.Round(invoice.Items.Sum(x => x.Amount), 2);
            decimal candidateTotal = Math.Abs(beforeItemsSum - oldTotal) <= 0.01m
                ? Math.Max(0m, Math.Round(beforeItemsSum - item.Amount, 2))
                : Math.Max(0m, Math.Round(oldTotal - item.Amount, 2));

            if (candidateTotal < invoice.PaidAmount)
                return BadRequest(new { message = $"Cannot remove '{item.HeadName}' because remaining total (₹{candidateTotal:N2}) cannot be less than already collected ₹{invoice.PaidAmount:N2}." });

            invoice.Items.Remove(item);
            _dbContext.FeeInvoiceItems.Remove(item);
            invoice.TotalAmount = candidateTotal;
            UpdateInvoiceStatusFromPaidAndTotal(invoice);

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(BuildSingleItemMutationResponse(
                invoice,
                $"Item {item.HeadName} removed successfully."));
        });
    }

    private static void ReconcileLegacyItemPaidAmounts(FeeInvoice invoice)
    {
        if (invoice.PaidAmount <= 0m || invoice.Items.Count == 0) return;
        decimal alreadyItemAllocated = invoice.Items.Where(x => x.Amount > 0m).Sum(x => Math.Max(0m, x.PaidAmount));
        decimal unallocatedPaid = Math.Round(invoice.PaidAmount - alreadyItemAllocated, 2);
        if (unallocatedPaid <= 0.01m) return;

        foreach (var existingItem in invoice.Items.Where(x => x.Amount > 0m))
        {
            if (unallocatedPaid <= 0m) break;
            decimal cap = Math.Max(0m, existingItem.Amount - existingItem.PaidAmount);
            if (cap <= 0m) continue;
            decimal alloc = Math.Round(Math.Min(unallocatedPaid, cap), 2);
            existingItem.PaidAmount = Math.Round(existingItem.PaidAmount + alloc, 2);
            unallocatedPaid = Math.Round(unallocatedPaid - alloc, 2);
        }
    }

    private static void UpdateInvoiceStatusFromPaidAndTotal(FeeInvoice invoice)
    {
        if (invoice.PaidAmount >= invoice.TotalAmount && invoice.TotalAmount > 0m)
            invoice.Status = InvoiceStatus.Paid;
        else if (invoice.PaidAmount > 0m)
            invoice.Status = InvoiceStatus.Partial;
        else
            invoice.Status = InvoiceStatus.Pending;
    }

    private static object BuildSingleItemMutationResponse(FeeInvoice invoice, string message, Guid? itemId = null)
    {
        var updatedItems = invoice.Items
            .Select(it => new FeeInvoiceItemDto(it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, it.Description, it.TargetMonthKey))
            .ToList();

        return new
        {
            message,
            itemId,
            invoiceTotal = invoice.TotalAmount,
            paidAmount = invoice.PaidAmount,
            dueAmount = Math.Max(0m, invoice.DueAmount),
            status = invoice.Status.ToString(),
            items = updatedItems
        };
    }

    private static string? ResolvePreservedItemDescription(
        string? explicitDescription,
        Guid? feeHeadId,
        string headName,
        IReadOnlyCollection<FeeInvoiceItem> existingItems)
    {
        if (!string.IsNullOrWhiteSpace(explicitDescription))
            return explicitDescription.Trim();

        var normName = (headName ?? "").Trim();
        var matched = existingItems.FirstOrDefault(e =>
            !string.IsNullOrWhiteSpace(e.Description) && (
                (feeHeadId.HasValue && e.FeeHeadId == feeHeadId.Value) ||
                (!string.IsNullOrWhiteSpace(normName) &&
                 string.Equals(e.HeadName?.Trim(), normName, StringComparison.OrdinalIgnoreCase))
            ));
        if (matched != null)
            return matched.Description;

        if (!feeHeadId.HasValue &&
            !string.IsNullOrWhiteSpace(normName) &&
            (normName.StartsWith("Late Fine /", StringComparison.OrdinalIgnoreCase) ||
             normName.StartsWith("Late Fine (", StringComparison.OrdinalIgnoreCase) ||
             normName.Equals("Late Fine", StringComparison.OrdinalIgnoreCase) ||
             normName.Contains("विलंब शुल्क", StringComparison.OrdinalIgnoreCase)))
            return "LateFeeFine";

        return null;
    }

    [HttpPut("invoices/{invoiceId}/items")]
    public async Task<ActionResult> UpdateInvoiceItems(Guid invoiceId, [FromBody] UpdateInvoiceHeadsRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit))
            return Forbid();

        if (dto == null || dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "At least one fee head is required." });

        var invoice = await _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(i => i.Id == invoiceId && i.TenantId == _currentUser.TenantId);

        if (invoice == null) return NotFound("Invoice not found.");

        if (invoice.Status == InvoiceStatus.Cancelled)
            return BadRequest(new { message = "Cannot modify a cancelled invoice." });

        if (invoice.PaidAmount > 0)
            return BadRequest(new { message = "Invoice has recorded payments. Please use the Add Item or Reverse Payment feature instead." });

        var requestedOtherIds = (dto.TargetInvoiceIds ?? new List<Guid>())
            .Where(id => id != Guid.Empty && id != invoiceId)
            .Distinct()
            .ToList();

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync<ActionResult>(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            // 1. Update primary invoice cleanly
            var existingItems = await _dbContext.FeeInvoiceItems
                .IgnoreQueryFilters()
                .Where(it => it.InvoiceId == invoiceId)
                .ToListAsync();

            _dbContext.FeeInvoiceItems.RemoveRange(existingItems);
            await _dbContext.SaveChangesAsync();

            var newItems = new List<FeeInvoiceItem>();
            foreach (var itemDto in dto.Items)
            {
                if (itemDto.Amount != 0 && !string.IsNullOrWhiteSpace(itemDto.HeadName))
                {
                    var trimmedHeadName = itemDto.HeadName.Trim();
                    newItems.Add(new FeeInvoiceItem
                    {
                        TenantId = _currentUser.TenantId,
                        InvoiceId = invoice.Id,
                        FeeHeadId = itemDto.FeeHeadId,
                        HeadName = trimmedHeadName,
                        Description = ResolvePreservedItemDescription(itemDto.Description, itemDto.FeeHeadId, trimmedHeadName, existingItems),
                        Amount = itemDto.Amount,
                        TargetMonthKey = itemDto.TargetMonthKey,
                        PaidAmount = 0
                    });
                }
            }

            if (newItems.Count == 0)
                return BadRequest(new { message = "At least one valid fee head item is required." });

            await _dbContext.FeeInvoiceItems.AddRangeAsync(newItems);
            invoice.TotalAmount = Math.Max(0m, newItems.Sum(x => x.Amount));
            invoice.Status = invoice.TotalAmount <= 0m ? InvoiceStatus.Paid : InvoiceStatus.Pending;
            await _dbContext.SaveChangesAsync();

            int updatedInvoicesCount = 1;

            // 2. Optionally sync changes / items to additional selected unpaid invoices of the same student
            if (requestedOtherIds.Count > 0)
            {
                var otherInvoicesQuery = _dbContext.FeeInvoices
                    .IgnoreQueryFilters()
                    .Include(i => i.Items)
                    .Where(i => i.TenantId == _currentUser.TenantId &&
                                i.StudentId == invoice.StudentId &&
                                requestedOtherIds.Contains(i.Id) &&
                                i.Status != InvoiceStatus.Cancelled &&
                                i.PaidAmount <= 0);

                if (_currentUser.BranchId.HasValue)
                    otherInvoicesQuery = otherInvoicesQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

                var otherInvoices = await otherInvoicesQuery
                    .OrderBy(i => i.DueDate)
                    .ToListAsync();

                bool replaceAll = string.Equals(dto.SyncMode, "ReplaceAll", StringComparison.OrdinalIgnoreCase);

                foreach (var otherInv in otherInvoices)
                {
                    if (replaceAll)
                    {
                        var oldList = otherInv.Items.ToList();
                        if (oldList.Count > 0)
                            _dbContext.FeeInvoiceItems.RemoveRange(oldList);

                        var clonedItems = newItems.Select(src => new FeeInvoiceItem
                        {
                            Id = Guid.NewGuid(),
                            TenantId = _currentUser.TenantId,
                            InvoiceId = otherInv.Id,
                            FeeHeadId = src.FeeHeadId,
                            HeadName = src.HeadName,
                            Description = src.Description,
                            Amount = src.Amount,
                            TargetMonthKey = src.TargetMonthKey,
                            PaidAmount = 0
                        }).ToList();

                        await _dbContext.FeeInvoiceItems.AddRangeAsync(clonedItems);
                        otherInv.TotalAmount = Math.Max(0m, clonedItems.Sum(x => x.Amount));
                        otherInv.Status = otherInv.TotalAmount <= 0m ? InvoiceStatus.Paid : InvoiceStatus.Pending;
                        updatedInvoicesCount++;
                    }
                    else if (dto.ChangeOps != null && dto.ChangeOps.Count > 0)
                    {
                        bool modifiedOther = false;
                        var currentList = otherInv.Items.ToList();

                        foreach (var op in dto.ChangeOps)
                        {
                            var opNameNorm = (op.HeadName ?? "").Trim();
                            var matchingItems = currentList
                                .Where(it => it.Amount > 0 && it.PaidAmount <= 0 && (
                                    (op.FeeHeadId.HasValue && it.FeeHeadId == op.FeeHeadId.Value) ||
                                    (!string.IsNullOrWhiteSpace(opNameNorm) &&
                                     string.Equals(it.HeadName?.Trim(), opNameNorm, StringComparison.OrdinalIgnoreCase))))
                                .ToList();

                            if (string.Equals(op.OpType, "Remove", StringComparison.OrdinalIgnoreCase))
                            {
                                if (matchingItems.Count > 0)
                                {
                                    _dbContext.FeeInvoiceItems.RemoveRange(matchingItems);
                                    foreach (var m in matchingItems) currentList.Remove(m);
                                    modifiedOther = true;
                                }
                            }
                            else if (string.Equals(op.OpType, "Upsert", StringComparison.OrdinalIgnoreCase) && op.Amount > 0 && !string.IsNullOrWhiteSpace(opNameNorm))
                            {
                                if (matchingItems.Count > 0)
                                {
                                    matchingItems[0].Amount = op.Amount;
                                    matchingItems[0].HeadName = opNameNorm;
                                    for (int dupIdx = 1; dupIdx < matchingItems.Count; dupIdx++)
                                    {
                                        _dbContext.FeeInvoiceItems.Remove(matchingItems[dupIdx]);
                                        currentList.Remove(matchingItems[dupIdx]);
                                    }
                                    modifiedOther = true;
                                }
                                else if (dto.AddMissingToOtherMonths)
                                {
                                    var addedItem = new FeeInvoiceItem
                                    {
                                        Id = Guid.NewGuid(),
                                        TenantId = _currentUser.TenantId,
                                        InvoiceId = otherInv.Id,
                                        FeeHeadId = op.FeeHeadId,
                                        HeadName = opNameNorm,
                                        Description = ResolvePreservedItemDescription(op.Description, op.FeeHeadId, opNameNorm, currentList),
                                        Amount = op.Amount,
                                        TargetMonthKey = op.TargetMonthKey,
                                        PaidAmount = 0
                                    };
                                    await _dbContext.FeeInvoiceItems.AddAsync(addedItem);
                                    currentList.Add(addedItem);
                                    modifiedOther = true;
                                }
                            }
                        }

                        if (modifiedOther && currentList.Count > 0)
                        {
                            otherInv.TotalAmount = Math.Max(0m, currentList.Sum(x => x.Amount));
                            otherInv.Status = otherInv.TotalAmount <= 0m ? InvoiceStatus.Paid : InvoiceStatus.Pending;
                            updatedInvoicesCount++;
                        }
                    }
                }

                await _dbContext.SaveChangesAsync();
            }

            await transaction.CommitAsync();

            var msg = updatedInvoicesCount > 1
                ? $"Updated fee heads across {updatedInvoicesCount} unpaid invoice(s) successfully!"
                : $"Invoice {invoice.InvoiceNumber} items updated successfully.";

            return Ok(new
            {
                message = msg,
                updatedInvoicesCount,
                invoiceTotal = invoice.TotalAmount,
                dueAmount = invoice.DueAmount
            });
        });
    }

    [HttpPut("invoices/batch-update-items")]
    public async Task<ActionResult> BatchUpdateInvoiceItems([FromBody] BatchUpdateInvoiceItemsRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit))
            return Forbid();

        if (dto == null || dto.Entries == null || dto.Entries.Count == 0)
            return BadRequest(new { message = "At least one modified month is required." });

        var dedupedEntries = dto.Entries
            .Where(e => e.InvoiceId != Guid.Empty && e.Items != null && e.Items.Count > 0)
            .GroupBy(e => e.InvoiceId)
            .Select(g => g.Last())
            .ToList();

        if (dedupedEntries.Count == 0)
            return BadRequest(new { message = "No valid invoice entries provided." });

        var targetIds = dedupedEntries.Select(e => e.InvoiceId).ToList();

        var executionStrategy = _dbContext.Database.CreateExecutionStrategy();
        return await executionStrategy.ExecuteAsync<ActionResult>(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var invQuery = _dbContext.FeeInvoices
                .IgnoreQueryFilters()
                .Include(i => i.Items)
                .Where(i => i.TenantId == _currentUser.TenantId && targetIds.Contains(i.Id));

            if (_currentUser.BranchId.HasValue)
                invQuery = invQuery.Where(i => i.BranchId == _currentUser.BranchId.Value || i.BranchId == null);

            var invoicesById = (await invQuery.ToListAsync()).ToDictionary(i => i.Id);
            int updatedCount = 0;

            foreach (var entry in dedupedEntries)
            {
                if (!invoicesById.TryGetValue(entry.InvoiceId, out var inv))
                    return NotFound(new { message = "One or more selected invoices could not be found." });

                if (inv.Status == InvoiceStatus.Cancelled)
                    return BadRequest(new { message = $"Invoice {inv.InvoiceNumber} is cancelled and cannot be edited." });

                if (inv.PaidAmount > 0)
                    return BadRequest(new { message = $"Invoice {inv.InvoiceNumber} has recorded payments and cannot be bulk-modified." });

                var validLines = entry.Items
                    .Where(it => it.Amount != 0 && !string.IsNullOrWhiteSpace(it.HeadName))
                    .ToList();

                if (validLines.Count == 0)
                    return BadRequest(new { message = $"At least one valid fee head item is required for invoice {inv.InvoiceNumber}." });

                var existingLines = inv.Items.ToList();
                if (existingLines.Count > 0)
                    _dbContext.FeeInvoiceItems.RemoveRange(existingLines);

                var newLines = validLines.Select(it =>
                {
                    var trimmedHeadName = it.HeadName.Trim();
                    return new FeeInvoiceItem
                    {
                        Id = Guid.NewGuid(),
                        TenantId = _currentUser.TenantId,
                        InvoiceId = inv.Id,
                        FeeHeadId = it.FeeHeadId,
                        HeadName = trimmedHeadName,
                        Description = ResolvePreservedItemDescription(it.Description, it.FeeHeadId, trimmedHeadName, existingLines),
                        Amount = it.Amount,
                        TargetMonthKey = it.TargetMonthKey,
                        PaidAmount = 0
                    };
                }).ToList();

                await _dbContext.FeeInvoiceItems.AddRangeAsync(newLines);
                inv.TotalAmount = Math.Max(0m, newLines.Sum(x => x.Amount));
                inv.Status = inv.TotalAmount <= 0m ? InvoiceStatus.Paid : InvoiceStatus.Pending;
                updatedCount++;
            }

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new
            {
                message = updatedCount == 1
                    ? "1 month invoice updated successfully!"
                    : $"Updated fee heads across {updatedCount} unpaid month(s) successfully!",
                updatedInvoicesCount = updatedCount
            });
        });
    }

    [HttpDelete("payment/{paymentId}")]
    public async Task<ActionResult<ReversePaymentResponseDto>> ReversePayment(Guid paymentId, [FromBody] ReversePaymentDto? dto = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Delete))
            return Forbid();

        // Load payment with its invoice, student, and items
        var payment = await _dbContext.FeePayments
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Items)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
            .FirstOrDefaultAsync(p => p.Id == paymentId);

        if (payment == null)
            return NotFound(new { message = "Payment record not found." });

        if (payment.IsReversed)
            return BadRequest(new { message = "This payment receipt has already been reversed." });

        var invoice = payment.Invoice;
        if (invoice == null)
            return NotFound(new { message = "Associated invoice not found." });

        if (invoice.Status == InvoiceStatus.Cancelled)
            return BadRequest(new { message = "Cannot reverse a payment on a cancelled invoice." });

        // Deduct the invoice-allocated portion from invoice (excluding excess AdvanceDepositAmount stored in wallet)
        decimal invoicePortionToReverse = Math.Max(0m, payment.AmountPaid - payment.AdvanceDepositAmount);
        invoice.PaidAmount -= invoicePortionToReverse;

        // Guard against negative (shouldn't happen, but safety net)
        if (invoice.PaidAmount < 0) invoice.PaidAmount = 0;

        if (payment.IsAdvanceAdjustment)
        {
            invoice.AdvanceAdjustedAmount = Math.Max(0m, invoice.AdvanceAdjustedAmount - payment.AmountPaid);
            if (invoice.Student != null)
            {
                // Restore advance credit back to student's wallet when an advance adjustment is reversed
                invoice.Student.AdvanceBalance += payment.AmountPaid;
            }
        }
        else if (payment.AdvanceDepositAmount > 0 && invoice.Student != null)
        {
            // Remove the advance deposit that was credited in this receipt
            invoice.Student.AdvanceBalance = Math.Max(0m, invoice.Student.AdvanceBalance - payment.AdvanceDepositAmount);
        }

        // Also revert PaidAmount on invoice items
        if (invoice.Items != null && invoice.Items.Count > 0 && invoicePortionToReverse > 0)
        {
            decimal remainingReverse = invoicePortionToReverse;
            foreach (var it in invoice.Items.OrderByDescending(x => x.PaidAmount))
            {
                if (remainingReverse <= 0) break;
                decimal itReverse = Math.Min(remainingReverse, it.PaidAmount);
                it.PaidAmount -= itReverse;
                remainingReverse -= itReverse;
            }
        }

        // Recalculate invoice status
        if (invoice.TotalAmount <= 0 && invoice.InvoiceNumber.StartsWith("INV-ADV-", StringComparison.OrdinalIgnoreCase))
            invoice.Status = InvoiceStatus.Cancelled;
        else if (invoice.PaidAmount <= 0)
            invoice.Status = InvoiceStatus.Pending;
        else if (invoice.PaidAmount >= invoice.TotalAmount)
            invoice.Status = InvoiceStatus.Paid;
        else
            invoice.Status = InvoiceStatus.Partial;

        // Soft reversal with complete audit trail
        payment.IsReversed = true;
        payment.ReversedAt = DateTime.UtcNow;
        payment.ReversedBy = User?.Identity?.Name ?? _currentUser.Username ?? "Admin";
        payment.ReversalReason = dto?.Reason ?? "Payment reversed by admin";
        payment.ReversalType = dto?.ReversalType ?? "ClericalCorrection";
        payment.RefundMode = dto?.RefundMode ?? (payment.Mode == PaymentMode.Cash ? "Cash" : "Bank Transfer");
        payment.RefundRecipient = dto?.RefundRecipient;
        payment.RefundReference = dto?.RefundReference;

        // Also revert any associated library circulations paid in this receipt
        var associatedCircs = await _dbContext.LibraryCirculations
            .Where(c => c.FinePaymentReceiptNumber == payment.ReceiptNumber)
            .ToListAsync();

        foreach (var circ in associatedCircs)
        {
            circ.FineStatus = "Pending";
            circ.FinePaymentReceiptNumber = null;
            circ.FinePaidAt = null;
        }

        await _dbContext.SaveChangesAsync();

        string actionDesc = payment.ReversalType == "RefundToParent"
            ? $"₹{payment.AmountPaid:N2} marked as refunded to {payment.RefundRecipient ?? "parent"} via {payment.RefundMode}."
            : "Clerical entry corrected/voided without refund.";

        return Ok(new ReversePaymentResponseDto(
            $"Payment {payment.ReceiptNumber} reversed successfully. {actionDesc} Invoice {invoice.InvoiceNumber} balance restored to due.",
            invoice.InvoiceNumber,
            invoice.PaidAmount,
            invoice.TotalAmount - invoice.PaidAmount,
            invoice.Status.ToString()
        ));
    }

    private async Task<IQueryable<FeeHead>> FilterFeeHeadsByLicensedModulesAsync(IQueryable<FeeHead> query)
    {
        var tenant = await _dbContext.Tenants
            .AsNoTracking()
            .Where(t => t.Id == _currentUser.TenantId)
            .Select(t => new { t.HasSchoolModule, t.HasCoachingModule })
            .FirstOrDefaultAsync();

        bool hasSchool = tenant?.HasSchoolModule ?? true;
        bool hasCoaching = tenant?.HasCoachingModule ?? true;

        if (!hasCoaching)
        {
            query = query.Where(h =>
                (h.ApplicableTo == null || h.ApplicableTo != "Coaching") &&
                h.Code != "COACH" &&
                h.Code != "COACHING" &&
                !h.Code.StartsWith("COACH_"));
        }
        if (!hasSchool)
        {
            query = query.Where(h =>
                (h.ApplicableTo == null || h.ApplicableTo != "School") &&
                !h.Code.StartsWith("SCH_"));
        }
        return query;
    }

    // ─── Fee Heads Master Endpoints ──────────────────────────────────────────

    [HttpGet("heads/paged")]
    public async Task<ActionResult<PagedResultDto<FeeHeadDto>>> GetFeeHeadsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? category = null,
        [FromQuery] string? frequency = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] string? sortBy = "sortOrder",
        [FromQuery] bool sortDescending = false)
    {
        var query = await FilterFeeHeadsByLicensedModulesAsync(_dbContext.FeeHeads.AsNoTracking().AsQueryable());

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(h => h.Name.ToLower().Contains(term) ||
                                     h.Code.ToLower().Contains(term) ||
                                     (h.Description != null && h.Description.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(category) && category != "All")
        {
            query = query.Where(h => h.Category.ToLower() == category.Trim().ToLower());
        }

        if (!string.IsNullOrWhiteSpace(frequency) && frequency != "All")
        {
            query = query.Where(h => h.Frequency.ToLower() == frequency.Trim().ToLower());
        }

        if (isActive.HasValue)
        {
            query = query.Where(h => h.IsActive == isActive.Value);
        }

        // Sorting
        query = (sortBy?.ToLower(), sortDescending) switch
        {
            ("name", false) => query.OrderBy(h => h.Name),
            ("name", true) => query.OrderByDescending(h => h.Name),
            ("code", false) => query.OrderBy(h => h.Code),
            ("code", true) => query.OrderByDescending(h => h.Code),
            ("category", false) => query.OrderBy(h => h.Category).ThenBy(h => h.SortOrder),
            ("category", true) => query.OrderByDescending(h => h.Category).ThenBy(h => h.SortOrder),
            ("frequency", false) => query.OrderBy(h => h.Frequency).ThenBy(h => h.SortOrder),
            ("frequency", true) => query.OrderByDescending(h => h.Frequency).ThenBy(h => h.SortOrder),
            ("description", false) => query.OrderBy(h => h.Description ?? "").ThenBy(h => h.SortOrder),
            ("description", true) => query.OrderByDescending(h => h.Description ?? "").ThenBy(h => h.SortOrder),
            ("isactive", false) => query.OrderBy(h => h.IsActive).ThenBy(h => h.SortOrder),
            ("isactive", true) => query.OrderByDescending(h => h.IsActive).ThenBy(h => h.SortOrder),
            ("sortorder", true) => query.OrderByDescending(h => h.SortOrder).ThenBy(h => h.Name),
            _ => query.OrderBy(h => h.SortOrder).ThenBy(h => h.Name)
        };

        var totalCount = await query.CountAsync();
        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(h => new FeeHeadDto(
                h.Id,
                h.Name,
                h.Code,
                h.Category,
                h.Frequency,
                h.Description,
                h.IsActive,
                h.IsDefault,
                h.SortOrder,
                h.ApplicableTo ?? "Both"
            ))
            .ToListAsync();

        return Ok(new PagedResultDto<FeeHeadDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpGet("heads")]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<FeeHeadDto>>> GetFeeHeads([FromQuery] bool activeOnly = true)
    {
        var query = await FilterFeeHeadsByLicensedModulesAsync(_dbContext.FeeHeads.AsNoTracking().AsQueryable());

        if (activeOnly)
            query = query.Where(h => h.IsActive);

        var heads = await query
            .OrderBy(h => h.SortOrder)
            .ThenBy(h => h.Name)
            .ToListAsync();

        var headIds = heads.Select(h => h.Id).ToList();
        var monthRows = await _dbContext.ClassFeeStructures
            .AsNoTracking()
            .Where(cfs => cfs.IsActive && cfs.ApplicableMonth != null && headIds.Contains(cfs.FeeHeadId))
            .Select(cfs => new { cfs.FeeHeadId, Month = cfs.ApplicableMonth!.Value })
            .Distinct()
            .ToListAsync();

        var monthLookup = monthRows
            .GroupBy(x => x.FeeHeadId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Month).OrderBy(m => m).ToList());

        var list = heads.Select(h => new FeeHeadDto(
            h.Id,
            h.Name,
            h.Code,
            h.Category,
            h.Frequency,
            h.Description,
            h.IsActive,
            h.IsDefault,
            h.SortOrder,
            h.ApplicableTo ?? "Both",
            monthLookup.TryGetValue(h.Id, out var ms) ? ms : null
        )).ToList();

        return Ok(list);
    }

    [HttpPost("heads")]
    public async Task<ActionResult<FeeHeadDto>> SaveFeeHead([FromBody] CreateFeeHeadDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fee-heads", MenuPermissionOperation.Create))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name) || string.IsNullOrWhiteSpace(dto.Code))
            return BadRequest("Name and Code are required.");

        var trimmedCode = dto.Code.Trim().ToUpper();
        var existing = await _dbContext.FeeHeads
            .FirstOrDefaultAsync(h => h.Code.ToUpper() == trimmedCode);

        if (existing != null)
        {
            existing.Name = dto.Name.Trim();
            existing.Category = string.IsNullOrWhiteSpace(dto.Category) ? "Academic" : dto.Category.Trim();
            existing.Frequency = string.IsNullOrWhiteSpace(dto.Frequency) ? "Monthly" : dto.Frequency.Trim();
            existing.Description = dto.Description?.Trim();
            existing.SortOrder = dto.SortOrder;
            existing.IsActive = dto.IsActive;
            existing.IsDefault = dto.IsDefault;
            existing.ApplicableTo = string.IsNullOrWhiteSpace(dto.ApplicableTo) ? "Both" : dto.ApplicableTo.Trim();
            await _dbContext.SaveChangesAsync();

            return Ok(new FeeHeadDto(
                existing.Id,
                existing.Name,
                existing.Code,
                existing.Category,
                existing.Frequency,
                existing.Description,
                existing.IsActive,
                existing.IsDefault,
                existing.SortOrder,
                existing.ApplicableTo
            ));
        }

        var newHead = new FeeHead
        {
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId,
            Name = dto.Name.Trim(),
            Code = trimmedCode,
            Category = string.IsNullOrWhiteSpace(dto.Category) ? "Academic" : dto.Category.Trim(),
            Frequency = string.IsNullOrWhiteSpace(dto.Frequency) ? "Monthly" : dto.Frequency.Trim(),
            Description = dto.Description?.Trim(),
            IsActive = dto.IsActive,
            IsDefault = dto.IsDefault,
            SortOrder = dto.SortOrder,
            ApplicableTo = string.IsNullOrWhiteSpace(dto.ApplicableTo) ? "Both" : dto.ApplicableTo.Trim()
        };

        _dbContext.FeeHeads.Add(newHead);
        await _dbContext.SaveChangesAsync();

        return Ok(new FeeHeadDto(
            newHead.Id,
            newHead.Name,
            newHead.Code,
            newHead.Category,
            newHead.Frequency,
            newHead.Description,
            newHead.IsActive,
            newHead.IsDefault,
            newHead.SortOrder,
            newHead.ApplicableTo
        ));
    }

    [HttpPut("heads/{id:guid}")]
    public async Task<ActionResult<FeeHeadDto>> UpdateFeeHead(Guid id, [FromBody] UpdateFeeHeadDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fee-heads", MenuPermissionOperation.Edit))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name) || string.IsNullOrWhiteSpace(dto.Code))
            return BadRequest("Name and Code are required.");

        var head = await _dbContext.FeeHeads.FindAsync(id);
        if (head == null) return NotFound("Fee head not found.");

        var trimmedCode = dto.Code.Trim().ToUpper();
        var duplicate = await _dbContext.FeeHeads
            .AnyAsync(h => h.Id != id && h.Code.ToUpper() == trimmedCode);
        if (duplicate)
            return BadRequest($"A fee head with code '{trimmedCode}' already exists.");

        head.Name = dto.Name.Trim();
        head.Code = trimmedCode;
        head.Category = string.IsNullOrWhiteSpace(dto.Category) ? "Academic" : dto.Category.Trim();
        head.Frequency = string.IsNullOrWhiteSpace(dto.Frequency) ? "Monthly" : dto.Frequency.Trim();
        head.Description = dto.Description?.Trim();
        head.IsActive = dto.IsActive;
        head.IsDefault = dto.IsDefault;
        head.SortOrder = dto.SortOrder;
        head.ApplicableTo = string.IsNullOrWhiteSpace(dto.ApplicableTo) ? "Both" : dto.ApplicableTo.Trim();

        await _dbContext.SaveChangesAsync();

        return Ok(new FeeHeadDto(
            head.Id,
            head.Name,
            head.Code,
            head.Category,
            head.Frequency,
            head.Description,
            head.IsActive,
            head.IsDefault,
            head.SortOrder,
            head.ApplicableTo
        ));
    }

    [HttpPatch("heads/{id:guid}/toggle-status")]
    public async Task<ActionResult> ToggleFeeHeadStatus(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fee-heads", MenuPermissionOperation.Edit))
            return Forbid();

        var head = await _dbContext.FeeHeads.FindAsync(id);
        if (head == null) return NotFound("Fee head not found.");

        head.IsActive = !head.IsActive;
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = $"Fee head '{head.Name}' is now {(head.IsActive ? "Active" : "Inactive")}.", isActive = head.IsActive });
    }

    [HttpDelete("heads/{id:guid}")]
    public async Task<ActionResult> DeleteFeeHead(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fee-heads", MenuPermissionOperation.Delete))
            return Forbid();

        var head = await _dbContext.FeeHeads.FindAsync(id);
        if (head == null) return NotFound("Fee head not found.");

        // Check if head is referenced by class structures or fee invoice items
        var inStructures = await _dbContext.ClassFeeStructures.AnyAsync(s => s.FeeHeadId == id);
        var inInvoices = await _dbContext.FeeInvoiceItems.AnyAsync(i => i.FeeHeadId == id);

        if (inStructures || inInvoices)
        {
            // Soft-deactivate if in use
            head.IsActive = false;
            await _dbContext.SaveChangesAsync();
            return Ok(new { 
                message = "Fee head is referenced by fee structures or student invoices. It has been deactivated instead of permanently deleted to preserve financial audit trail.",
                deactivated = true 
            });
        }

        _dbContext.FeeHeads.Remove(head);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Fee head deleted permanently.", deactivated = false });
    }

    // ─── Class / Batch Fee Structure Matrix Endpoints ───────────────────────

    [HttpGet("structures")]
    public async Task<ActionResult<IEnumerable<ClassFeeStructureItemDto>>> GetClassFeeStructures(
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? batchId = null)
    {
        var query = _dbContext.ClassFeeStructures
            .AsNoTracking()
            .Include(s => s.FeeHead)
            .Include(s => s.Class)
            .Include(s => s.Batch)
            .AsQueryable();

        if (classId.HasValue && classId.Value != Guid.Empty)
            query = query.Where(s => s.ClassId == classId.Value);

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(s => s.BatchId == batchId.Value);

        var list = await query
            .OrderBy(s => s.FeeHead != null ? s.FeeHead.SortOrder : 0)
            .Select(s => new ClassFeeStructureItemDto(
                s.Id,
                s.ClassId,
                s.Class != null ? s.Class.Name : null,
                s.BatchId,
                s.Batch != null ? s.Batch.Name : null,
                s.FeeHeadId,
                s.FeeHead != null ? s.FeeHead.Name : "N/A",
                s.FeeHead != null ? s.FeeHead.Code : "N/A",
                s.FeeHead != null ? s.FeeHead.Category : "Academic",
                s.FeeHead != null ? s.FeeHead.Frequency : "Monthly",
                s.Amount,
                s.ApplicableMonth,
                s.IsActive,
                s.FeeHead != null ? (s.FeeHead.ApplicableTo ?? "Both") : "Both"
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost("structures")]
    public async Task<ActionResult> SaveClassFeeStructures([FromBody] SaveClassFeeStructureBatchDto dto)
    {
        if (!await _menuPermissions.HasAnyPermissionAsync(
                "/fee-heads",
                operations: [MenuPermissionOperation.Create, MenuPermissionOperation.Edit]))
            return Forbid();

        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest("No fee structure items provided.");

        foreach (var item in dto.Items)
        {
            var effectiveAmount = item.IsActive ? item.Amount : 0m;

            if (item.Id.HasValue && item.Id.Value != Guid.Empty)
            {
                var existing = await _dbContext.ClassFeeStructures.FindAsync(item.Id.Value);
                if (existing != null)
                {
                    existing.Amount = effectiveAmount;
                    existing.ApplicableMonth = item.ApplicableMonth;
                    existing.IsActive = item.IsActive;
                    continue;
                }
            }

            var duplicate = await _dbContext.ClassFeeStructures
                .FirstOrDefaultAsync(s => s.FeeHeadId == item.FeeHeadId &&
                    ((dto.ClassId.HasValue && s.ClassId == dto.ClassId.Value) ||
                     (dto.BatchId.HasValue && s.BatchId == dto.BatchId.Value)));

            if (duplicate != null)
            {
                duplicate.Amount = effectiveAmount;
                duplicate.ApplicableMonth = item.ApplicableMonth;
                duplicate.IsActive = item.IsActive;
            }
            else
            {
                var newStructure = new ClassFeeStructure
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = _currentUser.BranchId,
                    ClassId = dto.ClassId,
                    BatchId = dto.BatchId,
                    FeeHeadId = item.FeeHeadId,
                    Amount = effectiveAmount,
                    ApplicableMonth = item.ApplicableMonth,
                    IsActive = item.IsActive
                };
                _dbContext.ClassFeeStructures.Add(newStructure);
            }
        }

        // Bidirectional sync: If saving structure for a coaching batch, update Batch.StandardMonthlyFee
        if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
        {
            var targetBatch = await _dbContext.Batches.FirstOrDefaultAsync(b => b.Id == dto.BatchId.Value && b.TenantId == _currentUser.TenantId);
            if (targetBatch != null)
            {
                var coachingHeads = await _dbContext.FeeHeads
                    .AsNoTracking()
                    .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive &&
                                (h.Code == "COACH" || h.Code == "COACHING" || h.Code == "TUI-FEE" || h.Code == "TUI" || h.ApplicableTo == "Coaching"))
                    .Select(h => h.Id)
                    .ToListAsync();

                var coachItem = dto.Items.FirstOrDefault(i => coachingHeads.Contains(i.FeeHeadId) && i.IsActive);
                if (coachItem != null)
                {
                    targetBatch.StandardMonthlyFee = coachItem.Amount;
                }
                else
                {
                    var anyMonthly = dto.Items.FirstOrDefault(i => i.IsActive && i.Amount > 0 && i.ApplicableMonth == null);
                    if (anyMonthly != null)
                    {
                        targetBatch.StandardMonthlyFee = anyMonthly.Amount;
                    }
                }
            }
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Class fee structures saved successfully." });
    }

    // =========================================================================
    // DYNAMIC BHARAT UPI QR & ONLINE FEE COLLECTION ENDPOINTS
    // =========================================================================

    private async Task<FeeInvoice?> ResolveAnchorInvoiceAsync(Guid id)
    {
        IQueryable<FeeInvoice> BaseQuery() => _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(i => i.Branch)
            .Include(i => i.Student)
                .ThenInclude(s => s!.Branch)
            .Include(i => i.Student)
                .ThenInclude(s => s!.Class)
            .Include(i => i.Student)
                .ThenInclude(s => s!.Section)
            .Include(i => i.Student)
                .ThenInclude(s => s!.Batch);

        var invoice = await BaseQuery().FirstOrDefaultAsync(i => i.Id == id);
        if (invoice != null) return invoice;

        // Fallback 1: If the link passed a StudentId, resolve their latest active/unpaid invoice
        invoice = await BaseQuery()
            .Where(i => i.StudentId == id && i.Status != InvoiceStatus.Cancelled)
            .OrderByDescending(i => i.TotalAmount > i.PaidAmount)
            .ThenByDescending(i => i.CreatedAt)
            .FirstOrDefaultAsync();
        if (invoice != null) return invoice;

        // Fallback 2: If the link passed a FeePayment.Id, resolve its Invoice
        var paymentInvId = await _dbContext.FeePayments
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => (Guid?)p.InvoiceId)
            .FirstOrDefaultAsync();
        if (paymentInvId.HasValue)
        {
            return await BaseQuery().FirstOrDefaultAsync(i => i.Id == paymentInvId.Value);
        }

        return null;
    }

    private static string NormalizeLast10PhoneDigits(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;
        var digits = new string(phone.Where(char.IsDigit).ToArray());
        return digits.Length >= 10 ? digits[^10..] : digits;
    }

    private async Task<List<Student>> ResolvePublicFamilyStudentsAsync(Student primaryStudent, Guid tenantId)
    {
        var list = new List<Student> { primaryStudent };
        var normPhone = NormalizeLast10PhoneDigits(primaryStudent.ParentWhatsAppPhone);
        if (normPhone.Length != 10) return list;

        var candidates = await _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.TenantId == tenantId && s.Id != primaryStudent.Id && s.IsActive)
            .ToListAsync();

        foreach (var cand in candidates)
        {
            if (NormalizeLast10PhoneDigits(cand.ParentWhatsAppPhone) == normPhone)
            {
                list.Add(cand);
            }
        }
        return list;
    }

    [AllowAnonymous]
    [HttpGet("invoices/{invoiceId}/upi-intent")]
    public async Task<ActionResult<UpiIntentResponseDto>> GetInvoiceUpiIntent(Guid invoiceId, [FromQuery] bool family = false)
    {
        var invoice = await ResolveAnchorInvoiceAsync(invoiceId);

        if (invoice == null)
            return NotFound(new { message = "This payment link is no longer valid because the invoice was removed or replaced." });
        if (invoice.Status == InvoiceStatus.Cancelled)
            return BadRequest(new { message = "This invoice has been cancelled." });

        var tenant = await _dbContext.Tenants.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(t => t.Id == invoice.TenantId);
        var branch = invoice.Branch ?? invoice.Student?.Branch;

        string payeeUpiId = !string.IsNullOrWhiteSpace(branch?.UpiId)
            ? branch.UpiId.Trim()
            : (!string.IsNullOrWhiteSpace(tenant?.UpiId) ? tenant.UpiId.Trim() : "imserp.fees@sbi");

        string payeeName = !string.IsNullOrWhiteSpace(branch?.UpiMerchantName)
            ? branch.UpiMerchantName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant?.UpiMerchantName) ? tenant.UpiMerchantName.Trim() : (tenant?.Name ?? "Institute Management ERP"));

        string? merchantCode = tenant?.UpiMerchantCode ?? "8211";

        // --- Consolidated: sum ALL unpaid invoices for this student (or all siblings when family=true) ---
        var studentId = invoice.StudentId;
        var tenantId = invoice.TenantId;
        var targetStudentIds = new List<Guid> { studentId };
        var familyStudents = new List<Student>();
        if (family && invoice.Student != null)
        {
            familyStudents = await ResolvePublicFamilyStudentsAsync(invoice.Student, tenantId);
            targetStudentIds = familyStudents.Select(s => s.Id).Distinct().ToList();
        }

        var allUnpaid = await _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(i => targetStudentIds.Contains(i.StudentId)
                     && i.TenantId == tenantId
                     && i.Status != InvoiceStatus.Cancelled
                     && i.TotalAmount > i.PaidAmount)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        var activeDueStudentIds = allUnpaid.Select(i => i.StudentId).Distinct().ToHashSet();
        var activeFamilyStudents = familyStudents.Where(s => activeDueStudentIds.Contains(s.Id)).ToList();
        bool isCombinedFamily = family && activeFamilyStudents.Count > 1;

        decimal consolidatedTotal   = allUnpaid.Sum(i => i.TotalAmount);
        decimal consolidatedPaid    = allUnpaid.Sum(i => i.PaidAmount);
        decimal dueAmount           = consolidatedTotal - consolidatedPaid;
        if (dueAmount < 0) dueAmount = 0;

        string studentName = isCombinedFamily
            ? string.Join(" + ", activeFamilyStudents.Select(s => s.StudentName))
            : (invoice.Student?.StudentName ?? "Student");
        string? classNameDisplay = isCombinedFamily
            ? $"{activeFamilyStudents.Count} Siblings Combined"
            : (invoice.Student?.Class?.Name ?? invoice.ClassName);

        string formattedAmount = dueAmount.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
        string encodedPayee = Uri.EscapeDataString(payeeName);
        string invoiceRef = isCombinedFamily
            ? $"FAMILY-{studentId.ToString()[..8].ToUpper()}"
            : (allUnpaid.Count == 1 ? invoice.InvoiceNumber : $"CONSOLIDATED-{studentId.ToString()[..8].ToUpper()}");
        string transactionNote = Uri.EscapeDataString(isCombinedFamily ? $"Family Fees {studentName}" : $"Fees Due {studentName}");

        // NPCI Standard Bharat UPI Intent URI
        string upiIntentUri = $"upi://pay?pa={payeeUpiId}&pn={encodedPayee}&am={formattedAmount}&cu=INR&tn={transactionNote}&tr={invoiceRef}&mc={merchantCode}";

        // Specific App Deep Links for instant 1-tap mobile opening
        string gpayUri = $"gpay://upi/pay?pa={payeeUpiId}&pn={encodedPayee}&am={formattedAmount}&cu=INR&tn={transactionNote}&tr={invoiceRef}";
        string phonepeUri = $"phonepe://pay?pa={payeeUpiId}&pn={encodedPayee}&am={formattedAmount}&cu=INR&tn={transactionNote}&tr={invoiceRef}";
        string paytmUri = $"paytmmp://pay?pa={payeeUpiId}&pn={encodedPayee}&am={formattedAmount}&cu=INR&tn={transactionNote}&tr={invoiceRef}";
        string bhimUri = $"bhim://pay?pa={payeeUpiId}&pn={encodedPayee}&am={formattedAmount}&cu=INR&tn={transactionNote}&tr={invoiceRef}";

        var dto = new UpiIntentResponseDto(
            invoice.Id,
            allUnpaid.Count > 1 ? string.Join(", ", allUnpaid.Select(i => i.InvoiceNumber)) : invoice.InvoiceNumber,
            invoice.StudentId,
            studentName,
            invoice.Student?.SchoolRollNumber ?? invoice.Student?.RollNumber,
            classNameDisplay,
            isCombinedFamily ? null : (invoice.Student?.Section?.Name ?? invoice.SectionName),
            isCombinedFamily ? null : invoice.Student?.Batch?.Name,
            consolidatedTotal,
            consolidatedPaid,
            dueAmount,
            payeeUpiId,
            payeeName,
            merchantCode,
            upiIntentUri,
            gpayUri,
            phonepeUri,
            paytmUri,
            bhimUri,
            branch?.Name,
            tenant?.Name ?? "Institute Management ERP",
            tenant?.ProfilePhoto
        );

        return Ok(dto);
    }

    [AllowAnonymous]
    [HttpGet("invoices/{invoiceId}/public-due-slip")]
    public async Task<ActionResult<PublicInvoiceDueSlipDto>> GetInvoicePublicDueSlip(Guid invoiceId, [FromQuery] bool family = false)
    {
        // Load the anchor invoice (used to identify student + tenant)
        var invoice = await ResolveAnchorInvoiceAsync(invoiceId);

        if (invoice == null)
            return NotFound(new { message = "This payment link is no longer valid because the invoice was removed or replaced." });
        if (invoice.Status == InvoiceStatus.Cancelled)
            return BadRequest(new { message = "This invoice has been cancelled." });

        var tenant = await _dbContext.Tenants.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(t => t.Id == invoice.TenantId);
        var branch = invoice.Branch ?? invoice.Student?.Branch;

        // --- Consolidated: ALL unpaid invoices for this student (or all active siblings when family=true) ---
        var studentId = invoice.StudentId;
        var tenantId  = invoice.TenantId;

        var familyStudents = new List<Student>();
        var targetStudentIds = new List<Guid> { studentId };
        if (family && invoice.Student != null)
        {
            familyStudents = await ResolvePublicFamilyStudentsAsync(invoice.Student, tenantId);
            targetStudentIds = familyStudents.Select(s => s.Id).Distinct().ToList();
        }

        // Load ALL non-cancelled invoices for target students (needed both for unpaid items & full session Total Billed / Total Paid)
        var allNonCancelled = await _dbContext.FeeInvoices
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(i => i.Items)
            .Where(i => targetStudentIds.Contains(i.StudentId)
                     && i.TenantId == tenantId
                     && i.Status != InvoiceStatus.Cancelled)
            .OrderBy(i => i.DueDate)
            .ToListAsync();

        var allUnpaid = allNonCancelled
            .Where(i => i.TotalAmount > i.PaidAmount)
            .ToList();

        // If no unpaid invoices found fall back to the anchor invoice alone
        if (allUnpaid.Count == 0) allUnpaid = new List<FeeInvoice> { invoice };

        var familyMemberDtos = new List<PublicFamilyMemberDueDto>();
        if (family && familyStudents.Count > 1)
        {
            foreach (var stu in familyStudents)
            {
                var stuAll = allNonCancelled.Where(i => i.StudentId == stu.Id).ToList();
                var stuUnpaid = allUnpaid.Where(i => i.StudentId == stu.Id).ToList();
                var stuDue = Math.Max(0m, stuUnpaid.Sum(i => i.TotalAmount - i.PaidAmount));
                if (stuDue <= 0) continue;

                var stuCharged = stuAll.Sum(i => i.TotalAmount);
                var stuPaid = stuAll.Sum(i => i.PaidAmount);
                var stuClass = stu.Class != null
                    ? (stu.Section != null ? $"{stu.Class.Name}-{stu.Section.Name}" : stu.Class.Name)
                    : (stu.Batch?.Name ?? "General");
                var stuRoll = stu.SchoolRollNumber ?? stu.RollNumber ?? "N/A";
                var stuItems = stuUnpaid
                    .SelectMany(inv => inv.Items.Select(it => new FeeInvoiceItemDto(
                        it.Id,
                        it.InvoiceId,
                        it.FeeHeadId,
                        $"[{inv.Title}] {it.HeadName}",
                        it.Amount,
                        it.PaidAmount,
                        it.Description,
                        inv.DueDate.ToString("dd-MMM-yyyy")
                    )))
                    .ToList();

                familyMemberDtos.Add(new PublicFamilyMemberDueDto(
                    stu.Id,
                    stu.StudentName,
                    stuClass,
                    stuRoll,
                    stuCharged,
                    stuPaid,
                    stuDue,
                    stuUnpaid.Count,
                    stuItems
                ));
            }
        }

        bool isCombinedFamily = familyMemberDtos.Count > 1;

        decimal consolidatedTotal = isCombinedFamily
            ? familyMemberDtos.Sum(m => m.TotalCharged)
            : allUnpaid.Sum(i => i.TotalAmount);
        decimal consolidatedPaid  = isCombinedFamily
            ? familyMemberDtos.Sum(m => m.TotalPaid)
            : allUnpaid.Sum(i => i.PaidAmount);
        decimal dueAmount         = isCombinedFamily
            ? familyMemberDtos.Sum(m => m.NetDue)
            : Math.Max(0m, allUnpaid.Sum(i => i.TotalAmount - i.PaidAmount));

        // Flatten all fee items from all unpaid invoices (preserving each invoice's exact DueDate in TargetMonthKey)
        var items = allUnpaid
            .SelectMany(inv => inv.Items.Select(it => new FeeInvoiceItemDto(
                it.Id,
                it.InvoiceId,
                it.FeeHeadId,
                // Prefix item with invoice title when multiple invoices
                allUnpaid.Count > 1 ? $"[{inv.Title}] {it.HeadName}" : it.HeadName,
                it.Amount,
                it.PaidAmount,
                it.Description,
                inv.DueDate.ToString("dd-MMM-yyyy")
            )))
            .ToList();

        string payeeUpiId = !string.IsNullOrWhiteSpace(branch?.UpiId)
            ? branch.UpiId.Trim()
            : (!string.IsNullOrWhiteSpace(tenant?.UpiId) ? tenant.UpiId.Trim() : "imserp.fees@sbi");

        string payeeName = !string.IsNullOrWhiteSpace(branch?.UpiMerchantName)
            ? branch.UpiMerchantName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant?.UpiMerchantName) ? tenant.UpiMerchantName.Trim() : (tenant?.Name ?? "Institute Management ERP"));

        string? merchantCode = tenant?.UpiMerchantCode ?? "8211";

        string studentName = isCombinedFamily
            ? string.Join(" + ", familyMemberDtos.Select(m => m.StudentName))
            : (invoice.Student?.StudentName ?? "Student");
        string formattedAmount = dueAmount.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
        string encodedPayee = Uri.EscapeDataString(payeeName);
        string invoiceRef = isCombinedFamily
            ? $"FAM-{studentId.ToString()[..8].ToUpper()}"
            : (allUnpaid.Count == 1
                ? allUnpaid[0].InvoiceNumber
                : $"CONS-{studentId.ToString()[..8].ToUpper()}");
        string transactionNote = Uri.EscapeDataString(isCombinedFamily ? $"Family Fees {studentName}" : $"Fees Due {studentName}");

        string upiIntentUri = $"upi://pay?pa={payeeUpiId}&pn={encodedPayee}&am={formattedAmount}&cu=INR&tn={transactionNote}&tr={invoiceRef}&mc={merchantCode}";

        // Notice number based on oldest unpaid invoice
        var oldest = allUnpaid.First();
        var shortHash = Math.Abs(oldest.Id.GetHashCode()) % 9000 + 1000;
        string noticeNumber = $"DUE-{oldest.DueDate:yyyyMM}-{shortHash}";

        // Combined invoice numbers label
        string invoiceNumbers = allUnpaid.Count == 1
            ? allUnpaid[0].InvoiceNumber
            : string.Join(", ", allUnpaid.Select(i => i.InvoiceNumber));

        // Title: use consolidated label if multiple invoices
        string title = isCombinedFamily
            ? $"Combined Family Fee Demand ({familyMemberDtos.Count} Siblings • {allUnpaid.Count} Unpaid Invoices)"
            : (allUnpaid.Count == 1
                ? oldest.Title
                : $"Consolidated Fee Due ({allUnpaid.Count} Unpaid Invoices)");

        string cashierName = !string.IsNullOrWhiteSpace(tenant?.Name) ? tenant.Name : "Accounts Department";

        var autoSettings = await _dbContext.AutomationSettings
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == invoice.TenantId);

        string? noteEn = (autoSettings?.ShowFooterNoteOnDueSlip ?? true) ? autoSettings?.ReceiptFooterNoteEnglish : null;
        string? noteHi = (autoSettings?.ShowFooterNoteOnDueSlip ?? true) ? autoSettings?.ReceiptFooterNoteHindi : null;

        var dto = new PublicInvoiceDueSlipDto(
            invoice.Id,
            invoiceNumbers,
            noticeNumber,
            DateTime.UtcNow,
            invoice.StudentId,
            studentName,
            invoice.Student?.SchoolRollNumber ?? invoice.Student?.RollNumber,
            isCombinedFamily ? $"{familyMemberDtos.Count} Siblings Combined" : (invoice.Student?.Class?.Name ?? invoice.ClassName),
            isCombinedFamily ? null : (invoice.Student?.Section?.Name ?? invoice.SectionName),
            isCombinedFamily ? null : invoice.Student?.Batch?.Name,
            invoice.Student?.ParentName,
            invoice.Student?.ParentWhatsAppPhone,
            branch?.Name,
            tenant?.Name ?? "Institute Management ERP",
            tenant?.ProfilePhoto,
            tenant?.OfficialSeal,
            tenant?.DigitalSignature,
            cashierName,
            payeeUpiId,
            payeeName,
            consolidatedTotal,
            consolidatedPaid,
            dueAmount,
            oldest.DueDate,
            title,
            items,
            upiIntentUri,
            allUnpaid.Count,
            noteEn,
            noteHi,
            invoice.Student != null && invoice.Student.IsCoachingStudent && !invoice.Student.IsSchoolStudent && invoice.Student.CoachingJoiningDate.HasValue
                ? invoice.Student.CoachingJoiningDate.Value
                : invoice.Student?.JoiningDate,
            invoice.Student?.AdmissionNumber,
            isCombinedFamily,
            isCombinedFamily ? familyMemberDtos : null
        );

        return Ok(dto);
    }

    [HttpPost("invoices/{invoiceId}/upi-collect")]
    public async Task<ActionResult<FeePaymentReceiptDto>> CollectInvoiceUpiPayment(
        Guid invoiceId,
        [FromBody] CollectUpiPaymentRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
        {
            var canSelfPay = await _menuPermissions.HasAnyPermissionAsync(
                "/my-fees",
                operations: [MenuPermissionOperation.Create, MenuPermissionOperation.View]);
            if (!canSelfPay) return Forbid();

            var invStudentId = await _dbContext.FeeInvoices.AsNoTracking()
                .Where(i => i.Id == invoiceId)
                .Select(i => (Guid?)i.StudentId)
                .FirstOrDefaultAsync();
            if (!invStudentId.HasValue || !await IsOwnStudentRecordAsync(invStudentId.Value))
                return Forbid();
        }

        if (dto == null || dto.Amount <= 0)
            return BadRequest(new { message = "Payment amount must be greater than zero." });

        if (string.IsNullOrWhiteSpace(dto.UpiRrn) || dto.UpiRrn.Trim().Length < 6)
            return BadRequest(new { message = "A valid 12-digit UPI Reference Number / UTR is required." });

        string cleanUtr = dto.UpiRrn.Trim();

        var isDuplicateUtr = await _dbContext.FeePayments
            .AnyAsync(p => (p.UpiRrn == cleanUtr || p.TransactionRef == cleanUtr) && p.OnlinePaymentStatus == "Completed");

        if (isDuplicateUtr)
        {
            return Conflict(new { message = $"Payment with UPI Reference ID / UTR '{cleanUtr}' has already been processed and verified. Please check payment history." });
        }

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<ActionResult<FeePaymentReceiptDto>>(async () =>
        {
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var invoice = await _dbContext.FeeInvoices
                .Include(i => i.Items)
                .Include(i => i.Branch)
                .Include(i => i.Student)
                    .ThenInclude(s => s!.Branch)
                .Include(i => i.Student)
                    .ThenInclude(s => s!.Class)
                .Include(i => i.Student)
                    .ThenInclude(s => s!.Section)
                .Include(i => i.Student)
                    .ThenInclude(s => s!.Batch)
                .FirstOrDefaultAsync(i => i.Id == invoiceId);

            if (invoice == null) return NotFound(new { message = "Invoice not found." });
            if (invoice.Status == InvoiceStatus.Cancelled)
                return BadRequest(new { message = "This invoice has been cancelled and cannot accept payments." });

            decimal currentDue = invoice.TotalAmount - invoice.PaidAmount;
            if (currentDue <= 0)
                return BadRequest(new { message = "This invoice is already fully paid." });

            decimal payAmount = Math.Min(dto.Amount, currentDue);
            var receiptNo = "REC-" + DateTime.UtcNow.ToString("yyyyMMddHHmmss");

            invoice.PaidAmount += payAmount;
            invoice.Status = invoice.PaidAmount >= invoice.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

            decimal itemRemaining = payAmount;
            if (invoice.Items != null && invoice.Items.Count > 0)
            {
                foreach (var it in invoice.Items)
                {
                    if (itemRemaining <= 0) break;
                    decimal itDue = it.Amount - it.PaidAmount;
                    if (itDue <= 0) continue;
                    decimal itAlloc = Math.Min(itemRemaining, itDue);
                    it.PaidAmount += itAlloc;
                    itemRemaining -= itAlloc;
                }
            }

            var student = invoice.Student;
            var payment = new FeePayment
            {
                TenantId = invoice.TenantId,
                BranchId = invoice.BranchId ?? student?.BranchId,
                InvoiceId = invoice.Id,
                ReceiptNumber = receiptNo,
                AmountPaid = payAmount,
                Mode = PaymentMode.UPI,
                TransactionRef = cleanUtr,
                UpiRrn = cleanUtr,
                PayerVpa = dto.PayerVpa?.Trim(),
                PayerName = dto.PayerName?.Trim() ?? student?.ParentName ?? student?.StudentName,
                PayerPhone = dto.PayerPhone?.Trim() ?? student?.ParentWhatsAppPhone,
                OnlinePaymentStatus = "Completed",
                VerifiedBy = User.Identity?.Name ?? "UPI-SelfService",
                VerifiedAt = DateTime.UtcNow,
                PaymentDate = DateTime.UtcNow,
                Remarks = !string.IsNullOrWhiteSpace(dto.Remarks)
                    ? dto.Remarks.Trim()
                    : $"Online Dynamic UPI Settlement (UTR: {cleanUtr})"
            };

            _dbContext.FeePayments.Add(payment);

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == invoice.TenantId);
            var branch = invoice.Branch ?? student?.Branch;

            decimal totalRemainingDue = student != null
                ? await _dbContext.FeeInvoices
                    .Where(i => i.StudentId == student.Id && i.Status != InvoiceStatus.Cancelled)
                    .SumAsync(i => i.TotalAmount - i.PaidAmount)
                : 0m;

            var lineItems = new List<FeeReceiptLineItemDto>();
            if (invoice.Items != null && invoice.Items.Count > 0)
            {
                foreach (var it in invoice.Items)
                {
                    lineItems.Add(new FeeReceiptLineItemDto(
                        lineItems.Count + 1,
                        it.HeadName,
                        "Online UPI Fee Settlement",
                        invoice.InvoiceNumber,
                        it.Amount
                    ));
                }
            }
            else
            {
                lineItems.Add(new FeeReceiptLineItemDto(
                    1,
                    invoice.Title,
                    "Online UPI Fee Settlement",
                    invoice.InvoiceNumber,
                    payAmount
                ));
            }

            var receiptDto = new FeePaymentReceiptDto(
                payment.Id,
                receiptNo,
                student?.StudentName ?? "Student",
                student?.SchoolRollNumber ?? student?.RollNumber ?? "N/A",
                student?.Batch?.Name ?? "General",
                student?.ParentName ?? "Parent/Guardian",
                student?.ParentWhatsAppPhone ?? "",
                invoice.InvoiceNumber,
                payAmount,
                totalRemainingDue,
                payment.PaymentDate,
                PaymentMode.UPI,
                cleanUtr,
                payment.Remarks,
                payAmount,
                0m,
                null,
                0m,
                lineItems,
                null,
                branch?.Name,
                student?.Class?.Name ?? invoice.ClassName,
                student?.Section?.Name ?? invoice.SectionName,
                tenant?.Name ?? "Institute Management ERP",
                tenant?.ProfilePhoto,
                tenant?.ContactPhone,
                tenant?.Address,
                student?.Id ?? invoice.StudentId,
                invoice.Id,
                null,
                null,
                0m,
                null,
                tenant?.OfficialSeal,
                tenant?.DigitalSignature,
                AdmissionDate: student?.JoiningDate,
                AdmissionNumber: student?.AdmissionNumber
            );

            var targetWhatsApp = !string.IsNullOrWhiteSpace(dto.PayerPhone)
                ? dto.PayerPhone.Trim()
                : student?.ParentWhatsAppPhone;

            if (dto.SendWhatsAppReceipt && !string.IsNullOrWhiteSpace(targetWhatsApp))
            {
                try
                {
                    var receiptUrl = await BuildTenantReceiptUrlAsync(invoice.TenantId, receiptNo);
                    await _whatsAppService.SendFeeReceiptAsync(
                        invoice.TenantId,
                        targetWhatsApp,
                        student?.StudentName ?? "Student",
                        receiptNo,
                        payAmount,
                        totalRemainingDue,
                        receiptUrl
                    );
                }
                catch { }
            }

            return Ok(receiptDto);
        });
    }

    [HttpPost("student/{studentId}/upi-collect-fifo")]
    public async Task<ActionResult<FeePaymentReceiptDto>> CollectStudentFifoUpiPayment(
        Guid studentId,
        [FromBody] CollectStudentFifoUpiPaymentRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
        {
            var canSelfPay = await _menuPermissions.HasAnyPermissionAsync(
                "/my-fees",
                operations: [MenuPermissionOperation.Create, MenuPermissionOperation.View]);
            if (!canSelfPay || !await IsOwnStudentRecordAsync(studentId))
                return Forbid();
        }

        if (dto == null || dto.Amount <= 0)
            return BadRequest(new { message = "Payment amount must be greater than zero." });

        if (string.IsNullOrWhiteSpace(dto.UpiRrn) || dto.UpiRrn.Trim().Length < 6)
            return BadRequest(new { message = "A valid 12-digit UPI Reference Number / UTR is required." });

        string cleanUtr = dto.UpiRrn.Trim();

        var isDuplicateUtr = await _dbContext.FeePayments
            .AnyAsync(p => (p.UpiRrn == cleanUtr || p.TransactionRef == cleanUtr) && p.OnlinePaymentStatus == "Completed");

        if (isDuplicateUtr)
        {
            return Conflict(new { message = $"Payment with UPI Reference ID / UTR '{cleanUtr}' has already been processed and verified." });
        }

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<ActionResult<FeePaymentReceiptDto>>(async () =>
        {
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var student = await _dbContext.Students
                .Include(s => s.Branch)
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .FirstOrDefaultAsync(s => s.Id == studentId);

            if (student == null) return NotFound(new { message = "Student not found." });

            var unpaidInvoices = await _dbContext.FeeInvoices
                .Include(i => i.Items)
                .Where(i => i.StudentId == studentId && i.Status != InvoiceStatus.Paid && i.Status != InvoiceStatus.Cancelled)
                .OrderBy(i => i.DueDate)
                .ToListAsync();

            decimal totalAmountPaid = dto.Amount;
            decimal finePaidNow = 0;
            string? libraryFineParticulars = null;
            var selectedCirculations = new List<LibraryCirculation>();

            if (dto.IncludeLibraryFine)
            {
                var pendingLibCirculations = await _dbContext.LibraryCirculations
                    .Include(c => c.BookCopy).ThenInclude(bc => bc!.Book)
                    .Where(c => c.StudentId == studentId && (c.FineStatus == "Pending" && c.FineAmount > 0))
                    .OrderBy(c => c.DueDate)
                    .ToListAsync();

                decimal totalFines = pendingLibCirculations.Sum(c => c.FineAmount);
                if (totalFines > 0)
                {
                    finePaidNow = Math.Min(totalAmountPaid, totalFines);
                    selectedCirculations = pendingLibCirculations;
                    libraryFineParticulars = $"Library Fines Paid (₹{finePaidNow:N2})";
                }
            }

            decimal tuitionToAllocate = totalAmountPaid - finePaidNow;
            if (unpaidInvoices.Count == 0 && finePaidNow == 0)
            {
                return BadRequest(new { message = "This student has zero outstanding due fees or fines." });
            }

            var receiptNo = "REC-" + DateTime.UtcNow.ToString("yyyyMMddHHmmss");
            decimal tuitionAllocatedTotal = 0;
            var allocatedInvoicesList = new List<(FeeInvoice Invoice, decimal AllocatedAmount)>();
            FeePayment? lastPayment = null;

            if (tuitionToAllocate > 0 && unpaidInvoices.Count > 0)
            {
                decimal remainingTuition = tuitionToAllocate;
                foreach (var inv in unpaidInvoices)
                {
                    if (remainingTuition <= 0) break;
                    decimal invoiceDue = inv.TotalAmount - inv.PaidAmount;
                    decimal allocateForThisInv = Math.Min(remainingTuition, invoiceDue);
                    if (allocateForThisInv <= 0) continue;

                    inv.PaidAmount += allocateForThisInv;
                    tuitionAllocatedTotal += allocateForThisInv;
                    inv.Status = inv.PaidAmount >= inv.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

                    decimal itemRemaining = allocateForThisInv;
                    if (inv.Items != null && inv.Items.Count > 0)
                    {
                        foreach (var it in inv.Items)
                        {
                            if (itemRemaining <= 0) break;
                            decimal itDue = it.Amount - it.PaidAmount;
                            if (itDue <= 0) continue;
                            decimal itAlloc = Math.Min(itemRemaining, itDue);
                            it.PaidAmount += itAlloc;
                            itemRemaining -= itAlloc;
                        }
                    }

                    remainingTuition -= allocateForThisInv;
                    allocatedInvoicesList.Add((inv, allocateForThisInv));

                    var payment = new FeePayment
                    {
                        TenantId = student.TenantId,
                        BranchId = inv.BranchId ?? student.BranchId,
                        InvoiceId = inv.Id,
                        ReceiptNumber = receiptNo,
                        AmountPaid = allocateForThisInv,
                        Mode = PaymentMode.UPI,
                        TransactionRef = cleanUtr,
                        UpiRrn = cleanUtr,
                        PayerVpa = dto.PayerVpa?.Trim(),
                        PayerName = dto.PayerName?.Trim() ?? student.ParentName ?? student.StudentName,
                        PayerPhone = dto.PayerPhone?.Trim() ?? student.ParentWhatsAppPhone,
                        OnlinePaymentStatus = "Completed",
                        VerifiedBy = User.Identity?.Name ?? "UPI-FIFO-Self",
                        VerifiedAt = DateTime.UtcNow,
                        PaymentDate = DateTime.UtcNow,
                        Remarks = !string.IsNullOrWhiteSpace(dto.Remarks) ? dto.Remarks.Trim() : $"Online UPI FIFO Settlement (UTR: {cleanUtr})"
                    };

                    _dbContext.FeePayments.Add(payment);
                    lastPayment = payment;
                }
            }

            if (finePaidNow > 0)
            {
                foreach (var circ in selectedCirculations)
                {
                    circ.FineStatus = "Paid";
                    circ.FinePaymentReceiptNumber = receiptNo;
                    circ.FinePaidAt = DateTime.UtcNow;
                }
            }

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == student.TenantId);
            var branch = student.Branch;

            decimal remainingTotalDue = await _dbContext.FeeInvoices
                .Where(i => i.StudentId == student.Id && i.Status != InvoiceStatus.Cancelled)
                .SumAsync(i => i.TotalAmount - i.PaidAmount);

            var lineItems = new List<FeeReceiptLineItemDto>();
            foreach (var item in allocatedInvoicesList)
            {
                lineItems.Add(new FeeReceiptLineItemDto(
                    lineItems.Count + 1,
                    item.Invoice.Title,
                    "Online UPI Fee Settlement",
                    item.Invoice.InvoiceNumber,
                    item.AllocatedAmount
                ));
            }

            var receiptDto = new FeePaymentReceiptDto(
                lastPayment?.Id ?? Guid.NewGuid(),
                receiptNo,
                student.StudentName,
                student.SchoolRollNumber ?? student.RollNumber ?? "N/A",
                student.Batch?.Name ?? "General",
                student.ParentName ?? "Parent/Guardian",
                student.ParentWhatsAppPhone ?? "",
                allocatedInvoicesList.Count > 0 ? allocatedInvoicesList[0].Invoice.InvoiceNumber : "N/A",
                totalAmountPaid,
                remainingTotalDue,
                DateTime.UtcNow,
                PaymentMode.UPI,
                cleanUtr,
                dto.Remarks ?? $"UPI Online Payment (UTR: {cleanUtr})",
                tuitionAllocatedTotal,
                finePaidNow,
                libraryFineParticulars,
                0m,
                lineItems,
                null,
                branch?.Name,
                student.Class?.Name,
                student.Section?.Name,
                tenant?.Name ?? "Institute Management ERP",
                tenant?.ProfilePhoto,
                tenant?.ContactPhone,
                tenant?.Address,
                student.Id,
                allocatedInvoicesList.Count > 0 ? allocatedInvoicesList[0].Invoice.Id : (Guid?)null,
                null,
                null,
                0m,
                null,
                tenant?.OfficialSeal,
                tenant?.DigitalSignature,
                AdmissionDate: student?.JoiningDate,
                AdmissionNumber: student?.AdmissionNumber
            );

            var targetWhatsAppFifo = !string.IsNullOrWhiteSpace(dto.PayerPhone)
                ? dto.PayerPhone.Trim()
                : student.ParentWhatsAppPhone;

            if (dto.SendWhatsAppReceipt && !string.IsNullOrWhiteSpace(targetWhatsAppFifo))
            {
                try
                {
                    var receiptUrl = await BuildTenantReceiptUrlAsync(student.TenantId, receiptNo);
                    await _whatsAppService.SendFeeReceiptAsync(
                        student.TenantId,
                        targetWhatsAppFifo,
                        student.StudentName,
                        receiptNo,
                        totalAmountPaid,
                        remainingTotalDue,
                        receiptUrl
                    );
                }
                catch { }
            }

            return Ok(receiptDto);
        });
    }

    [HttpGet("upi-settings")]
    public async Task<ActionResult<UpiPaymentSettingsDto>> GetUpiSettings([FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        if (tenant == null) return NotFound("Tenant not found.");

        var targetBranchId = branchId ?? _currentUser.BranchId;
        Branch? branch = null;
        if (targetBranchId.HasValue && targetBranchId != Guid.Empty)
        {
            branch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == targetBranchId.Value && b.TenantId == tenantId);
        }

        string effectiveUpiId = !string.IsNullOrWhiteSpace(branch?.UpiId)
            ? branch.UpiId.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.UpiId) ? tenant.UpiId.Trim() : "imserp.fees@sbi");

        string effectiveMerchantName = !string.IsNullOrWhiteSpace(branch?.UpiMerchantName)
            ? branch.UpiMerchantName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.UpiMerchantName) ? tenant.UpiMerchantName.Trim() : (tenant.Name ?? "Institute Management ERP"));

        string? effectiveBankName = !string.IsNullOrWhiteSpace(branch?.BankName)
            ? branch.BankName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankName) ? tenant.BankName.Trim() : null);

        string? effectiveAccountNumber = !string.IsNullOrWhiteSpace(branch?.BankAccountNumber)
            ? branch.BankAccountNumber.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankAccountNumber) ? tenant.BankAccountNumber.Trim() : null);

        string? effectiveIfsc = !string.IsNullOrWhiteSpace(branch?.BankIfscCode)
            ? branch.BankIfscCode.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankIfscCode) ? tenant.BankIfscCode.Trim() : null);

        string? effectiveHolder = !string.IsNullOrWhiteSpace(branch?.BankAccountHolderName)
            ? branch.BankAccountHolderName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankAccountHolderName) ? tenant.BankAccountHolderName.Trim() : null);

        string? effectiveAccountType = !string.IsNullOrWhiteSpace(branch?.BankAccountType)
            ? branch.BankAccountType.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankAccountType) ? tenant.BankAccountType.Trim() : "Current");

        string? effectiveBranchLocation = !string.IsNullOrWhiteSpace(branch?.BankBranch)
            ? branch.BankBranch.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankBranch) ? tenant.BankBranch.Trim() : null);

        return Ok(new UpiPaymentSettingsDto(
            tenant.UpiId,
            tenant.UpiMerchantName,
            tenant.UpiMerchantCode ?? "8211",
            tenant.UpiQrEnabled,
            tenant.UpiAutoVerify,
            branch?.UpiId,
            branch?.UpiMerchantName,
            effectiveUpiId,
            effectiveMerchantName,
            effectiveBankName,
            effectiveAccountNumber,
            effectiveIfsc,
            effectiveHolder,
            effectiveAccountType,
            effectiveBranchLocation
        ));
    }

    [HttpPut("upi-settings")]
    public async Task<ActionResult> UpdateUpiSettings([FromBody] UpdateUpiPaymentSettingsDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var tenant = await _dbContext.Tenants.FirstOrDefaultAsync(t => t.Id == tenantId);
        if (tenant == null) return NotFound("Tenant not found.");

        if (dto.ApplyToBranchOnly && dto.BranchId.HasValue && dto.BranchId.Value != Guid.Empty)
        {
            var branch = await _dbContext.Branches.FirstOrDefaultAsync(b => b.Id == dto.BranchId.Value && b.TenantId == tenantId);
            if (branch == null) return NotFound("Branch not found.");
            branch.UpiId = dto.UpiId?.Trim();
            branch.UpiMerchantName = dto.UpiMerchantName?.Trim();
            if (dto.BankName != null) branch.BankName = string.IsNullOrWhiteSpace(dto.BankName) ? null : dto.BankName.Trim();
            if (dto.BankAccountNumber != null) branch.BankAccountNumber = string.IsNullOrWhiteSpace(dto.BankAccountNumber) ? null : dto.BankAccountNumber.Trim();
            if (dto.BankIfscCode != null) branch.BankIfscCode = string.IsNullOrWhiteSpace(dto.BankIfscCode) ? null : dto.BankIfscCode.Trim().ToUpper();
            if (dto.BankAccountHolderName != null) branch.BankAccountHolderName = string.IsNullOrWhiteSpace(dto.BankAccountHolderName) ? null : dto.BankAccountHolderName.Trim();
            if (dto.BankAccountType != null) branch.BankAccountType = string.IsNullOrWhiteSpace(dto.BankAccountType) ? "Current" : dto.BankAccountType.Trim();
            if (dto.BankBranch != null) branch.BankBranch = string.IsNullOrWhiteSpace(dto.BankBranch) ? null : dto.BankBranch.Trim();
        }
        else
        {
            tenant.UpiId = dto.UpiId?.Trim();
            tenant.UpiMerchantName = dto.UpiMerchantName?.Trim();
            tenant.UpiMerchantCode = !string.IsNullOrWhiteSpace(dto.UpiMerchantCode) ? dto.UpiMerchantCode.Trim() : "8211";
            tenant.UpiQrEnabled = dto.UpiQrEnabled;
            tenant.UpiAutoVerify = dto.UpiAutoVerify;
            if (dto.BankName != null) tenant.BankName = string.IsNullOrWhiteSpace(dto.BankName) ? null : dto.BankName.Trim();
            if (dto.BankAccountNumber != null) tenant.BankAccountNumber = string.IsNullOrWhiteSpace(dto.BankAccountNumber) ? null : dto.BankAccountNumber.Trim();
            if (dto.BankIfscCode != null) tenant.BankIfscCode = string.IsNullOrWhiteSpace(dto.BankIfscCode) ? null : dto.BankIfscCode.Trim().ToUpper();
            if (dto.BankAccountHolderName != null) tenant.BankAccountHolderName = string.IsNullOrWhiteSpace(dto.BankAccountHolderName) ? null : dto.BankAccountHolderName.Trim();
            if (dto.BankAccountType != null) tenant.BankAccountType = string.IsNullOrWhiteSpace(dto.BankAccountType) ? "Current" : dto.BankAccountType.Trim();
            if (dto.BankBranch != null) tenant.BankBranch = string.IsNullOrWhiteSpace(dto.BankBranch) ? null : dto.BankBranch.Trim();
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "UPI Payment Gateway & Settlement Bank settings saved successfully." });
    }

    [HttpGet("online-upi-transactions")]
    public async Task<ActionResult<PagedResultDto<OnlineUpiTransactionItemDto>>> GetOnlineUpiTransactions(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 15,
        [FromQuery] string? searchTerm = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var query = _dbContext.FeePayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.Mode == PaymentMode.UPI)
            .Include(p => p.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Class)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Section)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Batch)
            .AsQueryable();

        var effectiveBranchId = branchId ?? _currentUser.BranchId;
        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
        {
            query = query.Where(p => p.BranchId == effectiveBranchId.Value ||
                                     (p.Invoice != null && p.Invoice.BranchId == effectiveBranchId.Value) ||
                                     (p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.BranchId == effectiveBranchId.Value));
        }

        if (fromDate.HasValue)
        {
            query = query.Where(p => p.PaymentDate >= fromDate.Value);
        }

        if (toDate.HasValue)
        {
            var endOfDay = toDate.Value.Date.AddDays(1).AddTicks(-1);
            query = query.Where(p => p.PaymentDate <= endOfDay);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(p =>
                (p.UpiRrn != null && p.UpiRrn.ToLower().Contains(term)) ||
                (p.TransactionRef != null && p.TransactionRef.ToLower().Contains(term)) ||
                p.ReceiptNumber.ToLower().Contains(term) ||
                (p.Invoice != null && p.Invoice.InvoiceNumber.ToLower().Contains(term)) ||
                (p.PayerName != null && p.PayerName.ToLower().Contains(term)) ||
                (p.PayerPhone != null && p.PayerPhone.Contains(term)) ||
                (p.Invoice != null && p.Invoice.Student != null && (
                    p.Invoice.Student.StudentName.ToLower().Contains(term) ||
                    p.Invoice.Student.RollNumber.ToLower().Contains(term) ||
                    (p.Invoice.Student.SchoolRollNumber != null && p.Invoice.Student.SchoolRollNumber.ToLower().Contains(term))
                ))
            );
        }

        var totalCount = await query.CountAsync();
        var items = await query
            .OrderByDescending(p => p.PaymentDate)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new OnlineUpiTransactionItemDto(
                p.Id,
                p.InvoiceId,
                p.Invoice != null ? p.Invoice.InvoiceNumber : "N/A",
                p.ReceiptNumber,
                p.Invoice != null ? p.Invoice.StudentId : Guid.Empty,
                p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.StudentName : "Student",
                p.Invoice != null && p.Invoice.Student != null ? (p.Invoice.Student.SchoolRollNumber ?? p.Invoice.Student.RollNumber) : null,
                p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Class != null ? p.Invoice.Student.Class.Name : null,
                p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Section != null ? p.Invoice.Student.Section.Name : null,
                p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Batch != null ? p.Invoice.Student.Batch.Name : null,
                p.Branch != null ? p.Branch.Name : (p.Invoice != null && p.Invoice.Branch != null ? p.Invoice.Branch.Name : null),
                p.AmountPaid,
                p.UpiRrn ?? p.TransactionRef,
                p.PayerVpa,
                p.PayerName,
                p.PayerPhone,
                p.OnlinePaymentStatus ?? "Completed",
                p.PaymentDate,
                p.VerifiedBy,
                p.VerifiedAt
            ))
            .ToListAsync();

        return Ok(new PagedResultDto<OnlineUpiTransactionItemDto>(items, totalCount, pageNumber, pageSize));
    }

    // =========================================================================
    // 1. RECEIPT-WISE & HEAD-WISE COLLECTION REGISTER (EXPORT & PRINT READY)
    // =========================================================================

    private static TimeZoneInfo ResolveIstTz()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        catch { return TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
    }

    [HttpGet("collection-register")]
    public async Task<ActionResult<CollectionRegisterResponseDto>> GetCollectionRegister(
        [FromQuery] string? fromDate = null,
        [FromQuery] string? toDate = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] int? paymentMode = null,
        [FromQuery] string? scopeMode = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var tz = ResolveIstTz();
        var todayIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        DateTime fIst = (!string.IsNullOrWhiteSpace(fromDate) && DateTime.TryParse(fromDate, out var pf)) ? pf.Date : new DateTime(todayIst.Year, todayIst.Month, 1);
        DateTime tIst = (!string.IsNullOrWhiteSpace(toDate) && DateTime.TryParse(toDate, out var pt)) ? pt.Date : todayIst;
        if (tIst < fIst) (fIst, tIst) = (tIst, fIst);

        DateTime utcStart = TimeZoneInfo.ConvertTimeToUtc(fIst, tz);
        DateTime utcEnd = TimeZoneInfo.ConvertTimeToUtc(tIst.AddDays(1).AddTicks(-1), tz);

        var targetBranchId = branchId ?? _currentUser.BranchId;
        var payQuery = _dbContext.FeePayments
            .AsNoTracking()
            .Include(p => p.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Branch)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Items)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Class)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Section)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Batch)
            .Where(p => p.TenantId == _currentUser.TenantId
                     && !p.IsReversed
                     && !p.IsAdvanceAdjustment
                     && p.PaymentDate >= utcStart
                     && p.PaymentDate <= utcEnd);

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            payQuery = payQuery.Where(p => p.BranchId == targetBranchId.Value || (p.Invoice != null && p.Invoice.BranchId == targetBranchId.Value));
        }
        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            payQuery = payQuery.Where(p => p.Invoice != null && (p.Invoice.ClassId == classId.Value || (p.Invoice.Student != null && p.Invoice.Student.ClassId == classId.Value)));
        }
        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.BatchId == batchId.Value);
        }
        if (paymentMode.HasValue && Enum.IsDefined(typeof(PaymentMode), paymentMode.Value))
        {
            var m = (PaymentMode)paymentMode.Value;
            payQuery = payQuery.Where(p => p.Mode == m);
        }
        if (!string.IsNullOrWhiteSpace(scopeMode) && !string.Equals(scopeMode, "all", StringComparison.OrdinalIgnoreCase))
        {
            var sc = scopeMode.Trim().ToLowerInvariant();
            if (sc == "school")
                payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.IsSchoolStudent);
            else if (sc == "coaching")
                payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.IsCoachingStudent);
        }

        var payments = await payQuery.OrderByDescending(p => p.PaymentDate).ToListAsync();

        var libCircs = await _dbContext.LibraryCirculations
            .AsNoTracking()
            .Include(c => c.Student)
                .ThenInclude(s => s!.Class)
            .Include(c => c.Student)
                .ThenInclude(s => s!.Batch)
            .Where(c => c.TenantId == _currentUser.TenantId
                     && c.FineStatus == "Paid"
                     && c.FineAmount > 0
                     && c.FinePaidAt >= utcStart
                     && c.FinePaidAt <= utcEnd
                     && (!targetBranchId.HasValue || targetBranchId.Value == Guid.Empty || c.BranchId == targetBranchId.Value))
            .ToListAsync();

        var libByReceipt = libCircs
            .Where(c => !string.IsNullOrWhiteSpace(c.FinePaymentReceiptNumber))
            .GroupBy(c => c.FinePaymentReceiptNumber!)
            .ToDictionary(g => g.Key, g => g.ToList());

        var headAccum = new Dictionary<string, (decimal Amount, HashSet<string> Receipts)>(StringComparer.OrdinalIgnoreCase);
        void AddHeadStat(string headName, decimal amt, string recNo)
        {
            if (amt <= 0) return;
            if (!headAccum.TryGetValue(headName, out var entry))
                entry = (0m, new HashSet<string>(StringComparer.OrdinalIgnoreCase));
            entry.Amount += amt;
            entry.Receipts.Add(recNo);
            headAccum[headName] = entry;
        }

        var rows = new List<CollectionRegisterRowDto>();
        foreach (var grp in payments.GroupBy(p => p.ReceiptNumber))
        {
            var list = grp.ToList();
            var first = list.First();
            var st = first.Invoice?.Student;
            decimal cashAmt = list.Where(p => p.Mode == PaymentMode.Cash).Sum(p => p.AmountPaid);
            decimal upiAmt = list.Where(p => p.Mode == PaymentMode.UPI).Sum(p => p.AmountPaid);
            decimal bankAmt = list.Where(p => p.Mode == PaymentMode.BankTransfer).Sum(p => p.AmountPaid);
            decimal chqAmt = list.Where(p => p.Mode == PaymentMode.Cheque).Sum(p => p.AmountPaid);
            decimal advAmt = list.Sum(p => p.AdvanceDepositAmount);
            decimal libAmt = libByReceipt.TryGetValue(grp.Key, out var circList) ? circList.Sum(c => c.FineAmount) : 0m;
            decimal totAmt = cashAmt + upiAmt + bankAmt + chqAmt + libAmt;

            var activeModes = new List<string>();
            if (cashAmt > 0) activeModes.Add(list.Select(p => p.Mode).Distinct().Count() > 1 ? $"Cash ₹{cashAmt:N0}" : "Cash");
            if (upiAmt > 0) activeModes.Add(list.Select(p => p.Mode).Distinct().Count() > 1 ? $"UPI ₹{upiAmt:N0}" : "UPI");
            if (bankAmt > 0) activeModes.Add(list.Select(p => p.Mode).Distinct().Count() > 1 ? $"Bank ₹{bankAmt:N0}" : "Bank Transfer");
            if (chqAmt > 0) activeModes.Add(list.Select(p => p.Mode).Distinct().Count() > 1 ? $"Cheque ₹{chqAmt:N0}" : "Cheque");
            string modeDisplay = activeModes.Count > 1 ? $"Split ({string.Join(" + ", activeModes)})" : (activeModes.FirstOrDefault() ?? "Cash");

            var headsInReceipt = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
            foreach (var invGrp in list.GroupBy(p => p.InvoiceId))
            {
                var rep = invGrp.First();
                decimal invAlloc = invGrp.Sum(x => Math.Max(0m, x.AmountPaid - x.AdvanceDepositAmount));
                if (invAlloc <= 0) continue;

                var posItems = rep.Invoice?.Items?.Where(it => it.Amount > 0).ToList();
                if (posItems != null && posItems.Count > 0)
                {
                    decimal posSum = posItems.Sum(it => it.Amount);
                    decimal rem = invAlloc;
                    for (int i = 0; i < posItems.Count; i++)
                    {
                        var it = posItems[i];
                        decimal share = i == posItems.Count - 1 ? rem : (posSum > 0 ? Math.Round(invAlloc * (it.Amount / posSum), 2) : 0m);
                        if (share > rem) share = rem;
                        rem -= share;
                        if (share > 0)
                        {
                            headsInReceipt[it.HeadName] = headsInReceipt.GetValueOrDefault(it.HeadName) + share;
                            AddHeadStat(it.HeadName, share, grp.Key);
                        }
                    }
                }
                else
                {
                    string hLabel = rep.Invoice?.Title ?? "Tuition Fee";
                    headsInReceipt[hLabel] = headsInReceipt.GetValueOrDefault(hLabel) + invAlloc;
                    AddHeadStat(hLabel, invAlloc, grp.Key);
                }
            }
            if (advAmt > 0)
            {
                headsInReceipt["Advance Wallet"] = headsInReceipt.GetValueOrDefault("Advance Wallet") + advAmt;
                AddHeadStat("Advance Wallet", advAmt, grp.Key);
            }
            if (libAmt > 0)
            {
                headsInReceipt["Library Fine"] = headsInReceipt.GetValueOrDefault("Library Fine") + libAmt;
                AddHeadStat("Library Fine", libAmt, grp.Key);
            }

            string clsOrBatch = st?.Class != null
                ? $"{st.Class.Name}{(st.Section != null ? " (" + st.Section.Name + ")" : "")}"
                : (st?.Batch?.Name ?? first.Invoice?.ClassName ?? "N/A");

            rows.Add(new CollectionRegisterRowDto(
                grp.Key,
                DateTime.SpecifyKind(first.PaymentDate, DateTimeKind.Utc),
                st?.Id ?? Guid.Empty,
                st?.StudentName ?? "Student",
                st?.SchoolRollNumber ?? st?.RollNumber,
                clsOrBatch,
                first.Branch?.Name ?? first.Invoice?.Branch?.Name,
                modeDisplay,
                list.FirstOrDefault(p => !string.IsNullOrWhiteSpace(p.TransactionRef))?.TransactionRef,
                cashAmt,
                upiAmt,
                bankAmt,
                chqAmt,
                libAmt,
                advAmt,
                totAmt,
                string.Join(", ", headsInReceipt.Select(kv => $"{kv.Key}: ₹{kv.Value:N0}"))
            ));
        }

        // Also include pure library-fine receipts that have no FeePayments row
        var handledReceipts = payments.Select(p => p.ReceiptNumber).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var kv in libByReceipt)
        {
            if (handledReceipts.Contains(kv.Key)) continue;
            var firstC = kv.Value.First();
            decimal libAmt = kv.Value.Sum(c => c.FineAmount);
            AddHeadStat("Library Fine", libAmt, kv.Key);
            rows.Add(new CollectionRegisterRowDto(
                kv.Key,
                DateTime.SpecifyKind(firstC.FinePaidAt ?? firstC.CreatedAt, DateTimeKind.Utc),
                firstC.StudentId ?? Guid.Empty,
                firstC.Student?.StudentName ?? "Student",
                firstC.Student?.RollNumber,
                firstC.Student?.Class?.Name ?? firstC.Student?.Batch?.Name ?? "N/A",
                null,
                "Cash",
                null,
                libAmt,
                0m,
                0m,
                0m,
                libAmt,
                0m,
                libAmt,
                $"Library Fine: ₹{libAmt:N0}"
            ));
        }

        rows = rows.OrderByDescending(r => r.PaymentDate).ToList();
        var headTotals = headAccum
            .OrderByDescending(kv => kv.Value.Amount)
            .Select(kv => new CollectionRegisterHeadTotalDto(kv.Key, Math.Round(kv.Value.Amount, 2), kv.Value.Receipts.Count))
            .ToList();

        return Ok(new CollectionRegisterResponseDto(
            fIst.ToString("yyyy-MM-dd"),
            tIst.ToString("yyyy-MM-dd"),
            rows.Count,
            Math.Round(rows.Sum(r => r.TotalAmount), 2),
            Math.Round(rows.Sum(r => r.CashAmount), 2),
            Math.Round(rows.Sum(r => r.UpiAmount), 2),
            Math.Round(rows.Sum(r => r.BankAmount), 2),
            Math.Round(rows.Sum(r => r.ChequeAmount), 2),
            Math.Round(rows.Sum(r => r.LibraryFineAmount), 2),
            Math.Round(rows.Sum(r => r.AdvanceAmount), 2),
            headTotals,
            rows
        ));
    }

    // =========================================================================
    // 2. CASHIER DAILY COUNTER CLOSING & DENOMINATION HANDOVER
    // =========================================================================

    [HttpGet("day-closing/summary")]
    public async Task<ActionResult<CashierDayClosingSummaryDto>> GetCashierDayClosingSummary(
        [FromQuery] string? date = null,
        [FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var tz = ResolveIstTz();
        var todayIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        DateTime targetIst = (!string.IsNullOrWhiteSpace(date) && DateTime.TryParse(date, out var pd)) ? pd.Date : todayIst;
        string dStr = targetIst.ToString("yyyy-MM-dd");

        var regAction = await GetCollectionRegister(dStr, dStr, branchId);
        CollectionRegisterResponseDto? regData = (regAction.Result as OkObjectResult)?.Value as CollectionRegisterResponseDto;

        var targetBranchId = branchId ?? _currentUser.BranchId;
        DateTime istStartUtc = TimeZoneInfo.ConvertTimeToUtc(targetIst, tz);
        DateTime istEndUtc = TimeZoneInfo.ConvertTimeToUtc(targetIst.AddDays(1), tz).AddTicks(-1);
        var advRefundsQuery = _dbContext.StudentFeeRefunds
            .AsNoTracking()
            .Where(r => r.TenantId == _currentUser.TenantId && r.RefundDate >= istStartUtc && r.RefundDate <= istEndUtc);
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            advRefundsQuery = advRefundsQuery.Where(r => r.BranchId == targetBranchId.Value);
        var advRefundsToday = await advRefundsQuery.ToListAsync();
        decimal cashRefunded = advRefundsToday.Where(r => string.Equals(r.RefundMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);
        decimal upiRefunded = advRefundsToday.Where(r => string.Equals(r.RefundMode, "UPI", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);
        decimal bankRefunded = advRefundsToday.Where(r => !string.Equals(r.RefundMode, "Cash", StringComparison.OrdinalIgnoreCase) && !string.Equals(r.RefundMode, "UPI", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);
        decimal refundsTotal = Math.Round(cashRefunded + upiRefunded + bankRefunded, 2);

        decimal netCash = Math.Max(0m, Math.Round((regData?.CashTotal ?? 0m) - cashRefunded, 2));
        decimal netUpi = Math.Max(0m, Math.Round((regData?.UpiTotal ?? 0m) - upiRefunded, 2));
        decimal netBank = Math.Max(0m, Math.Round((regData?.BankTotal ?? 0m) - bankRefunded, 2));
        decimal netTotal = Math.Max(0m, Math.Round((regData?.TotalCollected ?? 0m) - refundsTotal, 2));

        var closingsQuery = _dbContext.CashierDayClosings
            .AsNoTracking()
            .Include(c => c.Branch)
            .Where(c => c.TenantId == _currentUser.TenantId);
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            closingsQuery = closingsQuery.Where(c => c.BranchId == targetBranchId.Value);

        var closings = await closingsQuery
            .OrderByDescending(c => c.CreatedAt)
            .Take(30)
            .ToListAsync();

        string? branchName = targetBranchId.HasValue && targetBranchId.Value != Guid.Empty
            ? (await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == targetBranchId.Value))?.Name
            : null;

        return Ok(new CashierDayClosingSummaryDto(
            dStr,
            targetBranchId == Guid.Empty ? null : targetBranchId,
            branchName,
            netCash,
            netUpi,
            netBank,
            regData?.ChequeTotal ?? 0m,
            regData?.LibraryFineTotal ?? 0m,
            netTotal,
            regData?.TotalReceipts ?? 0,
            regData?.Rows ?? new List<CollectionRegisterRowDto>(),
            closings.Select(c => new CashierDayClosingRecordDto(
                c.Id, c.BranchId, c.Branch?.Name, c.ClosingDateIst, c.ClosedByName,
                c.SystemCashTotal, c.SystemUpiTotal, c.SystemBankTotal, c.SystemChequeTotal,
                c.SystemLibraryFineTotal, c.SystemTotalCollected, c.ReceiptsCount,
                c.PhysicalCashCounted, c.VarianceAmount, c.DenominationBreakdownJson,
                c.HandedOverTo, c.Remarks, c.Status, c.VerifiedByName, c.VerifiedAt, c.CreatedAt
            )).ToList(),
            refundsTotal
        ));
    }

    [HttpPost("day-closing")]
    public async Task<ActionResult<CashierDayClosingRecordDto>> SubmitCashierDayClosing([FromBody] SubmitCashierDayClosingDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        var tz = ResolveIstTz();
        var todayIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        DateTime targetIst = DateTime.TryParse(dto.DateIst, out var pd) ? pd.Date : todayIst;
        string dStr = targetIst.ToString("yyyy-MM-dd");

        var summaryAction = await GetCashierDayClosingSummary(dStr, dto.BranchId);
        var summary = (summaryAction.Result as OkObjectResult)?.Value as CashierDayClosingSummaryDto;
        decimal sysCash = summary?.SystemCashTotal ?? 0m;
        decimal physicalCash = Math.Max(0m, Math.Round(dto.PhysicalCashCounted, 2));

        var closing = new CashierDayClosing
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = dto.BranchId ?? _currentUser.BranchId,
            ClosingDateIst = targetIst,
            ClosedByName = _currentUser.Username ?? "Cashier",
            ClosedByUserId = _currentUser.UserId,
            SystemCashTotal = sysCash,
            SystemUpiTotal = summary?.SystemUpiTotal ?? 0m,
            SystemBankTotal = summary?.SystemBankTotal ?? 0m,
            SystemChequeTotal = summary?.SystemChequeTotal ?? 0m,
            SystemLibraryFineTotal = summary?.SystemLibraryFineTotal ?? 0m,
            SystemTotalCollected = summary?.SystemTotalCollected ?? 0m,
            ReceiptsCount = summary?.ReceiptsCount ?? 0,
            PhysicalCashCounted = physicalCash,
            VarianceAmount = Math.Round(physicalCash - sysCash, 2),
            DenominationBreakdownJson = dto.DenominationBreakdownJson,
            HandedOverTo = string.IsNullOrWhiteSpace(dto.HandedOverTo) ? null : dto.HandedOverTo.Trim(),
            Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim(),
            Status = "Submitted",
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.CashierDayClosings.Add(closing);
        await _dbContext.SaveChangesAsync();

        try
        {
            var gcalSettings = await _dbContext.AutomationSettings
                .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
            if (gcalSettings != null &&
                gcalSettings.GoogleCalendarEnabled &&
                gcalSettings.GoogleCalendarAutoSyncOnDayClose &&
                !string.IsNullOrWhiteSpace(gcalSettings.GoogleCalendarRefreshToken))
            {
                var client = _httpClientFactory.CreateClient();
                string? gToken = await EnsureValidGoogleAccessTokenAsync(gcalSettings, client);
                if (!string.IsNullOrWhiteSpace(gToken))
                {
                    var instName = (await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId))?.Name ?? "Institute";
                    string evtId = BuildDeterministicGoogleEventId($"{_currentUser.TenantId:N}_{(closing.BranchId?.ToString("N") ?? "all")}_day_{targetIst:yyyy-MM-dd}");
                    string evSummary = $"{instName} Day Closing: ₹{closing.SystemTotalCollected:N0} ({closing.ReceiptsCount} Receipts)";
                    string evDesc = $"Cashier: {closing.ClosedByName}\nNet Cash Due: ₹{closing.SystemCashTotal:N2}\nPhysical Cash: ₹{closing.PhysicalCashCounted:N2} (Var: ₹{closing.VarianceAmount:N2})\nUPI: ₹{closing.SystemUpiTotal:N2}\nBank/Chq: ₹{(closing.SystemBankTotal + closing.SystemChequeTotal):N2}";
                    await UpsertGoogleCalendarAllDayEventAsync(client, gToken, gcalSettings.GoogleCalendarId ?? "primary", evtId, targetIst, evSummary, evDesc);
                    gcalSettings.GoogleCalendarLastSyncAt = DateTime.UtcNow;
                    gcalSettings.GoogleCalendarLastSyncStatus = $"Auto-synced {targetIst:dd MMM yyyy} day closing";
                    await _dbContext.SaveChangesAsync();
                }
            }
        }
        catch { /* Non-blocking Google Calendar auto-sync */ }

        var branchName = closing.BranchId.HasValue
            ? (await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == closing.BranchId.Value))?.Name
            : null;

        return Ok(new CashierDayClosingRecordDto(
            closing.Id, closing.BranchId, branchName, closing.ClosingDateIst, closing.ClosedByName,
            closing.SystemCashTotal, closing.SystemUpiTotal, closing.SystemBankTotal, closing.SystemChequeTotal,
            closing.SystemLibraryFineTotal, closing.SystemTotalCollected, closing.ReceiptsCount,
            closing.PhysicalCashCounted, closing.VarianceAmount, closing.DenominationBreakdownJson,
            closing.HandedOverTo, closing.Remarks, closing.Status, closing.VerifiedByName, closing.VerifiedAt, closing.CreatedAt
        ));
    }

    // =========================================================================
    // 3. CHEQUE / DD CLEARANCE & BOUNCE REVERSAL WORKFLOW
    // =========================================================================

    [HttpGet("cheques")]
    public async Task<ActionResult<List<ChequePaymentItemDto>>> GetChequePayments(
        [FromQuery] string? status = null,
        [FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var targetBranchId = branchId ?? _currentUser.BranchId;
        var q = _dbContext.FeePayments
            .AsNoTracking()
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Class)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Section)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
                    .ThenInclude(s => s!.Batch)
            .Where(p => p.TenantId == _currentUser.TenantId && p.Mode == PaymentMode.Cheque);

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            q = q.Where(p => p.BranchId == targetBranchId.Value || (p.Invoice != null && p.Invoice.BranchId == targetBranchId.Value));

        var list = await q.OrderByDescending(p => p.PaymentDate).Take(200).ToListAsync();
        var mapped = list.Select(p =>
        {
            var st = p.Invoice?.Student;
            string effectiveStatus = p.IsReversed ? "Bounced" : (!string.IsNullOrWhiteSpace(p.ChequeStatus) ? p.ChequeStatus! : "Pending");
            string clsBatch = st?.Class != null
                ? $"{st.Class.Name}{(st.Section != null ? " (" + st.Section.Name + ")" : "")}"
                : (st?.Batch?.Name ?? p.Invoice?.ClassName ?? "N/A");

            return new ChequePaymentItemDto(
                p.Id,
                p.ReceiptNumber,
                p.InvoiceId,
                p.Invoice?.InvoiceNumber ?? "INV",
                st?.Id ?? Guid.Empty,
                st?.StudentName ?? "Student",
                st?.SchoolRollNumber ?? st?.RollNumber,
                clsBatch,
                st?.ParentWhatsAppPhone,
                p.AmountPaid,
                DateTime.SpecifyKind(p.PaymentDate, DateTimeKind.Utc),
                !string.IsNullOrWhiteSpace(p.ChequeNumber) ? p.ChequeNumber : p.TransactionRef,
                p.ChequeBankName,
                effectiveStatus,
                p.ChequeClearedAt,
                p.IsReversed,
                p.Remarks
            );
        }).ToList();

        if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "all", StringComparison.OrdinalIgnoreCase))
        {
            mapped = mapped.Where(x => string.Equals(x.ChequeStatus, status.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        }

        return Ok(mapped);
    }

    [HttpPut("cheques/{paymentId}/status")]
    public async Task<ActionResult<object>> UpdateChequeStatus(Guid paymentId, [FromBody] UpdateChequeStatusDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit))
            return Forbid();

        var newStatus = (dto.Status ?? "").Trim();
        if (newStatus != "Deposited" && newStatus != "Cleared" && newStatus != "Bounced")
            return BadRequest(new { message = "Invalid cheque status. Use Deposited, Cleared, or Bounced." });

        var payment = await _dbContext.FeePayments
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Items)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
            .FirstOrDefaultAsync(p => p.Id == paymentId && p.TenantId == _currentUser.TenantId);

        if (payment == null || payment.Mode != PaymentMode.Cheque)
            return NotFound(new { message = "Cheque payment record not found." });

        if (payment.IsReversed)
            return BadRequest(new { message = "This cheque payment is already marked Bounced/Reversed." });

        if (newStatus == "Bounced")
        {
            var inv = payment.Invoice;
            if (inv == null) return NotFound(new { message = "Invoice not found." });

            decimal invPart = Math.Max(0m, payment.AmountPaid - payment.AdvanceDepositAmount);
            inv.PaidAmount = Math.Max(0m, inv.PaidAmount - invPart);
            if (payment.AdvanceDepositAmount > 0 && inv.Student != null)
            {
                inv.Student.AdvanceBalance = Math.Max(0m, inv.Student.AdvanceBalance - payment.AdvanceDepositAmount);
            }
            if (inv.Items != null && inv.Items.Count > 0 && invPart > 0)
            {
                decimal rem = invPart;
                foreach (var it in inv.Items.OrderByDescending(x => x.PaidAmount))
                {
                    if (rem <= 0) break;
                    decimal ded = Math.Min(rem, it.PaidAmount);
                    it.PaidAmount -= ded;
                    rem -= ded;
                }
            }

            if (dto.BounceChargeAmount.HasValue && dto.BounceChargeAmount.Value > 0)
            {
                decimal fineAmt = Math.Round(dto.BounceChargeAmount.Value, 2);
                inv.TotalAmount += fineAmt;
                var bounceItem = new FeeInvoiceItem
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    InvoiceId = inv.Id,
                    HeadName = $"Cheque Bounce Charge (Chq #{payment.ChequeNumber ?? payment.TransactionRef ?? "N/A"})",
                    Amount = fineAmt,
                    PaidAmount = 0m,
                    Description = "LateFeeFine",
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.FeeInvoiceItems.Add(bounceItem);
            }

            inv.Status = inv.PaidAmount <= 0
                ? InvoiceStatus.Pending
                : (inv.PaidAmount >= inv.TotalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial);

            payment.ChequeStatus = "Bounced";
            payment.IsReversed = true;
            payment.ReversedAt = DateTime.UtcNow;
            payment.ReversedBy = _currentUser.Username ?? "Accounts";
            payment.ReversalType = "ChequeBounced";
            payment.ReversalReason = !string.IsNullOrWhiteSpace(dto.Remarks) ? dto.Remarks.Trim() : "Cheque dishonoured / bounced by bank";

            await _dbContext.SaveChangesAsync();
            return Ok(new { message = $"Cheque marked Bounced. Invoice {inv.InvoiceNumber} restored to {inv.Status}." });
        }

        payment.ChequeStatus = newStatus;
        if (newStatus == "Cleared")
            payment.ChequeClearedAt = DateTime.UtcNow;
        if (!string.IsNullOrWhiteSpace(dto.Remarks))
            payment.Remarks = string.IsNullOrWhiteSpace(payment.Remarks) ? dto.Remarks.Trim() : $"{payment.Remarks} | {dto.Remarks.Trim()}";

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Cheque status updated to {newStatus}." });
    }

    // =========================================================================
    // 4. ADVANCE BALANCE & CAUTION MONEY REFUND VOUCHERS (TC / LEAVING SETTLEMENT)
    // =========================================================================

    private async Task<bool> IsPrincipalOrAdminRefundAuthorityAsync()
    {
        if (await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Delete))
            return true;
        if (!string.IsNullOrWhiteSpace(_currentUser.UserRole) &&
            (_currentUser.UserRole.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
             _currentUser.UserRole.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
             _currentUser.UserRole.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
             _currentUser.UserRole.Contains("Owner", StringComparison.OrdinalIgnoreCase)))
        {
            return true;
        }
        return false;
    }

    [HttpGet("advance-refund/students")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<List<AdvanceRefundStudentContextDto>>> GetAdvanceRefundStudents(
        [FromQuery] string? search = null,
        [FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        bool canOverride = await IsPrincipalOrAdminRefundAuthorityAsync();
        var effectiveBranchId = branchId ?? _currentUser.BranchId;
        var q = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .Where(s => s.TenantId == _currentUser.TenantId && !s.IsDeleted);

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
            q = q.Where(s => s.BranchId == effectiveBranchId.Value);

        if (!string.IsNullOrWhiteSpace(search))
        {
            string term = search.Trim().ToLower();
            q = q.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.RollNumber != null && s.RollNumber.ToLower().Contains(term)) ||
                (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                (s.ParentName != null && s.ParentName.ToLower().Contains(term)) ||
                (s.ParentWhatsAppPhone != null && s.ParentWhatsAppPhone.Contains(term)));
        }

        var studentsRaw = await q
            .OrderByDescending(s => s.AdvanceBalance)
            .ThenBy(s => s.StudentName)
            .Take(60)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.AdmissionNumber,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber,
                ClassOrBatchName = s.Class != null
                    ? s.Class.Name + (s.Section != null ? " (" + s.Section.Name + ")" : "")
                    : (s.Batch != null ? s.Batch.Name : "General"),
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.BranchId,
                BranchName = s.Branch != null ? s.Branch.Name : null,
                s.AdvanceBalance,
                Status = s.IsActive ? "Active" : (s.LeavingReason ?? "Inactive")
            })
            .ToListAsync();

        var studentIds = studentsRaw.Select(s => s.Id).ToList();

        var paidByStudent = await _dbContext.FeePayments
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(p => p.TenantId == _currentUser.TenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.Invoice != null && studentIds.Contains(p.Invoice.StudentId))
            .GroupBy(p => p.Invoice!.StudentId)
            .Select(g => new { StudentId = g.Key, TotalPaid = g.Sum(p => p.AmountPaid) })
            .ToDictionaryAsync(x => x.StudentId, x => x.TotalPaid);

        var cautionItems = await _dbContext.FeeInvoiceItems
            .AsNoTracking()
            .Where(it => it.TenantId == _currentUser.TenantId && it.Invoice != null && it.Invoice.Status != InvoiceStatus.Cancelled && studentIds.Contains(it.Invoice.StudentId) &&
                (it.HeadName.Contains("Caution") || it.HeadName.Contains("Security") || it.HeadName.Contains("Deposit")))
            .Select(it => new { it.Invoice!.StudentId, PaidPart = it.PaidAmount > 0 ? it.PaidAmount : 0m })
            .ToListAsync();
        var cautionByStudent = cautionItems
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.PaidPart));

        var refundedByStudent = await _dbContext.StudentFeeRefunds
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(r => r.TenantId == _currentUser.TenantId && !r.IsDeleted && r.RefundType == "CautionDeposit" && studentIds.Contains(r.StudentId))
            .GroupBy(r => r.StudentId)
            .Select(g => new { StudentId = g.Key, TotalRefunded = g.Sum(r => r.Amount) })
            .ToDictionaryAsync(x => x.StudentId, x => x.TotalRefunded);

        var list = studentsRaw.Select(s =>
        {
            decimal totalPaid = Math.Round(paidByStudent.GetValueOrDefault(s.Id), 2);
            decimal cautionPaid = Math.Round(cautionByStudent.GetValueOrDefault(s.Id), 2);
            decimal alreadyRefunded = Math.Round(refundedByStudent.GetValueOrDefault(s.Id), 2);
            decimal refundCap = Math.Max(0m, Math.Round(totalPaid - alreadyRefunded, 2));

            return new AdvanceRefundStudentContextDto(
                s.Id,
                s.StudentName,
                s.AdmissionNumber,
                s.RollNumber,
                s.ClassOrBatchName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.BranchId,
                s.BranchName,
                s.AdvanceBalance,
                s.Status,
                totalPaid,
                cautionPaid,
                alreadyRefunded,
                refundCap,
                canOverride
            );
        }).ToList();

        return Ok(list);
    }

    [HttpGet("advance-refund/history")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<List<StudentFeeRefundDto>>> GetAdvanceRefundHistory(
        [FromQuery] Guid? branchId = null,
        [FromQuery] int take = 50)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = branchId ?? _currentUser.BranchId;
        var q = _dbContext.StudentFeeRefunds
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(r => r.TenantId == _currentUser.TenantId && !r.IsDeleted);

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
            q = q.Where(r => r.BranchId == effectiveBranchId.Value || r.BranchId == null);

        var rows = await q
            .OrderByDescending(r => r.RefundDate)
            .ThenByDescending(r => r.CreatedAt)
            .Take(Math.Clamp(take, 1, 200))
            .Select(r => new
            {
                r.Id,
                r.StudentId,
                StudentName = r.Student != null ? r.Student.StudentName : "Student",
                AdmissionNumber = r.Student != null ? r.Student.AdmissionNumber : null,
                SchoolRollNumber = r.Student != null ? r.Student.SchoolRollNumber : null,
                RollNumber = r.Student != null ? r.Student.RollNumber : null,
                ClassName = (r.Student != null && r.Student.Class != null) ? r.Student.Class.Name : null,
                SectionName = (r.Student != null && r.Student.Section != null) ? r.Student.Section.Name : null,
                BatchName = (r.Student != null && r.Student.Batch != null) ? r.Student.Batch.Name : null,
                ParentName = r.Student != null ? r.Student.ParentName : null,
                BranchName = r.Branch != null ? r.Branch.Name : null,
                r.VoucherNumber,
                r.RefundType,
                r.Amount,
                r.RefundMode,
                r.TransactionRef,
                r.RecipientName,
                r.Reason,
                r.RefundedBy,
                r.RefundDate,
                r.CreatedAt,
                RemainingAdvanceBalance = r.Student != null ? r.Student.AdvanceBalance : 0m
            })
            .ToListAsync();

        var dtos = rows.Select(r => new StudentFeeRefundDto(
            r.Id,
            r.StudentId,
            r.StudentName,
            r.AdmissionNumber,
            r.SchoolRollNumber ?? r.RollNumber,
            !string.IsNullOrWhiteSpace(r.ClassName)
                ? r.ClassName + (!string.IsNullOrWhiteSpace(r.SectionName) ? " (" + r.SectionName + ")" : "")
                : (r.BatchName ?? "General"),
            r.ParentName,
            r.BranchName,
            r.VoucherNumber,
            r.RefundType,
            r.Amount,
            r.RefundMode,
            r.TransactionRef,
            r.RecipientName,
            r.Reason,
            r.RefundedBy,
            DateTime.SpecifyKind(r.RefundDate, DateTimeKind.Utc),
            DateTime.SpecifyKind(r.CreatedAt, DateTimeKind.Utc),
            r.RemainingAdvanceBalance
        )).ToList();

        return Ok(dtos);
    }

    [HttpPost("advance-refund")]
    public async Task<ActionResult<StudentFeeRefundDto>> IssueAdvanceOrCautionRefund([FromBody] CreateStudentFeeRefundDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
            return Forbid();

        decimal amount = Math.Round(dto.Amount, 2);
        if (amount <= 0m)
            return BadRequest(new { message = "Refund amount must be greater than ₹0." });

        string refundType = string.Equals(dto.RefundType, "CautionDeposit", StringComparison.OrdinalIgnoreCase)
            ? "CautionDeposit"
            : "AdvanceBalance";

        string refundMode = dto.RefundMode?.Trim() switch
        {
            string m when m.Equals("UPI", StringComparison.OrdinalIgnoreCase) => "UPI",
            string m when m.Equals("BankTransfer", StringComparison.OrdinalIgnoreCase) || m.Equals("Bank", StringComparison.OrdinalIgnoreCase) => "BankTransfer",
            _ => "Cash"
        };

        if (string.IsNullOrWhiteSpace(dto.Reason))
            return BadRequest(new { message = "Please enter a clear refund reason (e.g., TC Issued / Advance Refund / Caution Money Return)." });

        bool isPrincipalOrAdmin = await IsPrincipalOrAdminRefundAuthorityAsync();
        var tz = ResolveIstTz();
        var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);
        DateTime refundDateUtc = DateTime.UtcNow;
        if (!string.IsNullOrWhiteSpace(dto.RefundDateIst) && DateTime.TryParse(dto.RefundDateIst, out var parsedIst))
        {
            if (parsedIst.Date != nowIst.Date)
            {
                var istDateTime = parsedIst.Date.Add(nowIst.TimeOfDay);
                refundDateUtc = TimeZoneInfo.ConvertTimeToUtc(istDateTime, tz);
            }
        }

        var istRefundDay = TimeZoneInfo.ConvertTimeFromUtc(refundDateUtc, tz).Date;
        DateTime dayStartUtc = TimeZoneInfo.ConvertTimeToUtc(istRefundDay, tz);
        DateTime dayEndUtc = TimeZoneInfo.ConvertTimeToUtc(istRefundDay.AddDays(1), tz);

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        ActionResult<StudentFeeRefundDto>? errorResult = null;
        StudentFeeRefundDto? createdDto = null;

        await strategy.ExecuteAsync(async () =>
        {
            (_dbContext as DbContext)?.ChangeTracker.Clear();
            errorResult = null;
            await using var tx = await _dbContext.Database.BeginTransactionAsync();

            var student = await _dbContext.Students
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .Include(s => s.Branch)
                .FirstOrDefaultAsync(s => s.Id == dto.StudentId && s.TenantId == _currentUser.TenantId && !s.IsDeleted);

            if (student == null)
            {
                errorResult = NotFound(new { message = "Selected student not found for your campus." });
                return;
            }

            if (refundType == "AdvanceBalance")
            {
                if (student.AdvanceBalance <= 0m)
                {
                    errorResult = BadRequest(new { message = $"{student.StudentName} currently has ₹0 Advance Balance available to refund." });
                    return;
                }
                if (amount > student.AdvanceBalance)
                {
                    errorResult = BadRequest(new { message = $"Refund amount (₹{amount:N2}) cannot exceed student's available Advance Balance (₹{student.AdvanceBalance:N2})." });
                    return;
                }

                student.AdvanceBalance = Math.Round(student.AdvanceBalance - amount, 2);
            }
            else
            {
                decimal totalFeePaid = await _dbContext.FeePayments
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .Where(p => p.TenantId == _currentUser.TenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.Invoice != null && p.Invoice.StudentId == student.Id)
                    .SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;

                decimal alreadyCautionRefunded = await _dbContext.StudentFeeRefunds
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .Where(r => r.TenantId == _currentUser.TenantId && !r.IsDeleted && r.StudentId == student.Id && r.RefundType == "CautionDeposit")
                    .SumAsync(r => (decimal?)r.Amount) ?? 0m;

                decimal availablePaidCap = Math.Max(0m, Math.Round(totalFeePaid - alreadyCautionRefunded, 2));

                if (availablePaidCap <= 0m)
                {
                    errorResult = BadRequest(new
                    {
                        message = $"{student.StudentName} has ₹0 verified fee or caution deposit paid. Cannot issue refund without an existing paid balance."
                    });
                    return;
                }

                if (amount > availablePaidCap)
                {
                    errorResult = BadRequest(new
                    {
                        message = $"Refund amount (₹{amount:N2}) cannot exceed {student.StudentName}'s verified net paid refundable balance (₹{availablePaidCap:N2})."
                    });
                    return;
                }

                if (!isPrincipalOrAdmin)
                {
                    decimal cautionHeadPaid = await _dbContext.FeeInvoiceItems
                        .AsNoTracking()
                        .Where(it => it.TenantId == _currentUser.TenantId && it.Invoice != null && it.Invoice.Status != InvoiceStatus.Cancelled && it.Invoice.StudentId == student.Id &&
                            (it.HeadName.Contains("Caution") || it.HeadName.Contains("Security") || it.HeadName.Contains("Deposit")))
                        .SumAsync(it => (decimal?)it.PaidAmount) ?? 0m;
                    decimal availableCautionHeadCap = Math.Max(0m, Math.Round(cautionHeadPaid - alreadyCautionRefunded, 2));

                    if (amount > availableCautionHeadCap)
                    {
                        errorResult = BadRequest(new
                        {
                            message = availableCautionHeadCap <= 0m
                                ? $"General fee settlement refund requires Principal / Admin role. Only explicit Caution/Security deposit heads (₹{availableCautionHeadCap:N2}) are refundable at Cashier level."
                                : $"Cashier Caution refund limit is ₹{availableCautionHeadCap:N2}. Higher fee settlement up to ₹{availablePaidCap:N2} requires Principal / Admin approval."
                        });
                        return;
                    }
                }
            }

            int daySeq = await _dbContext.StudentFeeRefunds
                .CountAsync(r => r.TenantId == _currentUser.TenantId && r.RefundDate >= dayStartUtc && r.RefundDate < dayEndUtc) + 1;
            string voucherNo = $"REF-{istRefundDay:yyyyMMdd}-{daySeq:D3}";

            string roleTag = string.IsNullOrWhiteSpace(_currentUser.UserRole) ? "" : $" ({_currentUser.UserRole})";

            var refund = new StudentFeeRefund
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = student.BranchId ?? _currentUser.BranchId,
                StudentId = student.Id,
                VoucherNumber = voucherNo,
                RefundType = refundType,
                Amount = amount,
                RefundMode = refundMode,
                TransactionRef = string.IsNullOrWhiteSpace(dto.TransactionRef) ? null : dto.TransactionRef.Trim(),
                RecipientName = string.IsNullOrWhiteSpace(dto.RecipientName)
                    ? (student.ParentName ?? student.StudentName)
                    : dto.RecipientName.Trim(),
                Reason = dto.Reason.Trim(),
                RefundedBy = $"{_currentUser.Username ?? "Accounts"}{roleTag}",
                RefundDate = refundDateUtc,
                CreatedAt = DateTime.UtcNow
            };

            _dbContext.StudentFeeRefunds.Add(refund);
            await _dbContext.SaveChangesAsync();
            await tx.CommitAsync();

            string clsOrBatch = student.Class != null
                ? student.Class.Name + (student.Section != null ? " (" + student.Section.Name + ")" : "")
                : (student.Batch?.Name ?? "General");

            createdDto = new StudentFeeRefundDto(
                refund.Id,
                student.Id,
                student.StudentName,
                student.AdmissionNumber,
                student.SchoolRollNumber ?? student.RollNumber,
                clsOrBatch,
                student.ParentName,
                student.Branch?.Name,
                refund.VoucherNumber,
                refund.RefundType,
                refund.Amount,
                refund.RefundMode,
                refund.TransactionRef,
                refund.RecipientName,
                refund.Reason,
                refund.RefundedBy,
                DateTime.SpecifyKind(refund.RefundDate, DateTimeKind.Utc),
                DateTime.SpecifyKind(refund.CreatedAt, DateTimeKind.Utc),
                student.AdvanceBalance
            );
        });

        if (errorResult != null)
            return errorResult;

        return Ok(createdDto!);
    }

    [HttpGet("all-invoices-ledger")]
    public async Task<ActionResult<AllInvoicesLedgerResponseDto>> GetAllInvoicesLedger(
        [FromQuery] string? divisionScope = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] string? status = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? searchTerm = null,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 15,
        [FromQuery] bool tillCurrentMonth = false)
    {
        if (pageNumber < 1) pageNumber = 1;
        if (pageSize < 1) pageSize = 15;
        if (pageSize > 1000) pageSize = 1000;

        var scope = (divisionScope ?? "all").Trim().ToLowerInvariant();
        var effectiveBranchId = branchId ?? _currentUser.BranchId;

        var query = _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == _currentUser.TenantId && i.Student != null && !i.Student.IsDeleted);

        if (effectiveBranchId.HasValue)
        {
            query = query.Where(i => i.BranchId == effectiveBranchId.Value || i.Student!.BranchId == effectiveBranchId.Value);
        }

        if (scope == "school")
        {
            query = query.Where(i => i.Student!.IsSchoolStudent);
        }
        else if (scope == "coaching")
        {
            query = query.Where(i => i.Student!.IsCoachingStudent);
        }

        if (classId.HasValue)
        {
            query = query.Where(i => i.Student!.ClassId == classId.Value ||
                (i.Student.Batch != null && i.Student.Batch.ClassId == classId.Value));
        }

        if (sectionId.HasValue && scope != "coaching")
        {
            query = query.Where(i => i.Student!.SectionId == sectionId.Value);
        }

        if (batchId.HasValue && scope != "school")
        {
            query = query.Where(i => i.Student!.BatchId == batchId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase) &&
            Enum.TryParse<IMSERP.Domain.Enums.InvoiceStatus>(status, true, out var parsedStatus))
        {
            query = query.Where(i => i.Status == parsedStatus);
        }

        if (fromDate.HasValue)
        {
            var startUtc = fromDate.Value.Date.AddHours(-5.5);
            query = query.Where(i => i.CreatedAt >= startUtc);
        }

        if (toDate.HasValue)
        {
            var endUtc = toDate.Value.Date.AddDays(1).AddHours(-5.5);
            query = query.Where(i => i.CreatedAt < endUtc);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(i =>
                i.InvoiceNumber.ToLower().Contains(term) ||
                i.Title.ToLower().Contains(term) ||
                i.Student!.StudentName.ToLower().Contains(term) ||
                (i.Student.ParentName != null && i.Student.ParentName.ToLower().Contains(term)) ||
                (i.Student.ParentWhatsAppPhone != null && i.Student.ParentWhatsAppPhone.ToLower().Contains(term)) ||
                (i.Student.RollNumber != null && i.Student.RollNumber.ToLower().Contains(term)) ||
                (i.Student.SchoolRollNumber != null && i.Student.SchoolRollNumber.ToLower().Contains(term)) ||
                i.Payments.Any(p => p.ReceiptNumber.ToLower().Contains(term))
            );
        }

        int hiddenFutureCount = 0;
        decimal hiddenFutureDue = 0m;
        string? effectiveCutoffLabel = null;
        DateTime? effectiveDueTo = null;

        if (!fromDate.HasValue && !toDate.HasValue && tillCurrentMonth)
        {
            var (_, cutToUtc, cutLabel) = ResolveDueDateWindow(null, null, true);
            effectiveDueTo = cutToUtc;
            effectiveCutoffLabel = cutLabel;
            if (effectiveDueTo.HasValue)
            {
                var futureStats = await query
                    .Where(i => i.DueDate > effectiveDueTo.Value && i.Status != IMSERP.Domain.Enums.InvoiceStatus.Cancelled)
                    .GroupBy(_ => 1)
                    .Select(g => new { Cnt = g.Count(), Due = g.Sum(x => x.TotalAmount > x.PaidAmount ? x.TotalAmount - x.PaidAmount : 0m) })
                    .FirstOrDefaultAsync();
                hiddenFutureCount = futureStats?.Cnt ?? 0;
                hiddenFutureDue = futureStats?.Due ?? 0m;
                query = query.Where(i => i.DueDate <= effectiveDueTo.Value);
            }
        }

        var kpiRows = await query
            .Select(x => new
            {
                x.StudentId,
                x.Status,
                x.TotalAmount,
                x.PaidAmount,
                x.DueAmount
            })
            .ToListAsync();

        var activeKpiRows = kpiRows.Where(x => x.Status != IMSERP.Domain.Enums.InvoiceStatus.Cancelled).ToList();
        var kpis = new AllInvoicesKpiDto(
            kpiRows.Select(x => x.StudentId).Distinct().Count(),
            kpiRows.Count,
            kpiRows.Count(x => x.Status == IMSERP.Domain.Enums.InvoiceStatus.Paid),
            kpiRows.Count(x => x.Status == IMSERP.Domain.Enums.InvoiceStatus.Pending || x.Status == IMSERP.Domain.Enums.InvoiceStatus.Partial || x.Status == IMSERP.Domain.Enums.InvoiceStatus.Overdue),
            activeKpiRows.Sum(x => x.TotalAmount),
            activeKpiRows.Sum(x => x.PaidAmount),
            activeKpiRows.Sum(x => x.DueAmount)
        );

        var studentOrderQuery = query
            .GroupBy(i => i.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                LatestInvoiceAt = g.Max(x => x.CreatedAt)
            });

        var totalStudentsCount = await studentOrderQuery.CountAsync();

        var pagedStudentIds = await studentOrderQuery
            .OrderByDescending(x => x.LatestInvoiceAt)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(x => x.StudentId)
            .ToListAsync();

        if (pagedStudentIds.Count == 0)
        {
            return Ok(new AllInvoicesLedgerResponseDto(kpis, new List<StudentInvoiceLedgerGroupDto>(), totalStudentsCount, pageNumber, pageSize, hiddenFutureCount, hiddenFutureDue, effectiveCutoffLabel));
        }

        var matchingInvoices = await query
            .Where(i => pagedStudentIds.Contains(i.StudentId))
            .Include(i => i.Student!)
                .ThenInclude(s => s.Class)
            .Include(i => i.Student!)
                .ThenInclude(s => s.Section)
            .Include(i => i.Student!)
                .ThenInclude(s => s.Batch)
            .Include(i => i.Student!)
                .ThenInclude(s => s.Branch)
            .Include(i => i.Items)
            .Include(i => i.Payments)
            .OrderByDescending(i => i.CreatedAt)
            .ToListAsync();

        var groupedLookup = matchingInvoices
            .GroupBy(i => i.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var siblingMap = await BuildStudentSiblingFamilyMapAsync(_currentUser.TenantId, pagedStudentIds, null, effectiveDueTo);
        var resultItems = new List<StudentInvoiceLedgerGroupDto>();

        foreach (var sid in pagedStudentIds)
        {
            if (!groupedLookup.TryGetValue(sid, out var invList) || invList.Count == 0) continue;
            var s = invList[0].Student!;

            var activeInvoices = invList.Where(x => x.Status != IMSERP.Domain.Enums.InvoiceStatus.Cancelled).ToList();
            var totalBilled = activeInvoices.Sum(x => x.TotalAmount);
            var totalPaid = activeInvoices.Sum(x => x.PaidAmount);
            var totalDue = activeInvoices.Sum(x => x.DueAmount);

            var invoiceDtos = invList.Select(i => new LedgerInvoiceDetailDto(
                i.Id,
                i.InvoiceNumber,
                i.Title,
                i.TotalAmount,
                i.PaidAmount,
                i.DueAmount,
                i.DueDate,
                i.CreatedAt,
                i.Status.ToString(),
                i.CancellationReason,
                i.CancelledAt,
                i.Items.Select(it => new FeeInvoiceItemDto(it.Id, it.InvoiceId, it.FeeHeadId, it.HeadName, it.Amount, it.PaidAmount, null, it.TargetMonthKey)).ToList(),
                i.CreatedByName
            )).ToList();

            var paymentDtos = invList
                .SelectMany(i => i.Payments.Select(p => new LedgerPaymentDetailDto(
                    p.Id,
                    i.Id,
                    i.InvoiceNumber,
                    p.ReceiptNumber,
                    p.AmountPaid,
                    p.PaymentDate,
                    p.Mode.ToString(),
                    p.UpiRrn ?? p.TransactionRef
                )))
                .OrderByDescending(p => p.PaymentDate)
                .ToList();

            string? sectionName = scope == "coaching" ? null : s.Section?.Name;
            string? batchName = scope == "school" ? null : s.Batch?.Name;
            bool isSchool = scope != "coaching" && s.IsSchoolStudent;
            bool isCoaching = scope != "school" && s.IsCoachingStudent;

            siblingMap.TryGetValue(s.Id, out var sibEnrich);
            var sibList = sibEnrich?.SiblingsInfo ?? new List<SiblingFeeSummaryDto>();
            var familyTotalDue = sibEnrich?.FamilyTotalDue ?? totalDue;

            resultItems.Add(new StudentInvoiceLedgerGroupDto(
                s.Id,
                s.StudentName,
                (scope == "school" ? (s.SchoolRollNumber ?? s.RollNumber) : (s.RollNumber ?? s.SchoolRollNumber)) ?? "-",
                s.ParentName ?? "-",
                s.ParentWhatsAppPhone ?? "-",
                s.Class?.Name,
                sectionName,
                batchName,
                s.Branch?.Name,
                isSchool,
                isCoaching,
                s.CreatedAt,
                invList.Count,
                paymentDtos.Count,
                totalBilled,
                totalPaid,
                totalDue,
                invoiceDtos,
                paymentDtos,
                sibList.Count > 0,
                sibList,
                familyTotalDue
            ));
        }

        return Ok(new AllInvoicesLedgerResponseDto(kpis, resultItems, totalStudentsCount, pageNumber, pageSize, hiddenFutureCount, hiddenFutureDue, effectiveCutoffLabel));
    }

    private sealed record StudentSiblingFamilyEnrichment(
        decimal OwnDiscountPercent,
        List<SiblingFeeSummaryDto> SiblingsInfo,
        decimal FamilyTotalDue,
        decimal StudentAdvanceBalance,
        decimal StudentTotalDue
    );

    private async Task<Dictionary<Guid, StudentSiblingFamilyEnrichment>> BuildStudentSiblingFamilyMapAsync(
        Guid tenantId,
        List<Guid> pageStudentIds,
        DateTime? dueFrom = null,
        DateTime? dueTo = null)
    {
        var result = new Dictionary<Guid, StudentSiblingFamilyEnrichment>();
        if (pageStudentIds.Count == 0) return result;

        static string NormalizePhone10(string? rawPhone)
        {
            if (string.IsNullOrWhiteSpace(rawPhone)) return "";
            var digits = new string(rawPhone.Where(char.IsDigit).ToArray());
            if (digits.Length == 12 && digits.StartsWith("91")) digits = digits.Substring(2);
            return digits.Length == 10 ? digits : "";
        }

        var sibLinks = await _dbContext.StudentSiblings.AsNoTracking()
            .Where(l => l.TenantId == tenantId && (pageStudentIds.Contains(l.StudentId) || pageStudentIds.Contains(l.SiblingStudentId)))
            .ToListAsync();

        var allTenantActiveStudents = await _dbContext.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? "",
                ClassName = s.Class != null ? s.Class.Name : "",
                SectionName = s.Section != null ? s.Section.Name : "",
                BatchName = s.Batch != null ? s.Batch.Name : "",
                s.ParentWhatsAppPhone,
                s.AdvanceBalance
            })
            .ToListAsync();

        var activeStudentById = allTenantActiveStudents.ToDictionary(s => s.Id);
        var phoneToStudentsMap = allTenantActiveStudents
            .Select(s => new { Student = s, NormPhone = NormalizePhone10(s.ParentWhatsAppPhone) })
            .Where(x => x.NormPhone.Length == 10)
            .GroupBy(x => x.NormPhone)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Student).ToList());

        var studentSiblingIdsMap = new Dictionary<Guid, HashSet<Guid>>();
        var allRelevantStudentIds = new HashSet<Guid>(pageStudentIds);

        foreach (var stId in pageStudentIds)
        {
            var sibSet = new HashSet<Guid>();
            foreach (var link in sibLinks)
            {
                if (link.StudentId == stId) sibSet.Add(link.SiblingStudentId);
                else if (link.SiblingStudentId == stId) sibSet.Add(link.StudentId);
            }

            if (activeStudentById.TryGetValue(stId, out var stObj))
            {
                var normPhone = NormalizePhone10(stObj.ParentWhatsAppPhone);
                if (normPhone.Length == 10 && phoneToStudentsMap.TryGetValue(normPhone, out var samePhoneList))
                {
                    foreach (var sp in samePhoneList)
                    {
                        if (sp.Id != stId) sibSet.Add(sp.Id);
                    }
                }
            }

            studentSiblingIdsMap[stId] = sibSet;
            foreach (var sid in sibSet) allRelevantStudentIds.Add(sid);
        }

        var relevantStudentIdList = allRelevantStudentIds.ToList();
        var unpaidDueQuery = _dbContext.FeeInvoices.AsNoTracking()
            .Where(i => i.TenantId == tenantId && relevantStudentIdList.Contains(i.StudentId) && i.Status != InvoiceStatus.Cancelled && i.TotalAmount > i.PaidAmount);
        if (dueFrom.HasValue)
            unpaidDueQuery = unpaidDueQuery.Where(i => i.DueDate >= dueFrom.Value);
        if (dueTo.HasValue)
            unpaidDueQuery = unpaidDueQuery.Where(i => i.DueDate <= dueTo.Value);

        var unpaidDuesByStudent = await unpaidDueQuery
            .GroupBy(i => i.StudentId)
            .Select(g => new { StudentId = g.Key, TotalDue = g.Sum(x => x.TotalAmount - x.PaidAmount) })
            .ToDictionaryAsync(x => x.StudentId, x => x.TotalDue);

        var siblingIdsNeedingDiscount = allRelevantStudentIds.Where(id => !pageStudentIds.Contains(id)).ToList();
        var siblingOwnDiscounts = siblingIdsNeedingDiscount.Count > 0
            ? await _dbContext.StudentSiblings.AsNoTracking()
                .Where(l => l.TenantId == tenantId && siblingIdsNeedingDiscount.Contains(l.StudentId))
                .GroupBy(l => l.StudentId)
                .Select(g => new { StudentId = g.Key, MaxDisc = g.Max(x => x.DiscountPercent) })
                .ToDictionaryAsync(x => x.StudentId, x => x.MaxDisc)
            : new Dictionary<Guid, decimal>();

        foreach (var stId in pageStudentIds)
        {
            var sibSet = studentSiblingIdsMap.TryGetValue(stId, out var sSet) ? sSet : new HashSet<Guid>();
            var ownDiscountPct = sibLinks
                .Where(l => l.StudentId == stId)
                .Select(l => (decimal?)l.DiscountPercent)
                .Max() ?? 0m;

            var siblingsInfoList = sibSet
                .Where(sid => activeStudentById.ContainsKey(sid))
                .Select(sid =>
                {
                    var sibObj = activeStudentById[sid];
                    unpaidDuesByStudent.TryGetValue(sid, out var sibBalDue);
                    var sibDisc = sibLinks
                        .Where(l => l.StudentId == sid)
                        .Select(l => (decimal?)l.DiscountPercent)
                        .Max()
                        ?? (siblingOwnDiscounts.TryGetValue(sid, out var sd) ? sd : 0m);

                    return new SiblingFeeSummaryDto(
                        sibObj.Id,
                        sibObj.StudentName,
                        sibObj.RollNumber,
                        sibObj.ClassName,
                        sibObj.SectionName,
                        sibObj.BatchName,
                        sibBalDue,
                        sibDisc
                    );
                })
                .OrderBy(s => s.StudentName)
                .ToList();

            unpaidDuesByStudent.TryGetValue(stId, out var stTotalDue);
            decimal familyTotalDue = stTotalDue + siblingsInfoList.Sum(s => s.BalanceDue);
            decimal advanceBal = activeStudentById.TryGetValue(stId, out var stAdvObj) ? stAdvObj.AdvanceBalance : 0m;

            result[stId] = new StudentSiblingFamilyEnrichment(
                ownDiscountPct,
                siblingsInfoList,
                familyTotalDue,
                advanceBal,
                stTotalDue
            );
        }

        return result;
    }

    // =========================================================================
    // 5. YEARLY & MONTH-WISE COLLECTION REPORT + GOOGLE CALENDAR SYNC
    // =========================================================================

    private async Task<bool> CanAccessYearlyCollectionAsync()
    {
        return await _menuPermissions.HasPermissionAsync("/fees/yearly-collection", MenuPermissionOperation.View)
            || await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.View);
    }

    private async Task<YearlyCollectionResponseDto> BuildYearlyCollectionSummaryCoreAsync(
        Guid tenantId,
        int? year,
        string? periodType,
        Guid? branchId,
        string? scopeMode,
        string? calendarMonthKey)
    {
        var tz = ResolveIstTz();
        var todayIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        int targetYear = year.HasValue && year.Value >= 2000 && year.Value <= 2100 ? year.Value : todayIst.Year;
        bool isFinancial = string.Equals(periodType, "Financial", StringComparison.OrdinalIgnoreCase);

        DateTime startIst = isFinancial
            ? new DateTime(targetYear, 4, 1)
            : new DateTime(targetYear, 1, 1);
        DateTime endIst = startIst.AddYears(1).AddDays(-1);
        string normPeriodType = isFinancial ? "Financial" : "Calendar";
        string periodLabel = isFinancial
            ? $"FY {targetYear}-{(targetYear + 1) % 100:D2} (Apr {targetYear} – Mar {targetYear + 1})"
            : $"Calendar Year {targetYear} (Jan {targetYear} – Dec {targetYear})";

        DateTime utcStart = TimeZoneInfo.ConvertTimeToUtc(startIst, tz);
        DateTime utcEnd = TimeZoneInfo.ConvertTimeToUtc(endIst.AddDays(1).AddTicks(-1), tz);

        var targetBranchId = branchId ?? _currentUser.BranchId;
        var payQuery = _dbContext.FeePayments
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(p => p.Invoice).ThenInclude(i => i!.Items)
            .Include(p => p.Invoice).ThenInclude(i => i!.Student)
            .Where(p => p.TenantId == tenantId
                     && !p.IsReversed
                     && !p.IsAdvanceAdjustment
                     && p.PaymentDate >= utcStart
                     && p.PaymentDate <= utcEnd
                     && (p.Invoice == null || (p.Invoice.Status != InvoiceStatus.Cancelled && (p.Invoice.Student == null || !p.Invoice.Student.IsDeleted))));

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            payQuery = payQuery.Where(p => p.BranchId == targetBranchId.Value || (p.Invoice != null && p.Invoice.BranchId == targetBranchId.Value));
        }

        if (!string.IsNullOrWhiteSpace(scopeMode) && !string.Equals(scopeMode, "all", StringComparison.OrdinalIgnoreCase))
        {
            var sc = scopeMode.Trim().ToLowerInvariant();
            if (sc == "school")
                payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && (p.Invoice.Student.IsSchoolStudent || (!p.Invoice.Student.IsCoachingStudent && p.Invoice.Student.BatchId == null)));
            else if (sc == "coaching")
                payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && (p.Invoice.Student.IsCoachingStudent || (!p.Invoice.Student.IsSchoolStudent && p.Invoice.Student.ClassId == null)));
        }

        var payments = await payQuery.OrderBy(p => p.PaymentDate).ToListAsync();

        var libQuery = _dbContext.LibraryCirculations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(c => c.TenantId == tenantId
                     && c.FineStatus == "Paid"
                     && c.FineAmount > 0
                     && ((c.FinePaidAt.HasValue && c.FinePaidAt >= utcStart && c.FinePaidAt <= utcEnd) ||
                         (!c.FinePaidAt.HasValue && c.CreatedAt >= utcStart && c.CreatedAt <= utcEnd)));
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            libQuery = libQuery.Where(c => c.BranchId == targetBranchId.Value);
        var libCircs = await libQuery.ToListAsync();

        var refundsQuery = _dbContext.StudentFeeRefunds
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && !r.IsDeleted && r.RefundDate >= utcStart && r.RefundDate <= utcEnd);
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            refundsQuery = refundsQuery.Where(r => r.BranchId == targetBranchId.Value || r.BranchId == null);
        var refunds = await refundsQuery.ToListAsync();

        var monthOrder = Enumerable.Range(0, 12).Select(i => startIst.AddMonths(i)).ToList();
        var mCash = new Dictionary<string, decimal>();
        var mUpi = new Dictionary<string, decimal>();
        var mBank = new Dictionary<string, decimal>();
        var mChq = new Dictionary<string, decimal>();
        var mLib = new Dictionary<string, decimal>();
        var mRef = new Dictionary<string, decimal>();
        var mRecs = new Dictionary<string, HashSet<string>>();

        var dCash = new Dictionary<string, decimal>();
        var dUpi = new Dictionary<string, decimal>();
        var dBank = new Dictionary<string, decimal>();
        var dChq = new Dictionary<string, decimal>();
        var dLib = new Dictionary<string, decimal>();
        var dRef = new Dictionary<string, decimal>();
        var dRecs = new Dictionary<string, HashSet<string>>();

        var headAccum = new Dictionary<string, (decimal Amount, HashSet<string> Receipts)>(StringComparer.OrdinalIgnoreCase);
        void AddHeadStat(string headName, decimal amt, string recNo)
        {
            if (amt <= 0) return;
            if (!headAccum.TryGetValue(headName, out var entry))
                entry = (0m, new HashSet<string>(StringComparer.OrdinalIgnoreCase));
            entry.Amount += amt;
            entry.Receipts.Add(recNo);
            headAccum[headName] = entry;
        }

        void AddMap(Dictionary<string, decimal> dict, string key, decimal amt)
        {
            dict[key] = dict.GetValueOrDefault(key) + amt;
        }
        void AddRec(Dictionary<string, HashSet<string>> dict, string key, string rec)
        {
            if (!dict.TryGetValue(key, out var set))
            {
                set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                dict[key] = set;
            }
            set.Add(rec);
        }

        var libByReceipt = libCircs
            .Where(c => !string.IsNullOrWhiteSpace(c.FinePaymentReceiptNumber))
            .GroupBy(c => c.FinePaymentReceiptNumber!)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

        foreach (var grp in payments.GroupBy(p => p.ReceiptNumber))
        {
            var list = grp.ToList();
            var first = list.First();
            var istDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(first.PaymentDate, DateTimeKind.Utc), tz);
            string mKey = istDt.ToString("yyyy-MM");
            string dKey = istDt.ToString("yyyy-MM-dd");

            foreach (var p in list)
            {
                if (p.Mode == PaymentMode.Cash) { AddMap(mCash, mKey, p.AmountPaid); AddMap(dCash, dKey, p.AmountPaid); }
                else if (p.Mode == PaymentMode.UPI) { AddMap(mUpi, mKey, p.AmountPaid); AddMap(dUpi, dKey, p.AmountPaid); }
                else if (p.Mode == PaymentMode.Cheque) { AddMap(mChq, mKey, p.AmountPaid); AddMap(dChq, dKey, p.AmountPaid); }
                else { AddMap(mBank, mKey, p.AmountPaid); AddMap(dBank, dKey, p.AmountPaid); }
            }

            AddRec(mRecs, mKey, grp.Key);
            AddRec(dRecs, dKey, grp.Key);

            decimal totAmt = list.Sum(p => p.AmountPaid);
            decimal advAmt = list.Sum(p => p.AdvanceDepositAmount);
            decimal libAmt = libByReceipt.TryGetValue(grp.Key, out var lc) ? lc.Sum(c => c.FineAmount) : 0m;
            if (libAmt > 0)
            {
                AddMap(mLib, mKey, libAmt);
                AddMap(dLib, dKey, libAmt);
                AddHeadStat("Library Fine", libAmt, grp.Key);
            }
            if (advAmt > 0)
            {
                AddHeadStat("Advance Wallet", advAmt, grp.Key);
            }

            decimal feePool = Math.Max(0m, totAmt - advAmt);
            if (feePool > 0)
            {
                var rep = list.FirstOrDefault(p => p.Invoice != null) ?? first;
                var items = rep.Invoice?.Items?.Where(it => it.Amount > 0).ToList() ?? new List<FeeInvoiceItem>();
                decimal invAlloc = Math.Min(feePool, list.Sum(p => Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount)));
                if (items.Count > 0)
                {
                    decimal totalItemAmt = items.Sum(it => it.Amount);
                    if (totalItemAmt > 0)
                    {
                        decimal rem = invAlloc;
                        for (int idx = 0; idx < items.Count; idx++)
                        {
                            var it = items[idx];
                            decimal share = idx == items.Count - 1
                                ? Math.Round(rem, 2)
                                : Math.Round(invAlloc * (it.Amount / totalItemAmt), 2);
                            rem = Math.Max(0m, rem - share);
                            AddHeadStat(it.HeadName, share, grp.Key);
                        }
                    }
                }
                else
                {
                    AddHeadStat(rep.Invoice?.Title ?? "Tuition Fee", invAlloc, grp.Key);
                }
            }
        }

        var handledReceipts = payments.Select(p => p.ReceiptNumber).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var c in libCircs)
        {
            if (!string.IsNullOrWhiteSpace(c.FinePaymentReceiptNumber) && handledReceipts.Contains(c.FinePaymentReceiptNumber))
                continue;
            var rawDt = c.FinePaidAt ?? c.CreatedAt;
            var istDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(rawDt, DateTimeKind.Utc), tz);
            string mKey = istDt.ToString("yyyy-MM");
            string dKey = istDt.ToString("yyyy-MM-dd");
            string rKey = c.FinePaymentReceiptNumber ?? $"LIB-{c.Id:N}";
            AddMap(mLib, mKey, c.FineAmount);
            AddMap(dLib, dKey, c.FineAmount);
            AddRec(mRecs, mKey, rKey);
            AddRec(dRecs, dKey, rKey);
            AddHeadStat("Library Fine", c.FineAmount, rKey);
        }

        foreach (var r in refunds)
        {
            var istDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(r.RefundDate, DateTimeKind.Utc), tz);
            string mKey = istDt.ToString("yyyy-MM");
            string dKey = istDt.ToString("yyyy-MM-dd");
            AddMap(mRef, mKey, r.Amount);
            AddMap(dRef, dKey, r.Amount);
        }

        decimal totalGrossAll = 0m;
        var tempMonths = new List<(DateTime Dt, string Key, int Recs, decimal Cash, decimal Upi, decimal Bank, decimal Chq, decimal Lib, decimal Ref, decimal Gross, decimal Net)>();
        foreach (var mDt in monthOrder)
        {
            string mKey = mDt.ToString("yyyy-MM");
            decimal cash = Math.Round(mCash.GetValueOrDefault(mKey), 2);
            decimal upi = Math.Round(mUpi.GetValueOrDefault(mKey), 2);
            decimal bank = Math.Round(mBank.GetValueOrDefault(mKey), 2);
            decimal chq = Math.Round(mChq.GetValueOrDefault(mKey), 2);
            decimal lib = Math.Round(mLib.GetValueOrDefault(mKey), 2);
            decimal refAmt = Math.Round(mRef.GetValueOrDefault(mKey), 2);
            decimal gross = Math.Round(cash + upi + bank + chq + lib, 2);
            decimal net = Math.Round(gross - refAmt, 2);
            int recs = mRecs.TryGetValue(mKey, out var set) ? set.Count : 0;
            totalGrossAll += gross;
            tempMonths.Add((mDt, mKey, recs, cash, upi, bank, chq, lib, refAmt, gross, net));
        }

        var monthRows = tempMonths.Select(m => new MonthlyCollectionSummaryRowDto(
            m.Dt.Year,
            m.Dt.Month,
            m.Key,
            m.Dt.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture),
            m.Recs,
            m.Cash,
            m.Upi,
            m.Bank,
            m.Chq,
            m.Lib,
            m.Ref,
            m.Gross,
            m.Net,
            totalGrossAll > 0m ? Math.Round((m.Gross / totalGrossAll) * 100m, 1) : 0m
        )).ToList();

        var allDayKeys = dRecs.Keys.Union(dRef.Keys).OrderBy(k => k).ToList();
        var dailyDays = allDayKeys.Select(dKey =>
        {
            var dt = DateTime.ParseExact(dKey, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
            decimal cash = Math.Round(dCash.GetValueOrDefault(dKey), 2);
            decimal upi = Math.Round(dUpi.GetValueOrDefault(dKey), 2);
            decimal bank = Math.Round(dBank.GetValueOrDefault(dKey), 2);
            decimal chq = Math.Round(dChq.GetValueOrDefault(dKey), 2);
            decimal lib = Math.Round(dLib.GetValueOrDefault(dKey), 2);
            decimal refAmt = Math.Round(dRef.GetValueOrDefault(dKey), 2);
            decimal net = Math.Round(cash + upi + bank + chq + lib - refAmt, 2);
            int recs = dRecs.TryGetValue(dKey, out var s) ? s.Count : 0;
            return new DailyCollectionCalendarDayDto(dKey, dt.Day, recs, cash, upi, bank, chq, lib, refAmt, net);
        }).ToList();

        string defaultCalMonth = !string.IsNullOrWhiteSpace(calendarMonthKey) && monthRows.Any(m => m.MonthKey == calendarMonthKey)
            ? calendarMonthKey!
            : (monthRows.FirstOrDefault(m => m.MonthKey == todayIst.ToString("yyyy-MM"))?.MonthKey
                ?? monthRows.OrderByDescending(m => m.GrossCollected).First().MonthKey);

        var headTotals = headAccum
            .OrderByDescending(kv => kv.Value.Amount)
            .Select(kv => new CollectionRegisterHeadTotalDto(kv.Key, Math.Round(kv.Value.Amount, 2), kv.Value.Receipts.Count))
            .ToList();

        decimal totalCash = Math.Round(monthRows.Sum(m => m.CashTotal), 2);
        decimal totalUpi = Math.Round(monthRows.Sum(m => m.UpiTotal), 2);
        decimal totalBank = Math.Round(monthRows.Sum(m => m.BankTotal), 2);
        decimal totalCheque = Math.Round(monthRows.Sum(m => m.ChequeTotal), 2);
        decimal totalLib = Math.Round(monthRows.Sum(m => m.LibraryFineTotal), 2);
        decimal totalRef = Math.Round(monthRows.Sum(m => m.RefundsTotal), 2);
        decimal totalNet = Math.Round(totalGrossAll - totalRef, 2);

        return new YearlyCollectionResponseDto(
            targetYear,
            normPeriodType,
            periodLabel,
            startIst.ToString("yyyy-MM-dd"),
            endIst.ToString("yyyy-MM-dd"),
            monthRows.Sum(m => m.ReceiptsCount),
            Math.Round(totalGrossAll, 2),
            totalCash,
            totalUpi,
            totalBank,
            totalCheque,
            totalLib,
            totalRef,
            totalNet,
            defaultCalMonth,
            monthRows,
            dailyDays,
            headTotals
        );
    }

    [HttpGet("yearly-collection")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<YearlyCollectionResponseDto>> GetYearlyCollectionSummary(
        [FromQuery] int? year = null,
        [FromQuery] string? periodType = "Calendar",
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? scopeMode = null,
        [FromQuery] string? calendarMonthKey = null)
    {
        if (!await CanAccessYearlyCollectionAsync())
            return Forbid();

        var dto = await BuildYearlyCollectionSummaryCoreAsync(
            _currentUser.TenantId,
            year,
            periodType,
            branchId,
            scopeMode,
            calendarMonthKey);

        return Ok(dto);
    }

    [HttpGet("yearly-collection/month-details")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<YearlyMonthHoverDetailsDto>> GetYearlyCollectionMonthDetails(
        [FromQuery] string monthKey,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? scopeMode = null)
    {
        if (!await CanAccessYearlyCollectionAsync())
            return Forbid();

        if (!DateTime.TryParseExact(
                (monthKey ?? string.Empty).Trim() + "-01",
                "yyyy-MM-dd",
                System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.None,
                out var startIst))
        {
            return BadRequest(new { message = "Invalid monthKey format. Expected yyyy-MM." });
        }

        var tz = ResolveIstTz();
        DateTime endIst = startIst.AddMonths(1).AddDays(-1);
        DateTime utcStart = TimeZoneInfo.ConvertTimeToUtc(startIst, tz);
        DateTime utcEnd = TimeZoneInfo.ConvertTimeToUtc(endIst.AddDays(1).AddTicks(-1), tz);

        var tenantId = _currentUser.TenantId;
        var targetBranchId = branchId ?? _currentUser.BranchId;
        string? normScope = string.IsNullOrWhiteSpace(scopeMode) ? null : scopeMode.Trim().ToLowerInvariant();

        static string FormatClassOrBatch(Student? stu)
        {
            if (stu == null) return "N/A";
            var parts = new List<string>();
            if (stu.Class != null && !string.IsNullOrWhiteSpace(stu.Class.Name))
            {
                string sec = stu.Section != null && !string.IsNullOrWhiteSpace(stu.Section.Name) ? $" ({stu.Section.Name})" : "";
                parts.Add($"{stu.Class.Name}{sec}");
            }
            if (stu.Batch != null && !string.IsNullOrWhiteSpace(stu.Batch.Name))
            {
                parts.Add(stu.Batch.Name);
            }
            return parts.Count > 0 ? string.Join(" / ", parts) : "N/A";
        }

        var payQuery = _dbContext.FeePayments
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(p => p.Branch)
            .Include(p => p.Invoice).ThenInclude(i => i!.Branch)
            .Include(p => p.Invoice).ThenInclude(i => i!.Items)
            .Include(p => p.Invoice).ThenInclude(i => i!.Student).ThenInclude(s => s!.Class)
            .Include(p => p.Invoice).ThenInclude(i => i!.Student).ThenInclude(s => s!.Section)
            .Include(p => p.Invoice).ThenInclude(i => i!.Student).ThenInclude(s => s!.Batch)
            .Where(p => p.TenantId == tenantId
                     && !p.IsReversed
                     && !p.IsAdvanceAdjustment
                     && p.PaymentDate >= utcStart
                     && p.PaymentDate <= utcEnd
                     && (p.Invoice == null || (p.Invoice.Status != InvoiceStatus.Cancelled && (p.Invoice.Student == null || !p.Invoice.Student.IsDeleted))));

        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
        {
            payQuery = payQuery.Where(p => p.BranchId == targetBranchId.Value || (p.Invoice != null && p.Invoice.BranchId == targetBranchId.Value));
        }

        if (normScope == "school")
            payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && (p.Invoice.Student.IsSchoolStudent || (!p.Invoice.Student.IsCoachingStudent && p.Invoice.Student.BatchId == null)));
        else if (normScope == "coaching")
            payQuery = payQuery.Where(p => p.Invoice != null && p.Invoice.Student != null && (p.Invoice.Student.IsCoachingStudent || (!p.Invoice.Student.IsSchoolStudent && p.Invoice.Student.ClassId == null)));

        var payments = await payQuery.OrderByDescending(p => p.PaymentDate).ToListAsync();

        var libQuery = _dbContext.LibraryCirculations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(c => c.Student).ThenInclude(s => s!.Class)
            .Include(c => c.Student).ThenInclude(s => s!.Section)
            .Include(c => c.Student).ThenInclude(s => s!.Batch)
            .Include(c => c.Teacher)
            .Where(c => c.TenantId == tenantId
                     && c.FineStatus == "Paid"
                     && c.FineAmount > 0
                     && ((c.FinePaidAt.HasValue && c.FinePaidAt >= utcStart && c.FinePaidAt <= utcEnd) ||
                         (!c.FinePaidAt.HasValue && c.CreatedAt >= utcStart && c.CreatedAt <= utcEnd)));
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            libQuery = libQuery.Where(c => c.BranchId == targetBranchId.Value);
        var libCircs = await libQuery.ToListAsync();

        var refundsQuery = _dbContext.StudentFeeRefunds
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(r => r.Branch)
            .Include(r => r.Student).ThenInclude(s => s!.Class)
            .Include(r => r.Student).ThenInclude(s => s!.Section)
            .Include(r => r.Student).ThenInclude(s => s!.Batch)
            .Where(r => r.TenantId == tenantId && !r.IsDeleted && r.RefundDate >= utcStart && r.RefundDate <= utcEnd);
        if (targetBranchId.HasValue && targetBranchId.Value != Guid.Empty)
            refundsQuery = refundsQuery.Where(r => r.BranchId == targetBranchId.Value || r.BranchId == null);
        if (normScope == "school")
            refundsQuery = refundsQuery.Where(r => r.Student != null && (r.Student.IsSchoolStudent || (!r.Student.IsCoachingStudent && r.Student.BatchId == null)));
        else if (normScope == "coaching")
            refundsQuery = refundsQuery.Where(r => r.Student != null && (r.Student.IsCoachingStudent || (!r.Student.IsSchoolStudent && r.Student.ClassId == null)));
        var refunds = await refundsQuery.OrderByDescending(r => r.RefundDate).ToListAsync();

        var libByReceipt = libCircs
            .Where(c => !string.IsNullOrWhiteSpace(c.FinePaymentReceiptNumber))
            .GroupBy(c => c.FinePaymentReceiptNumber!)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);

        decimal cashTotal = 0m, upiTotal = 0m, bankTotal = 0m, chqTotal = 0m, libTotal = 0m, refTotal = 0m;
        var headAccum = new Dictionary<string, (decimal Amount, HashSet<string> Receipts)>(StringComparer.OrdinalIgnoreCase);
        var dayAmt = new Dictionary<string, decimal>();
        var dayRecs = new Dictionary<string, HashSet<string>>();
        var receiptRows = new List<YearlyMonthReceiptDetailDto>();

        void AddHead(string headName, decimal amt, string recNo)
        {
            if (amt <= 0) return;
            if (!headAccum.TryGetValue(headName, out var entry))
                entry = (0m, new HashSet<string>(StringComparer.OrdinalIgnoreCase));
            entry.Amount += amt;
            entry.Receipts.Add(recNo);
            headAccum[headName] = entry;
        }

        void AddDay(string dKey, decimal netDelta, string? recNo)
        {
            dayAmt[dKey] = dayAmt.GetValueOrDefault(dKey) + netDelta;
            if (!string.IsNullOrWhiteSpace(recNo))
            {
                if (!dayRecs.TryGetValue(dKey, out var set))
                {
                    set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    dayRecs[dKey] = set;
                }
                set.Add(recNo);
            }
        }

        var receiptCountSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var grp in payments.GroupBy(p => p.ReceiptNumber))
        {
            var list = grp.ToList();
            var first = list.First();
            var rep = list.FirstOrDefault(p => p.Invoice?.Student != null) ?? first;
            var stu = rep.Invoice?.Student;
            var istDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(first.PaymentDate, DateTimeKind.Utc), tz);
            string dKey = istDt.ToString("yyyy-MM-dd");

            receiptCountSet.Add(grp.Key);

            var modes = new HashSet<string>();
            var refs = new List<string>();
            foreach (var p in list)
            {
                modes.Add(p.Mode.ToString());
                if (p.Mode == PaymentMode.Cash) cashTotal += p.AmountPaid;
                else if (p.Mode == PaymentMode.UPI) upiTotal += p.AmountPaid;
                else if (p.Mode == PaymentMode.Cheque) chqTotal += p.AmountPaid;
                else bankTotal += p.AmountPaid;

                string? rStr = !string.IsNullOrWhiteSpace(p.UpiRrn) ? p.UpiRrn : p.TransactionRef;
                if (!string.IsNullOrWhiteSpace(rStr) && !refs.Contains(rStr)) refs.Add(rStr);
            }

            decimal totAmt = list.Sum(p => p.AmountPaid);
            decimal advAmt = list.Sum(p => p.AdvanceDepositAmount);
            decimal libAmt = libByReceipt.TryGetValue(grp.Key, out var lc) ? lc.Sum(c => c.FineAmount) : 0m;
            if (libAmt > 0)
            {
                libTotal += libAmt;
                AddHead("Library Fine", libAmt, grp.Key);
            }
            if (advAmt > 0)
            {
                AddHead("Advance Wallet", advAmt, grp.Key);
            }

            var recHeads = new List<string>();
            decimal feePool = Math.Max(0m, totAmt - advAmt);
            if (feePool > 0)
            {
                var items = rep.Invoice?.Items?.Where(it => it.Amount > 0).ToList() ?? new List<FeeInvoiceItem>();
                decimal invAlloc = Math.Min(feePool, list.Sum(p => Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount)));
                if (items.Count > 0)
                {
                    decimal totalItemAmt = items.Sum(it => it.Amount);
                    if (totalItemAmt > 0)
                    {
                        decimal rem = invAlloc;
                        for (int idx = 0; idx < items.Count; idx++)
                        {
                            var it = items[idx];
                            decimal share = idx == items.Count - 1
                                ? Math.Round(rem, 2)
                                : Math.Round(invAlloc * (it.Amount / totalItemAmt), 2);
                            rem = Math.Max(0m, rem - share);
                            if (share > 0)
                            {
                                AddHead(it.HeadName, share, grp.Key);
                                recHeads.Add($"{it.HeadName}: ₹{share:N0}");
                            }
                        }
                    }
                }
                else
                {
                    string hName = rep.Invoice?.Title ?? "Tuition Fee";
                    AddHead(hName, invAlloc, grp.Key);
                    recHeads.Add($"{hName}: ₹{invAlloc:N0}");
                }
            }
            if (advAmt > 0) recHeads.Add($"Advance Wallet: ₹{advAmt:N0}");
            if (libAmt > 0) recHeads.Add($"Library Fine: ₹{libAmt:N0}");

            decimal recTotal = Math.Round(totAmt + libAmt, 2);
            AddDay(dKey, recTotal, grp.Key);

            string stuName = stu?.StudentName ?? (libByReceipt.TryGetValue(grp.Key, out var libRows) ? (libRows.FirstOrDefault()?.Student?.StudentName ?? "Student") : "Student");
            string rollOrAdm = stu != null
                ? ((normScope == "school" ? (stu.SchoolRollNumber ?? stu.RollNumber) : (stu.RollNumber ?? stu.SchoolRollNumber)) ?? stu.AdmissionNumber ?? "-")
                : "-";

            receiptRows.Add(new YearlyMonthReceiptDetailDto(
                grp.Key,
                first.PaymentDate,
                stuName,
                stu?.ParentName,
                stu?.ParentWhatsAppPhone,
                rollOrAdm,
                FormatClassOrBatch(stu),
                rep.Branch?.Name ?? rep.Invoice?.Branch?.Name,
                string.Join(" + ", modes),
                refs.Count > 0 ? string.Join(", ", refs) : null,
                recHeads.Count > 0 ? string.Join(", ", recHeads) : "Fee Payment",
                recTotal,
                false
            ));
        }

        var handledReceipts = payments.Select(p => p.ReceiptNumber).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var c in libCircs)
        {
            if (!string.IsNullOrWhiteSpace(c.FinePaymentReceiptNumber) && handledReceipts.Contains(c.FinePaymentReceiptNumber))
                continue;
            var rawDt = c.FinePaidAt ?? c.CreatedAt;
            var istDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(rawDt, DateTimeKind.Utc), tz);
            string dKey = istDt.ToString("yyyy-MM-dd");
            string rKey = c.FinePaymentReceiptNumber ?? $"LIB-{c.Id:N}"[..12];
            receiptCountSet.Add(rKey);
            libTotal += c.FineAmount;
            AddHead("Library Fine", c.FineAmount, rKey);
            AddDay(dKey, c.FineAmount, rKey);
            receiptRows.Add(new YearlyMonthReceiptDetailDto(
                rKey,
                rawDt,
                c.Student?.StudentName ?? c.Teacher?.FullName ?? "Library Member",
                c.Student?.ParentName,
                c.Student?.ParentWhatsAppPhone,
                c.Student?.SchoolRollNumber ?? c.Student?.RollNumber ?? "-",
                FormatClassOrBatch(c.Student),
                null,
                "Cash / Library",
                null,
                $"Library Fine: ₹{c.FineAmount:N0}",
                Math.Round(c.FineAmount, 2),
                false
            ));
        }

        foreach (var r in refunds)
        {
            var istDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(r.RefundDate, DateTimeKind.Utc), tz);
            string dKey = istDt.ToString("yyyy-MM-dd");
            refTotal += r.Amount;
            AddDay(dKey, -r.Amount, null);
            receiptRows.Add(new YearlyMonthReceiptDetailDto(
                r.VoucherNumber,
                r.RefundDate,
                r.Student?.StudentName ?? r.RecipientName ?? "Student",
                r.Student?.ParentName ?? r.RecipientName,
                r.Student?.ParentWhatsAppPhone,
                r.Student?.SchoolRollNumber ?? r.Student?.RollNumber ?? r.Student?.AdmissionNumber ?? "-",
                FormatClassOrBatch(r.Student),
                r.Branch?.Name,
                $"Refund ({r.RefundMode})",
                r.TransactionRef,
                $"{r.RefundType}: {r.Reason}",
                Math.Round(r.Amount, 2),
                true
            ));
        }

        receiptRows = receiptRows.OrderByDescending(r => r.PaymentDate).ToList();

        var headTotals = headAccum
            .OrderByDescending(kv => kv.Value.Amount)
            .Select(kv => new CollectionRegisterHeadTotalDto(kv.Key, Math.Round(kv.Value.Amount, 2), kv.Value.Receipts.Count))
            .ToList();

        var dayBars = dayAmt.Keys
            .Union(dayRecs.Keys)
            .OrderBy(k => k)
            .Select(dKey =>
            {
                var dt = DateTime.ParseExact(dKey, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
                int recs = dayRecs.TryGetValue(dKey, out var set) ? set.Count : 0;
                return new YearlyMonthDayBarDto(
                    dKey,
                    dt.ToString("dd MMM", System.Globalization.CultureInfo.InvariantCulture),
                    recs,
                    Math.Round(dayAmt.GetValueOrDefault(dKey), 2)
                );
            })
            .ToList();

        decimal gross = Math.Round(cashTotal + upiTotal + bankTotal + chqTotal + libTotal, 2);
        decimal net = Math.Round(gross - refTotal, 2);

        return Ok(new YearlyMonthHoverDetailsDto(
            startIst.ToString("yyyy-MM"),
            startIst.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture),
            receiptCountSet.Count,
            gross,
            Math.Round(cashTotal, 2),
            Math.Round(upiTotal, 2),
            Math.Round(bankTotal, 2),
            Math.Round(chqTotal, 2),
            Math.Round(libTotal, 2),
            Math.Round(refTotal, 2),
            net,
            headTotals,
            dayBars,
            receiptRows
        ));
    }

    private static string EscapeIcsText(string? s)
    {
        return (s ?? string.Empty)
            .Replace("\\", "\\\\")
            .Replace(";", "\\;")
            .Replace(",", "\\,")
            .Replace("\r\n", "\\n")
            .Replace("\n", "\\n");
    }

    [HttpGet("yearly-collection/ics")]
    public async Task<IActionResult> DownloadYearlyCollectionIcs(
        [FromQuery] int? year = null,
        [FromQuery] string? periodType = "Calendar",
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? scopeMode = null,
        [FromQuery] string? monthKey = null)
    {
        if (!await CanAccessYearlyCollectionAsync())
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var summary = await BuildYearlyCollectionSummaryCoreAsync(tenantId, year, periodType, branchId, scopeMode, monthKey);
        var instName = (await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId))?.Name ?? "Institute";

        var sb = new StringBuilder();
        sb.AppendLine("BEGIN:VCALENDAR");
        sb.AppendLine("VERSION:2.0");
        sb.AppendLine("PRODID:-//IMSERP//YearlyFeeCollectionCalendar//EN");
        sb.AppendLine("CALSCALE:GREGORIAN");
        sb.AppendLine("METHOD:PUBLISH");
        sb.AppendLine($"X-WR-CALNAME:{EscapeIcsText(instName)} - Fee Collections ({summary.Year})");
        sb.AppendLine("X-WR-TIMEZONE:Asia/Kolkata");

        string stamp = DateTime.UtcNow.ToString("yyyyMMddTHHmmssZ");

        foreach (var m in summary.Months)
        {
            if (m.GrossCollected <= 0m && m.RefundsTotal <= 0m) continue;
            var endDay = new DateTime(m.Year, m.Month, DateTime.DaysInMonth(m.Year, m.Month));
            string dtStart = endDay.ToString("yyyyMMdd");
            string dtEnd = endDay.AddDays(1).ToString("yyyyMMdd");
            string uid = $"imserp-m-{tenantId:N}-{m.MonthKey}@imserp";
            string title = $"{instName} Fee Collection ({m.MonthLabel}): ₹{m.NetCollection:N0}";
            string desc = $"Receipts: {m.ReceiptsCount}\\nGross: ₹{m.GrossCollected:N2}\\nCash: ₹{m.CashTotal:N2} | UPI: ₹{m.UpiTotal:N2} | Bank/Chq: ₹{(m.BankTotal + m.ChequeTotal):N2}\\nLib Fine: ₹{m.LibraryFineTotal:N2} | Refunds: ₹{m.RefundsTotal:N2}\\nNet Collection: ₹{m.NetCollection:N2}";

            sb.AppendLine("BEGIN:VEVENT");
            sb.AppendLine($"UID:{uid}");
            sb.AppendLine($"DTSTAMP:{stamp}");
            sb.AppendLine($"DTSTART;VALUE=DATE:{dtStart}");
            sb.AppendLine($"DTEND;VALUE=DATE:{dtEnd}");
            sb.AppendLine($"SUMMARY:{EscapeIcsText(title)}");
            sb.AppendLine($"DESCRIPTION:{desc}");
            sb.AppendLine("END:VEVENT");
        }

        var daysToInclude = !string.IsNullOrWhiteSpace(monthKey)
            ? summary.DailyDays.Where(d => d.DateIst.StartsWith(monthKey!, StringComparison.OrdinalIgnoreCase)).ToList()
            : summary.DailyDays;

        foreach (var d in daysToInclude)
        {
            var dt = DateTime.ParseExact(d.DateIst, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
            string uid = $"imserp-d-{tenantId:N}-{d.DateIst}@imserp";
            string title = $"Daily Fee Collection: ₹{d.NetCollection:N0} ({d.ReceiptsCount} Receipts)";
            string desc = $"{instName}\\nDate (IST): {dt:dd MMM yyyy}\\nCash: ₹{d.CashTotal:N2} | UPI: ₹{d.UpiTotal:N2} | Bank/Chq: ₹{(d.BankTotal + d.ChequeTotal):N2}\\nRefunds: ₹{d.RefundsTotal:N2} | Net: ₹{d.NetCollection:N2}";

            sb.AppendLine("BEGIN:VEVENT");
            sb.AppendLine($"UID:{uid}");
            sb.AppendLine($"DTSTAMP:{stamp}");
            sb.AppendLine($"DTSTART;VALUE=DATE:{dt:yyyyMMdd}");
            sb.AppendLine($"DTEND;VALUE=DATE:{dt.AddDays(1):yyyyMMdd}");
            sb.AppendLine($"SUMMARY:{EscapeIcsText(title)}");
            sb.AppendLine($"DESCRIPTION:{desc}");
            sb.AppendLine("END:VEVENT");
        }

        sb.AppendLine("END:VCALENDAR");
        var bytes = Encoding.UTF8.GetBytes(sb.ToString());
        return File(bytes, "text/calendar; charset=utf-8", $"IMSERP-Collection-{summary.Year}.ics");
    }

    private string ComputeGoogleStateSignature(string payload)
    {
        var key = _configuration["Jwt:Key"] ?? throw new InvalidOperationException("Jwt:Key not configured");
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(key));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(payload))).ToLowerInvariant();
    }

    private string BuildGoogleOAuthRedirectUri()
    {
        string scheme = Request.Headers["X-Forwarded-Proto"].FirstOrDefault() ?? Request.Scheme;
        string host = Request.Headers["X-Forwarded-Host"].FirstOrDefault() ?? Request.Host.Value;
        return $"{scheme}://{host}/api/fees/google-calendar/oauth-callback";
    }

    private static string BuildDeterministicGoogleEventId(string rawKey)
    {
        // Google Calendar v3 event IDs require base32hex chars [a-v0-9], 5..1024 chars (hex [a-f0-9] is strictly a subset).
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(rawKey));
        return "imserp" + Convert.ToHexString(hash).ToLowerInvariant()[..32];
    }

    [HttpGet("google-calendar/config")]
    public async Task<ActionResult<GoogleCalendarConfigDto>> GetGoogleCalendarConfig()
    {
        if (!await CanAccessYearlyCollectionAsync())
            return Forbid();

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        return Ok(new GoogleCalendarConfigDto(
            settings?.GoogleCalendarEnabled ?? false,
            settings?.GoogleCalendarClientId,
            !string.IsNullOrWhiteSpace(settings?.GoogleCalendarClientSecret),
            string.IsNullOrWhiteSpace(settings?.GoogleCalendarId) ? "primary" : settings!.GoogleCalendarId!,
            !string.IsNullOrWhiteSpace(settings?.GoogleCalendarRefreshToken),
            settings?.GoogleCalendarAutoSyncOnDayClose ?? false,
            settings?.GoogleCalendarLastSyncAt,
            settings?.GoogleCalendarLastSyncStatus,
            BuildGoogleOAuthRedirectUri()
        ));
    }

    [HttpPut("google-calendar/config")]
    public async Task<ActionResult<GoogleCalendarConfigDto>> SaveGoogleCalendarConfig([FromBody] UpdateGoogleCalendarConfigDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit) &&
            !await _menuPermissions.HasPermissionAsync("/fees/yearly-collection", MenuPermissionOperation.Edit))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var settings = await _dbContext.AutomationSettings
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);

        if (settings == null)
        {
            settings = new AutomationSettings
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                UpdatedAt = DateTime.UtcNow
            };
            _dbContext.AutomationSettings.Add(settings);
        }

        settings.GoogleCalendarEnabled = dto.Enabled;
        if (dto.ClientId != null)
            settings.GoogleCalendarClientId = string.IsNullOrWhiteSpace(dto.ClientId) ? null : dto.ClientId.Trim();
        if (!string.IsNullOrWhiteSpace(dto.ClientSecret))
            settings.GoogleCalendarClientSecret = dto.ClientSecret.Trim();
        settings.GoogleCalendarId = string.IsNullOrWhiteSpace(dto.CalendarId) ? "primary" : dto.CalendarId.Trim();
        settings.GoogleCalendarAutoSyncOnDayClose = dto.AutoSyncOnDayClose;

        if (dto.ClearConnection)
        {
            settings.GoogleCalendarAccessToken = null;
            settings.GoogleCalendarRefreshToken = null;
            settings.GoogleCalendarTokenExpiryUtc = null;
            settings.GoogleCalendarLastSyncStatus = "Disconnected by user";
        }
        settings.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync();

        return Ok(new GoogleCalendarConfigDto(
            settings.GoogleCalendarEnabled,
            settings.GoogleCalendarClientId,
            !string.IsNullOrWhiteSpace(settings.GoogleCalendarClientSecret),
            settings.GoogleCalendarId ?? "primary",
            !string.IsNullOrWhiteSpace(settings.GoogleCalendarRefreshToken),
            settings.GoogleCalendarAutoSyncOnDayClose,
            settings.GoogleCalendarLastSyncAt,
            settings.GoogleCalendarLastSyncStatus,
            BuildGoogleOAuthRedirectUri()
        ));
    }

    [HttpGet("google-calendar/auth-url")]
    public async Task<ActionResult<object>> GetGoogleCalendarAuthUrl()
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Edit) &&
            !await _menuPermissions.HasPermissionAsync("/fees/yearly-collection", MenuPermissionOperation.Edit))
            return Forbid();

        var settings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        if (settings == null || string.IsNullOrWhiteSpace(settings.GoogleCalendarClientId) || string.IsNullOrWhiteSpace(settings.GoogleCalendarClientSecret))
        {
            return BadRequest(new { message = "Please save your Google OAuth Client ID and Client Secret first before connecting Google Calendar." });
        }

        string redirectUri = BuildGoogleOAuthRedirectUri();
        long expUnix = DateTimeOffset.UtcNow.AddMinutes(15).ToUnixTimeSeconds();
        string payload = $"{_currentUser.TenantId:N}:{expUnix}";
        string sig = ComputeGoogleStateSignature(payload);
        string state = $"{payload}:{sig}";

        string url = "https://accounts.google.com/o/oauth2/v2/auth"
            + $"?client_id={Uri.EscapeDataString(settings.GoogleCalendarClientId.Trim())}"
            + $"&redirect_uri={Uri.EscapeDataString(redirectUri)}"
            + "&response_type=code"
            + $"&scope={Uri.EscapeDataString("https://www.googleapis.com/auth/calendar.events")}"
            + "&access_type=offline"
            + "&prompt=consent"
            + $"&state={Uri.EscapeDataString(state)}";

        return Ok(new { authUrl = url, redirectUri });
    }

    [HttpGet("google-calendar/oauth-callback")]
    [AllowAnonymous]
    public async Task<ContentResult> GoogleCalendarOAuthCallback(
        [FromQuery] string? code = null,
        [FromQuery] string? state = null,
        [FromQuery] string? error = null)
    {
        static ContentResult HtmlReply(string title, string msg, bool ok)
        {
            string bg = ok ? "#ecfdf5" : "#fef2f2";
            string fg = ok ? "#065f46" : "#991b1b";
            string html = $@"<!doctype html><html><head><meta charset='utf-8'><title>{title}</title></head>
<body style='font-family:Segoe UI,Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;margin:0'>
<div style='max-width:440px;padding:24px;border-radius:12px;background:{bg};color:{fg};border:1px solid #cbd5e1;text-align:center'>
<h2 style='margin:0 0 8px'>{title}</h2><p style='margin:0 0 14px;font-size:14px'>{msg}</p>
<script>try{{if(window.opener){{window.opener.postMessage({{type:'IMSERP_GCAL_CONNECTED',success:{(ok ? "true" : "false")}}},'*');}}setTimeout(function(){{window.close();}},1600);}}catch(e){{}}</script>
</div></body></html>";
            return new ContentResult { Content = html, ContentType = "text/html", StatusCode = 200 };
        }

        if (!string.IsNullOrWhiteSpace(error))
            return HtmlReply("Google Calendar Authorization Cancelled", System.Net.WebUtility.HtmlEncode(error), false);

        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(state))
            return HtmlReply("Invalid OAuth Callback", "Missing authorization code or state.", false);

        var parts = state.Split(':');
        if (parts.Length != 3 || !Guid.TryParseExact(parts[0], "N", out var tenantId) || !long.TryParse(parts[1], out var expUnix))
            return HtmlReply("Invalid State", "Signed authorization state is malformed.", false);

        if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > expUnix)
            return HtmlReply("Authorization Expired", "Please retry connecting Google Calendar from IMSERP.", false);

        string expectedSig = ComputeGoogleStateSignature($"{parts[0]}:{parts[1]}");
        if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expectedSig), Encoding.UTF8.GetBytes(parts[2])))
            return HtmlReply("Verification Failed", "OAuth state signature mismatch.", false);

        var settings = await _dbContext.AutomationSettings
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);

        if (settings == null || string.IsNullOrWhiteSpace(settings.GoogleCalendarClientId) || string.IsNullOrWhiteSpace(settings.GoogleCalendarClientSecret))
            return HtmlReply("Configuration Missing", "Tenant Google Client ID/Secret not found.", false);

        var client = _httpClientFactory.CreateClient();
        try
        {
            using var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["code"] = code,
                ["client_id"] = settings.GoogleCalendarClientId.Trim(),
                ["client_secret"] = settings.GoogleCalendarClientSecret.Trim(),
                ["redirect_uri"] = BuildGoogleOAuthRedirectUri(),
                ["grant_type"] = "authorization_code"
            });

            using var tokenRes = await client.PostAsync("https://oauth2.googleapis.com/token", form);
            var tokenJson = await tokenRes.Content.ReadAsStringAsync();
            if (!tokenRes.IsSuccessStatusCode)
                return HtmlReply("Token Exchange Failed", System.Net.WebUtility.HtmlEncode(tokenJson), false);

            using var doc = JsonDocument.Parse(tokenJson);
            string? accessToken = doc.RootElement.TryGetProperty("access_token", out var atEl) ? atEl.GetString() : null;
            string? refreshToken = doc.RootElement.TryGetProperty("refresh_token", out var rtEl) ? rtEl.GetString() : null;
            int expiresIn = doc.RootElement.TryGetProperty("expires_in", out var exEl) ? exEl.GetInt32() : 3600;

            if (string.IsNullOrWhiteSpace(accessToken))
                return HtmlReply("Token Error", "Google did not return an access token.", false);

            settings.GoogleCalendarAccessToken = accessToken;
            if (!string.IsNullOrWhiteSpace(refreshToken))
                settings.GoogleCalendarRefreshToken = refreshToken;
            settings.GoogleCalendarTokenExpiryUtc = DateTime.UtcNow.AddSeconds(Math.Max(60, expiresIn - 60));
            settings.GoogleCalendarEnabled = true;
            settings.GoogleCalendarLastSyncStatus = "Connected to Google Calendar";
            settings.UpdatedAt = DateTime.UtcNow;

            // [AllowAnonymous] OAuth callback verified tenant via HMAC state; authorize tenant-scoped write cleanly.
            HttpContext.Items["TrustedTenantWrite"] = true;
            try
            {
                await _dbContext.SaveChangesAsync();
            }
            finally
            {
                HttpContext.Items.Remove("TrustedTenantWrite");
            }

            return HtmlReply("Google Calendar Connected!", "Your school account is now linked. You can return to IMSERP and sync collections.", true);
        }
        catch (Exception ex)
        {
            return HtmlReply("Google Calendar Connection Error", System.Net.WebUtility.HtmlEncode(ex.Message), false);
        }
    }

    private async Task<string?> EnsureValidGoogleAccessTokenAsync(AutomationSettings settings, HttpClient client)
    {
        if (!string.IsNullOrWhiteSpace(settings.GoogleCalendarAccessToken) &&
            settings.GoogleCalendarTokenExpiryUtc.HasValue &&
            settings.GoogleCalendarTokenExpiryUtc.Value > DateTime.UtcNow.AddMinutes(2))
        {
            return settings.GoogleCalendarAccessToken;
        }

        if (string.IsNullOrWhiteSpace(settings.GoogleCalendarRefreshToken) ||
            string.IsNullOrWhiteSpace(settings.GoogleCalendarClientId) ||
            string.IsNullOrWhiteSpace(settings.GoogleCalendarClientSecret))
        {
            return null;
        }

        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = settings.GoogleCalendarClientId.Trim(),
            ["client_secret"] = settings.GoogleCalendarClientSecret.Trim(),
            ["refresh_token"] = settings.GoogleCalendarRefreshToken.Trim(),
            ["grant_type"] = "refresh_token"
        });

        using var res = await client.PostAsync("https://oauth2.googleapis.com/token", form);
        if (!res.IsSuccessStatusCode) return null;

        var body = await res.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(body);
        string? newToken = doc.RootElement.TryGetProperty("access_token", out var atEl) ? atEl.GetString() : null;
        int expiresIn = doc.RootElement.TryGetProperty("expires_in", out var exEl) ? exEl.GetInt32() : 3600;
        if (string.IsNullOrWhiteSpace(newToken)) return null;

        settings.GoogleCalendarAccessToken = newToken;
        settings.GoogleCalendarTokenExpiryUtc = DateTime.UtcNow.AddSeconds(Math.Max(60, expiresIn - 60));
        settings.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync();
        return newToken;
    }

    private async Task<bool> UpsertGoogleCalendarAllDayEventAsync(
        HttpClient client,
        string accessToken,
        string calendarId,
        string deterministicEventId,
        DateTime istDate,
        string summary,
        string description)
    {
        var payloadObj = new
        {
            id = deterministicEventId,
            summary,
            description,
            start = new { date = istDate.ToString("yyyy-MM-dd") },
            end = new { date = istDate.AddDays(1).ToString("yyyy-MM-dd") }
        };
        string json = JsonSerializer.Serialize(payloadObj);
        string calEsc = Uri.EscapeDataString(string.IsNullOrWhiteSpace(calendarId) ? "primary" : calendarId.Trim());
        string putUrl = $"https://www.googleapis.com/calendar/v3/calendars/{calEsc}/events/{deterministicEventId}";

        using var putReq = new HttpRequestMessage(HttpMethod.Put, putUrl);
        putReq.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", accessToken);
        putReq.Content = new StringContent(json, Encoding.UTF8, "application/json");
        using var putRes = await client.SendAsync(putReq);
        if (putRes.IsSuccessStatusCode) return true;

        if (putRes.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            string postUrl = $"https://www.googleapis.com/calendar/v3/calendars/{calEsc}/events";
            using var postReq = new HttpRequestMessage(HttpMethod.Post, postUrl);
            postReq.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", accessToken);
            postReq.Content = new StringContent(json, Encoding.UTF8, "application/json");
            using var postRes = await client.SendAsync(postReq);
            return postRes.IsSuccessStatusCode;
        }

        return false;
    }

    [HttpPost("google-calendar/sync")]
    public async Task<ActionResult<GoogleCalendarSyncResultDto>> SyncYearlyCollectionToGoogleCalendar([FromBody] GoogleCalendarSyncRequestDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create) &&
            !await _menuPermissions.HasPermissionAsync("/fees/yearly-collection", MenuPermissionOperation.Create))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var settings = await _dbContext.AutomationSettings
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);

        if (settings == null || string.IsNullOrWhiteSpace(settings.GoogleCalendarRefreshToken))
        {
            return BadRequest(new GoogleCalendarSyncResultDto(
                false,
                0,
                0,
                "Google Calendar is not connected yet. Connect your Google account in Google Calendar Sync settings, or use the 1-Click .ics Calendar Import.",
                settings?.GoogleCalendarLastSyncAt
            ));
        }

        var client = _httpClientFactory.CreateClient();
        string? accessToken = await EnsureValidGoogleAccessTokenAsync(settings, client);
        if (string.IsNullOrWhiteSpace(accessToken))
        {
            return BadRequest(new GoogleCalendarSyncResultDto(
                false,
                0,
                0,
                "Google Calendar access token expired or revoked. Please reconnect Google Calendar.",
                settings.GoogleCalendarLastSyncAt
            ));
        }

        var data = await BuildYearlyCollectionSummaryCoreAsync(tenantId, dto.Year, dto.PeriodType, dto.BranchId, dto.ScopeMode, dto.MonthKey);
        var instName = (await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId))?.Name ?? "Institute";
        string branchScope = (dto.BranchId ?? _currentUser.BranchId)?.ToString("N") ?? "all";
        string calId = string.IsNullOrWhiteSpace(settings.GoogleCalendarId) ? "primary" : settings.GoogleCalendarId!;

        int synced = 0, failed = 0;
        if (string.Equals(dto.SyncGranularity, "Daily", StringComparison.OrdinalIgnoreCase))
        {
            string mKey = !string.IsNullOrWhiteSpace(dto.MonthKey) ? dto.MonthKey! : data.ActiveMonthForCalendar;
            var days = data.DailyDays.Where(d => d.DateIst.StartsWith(mKey, StringComparison.OrdinalIgnoreCase)).ToList();
            foreach (var d in days)
            {
                var dt = DateTime.ParseExact(d.DateIst, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
                string evtId = BuildDeterministicGoogleEventId($"{tenantId:N}_{branchScope}_day_{d.DateIst}");
                string summary = $"{instName} Collection: ₹{d.NetCollection:N0} ({d.ReceiptsCount} Receipts)";
                string desc = $"Date (IST): {dt:dd MMM yyyy}\nCash: ₹{d.CashTotal:N2}\nUPI/QR: ₹{d.UpiTotal:N2}\nBank/Cheque: ₹{(d.BankTotal + d.ChequeTotal):N2}\nLibrary Fine: ₹{d.LibraryFineTotal:N2}\nRefunds Deducted: ₹{d.RefundsTotal:N2}\nNet Collection: ₹{d.NetCollection:N2}";
                if (await UpsertGoogleCalendarAllDayEventAsync(client, accessToken, calId, evtId, dt, summary, desc)) synced++;
                else failed++;
            }
        }
        else
        {
            foreach (var m in data.Months)
            {
                if (m.GrossCollected <= 0m && m.RefundsTotal <= 0m) continue;
                var dt = new DateTime(m.Year, m.Month, DateTime.DaysInMonth(m.Year, m.Month));
                string evtId = BuildDeterministicGoogleEventId($"{tenantId:N}_{branchScope}_mo_{m.MonthKey}");
                string summary = $"{instName} Monthly Collection ({m.MonthLabel}): ₹{m.NetCollection:N0}";
                string desc = $"Period: {m.MonthLabel}\nReceipts: {m.ReceiptsCount}\nGross Collected: ₹{m.GrossCollected:N2}\nCash: ₹{m.CashTotal:N2}\nUPI/QR: ₹{m.UpiTotal:N2}\nBank/Cheque: ₹{(m.BankTotal + m.ChequeTotal):N2}\nLibrary Fine: ₹{m.LibraryFineTotal:N2}\nRefunds Deducted: ₹{m.RefundsTotal:N2}\nNet Collection: ₹{m.NetCollection:N2}";
                if (await UpsertGoogleCalendarAllDayEventAsync(client, accessToken, calId, evtId, dt, summary, desc)) synced++;
                else failed++;
            }
        }

        settings.GoogleCalendarLastSyncAt = DateTime.UtcNow;
        settings.GoogleCalendarLastSyncStatus = $"Synced {synced} event(s)" + (failed > 0 ? $" ({failed} failed)" : "");
        settings.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync();

        return Ok(new GoogleCalendarSyncResultDto(
            failed == 0,
            synced,
            failed,
            synced == 0 && failed == 0
                ? "No non-zero collection records found in the selected period to sync."
                : $"Successfully synced {synced} event(s) to Google Calendar" + (failed > 0 ? $" ({failed} failed)." : "."),
            settings.GoogleCalendarLastSyncAt
        ));
    }
}

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TestsController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly IWhatsAppService _whatsAppService;
    private readonly ICurrentUserService _currentUser;
    private readonly IMenuPermissionService _menuPermissions;

    public TestsController(
        IIMSERPDbContext dbContext,
        IWhatsAppService whatsAppService,
        ICurrentUserService currentUser,
        IMenuPermissionService menuPermissions)
    {
        _dbContext = dbContext;
        _whatsAppService = whatsAppService;
        _currentUser = currentUser;
        _menuPermissions = menuPermissions;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<TestDto>>> GetTests(
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] string? category = null,
        [FromQuery] string? batchScope = null)
    {
        var query = _dbContext.Tests.AsNoTracking()
            .Include(t => t.Batch)
            .Include(t => t.Class)
            .Include(t => t.Section)
            .Include(t => t.EvaluatorTeacher)
            .AsQueryable();

        if (category?.ToLower() == "school")
        {
            query = query.Where(t => t.ClassId.HasValue);
        }
        else if (category?.ToLower() == "coaching")
        {
            query = query.Where(t => t.BatchId.HasValue);
        }

        if (!string.IsNullOrWhiteSpace(batchScope) && !batchScope.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            if (batchScope.Equals("combined", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(t => t.BatchId.HasValue &&
                    (t.Batch.ClassId == null ||
                     t.Batch.Name.Contains("Combined") ||
                     t.Batch.Name.Contains("To") ||
                     t.Batch.Name.Contains("to") ||
                     t.Batch.Name.Contains("Foundation")));
            }
            else if (batchScope.Equals("single", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(t => !t.BatchId.HasValue ||
                    (t.Batch.ClassId != null &&
                     !t.Batch.Name.Contains("Combined") &&
                     !t.Batch.Name.Contains("To") &&
                     !t.Batch.Name.Contains("to") &&
                     !t.Batch.Name.Contains("Foundation")));
            }
        }

        if (batchId.HasValue && batchId != Guid.Empty)
        {
            query = query.Where(t => t.BatchId == batchId);
        }

        if (classId.HasValue && classId != Guid.Empty)
        {
            query = query.Where(t => t.ClassId == classId);
        }

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            query = query.Where(t => t.SectionId == sectionId);
        }

        // Scope by linked teacher record ONLY for non-admin/faculty users (Admins enrolled as teachers for biometric punch must see all tests)
        var isCoachingListQuery = batchId.HasValue && !classId.HasValue;
        var canViewAllTests1 = await HasTestPermissionAsync(isCoachingListQuery, MenuPermissionOperation.Delete) ||
            await HasTestPermissionAsync(!isCoachingListQuery, MenuPermissionOperation.Delete) ||
            (!string.IsNullOrWhiteSpace(_currentUser.UserRole) &&
             (_currentUser.UserRole.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
              _currentUser.UserRole.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
              _currentUser.UserRole.Contains("Director", StringComparison.OrdinalIgnoreCase)));

        if (!canViewAllTests1)
        {
            var teacherScopeUser = await _dbContext.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
            var linkedTeacher = await _dbContext.Teachers.AsNoTracking().FirstOrDefaultAsync(t =>
                t.TenantId == _currentUser.TenantId && (t.UserId == _currentUser.UserId || (teacherScopeUser != null && teacherScopeUser.Email != null && t.Email == teacherScopeUser.Email) || (teacherScopeUser != null && teacherScopeUser.FullName != null && t.FullName == teacherScopeUser.FullName)));

            if (linkedTeacher != null)
            {
                var assignedBatchIds = await _dbContext.TeacherBatchAssignments
                    .Where(a => a.TeacherId == linkedTeacher.Id && a.IsActive && a.BatchId.HasValue)
                    .Select(a => a.BatchId!.Value)
                    .ToListAsync();

                var assignedClassIds = await _dbContext.TeacherBatchAssignments
                    .Where(a => a.TeacherId == linkedTeacher.Id && a.IsActive && a.ClassId.HasValue)
                    .Select(a => a.ClassId!.Value)
                    .ToListAsync();

                var classTeacherSectionClassIds = await _dbContext.SchoolSections
                    .Where(s => s.ClassTeacherId == linkedTeacher.Id && s.IsActive)
                    .Select(s => s.ClassId)
                    .ToListAsync();

                var combinedClassIds = assignedClassIds.Concat(classTeacherSectionClassIds).Distinct().ToList();

                query = query.Where(t => t.EvaluatorTeacherId == linkedTeacher.Id ||
                                         (t.BatchId.HasValue && assignedBatchIds.Contains(t.BatchId.Value)) ||
                                         (t.ClassId.HasValue && combinedClassIds.Contains(t.ClassId.Value)));
            }
        }

        var rawList = await query.Select(t => new
        {
            t.Id,
            t.BatchId,
            BatchName = t.Batch != null ? t.Batch.Name :
                        t.Class != null ? (t.Section != null ? $"{t.Class.Name} ({t.Section.Name})" : t.Class.Name) : "General",
            t.Title,
            t.Subject,
            t.MaxMarks,
            t.TestDate,
            EvaluatedCount = t.MarksList.Count,
            t.ClassId,
            ClassName = t.Class != null ? t.Class.Name : null,
            t.SectionId,
            SectionName = t.Section != null ? t.Section.Name : null,
            t.EvaluatorTeacherId,
            EvaluatorTeacherName = t.EvaluatorTeacher != null ? t.EvaluatorTeacher.FullName : null,
            EvaluatorTeacherPhone = t.EvaluatorTeacher != null ? t.EvaluatorTeacher.PhoneNumber : null,
            EvaluationStatus = t.EvaluationStatus ?? "Scheduled",
            t.EvaluationDueDate,
            t.TotalCopiesIssued,
            t.CopiesSubmittedDate,
            t.IsMarksLocked,
            t.MarksLockedAt,
            t.MarksLockedBy,
            t.EvaluationRemarks
        }).ToListAsync();

        var list = rawList.Select(t => new TestDto(
            t.Id,
            t.BatchId,
            t.BatchName,
            t.Title,
            t.Subject,
            t.MaxMarks,
            DateTime.SpecifyKind(t.TestDate, DateTimeKind.Utc),
            t.EvaluatedCount,
            t.ClassId,
            t.ClassName,
            t.SectionId,
            t.SectionName,
            t.EvaluatorTeacherId,
            t.EvaluatorTeacherName,
            t.EvaluatorTeacherPhone,
            t.EvaluationStatus,
            t.EvaluationDueDate,
            t.TotalCopiesIssued,
            t.CopiesSubmittedDate,
            t.IsMarksLocked,
            t.MarksLockedAt,
            t.MarksLockedBy,
            t.EvaluationRemarks
        )).ToList();

        return Ok(list);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResultDto<TestDto>>> GetTestsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] string? category = null, // "school", "coaching", or "all"
        [FromQuery] string? batchScope = null, // "single", "combined", or "all"
        [FromQuery] string? sortBy = "testDate",
        [FromQuery] bool sortDescending = true)
    {
        var query = _dbContext.Tests.AsNoTracking()
            .Include(t => t.Batch)
            .Include(t => t.Class)
            .Include(t => t.Section)
            .Include(t => t.EvaluatorTeacher)
            .AsQueryable();

        if (category?.ToLower() == "school")
        {
            query = query.Where(t => t.ClassId.HasValue);
        }
        else if (category?.ToLower() == "coaching")
        {
            query = query.Where(t => t.BatchId.HasValue);
        }

        if (!string.IsNullOrWhiteSpace(batchScope) && !batchScope.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            if (batchScope.Equals("combined", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(t => t.BatchId.HasValue &&
                    (t.Batch.ClassId == null ||
                     t.Batch.Name.Contains("Combined") ||
                     t.Batch.Name.Contains("To") ||
                     t.Batch.Name.Contains("to") ||
                     t.Batch.Name.Contains("Foundation")));
            }
            else if (batchScope.Equals("single", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(t => !t.BatchId.HasValue ||
                    (t.Batch.ClassId != null &&
                     !t.Batch.Name.Contains("Combined") &&
                     !t.Batch.Name.Contains("To") &&
                     !t.Batch.Name.Contains("to") &&
                     !t.Batch.Name.Contains("Foundation")));
            }
        }

        if (batchId.HasValue && batchId != Guid.Empty)
            query = query.Where(t => t.BatchId == batchId);

        if (classId.HasValue && classId != Guid.Empty)
            query = query.Where(t => t.ClassId == classId);

        if (sectionId.HasValue && sectionId != Guid.Empty)
            query = query.Where(t => t.SectionId == sectionId);

        // Scope by linked teacher record ONLY for non-admin/faculty users (Admins enrolled as teachers for biometric punch must see all tests)
        var isCoachingPagedQuery = string.Equals(category, "coaching", StringComparison.OrdinalIgnoreCase);
        var canViewAllTests2 = await HasTestPermissionAsync(isCoachingPagedQuery, MenuPermissionOperation.Delete) ||
            (string.IsNullOrWhiteSpace(category) || string.Equals(category, "all", StringComparison.OrdinalIgnoreCase)
                ? await HasTestPermissionAsync(!isCoachingPagedQuery, MenuPermissionOperation.Delete)
                : false) ||
            (!string.IsNullOrWhiteSpace(_currentUser.UserRole) &&
             (_currentUser.UserRole.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
              _currentUser.UserRole.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
              _currentUser.UserRole.Contains("Director", StringComparison.OrdinalIgnoreCase)));

        if (!canViewAllTests2)
        {
            var teacherScopeUser2 = await _dbContext.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
            var linkedTeacher2 = await _dbContext.Teachers.AsNoTracking().FirstOrDefaultAsync(t =>
                t.TenantId == _currentUser.TenantId && (t.UserId == _currentUser.UserId || (teacherScopeUser2 != null && teacherScopeUser2.Email != null && t.Email == teacherScopeUser2.Email) || (teacherScopeUser2 != null && teacherScopeUser2.FullName != null && t.FullName == teacherScopeUser2.FullName)));

            if (linkedTeacher2 != null)
            {
                var linkedTeacher = linkedTeacher2;

                if (linkedTeacher != null)
                {
                    var assignedBatchIds = await _dbContext.TeacherBatchAssignments
                        .Where(a => a.TeacherId == linkedTeacher.Id && a.IsActive && a.BatchId.HasValue)
                        .Select(a => a.BatchId!.Value)
                        .ToListAsync();

                    var assignedClassIds = await _dbContext.TeacherBatchAssignments
                        .Where(a => a.TeacherId == linkedTeacher.Id && a.IsActive && a.ClassId.HasValue)
                        .Select(a => a.ClassId!.Value)
                        .ToListAsync();

                    var classTeacherSectionClassIds = await _dbContext.SchoolSections
                        .Where(s => s.ClassTeacherId == linkedTeacher.Id && s.IsActive)
                        .Select(s => s.ClassId)
                        .ToListAsync();

                    var combinedClassIds = assignedClassIds.Concat(classTeacherSectionClassIds).Distinct().ToList();

                    query = query.Where(t => t.EvaluatorTeacherId == linkedTeacher.Id ||
                                             (t.BatchId.HasValue && assignedBatchIds.Contains(t.BatchId.Value)) ||
                                             (t.ClassId.HasValue && combinedClassIds.Contains(t.ClassId.Value)));
                }
            }
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(t =>
                t.Title.ToLower().Contains(term) ||
                t.Subject.ToLower().Contains(term) ||
                (t.Batch != null && t.Batch.Name.ToLower().Contains(term)) ||
                (t.Class != null && t.Class.Name.ToLower().Contains(term)));
        }

        query = sortBy?.ToLower() switch
        {
            "title" => sortDescending ? query.OrderByDescending(t => t.Title) : query.OrderBy(t => t.Title),
            "subject" => sortDescending ? query.OrderByDescending(t => t.Subject) : query.OrderBy(t => t.Subject),
            "maxmarks" => sortDescending ? query.OrderByDescending(t => t.MaxMarks) : query.OrderBy(t => t.MaxMarks),
            "batchname" => sortDescending 
                ? query.OrderByDescending(t => t.Batch != null ? t.Batch.Name : (t.Class != null ? t.Class.Name : "")) 
                : query.OrderBy(t => t.Batch != null ? t.Batch.Name : (t.Class != null ? t.Class.Name : "")),
            _ => sortDescending ? query.OrderByDescending(t => t.TestDate) : query.OrderBy(t => t.TestDate)
        };

        var totalCount = await query.CountAsync();
        var rawItems = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.BatchId,
                BatchName = t.Batch != null ? t.Batch.Name :
                            t.Class != null ? (t.Section != null ? $"{t.Class.Name} ({t.Section.Name})" : t.Class.Name) : "General",
                t.Title,
                t.Subject,
                t.MaxMarks,
                t.TestDate,
                EvaluatedCount = t.MarksList.Count,
                t.ClassId,
                ClassName = t.Class != null ? t.Class.Name : null,
                t.SectionId,
                SectionName = t.Section != null ? t.Section.Name : null,
                t.EvaluatorTeacherId,
                EvaluatorTeacherName = t.EvaluatorTeacher != null ? t.EvaluatorTeacher.FullName : null,
                EvaluatorTeacherPhone = t.EvaluatorTeacher != null ? t.EvaluatorTeacher.PhoneNumber : null,
                EvaluationStatus = t.EvaluationStatus ?? "Scheduled",
                t.EvaluationDueDate,
                t.TotalCopiesIssued,
                t.CopiesSubmittedDate,
                t.IsMarksLocked,
                t.MarksLockedAt,
                t.MarksLockedBy,
                t.EvaluationRemarks
            }).ToListAsync();

        var items = rawItems.Select(t => new TestDto(
            t.Id,
            t.BatchId,
            t.BatchName,
            t.Title,
            t.Subject,
            t.MaxMarks,
            DateTime.SpecifyKind(t.TestDate, DateTimeKind.Utc),
            t.EvaluatedCount,
            t.ClassId,
            t.ClassName,
            t.SectionId,
            t.SectionName,
            t.EvaluatorTeacherId,
            t.EvaluatorTeacherName,
            t.EvaluatorTeacherPhone,
            t.EvaluationStatus,
            t.EvaluationDueDate,
            t.TotalCopiesIssued,
            t.CopiesSubmittedDate,
            t.IsMarksLocked,
            t.MarksLockedAt,
            t.MarksLockedBy,
            t.EvaluationRemarks
        )).ToList();

        return Ok(new PagedResultDto<TestDto>(items, totalCount, pageNumber, pageSize));
    }

    private Task<bool> HasTestPermissionAsync(bool isCoachingTest, MenuPermissionOperation operation)
    {
        var route = isCoachingTest ? "/coaching/tests" : "/tests";
        return _menuPermissions.HasPermissionAsync(route, operation);
    }

    private Task<bool> HasAnyTestPermissionAsync(bool isCoachingTest, params MenuPermissionOperation[] operations)
    {
        var route = isCoachingTest ? "/coaching/tests" : "/tests";
        return _menuPermissions.HasAnyPermissionAsync(route, operations: operations);
    }

    [HttpPost]
    public async Task<ActionResult<TestDto>> CreateTest([FromBody] CreateTestDto dto)
    {
        if (!await HasTestPermissionAsync(dto.BatchId.HasValue, MenuPermissionOperation.Create))
            return Forbid();

        var batch = await _dbContext.Batches.FindAsync(dto.BatchId);
        var targetBranchId = batch?.BranchId ?? _currentUser.BranchId;

        var test = new Test
        {
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            BatchId = dto.BatchId,
            Title = dto.Title,
            Subject = dto.Subject,
            MaxMarks = dto.MaxMarks,
            PassingMarks = dto.PassingMarks > 0 ? dto.PassingMarks : 33,
            TestDate = dto.TestDate
        };

        _dbContext.Tests.Add(test);
        await _dbContext.SaveChangesAsync();

        return Ok(new TestDto(test.Id, test.BatchId, batch?.Name ?? "", test.Title, test.Subject, test.MaxMarks, DateTime.SpecifyKind(test.TestDate, DateTimeKind.Utc), 0));
    }

    [HttpPost("bulk")]
    public async Task<ActionResult<List<TestDto>>> CreateBulkTests([FromBody] List<CreateTestDto> dtos)
    {
        if (dtos == null || dtos.Count == 0)
            return BadRequest(new { message = "No exams provided." });

        bool hasCoaching = dtos.Any(d => d.BatchId.HasValue);
        bool hasSchool = dtos.Any(d => !d.BatchId.HasValue);
        if ((hasCoaching && !await HasTestPermissionAsync(true, MenuPermissionOperation.Create)) ||
            (hasSchool && !await HasTestPermissionAsync(false, MenuPermissionOperation.Create)))
            return Forbid();

        if (dtos.Count > 20)
            return BadRequest(new { message = "Maximum 20 exams can be scheduled at once." });

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        try
        {
            var result = await strategy.ExecuteAsync(async () =>
            {
                using var transaction = await _dbContext.Database.BeginTransactionAsync();

                var batchIds = dtos.Where(d => d.BatchId.HasValue).Select(d => d.BatchId!.Value).Distinct().ToList();
                var batches = await _dbContext.Batches
                    .Where(b => batchIds.Contains(b.Id))
                    .ToDictionaryAsync(b => b.Id, b => b);

                var classIds = dtos.Where(d => d.ClassId.HasValue).Select(d => d.ClassId!.Value).Distinct().ToList();
                var classes = await _dbContext.SchoolClasses
                    .Where(c => classIds.Contains(c.Id))
                    .ToDictionaryAsync(c => c.Id, c => c);

                var sectionIds = dtos.Where(d => d.SectionId.HasValue).Select(d => d.SectionId!.Value).Distinct().ToList();
                var sections = await _dbContext.SchoolSections
                    .Where(s => sectionIds.Contains(s.Id))
                    .ToDictionaryAsync(s => s.Id, s => s);

                var tenantId = _currentUser.TenantId != Guid.Empty
                    ? _currentUser.TenantId
                    : Guid.Parse("11111111-1111-1111-1111-111111111111");

                var tests = dtos.Select(dto => new Test
                {
                    TenantId = tenantId,
                    BranchId = (dto.BatchId.HasValue && batches.TryGetValue(dto.BatchId.Value, out var b) ? b.BranchId : null) ??
                               (dto.ClassId.HasValue && classes.TryGetValue(dto.ClassId.Value, out var c) ? c.BranchId : null) ??
                               _currentUser.BranchId,
                    BatchId = dto.BatchId,
                    ClassId = dto.ClassId,
                    SectionId = dto.SectionId,
                    Title = string.IsNullOrWhiteSpace(dto.Title) ? "Untitled Exam" : dto.Title.Trim(),
                    Subject = string.IsNullOrWhiteSpace(dto.Subject) ? "General" : dto.Subject.Trim(),
                    MaxMarks = dto.MaxMarks > 0 ? dto.MaxMarks : 100,
                    PassingMarks = dto.PassingMarks > 0 ? dto.PassingMarks : 33,
                    TestDate = dto.TestDate != default ? dto.TestDate : DateTime.UtcNow,
                    EvaluationStatus = "Scheduled"
                }).ToList();

                _dbContext.Tests.AddRange(tests);
                await _dbContext.SaveChangesAsync();
                await transaction.CommitAsync();

                return tests.Select(t => new TestDto(
                    t.Id,
                    t.BatchId,
                    t.BatchId.HasValue && batches.ContainsKey(t.BatchId.Value) ? batches[t.BatchId.Value].Name :
                    (t.ClassId.HasValue && classes.ContainsKey(t.ClassId.Value) ? 
                        (t.SectionId.HasValue && sections.ContainsKey(t.SectionId.Value) ? $"{classes[t.ClassId.Value].Name} ({sections[t.SectionId.Value].Name})" : classes[t.ClassId.Value].Name) : ""),
                    t.Title,
                    t.Subject,
                    t.MaxMarks,
                    DateTime.SpecifyKind(t.TestDate, DateTimeKind.Utc),
                    0,
                    t.ClassId,
                    t.ClassId.HasValue && classes.ContainsKey(t.ClassId.Value) ? classes[t.ClassId.Value].Name : null,
                    t.SectionId,
                    t.SectionId.HasValue && sections.ContainsKey(t.SectionId.Value) ? sections[t.SectionId.Value].Name : null
                )).ToList();
            });

            return Ok(result);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = "Failed to schedule exams. Please try again.", detail = ex.Message });
        }
    }

    [HttpGet("{testId}/marks")]
    public async Task<ActionResult<List<StudentMarksEntryItem>>> GetTestMarks(Guid testId)
    {
        var marks = await _dbContext.TestMarks
            .AsNoTracking()
            .Where(m => m.TestId == testId)
            .Include(m => m.Student).ThenInclude(s => s!.Class)
            .Include(m => m.Student).ThenInclude(s => s!.Section)
            .Include(m => m.Student).ThenInclude(s => s!.Batch)
            .Select(m => new StudentMarksEntryItem(
                m.StudentId,
                m.Student != null ? m.Student.StudentName : "",
                m.Student != null ? m.Student.RollNumber : "",
                m.MarksObtained,
                m.IsAbsent,
                m.Remarks ?? "",
                m.Student != null && m.Student.Class != null ? m.Student.Class.Name : "",
                m.Student != null && m.Student.Section != null ? m.Student.Section.Name : "",
                m.Student != null && m.Student.Batch != null ? m.Student.Batch.Name : "",
                m.Student != null && m.Student.IsSchoolStudent,
                m.Student != null && m.Student.IsCoachingStudent,
                (m.Student != null && m.Student.IsSchoolStudent && m.Student.IsCoachingStudent) ? "School + Coaching" :
                (m.Student != null && m.Student.IsSchoolStudent) ? "School" :
                (m.Student != null && m.Student.IsCoachingStudent) ? "Coaching" : "General",
                m.Student != null && m.Student.IsSuspended,
                m.Student != null ? m.Student.SuspensionReason : null
            ))
            .ToListAsync();

        return Ok(marks);
    }

    [HttpDelete("{testId}")]
    public async Task<ActionResult> DeleteTest(Guid testId)
    {
        var test = await _dbContext.Tests.FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound("Test not found");

        if (!await HasTestPermissionAsync(test.BatchId.HasValue, MenuPermissionOperation.Delete))
        {
            return Forbid();
        }

        if (test.IsMarksLocked)
        {
            return BadRequest(new { message = "Cannot delete an examination session that is officially approved and locked. Unlock marks first if deletion is required." });
        }

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var marks = await _dbContext.TestMarks.Where(m => m.TestId == testId).ToListAsync();
            _dbContext.TestMarks.RemoveRange(marks);
            _dbContext.Tests.Remove(test);

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();
        });

        return Ok(new { message = "Test and associated marks deleted successfully." });
    }

    [HttpGet("{testId}/report")]
    public async Task<ActionResult<TestReportCardDto>> GetReportCard(Guid testId)
    {
        var test = await _dbContext.Tests
            .AsNoTracking()
            .Include(t => t.Batch)
            .Include(t => t.Branch)
            .Include(t => t.MarksList)
                .ThenInclude(m => m.Student)
                    .ThenInclude(s => s!.Class)
            .Include(t => t.MarksList)
                .ThenInclude(m => m.Student)
                    .ThenInclude(s => s!.Section)
            .Include(t => t.MarksList)
                .ThenInclude(m => m.Student)
                    .ThenInclude(s => s!.Batch)
            .FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound("Test not found");

        var activeMarks = test.MarksList
            .Where(m => m.Student?.IsSuspended != true)
            .OrderByDescending(m => m.IsAbsent ? decimal.MinValue : m.MarksObtained)
            .ToList();
        var suspendedMarks = test.MarksList
            .Where(m => m.Student?.IsSuspended == true)
            .ToList();

        int rankCounter = 0;
        var rankedList = activeMarks
            .Select(m =>
            {
                var s = m.Student;
                var isSchool = s?.IsSchoolStudent ?? false;
                var isCoaching = s?.IsCoachingStudent ?? false;
                string enrollmentType = (isSchool && isCoaching) ? "School + Coaching" :
                                        isSchool ? "School" :
                                        isCoaching ? "Coaching" : "General";

                var displayRoll = !string.IsNullOrWhiteSpace(s?.SchoolRollNumber)
                    ? s.SchoolRollNumber
                    : (!string.IsNullOrWhiteSpace(s?.RollNumber)
                        ? s.RollNumber
                        : (!string.IsNullOrWhiteSpace(s?.AdmissionNumber) ? s.AdmissionNumber : "—"));

                int assignedRank = m.IsAbsent ? 0 : ++rankCounter;

                return new StudentRankItem(
                    m.StudentId,
                    s?.StudentName ?? "",
                    displayRoll,
                    m.MarksObtained,
                    test.MaxMarks > 0 && !m.IsAbsent ? (m.MarksObtained / test.MaxMarks) * 100 : 0,
                    assignedRank,
                    m.IsAbsent,
                    m.Remarks ?? "",
                    s?.ParentWhatsAppPhone ?? "",
                    s?.ParentName ?? "",
                    s?.Class?.Name ?? "",
                    s?.Section?.Name ?? "",
                    s?.Batch?.Name ?? test.Batch?.Name ?? "",
                    isSchool,
                    isCoaching,
                    enrollmentType,
                    s?.SchoolRollNumber ?? "",
                    s?.CoachingRollNumber ?? "",
                    false,
                    null
                );
            })
            .Concat(suspendedMarks.Select(m =>
            {
                var s = m.Student;
                var isSchool = s?.IsSchoolStudent ?? false;
                var isCoaching = s?.IsCoachingStudent ?? false;
                string enrollmentType = (isSchool && isCoaching) ? "School + Coaching" :
                                        isSchool ? "School" :
                                        isCoaching ? "Coaching" : "General";
                var displayRoll = !string.IsNullOrWhiteSpace(s?.SchoolRollNumber)
                    ? s.SchoolRollNumber
                    : (!string.IsNullOrWhiteSpace(s?.RollNumber)
                        ? s.RollNumber
                        : (!string.IsNullOrWhiteSpace(s?.AdmissionNumber) ? s.AdmissionNumber : "—"));

                return new StudentRankItem(
                    m.StudentId,
                    s?.StudentName ?? "",
                    displayRoll,
                    0m,
                    0m,
                    0,
                    false,
                    "Withheld (Suspended)",
                    s?.ParentWhatsAppPhone ?? "",
                    s?.ParentName ?? "",
                    s?.Class?.Name ?? "",
                    s?.Section?.Name ?? "",
                    s?.Batch?.Name ?? test.Batch?.Name ?? "",
                    isSchool,
                    isCoaching,
                    enrollmentType,
                    s?.SchoolRollNumber ?? "",
                    s?.CoachingRollNumber ?? "",
                    true,
                    s?.SuspensionReason
                );
            }))
            .ToList();

        return Ok(new TestReportCardDto(
            test.Id,
            test.Title,
            test.Subject,
            test.MaxMarks,
            rankedList,
            test.Batch?.Name ?? "",
            test.Branch?.Name ?? "",
            test.TestDate
        ));
    }

    [HttpGet("{testId}/admit-cards")]
    public async Task<ActionResult<ExamAdmitCardDto>> GetAdmitCards(Guid testId)
    {
        var test = await _dbContext.Tests
            .AsNoTracking()
            .Include(t => t.Batch)
            .Include(t => t.Class)
            .Include(t => t.Section)
            .Include(t => t.Branch)
            .FirstOrDefaultAsync(t => t.Id == testId);

        if (test == null) return NotFound("Test not found");

        var studentsQuery = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.IsActive);

        if (test.BatchId.HasValue && test.BatchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BatchId == test.BatchId.Value);
        }
        else if (test.ClassId.HasValue && test.ClassId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.ClassId == test.ClassId.Value);
            if (test.SectionId.HasValue && test.SectionId.Value != Guid.Empty)
            {
                studentsQuery = studentsQuery.Where(s => s.SectionId == test.SectionId.Value);
            }
        }
        else
        {
            studentsQuery = studentsQuery.Where(s => false);
        }

        var students = await studentsQuery
            .OrderBy(s => s.RollNumber)
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        TimeZoneInfo istZone;
        try
        {
            istZone = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
        }
        catch
        {
            istZone = TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "India Standard Time", "IST");
        }

        var nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone);
        var currentMonthEndUtc = new DateTime(nowIst.Year, nowIst.Month, DateTime.DaysInMonth(nowIst.Year, nowIst.Month), 23, 59, 59, DateTimeKind.Utc);

        var examSetting = await _dbContext.ExamSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.TenantId == test.TenantId);
        var admitFeePolicy = !string.IsNullOrWhiteSpace(examSetting?.AdmitCardFeePolicy)
            ? examSetting!.AdmitCardFeePolicy
            : "StrictBlock";
        decimal maxAllowedDue = examSetting?.AdmitCardMaxAllowedDue ?? 0m;
        bool includeFutureDue = examSetting?.IncludeFutureInvoicesInAdmitCardDue ?? false;

        var duesQuery = _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == test.TenantId &&
                        studentIds.Contains(i.StudentId) &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceCategory != "Inventory");

        if (!includeFutureDue)
        {
            duesQuery = duesQuery.Where(i => i.DueDate <= currentMonthEndUtc);
        }

        var duesMap = await duesQuery
            .GroupBy(i => i.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                TotalDue = g.Sum(i => i.TotalAmount - i.PaidAmount)
            })
            .ToDictionaryAsync(x => x.StudentId, x => Math.Max(0m, x.TotalDue));

        var examDateUtc = DateTime.SpecifyKind(test.TestDate, DateTimeKind.Utc);
        var branchName = test.Branch?.Name ?? "Main Campus";

        var examDateIst = TimeZoneInfo.ConvertTimeFromUtc(examDateUtc, istZone);
        var reportingTime = examDateIst.AddMinutes(-15).ToString("hh:mm tt");

        string targetGroupName = test.Batch?.Name ??
            (test.Class != null
                ? (test.Section != null ? $"{test.Class.Name} ({test.Section.Name})" : test.Class.Name)
                : "General");

        var seatMap = await _dbContext.CoachingExamSeatAllocations
            .AsNoTracking()
            .Where(x => x.TestId == testId)
            .ToDictionaryAsync(x => x.StudentId, x => x);

        var studentCards = students.Select(s =>
        {
            var due = duesMap.TryGetValue(s.Id, out var d) ? d : 0m;
            bool hasFeeOverride = s.ExamFeeOverrideUntilDate.HasValue && s.ExamFeeOverrideUntilDate.Value.Date >= nowIst.Date;
            var isFeeCleared = due <= maxAllowedDue || hasFeeOverride;
            bool isCoachingBatchTest = test.BatchId.HasValue && test.BatchId.Value != Guid.Empty;
            var displayRoll = isCoachingBatchTest && !string.IsNullOrWhiteSpace(s.CoachingRollNumber)
                ? s.CoachingRollNumber
                : (!string.IsNullOrWhiteSpace(s.SchoolRollNumber)
                    ? s.SchoolRollNumber
                    : (!string.IsNullOrWhiteSpace(s.RollNumber)
                        ? s.RollNumber
                        : (!string.IsNullOrWhiteSpace(s.AdmissionNumber) ? s.AdmissionNumber : "001")));
            var examRoll = $"EXAM-{displayRoll}";

            string studentGroupName = s.Batch?.Name ??
                (s.Class != null
                    ? (s.Section != null ? $"{s.Class.Name} - {s.Section.Name}" : s.Class.Name)
                    : targetGroupName);

            seatMap.TryGetValue(s.Id, out var seat);
            var centerDisplay = seat != null && !string.IsNullOrWhiteSpace(seat.RoomName)
                ? $"{branchName} • {seat.RoomName} (Seat: {seat.SeatNumber})"
                : branchName;

            return new StudentAdmitCardItemDto(
                s.Id,
                s.StudentName,
                displayRoll,
                studentGroupName,
                s.ParentName ?? "",
                s.ParentWhatsAppPhone ?? "",
                s.ProfilePhoto,
                due,
                isFeeCleared,
                examRoll,
                centerDisplay,
                reportingTime,
                "1 Hour 30 Mins",
                seat?.RoomName,
                seat?.SeatNumber,
                s.IsSuspended,
                s.SuspensionReason,
                hasFeeOverride,
                hasFeeOverride ? s.ExamFeeOverrideUntilDate : null,
                hasFeeOverride ? s.ExamFeeOverrideRemarks : null
            );
        }).ToList();

        return Ok(new ExamAdmitCardDto(
            test.Id,
            test.Title,
            test.Subject,
            examDateUtc,
            test.MaxMarks,
            targetGroupName,
            branchName,
            studentCards,
            admitFeePolicy,
            maxAllowedDue,
            includeFutureDue
        ));
    }

    [HttpPost("bulk-marks")]
    public async Task<ActionResult> SaveBulkMarks([FromBody] BulkSaveMarksDto dto)
    {
        var test = await _dbContext.Tests.FirstOrDefaultAsync(t => t.Id == dto.TestId);
        if (test == null) return NotFound("Test not found");

        var isCoachingTest = test.BatchId.HasValue;
        var canEnterExamMarks = await HasAnyTestPermissionAsync(
            isCoachingTest,
            MenuPermissionOperation.Create, MenuPermissionOperation.Edit);
        if (!canEnterExamMarks)
        {
            return Forbid();
        }
        var canManageExamMarks = await HasTestPermissionAsync(isCoachingTest, MenuPermissionOperation.Edit);

        if (test.IsMarksLocked && !canManageExamMarks)
        {
            return BadRequest(new { message = "Marks for this exam have been officially approved and locked by the Principal/Administrator. Editing is prohibited." });
        }

        if (!canManageExamMarks)
        {
            if (!test.EvaluatorTeacherId.HasValue)
            {
                return BadRequest(new { message = "Answer sheets bundle has not yet been assigned by the administrator / exam coordinator." });
            }

            var user = await _dbContext.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
            var linkedTeacher = await _dbContext.Teachers.AsNoTracking().FirstOrDefaultAsync(t =>
                t.TenantId == _currentUser.TenantId && (t.UserId == _currentUser.UserId || (user != null && user.Email != null && t.Email == user.Email) || (user != null && user.FullName != null && t.FullName == user.FullName)));

            if (linkedTeacher != null && test.EvaluatorTeacherId.Value != linkedTeacher.Id)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "You are not designated as the evaluator teacher for this exam bundle." });
            }
        }

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<ActionResult>(async () =>
        {
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var tenantId = _currentUser.TenantId != Guid.Empty ? _currentUser.TenantId : test.TenantId;
            var requestedIds = dto.MarksList.Select(m => m.StudentId).Distinct().ToList();
            var suspendedIds = await _dbContext.Students
                .AsNoTracking()
                .Where(s => s.TenantId == tenantId && requestedIds.Contains(s.Id) && s.IsSuspended)
                .Select(s => s.Id)
                .ToHashSetAsync();

            var existing = await _dbContext.TestMarks.Where(m => m.TestId == dto.TestId).ToListAsync();
            var editableExisting = existing.Where(m => !suspendedIds.Contains(m.StudentId)).ToList();
            _dbContext.TestMarks.RemoveRange(editableExisting);
            await _dbContext.SaveChangesAsync();

            var sorted = dto.MarksList
                .Where(m => !suspendedIds.Contains(m.StudentId))
                .OrderByDescending(m => m.IsAbsent ? -1 : m.MarksObtained)
                .ToList();

            var entities = new List<TestMarks>();
            int currentRank = 1;

            foreach (var item in sorted)
            {
                var entity = new TestMarks
                {
                    TenantId = tenantId,
                    TestId = dto.TestId,
                    StudentId = item.StudentId,
                    MarksObtained = item.IsAbsent ? 0 : item.MarksObtained,
                    IsAbsent = item.IsAbsent,
                    Remarks = item.Remarks,
                    Rank = item.IsAbsent ? 0 : currentRank
                };

                entities.Add(entity);

                if (!item.IsAbsent) currentRank++;
            }

            if (dto.NotifyParentsViaWhatsApp)
            {
                var studentResults = new List<(string Name, decimal Marks, int Rank, bool Absent)>();

                foreach (var item in sorted)
                {
                    var entity = entities.First(e => e.StudentId == item.StudentId);
                    var student = await _dbContext.Students.FindAsync(item.StudentId);
                    if (student != null)
                    {
                        studentResults.Add((student.StudentName, item.MarksObtained, entity.Rank, item.IsAbsent));

                        if (!string.IsNullOrEmpty(student.ParentWhatsAppPhone))
                        {
                            await _whatsAppService.SendTestMarksReportAsync(
                                tenantId,
                                student.ParentWhatsAppPhone,
                                student.StudentName,
                                test.Title,
                                item.MarksObtained,
                                test.MaxMarks,
                                entity.Rank
                            );
                        }
                    }
                }

                // Automated Class WhatsApp Group Result Announcement
                var testClass = test.ClassId.HasValue ? await _dbContext.SchoolClasses.FindAsync(test.ClassId.Value) : null;
                var testBatch = test.BatchId.HasValue ? await _dbContext.Batches.FindAsync(test.BatchId.Value) : null;
                var groupTitle = testClass?.Name ?? testBatch?.Name ?? "Class Group";

                var sb = new System.Text.StringBuilder();
                sb.AppendLine($"📢 *AUTOMATED CLASS TEST RESULT: {test.Title.ToUpper()}*");
                sb.AppendLine($"• Subject: *{test.Subject}*");
                sb.AppendLine($"• Class / Batch: *{groupTitle}*");
                sb.AppendLine($"• Max Marks: *{test.MaxMarks}*");
                sb.AppendLine();
                sb.AppendLine($"🏆 *Class Scorecard / Leaderboard:*");

                foreach (var r in studentResults.OrderBy(s => s.Absent ? 1 : 0).ThenBy(s => s.Rank))
                {
                    if (r.Absent)
                        sb.AppendLine($"• {r.Name}: _ABSENT_");
                    else
                        sb.AppendLine($"• Rank #{r.Rank}: {r.Name} — *{r.Marks}/{test.MaxMarks}*");
                }

                sb.AppendLine();
                sb.AppendLine($"Congratulations to all students! Detailed report cards have been dispatched to parents.");

                _dbContext.WhatsAppLogs.Add(new WhatsAppLog
                {
                    TenantId = tenantId,
                    RecipientPhone = "CLASS-WHATSAPP-GROUP",
                    StudentName = groupTitle,
                    MessageType = MessageType.Announcement,
                    Content = sb.ToString().TrimEnd(),
                    Status = "Delivered",
                    SentAt = DateTime.UtcNow
                });
            }

            _dbContext.TestMarks.AddRange(entities);

            if (test.EvaluationStatus == "Scheduled" || test.EvaluationStatus == "CopiesUnderEvaluation" || test.EvaluationStatus == "EvaluationCompleted" || test.EvaluationStatus == "NeedsRevision")
            {
                test.EvaluationStatus = "MarksEntered";
            }

            await _dbContext.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new { message = $"Successfully saved marks for {entities.Count} students.", whatsappSent = dto.NotifyParentsViaWhatsApp });
        });
    }

    [HttpPut("{testId}/evaluation-workflow")]
    public async Task<ActionResult<object>> UpdateEvaluationWorkflow(Guid testId, [FromBody] UpdateTestEvaluationWorkflowDto dto)
    {
        var test = await _dbContext.Tests.FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound(new { message = "Test not found." });

        if (!await HasTestPermissionAsync(test.BatchId.HasValue, MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        if (test.IsMarksLocked)
        {
            return BadRequest(new { message = "Exam marks are locked. Cannot alter evaluation assignments." });
        }

        if (dto.EvaluatorTeacherId.HasValue && dto.EvaluatorTeacherId.Value != Guid.Empty)
        {
            var teacher = await _dbContext.Teachers.FindAsync(dto.EvaluatorTeacherId.Value);
            if (teacher == null) return NotFound(new { message = "Assigned teacher not found." });

            var isFnFSettled = await _dbContext.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.EvaluatorTeacherId.Value && (s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed"));
            if (isFnFSettled)
            {
                return BadRequest(new { message = $"Cannot assign copies to '{teacher.FullName}'. This faculty member has already completed Full & Final (FNF) settlement." });
            }
        }

        if (dto.EvaluationDueDate.HasValue && test.TestDate != default)
        {
            var examDateUtc = DateTime.SpecifyKind(test.TestDate, DateTimeKind.Utc).Date;
            var dueDateUtc = DateTime.SpecifyKind(dto.EvaluationDueDate.Value, DateTimeKind.Utc).Date;
            if (dueDateUtc < examDateUtc)
            {
                return BadRequest(new { message = $"Evaluation due date cannot be earlier than the examination date ({examDateUtc:yyyy-MM-dd})." });
            }
        }

        test.EvaluatorTeacherId = dto.EvaluatorTeacherId ?? test.EvaluatorTeacherId;

        if (!string.IsNullOrWhiteSpace(dto.EvaluationStatus))
        {
            var st = dto.EvaluationStatus.Trim();
            if (st.Equals("Evaluating", StringComparison.OrdinalIgnoreCase))
                test.EvaluationStatus = "CopiesUnderEvaluation";
            else if (st.Equals("CopiesReturned", StringComparison.OrdinalIgnoreCase))
                test.EvaluationStatus = "EvaluationCompleted";
            else
                test.EvaluationStatus = st;
        }
        else
        {
            test.EvaluationStatus = test.EvaluationStatus ?? "Scheduled";
        }

        test.EvaluationDueDate = dto.EvaluationDueDate ?? test.EvaluationDueDate;
        test.TotalCopiesIssued = dto.TotalCopiesIssued ?? test.TotalCopiesIssued;
        test.CopiesSubmittedDate = dto.CopiesSubmittedDate ?? test.CopiesSubmittedDate;
        test.EvaluationRemarks = dto.EvaluationRemarks ?? test.EvaluationRemarks;

        if (dto.CopiesSubmittedDate.HasValue && (test.EvaluationStatus == "CopiesUnderEvaluation" || test.EvaluationStatus == "Scheduled" || test.EvaluationStatus == "Evaluating"))
        {
            test.EvaluationStatus = "EvaluationCompleted";
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = "Evaluation bundle workflow updated successfully.",
            evaluationStatus = test.EvaluationStatus,
            evaluatorTeacherId = test.EvaluatorTeacherId,
            totalCopiesIssued = test.TotalCopiesIssued,
            evaluationDueDate = test.EvaluationDueDate,
            copiesSubmittedDate = test.CopiesSubmittedDate
        });
    }

    [HttpPut("{testId}/submit-for-approval")]
    public async Task<ActionResult<object>> SubmitForApproval(Guid testId)
    {
        var test = await _dbContext.Tests.Include(t => t.MarksList).FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound(new { message = "Test not found." });

        if (!await HasTestPermissionAsync(test.BatchId.HasValue, MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        if (test.MarksList.Count == 0)
        {
            return BadRequest(new { message = "Cannot submit for approval without entering student marks first." });
        }

        if (test.IsMarksLocked)
        {
            return BadRequest(new { message = "Marks are already locked and approved." });
        }

        test.EvaluationStatus = "SubmittedForApproval";
        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = "Marks submitted to Principal / Exam Cell for final verification and approval.",
            evaluationStatus = test.EvaluationStatus
        });
    }

    [HttpPut("{testId}/approve-and-lock")]
    public async Task<ActionResult<object>> ApproveAndLockMarks(Guid testId, [FromBody] ApproveAndLockTestMarksDto dto)
    {
        var test = await _dbContext.Tests.Include(t => t.MarksList).FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound(new { message = "Test not found." });

        if (!await HasTestPermissionAsync(test.BatchId.HasValue, MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        if (test.MarksList.Count == 0)
        {
            return BadRequest(new { message = "Cannot approve an exam with zero student marks." });
        }

        test.IsMarksLocked = true;
        test.EvaluationStatus = "MarksLocked";
        test.MarksLockedBy = User?.Identity?.Name ?? _currentUser.UserRole ?? "Principal / Admin";
        test.MarksLockedAt = DateTime.UtcNow;

        if (!string.IsNullOrWhiteSpace(dto?.Remarks))
        {
            test.EvaluationRemarks = string.IsNullOrWhiteSpace(test.EvaluationRemarks)
                ? $"Approved by {test.MarksLockedBy}: {dto.Remarks}"
                : $"{test.EvaluationRemarks} | Approved: {dto.Remarks}";
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = "Examination marks verified, officially approved, and locked. Results are now finalized.",
            evaluationStatus = test.EvaluationStatus,
            isMarksLocked = test.IsMarksLocked,
            lockedBy = test.MarksLockedBy,
            lockedAt = test.MarksLockedAt
        });
    }

    [HttpPut("{testId}/unlock-marks")]
    public async Task<ActionResult<object>> UnlockMarks(Guid testId, [FromBody] RejectTestMarksDto dto)
    {
        var test = await _dbContext.Tests.FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound(new { message = "Test not found." });

        if (!await HasTestPermissionAsync(test.BatchId.HasValue, MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        test.IsMarksLocked = false;
        test.EvaluationStatus = "NeedsRevision";
        test.MarksLockedBy = null;
        test.MarksLockedAt = null;

        if (!string.IsNullOrWhiteSpace(dto?.Reason))
        {
            test.EvaluationRemarks = string.IsNullOrWhiteSpace(test.EvaluationRemarks)
                ? $"Unlocked for revision: {dto.Reason}"
                : $"{test.EvaluationRemarks} | Unlocked: {dto.Reason}";
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = "Exam marks unlocked for revision.",
            evaluationStatus = test.EvaluationStatus,
            isMarksLocked = test.IsMarksLocked
        });
    }

    [HttpPut("{testId}/reject-revision")]
    public async Task<ActionResult<object>> RejectForRevision(Guid testId, [FromBody] RejectTestMarksDto dto)
    {
        var test = await _dbContext.Tests.FirstOrDefaultAsync(t => t.Id == testId);
        if (test == null) return NotFound(new { message = "Test not found." });

        if (!await HasTestPermissionAsync(test.BatchId.HasValue, MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        test.EvaluationStatus = "NeedsRevision";
        test.IsMarksLocked = false;
        test.EvaluationRemarks = !string.IsNullOrWhiteSpace(dto.Reason)
            ? $"Revision Requested: {dto.Reason}"
            : "Revision requested by Exam Cell / Principal.";

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = "Marks returned to evaluator teacher for re-checking / revision.",
            evaluationStatus = test.EvaluationStatus,
            evaluationRemarks = test.EvaluationRemarks
        });
    }

    [HttpGet("{testId}/award-sheet")]
    public async Task<ActionResult<TestAwardSheetDto>> GetAwardSheet(Guid testId)
    {
        var test = await _dbContext.Tests
            .AsNoTracking()
            .Include(t => t.Batch)
            .Include(t => t.Class)
            .Include(t => t.Section)
            .Include(t => t.EvaluatorTeacher)
            .FirstOrDefaultAsync(t => t.Id == testId);

        if (test == null) return NotFound(new { message = "Test not found." });

        List<TestAwardSheetItemDto> studentItems;

        if (test.BatchId.HasValue && test.BatchId.Value != Guid.Empty)
        {
            studentItems = await _dbContext.Students
                .AsNoTracking()
                .Where(s => s.BatchId == test.BatchId.Value && s.IsActive)
                .OrderBy(s => s.RollNumber)
                .Select(s => new TestAwardSheetItemDto(
                    s.Id,
                    s.RollNumber,
                    s.StudentName,
                    test.Batch != null ? test.Batch.Name : "Batch"
                ))
                .ToListAsync();
        }
        else if (test.ClassId.HasValue && test.ClassId.Value != Guid.Empty)
        {
            var q = _dbContext.Students.AsNoTracking().Where(s => s.ClassId == test.ClassId.Value && s.IsActive);
            if (test.SectionId.HasValue && test.SectionId.Value != Guid.Empty)
                q = q.Where(s => s.SectionId == test.SectionId.Value);

            studentItems = await q
                .OrderBy(s => s.RollNumber)
                .Select(s => new TestAwardSheetItemDto(
                    s.Id,
                    s.RollNumber,
                    s.StudentName,
                    test.Class != null ? test.Class.Name : "Class"
                ))
                .ToListAsync();
        }
        else
        {
            studentItems = new List<TestAwardSheetItemDto>();
        }

        var batchOrClassName = test.Batch != null ? test.Batch.Name :
                               test.Class != null ? (test.Section != null ? $"{test.Class.Name} - {test.Section.Name}" : test.Class.Name) : "General";

        var result = new TestAwardSheetDto(
            test.Id,
            test.Title,
            test.Subject,
            test.MaxMarks,
            test.TestDate,
            batchOrClassName,
            test.EvaluatorTeacher?.FullName ?? "Unassigned",
            test.EvaluatorTeacher?.PhoneNumber ?? "N/A",
            test.EvaluationDueDate,
            test.TotalCopiesIssued ?? studentItems.Count,
            studentItems
        );

        return Ok(result);
    }
}
