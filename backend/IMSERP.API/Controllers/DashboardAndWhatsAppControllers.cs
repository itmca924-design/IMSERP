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
public class DashboardController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;
    private readonly IMenuPermissionService _menuPermissions;

    public DashboardController(IIMSERPDbContext dbContext, ICurrentUserService currentUser, IMenuPermissionService menuPermissions)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
        _menuPermissions = menuPermissions;
    }

    [HttpGet("summary")]
    public async Task<ActionResult<DashboardSummaryDto>> GetSummary()
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

        var studentsQuery = isSuperAdmin ? _dbContext.Students.IgnoreQueryFilters() : _dbContext.Students;
        var batchesQuery = isSuperAdmin ? _dbContext.Batches.IgnoreQueryFilters() : _dbContext.Batches;
        var feePaymentsQuery = isSuperAdmin ? _dbContext.FeePayments.IgnoreQueryFilters() : _dbContext.FeePayments;
        var feeInvoicesQuery = isSuperAdmin ? _dbContext.FeeInvoices.IgnoreQueryFilters() : _dbContext.FeeInvoices;
        var testsQuery = isSuperAdmin ? _dbContext.Tests.IgnoreQueryFilters() : _dbContext.Tests;
        var whatsAppQuery = isSuperAdmin ? _dbContext.WhatsAppLogs.IgnoreQueryFilters() : _dbContext.WhatsAppLogs;
        var studentAttendancesQuery = isSuperAdmin ? _dbContext.StudentAttendances.IgnoreQueryFilters() : _dbContext.StudentAttendances;

        var totalStudents = await studentsQuery.CountAsync(s => s.IsActive);
        var activeBatches = await batchesQuery.CountAsync();
        
        var startOfMonth = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var totalFeeCollectedThisMonth = await feePaymentsQuery
            .Where(p => !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= startOfMonth)
            .SumAsync(p => (decimal?)p.AmountPaid) ?? 0;

        var pendingFeesTotal = await feeInvoicesQuery
            .Where(i => i.Status != InvoiceStatus.Paid)
            .SumAsync(i => (decimal?)(i.TotalAmount - i.PaidAmount)) ?? 0;

        var totalTestsConducted = await testsQuery.CountAsync();
        var whatsAppSent = await whatsAppQuery.CountAsync();

        // Top 10 Overdue / Pending students consolidated purely via SQL projection & aggregation
        var topOverdueStudentStats = await feeInvoicesQuery
            .AsNoTracking()
            .Where(i => i.Student != null &&
                        !i.Student.IsDeleted &&
                        i.Student.IsActive &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0 &&
                        (i.Status == InvoiceStatus.Overdue || i.DueDate <= DateTime.UtcNow || i.Status == InvoiceStatus.Pending || i.Status == InvoiceStatus.Partial))
            .GroupBy(i => i.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                TotalAmt = g.Sum(x => x.TotalAmount),
                PaidAmt = g.Sum(x => x.PaidAmount),
                DueAmt = g.Sum(x => x.TotalAmount - x.PaidAmount),
                LatestCreated = g.Max(x => x.CreatedAt),
                LatestDue = g.Max(x => x.DueDate),
                InvCount = g.Count(),
                HasOverdue = g.Any(x => x.Status == InvoiceStatus.Overdue || x.DueDate <= DateTime.UtcNow)
            })
            .OrderByDescending(x => x.LatestCreated)
            .ThenBy(x => x.LatestDue)
            .Take(10)
            .ToListAsync();

        var overdueInvoices = new List<FeeInvoiceDto>();
        if (topOverdueStudentStats.Count > 0)
        {
            var topStudentIds = topOverdueStudentStats.Select(x => x.StudentId).ToList();
            var repInvoices = await feeInvoicesQuery
                .AsNoTracking()
                .Where(i => topStudentIds.Contains(i.StudentId) &&
                            i.Status != InvoiceStatus.Paid &&
                            i.Status != InvoiceStatus.Cancelled &&
                            (i.TotalAmount - i.PaidAmount) > 0)
                .Select(i => new
                {
                    i.Id,
                    i.StudentId,
                    i.InvoiceNumber,
                    i.Title,
                    i.DueDate,
                    i.CreatedAt,
                    i.ClassName,
                    i.SectionName,
                    StudentName = i.Student != null ? i.Student.StudentName : "",
                    RollNumber = i.Student != null ? i.Student.RollNumber : "",
                    ParentWhatsAppPhone = i.Student != null ? i.Student.ParentWhatsAppPhone : "",
                    ProfilePhoto = i.Student != null ? i.Student.ProfilePhoto : null,
                    IsSchoolStudent = i.Student != null && i.Student.IsSchoolStudent,
                    IsCoachingStudent = i.Student != null && i.Student.IsCoachingStudent,
                    StudentClassName = i.Student != null && i.Student.Class != null ? i.Student.Class.Name : null,
                    StudentSectionName = i.Student != null && i.Student.Section != null ? i.Student.Section.Name : null,
                    StudentBatchName = i.Student != null && i.Student.Batch != null ? i.Student.Batch.Name : null
                })
                .ToListAsync();

            var repByStudent = repInvoices
                .GroupBy(i => i.StudentId)
                .ToDictionary(
                    g => g.Key,
                    g => g.OrderByDescending(x => x.DueDate).ThenByDescending(x => x.CreatedAt).First()
                );

            foreach (var stat in topOverdueStudentStats)
            {
                if (!repByStudent.TryGetValue(stat.StudentId, out var rep)) continue;

                var statusStr = stat.PaidAmt > 0
                    ? InvoiceStatus.Partial.ToString()
                    : (stat.HasOverdue ? InvoiceStatus.Overdue.ToString() : InvoiceStatus.Pending.ToString());

                string className = !string.IsNullOrEmpty(rep.ClassName)
                    ? (!string.IsNullOrEmpty(rep.SectionName) ? $"{rep.ClassName} ({rep.SectionName})" : rep.ClassName)
                    : (!string.IsNullOrEmpty(rep.StudentClassName)
                        ? (!string.IsNullOrEmpty(rep.StudentSectionName) ? $"{rep.StudentClassName} ({rep.StudentSectionName})" : rep.StudentClassName)
                        : (!string.IsNullOrEmpty(rep.StudentBatchName) ? rep.StudentBatchName : "General"));

                string scopeTag = (rep.IsSchoolStudent && rep.IsCoachingStudent) ? "School + Coaching" : (rep.IsCoachingStudent ? "Coaching" : "School");

                overdueInvoices.Add(new FeeInvoiceDto(
                    rep.Id,
                    rep.StudentId,
                    rep.StudentName,
                    rep.RollNumber,
                    rep.ParentWhatsAppPhone,
                    stat.InvCount > 1 ? $"{rep.InvoiceNumber} (+{stat.InvCount - 1})" : rep.InvoiceNumber,
                    stat.InvCount > 1 ? $"{stat.InvCount} Pending Invoices Consolidated" : rep.Title,
                    stat.TotalAmt,
                    stat.PaidAmt,
                    stat.DueAmt,
                    stat.LatestDue,
                    statusStr,
                    className,
                    rep.ProfilePhoto,
                    false,
                    null,
                    null,
                    rep.IsSchoolStudent,
                    rep.IsCoachingStudent,
                    scopeTag
                ));
            }
        }

        var recentTests = await testsQuery
            .AsNoTracking()
            .OrderByDescending(t => t.TestDate)
            .Take(5)
            .Select(t => new TestDto(
                t.Id,
                t.BatchId,
                t.Batch != null ? t.Batch.Name : (t.Class != null ? (t.Section != null ? $"{t.Class.Name} ({t.Section.Name})" : t.Class.Name) : "General"),
                t.Title,
                t.Subject,
                t.MaxMarks,
                t.TestDate,
                t.MarksList.Count,
                t.ClassId,
                t.Class != null ? t.Class.Name : null,
                t.SectionId,
                t.Section != null ? t.Section.Name : null
            )).ToListAsync();

        // Dynamic Chart Analytics from Database (SQL-side GroupBy & Aggregations)
        var now = DateTime.UtcNow;
        var sixMonthsAgoStart = new DateTime(now.AddMonths(-5).Year, now.AddMonths(-5).Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var monthlyBilledRaw = await feeInvoicesQuery
            .AsNoTracking()
            .Where(inv => inv.DueDate >= sixMonthsAgoStart)
            .GroupBy(inv => new { inv.DueDate.Year, inv.DueDate.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Amount = g.Sum(x => x.TotalAmount) })
            .ToListAsync();

        var monthlyCollectedRaw = await feePaymentsQuery
            .AsNoTracking()
            .Where(p => !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= sixMonthsAgoStart)
            .GroupBy(p => new { p.PaymentDate.Year, p.PaymentDate.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, Amount = g.Sum(x => x.AmountPaid) })
            .ToListAsync();

        // 1. Monthly Revenue & Collection Trend (Last 6 Months)
        var revenueTrends = new List<MonthlyRevenueTrendItemDto>();
        for (int i = 5; i >= 0; i--)
        {
            var targetDate = now.AddMonths(-i);
            int year = targetDate.Year;
            int month = targetDate.Month;
            string monthName = targetDate.ToString("MMM yyyy", System.Globalization.CultureInfo.InvariantCulture);

            decimal billed = monthlyBilledRaw
                .Where(inv => inv.Year == year && inv.Month == month)
                .Sum(inv => inv.Amount);

            decimal collected = monthlyCollectedRaw
                .Where(p => p.Year == year && p.Month == month)
                .Sum(p => p.Amount);

            revenueTrends.Add(new MonthlyRevenueTrendItemDto(monthName, year, month, billed, collected));
        }

        // 2. Batch-wise Student Enrollment Distribution (SQL projection without fetching full student rows)
        var batches = await batchesQuery
            .AsNoTracking()
            .Select(b => new { b.Id, b.Name, b.StandardMonthlyFee })
            .ToListAsync();

        var studentCountsByBatch = await studentsQuery
            .AsNoTracking()
            .Where(s => s.IsActive && s.BatchId != null)
            .GroupBy(s => s.BatchId!.Value)
            .Select(g => new { BatchId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.BatchId, x => x.Count);

        var batchDistributions = batches.Select(b =>
        {
            int count = studentCountsByBatch.TryGetValue(b.Id, out var c) ? c : 0;
            decimal potential = count * b.StandardMonthlyFee;
            return new BatchDistributionItemDto(b.Id, b.Name, count, b.StandardMonthlyFee, potential);
        }).OrderByDescending(x => x.StudentCount).ToList();

        // 3. Overall Fee Collection & Recovery Breakdown (Single SQL aggregate query)
        var invoiceTotals = await feeInvoicesQuery
            .AsNoTracking()
            .GroupBy(_ => 1)
            .Select(g => new
            {
                TotalBilled = g.Sum(i => i.TotalAmount),
                TotalPaid = g.Sum(i => i.PaidAmount)
            })
            .FirstOrDefaultAsync();

        decimal totalBilledAll = invoiceTotals?.TotalBilled ?? 0m;
        decimal totalPaidAll = invoiceTotals?.TotalPaid ?? 0m;
        decimal totalPendingAll = pendingFeesTotal;
        decimal recoveryRate = totalBilledAll > 0 ? Math.Round((totalPaidAll / totalBilledAll) * 100m, 1) : 0m;

        var feeBreakdown = new FeeCollectionBreakdownDto(totalBilledAll, totalPaidAll, totalPendingAll, recoveryRate);

        // 4. Today's Student Attendance Live Summary & Time (SQL group by status + top 1 latest timestamp)
        var today = DateTime.UtcNow.Date;
        var attendanceStatusCounts = await studentAttendancesQuery
            .AsNoTracking()
            .Where(a => a.AttendanceDate == today)
            .GroupBy(a => a.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        TodayAttendanceSummaryDto? todayAttendance = null;
        if (attendanceStatusCounts.Count > 0)
        {
            int presentCount = attendanceStatusCounts.Where(x => x.Status == TeacherAttendanceStatus.Present).Sum(x => x.Count);
            int absentCount = attendanceStatusCounts.Where(x => x.Status == TeacherAttendanceStatus.Absent).Sum(x => x.Count);
            int lateCount = attendanceStatusCounts.Where(x => x.Status == TeacherAttendanceStatus.Late).Sum(x => x.Count);
            int halfDayCount = attendanceStatusCounts.Where(x => x.Status == TeacherAttendanceStatus.HalfDay).Sum(x => x.Count);
            int totalMarked = attendanceStatusCounts.Sum(x => x.Count);
            decimal pct = totalMarked > 0 ? Math.Round((decimal)presentCount / totalMarked * 100m, 1) : 0m;

            var latest = await studentAttendancesQuery
                .AsNoTracking()
                .Where(a => a.AttendanceDate == today)
                .OrderByDescending(a => a.CapturedAt ?? a.CreatedAt)
                .Select(a => new
                {
                    a.CapturedAt,
                    a.CreatedAt,
                    BatchName = a.Student != null && a.Student.Batch != null ? a.Student.Batch.Name : null
                })
                .FirstOrDefaultAsync();

            string? lastTime = null;
            if (latest != null)
            {
                var rawDt = latest.CapturedAt ?? latest.CreatedAt;
                var utcDt = DateTime.SpecifyKind(rawDt, DateTimeKind.Utc);
                var istTime = utcDt.AddHours(5).AddMinutes(30);
                lastTime = istTime.ToString("hh:mm tt");
            }
            string? lastBatch = latest?.BatchName;

            todayAttendance = new TodayAttendanceSummaryDto(
                totalMarked,
                presentCount,
                absentCount,
                lateCount,
                halfDayCount,
                pct,
                lastTime,
                lastBatch
            );
        }

        return Ok(new DashboardSummaryDto(
            totalStudents,
            activeBatches,
            totalFeeCollectedThisMonth,
            pendingFeesTotal,
            totalTestsConducted,
            whatsAppSent,
            overdueInvoices,
            recentTests,
            revenueTrends,
            batchDistributions,
            feeBreakdown,
            todayAttendance
        ));
    }

    [HttpGet("urgent-fee-reminders")]
    public async Task<ActionResult<PagedResultDto<FeeInvoiceDto>>> GetUrgentFeeReminders(
        [FromQuery] int pageIndex = 0,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? search = null,
        [FromQuery] string? scope = null, // "All", "School", "Coaching"
        [FromQuery] Guid? classId = null,
        [FromQuery] string? sortField = null,
        [FromQuery] string? sortOrder = "desc")
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var tenantId = _currentUser.TenantId;
        var activeBranchId = _currentUser.BranchId;

        var feeInvoicesQuery = isSuperAdmin ? _dbContext.FeeInvoices.IgnoreQueryFilters() : _dbContext.FeeInvoices;

        var query = feeInvoicesQuery
            .AsNoTracking()
            .Where(i => i.Student != null &&
                        !i.Student.IsDeleted &&
                        i.Student.IsActive &&
                        i.Status != InvoiceStatus.Paid &&
                        i.Status != InvoiceStatus.Cancelled &&
                        (i.TotalAmount - i.PaidAmount) > 0 &&
                        (i.Status == InvoiceStatus.Overdue || i.DueDate <= DateTime.UtcNow || i.Status == InvoiceStatus.Pending || i.Status == InvoiceStatus.Partial));

        // Branch filtering per AGENTS.md
        if (activeBranchId.HasValue && !isSuperAdmin)
        {
            query = query.Where(i => i.BranchId == activeBranchId || (i.Student != null && i.Student.BranchId == activeBranchId));
        }

        // Division Scope filtering per AGENTS.md Tri-Modal Division Architecture
        if (!string.IsNullOrWhiteSpace(scope) && !scope.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(i => i.Student!.IsSchoolStudent);
            }
            else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(i => i.Student!.IsCoachingStudent);
            }
        }

        // Class / Batch filtering
        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(i => i.ClassId == classId || (i.Student != null && (i.Student.ClassId == classId || i.Student.BatchId == classId)));
        }

        // Search filtering (student name, roll no, invoice no, phone, class)
        var searchTermNorm = !string.IsNullOrWhiteSpace(search) ? search.Trim().ToLower() : null;
        if (!string.IsNullOrEmpty(searchTermNorm))
        {
            query = query.Where(i => (i.Student!.StudentName != null && i.Student.StudentName.ToLower().Contains(searchTermNorm)) ||
                                     (i.Student.RollNumber != null && i.Student.RollNumber.ToLower().Contains(searchTermNorm)) ||
                                     (i.InvoiceNumber != null && i.InvoiceNumber.ToLower().Contains(searchTermNorm)) ||
                                     (i.Student.ParentWhatsAppPhone != null && i.Student.ParentWhatsAppPhone.Contains(searchTermNorm)) ||
                                     (i.ClassName != null && i.ClassName.ToLower().Contains(searchTermNorm)) ||
                                     (i.Student.Class != null && i.Student.Class.Name.ToLower().Contains(searchTermNorm)) ||
                                     (i.Student.Batch != null && i.Student.Batch.Name.ToLower().Contains(searchTermNorm)));
        }

        var matchingInvoices = await query
            .Select(i => new
            {
                i.Id,
                i.StudentId,
                i.InvoiceNumber,
                i.Title,
                i.TotalAmount,
                i.PaidAmount,
                i.DueDate,
                i.CreatedAt,
                i.Status,
                i.ClassName,
                i.SectionName,
                StudentName = i.Student != null ? i.Student.StudentName : "",
                RollNumber = i.Student != null ? i.Student.RollNumber : "",
                ParentWhatsAppPhone = i.Student != null ? i.Student.ParentWhatsAppPhone : "",
                ProfilePhoto = i.Student != null ? i.Student.ProfilePhoto : null,
                IsSchoolStudent = i.Student != null && i.Student.IsSchoolStudent,
                IsCoachingStudent = i.Student != null && i.Student.IsCoachingStudent,
                StudentClassName = i.Student != null && i.Student.Class != null ? i.Student.Class.Name : null,
                StudentSectionName = i.Student != null && i.Student.Section != null ? i.Student.Section.Name : null,
                StudentBatchName = i.Student != null && i.Student.Batch != null ? i.Student.Batch.Name : null
            })
            .ToListAsync();

        // Check deduplication logs for today in IST - Student-Specific (Handles Siblings sharing parent phone)
        var todayStartUtc = GetTodayStartUtcInIst();
        var todayLogs = await _dbContext.WhatsAppLogs
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId &&
                        l.MessageType == MessageType.FeeReminder &&
                        l.SentAt >= todayStartUtc)
            .Select(l => new { l.RecipientPhone, l.StudentName, l.SentAt, l.Content })
            .ToListAsync();

        var remindedComposite = new HashSet<string>(
            todayLogs.Where(l => !string.IsNullOrWhiteSpace(l.StudentName))
                     .Select(l => $"{NormalizePhone(l.RecipientPhone)}::{l.StudentName.Trim().ToLower()}")
        );

        var remindedStudentNames = new HashSet<string>(
            todayLogs.Where(l => !string.IsNullOrWhiteSpace(l.StudentName))
                     .Select(l => l.StudentName.Trim().ToLower())
        );

        // Consolidate per StudentId so each student shows a single row with accurate total dues (including Partial + Pending) matching Student Ledger
        var groupedStudents = matchingInvoices
            .GroupBy(i => i.StudentId)
            .Select(g =>
            {
                var rep = g.OrderByDescending(x => x.DueDate).ThenByDescending(x => x.CreatedAt).First();
                var totalAmt = g.Sum(x => x.TotalAmount);
                var paidAmt = g.Sum(x => x.PaidAmount);
                var dueAmt = g.Sum(x => x.TotalAmount - x.PaidAmount);
                var latestCreatedAt = g.Max(x => x.CreatedAt);
                var latestDueDate = g.Max(x => x.DueDate);
                var invCount = g.Count();

                var phoneNorm = NormalizePhone(rep.ParentWhatsAppPhone);
                var nameNorm = rep.StudentName?.Trim().ToLower() ?? "";
                string compositeKey = $"{phoneNorm}::{nameNorm}";

                bool alreadyReminded = !string.IsNullOrEmpty(nameNorm) &&
                                       (remindedComposite.Contains(compositeKey) || remindedStudentNames.Contains(nameNorm));

                var logMatch = alreadyReminded
                    ? todayLogs.FirstOrDefault(l => l.StudentName.Trim().ToLower() == nameNorm)
                    : null;

                string className = !string.IsNullOrEmpty(rep.ClassName)
                    ? (!string.IsNullOrEmpty(rep.SectionName) ? $"{rep.ClassName} ({rep.SectionName})" : rep.ClassName)
                    : (!string.IsNullOrEmpty(rep.StudentClassName)
                        ? (!string.IsNullOrEmpty(rep.StudentSectionName) ? $"{rep.StudentClassName} ({rep.StudentSectionName})" : rep.StudentClassName)
                        : (!string.IsNullOrEmpty(rep.StudentBatchName) ? rep.StudentBatchName : "General"));

                bool isSchool = rep.IsSchoolStudent;
                bool isCoaching = rep.IsCoachingStudent;
                string scopeTag = (isSchool && isCoaching) ? "School + Coaching" : (isCoaching ? "Coaching" : "School");

                var statusStr = paidAmt > 0
                    ? InvoiceStatus.Partial.ToString()
                    : (g.Any(x => x.Status == InvoiceStatus.Overdue || x.DueDate <= DateTime.UtcNow) ? InvoiceStatus.Overdue.ToString() : InvoiceStatus.Pending.ToString());

                int searchRank = 0;
                if (!string.IsNullOrEmpty(searchTermNorm))
                {
                    var rollNorm = rep.RollNumber?.Trim().ToLower() ?? "";
                    if (nameNorm == searchTermNorm || rollNorm == searchTermNorm || g.Any(x => x.InvoiceNumber != null && x.InvoiceNumber.Trim().ToLower() == searchTermNorm))
                        searchRank = 0;
                    else if (nameNorm.StartsWith(searchTermNorm))
                        searchRank = 1;
                    else
                        searchRank = 2;
                }

                return new
                {
                    SearchRank = searchRank,
                    NameLength = nameNorm.Length,
                    StudentName = rep.StudentName ?? "",
                    ClassName = className,
                    DueAmount = dueAmt,
                    DueDate = latestDueDate,
                    CreatedAt = latestCreatedAt,
                    Dto = new FeeInvoiceDto(
                        rep.Id,
                        rep.StudentId,
                        rep.StudentName ?? "",
                        rep.RollNumber ?? "",
                        rep.ParentWhatsAppPhone ?? "",
                        invCount > 1 ? $"{rep.InvoiceNumber} (+{invCount - 1})" : rep.InvoiceNumber,
                        invCount > 1 ? $"{invCount} Pending Invoices Consolidated" : rep.Title,
                        totalAmt,
                        paidAmt,
                        dueAmt,
                        latestDueDate,
                        statusStr,
                        className,
                        rep.ProfilePhoto,
                        alreadyReminded,
                        logMatch != null ? DateTime.SpecifyKind(logMatch.SentAt, DateTimeKind.Utc) : null,
                        logMatch?.Content?.Contains("AI Voice") == true ? "Voice" : "WhatsApp",
                        isSchool,
                        isCoaching,
                        scopeTag
                    )
                };
            });

        // Sorting with Search Relevance Priority (Exact match first, StartsWith second, Contains last)
        bool isAsc = string.Equals(sortOrder, "asc", StringComparison.OrdinalIgnoreCase);
        var orderedStudents = !string.IsNullOrEmpty(searchTermNorm)
            ? groupedStudents.OrderBy(x => x.SearchRank).ThenBy(x => x.NameLength)
            : groupedStudents.OrderBy(x => 0);

        orderedStudents = (sortField?.ToLower()) switch
        {
            "studentname" => isAsc ? orderedStudents.ThenBy(x => x.StudentName) : orderedStudents.ThenByDescending(x => x.StudentName),
            "classname" => isAsc ? orderedStudents.ThenBy(x => x.ClassName) : orderedStudents.ThenByDescending(x => x.ClassName),
            "dueamount" => isAsc ? orderedStudents.ThenBy(x => x.DueAmount) : orderedStudents.ThenByDescending(x => x.DueAmount),
            "duedate" => isAsc ? orderedStudents.ThenBy(x => x.DueDate) : orderedStudents.ThenByDescending(x => x.DueDate),
            _ => isAsc ? orderedStudents.ThenBy(x => x.CreatedAt) : orderedStudents.ThenByDescending(x => x.CreatedAt)
        };

        var finalList = orderedStudents.ToList();
        var totalCount = finalList.Count;

        var items = finalList
            .Skip(pageIndex * pageSize)
            .Take(pageSize)
            .Select(x => x.Dto)
            .ToList();

        return Ok(new PagedResultDto<FeeInvoiceDto>(items, totalCount, pageIndex + 1, pageSize));
    }

    [HttpPost("log-reminder-dispatched")]
    public async Task<ActionResult> LogReminderDispatched([FromBody] LogReminderDispatchedDto req)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.Create) &&
            !await _menuPermissions.HasPermissionAsync("/fees", MenuPermissionOperation.Create))
        {
            return Forbid();
        }

        var log = new WhatsAppLog
        {
            TenantId = _currentUser.TenantId,
            RecipientPhone = req.RecipientPhone ?? "",
            StudentName = req.StudentName ?? "Student",
            MessageType = MessageType.FeeReminder,
            Content = $"Fee reminder ({req.ReminderType ?? "WhatsApp"}) dispatched for student {req.StudentName} by {_currentUser.Username ?? "Staff"}",
            Status = "Sent",
            SentAt = DateTime.UtcNow
        };

        _dbContext.WhatsAppLogs.Add(log);
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = "Reminder dispatch recorded successfully.", sentAt = log.SentAt });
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

    private static string NormalizePhone(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;
        var digits = new string(phone.Where(char.IsDigit).ToArray());
        if (digits.Length == 12 && digits.StartsWith("91")) return digits.Substring(2);
        if (digits.Length == 11 && digits.StartsWith("0")) return digits.Substring(1);
        return digits;
    }

    [HttpGet("student-summary")]
    public async Task<ActionResult<StudentDashboardSummaryDto>> GetStudentSummary()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Look up student by UserId or ParentUserId
        var student = await _dbContext.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => (s.UserId == userId || s.ParentUserId == userId) && s.TenantId == tenantId);

        if (student == null)
        {
            var user = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                student = await _dbContext.Students.AsNoTracking()
                    .Include(s => s.Class)
                    .Include(s => s.Section)
                    .Include(s => s.Batch)
                    .Include(s => s.Branch)
                    .FirstOrDefaultAsync(s => s.TenantId == tenantId && (
                        (!string.IsNullOrEmpty(user.PhoneNumber) && (s.ParentWhatsAppPhone == user.PhoneNumber || s.EmergencyContactPhone == user.PhoneNumber)) ||
                        (!string.IsNullOrEmpty(user.FullName) && s.StudentName == user.FullName)
                    ));
            }
        }

        if (student == null)
        {
            student = await _dbContext.Students.AsNoTracking()
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .Include(s => s.Branch)
                .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive);
        }

        if (student == null) return NotFound(new { message = "Student profile not found." });

        // Personal Attendance (SQL aggregate instead of loading all historical rows)
        var attendanceStats = await _dbContext.StudentAttendances.AsNoTracking()
            .Where(a => a.StudentId == student.Id)
            .GroupBy(a => a.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();
        int totalAttDays = attendanceStats.Sum(x => x.Count);
        int presentDays = attendanceStats.Where(x => x.Status == TeacherAttendanceStatus.Present).Sum(x => x.Count);
        int absentDays = attendanceStats.Where(x => x.Status == TeacherAttendanceStatus.Absent).Sum(x => x.Count);
        decimal attPct = totalAttDays > 0 ? Math.Round((decimal)presentDays / totalAttDays * 100m, 1) : 100m;
        string attStatus = attPct >= 85 ? "Excellent Attendance" : (attPct >= 75 ? "Good Standing" : "Attendance Warning (<75%)");

        // Personal Fees (Lightweight projection)
        var invoices = await _dbContext.FeeInvoices.AsNoTracking()
            .Where(i => i.StudentId == student.Id)
            .OrderByDescending(i => i.DueDate)
            .Select(i => new { i.TotalAmount, i.PaidAmount, i.Status, i.DueDate })
            .ToListAsync();
        decimal totalBilled = invoices.Sum(i => i.TotalAmount);
        decimal totalPaid = invoices.Sum(i => i.PaidAmount);
        decimal totalDue = invoices.Where(i => i.Status != InvoiceStatus.Paid).Sum(i => i.TotalAmount - i.PaidAmount);
        var nextDueInv = invoices.Where(i => i.Status != InvoiceStatus.Paid).OrderBy(i => i.DueDate).FirstOrDefault();
        DateTime? nextDueDate = nextDueInv?.DueDate;

        var lastPayment = await _dbContext.FeePayments.AsNoTracking()
            .Where(p => p.Invoice != null && p.Invoice.StudentId == student.Id)
            .OrderByDescending(p => p.PaymentDate)
            .Select(p => new { p.ReceiptNumber, p.AmountPaid, p.PaymentDate })
            .FirstOrDefaultAsync();
        string? lastReceiptNumber = lastPayment?.ReceiptNumber;
        decimal? lastPaymentAmount = lastPayment?.AmountPaid;
        DateTime? lastPaymentDate = lastPayment?.PaymentDate;

        // Upcoming Tests
        var today = DateTime.UtcNow.Date;
        var upcomingTests = await _dbContext.Tests.AsNoTracking()
            .Where(t => t.TenantId == tenantId && t.TestDate >= today &&
                ((student.ClassId.HasValue && t.ClassId == student.ClassId) ||
                 (student.BatchId.HasValue && t.BatchId == student.BatchId)))
            .OrderBy(t => t.TestDate)
            .Take(5)
            .Select(t => new StudentUpcomingTestDto(
                t.Id,
                t.Title,
                t.Subject,
                t.TestDate,
                t.MaxMarks,
                t.Class != null ? (t.Section != null ? $"{t.Class.Name} - {t.Section.Name}" : t.Class.Name) : (t.Batch != null ? t.Batch.Name : "General")
            ))
            .ToListAsync();

        var latestMark = await _dbContext.TestMarks.AsNoTracking()
            .Where(m => m.StudentId == student.Id && m.Test != null)
            .OrderByDescending(m => m.Test!.TestDate)
            .Select(m => new { m.MarksObtained, MaxMarks = m.Test!.MaxMarks, Subject = m.Test.Subject })
            .FirstOrDefaultAsync();
        decimal? latestTestPct = (latestMark != null && latestMark.MaxMarks > 0) ? Math.Round((latestMark.MarksObtained / latestMark.MaxMarks) * 100m, 1) : null;
        string? latestTestSubject = latestMark?.Subject;

        // Recent Homework
        var recentHomeworkRaw = await _dbContext.StudentHomeworks.AsNoTracking()
            .Where(h => h.TenantId == tenantId &&
                ((student.ClassId.HasValue && h.ClassId == student.ClassId) ||
                 (student.SectionId.HasValue && h.SectionId == student.SectionId) ||
                 (student.BatchId.HasValue && h.BatchId == student.BatchId)))
            .OrderByDescending(h => h.AssignedDate)
            .Take(5)
            .ToListAsync();
        var recentHomework = recentHomeworkRaw.Select(h => new StudentHomeworkItemDto(
            h.Id,
            !string.IsNullOrEmpty(h.SubjectName) ? h.SubjectName : (h.Class != null ? "Academic" : "General"),
            h.Title,
            h.Description ?? "",
            h.AssignedDate,
            h.DueDate,
            h.TeacherName ?? "Faculty"
        )).ToList();
        int pendingHomeworkCount = recentHomeworkRaw.Count(h => h.DueDate >= today);

        // Issued Library Books
        var issuedCircs = await _dbContext.LibraryCirculations.AsNoTracking()
            .Include(c => c.BookCopy)
            .ThenInclude(bc => bc!.Book)
            .Where(c => c.StudentId == student.Id && c.Status == "Issued")
            .ToListAsync();
        int issuedBooksCount = issuedCircs.Count;
        int overdueBooksCount = issuedCircs.Count(c => c.DueDate < DateTime.UtcNow);
        var issuedBooks = issuedCircs.Select(c => new StudentIssuedBookDto(
            c.Id,
            c.BookCopy?.Book?.Title ?? "Textbook",
            c.BookCopy?.AccessionNumber ?? "N/A",
            c.IssueDate,
            c.DueDate,
            c.DueDate < DateTime.UtcNow
        )).ToList();

        // Honors & Wall of Fame
        var honors = await _dbContext.StudentAchievements.AsNoTracking()
            .Where(a => a.StudentId == student.Id)
            .OrderByDescending(a => a.AwardDate)
            .ToListAsync();
        int totalAccoladesCount = honors.Count;
        var recentAccolades = honors.Take(3).Select(h => $"{h.Title} ({h.AwardLevel})").ToList();
        bool isStarPerformer = totalAccoladesCount >= 2 || attPct >= 95 || (latestTestPct.HasValue && latestTestPct.Value >= 90);
        string perfBadge = isStarPerformer ? "Star Scholar" : (attPct >= 80 ? "Consistent Performer" : "Active Learner");

        // Today's Routine
        var todayDow = DateTime.UtcNow.DayOfWeek.ToString();
        var routineRaw = await _dbContext.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Where(a => a.IsActive && student.SectionId.HasValue && a.SectionId == student.SectionId.Value &&
                        (!string.IsNullOrEmpty(a.DaysOfWeek) && a.DaysOfWeek.Contains(todayDow)))
            .OrderBy(a => a.TimeSlot)
            .ToListAsync();
        var todayRoutine = routineRaw.Select(r => new StudentTodayRoutineDto(
            r.TimeSlot ?? "Period",
            r.Subject,
            r.Teacher?.FullName ?? "Subject Faculty",
            r.TimeSlot ?? "Scheduled",
            "Classroom"
        )).ToList();

        // Recent Notices
        var noticesRaw = await _dbContext.SchoolNotices.AsNoTracking()
            .Where(n => n.TenantId == tenantId && n.IsActive && (n.TargetAudience == "All" || n.TargetAudience == "Students" || n.TargetAudience == "Parents"))
            .OrderByDescending(n => n.IsPinned)
            .ThenByDescending(n => n.CreatedAt)
            .Take(4)
            .ToListAsync();
        var recentNotices = noticesRaw.Select(n => new DashboardNoticeItemDto(
            n.Id, n.Title, n.Content, n.Category, n.CreatedAt, n.Priority
        )).ToList();

        return Ok(new StudentDashboardSummaryDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.AdmissionNumber,
            student.Class?.Name,
            student.Section?.Name,
            student.Batch?.Name,
            student.Branch?.Name,
            student.ProfilePhoto,
            isStarPerformer,
            perfBadge,
            totalAttDays,
            presentDays,
            absentDays,
            attPct,
            attStatus,
            totalBilled,
            totalPaid,
            totalDue,
            nextDueDate,
            lastReceiptNumber,
            lastPaymentAmount,
            lastPaymentDate,
            upcomingTests.Count,
            upcomingTests,
            latestTestPct,
            latestTestSubject,
            pendingHomeworkCount,
            recentHomework,
            issuedBooksCount,
            overdueBooksCount,
            issuedBooks,
            totalAccoladesCount,
            recentAccolades,
            todayRoutine,
            recentNotices
        ));
    }

    [HttpGet("teacher-summary")]
    public async Task<ActionResult<TeacherDashboardSummaryDto>> GetTeacherSummary()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        var teacher = await _dbContext.Teachers.AsNoTracking()
            .Include(t => t.Branch)
            .Include(t => t.BatchAssignments)
            .FirstOrDefaultAsync(t => t.UserId == userId && t.TenantId == tenantId);

        if (teacher == null)
        {
            var user = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                teacher = await _dbContext.Teachers.AsNoTracking()
                    .Include(t => t.Branch)
                    .Include(t => t.BatchAssignments)
                    .FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                        (!string.IsNullOrEmpty(user.PhoneNumber) && t.PhoneNumber == user.PhoneNumber) ||
                        (!string.IsNullOrEmpty(user.Email) && t.Email == user.Email) ||
                        (!string.IsNullOrEmpty(user.FullName) && t.FullName == user.FullName)
                    ));
            }
        }

        if (teacher == null)
        {
            teacher = await _dbContext.Teachers.AsNoTracking()
                .Include(t => t.Branch)
                .Include(t => t.BatchAssignments)
                .FirstOrDefaultAsync(t => t.TenantId == tenantId && t.IsActive);
        }

        if (teacher == null) return NotFound(new { message = "Teacher record not found." });

        // Timezone: Indian Standard Time (IST - Asia/Kolkata)
        TimeZoneInfo istZone;
        try { istZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { istZone = TimeZoneInfo.Utc; }

        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone);
        var today = istNow.Date;
        var todayDowFull = istNow.DayOfWeek.ToString();
        var todayDowShort = istNow.ToString("ddd", System.Globalization.CultureInfo.InvariantCulture);

        var assignments = await _dbContext.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Include(a => a.Batch)
            .Where(a => a.TeacherId == teacher.Id && a.IsActive)
            .ToListAsync();

        var todayLectures = assignments
            .Where(a => string.IsNullOrWhiteSpace(a.DaysOfWeek) ||
                        a.DaysOfWeek.Contains(todayDowFull, StringComparison.OrdinalIgnoreCase) ||
                        a.DaysOfWeek.Contains(todayDowShort, StringComparison.OrdinalIgnoreCase))
            .OrderBy(a => a.TimeSlot)
            .Select((a, idx) => new TeacherTodayLectureDto(
                $"Period {idx + 1}",
                a.Class != null ? (a.Section != null ? $"{a.Class.Name} ({a.Section.Name})" : a.Class.Name) : (a.Batch != null ? a.Batch.Name : "Class"),
                a.Subject,
                $"Room 10{idx + 1}",
                a.TimeSlot ?? "Scheduled"
            )).ToList();

        var assignedBatchNames = assignments
            .Select(a => a.Class != null ? (a.Section != null ? $"{a.Class.Name} - {a.Section.Name}" : a.Class.Name) : (a.Batch != null ? a.Batch.Name : a.Subject))
            .Distinct()
            .ToList();

        // Punch in status
        var teacherAttendanceToday = await _dbContext.TeacherAttendances.AsNoTracking()
            .FirstOrDefaultAsync(a => a.TeacherId == teacher.Id && a.AttendanceDate == today);
        bool hasPunchedIn = teacherAttendanceToday != null && teacherAttendanceToday.Status == TeacherAttendanceStatus.Present;
        string? punchTime = teacherAttendanceToday?.CheckInTime;

        // Pending Marks Entry Tests
        var batchIds = assignments.Where(a => a.BatchId.HasValue).Select(a => a.BatchId!.Value).Distinct().ToList();
        var classIds = assignments.Where(a => a.ClassId.HasValue).Select(a => a.ClassId!.Value).Distinct().ToList();
        var pendingTests = await _dbContext.Tests.AsNoTracking()
            .Where(t => t.TenantId == tenantId &&
                        ((t.BatchId.HasValue && batchIds.Contains(t.BatchId.Value)) || (t.ClassId.HasValue && classIds.Contains(t.ClassId.Value))) &&
                        !t.MarksList.Any())
            .OrderByDescending(t => t.TestDate)
            .Take(5)
            .Select(t => new TeacherPendingTestDto(
                t.Id,
                t.Title,
                t.Subject,
                t.Class != null ? t.Class.Name : (t.Batch != null ? t.Batch.Name : "Class"),
                t.TestDate
            ))
            .ToListAsync();

        // Homework this week
        var startOfWeek = today.AddDays(-(int)today.DayOfWeek);
        int homeworkCount = await _dbContext.StudentHomeworks.CountAsync(h => h.TenantId == tenantId && h.CreatedAt >= startOfWeek && (h.TeacherName == teacher.FullName || h.TeacherId == teacher.Id));

        // Notices
        var noticesRaw = await _dbContext.SchoolNotices.AsNoTracking()
            .Where(n => n.TenantId == tenantId && n.IsActive && (n.TargetAudience == "All" || n.TargetAudience == "Teachers"))
            .OrderByDescending(n => n.IsPinned)
            .ThenByDescending(n => n.CreatedAt)
            .Take(4)
            .ToListAsync();
        var recentNotices = noticesRaw.Select(n => new DashboardNoticeItemDto(
            n.Id, n.Title, n.Content, n.Category, n.CreatedAt, n.Priority
        )).ToList();

        return Ok(new TeacherDashboardSummaryDto(
            teacher.Id,
            teacher.FullName,
            teacher.EmployeeCode,
            teacher.Designation ?? "Faculty Member",
            teacher.Department,
            teacher.Branch?.Name,
            teacher.PhotoUrl,
            todayLectures.Count,
            todayLectures,
            assignedBatchNames.Count,
            assignedBatchNames,
            hasPunchedIn,
            punchTime,
            pendingTests.Count,
            pendingTests.Count,
            pendingTests,
            homeworkCount,
            12,
            6,
            recentNotices
        ));
    }

    [HttpGet("active-students-snapshot")]
    public async Task<IActionResult> GetActiveStudentsSnapshot([FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

        var studentsQuery = (isSuperAdmin ? _dbContext.Students.IgnoreQueryFilters() : _dbContext.Students)
            .AsNoTracking()
            .Where(s => !s.IsDeleted);

        var invoicesQuery = (isSuperAdmin ? _dbContext.FeeInvoices.IgnoreQueryFilters() : _dbContext.FeeInvoices)
            .AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Cancelled);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BranchId == branchId.Value);
            invoicesQuery = invoicesQuery.Where(i => i.BranchId == branchId.Value);
        }

        var allStudents = await studentsQuery
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Gender,
                s.ProfilePhoto,
                s.RollNumber,
                s.SchoolRollNumber,
                s.CoachingRollNumber,
                s.AdmissionNumber,
                s.IsActive,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.IsTransportStudent,
                s.IsHostelStudent,
                s.IsLibraryMember,
                s.JoiningDate,
                s.CreatedAt,
                s.ClassId,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionName = s.Section != null ? s.Section.Name : null,
                s.BatchId,
                BatchName = s.Batch != null ? s.Batch.Name : null
            })
            .ToListAsync();

        var activeStudents = allStudents.Where(s => s.IsActive).ToList();
        var totalLeft = allStudents.Count(s => !s.IsActive);

        var activeIds = activeStudents.Select(s => s.Id).ToHashSet();
        var invoiceStats = await invoicesQuery
            .Where(i => activeIds.Contains(i.StudentId))
            .GroupBy(i => i.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                InvoiceCount = g.Count(),
                PendingDues = g.Sum(x => x.Status != InvoiceStatus.Paid && (x.TotalAmount - x.PaidAmount) > 0 ? (x.TotalAmount - x.PaidAmount) : 0m)
            })
            .ToListAsync();

        var invMap = invoiceStats.ToDictionary(x => x.StudentId, x => x);

        var istNow = DateTime.UtcNow.AddMinutes(330);
        var currentIstYear = istNow.Year;
        var currentIstMonth = istNow.Month;

        // Build sibling lookup by normalized 10-digit guardian WhatsApp phone
        static string NormalizePhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
            var digits = new string(raw.Where(char.IsDigit).ToArray());
            if (digits.Length > 10) digits = digits[^10..];
            return digits.Length == 10 ? digits : string.Empty;
        }

        var familyGroups = activeStudents
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ClassName,
                s.SectionName,
                GroupLabel = !string.IsNullOrWhiteSpace(s.ClassName)
                    ? (string.IsNullOrWhiteSpace(s.SectionName) ? s.ClassName! : $"{s.ClassName}-{s.SectionName}")
                    : (!string.IsNullOrWhiteSpace(s.BatchName) ? s.BatchName! : ""),
                PhoneKey = NormalizePhone10(s.ParentWhatsAppPhone)
            })
            .Where(x => !string.IsNullOrEmpty(x.PhoneKey))
            .GroupBy(x => x.PhoneKey)
            .Where(g => g.Count() > 1)
            .ToDictionary(g => g.Key, g => g.ToList());

        int siblingFamiliesCount = familyGroups.Count;
        int studentsWithSiblingsCount = familyGroups.Values.Sum(list => list.Count);
        int studentsWithDuesCount = 0;

        int boysCount = 0, girlsCount = 0, otherGenderCount = 0;
        int newAdmissionsThisMonth = 0;
        int schoolOnlyCount = 0, coachingOnlyCount = 0, hybridCount = 0;
        int transportCount = 0, hostelCount = 0, libraryCount = 0;
        int missingPhoneCount = 0, missingPhotoCount = 0, awaitingFirstInvoiceCount = 0;
        decimal totalPendingDues = 0m;

        var roster = new List<object>(activeStudents.Count);
        var groupMap = new Dictionary<string, (string GroupKey, Guid? ClassId, string ClassName, string? SectionName, Guid? BatchId, string? BatchName, int Total, int Boys, int Girls, int Transport, decimal PendingDues, int AwaitingInvoice)>();

        foreach (var s in activeStudents)
        {
            var g = (s.Gender ?? "").Trim().ToLowerInvariant();
            bool isBoy = g == "male" || g == "boy" || g == "m";
            bool isGirl = g == "female" || g == "girl" || g == "f";
            if (isBoy) boysCount++;
            else if (isGirl) girlsCount++;
            else otherGenderCount++;

            var dojIst = s.JoiningDate.AddMinutes(330);
            if (dojIst.Year == currentIstYear && dojIst.Month == currentIstMonth)
                newAdmissionsThisMonth++;

            if (s.IsSchoolStudent && s.IsCoachingStudent) hybridCount++;
            else if (s.IsSchoolStudent) schoolOnlyCount++;
            else if (s.IsCoachingStudent) coachingOnlyCount++;

            if (s.IsTransportStudent) transportCount++;
            if (s.IsHostelStudent) hostelCount++;
            if (s.IsLibraryMember) libraryCount++;

            var phoneMissing = string.IsNullOrWhiteSpace(s.ParentWhatsAppPhone) || s.ParentWhatsAppPhone.Trim().Length < 8;
            var photoMissing = string.IsNullOrWhiteSpace(s.ProfilePhoto);
            if (phoneMissing) missingPhoneCount++;
            if (photoMissing) missingPhotoCount++;

            invMap.TryGetValue(s.Id, out var stInv);
            bool hasAnyInvoice = stInv != null && stInv.InvoiceCount > 0;
            decimal pendingDues = stInv?.PendingDues ?? 0m;
            if (!hasAnyInvoice) awaitingFirstInvoiceCount++;
            if (pendingDues > 0) studentsWithDuesCount++;
            totalPendingDues += pendingDues;

            var clsLabel = !string.IsNullOrWhiteSpace(s.ClassName)
                ? (string.IsNullOrWhiteSpace(s.SectionName) ? s.ClassName! : $"{s.ClassName} ({s.SectionName})")
                : (!string.IsNullOrWhiteSpace(s.BatchName) ? s.BatchName! : "Unassigned");

            var groupKey = s.ClassId.HasValue
                ? $"C:{s.ClassId}:{s.SectionName ?? ""}"
                : (s.BatchId.HasValue ? $"B:{s.BatchId}" : "UNASSIGNED");

            if (!groupMap.TryGetValue(groupKey, out var agg))
            {
                agg = (groupKey, s.ClassId, clsLabel, s.SectionName, s.BatchId, s.BatchName, 0, 0, 0, 0, 0m, 0);
            }
            groupMap[groupKey] = (
                agg.GroupKey,
                agg.ClassId,
                agg.ClassName,
                agg.SectionName,
                agg.BatchId,
                agg.BatchName,
                agg.Total + 1,
                agg.Boys + (isBoy ? 1 : 0),
                agg.Girls + (isGirl ? 1 : 0),
                agg.Transport + (s.IsTransportStudent ? 1 : 0),
                agg.PendingDues + pendingDues,
                agg.AwaitingInvoice + (!hasAnyInvoice ? 1 : 0)
            );

            var phoneKey = NormalizePhone10(s.ParentWhatsAppPhone);
            var siblings = (!string.IsNullOrEmpty(phoneKey) && familyGroups.TryGetValue(phoneKey, out var famMembers))
                ? famMembers
                    .Where(m => m.Id != s.Id)
                    .Select(m => new
                    {
                        id = m.Id,
                        studentName = m.StudentName,
                        className = m.ClassName,
                        sectionName = m.SectionName,
                        groupLabel = m.GroupLabel
                    })
                    .ToList()
                : null;

            roster.Add(new
            {
                id = s.Id,
                studentName = s.StudentName,
                parentName = s.ParentName,
                parentWhatsAppPhone = s.ParentWhatsAppPhone,
                gender = s.Gender,
                profilePhoto = s.ProfilePhoto,
                rollNumber = !string.IsNullOrWhiteSpace(s.SchoolRollNumber) ? s.SchoolRollNumber : (!string.IsNullOrWhiteSpace(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber),
                admissionNumber = s.AdmissionNumber,
                classId = s.ClassId,
                className = s.ClassName,
                sectionName = s.SectionName,
                batchId = s.BatchId,
                batchName = s.BatchName,
                groupLabel = clsLabel,
                groupKey,
                isSchoolStudent = s.IsSchoolStudent,
                isCoachingStudent = s.IsCoachingStudent,
                isTransportStudent = s.IsTransportStudent,
                isHostelStudent = s.IsHostelStudent,
                isLibraryMember = s.IsLibraryMember,
                joiningDate = s.JoiningDate,
                pendingDues,
                hasAnyInvoice,
                phoneMissing,
                photoMissing,
                siblings
            });
        }

        var classBreakdown = groupMap.Values
            .OrderByDescending(x => x.Total)
            .ThenBy(x => x.ClassName)
            .Select(x => new
            {
                groupKey = x.GroupKey,
                classId = x.ClassId,
                className = x.ClassName,
                sectionName = x.SectionName,
                batchId = x.BatchId,
                batchName = x.BatchName,
                totalStudents = x.Total,
                boys = x.Boys,
                girls = x.Girls,
                transportCount = x.Transport,
                pendingDues = x.PendingDues,
                awaitingInvoiceCount = x.AwaitingInvoice
            })
            .ToList();

        return Ok(new
        {
            totalActive = activeStudents.Count,
            totalLeft,
            boysCount,
            girlsCount,
            otherGenderCount,
            newAdmissionsThisMonth,
            currentMonthLabel = istNow.ToString("MMM yyyy"),
            schoolOnlyCount,
            coachingOnlyCount,
            hybridCount,
            transportCount,
            hostelCount,
            libraryCount,
            missingPhoneCount,
            missingPhotoCount,
            awaitingFirstInvoiceCount,
            siblingFamiliesCount,
            studentsWithSiblingsCount,
            studentsWithDuesCount,
            totalPendingDues,
            classBreakdown
        });
    }

    [HttpGet("active-students-roster")]
    public async Task<IActionResult> GetActiveStudentsRoster(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? groupKey = null,
        [FromQuery] string? healthFilter = "all",
        [FromQuery] string? sortBy = "studentName",
        [FromQuery] string? sortDir = "asc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 5, 100);

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

        var studentsQuery = (isSuperAdmin ? _dbContext.Students.IgnoreQueryFilters() : _dbContext.Students)
            .AsNoTracking()
            .Where(s => !s.IsDeleted && s.IsActive);

        var invoicesQuery = (isSuperAdmin ? _dbContext.FeeInvoices.IgnoreQueryFilters() : _dbContext.FeeInvoices)
            .AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Cancelled);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.BranchId == branchId.Value);
            invoicesQuery = invoicesQuery.Where(i => i.BranchId == branchId.Value);
        }

        var activeStudents = await studentsQuery
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Gender,
                s.ProfilePhoto,
                s.RollNumber,
                s.SchoolRollNumber,
                s.CoachingRollNumber,
                s.AdmissionNumber,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.IsTransportStudent,
                s.IsHostelStudent,
                s.IsLibraryMember,
                s.JoiningDate,
                s.ClassId,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionName = s.Section != null ? s.Section.Name : null,
                s.BatchId,
                BatchName = s.Batch != null ? s.Batch.Name : null
            })
            .ToListAsync();

        var activeIds = activeStudents.Select(s => s.Id).ToHashSet();
        var invoiceStats = await invoicesQuery
            .Where(i => activeIds.Contains(i.StudentId))
            .GroupBy(i => i.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                InvoiceCount = g.Count(),
                PendingDues = g.Sum(x => x.Status != InvoiceStatus.Paid && (x.TotalAmount - x.PaidAmount) > 0 ? (x.TotalAmount - x.PaidAmount) : 0m)
            })
            .ToListAsync();

        var invMap = invoiceStats.ToDictionary(x => x.StudentId, x => x);

        static string NormalizePhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
            var digits = new string(raw.Where(char.IsDigit).ToArray());
            if (digits.Length > 10) digits = digits[^10..];
            return digits.Length == 10 ? digits : string.Empty;
        }

        var familyGroups = activeStudents
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ClassName,
                s.SectionName,
                GroupLabel = !string.IsNullOrWhiteSpace(s.ClassName)
                    ? (string.IsNullOrWhiteSpace(s.SectionName) ? s.ClassName! : $"{s.ClassName}-{s.SectionName}")
                    : (!string.IsNullOrWhiteSpace(s.BatchName) ? s.BatchName! : ""),
                PhoneKey = NormalizePhone10(s.ParentWhatsAppPhone)
            })
            .Where(x => !string.IsNullOrEmpty(x.PhoneKey))
            .GroupBy(x => x.PhoneKey)
            .Where(g => g.Count() > 1)
            .ToDictionary(g => g.Key, g => g.ToList());

        var rows = activeStudents.Select(s =>
        {
            invMap.TryGetValue(s.Id, out var stInv);
            bool hasAnyInvoice = stInv != null && stInv.InvoiceCount > 0;
            decimal pendingDues = stInv?.PendingDues ?? 0m;
            bool phoneMissing = string.IsNullOrWhiteSpace(s.ParentWhatsAppPhone) || s.ParentWhatsAppPhone.Trim().Length < 8;
            bool photoMissing = string.IsNullOrWhiteSpace(s.ProfilePhoto);

            var clsLabel = !string.IsNullOrWhiteSpace(s.ClassName)
                ? (string.IsNullOrWhiteSpace(s.SectionName) ? s.ClassName! : $"{s.ClassName} ({s.SectionName})")
                : (!string.IsNullOrWhiteSpace(s.BatchName) ? s.BatchName! : "Unassigned");

            var gKey = s.ClassId.HasValue
                ? $"C:{s.ClassId}:{s.SectionName ?? ""}"
                : (s.BatchId.HasValue ? $"B:{s.BatchId}" : "UNASSIGNED");

            var phoneKey = NormalizePhone10(s.ParentWhatsAppPhone);
            var siblings = (!string.IsNullOrEmpty(phoneKey) && familyGroups.TryGetValue(phoneKey, out var famMembers))
                ? famMembers
                    .Where(m => m.Id != s.Id)
                    .Select(m => new
                    {
                        id = m.Id,
                        studentName = m.StudentName,
                        className = m.ClassName,
                        sectionName = m.SectionName,
                        groupLabel = m.GroupLabel
                    })
                    .ToList()
                : null;

            return new
            {
                id = s.Id,
                studentName = s.StudentName ?? "",
                parentName = s.ParentName ?? "",
                parentWhatsAppPhone = s.ParentWhatsAppPhone ?? "",
                gender = s.Gender,
                profilePhoto = s.ProfilePhoto,
                rollNumber = !string.IsNullOrWhiteSpace(s.SchoolRollNumber) ? s.SchoolRollNumber : (!string.IsNullOrWhiteSpace(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber),
                admissionNumber = s.AdmissionNumber,
                classId = s.ClassId,
                className = s.ClassName,
                sectionName = s.SectionName,
                batchId = s.BatchId,
                batchName = s.BatchName,
                groupLabel = clsLabel,
                groupKey = gKey,
                isSchoolStudent = s.IsSchoolStudent,
                isCoachingStudent = s.IsCoachingStudent,
                isTransportStudent = s.IsTransportStudent,
                isHostelStudent = s.IsHostelStudent,
                isLibraryMember = s.IsLibraryMember,
                joiningDate = s.JoiningDate,
                pendingDues,
                hasAnyInvoice,
                phoneMissing,
                photoMissing,
                siblings
            };
        });

        // 1. Server-side Class / Group filter
        if (!string.IsNullOrWhiteSpace(groupKey))
        {
            var gk = groupKey.Trim();
            rows = rows.Where(r => string.Equals(r.groupKey, gk, StringComparison.OrdinalIgnoreCase));
        }

        // 2. Server-side Health / Quick filter
        var hf = (healthFilter ?? "all").Trim().ToLowerInvariant();
        rows = hf switch
        {
            "has_dues" => rows.Where(r => r.pendingDues > 0),
            "has_siblings" => rows.Where(r => r.siblings != null && r.siblings.Count > 0),
            "awaiting_invoice" => rows.Where(r => !r.hasAnyInvoice),
            "transport" => rows.Where(r => r.isTransportStudent),
            "missing_phone" => rows.Where(r => r.phoneMissing),
            "missing_photo" => rows.Where(r => r.photoMissing),
            _ => rows
        };

        // 3. Server-side Search
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            var qDigits = new string(q.Where(char.IsDigit).ToArray());
            rows = rows.Where(r =>
                r.studentName.ToLowerInvariant().Contains(q) ||
                r.parentName.ToLowerInvariant().Contains(q) ||
                (r.rollNumber ?? "").ToLowerInvariant().Contains(q) ||
                (r.admissionNumber ?? "").ToLowerInvariant().Contains(q) ||
                r.groupLabel.ToLowerInvariant().Contains(q) ||
                r.parentWhatsAppPhone.ToLowerInvariant().Contains(q) ||
                (qDigits.Length >= 4 && new string(r.parentWhatsAppPhone.Where(char.IsDigit).ToArray()).Contains(qDigits))
            );
        }

        // 4. Server-side Sorting
        bool desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var sb = (sortBy ?? "studentName").Trim().ToLowerInvariant();
        rows = sb switch
        {
            "classname" or "grouplabel" => desc
                ? rows.OrderByDescending(r => r.groupLabel).ThenBy(r => r.studentName)
                : rows.OrderBy(r => r.groupLabel).ThenBy(r => r.studentName),
            "parentname" => desc
                ? rows.OrderByDescending(r => r.parentName).ThenBy(r => r.studentName)
                : rows.OrderBy(r => r.parentName).ThenBy(r => r.studentName),
            "pendingdues" => desc
                ? rows.OrderByDescending(r => r.pendingDues).ThenBy(r => r.studentName)
                : rows.OrderBy(r => r.pendingDues).ThenBy(r => r.studentName),
            _ => desc
                ? rows.OrderByDescending(r => r.studentName)
                : rows.OrderBy(r => r.studentName)
        };

        var filteredList = rows.ToList();
        var totalCount = filteredList.Count;
        var items = filteredList
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return Ok(new
        {
            items,
            totalCount,
            page,
            pageSize
        });
    }

    [HttpGet("monthly-collection-snapshot")]
    public async Task<IActionResult> GetMonthlyCollectionSnapshot([FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var startOfMonth = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var istNow = DateTime.UtcNow.AddMinutes(330);
        var istTodayStartUtc = new DateTime(istNow.Year, istNow.Month, istNow.Day, 0, 0, 0, DateTimeKind.Utc).AddMinutes(-330);

        var paymentsQuery = (isSuperAdmin ? _dbContext.FeePayments.IgnoreQueryFilters() : _dbContext.FeePayments)
            .AsNoTracking()
            .Where(p => !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= startOfMonth);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
            paymentsQuery = paymentsQuery.Where(p => p.BranchId == branchId.Value);

        var rawPayments = await paymentsQuery
            .Select(p => new
            {
                p.Id,
                p.AmountPaid,
                p.Mode,
                p.PaymentDate,
                ClassId = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.ClassId : null,
                ClassName = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Class != null
                    ? p.Invoice.Student.Class.Name
                    : (p.Invoice != null ? p.Invoice.ClassName : null),
                SectionName = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Section != null
                    ? p.Invoice.Student.Section.Name
                    : (p.Invoice != null ? p.Invoice.SectionName : null),
                BatchId = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.BatchId : null,
                BatchName = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Batch != null
                    ? p.Invoice.Student.Batch.Name
                    : null
            })
            .ToListAsync();

        static string BucketMode(PaymentMode mode) => mode switch
        {
            PaymentMode.Cash => "cash",
            PaymentMode.UPI => "upi",
            PaymentMode.Card => "bank",
            PaymentMode.BankTransfer => "bank",
            PaymentMode.Cheque => "bank",
            _ => "other"
        };

        decimal totalCollected = 0m, todayCollected = 0m;
        int todayReceipts = 0;
        decimal cashTotal = 0m, upiTotal = 0m, bankTotal = 0m, otherTotal = 0m;
        int cashCount = 0, upiCount = 0, bankCount = 0, otherCount = 0;

        var classMap = new Dictionary<string, (string GroupKey, string ClassName, int Receipts, decimal Cash, decimal Digital, decimal Total)>();

        foreach (var p in rawPayments)
        {
            totalCollected += p.AmountPaid;
            if (p.PaymentDate >= istTodayStartUtc)
            {
                todayCollected += p.AmountPaid;
                todayReceipts++;
            }

            var mb = BucketMode(p.Mode);
            if (mb == "cash") { cashTotal += p.AmountPaid; cashCount++; }
            else if (mb == "upi") { upiTotal += p.AmountPaid; upiCount++; }
            else if (mb == "bank") { bankTotal += p.AmountPaid; bankCount++; }
            else { otherTotal += p.AmountPaid; otherCount++; }

            var clsLabel = !string.IsNullOrWhiteSpace(p.ClassName)
                ? (string.IsNullOrWhiteSpace(p.SectionName) ? p.ClassName! : $"{p.ClassName} ({p.SectionName})")
                : (!string.IsNullOrWhiteSpace(p.BatchName) ? p.BatchName! : "General / Other");

            var gKey = p.ClassId.HasValue
                ? $"C:{p.ClassId}:{p.SectionName ?? ""}"
                : (p.BatchId.HasValue ? $"B:{p.BatchId}" : $"L:{clsLabel}");

            if (!classMap.TryGetValue(gKey, out var agg))
                agg = (gKey, clsLabel, 0, 0m, 0m, 0m);

            classMap[gKey] = (
                agg.GroupKey,
                agg.ClassName,
                agg.Receipts + 1,
                agg.Cash + (mb == "cash" ? p.AmountPaid : 0m),
                agg.Digital + (mb != "cash" ? p.AmountPaid : 0m),
                agg.Total + p.AmountPaid
            );
        }

        var classBreakdown = classMap.Values
            .OrderByDescending(x => x.Total)
            .ThenBy(x => x.ClassName)
            .Select(x => new
            {
                groupKey = x.GroupKey,
                className = x.ClassName,
                receiptsCount = x.Receipts,
                cashAmount = x.Cash,
                digitalAmount = x.Digital,
                totalAmount = x.Total
            })
            .ToList();

        return Ok(new
        {
            monthLabel = istNow.ToString("MMMM yyyy"),
            totalCollected,
            totalReceipts = rawPayments.Count,
            todayCollected,
            todayReceipts,
            cashTotal,
            cashCount,
            upiTotal,
            upiCount,
            bankTotal,
            bankCount,
            otherTotal,
            otherCount,
            averageReceipt = rawPayments.Count > 0 ? Math.Round(totalCollected / rawPayments.Count, 0) : 0m,
            classBreakdown
        });
    }

    [HttpGet("monthly-collection-receipts")]
    public async Task<IActionResult> GetMonthlyCollectionReceipts(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? groupKey = null,
        [FromQuery] string? mode = "all",
        [FromQuery] string? dateScope = "month",
        [FromQuery] string? sortBy = "paymentDate",
        [FromQuery] string? sortDir = "desc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 5, 100);

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var startOfMonth = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var istNow = DateTime.UtcNow.AddMinutes(330);
        var istTodayStartUtc = new DateTime(istNow.Year, istNow.Month, istNow.Day, 0, 0, 0, DateTimeKind.Utc).AddMinutes(-330);
        var last7StartUtc = istTodayStartUtc.AddDays(-6);

        var paymentsQuery = (isSuperAdmin ? _dbContext.FeePayments.IgnoreQueryFilters() : _dbContext.FeePayments)
            .AsNoTracking()
            .Where(p => !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= startOfMonth);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
            paymentsQuery = paymentsQuery.Where(p => p.BranchId == branchId.Value);

        var ds = (dateScope ?? "month").Trim().ToLowerInvariant();
        if (ds == "today")
            paymentsQuery = paymentsQuery.Where(p => p.PaymentDate >= istTodayStartUtc);
        else if (ds == "last7")
            paymentsQuery = paymentsQuery.Where(p => p.PaymentDate >= last7StartUtc);

        var rawPayments = await paymentsQuery
            .Select(p => new
            {
                p.Id,
                p.ReceiptNumber,
                p.AmountPaid,
                p.Mode,
                p.TransactionRef,
                p.UpiRrn,
                p.PaymentDate,
                p.Remarks,
                InvoiceTitle = p.Invoice != null ? p.Invoice.Title : null,
                StudentId = p.Invoice != null ? p.Invoice.StudentId : Guid.Empty,
                StudentName = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.StudentName : "Student",
                ParentName = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.ParentName : null,
                ParentWhatsAppPhone = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.ParentWhatsAppPhone : null,
                Gender = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.Gender : null,
                ProfilePhoto = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.ProfilePhoto : null,
                ClassId = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.ClassId : null,
                ClassName = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Class != null
                    ? p.Invoice.Student.Class.Name
                    : (p.Invoice != null ? p.Invoice.ClassName : null),
                SectionName = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Section != null
                    ? p.Invoice.Student.Section.Name
                    : (p.Invoice != null ? p.Invoice.SectionName : null),
                BatchId = p.Invoice != null && p.Invoice.Student != null ? p.Invoice.Student.BatchId : null,
                BatchName = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.Batch != null
                    ? p.Invoice.Student.Batch.Name
                    : null
            })
            .ToListAsync();

        static string BucketMode(PaymentMode m) => m switch
        {
            PaymentMode.Cash => "cash",
            PaymentMode.UPI => "upi",
            PaymentMode.Card => "bank",
            PaymentMode.BankTransfer => "bank",
            PaymentMode.Cheque => "bank",
            _ => "other"
        };

        var rows = rawPayments.Select(p =>
        {
            var clsLabel = !string.IsNullOrWhiteSpace(p.ClassName)
                ? (string.IsNullOrWhiteSpace(p.SectionName) ? p.ClassName! : $"{p.ClassName} ({p.SectionName})")
                : (!string.IsNullOrWhiteSpace(p.BatchName) ? p.BatchName! : "General / Other");

            var gKey = p.ClassId.HasValue
                ? $"C:{p.ClassId}:{p.SectionName ?? ""}"
                : (p.BatchId.HasValue ? $"B:{p.BatchId}" : $"L:{clsLabel}");

            var modeBucket = BucketMode(p.Mode);
            return new
            {
                id = p.Id,
                studentId = p.StudentId,
                studentName = p.StudentName ?? "Student",
                parentName = p.ParentName ?? "",
                parentWhatsAppPhone = p.ParentWhatsAppPhone ?? "",
                gender = p.Gender,
                profilePhoto = p.ProfilePhoto,
                receiptNumber = p.ReceiptNumber ?? "",
                invoiceTitle = p.InvoiceTitle ?? "",
                amountPaid = p.AmountPaid,
                mode = p.Mode.ToString(),
                modeBucket,
                referenceNo = !string.IsNullOrWhiteSpace(p.UpiRrn) ? p.UpiRrn : (p.TransactionRef ?? ""),
                paymentDate = p.PaymentDate,
                groupLabel = clsLabel,
                groupKey = gKey
            };
        });

        if (!string.IsNullOrWhiteSpace(groupKey))
        {
            var gk = groupKey.Trim();
            rows = rows.Where(r => string.Equals(r.groupKey, gk, StringComparison.OrdinalIgnoreCase));
        }

        var mf = (mode ?? "all").Trim().ToLowerInvariant();
        if (mf != "all")
            rows = rows.Where(r => r.modeBucket == mf);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            var qDigits = new string(q.Where(char.IsDigit).ToArray());
            rows = rows.Where(r =>
                r.studentName.ToLowerInvariant().Contains(q) ||
                r.parentName.ToLowerInvariant().Contains(q) ||
                r.receiptNumber.ToLowerInvariant().Contains(q) ||
                r.referenceNo.ToLowerInvariant().Contains(q) ||
                r.groupLabel.ToLowerInvariant().Contains(q) ||
                r.invoiceTitle.ToLowerInvariant().Contains(q) ||
                r.parentWhatsAppPhone.ToLowerInvariant().Contains(q) ||
                (qDigits.Length >= 4 && new string(r.parentWhatsAppPhone.Where(char.IsDigit).ToArray()).Contains(qDigits))
            );
        }

        bool desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var sb = (sortBy ?? "paymentDate").Trim().ToLowerInvariant();
        rows = sb switch
        {
            "studentname" => desc ? rows.OrderByDescending(r => r.studentName) : rows.OrderBy(r => r.studentName),
            "classname" or "grouplabel" => desc ? rows.OrderByDescending(r => r.groupLabel).ThenByDescending(r => r.paymentDate) : rows.OrderBy(r => r.groupLabel).ThenByDescending(r => r.paymentDate),
            "amountpaid" => desc ? rows.OrderByDescending(r => r.amountPaid).ThenByDescending(r => r.paymentDate) : rows.OrderBy(r => r.amountPaid).ThenByDescending(r => r.paymentDate),
            "mode" => desc ? rows.OrderByDescending(r => r.mode).ThenByDescending(r => r.paymentDate) : rows.OrderBy(r => r.mode).ThenByDescending(r => r.paymentDate),
            _ => desc ? rows.OrderByDescending(r => r.paymentDate) : rows.OrderBy(r => r.paymentDate)
        };

        var list = rows.ToList();
        return Ok(new
        {
            items = list.Skip((page - 1) * pageSize).Take(pageSize).ToList(),
            totalCount = list.Count,
            filteredAmount = list.Sum(x => x.amountPaid),
            page,
            pageSize
        });
    }

    [HttpGet("pending-dues-snapshot")]
    public async Task<IActionResult> GetPendingDuesSnapshot([FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var nowUtc = DateTime.UtcNow;

        var invoicesQuery = (isSuperAdmin ? _dbContext.FeeInvoices.IgnoreQueryFilters() : _dbContext.FeeInvoices)
            .AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Cancelled);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
            invoicesQuery = invoicesQuery.Where(i => i.BranchId == branchId.Value);

        var allTotals = await invoicesQuery
            .GroupBy(_ => 1)
            .Select(g => new
            {
                TotalBilled = g.Sum(x => (decimal?)x.TotalAmount) ?? 0m,
                TotalPaid = g.Sum(x => (decimal?)x.PaidAmount) ?? 0m
            })
            .FirstOrDefaultAsync();

        var unpaidInvoices = await invoicesQuery
            .Where(i => i.Status != InvoiceStatus.Paid && (i.TotalAmount - i.PaidAmount) > 0)
            .Select(i => new
            {
                i.Id,
                i.StudentId,
                i.TotalAmount,
                i.PaidAmount,
                Balance = i.TotalAmount - i.PaidAmount,
                i.DueDate,
                StudentActive = i.Student != null && !i.Student.IsDeleted && i.Student.IsActive,
                ClassId = i.Student != null ? i.Student.ClassId : null,
                ClassName = i.Student != null && i.Student.Class != null ? i.Student.Class.Name : i.ClassName,
                SectionName = i.Student != null && i.Student.Section != null ? i.Student.Section.Name : i.SectionName,
                BatchId = i.Student != null ? i.Student.BatchId : null,
                BatchName = i.Student != null && i.Student.Batch != null ? i.Student.Batch.Name : null
            })
            .ToListAsync();

        decimal totalPendingDues = 0m, overdueAmount = 0m;
        int overdueInvoicesCount = 0;

        decimal curAmt = 0m, d1_30Amt = 0m, d31_60Amt = 0m, d60PlusAmt = 0m;
        var curStudents = new HashSet<Guid>();
        var d1_30Students = new HashSet<Guid>();
        var d31_60Students = new HashSet<Guid>();
        var d60PlusStudents = new HashSet<Guid>();

        var studentAgg = new Dictionary<Guid, (decimal Balance, decimal Paid, decimal OverdueAmt, DateTime OldestDue, int InvCount, string GroupKey, string ClassName)>();

        foreach (var inv in unpaidInvoices)
        {
            totalPendingDues += inv.Balance;
            int overdueDays = (int)Math.Floor((nowUtc.Date - inv.DueDate.Date).TotalDays);
            bool isOverdue = overdueDays > 0;
            if (isOverdue)
            {
                overdueAmount += inv.Balance;
                overdueInvoicesCount++;
            }

            if (overdueDays <= 0) { curAmt += inv.Balance; curStudents.Add(inv.StudentId); }
            else if (overdueDays <= 30) { d1_30Amt += inv.Balance; d1_30Students.Add(inv.StudentId); }
            else if (overdueDays <= 60) { d31_60Amt += inv.Balance; d31_60Students.Add(inv.StudentId); }
            else { d60PlusAmt += inv.Balance; d60PlusStudents.Add(inv.StudentId); }

            var clsLabel = !string.IsNullOrWhiteSpace(inv.ClassName)
                ? (string.IsNullOrWhiteSpace(inv.SectionName) ? inv.ClassName! : $"{inv.ClassName} ({inv.SectionName})")
                : (!string.IsNullOrWhiteSpace(inv.BatchName) ? inv.BatchName! : "Unassigned");

            var gKey = inv.ClassId.HasValue
                ? $"C:{inv.ClassId}:{inv.SectionName ?? ""}"
                : (inv.BatchId.HasValue ? $"B:{inv.BatchId}" : $"L:{clsLabel}");

            if (!studentAgg.TryGetValue(inv.StudentId, out var sa))
                sa = (0m, 0m, 0m, inv.DueDate, 0, gKey, clsLabel);

            studentAgg[inv.StudentId] = (
                sa.Balance + inv.Balance,
                sa.Paid + inv.PaidAmount,
                sa.OverdueAmt + (isOverdue ? inv.Balance : 0m),
                inv.DueDate < sa.OldestDue ? inv.DueDate : sa.OldestDue,
                sa.InvCount + 1,
                sa.GroupKey,
                sa.ClassName
            );
        }

        int partialPaidStudentsCount = studentAgg.Values.Count(s => s.Paid > 0);
        int highDueStudentsCount = studentAgg.Values.Count(s => s.Balance >= 5000m);
        int overdueStudentsCount = studentAgg.Values.Count(s => s.OverdueAmt > 0);

        var classMap = new Dictionary<string, (string GroupKey, string ClassName, int Students, int Invoices, decimal Overdue, decimal Total)>();
        foreach (var s in studentAgg.Values)
        {
            if (!classMap.TryGetValue(s.GroupKey, out var c))
                c = (s.GroupKey, s.ClassName, 0, 0, 0m, 0m);
            classMap[s.GroupKey] = (c.GroupKey, c.ClassName, c.Students + 1, c.Invoices + s.InvCount, c.Overdue + s.OverdueAmt, c.Total + s.Balance);
        }

        var classBreakdown = classMap.Values
            .OrderByDescending(x => x.Total)
            .ThenBy(x => x.ClassName)
            .Select(x => new
            {
                groupKey = x.GroupKey,
                className = x.ClassName,
                studentsCount = x.Students,
                unpaidInvoicesCount = x.Invoices,
                overdueAmount = x.Overdue,
                totalPending = x.Total
            })
            .ToList();

        decimal totalBilled = allTotals?.TotalBilled ?? 0m;
        decimal totalPaid = allTotals?.TotalPaid ?? 0m;
        double recoveryRate = totalBilled > 0 ? Math.Round((double)(totalPaid / totalBilled) * 100, 1) : 100.0;

        return Ok(new
        {
            totalPendingDues,
            totalStudentsWithDues = studentAgg.Count,
            totalUnpaidInvoices = unpaidInvoices.Count,
            overdueAmount,
            overdueStudentsCount,
            overdueInvoicesCount,
            partialPaidStudentsCount,
            highDueStudentsCount,
            recoveryRatePercent = recoveryRate,
            ageing = new
            {
                current = new { studentsCount = curStudents.Count, amount = curAmt },
                days1To30 = new { studentsCount = d1_30Students.Count, amount = d1_30Amt },
                days31To60 = new { studentsCount = d31_60Students.Count, amount = d31_60Amt },
                days60Plus = new { studentsCount = d60PlusStudents.Count, amount = d60PlusAmt }
            },
            classBreakdown
        });
    }

    [HttpGet("pending-dues-roster")]
    public async Task<IActionResult> GetPendingDuesRoster(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? groupKey = null,
        [FromQuery] string? ageingFilter = "all",
        [FromQuery] string? sortBy = "pendingDues",
        [FromQuery] string? sortDir = "desc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (!await _menuPermissions.HasPermissionAsync("/dashboard", MenuPermissionOperation.View))
            return Forbid();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 5, 100);

        bool isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var nowUtc = DateTime.UtcNow;

        var invoicesQuery = (isSuperAdmin ? _dbContext.FeeInvoices.IgnoreQueryFilters() : _dbContext.FeeInvoices)
            .AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Cancelled && i.Status != InvoiceStatus.Paid && (i.TotalAmount - i.PaidAmount) > 0);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
            invoicesQuery = invoicesQuery.Where(i => i.BranchId == branchId.Value);

        var unpaidInvoices = await invoicesQuery
            .Select(i => new
            {
                i.StudentId,
                Balance = i.TotalAmount - i.PaidAmount,
                i.PaidAmount,
                i.DueDate,
                StudentName = i.Student != null ? i.Student.StudentName : "Student",
                ParentName = i.Student != null ? i.Student.ParentName : null,
                ParentWhatsAppPhone = i.Student != null ? i.Student.ParentWhatsAppPhone : null,
                Gender = i.Student != null ? i.Student.Gender : null,
                ProfilePhoto = i.Student != null ? i.Student.ProfilePhoto : null,
                RollNumber = i.Student != null ? (i.Student.SchoolRollNumber ?? i.Student.CoachingRollNumber ?? i.Student.RollNumber) : null,
                AdmissionNumber = i.Student != null ? i.Student.AdmissionNumber : null,
                ClassId = i.Student != null ? i.Student.ClassId : null,
                ClassName = i.Student != null && i.Student.Class != null ? i.Student.Class.Name : i.ClassName,
                SectionName = i.Student != null && i.Student.Section != null ? i.Student.Section.Name : i.SectionName,
                BatchId = i.Student != null ? i.Student.BatchId : null,
                BatchName = i.Student != null && i.Student.Batch != null ? i.Student.Batch.Name : null
            })
            .ToListAsync();

        static string NormalizePhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
            var digits = new string(raw.Where(char.IsDigit).ToArray());
            if (digits.Length > 10) digits = digits[^10..];
            return digits.Length == 10 ? digits : string.Empty;
        }

        // Group unpaid invoices per student
        var groupedStudents = unpaidInvoices
            .GroupBy(i => i.StudentId)
            .Select(g =>
            {
                var first = g.First();
                var oldestDue = g.Min(x => x.DueDate);
                int overdueDays = Math.Max(0, (int)Math.Floor((nowUtc.Date - oldestDue.Date).TotalDays));
                var totalPending = g.Sum(x => x.Balance);
                var totalPaidOnUnpaid = g.Sum(x => x.PaidAmount);

                var clsLabel = !string.IsNullOrWhiteSpace(first.ClassName)
                    ? (string.IsNullOrWhiteSpace(first.SectionName) ? first.ClassName! : $"{first.ClassName} ({first.SectionName})")
                    : (!string.IsNullOrWhiteSpace(first.BatchName) ? first.BatchName! : "Unassigned");

                var gKey = first.ClassId.HasValue
                    ? $"C:{first.ClassId}:{first.SectionName ?? ""}"
                    : (first.BatchId.HasValue ? $"B:{first.BatchId}" : $"L:{clsLabel}");

                string bucket = overdueDays <= 0 ? "current"
                    : overdueDays <= 30 ? "overdue1_30"
                    : overdueDays <= 60 ? "overdue31_60"
                    : "overdue60";

                return new
                {
                    id = g.Key,
                    studentName = first.StudentName ?? "Student",
                    parentName = first.ParentName ?? "",
                    parentWhatsAppPhone = first.ParentWhatsAppPhone ?? "",
                    gender = first.Gender,
                    profilePhoto = first.ProfilePhoto,
                    rollNumber = first.RollNumber ?? "",
                    admissionNumber = first.AdmissionNumber ?? "",
                    groupLabel = clsLabel,
                    groupKey = gKey,
                    unpaidInvoicesCount = g.Count(),
                    oldestDueDate = oldestDue,
                    overdueDays,
                    ageingBucket = bucket,
                    isPartialPaid = totalPaidOnUnpaid > 0,
                    pendingDues = totalPending,
                    phoneKey = NormalizePhone10(first.ParentWhatsAppPhone)
                };
            })
            .ToList();

        var familyMap = groupedStudents
            .Where(s => !string.IsNullOrEmpty(s.phoneKey))
            .GroupBy(s => s.phoneKey)
            .Where(g => g.Count() > 1)
            .ToDictionary(g => g.Key, g => g.ToList());

        var rows = groupedStudents.Select(s =>
        {
            var siblings = (!string.IsNullOrEmpty(s.phoneKey) && familyMap.TryGetValue(s.phoneKey, out var fam))
                ? fam.Where(m => m.id != s.id).Select(m => new { id = m.id, studentName = m.studentName, groupLabel = m.groupLabel }).ToList()
                : null;

            return new
            {
                s.id,
                s.studentName,
                s.parentName,
                s.parentWhatsAppPhone,
                s.gender,
                s.profilePhoto,
                s.rollNumber,
                s.admissionNumber,
                s.groupLabel,
                s.groupKey,
                s.unpaidInvoicesCount,
                s.oldestDueDate,
                s.overdueDays,
                s.ageingBucket,
                s.isPartialPaid,
                s.pendingDues,
                siblings
            };
        });

        if (!string.IsNullOrWhiteSpace(groupKey))
        {
            var gk = groupKey.Trim();
            rows = rows.Where(r => string.Equals(r.groupKey, gk, StringComparison.OrdinalIgnoreCase));
        }

        var af = (ageingFilter ?? "all").Trim().ToLowerInvariant();
        rows = af switch
        {
            "overdue60" => rows.Where(r => r.overdueDays > 60),
            "overdue31_60" => rows.Where(r => r.overdueDays > 30 && r.overdueDays <= 60),
            "overdue1_30" => rows.Where(r => r.overdueDays > 0 && r.overdueDays <= 30),
            "current" => rows.Where(r => r.overdueDays <= 0),
            "partial" => rows.Where(r => r.isPartialPaid),
            "high_due" => rows.Where(r => r.pendingDues >= 5000m),
            _ => rows
        };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            var qDigits = new string(q.Where(char.IsDigit).ToArray());
            rows = rows.Where(r =>
                r.studentName.ToLowerInvariant().Contains(q) ||
                r.parentName.ToLowerInvariant().Contains(q) ||
                r.rollNumber.ToLowerInvariant().Contains(q) ||
                r.admissionNumber.ToLowerInvariant().Contains(q) ||
                r.groupLabel.ToLowerInvariant().Contains(q) ||
                r.parentWhatsAppPhone.ToLowerInvariant().Contains(q) ||
                (qDigits.Length >= 4 && new string(r.parentWhatsAppPhone.Where(char.IsDigit).ToArray()).Contains(qDigits))
            );
        }

        bool desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var sb = (sortBy ?? "pendingDues").Trim().ToLowerInvariant();
        rows = sb switch
        {
            "studentname" => desc ? rows.OrderByDescending(r => r.studentName) : rows.OrderBy(r => r.studentName),
            "classname" or "grouplabel" => desc ? rows.OrderByDescending(r => r.groupLabel).ThenByDescending(r => r.pendingDues) : rows.OrderBy(r => r.groupLabel).ThenByDescending(r => r.pendingDues),
            "overduedays" => desc ? rows.OrderByDescending(r => r.overdueDays).ThenByDescending(r => r.pendingDues) : rows.OrderBy(r => r.overdueDays).ThenByDescending(r => r.pendingDues),
            "unpaidinvoices" => desc ? rows.OrderByDescending(r => r.unpaidInvoicesCount).ThenByDescending(r => r.pendingDues) : rows.OrderBy(r => r.unpaidInvoicesCount).ThenByDescending(r => r.pendingDues),
            _ => desc ? rows.OrderByDescending(r => r.pendingDues).ThenByDescending(r => r.overdueDays) : rows.OrderBy(r => r.pendingDues)
        };

        var list = rows.ToList();
        return Ok(new
        {
            items = list.Skip((page - 1) * pageSize).Take(pageSize).ToList(),
            totalCount = list.Count,
            filteredPendingTotal = list.Sum(x => x.pendingDues),
            page,
            pageSize
        });
    }
}


