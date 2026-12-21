using IMSERP.API.Helpers;
using IMSERP.API.Hubs;
using IMSERP.API.Services;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Common;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/online-classes")]
[Authorize]
public class OnlineClassesController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IHubContext<OnlineClassHub> _hubContext;
    private readonly IMenuPermissionService _menuPermissions;

    public OnlineClassesController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IHubContext<OnlineClassHub> hubContext,
        IMenuPermissionService menuPermissions)
    {
        _db = db;
        _currentUser = currentUser;
        _hubContext = hubContext;
        _menuPermissions = menuPermissions;
    }

    private static DateTime GetIstTodayDate()
    {
        var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
    }

    private bool IsStudentOrParentRole() =>
        string.Equals(_currentUser.UserRole, "Student", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(_currentUser.UserRole, "Parent", StringComparison.OrdinalIgnoreCase);

    private bool IsTeacherRole() =>
        string.Equals(_currentUser.UserRole, "Teacher", StringComparison.OrdinalIgnoreCase);

    private async Task<List<Student>> ResolveCurrentStudentsAsync()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        var students = await _db.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive && (s.UserId == userId || s.ParentUserId == userId))
            .ToListAsync();

        if (students.Count == 0)
        {
            var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                students = await _db.Students.AsNoTracking()
                    .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.IsActive && (
                        (!string.IsNullOrEmpty(user.PhoneNumber) && (s.ParentWhatsAppPhone == user.PhoneNumber || s.EmergencyContactPhone == user.PhoneNumber)) ||
                        (!string.IsNullOrEmpty(user.FullName) && s.StudentName == user.FullName)
                    ))
                    .ToListAsync();
            }
        }
        return students;
    }

    private static bool StudentMatchesSession(Student student, OnlineClassSession session)
    {
        if (session.BatchId.HasValue)
        {
            return student.BatchId == session.BatchId.Value;
        }
        if (session.ClassId.HasValue)
        {
            return student.ClassId == session.ClassId.Value &&
                   (!session.SectionId.HasValue || !student.SectionId.HasValue || student.SectionId == session.SectionId.Value);
        }
        return true;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<OnlineClassSessionDto>>> GetSessions(
        [FromQuery] DateTime? date,
        [FromQuery] string? academicScope,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId,
        [FromQuery] string? status,
        [FromQuery] Guid? branchId,
        [FromQuery] bool mineOnly = false)
    {
        var tenantId = _currentUser.TenantId;
        var effectiveBranchId = _currentUser.BranchId ?? branchId;
        var userId = _currentUser.UserId;

        var query = _db.OnlineClassSessions
            .AsNoTracking()
            .Include(s => s.Branch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Attendances)
            .Where(s => s.TenantId == tenantId);

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
        {
            query = query.Where(s => !s.BranchId.HasValue || s.BranchId == effectiveBranchId.Value);
        }

        List<Student>? linkedStudents = null;
        if (IsStudentOrParentRole())
        {
            linkedStudents = await ResolveCurrentStudentsAsync();
            if (linkedStudents.Count == 0)
            {
                return Ok(new List<OnlineClassSessionDto>());
            }

            var classIds = linkedStudents.Where(s => s.ClassId.HasValue).Select(s => s.ClassId!.Value).Distinct().ToList();
            var batchIds = linkedStudents.Where(s => s.BatchId.HasValue).Select(s => s.BatchId!.Value).Distinct().ToList();
            query = query.Where(s =>
                (s.BatchId.HasValue && batchIds.Contains(s.BatchId.Value)) ||
                (s.ClassId.HasValue && !s.BatchId.HasValue && classIds.Contains(s.ClassId.Value)) ||
                (!s.ClassId.HasValue && !s.BatchId.HasValue));
        }
        else if (mineOnly && IsTeacherRole())
        {
            var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && t.UserId == userId);
            if (teacher != null)
            {
                query = query.Where(s => s.TeacherId == teacher.Id || s.CreatedByUserId == userId);
            }
            else
            {
                query = query.Where(s => s.CreatedByUserId == userId);
            }
        }

        if (date.HasValue)
        {
            var targetDate = date.Value.Date;
            query = query.Where(s => s.ScheduledDate.Date == targetDate);
        }

        if (!string.IsNullOrWhiteSpace(academicScope) && !academicScope.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(s => s.AcademicScope == academicScope);
        }

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value);
        }

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            query = query.Where(s => !s.SectionId.HasValue || s.SectionId == sectionId.Value);
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(s => s.Status == status);
        }

        var list = await query
            .OrderByDescending(s => s.Status == "Live")
            .ThenByDescending(s => s.ScheduledDate)
            .ThenBy(s => s.StartTime)
            .Take(200)
            .ToListAsync();

        if (linkedStudents != null)
        {
            list = list.Where(s => linkedStudents.Any(st => StudentMatchesSession(st, s))).ToList();
        }

        var result = list.Select(s => ToDto(s, userId)).ToList();
        return Ok(result);
    }

    [HttpGet("timetable-slots")]
    public async Task<ActionResult<IEnumerable<OnlineClassTimetableSlotDto>>> GetTimetableSlots([FromQuery] DateTime? date)
    {
        if (IsStudentOrParentRole())
        {
            return Ok(new List<OnlineClassTimetableSlotDto>());
        }

        var tenantId = _currentUser.TenantId;
        var targetDate = (date ?? GetIstTodayDate()).Date;
        var dow = targetDate.DayOfWeek.ToString();
        var shortDow = dow.Length >= 3 ? dow[..3] : dow;

        var settings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);
        var schoolOffPattern = settings?.StudentWeeklyOffPattern;
        var coachingOffPattern = settings?.CoachingWeeklyOffPattern ?? settings?.StudentWeeklyOffPattern;

        var query = _db.TeacherBatchAssignments
            .AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Include(a => a.Batch)
            .Where(a => a.TenantId == tenantId && a.IsActive);

        if (_currentUser.BranchId.HasValue)
        {
            var branchId = _currentUser.BranchId.Value;
            query = query.Where(a => a.Teacher != null && (!a.Teacher.BranchId.HasValue || a.Teacher.BranchId == branchId));
        }

        if (IsTeacherRole())
        {
            var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && t.UserId == _currentUser.UserId);
            if (teacher != null)
            {
                query = query.Where(a => a.TeacherId == teacher.Id);
            }
        }

        var assignments = await query.ToListAsync();

        var todaysSessions = await _db.OnlineClassSessions
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.ScheduledDate.Date == targetDate && s.Status != "Cancelled")
            .ToListAsync();

        var slots = new List<OnlineClassTimetableSlotDto>();
        foreach (var a in assignments)
        {
            bool isCoaching = a.BatchId.HasValue;
            var activePattern = isCoaching ? coachingOffPattern : schoolOffPattern;
            if (WeeklyOffHelper.IsWeeklyOff(targetDate, activePattern))
            {
                continue;
            }

            if (!string.IsNullOrWhiteSpace(a.DaysOfWeek) &&
                !a.DaysOfWeek.Contains(dow, StringComparison.OrdinalIgnoreCase) &&
                !a.DaysOfWeek.Contains(shortDow, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var (startStr, endStr) = ParseTimeSlot(a.TimeSlot);
            var matchedSession = todaysSessions.FirstOrDefault(s =>
                s.SubjectName.Equals(a.Subject ?? "", StringComparison.OrdinalIgnoreCase) &&
                s.ClassId == a.ClassId &&
                s.SectionId == a.SectionId &&
                s.BatchId == a.BatchId &&
                s.StartTime == startStr);

            slots.Add(new OnlineClassTimetableSlotDto(
                AssignmentId: a.Id,
                SubjectName: a.Subject ?? "Subject",
                AcademicScope: isCoaching ? "Coaching" : "School",
                ClassId: a.ClassId,
                ClassName: a.Class?.Name ?? a.Batch?.Class?.Name,
                SectionId: a.SectionId,
                SectionName: a.Section?.Name,
                BatchId: a.BatchId,
                BatchName: a.Batch?.Name,
                TeacherId: a.TeacherId,
                TeacherName: a.Teacher?.FullName ?? "Faculty",
                TimeSlot: string.IsNullOrWhiteSpace(a.TimeSlot) ? $"{startStr} - {endStr}" : a.TimeSlot,
                StartTime: startStr,
                EndTime: endStr,
                ExistingSessionId: matchedSession?.Id,
                ExistingSessionStatus: matchedSession?.Status
            ));
        }

        return Ok(slots.OrderBy(s => s.StartTime).ThenBy(s => s.ClassName).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<OnlineClassSessionDto>> CreateSession([FromBody] CreateOnlineClassSessionDto dto)
    {
        if (IsStudentOrParentRole() || !await _menuPermissions.HasPermissionAsync("/online-classes", MenuPermissionOperation.Create)) return Forbid();
        if (string.IsNullOrWhiteSpace(dto.Title) || string.IsNullOrWhiteSpace(dto.SubjectName))
        {
            return BadRequest(new { message = "Class Title and Subject are required." });
        }

        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId;
        var resolvedTeacher = await ResolveTeacherForCreateAsync(dto.TeacherId);
        var scope = string.Equals(dto.AcademicScope, "Coaching", StringComparison.OrdinalIgnoreCase) ? "Coaching" : "School";
        var provider = string.Equals(dto.ProviderType, "ExternalLink", StringComparison.OrdinalIgnoreCase)
            ? "ExternalLink"
            : "BuiltInVideoRoom";

        if (provider == "ExternalLink" && string.IsNullOrWhiteSpace(dto.MeetingUrl))
        {
            return BadRequest(new { message = "Meeting URL is required when using External Meet/Zoom Link mode." });
        }

        var session = new OnlineClassSession
        {
            TenantId = tenantId,
            BranchId = branchId,
            Title = dto.Title.Trim(),
            SubjectName = dto.SubjectName.Trim(),
            Topic = dto.Topic?.Trim(),
            AcademicScope = scope,
            ClassId = dto.ClassId,
            SectionId = scope == "School" ? dto.SectionId : null,
            BatchId = scope == "Coaching" ? dto.BatchId : null,
            TeacherId = resolvedTeacher.TeacherId,
            TeacherName = resolvedTeacher.TeacherName,
            CreatedByUserId = _currentUser.UserId,
            ScheduledDate = (dto.ScheduledDate == default ? GetIstTodayDate() : dto.ScheduledDate.Date),
            StartTime = string.IsNullOrWhiteSpace(dto.StartTime) ? "09:00" : dto.StartTime.Trim(),
            EndTime = string.IsNullOrWhiteSpace(dto.EndTime) ? "09:45" : dto.EndTime.Trim(),
            RoomCode = $"cls_{Guid.NewGuid():N}"[..16],
            ProviderType = provider,
            MeetingUrl = provider == "ExternalLink" ? dto.MeetingUrl?.Trim() : null,
            Status = dto.StartImmediately ? "Live" : "Scheduled",
            AllowStudentMic = dto.AllowStudentMic,
            AllowStudentCamera = dto.AllowStudentCamera,
            AllowStudentChat = dto.AllowStudentChat,
            AutoMarkAttendance = dto.AutoMarkAttendance,
            StartedAt = dto.StartImmediately ? DateTime.UtcNow : null,
            CreatedAt = DateTime.UtcNow
        };

        _db.OnlineClassSessions.Add(session);
        await _db.SaveChangesAsync();

        var loaded = await LoadSessionWithRefsAsync(session.Id);
        return Ok(ToDto(loaded!, _currentUser.UserId));
    }

    [HttpPost("go-live-from-slot")]
    public async Task<ActionResult<OnlineClassSessionDto>> GoLiveFromSlot([FromBody] GoLiveFromSlotDto dto)
    {
        if (IsStudentOrParentRole() || !await _menuPermissions.HasPermissionAsync("/online-classes", MenuPermissionOperation.Create)) return Forbid();
        var tenantId = _currentUser.TenantId;

        var assignment = await _db.TeacherBatchAssignments
            .Include(a => a.Teacher)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Include(a => a.Batch)
            .FirstOrDefaultAsync(a => a.Id == dto.AssignmentId && a.TenantId == tenantId);

        if (assignment == null)
        {
            return NotFound(new { message = "Timetable allocation slot not found." });
        }

        var targetDate = (dto.ScheduledDate ?? GetIstTodayDate()).Date;
        var (startStr, endStr) = ParseTimeSlot(assignment.TimeSlot);
        bool isCoaching = assignment.BatchId.HasValue;
        string subject = assignment.Subject ?? "Live Class";
        string scope = isCoaching ? "Coaching" : "School";

        var existing = await _db.OnlineClassSessions
            .FirstOrDefaultAsync(s =>
                s.TenantId == tenantId &&
                s.ScheduledDate.Date == targetDate &&
                s.SubjectName == subject &&
                s.ClassId == assignment.ClassId &&
                s.SectionId == assignment.SectionId &&
                s.BatchId == assignment.BatchId &&
                s.StartTime == startStr &&
                s.Status != "Cancelled");

        if (existing != null)
        {
            existing.Status = "Live";
            existing.StartedAt ??= DateTime.UtcNow;
            await _db.SaveChangesAsync();
            await BroadcastStatusAsync(existing.Id, "Live", existing.RecordingUrl);
            var reloaded = await LoadSessionWithRefsAsync(existing.Id);
            return Ok(ToDto(reloaded!, _currentUser.UserId));
        }

        var classLabel = assignment.Class?.Name ?? "";
        var secLabel = assignment.Section?.Name ?? "";
        var batchLabel = assignment.Batch?.Name ?? "";
        var audience = !string.IsNullOrWhiteSpace(batchLabel)
            ? $"{classLabel} · {batchLabel}".Trim(' ', '·')
            : $"{classLabel} {secLabel}".Trim();

        var session = new OnlineClassSession
        {
            TenantId = tenantId,
            BranchId = assignment.Teacher?.BranchId ?? assignment.Batch?.BranchId ?? assignment.Class?.BranchId ?? _currentUser.BranchId,
            Title = string.IsNullOrWhiteSpace(audience) ? subject : $"{audience} — {subject}",
            SubjectName = subject,
            Topic = dto.Topic?.Trim(),
            AcademicScope = scope,
            ClassId = assignment.ClassId,
            SectionId = assignment.SectionId,
            BatchId = assignment.BatchId,
            TeacherId = assignment.TeacherId,
            TeacherName = assignment.Teacher?.FullName ?? "Faculty",
            CreatedByUserId = _currentUser.UserId,
            ScheduledDate = targetDate,
            StartTime = startStr,
            EndTime = endStr,
            RoomCode = $"cls_{Guid.NewGuid():N}"[..16],
            ProviderType = string.Equals(dto.ProviderType, "ExternalLink", StringComparison.OrdinalIgnoreCase) ? "ExternalLink" : "BuiltInVideoRoom",
            MeetingUrl = dto.MeetingUrl?.Trim(),
            Status = "Live",
            AllowStudentMic = dto.AllowStudentMic,
            AllowStudentCamera = false,
            AllowStudentChat = dto.AllowStudentChat,
            AutoMarkAttendance = dto.AutoMarkAttendance,
            StartedAt = DateTime.UtcNow,
            CreatedAt = DateTime.UtcNow
        };

        _db.OnlineClassSessions.Add(session);
        await _db.SaveChangesAsync();
        await BroadcastStatusAsync(session.Id, "Live", null);

        var loaded = await LoadSessionWithRefsAsync(session.Id);
        return Ok(ToDto(loaded!, _currentUser.UserId));
    }

    [HttpPost("{id:guid}/start")]
    public async Task<ActionResult<OnlineClassSessionDto>> StartSession(Guid id)
    {
        if (IsStudentOrParentRole() || !await _menuPermissions.HasPermissionAsync("/online-classes", MenuPermissionOperation.Edit)) return Forbid();
        var session = await _db.OnlineClassSessions.FirstOrDefaultAsync(s => s.Id == id && s.TenantId == _currentUser.TenantId);
        if (session == null) return NotFound();

        session.Status = "Live";
        session.StartedAt ??= DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await BroadcastStatusAsync(session.Id, "Live", session.RecordingUrl);
        var loaded = await LoadSessionWithRefsAsync(session.Id);
        return Ok(ToDto(loaded!, _currentUser.UserId));
    }

    [HttpPost("{id:guid}/end")]
    public async Task<ActionResult<OnlineClassSessionDto>> EndSession(Guid id, [FromBody] EndOnlineClassDto? dto)
    {
        if (IsStudentOrParentRole() || !await _menuPermissions.HasPermissionAsync("/online-classes", MenuPermissionOperation.Edit)) return Forbid();
        var session = await _db.OnlineClassSessions
            .Include(s => s.Attendances)
            .FirstOrDefaultAsync(s => s.Id == id && s.TenantId == _currentUser.TenantId);
        if (session == null) return NotFound();

        var nowUtc = DateTime.UtcNow;
        session.Status = "Completed";
        session.EndedAt = nowUtc;
        if (!string.IsNullOrWhiteSpace(dto?.RecordingUrl))
        {
            session.RecordingUrl = dto.RecordingUrl.Trim();
        }

        foreach (var att in session.Attendances.Where(a => !a.LeftAt.HasValue))
        {
            att.LeftAt = nowUtc;
            att.DurationMinutes = Math.Max(1, (int)Math.Round((nowUtc - att.JoinedAt).TotalMinutes));
        }

        await _db.SaveChangesAsync();
        await BroadcastStatusAsync(session.Id, "Completed", session.RecordingUrl);

        var loaded = await LoadSessionWithRefsAsync(session.Id);
        return Ok(ToDto(loaded!, _currentUser.UserId));
    }

    [HttpPost("{id:guid}/join")]
    public async Task<ActionResult<OnlineClassAttendanceDto>> JoinSession(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var userId = _currentUser.UserId;
        var session = await _db.OnlineClassSessions.FirstOrDefaultAsync(s => s.Id == id && s.TenantId == tenantId);
        if (session == null) return NotFound(new { message = "Online class session not found." });

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        var displayName = user?.FullName ?? _currentUser.Username ?? "Participant";
        var role = _currentUser.UserRole ?? "Student";

        Student? student = null;
        if (IsStudentOrParentRole())
        {
            var linkedStudents = await ResolveCurrentStudentsAsync();
            student = linkedStudents.FirstOrDefault(st => StudentMatchesSession(st, session))
                ?? linkedStudents.FirstOrDefault();
        }
        var nowUtc = DateTime.UtcNow;

        var existingAtt = await _db.OnlineClassAttendances.FirstOrDefaultAsync(a =>
            a.TenantId == tenantId && a.SessionId == session.Id && a.UserId == userId);

        bool autoMarked = false;
        if (student != null && string.Equals(role, "Student", StringComparison.OrdinalIgnoreCase) && session.AutoMarkAttendance)
        {
            var istToday = GetIstTodayDate();
            var stream = session.AcademicScope == "Coaching" ? "Coaching" : "School";
            var dailyAtt = await _db.StudentAttendances.FirstOrDefaultAsync(a =>
                a.TenantId == tenantId && a.StudentId == student.Id && a.AttendanceDate == istToday && a.Stream == stream);

            if (dailyAtt == null)
            {
                var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
                var istNow = TimeZoneInfo.ConvertTimeFromUtc(nowUtc, tz);
                _db.StudentAttendances.Add(new StudentAttendance
                {
                    TenantId = tenantId,
                    BranchId = student.BranchId ?? session.BranchId,
                    StudentId = student.Id,
                    AttendanceDate = istToday,
                    Stream = stream,
                    CheckInTime = istNow.ToString("HH:mm"),
                    Status = TeacherAttendanceStatus.Present,
                    CaptureSource = "OnlineClass",
                    MarkedBy = "online-classroom",
                    CapturedAt = nowUtc
                });
                autoMarked = true;
            }
            else if (dailyAtt.Status == TeacherAttendanceStatus.Absent)
            {
                dailyAtt.Status = TeacherAttendanceStatus.Present;
                dailyAtt.CaptureSource = "OnlineClass";
                autoMarked = true;
            }
        }

        if (existingAtt == null)
        {
            existingAtt = new OnlineClassAttendance
            {
                TenantId = tenantId,
                BranchId = session.BranchId ?? _currentUser.BranchId,
                SessionId = session.Id,
                StudentId = student?.Id,
                UserId = userId,
                ParticipantName = student != null && role.Equals("Student", StringComparison.OrdinalIgnoreCase)
                    ? student.StudentName
                    : displayName,
                ParticipantRole = role,
                JoinedAt = nowUtc,
                JoinCount = 1,
                IsAutoMarkedPresent = autoMarked
            };
            _db.OnlineClassAttendances.Add(existingAtt);
        }
        else
        {
            existingAtt.JoinCount += 1;
            existingAtt.LeftAt = null;
            if (autoMarked) existingAtt.IsAutoMarkedPresent = true;
        }

        await _db.SaveChangesAsync();

        return Ok(new OnlineClassAttendanceDto(
            existingAtt.Id,
            existingAtt.SessionId,
            existingAtt.StudentId,
            student?.RollNumber ?? student?.AdmissionNumber,
            existingAtt.UserId,
            existingAtt.ParticipantName,
            existingAtt.ParticipantRole,
            existingAtt.JoinedAt,
            existingAtt.LeftAt,
            existingAtt.DurationMinutes,
            existingAtt.JoinCount,
            existingAtt.IsAutoMarkedPresent
        ));
    }

    [HttpPost("{id:guid}/leave")]
    public async Task<IActionResult> LeaveSession(Guid id)
    {
        var att = await _db.OnlineClassAttendances.FirstOrDefaultAsync(a =>
            a.TenantId == _currentUser.TenantId && a.SessionId == id && a.UserId == _currentUser.UserId);
        if (att != null)
        {
            var nowUtc = DateTime.UtcNow;
            att.LeftAt = nowUtc;
            att.DurationMinutes = Math.Max(1, (int)Math.Round((nowUtc - att.JoinedAt).TotalMinutes));
            await _db.SaveChangesAsync();
        }
        return Ok(new { message = "Left online classroom." });
    }

    [HttpGet("{id:guid}/attendance")]
    public async Task<ActionResult<OnlineClassAttendanceReportDto>> GetSessionAttendance(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var session = await _db.OnlineClassSessions
            .AsNoTracking()
            .Include(s => s.Attendances)
                .ThenInclude(a => a.Student)
            .FirstOrDefaultAsync(s => s.Id == id && s.TenantId == tenantId);
        if (session == null) return NotFound();

        if (IsStudentOrParentRole())
        {
            var linkedStudents = await ResolveCurrentStudentsAsync();
            var myStudentIds = linkedStudents.Select(s => s.Id).ToHashSet();
            var selfOnly = session.Attendances
                .Where(a => a.UserId == _currentUser.UserId || (a.StudentId.HasValue && myStudentIds.Contains(a.StudentId.Value)))
                .Select(a => new OnlineClassAttendanceDto(
                    a.Id, a.SessionId, a.StudentId, a.Student?.RollNumber ?? a.Student?.AdmissionNumber,
                    a.UserId, a.ParticipantName, a.ParticipantRole, a.JoinedAt, a.LeftAt,
                    a.DurationMinutes, a.JoinCount, a.IsAutoMarkedPresent))
                .ToList();

            return Ok(new OnlineClassAttendanceReportDto(session.Id, session.Title, session.SubjectName, 1, selfOnly.Count, selfOnly, new()));
        }

        IQueryable<Student> stuQuery = _db.Students.AsNoTracking().Where(s => s.TenantId == tenantId && s.IsActive);
        if (session.BranchId.HasValue)
        {
            stuQuery = stuQuery.Where(s => !s.BranchId.HasValue || s.BranchId == session.BranchId.Value);
        }
        if (session.BatchId.HasValue)
        {
            stuQuery = stuQuery.Where(s => s.BatchId == session.BatchId.Value);
        }
        else if (session.ClassId.HasValue)
        {
            stuQuery = stuQuery.Where(s => s.ClassId == session.ClassId.Value && (!session.SectionId.HasValue || s.SectionId == session.SectionId.Value));
        }

        var eligibleStudents = await stuQuery.OrderBy(s => s.StudentName).ToListAsync();
        var joinedStudentIds = session.Attendances.Where(a => a.StudentId.HasValue).Select(a => a.StudentId!.Value).ToHashSet();

        var participants = session.Attendances
            .OrderByDescending(a => a.JoinedAt)
            .Select(a => new OnlineClassAttendanceDto(
                a.Id,
                a.SessionId,
                a.StudentId,
                a.Student?.RollNumber ?? a.Student?.AdmissionNumber,
                a.UserId,
                a.ParticipantName,
                a.ParticipantRole,
                a.JoinedAt,
                a.LeftAt,
                a.DurationMinutes,
                a.JoinCount,
                a.IsAutoMarkedPresent))
            .ToList();

        var absentStudents = eligibleStudents
            .Where(s => !joinedStudentIds.Contains(s.Id))
            .Select(s => new OnlineClassAbsentStudentDto(s.Id, s.StudentName, s.RollNumber, s.AdmissionNumber))
            .ToList();

        return Ok(new OnlineClassAttendanceReportDto(
            session.Id,
            session.Title,
            session.SubjectName,
            eligibleStudents.Count,
            joinedStudentIds.Count,
            participants,
            absentStudents
        ));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteSession(Guid id)
    {
        if (IsStudentOrParentRole() || !await _menuPermissions.HasPermissionAsync("/online-classes", MenuPermissionOperation.Delete)) return Forbid();
        var session = await _db.OnlineClassSessions.FirstOrDefaultAsync(s => s.Id == id && s.TenantId == _currentUser.TenantId);
        if (session == null) return NotFound();

        _db.OnlineClassSessions.Remove(session);
        await _db.SaveChangesAsync();
        await BroadcastStatusAsync(id, "Cancelled", null);
        return Ok(new { message = "Online class session deleted." });
    }

    private Task BroadcastStatusAsync(Guid sessionId, string status, string? recordingUrl) =>
        _hubContext.Clients.Group($"online_room_{sessionId}").SendAsync("ClassStatusChanged", new
        {
            sessionId = sessionId.ToString(),
            status,
            recordingUrl
        });

    private async Task<OnlineClassSession?> LoadSessionWithRefsAsync(Guid id) =>
        await _db.OnlineClassSessions
            .AsNoTracking()
            .Include(s => s.Branch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Include(s => s.Attendances)
            .FirstOrDefaultAsync(s => s.Id == id);

    private async Task<(Guid? TeacherId, string TeacherName)> ResolveTeacherForCreateAsync(Guid? requestedTeacherId)
    {
        var tenantId = _currentUser.TenantId;
        if (requestedTeacherId.HasValue && requestedTeacherId.Value != Guid.Empty)
        {
            var t = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(x => x.Id == requestedTeacherId.Value && x.TenantId == tenantId);
            if (t != null) return (t.Id, t.FullName);
        }

        var selfTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.UserId == _currentUser.UserId && t.TenantId == tenantId);
        if (selfTeacher != null) return (selfTeacher.Id, selfTeacher.FullName);

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        return (null, user?.FullName ?? _currentUser.Username ?? "Faculty");
    }

    private static (string Start, string End) ParseTimeSlot(string? timeSlot)
    {
        if (string.IsNullOrWhiteSpace(timeSlot)) return ("09:00", "09:45");
        var parts = timeSlot.Split(new[] { "-", "–", "to" }, StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length >= 2)
        {
            return (parts[0].Trim(), parts[1].Trim());
        }
        return (parts[0].Trim(), "09:45");
    }

    private static OnlineClassSessionDto ToDto(OnlineClassSession s, Guid currentUserId) => new(
        Id: s.Id,
        TenantId: s.TenantId,
        BranchId: s.BranchId,
        BranchName: s.Branch?.Name,
        Title: s.Title,
        SubjectName: s.SubjectName,
        Topic: s.Topic,
        AcademicScope: s.AcademicScope,
        ClassId: s.ClassId,
        ClassName: s.Class?.Name,
        SectionId: s.SectionId,
        SectionName: s.Section?.Name,
        BatchId: s.BatchId,
        BatchName: s.Batch?.Name,
        TeacherId: s.TeacherId,
        TeacherName: s.TeacherName,
        ScheduledDate: s.ScheduledDate,
        StartTime: s.StartTime,
        EndTime: s.EndTime,
        RoomCode: s.RoomCode,
        ProviderType: s.ProviderType,
        MeetingUrl: s.MeetingUrl,
        RecordingUrl: s.RecordingUrl,
        Status: s.Status,
        AllowStudentMic: s.AllowStudentMic,
        AllowStudentCamera: s.AllowStudentCamera,
        AllowStudentChat: s.AllowStudentChat,
        AutoMarkAttendance: s.AutoMarkAttendance,
        StartedAt: s.StartedAt,
        EndedAt: s.EndedAt,
        CreatedAt: s.CreatedAt,
        JoinedCount: s.Attendances?.Count ?? 0,
        CurrentUserJoined: s.Attendances?.Any(a => a.UserId == currentUserId) ?? false
    );
}
