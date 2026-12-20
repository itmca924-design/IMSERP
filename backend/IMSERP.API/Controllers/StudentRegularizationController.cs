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
[Route("api/student-regularizations")]
[Authorize]
public class StudentRegularizationController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly ILogger<StudentRegularizationController> _logger;

    public StudentRegularizationController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        ILogger<StudentRegularizationController> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<StudentAttendanceRegularizationDto>>> GetRegularizations(
        [FromQuery] string? status,
        [FromQuery] Guid? studentId,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId,
        [FromQuery] string? academicScope,
        [FromQuery] int? month,
        [FromQuery] int? year,
        [FromQuery] string? search)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var query = _db.StudentAttendanceRegularizations
            .AsNoTracking()
            .Include(r => r.Student)
                .ThenInclude(s => s!.Class)
            .Include(r => r.Student)
                .ThenInclude(s => s!.Section)
            .Include(r => r.Student)
                .ThenInclude(s => s!.Batch)
            .Include(r => r.Batch)
            .Where(r => r.TenantId == tenantId);

        if (_currentUser.BranchId.HasValue && !studentId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(r => !r.BranchId.HasValue || r.BranchId == branchId);
        }

        // =========================================================================
        // ROLE-BASED ACCESS CONTROL FILTERING
        // =========================================================================
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            if (scope.StudentId.HasValue)
            {
                query = query.Where(r => r.StudentId == scope.StudentId.Value);
            }
            else
            {
                return Ok(new List<StudentAttendanceRegularizationDto>());
            }
        }
        else if (scope.Scope == "Teacher")
        {
            var hasSections = scope.AssignedSectionIds != null && scope.AssignedSectionIds.Count > 0;
            var hasBatches = scope.AssignedBatchIds != null && scope.AssignedBatchIds.Count > 0;

            // When a specific studentId is requested (e.g. from attendance calendar dialog), allow fetching that student's records
            if (!studentId.HasValue)
            {
                if (hasSections || hasBatches)
                {
                    query = query.Where(r => r.Student != null && (
                        (hasSections && r.Student.SectionId.HasValue && scope.AssignedSectionIds!.Contains(r.Student.SectionId.Value)) ||
                        (hasBatches && ((r.BatchId.HasValue && scope.AssignedBatchIds!.Contains(r.BatchId.Value)) || (r.Student.BatchId.HasValue && scope.AssignedBatchIds!.Contains(r.Student.BatchId.Value))))
                    ));
                }
                else
                {
                    query = query.Where(r => false);
                }
            }
        }

        // Status Filter
        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<RegularizationStatus>(status, true, out var regStatus))
        {
            query = query.Where(r => r.Status == regStatus);
        }

        if (studentId.HasValue && studentId.Value != Guid.Empty)
            query = query.Where(r => r.StudentId == studentId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            query = query.Where(r => r.ClassId == classId.Value || (r.Student != null && r.Student.ClassId == classId.Value));

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            query = query.Where(r => r.SectionId == sectionId.Value || (r.Student != null && r.Student.SectionId == sectionId.Value));

        if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(r => r.BatchId == batchId.Value || (r.Student != null && r.Student.BatchId == batchId.Value));

        if (!string.IsNullOrWhiteSpace(academicScope) && academicScope != "All")
        {
            if (academicScope.Equals("School", StringComparison.OrdinalIgnoreCase))
                query = query.Where(r => r.Student != null && (r.Student.IsSchoolStudent || r.Student.ClassId != null));
            else if (academicScope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
                query = query.Where(r => r.BatchId != null || (r.Student != null && (r.Student.IsCoachingStudent || r.Student.BatchId != null)));
        }

        if (month.HasValue && month.Value > 0)
            query = query.Where(r => r.AttendanceDate.Month == month.Value);

        if (year.HasValue && year.Value > 0)
            query = query.Where(r => r.AttendanceDate.Year == year.Value);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(r =>
                (r.Student != null && (r.Student.StudentName.ToLower().Contains(s) || r.Student.RollNumber.ToLower().Contains(s))) ||
                r.Reason.ToLower().Contains(s) ||
                r.ReasonCategory.ToLower().Contains(s));
        }

        var list = await query
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new StudentAttendanceRegularizationDto(
                r.Id,
                r.TenantId,
                r.BranchId,
                r.StudentId,
                r.Student != null ? r.Student.StudentName : "Unknown",
                r.Student != null ? r.Student.RollNumber : "—",
                r.ClassId ?? (r.Student != null ? r.Student.ClassId : null),
                r.Student != null && r.Student.Class != null ? r.Student.Class.Name : null,
                r.SectionId ?? (r.Student != null ? r.Student.SectionId : null),
                r.Student != null && r.Student.Section != null ? r.Student.Section.Name : null,
                r.BatchId ?? (r.Student != null ? r.Student.BatchId : null),
                r.Batch != null ? r.Batch.Name : (r.Student != null && r.Student.Batch != null ? r.Student.Batch.Name : null),
                r.AttendanceDate,
                r.RequestedStatus.ToString(),
                r.ReasonCategory,
                r.Reason,
                r.AttachmentUrl,
                r.Status.ToString(),
                r.ReviewedBy,
                r.ReviewedAt,
                r.ReviewRemarks,
                r.AppliedBy,
                r.CreatedAt,
                r.UpdatedAt
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("stats")]
    public async Task<ActionResult<StudentRegularizationStatsDto>> GetStats()
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var query = _db.StudentAttendanceRegularizations
            .AsNoTracking()
            .Include(r => r.Student)
            .Where(r => r.TenantId == tenantId);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(r => !r.BranchId.HasValue || r.BranchId == branchId);
        }

        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            if (scope.StudentId.HasValue)
            {
                query = query.Where(r => r.StudentId == scope.StudentId.Value);
            }
            else
            {
                return Ok(new StudentRegularizationStatsDto(0, 0, 0, 0));
            }
        }
        else if (scope.Scope == "Teacher")
        {
            var hasSections = scope.AssignedSectionIds != null && scope.AssignedSectionIds.Count > 0;
            var hasBatches = scope.AssignedBatchIds != null && scope.AssignedBatchIds.Count > 0;

            if (hasSections || hasBatches)
            {
                query = query.Where(r => r.Student != null && (
                    (hasSections && r.Student.SectionId.HasValue && scope.AssignedSectionIds!.Contains(r.Student.SectionId.Value)) ||
                    (hasBatches && ((r.BatchId.HasValue && scope.AssignedBatchIds!.Contains(r.BatchId.Value)) || (r.Student.BatchId.HasValue && scope.AssignedBatchIds!.Contains(r.Student.BatchId.Value))))
                ));
            }
            else
            {
                return Ok(new StudentRegularizationStatsDto(0, 0, 0, 0));
            }
        }

        var total = await query.CountAsync();
        var pending = await query.CountAsync(r => r.Status == RegularizationStatus.Pending);
        var approved = await query.CountAsync(r => r.Status == RegularizationStatus.Approved);
        var rejected = await query.CountAsync(r => r.Status == RegularizationStatus.Rejected);

        return Ok(new StudentRegularizationStatsDto(total, pending, approved, rejected));
    }

    [HttpPost]
    public async Task<ActionResult<StudentAttendanceRegularizationDto>> ApplyRegularization([FromBody] ApplyStudentRegularizationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        Guid targetStudentId = dto.StudentId;
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            if (!scope.StudentId.HasValue)
                return BadRequest(new { message = "No student profile is linked to your login." });
            targetStudentId = scope.StudentId.Value;
        }

        var student = await _db.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .FirstOrDefaultAsync(s => s.Id == targetStudentId && s.TenantId == tenantId);

        if (student == null) return NotFound(new { message = "Student not found." });

        if (dto.AttendanceDate.Date > DateTime.UtcNow.Date)
            return BadRequest(new { message = "Cannot regularize attendance for a future date." });

        var attSettings = await _db.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId);
        var weeklyOffPattern = (!student.IsSchoolStudent && student.IsCoachingStudent)
            ? (attSettings?.CoachingWeeklyOffPattern ?? "SundayOnly")
            : (attSettings?.StudentWeeklyOffPattern ?? "SundayOnly");
        if (WeeklyOffHelper.IsWeeklyOff(dto.AttendanceDate, weeklyOffPattern))
            return BadRequest(new { message = $"Attendance cannot be regularized on a configured Weekly Off ({dto.AttendanceDate:dddd})." });

        // Check if an existing request is pending for this student on this date
        var alreadyPending = await _db.StudentAttendanceRegularizations.AnyAsync(r =>
            r.TenantId == tenantId &&
            r.StudentId == targetStudentId &&
            r.AttendanceDate.Date == dto.AttendanceDate.Date &&
            r.Status == RegularizationStatus.Pending);

        if (alreadyPending)
            return Conflict(new { message = $"A regularization request for {dto.AttendanceDate:dd MMM yyyy} is already pending review." });

        // Parse requested status
        var requestedStatus = TeacherAttendanceStatus.Present;
        if (Enum.TryParse<TeacherAttendanceStatus>(dto.RequestedStatus, true, out var parsedStatus))
        {
            requestedStatus = parsedStatus;
        }

        string appliedByLabel = scope.Scope switch
        {
            "Student" => "Student",
            "Parent" => "Parent",
            "Teacher" => (student.IsCoachingStudent || student.BatchId != null) ? "Coaching Batch Mentor" : "Class Teacher",
            _ => "School Admin"
        };

        var reg = new StudentAttendanceRegularization
        {
            TenantId = tenantId,
            BranchId = student.BranchId ?? _currentUser.BranchId,
            StudentId = student.Id,
            ClassId = student.ClassId,
            SectionId = student.SectionId,
            BatchId = dto.BatchId ?? student.BatchId,
            AttendanceDate = dto.AttendanceDate.Date,
            RequestedStatus = requestedStatus,
            ReasonCategory = string.IsNullOrWhiteSpace(dto.ReasonCategory) ? "OnDuty" : dto.ReasonCategory.Trim(),
            Reason = dto.Reason.Trim(),
            AttachmentUrl = dto.AttachmentUrl?.Trim(),
            Status = RegularizationStatus.Pending,
            AppliedBy = appliedByLabel,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.StudentAttendanceRegularizations.Add(reg);
        await _db.SaveChangesAsync();

        return Ok(new StudentAttendanceRegularizationDto(
            reg.Id,
            reg.TenantId,
            reg.BranchId,
            reg.StudentId,
            student.StudentName,
            student.RollNumber,
            student.ClassId,
            student.Class?.Name,
            student.SectionId,
            student.Section?.Name,
            reg.BatchId,
            student.Batch?.Name,
            reg.AttendanceDate,
            reg.RequestedStatus.ToString(),
            reg.ReasonCategory,
            reg.Reason,
            reg.AttachmentUrl,
            reg.Status.ToString(),
            reg.ReviewedBy,
            reg.ReviewedAt,
            reg.ReviewRemarks,
            reg.AppliedBy,
            reg.CreatedAt,
            reg.UpdatedAt
        ));
    }

    [HttpPut("{id}/review")]
    public async Task<IActionResult> ReviewRegularization(Guid id, [FromBody] ReviewStudentRegularizationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        // Security Check: Students and Parents cannot review/approve regularizations!
        if (scope.Scope == "Student" || scope.Scope == "Parent")
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Students and parents are not authorized to review attendance regularizations." });
        }

        var reg = await _db.StudentAttendanceRegularizations
            .Include(r => r.Student)
            .FirstOrDefaultAsync(r => r.Id == id && r.TenantId == tenantId);

        if (reg == null) return NotFound(new { message = "Regularization request not found." });

        if (reg.Status != RegularizationStatus.Pending)
        {
            return Conflict(new { message = $"This request has already been {reg.Status}." });
        }

        // If Teacher, ensure student belongs to their assigned Class/Section or mentored Batch
        if (scope.Scope == "Teacher")
        {
            var allowedSection = scope.AssignedSectionIds != null && reg.Student != null && reg.Student.SectionId.HasValue && scope.AssignedSectionIds.Contains(reg.Student.SectionId.Value);
            var regBatchId = reg.BatchId ?? reg.Student?.BatchId;
            var allowedBatch = scope.AssignedBatchIds != null && regBatchId.HasValue && scope.AssignedBatchIds.Contains(regBatchId.Value);

            if (!allowedSection && !allowedBatch)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "You can only review attendance regularizations for students in your assigned Class & Section or Mentored Coaching Batch." });
            }
        }

        var approverName = scope.ReviewerName;
        reg.Status = dto.Approve ? RegularizationStatus.Approved : RegularizationStatus.Rejected;
        reg.ReviewedBy = approverName;
        reg.ReviewedAt = DateTime.UtcNow;
        reg.ReviewRemarks = dto.ReviewRemarks?.Trim();
        reg.UpdatedAt = DateTime.UtcNow;

        // =========================================================================
        // ATTENDANCE SYNCHRONIZATION: Update or Create Student Attendance Record
        // =========================================================================
        if (dto.Approve)
        {
            var targetStatus = reg.RequestedStatus;
            if (!string.IsNullOrWhiteSpace(dto.ApprovedStatus) && Enum.TryParse<TeacherAttendanceStatus>(dto.ApprovedStatus, true, out var customStatus))
            {
                targetStatus = customStatus;
            }

            var attDate = reg.AttendanceDate.Date;
            var att = await _db.StudentAttendances
                .FirstOrDefaultAsync(a => a.StudentId == reg.StudentId && a.AttendanceDate.Date == attDate);

            var statusNote = reg.ReasonCategory switch
            {
                "OnDuty" => $"[On-Duty / OD] {reg.Reason}",
                "Medical" => $"[Medical Excused] {reg.Reason}",
                "RollCallError" => $"[Roll Call Corrected] {reg.Reason}",
                "PunchMiss" => $"[Biometric Missed] {reg.Reason}",
                _ => $"[Regularized] {reg.Reason}"
            };

            if (att == null)
            {
                att = new StudentAttendance
                {
                    TenantId = tenantId,
                    BranchId = reg.BranchId ?? _currentUser.BranchId,
                    StudentId = reg.StudentId,
                    AttendanceDate = attDate,
                    Status = targetStatus,
                    CaptureSource = "Regularization",
                    Remarks = $"Regularized by {approverName}: {statusNote}",
                    MarkedBy = approverName,
                    CreatedAt = DateTime.UtcNow
                };
                _db.StudentAttendances.Add(att);
            }
            else
            {
                att.Status = targetStatus;
                att.CaptureSource = "Regularization";
                att.Remarks = $"Regularized by {approverName}: {statusNote}";
                att.MarkedBy = approverName;
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = dto.Approve
                ? "Attendance regularization approved. Attendance register successfully updated."
                : "Attendance regularization rejected.",
            status = reg.Status.ToString()
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteRegularization(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var scope = await GetUserAccessScopeAsync(tenantId);

        var reg = await _db.StudentAttendanceRegularizations.FirstOrDefaultAsync(r => r.Id == id && r.TenantId == tenantId);
        if (reg == null) return NotFound(new { message = "Regularization request not found." });

        if ((scope.Scope == "Student" || scope.Scope == "Parent") && reg.StudentId != scope.StudentId)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "You cannot delete requests for other students." });
        }

        if (reg.Status != RegularizationStatus.Pending && (scope.Scope == "Student" || scope.Scope == "Parent"))
        {
            return BadRequest(new { message = "Only Pending regularization requests can be deleted/cancelled." });
        }

        _db.StudentAttendanceRegularizations.Remove(reg);
        await _db.SaveChangesAsync();

        return Ok(new { message = "Regularization request removed successfully." });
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

        // 0. Check if Admin / Principal / Director / Manager / SuperAdmin — Always full access
        if (roleName.Contains("Admin", StringComparison.OrdinalIgnoreCase) ||
            roleName.Contains("Principal", StringComparison.OrdinalIgnoreCase) ||
            roleName.Contains("Director", StringComparison.OrdinalIgnoreCase) ||
            roleName.Contains("Manager", StringComparison.OrdinalIgnoreCase) ||
            roleName.Contains("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
            roleName.Contains("Owner", StringComparison.OrdinalIgnoreCase))
        {
            var adminName = user?.FullName ?? "Administrator";
            return ("Admin", null, null, null, $"{adminName} (Admin)");
        }

        // 1. Check if Student — via DB link
        var studentRecord = await _db.Students.FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);
        if (studentRecord != null)
        {
            return ("Student", null, null, studentRecord.Id, user?.FullName ?? "Student");
        }

        // 2. Check if Parent — via DB link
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
        var defAdminName = user?.FullName ?? "Administrator";
        return ("Admin", null, null, null, $"{defAdminName} (Admin)");
    }
}
