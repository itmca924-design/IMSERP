using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Common;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class StudentLeavesController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IWhatsAppService _whatsAppService;
    private readonly ILogger<StudentLeavesController> _logger;

    public StudentLeavesController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IWhatsAppService whatsAppService,
        ILogger<StudentLeavesController> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _whatsAppService = whatsAppService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<StudentLeaveDto>>> GetLeaves(
        [FromQuery] string? status,
        [FromQuery] Guid? studentId,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? batchId,
        [FromQuery] string? academicScope,
        [FromQuery] string? category,
        [FromQuery] string? search)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var query = _db.StudentLeaves
            .AsNoTracking()
            .Include(l => l.Student)
                .ThenInclude(s => s!.Class)
            .Include(l => l.Student)
                .ThenInclude(s => s!.Section)
            .Include(l => l.Student)
                .ThenInclude(s => s!.Batch)
            .Where(l => l.TenantId == tenantId);

        if (_currentUser.BranchId.HasValue && !studentId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(l => !l.BranchId.HasValue || l.BranchId == branchId || (l.Student != null && (l.Student.BranchId == branchId || (l.Student.Batch != null && l.Student.Batch.BranchId == branchId))));
        }

        // =========================================================================
        // ROLE-BASED ACCESS CONTROL FILTERING
        // =========================================================================
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            if (scope.StudentId.HasValue)
            {
                query = query.Where(l => l.StudentId == scope.StudentId.Value);
            }
            else
            {
                // Unlinked student/parent user has no leave records to view
                return Ok(new List<StudentLeaveDto>());
            }
        }
        else if (scope.Scope == "Teacher")
        {
            var hasSections = scope.AssignedSectionIds != null && scope.AssignedSectionIds.Count > 0;
            var hasBatches = scope.AssignedBatchIds != null && scope.AssignedBatchIds.Count > 0;

            if (hasSections || hasBatches)
            {
                query = query.Where(l => l.Student != null && (
                    (hasSections && l.Student.SectionId.HasValue && scope.AssignedSectionIds!.Contains(l.Student.SectionId.Value)) ||
                    (hasBatches && l.Student.BatchId.HasValue && scope.AssignedBatchIds!.Contains(l.Student.BatchId.Value))
                ));
            }
        }
        // Admin / Institute Admin sees all leaves across the institution/branch

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(l => l.Status == status);

        if (studentId.HasValue && studentId.Value != Guid.Empty)
            query = query.Where(l => l.StudentId == studentId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(l => l.Student != null && (
                l.Student.ClassId == classId.Value ||
                (l.Student.Batch != null && l.Student.Batch.ClassId == classId.Value)
            ));
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(l => l.Student != null && l.Student.BatchId == batchId.Value);

        if (!string.IsNullOrWhiteSpace(academicScope) && academicScope != "All")
        {
            if (academicScope.Equals("School", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.Student != null && (l.Student.IsSchoolStudent || l.Student.ClassId != null));
            }
            else if (academicScope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.Student != null && (l.Student.IsCoachingStudent || l.Student.BatchId != null));
            }
        }

        if (!string.IsNullOrWhiteSpace(category))
            query = query.Where(l => l.LeaveCategory == category);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(l =>
                (l.Student != null && (
                    l.Student.StudentName.ToLower().Contains(s) ||
                    l.Student.RollNumber.ToLower().Contains(s) ||
                    (l.Student.SchoolRollNumber != null && l.Student.SchoolRollNumber.ToLower().Contains(s)) ||
                    (l.Student.CoachingRollNumber != null && l.Student.CoachingRollNumber.ToLower().Contains(s)) ||
                    (l.Student.Batch != null && l.Student.Batch.Name.ToLower().Contains(s))
                )) ||
                l.Reason.ToLower().Contains(s) ||
                l.LeaveCategory.ToLower().Contains(s));
        }

        var list = await query
            .OrderByDescending(l => l.CreatedAt)
            .Select(l => new StudentLeaveDto(
                l.Id,
                l.TenantId,
                l.BranchId,
                l.StudentId,
                l.Student != null ? l.Student.StudentName : "Unknown",
                l.Student != null ? l.Student.RollNumber : "—",
                l.Student != null && l.Student.Class != null ? l.Student.Class.Name : null,
                l.Student != null && l.Student.Section != null ? l.Student.Section.Name : null,
                l.ParentContactNumber ?? (l.Student != null ? l.Student.ParentWhatsAppPhone ?? l.Student.EmergencyContactPhone : null),
                l.LeaveCategory,
                l.FromDate,
                l.ToDate,
                l.TotalDays,
                l.Reason,
                l.AttachmentUrl,
                l.Status,
                l.ReviewedBy,
                l.ReviewedAt,
                l.ReviewRemarks,
                l.AttendanceMarked,
                l.AppliedBy,
                l.CreatedAt,
                l.UpdatedAt,
                l.IsCancellationRequested,
                l.IsPartialCancellation,
                l.CancellationFromDate,
                l.CancellationToDate,
                l.CancellationReason,
                l.CancellationRequestedAt,
                l.CancellationReviewedBy,
                l.CancellationReviewedAt,
                l.CancellationReviewRemarks,
                l.IsCancellationApproved,
                l.Student != null ? l.Student.BatchId : null,
                l.Student != null && l.Student.Batch != null ? l.Student.Batch.Name : null,
                l.Student != null ? l.Student.CoachingRollNumber : null
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("stats")]
    public async Task<ActionResult<StudentLeaveStatsDto>> GetStats(
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] string? academicScope = null,
        [FromQuery] Guid? studentId = null)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var query = _db.StudentLeaves
            .AsNoTracking()
            .Include(l => l.Student)
                .ThenInclude(s => s!.Batch)
            .Where(l => l.TenantId == tenantId);

        if (_currentUser.BranchId.HasValue && !studentId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(l => !l.BranchId.HasValue || l.BranchId == branchId || (l.Student != null && (l.Student.BranchId == branchId || (l.Student.Batch != null && l.Student.Batch.BranchId == branchId))));
        }

        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            if (scope.StudentId.HasValue)
            {
                query = query.Where(l => l.StudentId == scope.StudentId.Value);
            }
            else
            {
                return Ok(new StudentLeaveStatsDto(0, 0, 0, 0, 0));
            }
        }
        else if (scope.Scope == "Teacher")
        {
            var hasSections = scope.AssignedSectionIds != null && scope.AssignedSectionIds.Count > 0;
            var hasBatches = scope.AssignedBatchIds != null && scope.AssignedBatchIds.Count > 0;

            if (hasSections || hasBatches)
            {
                query = query.Where(l => l.Student != null && (
                    (hasSections && l.Student.SectionId.HasValue && scope.AssignedSectionIds!.Contains(l.Student.SectionId.Value)) ||
                    (hasBatches && l.Student.BatchId.HasValue && scope.AssignedBatchIds!.Contains(l.Student.BatchId.Value))
                ));
            }
        }

        if (studentId.HasValue && studentId.Value != Guid.Empty)
            query = query.Where(l => l.StudentId == studentId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(l => l.Student != null && (
                l.Student.ClassId == classId.Value ||
                (l.Student.Batch != null && l.Student.Batch.ClassId == classId.Value)
            ));
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(l => l.Student != null && l.Student.BatchId == batchId.Value);

        if (!string.IsNullOrWhiteSpace(academicScope) && academicScope != "All")
        {
            if (academicScope.Equals("School", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.Student != null && (l.Student.IsSchoolStudent || l.Student.ClassId != null));
            }
            else if (academicScope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.Student != null && (l.Student.IsCoachingStudent || l.Student.BatchId != null));
            }
        }

        var today = DateTime.Today;
        var total = await query.CountAsync();
        var pending = await query.CountAsync(l => l.Status == "Pending");
        var approved = await query.CountAsync(l => l.Status == "Approved");
        var rejected = await query.CountAsync(l => l.Status == "Rejected");
        var todayOnLeave = await query.CountAsync(l =>
            (l.Status == "Approved" || l.Status == "PartiallyCancelled") && l.FromDate.Date <= today && l.ToDate.Date >= today &&
            !(l.IsCancellationApproved == true && l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
              today >= l.CancellationFromDate.Value.Date && today <= l.CancellationToDate.Value.Date));
        var cancellationPending = await query.CountAsync(l => l.Status == "CancellationRequested" || l.IsCancellationRequested);

        return Ok(new StudentLeaveStatsDto(total, pending, approved, rejected, todayOnLeave, cancellationPending));
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<StudentLeaveDto>> GetById(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var l = await _db.StudentLeaves
            .AsNoTracking()
            .Include(x => x.Student)
                .ThenInclude(s => s!.Class)
            .Include(x => x.Student)
                .ThenInclude(s => s!.Section)
            .Include(x => x.Student)
                .ThenInclude(s => s!.Batch)
            .FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId);

        if (l == null) return NotFound(new { message = "Student leave application not found." });

        return Ok(new StudentLeaveDto(
            l.Id,
            l.TenantId,
            l.BranchId,
            l.StudentId,
            l.Student != null ? l.Student.StudentName : "Unknown",
            l.Student != null ? l.Student.RollNumber : "—",
            l.Student != null && l.Student.Class != null ? l.Student.Class.Name : null,
            l.Student != null && l.Student.Section != null ? l.Student.Section.Name : null,
            l.ParentContactNumber ?? (l.Student != null ? l.Student.ParentWhatsAppPhone ?? l.Student.EmergencyContactPhone : null),
            l.LeaveCategory,
            l.FromDate,
            l.ToDate,
            l.TotalDays,
            l.Reason,
            l.AttachmentUrl,
            l.Status,
            l.ReviewedBy,
            l.ReviewedAt,
            l.ReviewRemarks,
            l.AttendanceMarked,
            l.AppliedBy,
            l.CreatedAt,
            l.UpdatedAt,
            l.IsCancellationRequested,
            l.IsPartialCancellation,
            l.CancellationFromDate,
            l.CancellationToDate,
            l.CancellationReason,
            l.CancellationRequestedAt,
            l.CancellationReviewedBy,
            l.CancellationReviewedAt,
            l.CancellationReviewRemarks,
            l.IsCancellationApproved,
            l.Student != null ? l.Student.BatchId : null,
            l.Student != null && l.Student.Batch != null ? l.Student.Batch.Name : null,
            l.Student != null ? l.Student.CoachingRollNumber : null
        ));
    }

    [HttpPost]
    public async Task<ActionResult<StudentLeaveDto>> CreateLeave([FromBody] CreateStudentLeaveDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Reason))
            return BadRequest(new { message = "Leave reason / explanation is required." });

        if (dto.ToDate.Date < dto.FromDate.Date)
            return BadRequest(new { message = "To Date cannot be earlier than From Date." });

        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        Guid targetStudentId = dto.StudentId;

        // If Student or Parent, enforce that they can only apply for their own linked student
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            if (!scope.StudentId.HasValue)
            {
                return BadRequest(new { message = "No student profile is linked with your current user account." });
            }
            targetStudentId = scope.StudentId.Value;
        }
        else if (targetStudentId == Guid.Empty)
        {
            return BadRequest(new { message = "Student selection is required." });
        }

        var student = await _db.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .FirstOrDefaultAsync(s => s.Id == targetStudentId && s.TenantId == tenantId);

        if (student == null)
            return NotFound(new { message = "Selected student record not found." });

        // Overlapping leave check
        var overlap = await _db.StudentLeaves
            .AnyAsync(l => l.TenantId == tenantId &&
                           l.StudentId == targetStudentId &&
                           l.Status != "Rejected" &&
                           l.Status != "Cancelled" &&
                           l.FromDate.Date <= dto.ToDate.Date &&
                           l.ToDate.Date >= dto.FromDate.Date);

        if (overlap)
        {
            return BadRequest(new { message = "An active or pending leave application already exists for this student in the selected date range." });
        }

        var from = dto.FromDate.Date;
        var to = dto.ToDate.Date;

        var holidays = await _db.Holidays.AsNoTracking()
            .Where(h => h.TenantId == tenantId && h.IsActive && h.StartDate.Date <= to && h.EndDate.Date >= from)
            .ToListAsync();

        var attSettings = await _db.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);
        var weeklyOffPattern = attSettings?.StudentWeeklyOffPattern ?? "SundayOnly";

        var workingDays = 0;
        for (var cur = from; cur <= to; cur = cur.AddDays(1))
        {
            if (WeeklyOffHelper.IsWeeklyOff(cur, weeklyOffPattern)) continue;
            if (holidays.Any(h => cur >= h.StartDate.Date && cur <= h.EndDate.Date)) continue;
            workingDays++;
        }

        var totalDays = Math.Max(1, workingDays);

        string appliedByLabel;
        if (scope.Scope == "Student") appliedByLabel = "Student";
        else if (scope.Scope == "Parent") appliedByLabel = "Parent";
        else if (scope.Scope == "Teacher") appliedByLabel = "Class Teacher";
        else appliedByLabel = !string.IsNullOrWhiteSpace(dto.AppliedBy) ? dto.AppliedBy.Trim() : "School Desk";

        var leave = new StudentLeave
        {
            TenantId = tenantId,
            BranchId = student.BranchId ?? _currentUser.BranchId,
            StudentId = student.Id,
            LeaveCategory = string.IsNullOrWhiteSpace(dto.LeaveCategory) ? "Other" : dto.LeaveCategory.Trim(),
            FromDate = dto.FromDate.Date,
            ToDate = dto.ToDate.Date,
            TotalDays = totalDays,
            Reason = dto.Reason.Trim(),
            AttachmentUrl = dto.AttachmentUrl?.Trim(),
            ParentContactNumber = dto.ParentContactNumber?.Trim() ?? student.ParentWhatsAppPhone ?? student.EmergencyContactPhone,
            Status = "Pending",
            AppliedBy = appliedByLabel,
            AttendanceMarked = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.StudentLeaves.Add(leave);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = leave.Id }, new StudentLeaveDto(
            leave.Id,
            leave.TenantId,
            leave.BranchId,
            leave.StudentId,
            student.StudentName,
            student.RollNumber,
            student.Class != null ? student.Class.Name : null,
            student.Section != null ? student.Section.Name : null,
            leave.ParentContactNumber,
            leave.LeaveCategory,
            leave.FromDate,
            leave.ToDate,
            leave.TotalDays,
            leave.Reason,
            leave.AttachmentUrl,
            leave.Status,
            leave.ReviewedBy,
            leave.ReviewedAt,
            leave.ReviewRemarks,
            leave.AttendanceMarked,
            leave.AppliedBy,
            leave.CreatedAt,
            leave.UpdatedAt,
            leave.IsCancellationRequested,
            leave.IsPartialCancellation,
            leave.CancellationFromDate,
            leave.CancellationToDate,
            leave.CancellationReason,
            leave.CancellationRequestedAt,
            leave.CancellationReviewedBy,
            leave.CancellationReviewedAt,
            leave.CancellationReviewRemarks,
            leave.IsCancellationApproved,
            student.BatchId,
            student.Batch != null ? student.Batch.Name : null,
            student.CoachingRollNumber
        ));
    }

    [HttpPut("{id}/review")]
    public async Task<IActionResult> ReviewLeave(Guid id, [FromBody] ReviewStudentLeaveDto dto)
    {
        if (dto.Status != "Approved" && dto.Status != "Rejected")
            return BadRequest(new { message = "Status must be either 'Approved' or 'Rejected'." });

        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        // Security: Students and Parents cannot approve or reject leaves
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Students and parents are not authorized to approve or reject leave applications." });
        }

        var leave = await _db.StudentLeaves
            .Include(l => l.Student)
            .FirstOrDefaultAsync(l => l.Id == id && l.TenantId == tenantId);

        if (leave == null)
            return NotFound(new { message = "Student leave application not found." });

        // If Teacher, ensure student belongs to their assigned section or mentored batch
        if (scope.Scope == "Teacher")
        {
            var inSection = leave.Student != null && leave.Student.SectionId.HasValue && scope.AssignedSectionIds != null && scope.AssignedSectionIds.Contains(leave.Student.SectionId.Value);
            var inBatch = leave.Student != null && leave.Student.BatchId.HasValue && scope.AssignedBatchIds != null && scope.AssignedBatchIds.Contains(leave.Student.BatchId.Value);
            if (!inSection && !inBatch)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "You can only review leave applications for students in your assigned Class/Section or mentored Coaching Batch." });
            }
        }

        var now = DateTime.Now;
        leave.Status = dto.Status;
        leave.ReviewRemarks = dto.ReviewRemarks?.Trim();
        leave.ReviewedBy = scope.ReviewerName;
        leave.ReviewedAt = now;
        leave.UpdatedAt = now;

        // =========================================================================
        // ATTENDANCE LINKAGE: Update attendance records upon Approval or Rejection
        // =========================================================================
        if (dto.Status == "Approved")
        {
            var from = leave.FromDate.Date;
            var to = leave.ToDate.Date;

            var holidays = await _db.Holidays
                .AsNoTracking()
                .Where(h => h.TenantId == tenantId && h.IsActive && h.StartDate.Date <= to && h.EndDate.Date >= from)
                .ToListAsync();

            var attSettings = await _db.AttendanceSettings.AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == tenantId);
            var weeklyOffPattern = attSettings?.StudentWeeklyOffPattern ?? "SundayOnly";

            for (var cur = from; cur <= to; cur = cur.AddDays(1))
            {
                // Skip configured Weekly Off
                if (WeeklyOffHelper.IsWeeklyOff(cur, weeklyOffPattern)) continue;

                // Skip Public Holidays
                if (holidays.Any(h => cur >= h.StartDate.Date && cur <= h.EndDate.Date)) continue;

                var existingAtt = await _db.StudentAttendances
                    .FirstOrDefaultAsync(a => a.StudentId == leave.StudentId && a.AttendanceDate == cur);

                if (existingAtt != null)
                {
                    existingAtt.Status = TeacherAttendanceStatus.Leave;
                    existingAtt.Remarks = $"Sanctioned Leave ({leave.LeaveCategory}): {leave.Reason}";
                    existingAtt.CaptureSource = "LeaveApplication";
                }
                else
                {
                    var newAtt = new StudentAttendance
                    {
                        TenantId = leave.TenantId,
                        BranchId = leave.BranchId,
                        StudentId = leave.StudentId,
                        AttendanceDate = cur,
                        Status = TeacherAttendanceStatus.Leave,
                        Remarks = $"Sanctioned Leave ({leave.LeaveCategory}): {leave.Reason}",
                        CaptureSource = "LeaveApplication",
                        MarkedBy = scope.ReviewerName,
                        CreatedAt = DateTime.UtcNow
                    };
                    _db.StudentAttendances.Add(newAtt);
                }
            }

            leave.AttendanceMarked = true;
        }
        else if (dto.Status == "Rejected" && leave.AttendanceMarked)
        {
            // Roll back attendance records marked by this leave application
            var from = leave.FromDate.Date;
            var to = leave.ToDate.Date;

            var markedAtts = await _db.StudentAttendances
                .Where(a => a.StudentId == leave.StudentId &&
                            a.AttendanceDate >= from && a.AttendanceDate <= to &&
                            a.CaptureSource == "LeaveApplication")
                .ToListAsync();

            if (markedAtts.Count > 0)
            {
                _db.StudentAttendances.RemoveRange(markedAtts);
            }

            leave.AttendanceMarked = false;
        }

        await _db.SaveChangesAsync();

        // =========================================================================
        // WHATSAPP / SMS NOTIFICATION DISPATCH TO PARENT
        // =========================================================================
        var parentPhone = leave.ParentContactNumber ?? leave.Student?.ParentWhatsAppPhone ?? leave.Student?.EmergencyContactPhone;
        if (!string.IsNullOrWhiteSpace(parentPhone))
        {
            try
            {
                await _whatsAppService.SendLeaveStatusAlertAsync(
                    tenantId,
                    parentPhone,
                    leave.Student != null ? leave.Student.StudentName : "Student",
                    dto.Status,
                    leave.FromDate,
                    leave.ToDate,
                    dto.ReviewRemarks,
                    scope.ReviewerName
                );
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to dispatch WhatsApp leave alert to parent {Phone}", parentPhone);
            }
        }

        return Ok(new {
            message = $"Leave application {dto.Status.ToLower()} successfully by {scope.ReviewerName}.",
            status = leave.Status,
            reviewedBy = leave.ReviewedBy,
            attendanceMarked = leave.AttendanceMarked,
            whatsappAlertDispatched = !string.IsNullOrWhiteSpace(parentPhone)
        });
    }

    [HttpPost("{id}/request-cancellation")]
    public async Task<IActionResult> RequestLeaveCancellation(Guid id, [FromBody] RequestStudentLeaveCancellationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var leave = await _db.StudentLeaves
            .Include(l => l.Student)
            .FirstOrDefaultAsync(l => l.Id == id && l.TenantId == tenantId);

        if (leave == null) return NotFound(new { message = "Student leave application not found." });

        if ((scope.Scope == "Student" || scope.Scope == "Parent") && leave.StudentId != scope.StudentId)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "You can only request cancellation for your own ward's leaves." });
        }

        if (leave.Status != "Approved" && leave.Status != "PartiallyCancelled")
        {
            return BadRequest(new { message = "Only Approved leaves can be requested for cancellation." });
        }

        if (leave.IsCancellationRequested || leave.Status == "CancellationRequested")
        {
            return BadRequest(new { message = "A cancellation request is already pending review for this leave." });
        }

        DateTime cFrom = (dto.CancellationFromDate ?? leave.FromDate).Date;
        DateTime cTo = (dto.CancellationToDate ?? leave.ToDate).Date;

        if (cFrom < leave.FromDate.Date || cTo > leave.ToDate.Date)
        {
            return BadRequest(new { message = "Cancellation dates must fall within the sanctioned leave period." });
        }

        if (cTo < cFrom)
        {
            return BadRequest(new { message = "Cancellation To Date cannot be earlier than From Date." });
        }

        leave.IsCancellationRequested = true;
        leave.IsPartialCancellation = dto.IsPartialCancellation;
        leave.CancellationFromDate = cFrom;
        leave.CancellationToDate = cTo;
        leave.CancellationReason = dto.Reason?.Trim() ?? "Requested by parent/student";
        leave.CancellationRequestedAt = DateTime.UtcNow;
        leave.Status = "CancellationRequested";
        leave.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new { message = "Student leave cancellation request submitted successfully. Awaiting Class Teacher / Admin review." });
    }

    [HttpPut("{id}/review-cancellation")]
    public async Task<IActionResult> ReviewLeaveCancellation(Guid id, [FromBody] ReviewStudentLeaveCancellationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        // Security: Students and Parents cannot review cancellations
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Students and parents are not authorized to review leave cancellations." });
        }

        var leave = await _db.StudentLeaves
            .Include(l => l.Student)
            .FirstOrDefaultAsync(l => l.Id == id && l.TenantId == tenantId);

        if (leave == null) return NotFound(new { message = "Student leave application not found." });

        // If Teacher, ensure student belongs to their assigned section or mentored batch
        if (scope.Scope == "Teacher")
        {
            var inSection = leave.Student != null && leave.Student.SectionId.HasValue && scope.AssignedSectionIds != null && scope.AssignedSectionIds.Contains(leave.Student.SectionId.Value);
            var inBatch = leave.Student != null && leave.Student.BatchId.HasValue && scope.AssignedBatchIds != null && scope.AssignedBatchIds.Contains(leave.Student.BatchId.Value);
            if (!inSection && !inBatch)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "You can only review leave cancellations for students in your assigned Class/Section or mentored Coaching Batch." });
            }
        }

        if (leave.Status != "CancellationRequested" && !leave.IsCancellationRequested)
        {
            return BadRequest(new { message = "This leave application does not have a pending cancellation request." });
        }

        var now = DateTime.UtcNow;
        leave.CancellationReviewedBy = scope.ReviewerName;
        leave.CancellationReviewedAt = now;
        leave.CancellationReviewRemarks = dto.ReviewRemarks?.Trim();
        leave.IsCancellationApproved = dto.Approve;
        leave.UpdatedAt = now;

        if (dto.Approve)
        {
            var cFrom = (leave.CancellationFromDate ?? leave.FromDate).Date;
            var cTo = (leave.CancellationToDate ?? leave.ToDate).Date;

            // 1. Remove synced attendance for the cancelled dates
            var markedAtts = await _db.StudentAttendances
                .Where(a => a.StudentId == leave.StudentId &&
                            a.AttendanceDate >= cFrom && a.AttendanceDate <= cTo &&
                            a.CaptureSource == "LeaveApplication")
                .ToListAsync();

            if (markedAtts.Count > 0)
            {
                _db.StudentAttendances.RemoveRange(markedAtts);
            }

            // 2. Adjust leave record
            if (!leave.IsPartialCancellation || (cFrom <= leave.FromDate.Date && cTo >= leave.ToDate.Date))
            {
                // Full cancellation
                leave.Status = "Cancelled";
                leave.AttendanceMarked = false;
            }
            else
            {
                // Partial cancellation
                leave.Status = "PartiallyCancelled";
                int cancelledDays = (cTo - cFrom).Days + 1;
                leave.TotalDays = Math.Max(0, leave.TotalDays - cancelledDays);

                if (cFrom <= leave.FromDate.Date && cTo < leave.ToDate.Date)
                {
                    leave.FromDate = cTo.AddDays(1);
                }
                else if (cFrom > leave.FromDate.Date && cTo >= leave.ToDate.Date)
                {
                    leave.ToDate = cFrom.AddDays(-1);
                }
            }
        }
        else
        {
            // Revert back to Approved
            leave.Status = "Approved";
        }

        leave.IsCancellationRequested = false;
        await _db.SaveChangesAsync();

        // Dispatch WhatsApp notification to Parent
        var parentPhone = leave.ParentContactNumber ?? leave.Student?.ParentWhatsAppPhone ?? leave.Student?.EmergencyContactPhone;
        if (!string.IsNullOrWhiteSpace(parentPhone))
        {
            try
            {
                var msgStatus = dto.Approve ? "Cancellation Approved" : "Cancellation Rejected";
                await _whatsAppService.SendLeaveStatusAlertAsync(
                    tenantId,
                    parentPhone,
                    leave.Student != null ? leave.Student.StudentName : "Student",
                    msgStatus,
                    leave.FromDate,
                    leave.ToDate,
                    dto.ReviewRemarks ?? (dto.Approve ? "Leave cancellation approved. Attendance register updated." : "Cancellation rejected."),
                    scope.ReviewerName
                );
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to send WhatsApp alert for student leave cancellation.");
            }
        }

        return Ok(new
        {
            message = dto.Approve
                ? "Student leave cancellation approved. Attendance records synchronized."
                : "Student leave cancellation rejected. Sanctioned leave remains active.",
            status = leave.Status
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteLeave(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var leave = await _db.StudentLeaves.FirstOrDefaultAsync(l => l.Id == id && l.TenantId == tenantId);
        if (leave == null) return NotFound(new { message = "Leave application not found." });

        if ((scope.Scope == "Student" || scope.Scope == "Parent") && leave.StudentId != scope.StudentId)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "You cannot delete leave applications for other students." });
        }

        if (leave.Status == "Approved" && (scope.Scope == "Student" || scope.Scope == "Parent"))
        {
            return BadRequest(new { message = "Approved leave applications cannot be deleted by students or parents. Please contact school administration." });
        }

        if (leave.AttendanceMarked)
        {
            // Roll back attendance
            var from = leave.FromDate.Date;
            var to = leave.ToDate.Date;
            var markedAtts = await _db.StudentAttendances
                .Where(a => a.StudentId == leave.StudentId &&
                            a.AttendanceDate >= from && a.AttendanceDate <= to &&
                            a.CaptureSource == "LeaveApplication")
                .ToListAsync();

            if (markedAtts.Count > 0)
            {
                _db.StudentAttendances.RemoveRange(markedAtts);
            }
        }

        _db.StudentLeaves.Remove(leave);
        await _db.SaveChangesAsync();

        return Ok(new { message = "Leave application deleted successfully." });
    }

    // =========================================================================
    // PRIVATE ACCESS SCOPE HELPER
    // =========================================================================
    private async Task<(string Scope, List<Guid>? AssignedSectionIds, List<Guid>? AssignedBatchIds, Guid? StudentId, string ReviewerName)> GetUserAccessScopeAsync(Guid tenantId)
    {
        var userId = _currentUser.UserId;
        var user = await _db.Users
            .Include(u => u.AssignedRole)
            .FirstOrDefaultAsync(u => u.Id == userId);

        var roleName = user?.AssignedRole?.Name ?? _currentUser.UserRole ?? "";

        // 0. SuperAdmin / Admin / InstituteAdmin / Principal / Director always has full administrative scope
        var role = user?.Role.ToString() ?? "";
        var isSuperOrAdmin = role.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                             role.Equals("Admin", StringComparison.OrdinalIgnoreCase) ||
                             role.Equals("InstituteAdmin", StringComparison.OrdinalIgnoreCase) ||
                             roleName.Contains("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                             roleName.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
                             roleName.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
                             roleName.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
                             roleName.Contains("Management", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(_currentUser.UserRole, "Admin", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(_currentUser.UserRole, "InstituteAdmin", StringComparison.OrdinalIgnoreCase);

        if (isSuperOrAdmin)
        {
            var adminDisplayName = user?.FullName ?? "Administrator";
            return ("Admin", null, null, null, $"{adminDisplayName} (Admin)");
        }

        // 1. Check if Student — via DB link (UserId matches a Student record)
        var studentRecord = await _db.Students.FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);
        if (studentRecord != null)
        {
            return ("Student", null, null, studentRecord.Id, user?.FullName ?? "Student");
        }

        // 2. Check if Parent — via DB link (ParentUserId matches a Student record)
        var parentStudent = await _db.Students.FirstOrDefaultAsync(s => s.ParentUserId == userId && s.TenantId == tenantId);
        if (parentStudent != null)
        {
            return ("Parent", null, null, parentStudent.Id, user?.FullName ?? "Parent");
        }

        // 3. Check if Teacher (linked in Teachers table by UserId, Email, or FullName)
        var teacher = await _db.Teachers.FirstOrDefaultAsync(t => t.UserId == userId && t.TenantId == tenantId);
        if (teacher == null && user != null)
        {
            teacher = await _db.Teachers.FirstOrDefaultAsync(t => t.TenantId == tenantId &&
                (t.Email == user.Email || t.PhoneNumber == user.PhoneNumber || t.FullName == user.FullName));
        }

        if (teacher != null)
        {
            var sectionIds = await _db.SchoolSections
                .Where(sec => sec.ClassTeacherId == teacher.Id && sec.TenantId == tenantId)
                .Select(sec => sec.Id)
                .ToListAsync();

            var batchIds = await _db.Batches
                .Where(b => b.MentorTeacherId == teacher.Id && b.TenantId == tenantId)
                .Select(b => b.Id)
                .ToListAsync();

            return ("Teacher", sectionIds, batchIds, null, $"{teacher.FullName} (Faculty)");
        }

        // 4. Default: Admin / Principal / SuperAdmin
        var adminName = user?.FullName ?? "Administrator";
        return ("Admin", null, null, null, $"{adminName} (Admin)");
    }
}