[ApiController]
[Route("api/[controller]")]
[Authorize]
public class WhatsAppController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;

    public WhatsAppController(IIMSERPDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("logs")]
    public async Task<ActionResult<IEnumerable<WhatsAppLog>>> GetLogs()
    {
        var logs = await _dbContext.WhatsAppLogs
            .AsNoTracking()
            .OrderByDescending(l => l.SentAt)
            .Take(50)
            .ToListAsync();

        foreach (var log in logs)
        {
            log.SentAt = log.SentAt.Kind == DateTimeKind.Local
                ? log.SentAt.ToUniversalTime()
                : DateTime.SpecifyKind(log.SentAt, DateTimeKind.Utc);
        }

        return Ok(logs);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResultDto<WhatsAppLogPagedItemDto>>> GetLogsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? messageType = null,
        [FromQuery] string? sortBy = "sentAt",
        [FromQuery] bool sortDescending = true)
    {
        var query = _dbContext.WhatsAppLogs.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(l =>
                l.StudentName.ToLower().Contains(term) ||
                l.RecipientPhone.Contains(term) ||
                l.Content.ToLower().Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(messageType))
        {
            if (Enum.TryParse<MessageType>(messageType, true, out var parsedType))
            {
                query = query.Where(l => l.MessageType == parsedType);
            }
        }

        query = sortBy?.ToLower() switch
        {
            "studentname" => sortDescending ? query.OrderByDescending(l => l.StudentName) : query.OrderBy(l => l.StudentName),
            "recipientphone" => sortDescending ? query.OrderByDescending(l => l.RecipientPhone) : query.OrderBy(l => l.RecipientPhone),
            "messagetype" => sortDescending ? query.OrderByDescending(l => l.MessageType) : query.OrderBy(l => l.MessageType),
            "status" => sortDescending ? query.OrderByDescending(l => l.Status) : query.OrderBy(l => l.Status),
            _ => sortDescending ? query.OrderByDescending(l => l.SentAt) : query.OrderBy(l => l.SentAt)
        };

        var totalCount = await query.CountAsync();
        var rawItems = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new
            {
                l.Id,
                l.RecipientPhone,
                l.StudentName,
                MessageType = l.MessageType.ToString(),
                l.Content,
                l.Status,
                l.SentAt
            })
            .ToListAsync();

        var items = rawItems.Select(l =>
        {
            var sentUtc = l.SentAt.Kind == DateTimeKind.Local
                ? l.SentAt.ToUniversalTime()
                : DateTime.SpecifyKind(l.SentAt, DateTimeKind.Utc);
            var sentIst = IMSERP.API.Helpers.IstTimeZoneHelper.UtcToIst(sentUtc);

            return new WhatsAppLogPagedItemDto(
                l.Id,
                l.RecipientPhone,
                l.StudentName,
                l.MessageType,
                l.Content,
                l.Status,
                sentUtc,
                sentIst.ToString("dd MMM yyyy", System.Globalization.CultureInfo.InvariantCulture),
                sentIst.ToString("hh:mm tt", System.Globalization.CultureInfo.InvariantCulture)
            );
        }).ToList();

        return Ok(new PagedResultDto<WhatsAppLogPagedItemDto>(items, totalCount, pageNumber, pageSize));
    }
}
