using IMSERP.API.Helpers;
using IMSERP.API.Services;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Common;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class StudentsController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;
    private readonly IPasswordHasherService _passwordHasher;
    private readonly IWebHostEnvironment _env;
    private readonly ILoginAttemptTracker _loginTracker;

    public StudentsController(
        IIMSERPDbContext dbContext,
        ICurrentUserService currentUser,
        IPasswordHasherService passwordHasher,
        IWebHostEnvironment env,
        ILoginAttemptTracker loginTracker)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
        _passwordHasher = passwordHasher;
        _env = env;
        _loginTracker = loginTracker;
    }

    private static string NormalizePhoneWithPrefix(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;
        var digits = System.Text.RegularExpressions.Regex.Replace(phone, @"\D", "");
        if (digits.Length == 10) return "+91" + digits;
        if (digits.Length == 12 && digits.StartsWith("91")) return "+" + digits;
        return phone.Trim();
    }

    private static bool TryParseAttendanceStatus(string value, out TeacherAttendanceStatus status)
    {
        if (!Enum.TryParse(value, true, out status)) return false;
        return status is TeacherAttendanceStatus.Present
            or TeacherAttendanceStatus.Absent
            or TeacherAttendanceStatus.Late
            or TeacherAttendanceStatus.HalfDay
            or TeacherAttendanceStatus.Holiday
            or TeacherAttendanceStatus.Leave;
    }

    public static TeacherAttendanceStatus EvaluateStudentSmartAttendanceStatus(
        TeacherAttendanceStatus declaredStatus, string? inTime, string? outTime, AttendanceSettings? settings = null, string? scopeOrShift = null, string? customStartTime = null, string? customEndTime = null)
    {
        if (declaredStatus == TeacherAttendanceStatus.Holiday || 
            declaredStatus == TeacherAttendanceStatus.WeekOff || 
            declaredStatus == TeacherAttendanceStatus.Leave ||
            declaredStatus == TeacherAttendanceStatus.Absent)
        {
            return declaredStatus;
        }

        if (string.IsNullOrWhiteSpace(inTime))
            return declaredStatus;

        var inMin = ParseTimeToMinutes(inTime);
        if (inMin == null)
            return declaredStatus;

        var isCoaching = string.Equals(scopeOrShift, "coaching", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "coaching_morning", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "coaching_afternoon", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "coaching_evening", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "morning", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "evening", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "afternoon", StringComparison.OrdinalIgnoreCase);

        // Dynamic Shift Inference: If scopeOrShift not specified, infer coaching vs school based on check-in timing
        // Coaching in India typically operates in early morning (< 07:30 AM / 450m) or late afternoon/evening (>= 15:30 / 930m)
        if (!isCoaching && string.IsNullOrWhiteSpace(scopeOrShift))
        {
            if (inMin.Value < 450 || inMin.Value >= 930 || (!string.IsNullOrWhiteSpace(customStartTime) && !string.IsNullOrWhiteSpace(customEndTime)))
            {
                isCoaching = true;
            }
        }

        int shiftStartMin;
        int shiftEndMin;
        int graceMinutes;

        if (isCoaching)
        {
            if (!string.IsNullOrWhiteSpace(customStartTime) && !string.IsNullOrWhiteSpace(customEndTime))
            {
                // Batch-specific custom timing
                shiftStartMin = ParseTimeToMinutes(customStartTime) ?? 420;
                shiftEndMin = ParseTimeToMinutes(customEndTime) ?? 600;
                graceMinutes = string.Equals(scopeOrShift, "evening", StringComparison.OrdinalIgnoreCase) || inMin.Value >= 930
                    ? (settings?.CoachingEveningGraceMinutes ?? 15)
                    : (settings?.CoachingMorningGraceMinutes ?? 15);
            }
            else if (string.Equals(scopeOrShift, "coaching_evening", StringComparison.OrdinalIgnoreCase) || string.Equals(scopeOrShift, "evening", StringComparison.OrdinalIgnoreCase) || inMin.Value >= 930)
            {
                // Coaching Evening Shift
                shiftStartMin = ParseTimeToMinutes(settings?.CoachingEveningStartTime ?? "16:00") ?? 960;
                shiftEndMin = ParseTimeToMinutes(settings?.CoachingEveningEndTime ?? "19:00") ?? 1140;
                graceMinutes = settings?.CoachingEveningGraceMinutes ?? 15;
            }
            else if (string.Equals(scopeOrShift, "coaching_afternoon", StringComparison.OrdinalIgnoreCase) || string.Equals(scopeOrShift, "afternoon", StringComparison.OrdinalIgnoreCase) || (inMin.Value >= 690 && inMin.Value < 930))
            {
                // Coaching Afternoon Shift
                shiftStartMin = 720;
                shiftEndMin = 900;
                graceMinutes = settings?.CoachingMorningGraceMinutes ?? 15;
            }
            else
            {
                // Coaching Morning Shift
                shiftStartMin = ParseTimeToMinutes(settings?.CoachingMorningStartTime ?? "07:00") ?? 420;
                shiftEndMin = ParseTimeToMinutes(settings?.CoachingMorningEndTime ?? "10:00") ?? 600;
                graceMinutes = settings?.CoachingMorningGraceMinutes ?? 15;
            }
        }
        else
        {
            // School Shift (Daytime)
            shiftStartMin = ParseTimeToMinutes(customStartTime ?? settings?.StudentShiftStartTime ?? "08:00") ?? 480;
            shiftEndMin = ParseTimeToMinutes(customEndTime ?? settings?.StudentShiftEndTime ?? "14:00") ?? 840;
            graceMinutes = settings?.StudentGracePeriodMinutes ?? 15;
        }

        int lateCutoffMin = shiftStartMin + graceMinutes;

        // Solution B: Dynamic Duration & Ratio-Based Thresholds (Zero hardcoding)
        int shiftDuration = shiftEndMin - shiftStartMin;
        if (shiftDuration <= 0)
        {
            shiftDuration = isCoaching ? 150 : 360;
        }
        int expectedDuration = shiftDuration;

        // Dynamic thresholds:
        // Full Day qualification: >= 70% of expected duration
        // Half Day qualification: 35% to 69% of expected duration
        // Absent (insufficient attendance): < 35% of expected duration
        int fullDayMinThreshold = (int)Math.Round(expectedDuration * 0.70);
        int halfDayMinThreshold = (int)Math.Round(expectedDuration * 0.35);

        // If School mode and admin configured a specific StudentHalfDayThresholdMinutes, respect it
        if (!isCoaching && (settings?.StudentHalfDayThresholdMinutes ?? 0) > 0)
        {
            fullDayMinThreshold = settings!.StudentHalfDayThresholdMinutes;
            halfDayMinThreshold = fullDayMinThreshold / 2;
        }

        // If outTime is provided, evaluate work duration
        if (!string.IsNullOrWhiteSpace(outTime))
        {
            var outMin = ParseTimeToMinutes(outTime);
            if (outMin != null)
            {
                int calculatedOut = outMin.Value;
                if (calculatedOut <= inMin.Value)
                {
                    if (!outTime.Contains("AM", StringComparison.OrdinalIgnoreCase) && !outTime.Contains("PM", StringComparison.OrdinalIgnoreCase))
                    {
                        if (calculatedOut + 720 > inMin.Value && calculatedOut + 720 <= 1440)
                        {
                            calculatedOut += 720;
                        }
                    }
                }

                int diff = calculatedOut - inMin.Value;
                if (diff > 0)
                {
                    if (diff < halfDayMinThreshold)
                    {
                        return TeacherAttendanceStatus.Absent;
                    }
                    if (diff < fullDayMinThreshold)
                    {
                        return TeacherAttendanceStatus.HalfDay;
                    }
                }
            }
        }

        if (declaredStatus == TeacherAttendanceStatus.HalfDay)
        {
            return TeacherAttendanceStatus.HalfDay;
        }

        // Punctuality detection based on check-in arrival time
        if (inMin.Value > lateCutoffMin || declaredStatus == TeacherAttendanceStatus.Late)
        {
            return TeacherAttendanceStatus.Late;
        }

        return TeacherAttendanceStatus.Present;
    }

    private static (string ScopeOrShift, string? CustomStartTime, string? CustomEndTime) ResolveRecordEvaluationContext(
        StudentAttendance attendance, Student student, string? requestedStream = null)
    {
        bool isSchoolRecord = string.Equals(requestedStream, "school", StringComparison.OrdinalIgnoreCase)
            || attendance.CaptureSource == "ManualSchoolBulk"
            || attendance.CaptureSource == "School"
            || attendance.CaptureSource == "SchoolManual"
            || attendance.CaptureSource == "ManualSchool"
            || (attendance.CaptureSource == "Hybrid" && (string.Equals(requestedStream, "school", StringComparison.OrdinalIgnoreCase) || student.IsSchoolStudent));

        bool isCoachingRecord = !isSchoolRecord && (
            string.Equals(requestedStream, "coaching", StringComparison.OrdinalIgnoreCase)
            || attendance.CaptureSource == "ManualBulk"
            || attendance.CaptureSource == "Coaching"
            || attendance.CaptureSource == "CoachingManual"
            || attendance.CaptureSource == "ManualCoaching"
            || attendance.CaptureSource == "Hybrid"
            || (student.IsCoachingStudent && !student.IsSchoolStudent)
            || (student.Batch != null && !string.IsNullOrWhiteSpace(student.Batch.StartTime) && string.Equals(attendance.CheckInTime, student.Batch.StartTime, StringComparison.OrdinalIgnoreCase))
        );

        if (isCoachingRecord)
        {
            return (student.Batch?.Shift ?? "coaching", student.Batch?.StartTime, student.Batch?.EndTime);
        }

        if (isSchoolRecord || student.IsSchoolStudent)
        {
            return ("school", null, null);
        }

        return (student.Batch?.Shift ?? "coaching", student.Batch?.StartTime, student.Batch?.EndTime);
    }

    private static (string ScopeOrShift, string? CustomStartTime, string? CustomEndTime) ResolveRecordEvaluationContext(
        string? captureSource, string? checkInTime, bool isSchoolStudent, bool isCoachingStudent,
        string? batchShift, string? batchStartTime, string? batchEndTime, string? requestedStream = null)
    {
        bool isSchoolRecord = string.Equals(requestedStream, "school", StringComparison.OrdinalIgnoreCase)
            || captureSource == "ManualSchoolBulk"
            || captureSource == "School"
            || captureSource == "SchoolManual"
            || captureSource == "ManualSchool"
            || (captureSource == "Hybrid" && (string.Equals(requestedStream, "school", StringComparison.OrdinalIgnoreCase) || isSchoolStudent));

        bool isCoachingRecord = !isSchoolRecord && (
            string.Equals(requestedStream, "coaching", StringComparison.OrdinalIgnoreCase)
            || captureSource == "ManualBulk"
            || captureSource == "Coaching"
            || captureSource == "CoachingManual"
            || captureSource == "ManualCoaching"
            || captureSource == "Hybrid"
            || (isCoachingStudent && !isSchoolStudent)
            || (!string.IsNullOrWhiteSpace(batchStartTime) && string.Equals(checkInTime, batchStartTime, StringComparison.OrdinalIgnoreCase))
        );

        if (isCoachingRecord)
        {
            return (batchShift ?? "coaching", batchStartTime, batchEndTime);
        }

        if (isSchoolRecord || isSchoolStudent)
        {
            return ("school", null, null);
        }

        return (batchShift ?? "coaching", batchStartTime, batchEndTime);
    }

    private static int? ParseTimeToMinutes(string timeStr)
    {
        if (string.IsNullOrWhiteSpace(timeStr)) return null;
        var str = timeStr.Trim();
        var match = System.Text.RegularExpressions.Regex.Match(str, @"^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        if (!match.Success) return null;

        if (!int.TryParse(match.Groups[1].Value, out int hour) || !int.TryParse(match.Groups[2].Value, out int minute))
            return null;

        string meridiem = match.Groups[3].Value.ToUpperInvariant();
        if (meridiem == "PM")
        {
            if (hour < 12) hour += 12;
        }
        else if (meridiem == "AM")
        {
            if (hour == 12) hour = 0;
        }

        return hour * 60 + minute;
    }

    private static StudentAttendanceDto MapStudentAttendance(StudentAttendance attendance, Student student, AttendanceSettings? settings = null, string? stream = null)
    {
        var rawDt = attendance.CapturedAt ?? (attendance.CreatedAt != default ? attendance.CreatedAt : (DateTime?)null);
        DateTime? capturedUtc = rawDt.HasValue
            ? DateTime.SpecifyKind(rawDt.Value, DateTimeKind.Utc)
            : null;

        var (scopeOrShift, customStart, customEnd) = ResolveRecordEvaluationContext(attendance, student, stream);
        var effStatus = EvaluateStudentSmartAttendanceStatus(
            attendance.Status, attendance.CheckInTime, attendance.CheckOutTime, settings, scopeOrShift, customStart, customEnd);

        return new(
            attendance.Id,
            attendance.StudentId,
            student.StudentName,
            student.RollNumber,
            attendance.AttendanceDate,
            effStatus.ToString(),
            attendance.Remarks,
            attendance.CaptureSource,
            capturedUtc,
            attendance.CheckInTime,
            attendance.CheckOutTime);
    }

    private async Task<bool> IsManualAttendanceAllowedAsync()
    {
        var settings = await _dbContext.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        return !string.Equals(settings?.StudentMode, "Biometric", StringComparison.OrdinalIgnoreCase);
    }

    private async Task<bool> IsManualCoachingAttendanceAllowedAsync()
    {
        var settings = await _dbContext.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        return !string.Equals(settings?.CoachingMode, "Biometric", StringComparison.OrdinalIgnoreCase);
    }

    private async Task<bool> HasAttendancePermissionAsync(string route, bool edit)
    {
        var user = await _dbContext.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user == null) return false;
        if (user.Role == IMSERP.Domain.Enums.UserRole.SuperAdmin || user.Role == IMSERP.Domain.Enums.UserRole.InstituteAdmin) return true;
        if (user.RoleId == null) return false;

        var hasDirect = await _dbContext.RolePermissions.AsNoTracking()
            .Where(permission => permission.RoleId == user.RoleId && (edit ? permission.CanEdit : permission.CanCreate))
            .Join(_dbContext.MenuItems, permission => permission.MenuItemId, menu => menu.Id, (permission, menu) => menu.RouteUrl)
            .AnyAsync(routeUrl => routeUrl == route);
        if (hasDirect) return true;

        if (route == "/attendance/permissions/manual" || route == "/attendance/permissions/correction")
        {
            return await _dbContext.RolePermissions.AsNoTracking()
                .Where(permission => permission.RoleId == user.RoleId && (edit ? permission.CanEdit : (permission.CanCreate || permission.CanEdit)))
                .Join(_dbContext.MenuItems, permission => permission.MenuItemId, menu => menu.Id, (permission, menu) => menu.RouteUrl)
                .AnyAsync(routeUrl => routeUrl == "/students/attendance");
        }

        return false;
    }

    private async Task<bool> CanEditPublicHolidayOrSundayAsync()
    {
        if (_currentUser.UserId == Guid.Empty) return false;

        var user = await _dbContext.Users.IgnoreQueryFilters().AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user?.RoleId == null) return false;

        return await _dbContext.RolePermissions.AsNoTracking()
            .Where(permission => permission.RoleId == user.RoleId && permission.CanEdit)
            .Join(_dbContext.MenuItems,
                permission => permission.MenuItemId,
                menu => menu.Id,
                (permission, menu) => menu.RouteUrl)
            .AnyAsync(route => route == "/teachers/attendance/ph-sun-edit");
    }

    private async Task<string> GetStudentWeeklyOffPatternAsync(Guid? tenantId = null, string? stream = null)
    {
        var tid = tenantId ?? _currentUser.TenantId;
        var settings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tid);
        if (string.Equals(stream, "Coaching", StringComparison.OrdinalIgnoreCase))
            return settings?.CoachingWeeklyOffPattern ?? "SundayOnly";
        return settings?.StudentWeeklyOffPattern ?? "SundayOnly";
    }

    private async Task<bool> IsPublicHolidayOrSundayAsync(DateTime date, string? stream = null)
    {
        var weeklyOffPattern = await GetStudentWeeklyOffPatternAsync(_currentUser.TenantId, stream);
        if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) return true;

        return await _dbContext.Holidays.AsNoTracking()
            .AnyAsync(holiday => holiday.IsActive && holiday.StartDate.Date <= date.Date && holiday.EndDate.Date >= date.Date);
    }

    [HttpGet("lookup")]
    [SkipMenuPermission]
    public async Task<IActionResult> GetStudentsLookup([FromQuery] Guid? classId = null, [FromQuery] Guid? sectionId = null, [FromQuery] Guid? batchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var query = _dbContext.Students.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive);

        if (classId.HasValue && classId != Guid.Empty)
            query = query.Where(s => s.ClassId == classId.Value);

        if (sectionId.HasValue && sectionId != Guid.Empty)
            query = query.Where(s => s.SectionId == sectionId.Value);

        if (batchId.HasValue && batchId != Guid.Empty)
            query = query.Where(s => s.BatchId == batchId.Value && s.IsCoachingStudent);

        var list = await query
            .OrderBy(s => s.SchoolRollNumber)
            .ThenBy(s => s.RollNumber)
            .ThenBy(s => s.StudentName)
            .Select(s => new {
                id = s.Id,
                rollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber ?? "",
                studentName = s.StudentName,
                batchId = s.BatchId,
                batchName = s.Batch != null ? s.Batch.Name : "",
                classId = s.ClassId,
                className = s.Class != null ? s.Class.Name : "",
                sectionId = s.SectionId,
                sectionName = s.Section != null ? s.Section.Name : "",
                schoolRollNumber = s.SchoolRollNumber ?? "",
                admissionNumber = s.AdmissionNumber ?? "",
                isSchoolStudent = s.IsSchoolStudent,
                isCoachingStudent = s.IsCoachingStudent,
                joiningDate = s.JoiningDate
            })
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<StudentDto>>> GetStudents(
        [FromQuery] Guid? batchId,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? studentId = null)
    {
        var query = _dbContext.Students.AsNoTracking()
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .AsQueryable();

        if (studentId.HasValue && studentId.Value != Guid.Empty)
        {
            query = query.Where(s => s.Id == studentId.Value &&
                                     s.TenantId == _currentUser.TenantId &&
                                     (_currentUser.BranchId == null ||
                                      s.BranchId == null ||
                                      s.BranchId == _currentUser.BranchId));
        }

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BranchId == branchId.Value || (s.Batch != null && s.Batch.BranchId == branchId.Value));
        }

        if (batchId.HasValue && batchId != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId);
        }
        else if (classId.HasValue && classId != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId);
        }

        query = query.OrderByDescending(s => s.JoiningDate).ThenByDescending(s => s.RollNumber);

        var list = await query.Select(s => new StudentDto(
            s.Id,
            s.BatchId,
            s.Batch != null ? s.Batch.Name : "",
            s.RollNumber,
            s.StudentName,
            s.ParentName,
            s.ParentWhatsAppPhone,
            s.IsActive,
            s.JoiningDate,
            s.Address,
            s.ProfilePhoto,
            s.BranchId,
            null,
            s.ClassId,
            s.Class != null ? s.Class.Name : null,
            s.SectionId,
            s.Section != null ? s.Section.Name : null,
            s.AdmissionNumber,
            s.SchoolRollNumber,
            s.CoachingRollNumber,
            s.IsSchoolStudent,
            s.IsCoachingStudent,
            s.MotherName,
            s.Gender,
            s.DateOfBirth,
            s.BloodGroup,
            s.IsHostelStudent,
            s.HostelBedId,
            s.HostelBed != null && s.HostelBed.Room != null && s.HostelBed.Room.Hostel != null ? s.HostelBed.Room.Hostel.Name : null,
            s.HostelBed != null && s.HostelBed.Room != null ? s.HostelBed.Room.RoomNumber : null,
            s.HostelBed != null ? s.HostelBed.BedCode : null,
            s.HostelBed != null && s.HostelBed.Room != null ? (Guid?)s.HostelBed.Room.HostelId : null,
            s.LeavingDate,
            s.LeavingReason,
            s.TCNumber,
            s.IsLibraryMember,
            s.LibraryCardNumber,
            s.LibraryMembershipType,
            s.MaxLibraryBooks,
            s.MonthlyLibraryFee,
            s.IsTransportStudent,
            s.TransportAllocationId,
            s.TransportAllocation != null && s.TransportAllocation.Route != null ? s.TransportAllocation.Route.RouteName : null,
            s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.StopName : null,
            s.TransportAllocation != null && s.TransportAllocation.Vehicle != null ? s.TransportAllocation.Vehicle.VehicleNumber : null,
            s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.MonthlyFare : 0,
            s.Section != null ? s.Section.ClassTeacherId : null,
            s.Section != null && s.Section.ClassTeacher != null ? s.Section.ClassTeacher.FullName : null,
            s.Section != null && s.Section.ClassTeacher != null ? s.Section.ClassTeacher.PhoneNumber : null,
            s.AadhaarNumber,
            s.PenNumber,
            s.ApaarId,
            s.Category,
            s.Religion,
            s.EmergencyContactName,
            s.EmergencyContactPhone,
            s.PreviousSchoolName,
            s.PreviousBoard,
            s.CoachingJoiningDate,
            null,
            null,
            false,
            null,
            null,
            false,
            false,
            null,
            s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteId : null,
            s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteStopId : null,
            s.TransportAllocation != null ? s.TransportAllocation.PickupDropType : null,
            s.CustomFieldsJson,
            s.CreatedAt,
            0m,
            s.Country,
            s.State,
            s.District,
            s.Block,
            s.CityOrVillage,
            s.PinCode,
            s.HouseStreet
        )).ToListAsync();

        if (list.Count > 0)
        {
            var studentIds = list.Select(x => x.Id).ToList();
            var kitOutwards = await _dbContext.InventoryOutwards
                .AsNoTracking()
                .Where(o => o.TenantId == _currentUser.TenantId &&
                            o.StudentId.HasValue &&
                            studentIds.Contains(o.StudentId.Value))
                .Select(o => new { o.StudentId, o.PaymentStatus })
                .ToListAsync();

            var kitByStudent = kitOutwards
                .GroupBy(x => x.StudentId!.Value)
                .ToDictionary(g => g.Key, g => g.First().PaymentStatus);

            if (kitByStudent.Count > 0)
            {
                list = list.Select(it => kitByStudent.TryGetValue(it.Id, out var status)
                    ? it with { HasAdmissionKit = true, KitStatus = status }
                    : it
                ).ToList();
            }

            list = await EnrichActiveTransportMappingsAsync(list);
        }

        return Ok(list);
    }

    private async Task<List<StudentDto>> EnrichActiveTransportMappingsAsync(List<StudentDto> dtos)
    {
        if (dtos == null || dtos.Count == 0)
            return dtos;

        var missingIds = dtos
            .Where(d => !d.TransportRouteId.HasValue || !d.TransportRouteStopId.HasValue || !d.TransportAllocationId.HasValue)
            .Select(d => d.Id)
            .Distinct()
            .ToList();

        if (missingIds.Count == 0)
            return dtos;

        var activeAllocs = await _dbContext.TransportAllocations
            .AsNoTracking()
            .Include(a => a.Route)
            .Include(a => a.Stop)
            .Include(a => a.Vehicle)
            .Where(a => a.TenantId == _currentUser.TenantId &&
                        a.Status == "Active" &&
                        a.StudentId.HasValue &&
                        missingIds.Contains(a.StudentId.Value))
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync();

        if (activeAllocs.Count == 0)
            return dtos;

        var allocByStudent = activeAllocs
            .GroupBy(a => a.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.First());

        return dtos.Select(d =>
        {
            if (!allocByStudent.TryGetValue(d.Id, out var alloc))
                return d;

            decimal effFare = (alloc.MonthlyFare > 0 || alloc.IsFreeAllocation)
                ? alloc.MonthlyFare
                : (alloc.Stop != null ? alloc.Stop.MonthlyFare : d.MonthlyTransportFare);

            return d with
            {
                IsTransportStudent = true,
                TransportAllocationId = d.TransportAllocationId ?? alloc.Id,
                TransportRouteId = d.TransportRouteId ?? alloc.RouteId,
                TransportRouteStopId = d.TransportRouteStopId ?? alloc.RouteStopId,
                TransportRouteName = d.TransportRouteName ?? alloc.Route?.RouteName,
                TransportStopName = d.TransportStopName ?? alloc.Stop?.StopName,
                TransportVehicleNumber = d.TransportVehicleNumber ?? alloc.Vehicle?.VehicleNumber,
                TransportPickupDropType = d.TransportPickupDropType ?? alloc.PickupDropType,
                MonthlyTransportFare = effFare
            };
        }).ToList();
    }

    [HttpGet("next-roll-number")]
    public async Task<ActionResult<object>> GetNextRollNumber([FromQuery] Guid batchId)
    {
        if (batchId == Guid.Empty)
            return BadRequest(new { message = "batchId is required." });

        var batch = await _dbContext.Batches
            .AsNoTracking()
            .Include(b => b.Class)
            .FirstOrDefaultAsync(b => b.Id == batchId);

        if (batch == null)
            return NotFound(new { message = "Batch not found." });

        // Financial Year calculation: e.g. "2026-2027" => "2026" (financial year start, not future 2027!)
        string fyShort;
        if (!string.IsNullOrWhiteSpace(batch.AcademicYear) && batch.AcademicYear.Contains('-'))
        {
            var parts = batch.AcademicYear.Split('-');
            fyShort = parts[0].Trim();
        }
        else
        {
            var now = DateTime.UtcNow;
            int fyStart = now.Month >= 4 ? now.Year : now.Year - 1;
            fyShort = fyStart.ToString();
        }

        // Anti-duplicate: find existing roll numbers in this batch to determine max sequence
        var existingRolls = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.BatchId == batchId)
            .Select(s => new { s.RollNumber, s.CoachingRollNumber })
            .ToListAsync();

        int maxSeq = 0;
        foreach (var item in existingRolls)
        {
            var rollStr = !string.IsNullOrWhiteSpace(item.CoachingRollNumber) ? item.CoachingRollNumber : item.RollNumber;
            if (!string.IsNullOrWhiteSpace(rollStr))
            {
                var dashIndex = rollStr.LastIndexOf('-');
                if (dashIndex >= 0 && dashIndex < rollStr.Length - 1)
                {
                    if (int.TryParse(rollStr.Substring(dashIndex + 1), out int parsedNum))
                    {
                        if (parsedNum > maxSeq) maxSeq = parsedNum;
                    }
                }
            }
        }

        int nextSeq = Math.Max(maxSeq + 1, existingRolls.Count + 1);
        var rollNumber = $"CH{fyShort}-{nextSeq:D3}";

        // Guarantee uniqueness across the whole tenant
        while (await _dbContext.Students.AsNoTracking().AnyAsync(s => s.RollNumber == rollNumber || s.CoachingRollNumber == rollNumber))
        {
            nextSeq++;
            rollNumber = $"CH{fyShort}-{nextSeq:D3}";
        }

        return Ok(new { 
            rollNumber,
            classId = batch.ClassId,
            className = batch.Class?.Name
        });
    }

    private async Task<(string InstPrefix, string EstYear, string FyCode)> ResolveTenantAdmissionTokensAsync(DateTime referenceDate)
    {
        var tenant = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        // Derive uppercase alphabetic prefix dynamically from Tenant.Code (preferred) or Tenant.Name initials — zero hardcoding, no EstablishedYear merge
        string codeLetters = new string((tenant?.Code ?? "").Where(char.IsLetter).ToArray()).ToUpperInvariant();
        string instPrefix;
        if (codeLetters.Length >= 2)
        {
            instPrefix = codeLetters.Length <= 6 ? codeLetters : codeLetters.Substring(0, 6);
        }
        else
        {
            var words = (tenant?.Name ?? "")
                .Split(new[] { ' ', '-', '_', '.', '&', '/' }, StringSplitOptions.RemoveEmptyEntries);
            var initials = string.Concat(words.Select(w => char.ToUpperInvariant(w[0])).Where(char.IsLetter));
            if (initials.Length >= 2)
            {
                instPrefix = initials.Length <= 6 ? initials : initials.Substring(0, 6);
            }
            else
            {
                var nameLetters = new string((tenant?.Name ?? "").Where(char.IsLetter).ToArray()).ToUpperInvariant();
                instPrefix = nameLetters.Length >= 2
                    ? nameLetters.Substring(0, Math.Min(4, nameLetters.Length))
                    : (nameLetters.Length == 1 ? nameLetters : "AD");
            }
        }

        string dojYear = referenceDate.Year.ToString();
        return (instPrefix, dojYear, string.Empty);
    }

    private async Task<(string AdmissionNumber, string Prefix, string InstPrefix, string EstYear, string FyCode)> GenerateUniqueAdmissionNumberAsync(DateTime referenceDate)
    {
        var (instPrefix, dojYear, fyCode) = await ResolveTenantAdmissionTokensAsync(referenceDate);

        var allExistingAdmNos = await _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId && !s.IsDeleted && s.AdmissionNumber != null && s.AdmissionNumber != "")
            .Select(s => s.AdmissionNumber!.Trim())
            .ToListAsync();

        var existingSet = new HashSet<string>(allExistingAdmNos, StringComparer.OrdinalIgnoreCase);

        string activePrefix = $"{instPrefix}{dojYear}";
        int padWidth = 3;

        if (allExistingAdmNos.Any())
        {
            // Dynamically preserve this tenant's dominant {Prefix}{Year}{Seq} format across any selected DOJ year (e.g. RNMS2026... -> RNMS2025...)
            var anyYearSeriesRegex = new System.Text.RegularExpressions.Regex(
                @"^([A-Za-z]+[-/_]?)(?:19|20)\d{2}([-/_]?)(\d{1,6})$",
                System.Text.RegularExpressions.RegexOptions.IgnoreCase);

            var dominantSeries = allExistingAdmNos
                .Select(c => anyYearSeriesRegex.Match(c))
                .Where(m => m.Success)
                .GroupBy(m => $"{m.Groups[1].Value.ToUpperInvariant()}|{m.Groups[2].Value}")
                .OrderByDescending(g => g.Count())
                .FirstOrDefault();

            if (dominantSeries != null)
            {
                var parts = dominantSeries.Key.Split('|');
                activePrefix = $"{parts[0]}{dojYear}{parts[1]}";
                padWidth = Math.Max(3, dominantSeries.Max(m => m.Groups[3].Value.Length));
            }
        }

        int maxSeq = 0;
        foreach (var code in allExistingAdmNos)
        {
            if (code.StartsWith(activePrefix, StringComparison.OrdinalIgnoreCase))
            {
                var tail = code.Substring(activePrefix.Length);
                if (int.TryParse(tail, out var num) && num > maxSeq) maxSeq = num;
            }
        }

        int nextSeq = maxSeq + 1;
        var candidate = $"{activePrefix}{nextSeq.ToString($"D{padWidth}")}";
        while (existingSet.Contains(candidate))
        {
            nextSeq++;
            candidate = $"{activePrefix}{nextSeq.ToString($"D{padWidth}")}";
        }

        return (candidate, activePrefix, instPrefix, dojYear, fyCode);
    }

    [HttpGet("next-admission-number")]
    public async Task<ActionResult<object>> GetNextAdmissionNumber([FromQuery] int? year = null, [FromQuery] string? joiningDate = null)
    {
        var istNow = DateTime.UtcNow.AddMinutes(330);
        DateTime refDate = istNow;

        if (!string.IsNullOrWhiteSpace(joiningDate) && DateTime.TryParse(joiningDate, out var parsedDoj))
        {
            refDate = parsedDoj;
        }
        else if (year.HasValue && year.Value >= 2000 && year.Value <= 2100)
        {
            refDate = new DateTime(year.Value, istNow.Month, Math.Min(istNow.Day, 28));
        }

        var (admissionNumber, prefix, instPrefix, estYear, fyCode) = await GenerateUniqueAdmissionNumberAsync(refDate);
        return Ok(new { admissionNumber, prefix, instPrefix, establishedYear = estYear, financialYear = fyCode });
    }

    [HttpGet("next-school-roll-number")]
    public async Task<ActionResult<object>> GetNextSchoolRollNumber([FromQuery] Guid classId)
    {
        if (classId == Guid.Empty)
            return BadRequest(new { message = "classId is required." });

        // Class-wide DB MAX + 1 (not section-wise): e.g. LKG -> 1,2,3... | UKG -> 1,2,3...
        var existingRolls = await _dbContext.Students.AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId && s.ClassId == classId && s.IsSchoolStudent && !s.IsDeleted)
            .Select(s => s.SchoolRollNumber ?? s.RollNumber)
            .ToListAsync();

        int maxRoll = 0;
        foreach (var r in existingRolls)
        {
            if (int.TryParse(r, out var n) && n > maxRoll) maxRoll = n;
        }

        return Ok(new { schoolRollNumber = (maxRoll + 1).ToString() });
    }

    [HttpGet("{id}/attendance")]
    public async Task<ActionResult<IEnumerable<StudentAttendanceDto>>> GetAttendance(
        Guid id, [FromQuery] int month = 0, [FromQuery] int year = 0, [FromQuery] string? stream = null)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var student = await _dbContext.Students.AsNoTracking().Include(s => s.Batch).FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var query = _dbContext.StudentAttendances.AsNoTracking()
            .Where(a => a.StudentId == id && a.AttendanceDate.Month == month && a.AttendanceDate.Year == year);

        if (string.Equals(stream, "coaching", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(a => a.Stream == "Coaching");
        }
        else if (string.Equals(stream, "school", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(a => a.Stream == "School");
        }

        var records = await query.OrderBy(a => a.AttendanceDate).ToListAsync();
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        return Ok(records.Select(a => MapStudentAttendance(a, student, attSettings, stream)));
    }

    private async Task<Student?> ResolveCurrentStudentAsync()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        var student = await _dbContext.Students.AsNoTracking()
            .FirstOrDefaultAsync(s => (s.UserId == userId || s.ParentUserId == userId) && s.TenantId == tenantId);

        if (student == null)
        {
            var user = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user != null)
            {
                student = await _dbContext.Students.AsNoTracking()
                    .FirstOrDefaultAsync(s => s.TenantId == tenantId && (
                        (!string.IsNullOrEmpty(user.PhoneNumber) && (s.ParentWhatsAppPhone == user.PhoneNumber || s.EmergencyContactPhone == user.PhoneNumber)) ||
                        (!string.IsNullOrEmpty(user.FullName) && s.StudentName == user.FullName)
                    ));

                if (student == null && !string.IsNullOrEmpty(user.Username) && user.Username.ToLower().StartsWith("student."))
                {
                    var candidateName = user.Username.Substring("student.".Length).Replace(".", " ");
                    student = await _dbContext.Students.AsNoTracking()
                        .FirstOrDefaultAsync(s => s.TenantId == tenantId && EF.Functions.Like(s.StudentName, $"%{candidateName}%"));
                }
            }
        }

        return student;
    }

    private static DateTime GetIstToday()
    {
        try
        {
            var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).Date;
        }
        catch
        {
            return DateTime.UtcNow.AddMinutes(330).Date;
        }
    }

    [HttpGet("attendance/ph-sun-edit-permission")]
    public async Task<ActionResult<object>> GetPublicHolidaySundayEditPermission()
    {
        return Ok(new { canEdit = await CanEditPublicHolidayOrSundayAsync() });
    }

    [HttpGet("attendance/report")]
    public async Task<ActionResult<AttendanceReportDto>> GetAttendanceReport(
        [FromQuery] int month = 0,
        [FromQuery] int year = 0,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] string? stream = null)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var monthStart = new DateTime(year, month, 1);
        var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
        var weeklyOffPattern = await GetStudentWeeklyOffPatternAsync(_currentUser.TenantId, stream);
        var sundayDates = new HashSet<DateTime>();
        for (var date = monthStart; date <= monthEnd; date = date.AddDays(1))
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) sundayDates.Add(date.Date);

        var holidayDates = new HashSet<DateTime>();
        var holidays = await _dbContext.Holidays.AsNoTracking()
            .Where(holiday => holiday.IsActive && holiday.StartDate.Date <= monthEnd && holiday.EndDate.Date >= monthStart)
            .ToListAsync();
        foreach (var holiday in holidays)
        {
            var start = holiday.StartDate.Date < monthStart ? monthStart : holiday.StartDate.Date;
            var end = holiday.EndDate.Date > monthEnd ? monthEnd : holiday.EndDate.Date;
            for (var date = start; date <= end; date = date.AddDays(1)) holidayDates.Add(date.Date);
        }

        var offDates = new HashSet<DateTime>(sundayDates);
        foreach (var h in holidayDates) offDates.Add(h);

        var studentsQuery = _dbContext.Students.AsNoTracking()
            .Where(student => student.IsActive);

        var isStudentOrParent = string.Equals(_currentUser.UserRole, "Student", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(_currentUser.UserRole, "Parent", StringComparison.OrdinalIgnoreCase);

        if (isStudentOrParent)
        {
            var currentStudent = await ResolveCurrentStudentAsync();
            if (currentStudent != null)
            {
                studentsQuery = studentsQuery.Where(student => student.Id == currentStudent.Id);
            }
            else
            {
                var userName = await _dbContext.Users.AsNoTracking()
                    .Where(u => u.Id == _currentUser.UserId)
                    .Select(u => u.FullName)
                    .FirstOrDefaultAsync();
                if (!string.IsNullOrEmpty(userName))
                {
                    studentsQuery = studentsQuery.Where(student => student.StudentName == userName);
                }
            }
        }
        else
        {
            var user = await _dbContext.Users.IgnoreQueryFilters().AsNoTracking()
                .Where(u => u.Id == _currentUser.UserId)
                .Select(u => new { u.Id, u.Role, u.Email, u.FullName })
                .FirstOrDefaultAsync();
            bool canManage = user != null && (
                user.Role == IMSERP.Domain.Enums.UserRole.SuperAdmin ||
                user.Role == IMSERP.Domain.Enums.UserRole.InstituteAdmin ||
                user.Role == IMSERP.Domain.Enums.UserRole.HR ||
                user.Role == IMSERP.Domain.Enums.UserRole.Accountant ||
                await HasAttendancePermissionAsync("/students/attendance", false) ||
                await HasAttendancePermissionAsync("/attendance/reports", false));
            if (!canManage)
            {
                var teacherId = await _dbContext.Teachers.AsNoTracking()
                    .Where(t =>
                        (t.UserId.HasValue && t.UserId.Value == _currentUser.UserId) ||
                        (user != null && !string.IsNullOrEmpty(user.Email) && t.Email == user.Email) ||
                        (user != null && !string.IsNullOrEmpty(user.FullName) && t.FullName == user.FullName))
                    .Select(t => (Guid?)t.Id)
                    .FirstOrDefaultAsync();

                if (teacherId.HasValue)
                {
                    var ctSections = await _dbContext.SchoolSections.AsNoTracking()
                        .Where(s => s.ClassTeacherId == teacherId.Value && s.IsActive)
                        .Select(s => new { s.Id, s.ClassId })
                        .ToListAsync();

                    var assignments = await _dbContext.TeacherBatchAssignments.AsNoTracking()
                        .Where(a => a.TeacherId == teacherId.Value && a.IsActive)
                        .Select(a => new { a.SectionId, a.ClassId, a.BatchId })
                        .ToListAsync();

                    var assignedSectionIds = assignments.Where(a => a.SectionId.HasValue).Select(a => a.SectionId!.Value).ToHashSet();
                    var assignedClassIds = assignments.Where(a => a.ClassId.HasValue).Select(a => a.ClassId!.Value).ToHashSet();
                    foreach (var s in ctSections)
                    {
                        assignedSectionIds.Add(s.Id);
                        assignedClassIds.Add(s.ClassId);
                    }

                    var assignedBatchIds = assignments.Where(a => a.BatchId.HasValue).Select(a => a.BatchId!.Value).ToHashSet();

                    studentsQuery = studentsQuery.Where(student =>
                        (student.SectionId.HasValue && assignedSectionIds.Contains(student.SectionId.Value)) ||
                        (student.ClassId.HasValue && assignedClassIds.Contains(student.ClassId.Value)) ||
                        (student.BatchId.HasValue && assignedBatchIds.Contains(student.BatchId.Value))
                    );
                }
            }

            if (!string.IsNullOrWhiteSpace(stream))
            {
                if (stream.Equals("school", StringComparison.OrdinalIgnoreCase))
                    studentsQuery = studentsQuery.Where(student => student.IsSchoolStudent);
                else if (stream.Equals("coaching", StringComparison.OrdinalIgnoreCase))
                    studentsQuery = studentsQuery.Where(student => student.IsCoachingStudent);
            }

            if (batchId.HasValue && batchId.Value != Guid.Empty)
                studentsQuery = studentsQuery.Where(student => student.BatchId == batchId.Value);

            if (classId.HasValue && classId.Value != Guid.Empty)
                studentsQuery = studentsQuery.Where(student => student.ClassId == classId.Value);

            if (sectionId.HasValue && sectionId.Value != Guid.Empty)
                studentsQuery = studentsQuery.Where(student => student.SectionId == sectionId.Value);
        }

        // Skinny SQL projection: load only the exact fields required (avoids joining full entities & unused blobs)
        var students = await studentsQuery
            .OrderBy(student => student.StudentName)
            .Select(student => new
            {
                student.Id,
                student.StudentName,
                student.SchoolRollNumber,
                student.CoachingRollNumber,
                student.RollNumber,
                student.AdmissionNumber,
                student.IsSchoolStudent,
                student.IsCoachingStudent,
                student.JoiningDate,
                student.ProfilePhoto,
                student.BiometricUserId,
                ClassName = student.Class != null ? student.Class.Name : null,
                SectionName = student.Section != null ? student.Section.Name : null,
                BatchName = student.Batch != null ? student.Batch.Name : null,
                BatchShift = student.Batch != null ? student.Batch.Shift : null,
                BatchStartTime = student.Batch != null ? student.Batch.StartTime : null,
                BatchEndTime = student.Batch != null ? student.Batch.EndTime : null
            })
            .ToListAsync();

        var isCoachingStream = string.Equals(stream, "coaching", StringComparison.OrdinalIgnoreCase);
        var isSchoolStream = string.Equals(stream, "school", StringComparison.OrdinalIgnoreCase);

        var studentIdSet = students.Select(s => s.Id).ToHashSet();
        var recordsByStudent = new Dictionary<Guid, Dictionary<DateTime, (TeacherAttendanceStatus Status, string? CheckInTime, string? CheckOutTime, string? CaptureSource, DateTime SortTs)>>(students.Count);

        if (students.Count > 0)
        {
            var attQuery = _dbContext.StudentAttendances.AsNoTracking()
                .Where(record => record.AttendanceDate >= monthStart && record.AttendanceDate <= monthEnd);

            if (isCoachingStream)
                attQuery = attQuery.Where(r => r.Stream == "Coaching");
            else if (isSchoolStream)
                attQuery = attQuery.Where(r => r.Stream == "School");

            // Use SQL IN filter only for targeted queries (<= 100 students); for larger rosters, SQL index (TenantId, AttendanceDate, StudentId) range seek + HashSet filter avoids 500+ parameter/OPENJSON overhead
            if (students.Count <= 100)
            {
                var studentIds = students.Select(s => s.Id).ToList();
                attQuery = attQuery.Where(r => studentIds.Contains(r.StudentId));
            }

            var rawRecords = await attQuery
                .Select(r => new
                {
                    r.StudentId,
                    Date = r.AttendanceDate.Date,
                    r.Status,
                    r.CheckInTime,
                    r.CheckOutTime,
                    r.CaptureSource,
                    SortTs = r.CapturedAt ?? r.CreatedAt
                })
                .ToListAsync();

            foreach (var r in rawRecords)
            {
                if (!studentIdSet.Contains(r.StudentId)) continue;
                if (!recordsByStudent.TryGetValue(r.StudentId, out var dayDict))
                {
                    dayDict = new Dictionary<DateTime, (TeacherAttendanceStatus, string?, string?, string?, DateTime)>();
                    recordsByStudent[r.StudentId] = dayDict;
                }
                if (!dayDict.TryGetValue(r.Date, out var existing) || r.SortTs > existing.SortTs)
                {
                    dayDict[r.Date] = (r.Status, r.CheckInTime, r.CheckOutTime, r.CaptureSource, r.SortTs);
                }
            }
        }

        var daysInMonth = DateTime.DaysInMonth(year, month);
        var totalWorkingDaysInMonth = Math.Max(0, daysInMonth - offDates.Count);
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        bool isDual = false;
        string? defaultStream = null;
        if (isStudentOrParent && students.Count == 1)
        {
            var st = students[0];
            isDual = st.IsSchoolStudent && st.IsCoachingStudent;
            defaultStream = isDual ? "all" : (st.IsSchoolStudent ? "school" : (st.IsCoachingStudent ? "coaching" : null));
        }

        // Precompute calendar flags & IST today ONCE instead of inside 500+ student iterations
        var todayDate = GetIstToday();
        var dayDates = new DateTime[daysInMonth];
        var dayIsSunday = new bool[daysInMonth];
        var dayIsHoliday = new bool[daysInMonth];
        var dayIsOff = new bool[daysInMonth];
        var dayBeforeToday = new bool[daysInMonth];
        var dayLeqToday = new bool[daysInMonth];
        int monthElapsedWorkingDays = 0;

        for (int i = 0; i < daysInMonth; i++)
        {
            var d = new DateTime(year, month, i + 1);
            dayDates[i] = d;
            dayIsSunday[i] = sundayDates.Contains(d);
            dayIsHoliday[i] = holidayDates.Contains(d);
            dayIsOff[i] = offDates.Contains(d);
            dayBeforeToday[i] = d < todayDate;
            dayLeqToday[i] = d <= todayDate;
            if (dayLeqToday[i] && !dayIsOff[i]) monthElapsedWorkingDays++;
        }

        var photoUrlCache = new Dictionary<string, string?>(StringComparer.Ordinal);
        var evaluatedDayStatuses = new Dictionary<DateTime, TeacherAttendanceStatus>();

        var rows = new List<AttendanceReportRowDto>(students.Count);
        foreach (var student in students)
        {
            recordsByStudent.TryGetValue(student.Id, out var dayDict);
            evaluatedDayStatuses.Clear();

            int present = 0, recordedAbsent = 0, late = 0, half = 0;
            if (dayDict != null && dayDict.Count > 0)
            {
                foreach (var kvp in dayDict)
                {
                    var rec = kvp.Value;
                    var (scopeOrShift, customStart, customEnd) = ResolveRecordEvaluationContext(
                        rec.CaptureSource, rec.CheckInTime, student.IsSchoolStudent, student.IsCoachingStudent,
                        student.BatchShift, student.BatchStartTime, student.BatchEndTime, stream);
                    var eff = EvaluateStudentSmartAttendanceStatus(
                        rec.Status, rec.CheckInTime, rec.CheckOutTime, attSettings, scopeOrShift, customStart, customEnd);
                    evaluatedDayStatuses[kvp.Key] = eff;

                    switch (eff)
                    {
                        case TeacherAttendanceStatus.Present: present++; break;
                        case TeacherAttendanceStatus.Absent: recordedAbsent++; break;
                        case TeacherAttendanceStatus.Late: late++; break;
                        case TeacherAttendanceStatus.HalfDay: half++; break;
                    }
                }
            }

            int absent = recordedAbsent;
            decimal attendedWeighted = present + late + (half * 0.5m);
            int markedWorkingDays = present + recordedAbsent + late + half;
            decimal attendancePercentage = markedWorkingDays > 0
                ? Math.Min(100m, Math.Round((attendedWeighted / markedWorkingDays) * 100m, 1))
                : 0m;

            string schoolClass = student.ClassName != null
                ? $"{student.ClassName}{(student.SectionName != null ? " - " + student.SectionName : "")}"
                : "";
            string coachingBatch = student.BatchName ?? "";

            string roll;
            string group;

            if (isCoachingStream)
            {
                roll = !string.IsNullOrWhiteSpace(student.CoachingRollNumber)
                    ? student.CoachingRollNumber
                    : (!string.IsNullOrWhiteSpace(student.RollNumber) ? student.RollNumber : student.AdmissionNumber ?? "");
                group = !string.IsNullOrWhiteSpace(coachingBatch)
                    ? $"Batch: {coachingBatch}"
                    : (student.IsCoachingStudent ? "Coaching (No Batch)" : "");
            }
            else if (isSchoolStream)
            {
                roll = !string.IsNullOrWhiteSpace(student.SchoolRollNumber)
                    ? student.SchoolRollNumber
                    : (!string.IsNullOrWhiteSpace(student.RollNumber) ? student.RollNumber : student.AdmissionNumber ?? "");
                group = !string.IsNullOrWhiteSpace(schoolClass)
                    ? schoolClass
                    : (student.IsSchoolStudent ? "School" : "");
            }
            else
            {
                if (student.IsSchoolStudent && student.IsCoachingStudent)
                {
                    roll = $"Sch: {student.SchoolRollNumber ?? student.RollNumber} | Coa: {student.CoachingRollNumber ?? "-"}";
                    group = !string.IsNullOrWhiteSpace(schoolClass) && !string.IsNullOrWhiteSpace(coachingBatch)
                        ? $"{schoolClass} • Batch: {coachingBatch}"
                        : (!string.IsNullOrWhiteSpace(schoolClass) ? schoolClass : coachingBatch);
                }
                else
                {
                    roll = !string.IsNullOrWhiteSpace(student.SchoolRollNumber)
                        ? student.SchoolRollNumber
                        : (!string.IsNullOrWhiteSpace(student.RollNumber) ? student.RollNumber : student.AdmissionNumber ?? "");

                    group = student.BatchName
                        ?? (!string.IsNullOrWhiteSpace(schoolClass) ? schoolClass : "");
                }
            }

            var hasJoiningDate = student.JoiningDate != default;
            var joinDateOnly = student.JoiningDate.Date;
            int pastUnmarkedWorkingDays = 0;
            int elapsedWorkingDaysForStudent = 0;

            var dailyStatusesList = new List<string>(daysInMonth);
            for (int i = 0; i < daysInMonth; i++)
            {
                var curDt = dayDates[i];
                bool afterJoining = !hasJoiningDate || curDt >= joinDateOnly;

                if (afterJoining && !dayIsOff[i])
                {
                    if (dayLeqToday[i]) elapsedWorkingDaysForStudent++;
                    if (dayBeforeToday[i] && (dayDict == null || !dayDict.ContainsKey(curDt)))
                    {
                        pastUnmarkedWorkingDays++;
                    }
                }

                if (dayIsSunday[i])
                {
                    dailyStatusesList.Add("Off");
                }
                else if (dayIsHoliday[i])
                {
                    dailyStatusesList.Add("H");
                }
                else if (evaluatedDayStatuses.TryGetValue(curDt, out var eff))
                {
                    dailyStatusesList.Add(eff switch
                    {
                        TeacherAttendanceStatus.Present => "P",
                        TeacherAttendanceStatus.Absent => "A",
                        TeacherAttendanceStatus.Late => "L",
                        TeacherAttendanceStatus.HalfDay => "HD",
                        _ => "LV"
                    });
                }
                else
                {
                    dailyStatusesList.Add("-");
                }
            }

            string? resolvedPhoto = null;
            if (!string.IsNullOrWhiteSpace(student.ProfilePhoto))
            {
                if (!photoUrlCache.TryGetValue(student.ProfilePhoto, out resolvedPhoto))
                {
                    resolvedPhoto = ImageStorageHelper.ResolveExistingFileUrl(student.ProfilePhoto, _env.ContentRootPath);
                    photoUrlCache[student.ProfilePhoto] = resolvedPhoto;
                }
            }

            rows.Add(new AttendanceReportRowDto(
                student.Id,
                student.StudentName,
                roll,
                group,
                present,
                absent,
                late,
                half,
                offDates.Count,
                totalWorkingDaysInMonth,
                attendancePercentage,
                string.Join(",", dailyStatusesList),
                schoolClass,
                coachingBatch,
                student.SchoolRollNumber,
                student.CoachingRollNumber,
                student.IsSchoolStudent,
                student.IsCoachingStudent,
                elapsedWorkingDaysForStudent,
                hasJoiningDate ? student.JoiningDate.ToString("yyyy-MM-dd") : null,
                resolvedPhoto,
                pastUnmarkedWorkingDays,
                student.BiometricUserId
            ));
        }

        return Ok(new AttendanceReportDto(
            "Student", 
            month, 
            year, 
            rows.Count, 
            rows.Sum(row => row.PresentDays), 
            rows.Sum(row => row.AbsentDays), 
            rows.Sum(row => row.LateDays), 
            rows.Sum(row => row.HalfDays), 
            rows.Sum(row => row.HolidayDays), 
            rows,
            isDual,
            defaultStream,
            totalWorkingDaysInMonth,
            monthElapsedWorkingDays,
            rows.Count,
            1,
            rows.Count,
            rows.Sum(row => row.UnmarkedDays)
        ));
    }

    [HttpGet("{id}/attendance/summary")]
    public async Task<ActionResult<StudentAttendanceSummaryDto>> GetAttendanceSummary(
        Guid id, [FromQuery] int month = 0, [FromQuery] int year = 0, [FromQuery] string? stream = null)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var student = await _dbContext.Students.AsNoTracking().Include(s => s.Batch).FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var monthStart = new DateTime(year, month, 1);
        var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
        var query = _dbContext.StudentAttendances.AsNoTracking()
            .Where(a => a.StudentId == id && a.AttendanceDate >= monthStart && a.AttendanceDate <= monthEnd);

        if (string.Equals(stream, "coaching", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(a => a.Stream == "Coaching");
        }
        else if (string.Equals(stream, "school", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(a => a.Stream == "School");
        }

        var records = await query.ToListAsync();

        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        var evaluatedStatuses = records.Select(a =>
        {
            var (scopeOrShift, customStart, customEnd) = ResolveRecordEvaluationContext(a, student, stream);
            return EvaluateStudentSmartAttendanceStatus(a.Status, a.CheckInTime, a.CheckOutTime, attSettings, scopeOrShift, customStart, customEnd);
        }).ToList();

        int present = evaluatedStatuses.Count(s => s == TeacherAttendanceStatus.Present);
        int absent = evaluatedStatuses.Count(s => s == TeacherAttendanceStatus.Absent);
        int late = evaluatedStatuses.Count(s => s == TeacherAttendanceStatus.Late);
        int half = evaluatedStatuses.Count(s => s == TeacherAttendanceStatus.HalfDay);

        var weeklyOffPattern = await GetStudentWeeklyOffPatternAsync(student.TenantId, stream);
        var offDates = new HashSet<DateTime>();
        for (var date = monthStart; date <= monthEnd; date = date.AddDays(1))
        {
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) offDates.Add(date.Date);
        }

        var holidays = await _dbContext.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        foreach (var holiday in holidays)
        {
            var start = holiday.StartDate.Date < monthStart ? monthStart : holiday.StartDate.Date;
            var end = holiday.EndDate.Date > monthEnd ? monthEnd : holiday.EndDate.Date;
            for (var date = start; date <= end; date = date.AddDays(1)) offDates.Add(date.Date);
        }

        foreach (var record in records.Where(a => a.Status == TeacherAttendanceStatus.Holiday))
            offDates.Add(record.AttendanceDate.Date);

        int totalWorkingDays = Math.Max(0, DateTime.DaysInMonth(year, month) - offDates.Count);

        var today = GetIstToday();
        int pastUnmarked = 0;
        int elapsedWorkingDays = 0;
        for (int d = 1; d <= DateTime.DaysInMonth(year, month); d++)
        {
            var curDate = new DateTime(year, month, d);
            if (student.JoiningDate != default && curDate < student.JoiningDate.Date) continue;

            if (!offDates.Contains(curDate.Date))
            {
                if (curDate <= today)
                {
                    elapsedWorkingDays++;
                }

                if (curDate < today)
                {
                    if (!records.Any(r => r.AttendanceDate.Date == curDate.Date))
                    {
                        pastUnmarked++;
                    }
                }
            }
        }
        absent += pastUnmarked;

        if (student.JoiningDate != default && student.JoiningDate.Year == year && student.JoiningDate.Month == month)
        {
            int workingDaysPriorToAdmission = 0;
            for (var d = monthStart; d < student.JoiningDate.Date; d = d.AddDays(1))
            {
                if (!offDates.Contains(d)) workingDaysPriorToAdmission++;
            }
            totalWorkingDays = Math.Max(0, totalWorkingDays - workingDaysPriorToAdmission);
        }
        else if (student.JoiningDate != default && monthStart < new DateTime(student.JoiningDate.Year, student.JoiningDate.Month, 1))
        {
            totalWorkingDays = 0;
            elapsedWorkingDays = 0;
        }

        var evaluatedDays = present + absent + late + half;
        decimal attendedWeighted = present + late + (half * 0.5m);
        bool isPastMonth = year < today.Year || (year == today.Year && month < today.Month);
        int denominator = elapsedWorkingDays > 0 ? elapsedWorkingDays : (isPastMonth ? totalWorkingDays : 0);
        decimal percentage = (denominator == 0 || attendedWeighted == 0)
            ? 0m
            : Math.Min(100m, Math.Round((attendedWeighted / (decimal)denominator) * 100m, 1));

        return Ok(new StudentAttendanceSummaryDto(
            present, absent, late, half, offDates.Count,
            totalWorkingDays, percentage, elapsedWorkingDays));
    }

    [HttpPost("{id}/attendance")]
    public async Task<ActionResult<StudentAttendanceDto>> MarkAttendance(
        Guid id, [FromBody] MarkStudentAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual student attendance is disabled. Current mode is Biometric." });

        var student = await _dbContext.Students.Include(s => s.Batch).FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });
        if (student.IsSuspended)
            return BadRequest(new { message = $"Student '{student.StudentName}' is temporarily suspended ({student.SuspensionReason ?? "Suspended"}). Attendance marking is disabled until resumed." });
        if (!TryParseAttendanceStatus(dto.Status, out var status))
            return BadRequest(new { message = "Invalid attendance status." });

        var today = GetIstToday();
        var rawDate = dto.AttendanceDate != default ? dto.AttendanceDate : (dto.Date ?? default);
        if (rawDate == default)
        {
            rawDate = today;
        }
        var date = rawDate.Date;
        if (date > today)
            return BadRequest(new { message = "Cannot mark attendance for future dates." });

        if (student.JoiningDate != default && date < student.JoiningDate.Date)
            return BadRequest(new { message = $"Cannot mark attendance for {date:dd MMM yyyy}. Student admission date is {student.JoiningDate:dd MMM yyyy}. Attendance prior to admission date is not allowed." });

        if (date < today && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Marking or modifying past attendance requires Admin Attendance Correction permission." });

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(date))
            return Forbid();

        string targetStream = string.Equals(dto.Stream, "coaching", StringComparison.OrdinalIgnoreCase)
            || (string.IsNullOrWhiteSpace(dto.Stream) && student.IsCoachingStudent && !student.IsSchoolStudent)
            ? "Coaching"
            : "School";

        var record = await _dbContext.StudentAttendances
            .FirstOrDefaultAsync(a => a.StudentId == id && a.AttendanceDate == date && a.Stream == targetStream);

        if (record != null && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Modifying existing attendance records requires Admin Attendance Correction permission." });

        if (record == null)
        {
            record = new StudentAttendance
            {
                TenantId = _currentUser.TenantId,
                BranchId = student.BranchId ?? _currentUser.BranchId,
                StudentId = id,
                AttendanceDate = date,
                Stream = targetStream,
                CreatedAt = DateTime.UtcNow
            };
            _dbContext.StudentAttendances.Add(record);
        }
        else if (!record.BranchId.HasValue && student.BranchId.HasValue)
        {
            record.BranchId = student.BranchId;
        }

        string targetSource = student.IsSchoolStudent && student.IsCoachingStudent
            ? "Hybrid"
            : (string.Equals(dto.Stream, "coaching", StringComparison.OrdinalIgnoreCase)
                ? "ManualBulk"
                : (string.Equals(dto.Stream, "school", StringComparison.OrdinalIgnoreCase)
                    ? "ManualSchoolBulk"
                    : (student.IsCoachingStudent && !student.IsSchoolStudent ? "ManualBulk" : "ManualSchoolBulk")));

        bool isCoachingScope = targetSource == "ManualBulk"
            || (targetSource == "Manual" && student.Batch != null && !string.IsNullOrWhiteSpace(student.Batch.StartTime) && string.Equals(dto.CheckInTime, student.Batch.StartTime, StringComparison.OrdinalIgnoreCase));
        string effectiveScope = isCoachingScope ? (student.Batch?.Shift ?? "coaching") : "school";
        string? customStart = isCoachingScope ? student.Batch?.StartTime : null;
        string? customEnd = isCoachingScope ? student.Batch?.EndTime : null;

        string? inTime = (status == TeacherAttendanceStatus.Absent || status == TeacherAttendanceStatus.Holiday || status == TeacherAttendanceStatus.Leave) ? null : dto.CheckInTime;
        string? outTime = (status == TeacherAttendanceStatus.Absent || status == TeacherAttendanceStatus.Holiday || status == TeacherAttendanceStatus.Leave) ? null : dto.CheckOutTime;

        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == student.TenantId);
        status = EvaluateStudentSmartAttendanceStatus(status, inTime, outTime, attSettings, effectiveScope, customStart, customEnd);

        record.Status = status;
        record.Remarks = dto.Remarks;
        record.CheckInTime = inTime;
        record.CheckOutTime = outTime;
        record.MarkedBy = _currentUser.UserId.ToString();
        record.CaptureSource = targetSource;
        record.BiometricDeviceId = null;
        record.BiometricEventId = null;
        record.CapturedAt ??= DateTime.UtcNow;
        await _dbContext.SaveChangesAsync();

        return Ok(MapStudentAttendance(record, student, attSettings, dto.Stream));
    }

    [HttpPost("{id}/attendance/multi-dates")]
    public async Task<ActionResult> MarkMultiDatesAttendance(
        Guid id, [FromBody] BulkStudentMultiDatesAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual student attendance is disabled. Current mode is Biometric." });

        var student = await _dbContext.Students.Include(s => s.Batch).FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });
        if (student.IsSuspended)
            return BadRequest(new { message = $"Student '{student.StudentName}' is temporarily suspended ({student.SuspensionReason ?? "Suspended"}). Attendance marking is disabled until resumed." });
        if (!TryParseAttendanceStatus(dto.Status, out var status))
            return BadRequest(new { message = "Invalid attendance status." });

        if (dto.AttendanceDates == null || dto.AttendanceDates.Count == 0)
            return BadRequest(new { message = "No dates provided." });

        var today = GetIstToday();
        var canCorrect = await HasAttendancePermissionAsync("/attendance/permissions/correction", true);
        var canEditHoliday = await CanEditPublicHolidayOrSundayAsync();

        var validDates = new List<DateTime>();
        foreach (var rawDate in dto.AttendanceDates)
        {
            var date = rawDate.Date;
            if (date > today) continue; // skip future
            if (student.JoiningDate != default && date < student.JoiningDate.Date) continue; // skip prior to admission
            if (date < today && !canCorrect) continue; // skip past if no permission
            if (!canEditHoliday && await IsPublicHolidayOrSundayAsync(date)) continue; // skip holiday/sunday
            validDates.Add(date);
        }

        if (validDates.Count == 0)
            return BadRequest(new { message = "No valid dates eligible for marking attendance." });

        string targetStream = string.Equals(dto.Stream, "coaching", StringComparison.OrdinalIgnoreCase)
            || (string.IsNullOrWhiteSpace(dto.Stream) && student.IsCoachingStudent && !student.IsSchoolStudent)
            ? "Coaching"
            : "School";

        var existingRecords = await _dbContext.StudentAttendances
            .Where(a => a.StudentId == id && validDates.Contains(a.AttendanceDate) && a.Stream == targetStream)
            .ToListAsync();

        var existingMap = existingRecords.ToDictionary(a => a.AttendanceDate.Date);
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == student.TenantId);

        string targetSource = student.IsSchoolStudent && student.IsCoachingStudent
            ? "Hybrid"
            : (string.Equals(dto.Stream, "coaching", StringComparison.OrdinalIgnoreCase)
                ? "ManualBulk"
                : (string.Equals(dto.Stream, "school", StringComparison.OrdinalIgnoreCase)
                    ? "ManualSchoolBulk"
                    : (student.IsCoachingStudent && !student.IsSchoolStudent ? "ManualBulk" : "ManualSchoolBulk")));

        bool isCoachingScope = targetSource == "ManualBulk"
            || (targetSource == "Manual" && student.Batch != null && !string.IsNullOrWhiteSpace(student.Batch.StartTime) && string.Equals(dto.CheckInTime, student.Batch.StartTime, StringComparison.OrdinalIgnoreCase));
        string effectiveScope = isCoachingScope ? (student.Batch?.Shift ?? "coaching") : "school";
        string? customStart = isCoachingScope ? student.Batch?.StartTime : null;
        string? customEnd = isCoachingScope ? student.Batch?.EndTime : null;

        string? inTime = (status == TeacherAttendanceStatus.Absent || status == TeacherAttendanceStatus.Holiday || status == TeacherAttendanceStatus.Leave) ? null : dto.CheckInTime;
        string? outTime = (status == TeacherAttendanceStatus.Absent || status == TeacherAttendanceStatus.Holiday || status == TeacherAttendanceStatus.Leave) ? null : dto.CheckOutTime;

        foreach (var date in validDates)
        {
            var effectiveStatus = EvaluateStudentSmartAttendanceStatus(status, inTime, outTime, attSettings, effectiveScope, customStart, customEnd);

            if (existingMap.TryGetValue(date, out var record))
            {
                if (!canCorrect) continue; // cannot edit existing without correction permission
                record.Status = effectiveStatus;
                record.Remarks = dto.Remarks;
                record.CheckInTime = inTime;
                record.CheckOutTime = outTime;
                record.MarkedBy = _currentUser.UserId.ToString();
                record.CaptureSource = targetSource;
                record.CapturedAt ??= DateTime.UtcNow;
            }
            else
            {
                var newRecord = new StudentAttendance
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    StudentId = id,
                    AttendanceDate = date,
                    Stream = targetStream,
                    Status = effectiveStatus,
                    Remarks = dto.Remarks,
                    CheckInTime = inTime,
                    CheckOutTime = outTime,
                    MarkedBy = _currentUser.UserId.ToString(),
                    CaptureSource = targetSource,
                    CreatedAt = DateTime.UtcNow,
                    CapturedAt = DateTime.UtcNow
                };
                _dbContext.StudentAttendances.Add(newRecord);
            }
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Successfully marked attendance for {validDates.Count} date(s).", count = validDates.Count });
    }

    [HttpPost("{id}/attendance/monthly-register")]
    public async Task<ActionResult> SaveStudentMonthlyRegister(
        Guid id, [FromBody] SaveStudentMonthlyRegisterDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual student attendance is disabled. Current mode is Biometric Only." });

        var student = await _dbContext.Students.Include(s => s.Batch).FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        if (dto.Days == null || dto.Days.Count == 0)
            return BadRequest(new { message = "No days provided in monthly register payload." });

        var monthStart = new DateTime(dto.Year, dto.Month, 1);
        var monthEnd = new DateTime(dto.Year, dto.Month, DateTime.DaysInMonth(dto.Year, dto.Month));
        var today = GetIstToday();

        // Fetch declared holidays for the month
        var holidays = await _dbContext.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        var holidayDates = new HashSet<DateTime>();
        foreach (var h in holidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > monthEnd ? monthEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1)) holidayDates.Add(dt);
        }

        // Fetch student approved leaves
        var approvedLeaves = await _dbContext.StudentLeaves.AsNoTracking()
            .Where(l => l.StudentId == id && l.Status == "Approved" &&
                        l.FromDate.Date <= monthEnd && l.ToDate.Date >= monthStart)
            .ToListAsync();

        var leaveDates = new HashSet<DateTime>();
        foreach (var l in approvedLeaves)
        {
            for (var dt = l.FromDate.Date; dt <= l.ToDate.Date; dt = dt.AddDays(1))
            {
                leaveDates.Add(dt);
            }
        }

        string targetStream = string.Equals(dto.Stream, "coaching", StringComparison.OrdinalIgnoreCase)
            || (string.IsNullOrWhiteSpace(dto.Stream) && student.IsCoachingStudent && !student.IsSchoolStudent)
            ? "Coaching"
            : "School";

        var existingRecords = await _dbContext.StudentAttendances
            .Where(a => a.StudentId == id && a.AttendanceDate >= monthStart && a.AttendanceDate <= monthEnd && a.Stream == targetStream)
            .ToListAsync();

        var existingMap = existingRecords.ToDictionary(a => a.AttendanceDate.Date);

        var markedBy = _currentUser.UserId.ToString();
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == student.TenantId);
        int presentSaved = 0, absentSaved = 0;

        string targetSource = student.IsSchoolStudent && student.IsCoachingStudent
            ? "Hybrid"
            : (string.Equals(dto.Stream, "coaching", StringComparison.OrdinalIgnoreCase)
                ? "ManualBulk"
                : (string.Equals(dto.Stream, "school", StringComparison.OrdinalIgnoreCase)
                    ? "ManualSchoolBulk"
                    : (student.IsCoachingStudent && !student.IsSchoolStudent ? "ManualBulk" : "ManualSchoolBulk")));

        bool isCoachingScope = targetSource == "ManualBulk";
        string effectiveScope = isCoachingScope ? (student.Batch?.Shift ?? "coaching") : "school";
        string? customStart = isCoachingScope ? student.Batch?.StartTime : null;
        string? customEnd = isCoachingScope ? student.Batch?.EndTime : null;

        foreach (var day in dto.Days)
        {
            var date = day.Date.Date;
            if (date.Month != dto.Month || date.Year != dto.Year) continue;

            // Never mark future dates
            if (date > today) continue;

            // Never mark before student admission / joining date
            if (student.JoiningDate != default && date < student.JoiningDate.Date) continue;

            // Weekly Off or declared holiday: skip
            var weeklyOffPattern = string.Equals(effectiveScope, "Coaching", StringComparison.OrdinalIgnoreCase)
                ? (attSettings?.CoachingWeeklyOffPattern ?? "SundayOnly")
                : (attSettings?.StudentWeeklyOffPattern ?? "SundayOnly");
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern) || holidayDates.Contains(date)) continue;

            // Sanctioned approved leave: skip
            if (leaveDates.Contains(date)) continue;

            var status = day.IsPresent ? TeacherAttendanceStatus.Present : TeacherAttendanceStatus.Absent;
            string? inTime = day.IsPresent ? (day.CheckInTime ?? dto.DefaultCheckInTime ?? customStart ?? attSettings?.StudentShiftStartTime ?? "08:00") : null;
            string? outTime = day.IsPresent ? (day.CheckOutTime ?? dto.DefaultCheckOutTime ?? customEnd ?? attSettings?.StudentShiftEndTime ?? "14:00") : null;
            string? remarks = day.Remarks ?? (day.IsPresent ? "Manual Monthly Register (Present)" : "Manual Monthly Register (Absent)");

            if (day.IsPresent)
            {
                status = EvaluateStudentSmartAttendanceStatus(status, inTime, outTime, attSettings, effectiveScope, customStart, customEnd);
            }

            if (existingMap.TryGetValue(date, out var existing))
            {
                // If it originated from LeaveApplication, do not overwrite
                if (existing.CaptureSource == "LeaveApplication" || existing.Status == TeacherAttendanceStatus.Leave)
                    continue;

                existing.Status = status;
                existing.CheckInTime = inTime;
                existing.CheckOutTime = outTime;
                existing.Remarks = remarks;
                existing.CaptureSource = targetSource;
                existing.MarkedBy = markedBy;
                existing.CapturedAt ??= DateTime.UtcNow;
            }
            else
            {
                var newRecord = new StudentAttendance
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    StudentId = id,
                    AttendanceDate = date,
                    Status = status,
                    CheckInTime = inTime,
                    CheckOutTime = outTime,
                    Remarks = remarks,
                    CaptureSource = targetSource,
                    MarkedBy = markedBy,
                    CreatedAt = DateTime.UtcNow,
                    CapturedAt = DateTime.UtcNow
                };
                _dbContext.StudentAttendances.Add(newRecord);
            }

            if (day.IsPresent) presentSaved++;
            else absentSaved++;
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"Monthly attendance register saved for {student.StudentName}: {presentSaved} Present, {absentSaved} Absent.",
            presentSaved,
            absentSaved
        });
    }

    [HttpGet("batch/{batchId}/attendance")]
    public async Task<ActionResult<IEnumerable<BatchAttendanceStudentRowDto>>> GetBatchAttendance(
        Guid batchId, [FromQuery] DateTime? date = null)
    {
        var targetDate = (date ?? GetIstToday()).Date;
        var tenantId = _currentUser.TenantId;

        var students = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.BatchId == batchId && s.IsActive && s.IsCoachingStudent
                     && (s.JoiningDate == default || s.JoiningDate.Date <= targetDate))
            .OrderBy(s => !string.IsNullOrEmpty(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .Select(s => new {
                s.Id,
                s.StudentName,
                s.RollNumber,
                s.CoachingRollNumber,
                s.AdmissionNumber,
                s.ProfilePhoto,
                s.ParentWhatsAppPhone,
                s.IsSuspended,
                s.SuspensionReason,
                s.SuspendedFromDate,
                s.SuspendedUntilDate
            })
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        var existingRecords = studentIds.Count > 0
            ? await _dbContext.StudentAttendances
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate == targetDate && a.Stream == "Coaching")
                .ToDictionaryAsync(a => a.StudentId)
            : new Dictionary<Guid, StudentAttendance>();

        var pendingRegs = studentIds.Count > 0
            ? await _dbContext.StudentAttendanceRegularizations
                .AsNoTracking()
                .Where(r => r.TenantId == tenantId && studentIds.Contains(r.StudentId) && r.AttendanceDate == targetDate && r.Status == RegularizationStatus.Pending)
                .ToDictionaryAsync(r => r.StudentId)
            : new Dictionary<Guid, StudentAttendanceRegularization>();

        var batch = await _dbContext.Batches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == batchId);
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        var result = students.Select(s =>
        {
            existingRecords.TryGetValue(s.Id, out var att);
            pendingRegs.TryGetValue(s.Id, out var pendingReg);
            DateTime? captured = att?.CapturedAt ?? att?.CreatedAt;
            DateTime? capturedUtc = captured.HasValue ? DateTime.SpecifyKind(captured.Value, DateTimeKind.Utc) : null;
            var effStatus = att != null ? EvaluateStudentSmartAttendanceStatus(att.Status, att.CheckInTime, att.CheckOutTime, attSettings, batch?.Shift ?? "coaching", batch?.StartTime, batch?.EndTime).ToString() : "Unmarked";
            var resolvedRoll = !string.IsNullOrWhiteSpace(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber;
            return new BatchAttendanceStudentRowDto(
                s.Id,
                s.StudentName,
                resolvedRoll,
                ImageStorageHelper.ResolveExistingFileUrl(s.ProfilePhoto, _env.ContentRootPath),
                s.ParentWhatsAppPhone,
                effStatus,
                att?.Remarks,
                att?.Id,
                capturedUtc,
                att?.CaptureSource,
                att?.CheckInTime,
                att?.CheckOutTime,
                s.CoachingRollNumber,
                s.AdmissionNumber,
                pendingReg != null,
                pendingReg?.Reason,
                s.IsSuspended,
                s.SuspensionReason,
                s.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(s.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                s.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(s.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null
            );
        }).ToList();

        return Ok(result);
    }

    [HttpPost("batch/{batchId}/attendance/bulk")]
    public async Task<IActionResult> SaveBulkBatchAttendance(
        Guid batchId, [FromBody] BulkBatchAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualCoachingAttendanceAllowedAsync())
            return Conflict(new { message = "Manual coaching attendance is disabled. Current mode is Biometric." });

        var today = GetIstToday();
        var rawDate = dto.AttendanceDate != default ? dto.AttendanceDate : (dto.Date ?? default);
        if (rawDate == default)
        {
            rawDate = today;
        }
        var date = rawDate.Date;
        if (date > today)
            return BadRequest(new { message = "Cannot mark attendance for future dates." });

        if (date < today && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Marking or modifying past attendance requires Admin Attendance Correction permission." });

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(date))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var batch = await _dbContext.Batches.Include(b => b.Branch).FirstOrDefaultAsync(b => b.Id == batchId && b.TenantId == tenantId);
        if (batch == null) return NotFound(new { message = "Batch not found." });

        var studentIds = dto.Items.Select(i => i.StudentId).ToList();
        var students = await _dbContext.Students
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var existingRecords = await _dbContext.StudentAttendances
            .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate == date && a.Stream == "Coaching")
            .ToDictionaryAsync(a => a.StudentId);

        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        int presentCount = 0;
        int absentCount = 0;
        int lateCount = 0;
        int halfDayCount = 0;

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student)) continue;
            if (student.IsSuspended) continue; // block attendance updates for suspended students
            if (student.JoiningDate != default && date < student.JoiningDate.Date) continue; // skip prior to admission
            if (string.IsNullOrWhiteSpace(item.Status) || string.Equals(item.Status, "Unmarked", StringComparison.OrdinalIgnoreCase)) continue;
            if (!TryParseAttendanceStatus(item.Status, out var status)) continue;

            status = EvaluateStudentSmartAttendanceStatus(status, item.CheckInTime, item.CheckOutTime, attSettings, batch.Shift ?? "coaching", batch.StartTime, batch.EndTime);

            if (status == TeacherAttendanceStatus.Present) presentCount++;
            else if (status == TeacherAttendanceStatus.Absent) absentCount++;
            else if (status == TeacherAttendanceStatus.Late) lateCount++;
            else if (status == TeacherAttendanceStatus.HalfDay) halfDayCount++;

            var inTime = status == TeacherAttendanceStatus.Absent ? null : (string.IsNullOrWhiteSpace(item.CheckInTime) ? null : item.CheckInTime);
            var outTime = status == TeacherAttendanceStatus.Absent ? null : (string.IsNullOrWhiteSpace(item.CheckOutTime) ? null : item.CheckOutTime);

            if (existingRecords.TryGetValue(item.StudentId, out var existing))
            {
                existing.Status = status;
                existing.Remarks = item.Remarks;
                // Preserve existing biometric punch times if manual save didn't specify times
                if (!string.IsNullOrWhiteSpace(inTime) || status == TeacherAttendanceStatus.Absent) existing.CheckInTime = inTime;
                if (!string.IsNullOrWhiteSpace(outTime) || status == TeacherAttendanceStatus.Absent) existing.CheckOutTime = outTime;
                existing.MarkedBy = _currentUser.UserId.ToString();
                existing.BranchId = student.BranchId ?? batch.BranchId ?? _currentUser.BranchId;
                if (existing.CaptureSource != "Biometric" && !(existing.CaptureSource?.Contains("Hikvision") ?? false))
                    existing.CaptureSource = "ManualBulk";
                existing.CapturedAt = DateTime.UtcNow;
            }
            else
            {
                var newRecord = new StudentAttendance
                {
                    TenantId = tenantId,
                    BranchId = student.BranchId ?? batch.BranchId ?? _currentUser.BranchId,
                    StudentId = student.Id,
                    AttendanceDate = date,
                    Stream = "Coaching",
                    Status = status,
                    Remarks = item.Remarks,
                    CheckInTime = inTime,
                    CheckOutTime = outTime,
                    MarkedBy = _currentUser.UserId.ToString(),
                    CaptureSource = "ManualBulk",
                    CapturedAt = DateTime.UtcNow,
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.StudentAttendances.Add(newRecord);
            }
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"Batch attendance saved successfully for {dto.Items.Count} students.",
            totalCount = dto.Items.Count,
            presentCount,
            absentCount,
            lateCount,
            halfDayCount
        });
    }

    [HttpPost("batch/{batchId}/attendance/multi-dates")]
    public async Task<IActionResult> SaveBulkBatchMultiDatesAttendance(
        Guid batchId, [FromBody] BulkBatchMultiDatesAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualCoachingAttendanceAllowedAsync())
            return Conflict(new { message = "Manual coaching attendance is disabled. Current mode is Biometric." });

        if (dto.AttendanceDates == null || dto.AttendanceDates.Count == 0)
            return BadRequest(new { message = "No attendance dates selected." });

        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No student attendance items provided." });

        var today = GetIstToday();
        var canCorrect = await HasAttendancePermissionAsync("/attendance/permissions/correction", true);
        var canEditHoliday = await CanEditPublicHolidayOrSundayAsync();

        var validDates = new List<DateTime>();
        foreach (var rawDate in dto.AttendanceDates)
        {
            var date = rawDate.Date;
            if (date > today) continue;
            if (date < today && !canCorrect) continue;
            if (!canEditHoliday && await IsPublicHolidayOrSundayAsync(date)) continue;
            validDates.Add(date);
        }

        if (validDates.Count == 0)
            return BadRequest(new { message = "No valid dates eligible for marking attendance. Future dates or non-working days were excluded." });

        var tenantId = _currentUser.TenantId;
        var batch = await _dbContext.Batches.Include(b => b.Branch).FirstOrDefaultAsync(b => b.Id == batchId && b.TenantId == tenantId);
        if (batch == null) return NotFound(new { message = "Batch not found." });

        var studentIds = dto.Items.Select(i => i.StudentId).ToList();
        var students = await _dbContext.Students
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var existingRecords = await _dbContext.StudentAttendances
            .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && validDates.Contains(a.AttendanceDate) && a.Stream == "Coaching")
            .ToListAsync();

        var existingMap = existingRecords.ToDictionary(a => (a.StudentId, a.AttendanceDate.Date));
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        int totalSaved = 0;
        foreach (var date in validDates)
        {
            foreach (var item in dto.Items)
            {
                if (!students.TryGetValue(item.StudentId, out var student)) continue;
                if (student.JoiningDate != default && date < student.JoiningDate.Date) continue;
                if (!TryParseAttendanceStatus(item.Status, out var status)) continue;

                status = EvaluateStudentSmartAttendanceStatus(status, item.CheckInTime, item.CheckOutTime, attSettings, batch.Shift ?? "coaching", batch.StartTime, batch.EndTime);

                if (existingMap.TryGetValue((item.StudentId, date), out var existing))
                {
                    existing.Status = status;
                    existing.Remarks = item.Remarks;
                    existing.CheckInTime = item.CheckInTime;
                    existing.CheckOutTime = item.CheckOutTime;
                    existing.MarkedBy = _currentUser.UserId.ToString();
                    existing.BranchId = student.BranchId ?? batch.BranchId ?? _currentUser.BranchId;
                    existing.CaptureSource = (existing.CaptureSource == "ManualSchoolBulk" || student.IsSchoolStudent) ? "Hybrid" : "ManualBulk";
                    existing.CapturedAt = DateTime.UtcNow;
                }
                else
                {
                    var newRecord = new StudentAttendance
                    {
                        TenantId = tenantId,
                        BranchId = student.BranchId ?? batch.BranchId ?? _currentUser.BranchId,
                        StudentId = student.Id,
                        AttendanceDate = date,
                        Stream = "Coaching",
                        Status = status,
                        Remarks = item.Remarks,
                        CheckInTime = string.IsNullOrWhiteSpace(item.CheckInTime) ? null : item.CheckInTime,
                        CheckOutTime = string.IsNullOrWhiteSpace(item.CheckOutTime) ? null : item.CheckOutTime,
                        MarkedBy = _currentUser.UserId.ToString(),
                        CaptureSource = "ManualBulk",
                        CapturedAt = DateTime.UtcNow,
                        CreatedAt = DateTime.UtcNow
                    };
                    _dbContext.StudentAttendances.Add(newRecord);
                }
                totalSaved++;
            }
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"Multi-date batch attendance recorded successfully for {validDates.Count} date(s) across {dto.Items.Count} students.",
            datesCount = validDates.Count,
            studentsCount = dto.Items.Count,
            totalRecords = totalSaved
        });
    }

    [HttpGet("school/attendance")]
    public async Task<ActionResult<IEnumerable<SchoolAttendanceStudentRowDto>>> GetSchoolAttendance(
        [FromQuery] Guid classId, [FromQuery] Guid? sectionId = null, [FromQuery] DateTime? date = null)
    {
        var targetDate = (date ?? GetIstToday()).Date;
        var tenantId = _currentUser.TenantId;

        var query = _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.ClassId == classId && s.IsActive && s.IsSchoolStudent
                     && (s.JoiningDate == default || s.JoiningDate.Date <= targetDate));

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            query = query.Where(s => s.SectionId == sectionId.Value);
        }

        var students = await query
            .OrderBy(s => s.SchoolRollNumber)
            .ThenBy(s => s.StudentName)
            .Select(s => new {
                s.Id,
                s.StudentName,
                s.SchoolRollNumber,
                s.AdmissionNumber,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionName = s.Section != null ? s.Section.Name : null,
                s.ProfilePhoto,
                s.ParentWhatsAppPhone,
                s.IsSuspended,
                s.SuspensionReason,
                s.SuspendedFromDate,
                s.SuspendedUntilDate
            })
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        var existingRecords = studentIds.Count > 0
            ? await _dbContext.StudentAttendances
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate == targetDate && a.Stream == "School")
                .ToDictionaryAsync(a => a.StudentId)
            : new Dictionary<Guid, StudentAttendance>();

        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        var result = students.Select(s =>
        {
            existingRecords.TryGetValue(s.Id, out var att);
            DateTime? captured = att?.CapturedAt ?? att?.CreatedAt;
            DateTime? capturedUtc = captured.HasValue ? DateTime.SpecifyKind(captured.Value, DateTimeKind.Utc) : null;
            var effStatus = att != null ? EvaluateStudentSmartAttendanceStatus(att.Status, att.CheckInTime, att.CheckOutTime, attSettings, "school").ToString() : "Present";
            return new SchoolAttendanceStudentRowDto(
                s.Id,
                s.StudentName,
                s.SchoolRollNumber,
                s.AdmissionNumber,
                s.ClassName,
                s.SectionName,
                ImageStorageHelper.ResolveExistingFileUrl(s.ProfilePhoto, _env.ContentRootPath),
                s.ParentWhatsAppPhone,
                effStatus,
                att?.Remarks,
                att?.Id,
                capturedUtc,
                att?.CaptureSource,
                att?.CheckInTime,
                att?.CheckOutTime,
                s.IsSuspended,
                s.SuspensionReason,
                s.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(s.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                s.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(s.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null
            );
        }).ToList();

        return Ok(result);
    }

    [HttpPost("school/attendance/bulk")]
    public async Task<IActionResult> SaveBulkSchoolAttendance([FromBody] BulkSchoolAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual student attendance is disabled. Current mode is Biometric." });

        var today = GetIstToday();
        var rawDate = dto.AttendanceDate != default ? dto.AttendanceDate : (dto.Date ?? default);
        if (rawDate == default)
        {
            rawDate = today;
        }
        var date = rawDate.Date;
        if (date > today)
            return BadRequest(new { message = "Cannot mark attendance for future dates." });

        if (date < today && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Marking or modifying past attendance requires Admin Attendance Correction permission." });

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(date))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var schoolClass = await _dbContext.SchoolClasses.Include(c => c.Branch).FirstOrDefaultAsync(c => c.Id == dto.ClassId && c.TenantId == tenantId);
        if (schoolClass == null) return NotFound(new { message = "School class not found." });

        var studentIds = dto.Items.Select(i => i.StudentId).ToList();
        var students = await _dbContext.Students
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id);

        var existingRecords = await _dbContext.StudentAttendances
            .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate == date && a.Stream == "School")
            .ToDictionaryAsync(a => a.StudentId);

        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        int presentCount = 0;
        int absentCount = 0;
        int lateCount = 0;
        int halfDayCount = 0;

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student)) continue;
            if (student.IsSuspended) continue; // block attendance updates for suspended students
            if (student.JoiningDate != default && date < student.JoiningDate.Date) continue; // skip prior to admission
            if (!TryParseAttendanceStatus(item.Status, out var status)) continue;

            status = EvaluateStudentSmartAttendanceStatus(status, item.CheckInTime, item.CheckOutTime, attSettings, "school");

            if (status == TeacherAttendanceStatus.Present) presentCount++;
            else if (status == TeacherAttendanceStatus.Absent) absentCount++;
            else if (status == TeacherAttendanceStatus.Late) lateCount++;
            else if (status == TeacherAttendanceStatus.HalfDay) halfDayCount++;

            if (existingRecords.TryGetValue(item.StudentId, out var existing))
            {
                existing.Status = status;
                existing.Remarks = item.Remarks;
                existing.CheckInTime = item.CheckInTime;
                existing.CheckOutTime = item.CheckOutTime;
                existing.MarkedBy = _currentUser.UserId.ToString();
                existing.BranchId = student.BranchId ?? schoolClass.BranchId ?? _currentUser.BranchId;
                existing.CaptureSource = (existing.CaptureSource == "ManualBulk" || student.IsCoachingStudent) ? "Hybrid" : "ManualSchoolBulk";
                existing.CapturedAt = DateTime.UtcNow;
            }
            else
            {
                var newRecord = new StudentAttendance
                {
                    TenantId = tenantId,
                    BranchId = student.BranchId ?? schoolClass.BranchId ?? _currentUser.BranchId,
                    StudentId = student.Id,
                    AttendanceDate = date,
                    Status = status,
                    Remarks = item.Remarks,
                    CheckInTime = item.CheckInTime,
                    CheckOutTime = item.CheckOutTime,
                    MarkedBy = _currentUser.UserId.ToString(),
                    CaptureSource = student.IsCoachingStudent ? "Hybrid" : "ManualSchoolBulk",
                    CapturedAt = DateTime.UtcNow,
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.StudentAttendances.Add(newRecord);
            }
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"School attendance saved successfully for {dto.Items.Count} students.",
            totalCount = dto.Items.Count,
            presentCount,
            absentCount,
            lateCount,
            halfDayCount
        });
    }

    [HttpGet("school/attendance/monthly-preview")]
    public async Task<ActionResult<MonthlyAttendancePreviewDto>> GetSchoolMonthlyAttendancePreview(
        [FromQuery] Guid classId,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] int? year = null,
        [FromQuery] int? month = null)
    {
        var tenantId = _currentUser.TenantId;
        var today = GetIstToday();
        int targetYear = year ?? today.Year;
        int targetMonth = month ?? today.Month;

        if (targetMonth < 1 || targetMonth > 12)
            return BadRequest(new { message = "Invalid month specified." });

        var monthStart = new DateTime(targetYear, targetMonth, 1);
        var daysInMonth = DateTime.DaysInMonth(targetYear, targetMonth);
        var monthEnd = new DateTime(targetYear, targetMonth, daysInMonth);
        var monthName = monthStart.ToString("MMMM yyyy", System.Globalization.CultureInfo.InvariantCulture);

        var schoolClass = await _dbContext.SchoolClasses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == classId && c.TenantId == tenantId);
        if (schoolClass == null) return NotFound(new { message = "School class not found." });

        var studentsQuery = _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.ClassId == classId && s.IsActive && s.IsSchoolStudent
                     && (s.JoiningDate == default || s.JoiningDate.Date <= monthEnd));

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);
        }

        var studentIds = await studentsQuery.Select(s => s.Id).ToListAsync();
        int totalStudents = studentIds.Count;

        // Fetch declared holidays for the month
        var holidays = await _dbContext.Holidays.AsNoTracking()
            .Where(h => h.TenantId == tenantId && h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        var holidayMap = new Dictionary<DateTime, string>();
        foreach (var h in holidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > monthEnd ? monthEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1))
            {
                if (!holidayMap.ContainsKey(dt))
                {
                    holidayMap[dt] = h.Title;
                }
            }
        }

        // Fetch count of existing records by date for these students
        var existingAttendanceCounts = studentIds.Count > 0
            ? await _dbContext.StudentAttendances
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate >= monthStart && a.AttendanceDate <= monthEnd)
                .GroupBy(a => a.AttendanceDate.Date)
                .Select(g => new { Date = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Date, x => x.Count)
            : new Dictionary<DateTime, int>();

        int totalExistingRecords = existingAttendanceCounts.Values.Sum();

        var daysList = new List<MonthlyAttendancePreviewDayDto>();
        int sundaysCount = 0;
        int holidaysCount = 0;
        int workingDaysCount = 0;
        int futureDaysCount = 0;

        var weeklyOffPattern = await GetStudentWeeklyOffPatternAsync(tenantId);
        for (int day = 1; day <= daysInMonth; day++)
        {
            var dt = new DateTime(targetYear, targetMonth, day);
            bool isSunday = WeeklyOffHelper.IsWeeklyOff(dt, weeklyOffPattern);
            bool isHoliday = holidayMap.TryGetValue(dt, out var holidayName);
            bool isFuture = dt.Date > today;
            bool isPastOrToday = !isFuture;

            if (isSunday) sundaysCount++;
            else if (isHoliday) holidaysCount++;

            bool isWorkingDay = !isSunday && !isHoliday && !isFuture;
            if (isWorkingDay) workingDaysCount++;
            if (isFuture) futureDaysCount++;

            existingAttendanceCounts.TryGetValue(dt, out int existingCount);

            daysList.Add(new MonthlyAttendancePreviewDayDto(
                DayNumber: day,
                DateStr: dt.ToString("yyyy-MM-dd"),
                DayOfWeek: dt.ToString("ddd", System.Globalization.CultureInfo.InvariantCulture),
                IsSunday: isSunday,
                IsHoliday: isHoliday,
                HolidayName: holidayName,
                IsFuture: isFuture,
                IsPastOrToday: isPastOrToday,
                IsWorkingDay: isWorkingDay,
                ExistingCount: existingCount
            ));
        }

        int expectedRecords = workingDaysCount * totalStudents;

        return Ok(new MonthlyAttendancePreviewDto(
            Year: targetYear,
            Month: targetMonth,
            MonthName: monthName,
            TotalDaysInMonth: daysInMonth,
            SundaysCount: sundaysCount,
            HolidaysCount: holidaysCount,
            WorkingDaysCount: workingDaysCount,
            FutureDaysCount: futureDaysCount,
            TotalStudents: totalStudents,
            ExpectedRecords: expectedRecords,
            ExistingRecordsCount: totalExistingRecords,
            Days: daysList
        ));
    }

    [HttpPost("school/attendance/monthly-bulk")]
    public async Task<IActionResult> SaveSchoolMonthlyBulkAttendance([FromBody] MonthlyBulkSchoolAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual student attendance is disabled. Current mode is Biometric Only." });

        var today = GetIstToday();
        if (dto.Month < 1 || dto.Month > 12)
            return BadRequest(new { message = "Invalid month specified." });

        var monthStart = new DateTime(dto.Year, dto.Month, 1);
        if (monthStart > today)
            return BadRequest(new { message = "Cannot generate bulk attendance for future months." });

        var daysInMonth = DateTime.DaysInMonth(dto.Year, dto.Month);
        var monthEnd = new DateTime(dto.Year, dto.Month, daysInMonth);
        var effectiveEnd = monthEnd > today ? today : monthEnd;

        if (effectiveEnd < today && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Marking or modifying past monthly attendance requires Admin Attendance Correction permission." });
        }

        var tenantId = _currentUser.TenantId;
        var schoolClass = await _dbContext.SchoolClasses
            .Include(c => c.Branch)
            .FirstOrDefaultAsync(c => c.Id == dto.ClassId && c.TenantId == tenantId);
        if (schoolClass == null) return NotFound(new { message = "School class not found." });

        var studentsQuery = _dbContext.Students
            .Where(s => s.TenantId == tenantId && s.ClassId == dto.ClassId && s.IsActive && s.IsSchoolStudent
                     && (s.JoiningDate == default || s.JoiningDate.Date <= effectiveEnd));

        if (dto.SectionId.HasValue && dto.SectionId != Guid.Empty)
        {
            studentsQuery = studentsQuery.Where(s => s.SectionId == dto.SectionId.Value);
        }

        var students = await studentsQuery.ToListAsync();
        if (students.Count == 0)
        {
            return BadRequest(new { message = "No active students found in the selected school class/section." });
        }

        var studentIds = students.Select(s => s.Id).ToList();

        var holidays = await _dbContext.Holidays.AsNoTracking()
            .Where(h => h.TenantId == tenantId && h.IsActive && h.StartDate.Date <= effectiveEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        var holidayDates = new HashSet<DateTime>();
        foreach (var h in holidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > effectiveEnd ? effectiveEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1)) holidayDates.Add(dt);
        }

        var validDates = new List<DateTime>();
        int sundaysSkipped = 0;
        int holidaysSkipped = 0;

        var weeklyOffPattern = await GetStudentWeeklyOffPatternAsync(tenantId);
        for (var dt = monthStart; dt <= effectiveEnd; dt = dt.AddDays(1))
        {
            if (dto.ExcludeSundays && WeeklyOffHelper.IsWeeklyOff(dt, weeklyOffPattern))
            {
                sundaysSkipped++;
                continue;
            }
            if (dto.ExcludeHolidays && holidayDates.Contains(dt))
            {
                holidaysSkipped++;
                continue;
            }
            validDates.Add(dt);
        }

        if (validDates.Count == 0)
        {
            return BadRequest(new { message = "No valid working days found in this month range (all days are Sundays or holidays)." });
        }

        var existingRecords = await _dbContext.StudentAttendances
            .Where(a => a.TenantId == tenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate >= monthStart && a.AttendanceDate <= effectiveEnd)
            .ToListAsync();

        var existingMap = existingRecords.ToDictionary(a => (a.StudentId, a.AttendanceDate.Date));
        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);

        if (!TryParseAttendanceStatus(dto.Status, out var targetStatus))
        {
            targetStatus = TeacherAttendanceStatus.Present;
        }

        var evaluatedStatus = EvaluateStudentSmartAttendanceStatus(targetStatus, dto.CheckInTime, dto.CheckOutTime, attSettings, "school");

        int createdCount = 0;
        int updatedCount = 0;
        int preservedCount = 0;
        bool isOverwrite = string.Equals(dto.Mode, "Overwrite", StringComparison.OrdinalIgnoreCase);

        foreach (var date in validDates)
        {
            foreach (var student in students)
            {
                if (student.JoiningDate != default && date < student.JoiningDate.Date)
                {
                    continue;
                }

                if (existingMap.TryGetValue((student.Id, date), out var existing))
                {
                    bool isPureCoachingRecord = existing.CaptureSource == "ManualBulk" 
                                             || existing.CaptureSource == "Coaching" 
                                             || existing.CaptureSource == "CoachingManual" 
                                             || existing.CaptureSource == "ManualCoaching";

                    if (isOverwrite)
                    {
                        existing.Status = evaluatedStatus;
                        existing.Remarks = dto.Remarks ?? "Monthly Bulk Roll Call";
                        existing.CheckInTime = dto.CheckInTime;
                        existing.CheckOutTime = dto.CheckOutTime;
                        existing.MarkedBy = _currentUser.UserId.ToString();
                        existing.BranchId = student.BranchId ?? schoolClass.BranchId ?? _currentUser.BranchId;
                        existing.CaptureSource = student.IsCoachingStudent ? "Hybrid" : "ManualSchoolBulk";
                        existing.CapturedAt = DateTime.UtcNow;
                        updatedCount++;
                    }
                    else if (isPureCoachingRecord)
                    {
                        existing.Status = evaluatedStatus;
                        existing.Remarks = dto.Remarks ?? "Monthly Bulk Roll Call";
                        existing.CheckInTime = dto.CheckInTime;
                        existing.CheckOutTime = dto.CheckOutTime;
                        existing.MarkedBy = _currentUser.UserId.ToString();
                        existing.BranchId = student.BranchId ?? schoolClass.BranchId ?? _currentUser.BranchId;
                        existing.CaptureSource = "Hybrid";
                        existing.CapturedAt = DateTime.UtcNow;
                        updatedCount++;
                    }
                    else
                    {
                        preservedCount++;
                    }
                }
                else
                {
                    var newRecord = new StudentAttendance
                    {
                        TenantId = tenantId,
                        BranchId = student.BranchId ?? schoolClass.BranchId ?? _currentUser.BranchId,
                        StudentId = student.Id,
                        AttendanceDate = date,
                        Status = evaluatedStatus,
                        Remarks = dto.Remarks ?? "Monthly Bulk Roll Call",
                        CheckInTime = dto.CheckInTime,
                        CheckOutTime = dto.CheckOutTime,
                        MarkedBy = _currentUser.UserId.ToString(),
                        CaptureSource = student.IsCoachingStudent ? "Hybrid" : "ManualSchoolBulk",
                        CapturedAt = DateTime.UtcNow,
                        CreatedAt = DateTime.UtcNow
                    };
                    _dbContext.StudentAttendances.Add(newRecord);
                    createdCount++;
                }
            }
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"Monthly bulk attendance generated successfully for {schoolClass.Name}.",
            totalStudents = students.Count,
            workingDays = validDates.Count,
            createdCount,
            updatedCount,
            preservedCount,
            sundaysSkipped,
            holidaysSkipped,
            month = dto.Month,
            year = dto.Year
        });
    }

    [HttpDelete("attendance/{attendanceId}")]
    public async Task<IActionResult> DeleteAttendance(Guid attendanceId)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual student attendance changes are disabled in Biometric Only mode." });

        var record = await _dbContext.StudentAttendances.FindAsync(attendanceId);
        if (record == null) return NotFound();

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(record.AttendanceDate))
            return Forbid();

        _dbContext.StudentAttendances.Remove(record);
        await _dbContext.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>
    /// Creates or updates the sibling linkage chosen in the admission / edit form.
    /// Discount is stored on the link where StudentId = this student, so the invoice engine
    /// applies it to this student's School + Coaching academic fees.
    /// </summary>
    private async Task UpsertSiblingLinkFromFormAsync(Student student, CreateStudentDto dto, bool isUpdate = false)
    {
        if (!dto.LinkedSiblingStudentId.HasValue || dto.LinkedSiblingStudentId.Value == Guid.Empty)
        {
            if (isUpdate)
            {
                // If admin unchecked sibling link in Edit Mode, remove this student's own sibling concession link
                var ownLinks = await _dbContext.StudentSiblings
                    .Where(l => l.StudentId == student.Id)
                    .ToListAsync();
                if (ownLinks.Any())
                {
                    _dbContext.StudentSiblings.RemoveRange(ownLinks);
                }

                // Also remove any 0% reverse link that had no discount attached to the other sibling
                var zeroReverseLinks = await _dbContext.StudentSiblings
                    .Where(l => l.SiblingStudentId == student.Id && l.DiscountPercent <= 0)
                    .ToListAsync();
                if (zeroReverseLinks.Any())
                {
                    _dbContext.StudentSiblings.RemoveRange(zeroReverseLinks);
                }
            }
            return;
        }
        if (dto.LinkedSiblingStudentId.Value == student.Id) return;

        var siblingExists = await _dbContext.Students.AsNoTracking()
            .AnyAsync(s => s.Id == dto.LinkedSiblingStudentId.Value && s.TenantId == _currentUser.TenantId);
        if (!siblingExists) return;

        var discount = Math.Clamp(dto.SiblingDiscountPercent ?? 0m, 0m, 100m);
        var relationship = string.IsNullOrWhiteSpace(dto.SiblingRelationship) ? null : dto.SiblingRelationship.Trim();
        var notes = string.IsNullOrWhiteSpace(dto.SiblingDiscountNotes) ? null : dto.SiblingDiscountNotes.Trim();

        // Check direct link owned by this student first
        var ownExistingLink = await _dbContext.StudentSiblings.FirstOrDefaultAsync(l =>
            l.StudentId == student.Id && l.SiblingStudentId == dto.LinkedSiblingStudentId.Value);

        if (ownExistingLink != null)
        {
            ownExistingLink.DiscountPercent = discount;
            if (relationship != null) ownExistingLink.Relationship = relationship;
            if (notes != null) ownExistingLink.Notes = notes;
            ownExistingLink.BranchId ??= student.BranchId;
            return;
        }

        // Check reverse link owned by the other sibling
        var reverseExistingLink = await _dbContext.StudentSiblings.FirstOrDefaultAsync(l =>
            l.StudentId == dto.LinkedSiblingStudentId.Value && l.SiblingStudentId == student.Id);

        if (reverseExistingLink != null)
        {
            if (reverseExistingLink.DiscountPercent <= 0)
            {
                // Reverse link had no discount on the other sibling; safe to assign ownership to this student
                reverseExistingLink.SiblingStudentId = reverseExistingLink.StudentId;
                reverseExistingLink.StudentId = student.Id;
                reverseExistingLink.DiscountPercent = discount;
                if (relationship != null) reverseExistingLink.Relationship = relationship;
                if (notes != null) reverseExistingLink.Notes = notes;
                reverseExistingLink.BranchId ??= student.BranchId;
                return;
            }
            else if (discount <= 0)
            {
                // Other sibling owns a discount > 0 on reverseExistingLink, and this student has 0% discount.
                // Do NOT flip StudentId (which would steal the other sibling's discount)!
                if (relationship != null) reverseExistingLink.Relationship = relationship;
                if (notes != null) reverseExistingLink.Notes = notes;
                return;
            }
            // If both siblings have discount > 0, fall through to create a directional link for this student as well
        }

        var link = new StudentSibling
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = student.BranchId ?? _currentUser.BranchId,
            StudentId = student.Id,
            SiblingStudentId = dto.LinkedSiblingStudentId.Value,
            DiscountPercent = discount,
            Notes = notes,
            CreatedAt = DateTime.UtcNow
        };
        if (relationship != null) link.Relationship = relationship;
        _dbContext.StudentSiblings.Add(link);
    }

    private static string FormatOfferConcessionTitle(string baseTitle, string? subLabel, bool singleRule)
    {
        var main = (baseTitle ?? "").Trim();
        var sub = (subLabel ?? "").Trim();
        if (string.IsNullOrWhiteSpace(main)) return string.IsNullOrWhiteSpace(sub) ? "Admission Offer" : sub;
        if (string.IsNullOrWhiteSpace(sub) ||
            string.Equals(main, sub, StringComparison.OrdinalIgnoreCase) ||
            main.Contains(sub, StringComparison.OrdinalIgnoreCase))
        {
            return main;
        }
        return singleRule ? $"{main} - {sub}" : $"{main} ({sub})";
    }

    private static (DateTime ApplicableFrom, DateTime? ApplicableTo) ResolveOfferBillingWindow(DateTime istDoj, string durationScope, int freeMonthsCount)
    {
        var monthStart = new DateTime(istDoj.Year, istDoj.Month, 1);
        return (durationScope ?? "AdmissionMonthOnly").Trim() switch
        {
            "FirstNMonths" => (monthStart, monthStart.AddMonths(Math.Clamp(freeMonthsCount <= 0 ? 1 : freeMonthsCount, 1, 24)).AddDays(-1).AddHours(23).AddMinutes(59).AddSeconds(59)),
            "TillSessionEnd" => (monthStart, new DateTime(istDoj.Month >= 4 ? istDoj.Year + 1 : istDoj.Year, 3, 31, 23, 59, 59)),
            "Ongoing" => (monthStart, (DateTime?)null),
            _ => (monthStart, monthStart.AddMonths(1).AddDays(-1).AddHours(23).AddMinutes(59).AddSeconds(59))
        };
    }

    private async Task<string?> ApplyAdmissionOfferOnCreateAsync(
        Student student,
        Guid? targetBranchId,
        bool isSchoolStudent,
        bool isCoachingStudent,
        AdmissionOfferSelectionDto offerDto)
    {
        static DateTime ToIstDate(DateTime dt) => dt.Kind == DateTimeKind.Utc ? dt.AddMinutes(330).Date : dt.Date;

        var istDoj = ToIstDate(student.JoiningDate);
        var selectionType = (offerDto.SelectionType ?? "None").Trim();
        if (string.Equals(selectionType, "None", StringComparison.OrdinalIgnoreCase))
            return null;

        // Pre-load head rates for accurate estimated savings logging
        var headRates = new Dictionary<Guid, (string Name, decimal Amount)>();
        var feeHeads = await _dbContext.FeeHeads.AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId && h.IsActive)
            .ToListAsync();
        foreach (var h in feeHeads)
            headRates[h.Id] = (h.Name, 0m);

        if (student.ClassId.HasValue)
        {
            var classRates = await _dbContext.ClassFeeStructures.AsNoTracking()
                .Where(c => c.TenantId == _currentUser.TenantId && c.ClassId == student.ClassId.Value && c.BatchId == null)
                .ToListAsync();
            foreach (var cr in classRates)
            {
                if (headRates.TryGetValue(cr.FeeHeadId, out var cur) && cr.Amount > 0)
                    headRates[cr.FeeHeadId] = (cur.Name, cr.Amount);
            }
        }
        if (student.BatchId.HasValue)
        {
            var batchRates = await _dbContext.ClassFeeStructures.AsNoTracking()
                .Where(c => c.TenantId == _currentUser.TenantId && c.BatchId == student.BatchId.Value)
                .ToListAsync();
            foreach (var br in batchRates)
            {
                if (headRates.TryGetValue(br.FeeHeadId, out var cur) && br.Amount > 0)
                    headRates[br.FeeHeadId] = (cur.Name, br.Amount);
            }
        }

        var generatedConcessionIds = new List<Guid>();
        string actor = _currentUser.Username ?? "Admission Desk";

        if (string.Equals(selectionType, "Campaign", StringComparison.OrdinalIgnoreCase) && offerDto.CampaignId.HasValue)
        {
            var campaign = await _dbContext.AdmissionOfferCampaigns
                .IgnoreQueryFilters()
                .Include(c => c.Slabs)
                .FirstOrDefaultAsync(c => c.Id == offerDto.CampaignId.Value && c.TenantId == _currentUser.TenantId);

            if (campaign == null || !campaign.IsActive)
                return "Selected Admission Offer campaign is no longer active.";

            if (targetBranchId.HasValue && campaign.BranchId.HasValue && campaign.BranchId.Value != targetBranchId.Value)
                return $"Selected Admission Offer '{campaign.Title}' is restricted to a different branch.";

            var cStart = ToIstDate(campaign.OfferStartDate);
            var cEnd = ToIstDate(campaign.OfferEndDate);
            if (istDoj < cStart || istDoj > cEnd)
                return $"Admission Date ({istDoj:dd MMM yyyy}) is outside offer validity ({cStart:dd MMM yyyy} – {cEnd:dd MMM yyyy}) for '{campaign.Title}'.";

            var scope = (campaign.ScopeMode ?? "all").Trim().ToLowerInvariant();
            if (scope == "school" && !isSchoolStudent)
                return $"Offer '{campaign.Title}' applies to School Admissions only.";
            if (scope == "coaching" && !isCoachingStudent)
                return $"Offer '{campaign.Title}' applies to Coaching Admissions only.";

            var clsIds = campaign.GetTargetClassIds();
            if (clsIds.Count > 0 && (!student.ClassId.HasValue || !clsIds.Contains(student.ClassId.Value)))
                return $"Offer '{campaign.Title}' is not enabled for the selected Class.";

            var bchIds = campaign.GetTargetBatchIds();
            if (bchIds.Count > 0 && (!student.BatchId.HasValue || !bchIds.Contains(student.BatchId.Value)))
                return $"Offer '{campaign.Title}' is not enabled for the selected Batch.";

            var matchingSlabs = campaign.Slabs
                .Where(s => istDoj >= ToIstDate(s.SlabFromDate) && istDoj <= ToIstDate(s.SlabToDate))
                .OrderBy(s => s.SlabOrder)
                .ToList();

            if (matchingSlabs.Count == 0)
                return $"No slab inside '{campaign.Title}' matches Admission Date {istDoj:dd MMM yyyy}.";

            // Atomic seat cap increment inside the active DB transaction
            int updatedRows = await _dbContext.AdmissionOfferCampaigns
                .IgnoreQueryFilters()
                .Where(c => c.Id == campaign.Id && c.TenantId == _currentUser.TenantId && c.IsActive &&
                            (c.MaxSeatsLimit == null || c.RedeemedCount < c.MaxSeatsLimit.Value))
                .ExecuteUpdateAsync(u => u
                    .SetProperty(c => c.RedeemedCount, c => c.RedeemedCount + 1)
                    .SetProperty(c => c.UpdatedAt, DateTime.UtcNow));

            if (updatedRows == 0)
                return $"Admission Offer '{campaign.Title}' has reached its maximum seat limit.";

            foreach (var slab in matchingSlabs)
            {
                var (appFrom, appTo) = ResolveOfferBillingWindow(istDoj, slab.DurationScope, slab.FreeMonthsCount);
                decimal discVal = slab.DiscountMode == "FixedAmount"
                    ? Math.Max(0m, slab.DiscountValue)
                    : Math.Clamp(slab.DiscountValue, 0m, 100m);

                var conc = new StudentFeeConcession
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = targetBranchId,
                    StudentId = student.Id,
                    ConcessionType = "SpecialManagement",
                    Title = FormatOfferConcessionTitle(campaign.Title, slab.SlabName, matchingSlabs.Count == 1),
                    DiscountMode = slab.DiscountMode == "FixedAmount" ? "FixedAmount" : "Percentage",
                    DiscountValue = discVal,
                    FeeHeadId = slab.FeeHeadId,
                    ApplicableFrom = appFrom,
                    ApplicableTo = appTo,
                    Status = "Active",
                    ApprovedBy = actor,
                    Remarks = $"Admission Offer ({campaign.ApproachType}{(string.IsNullOrWhiteSpace(campaign.PromoCode) ? "" : $" • {campaign.PromoCode}")})",
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.StudentFeeConcessions.Add(conc);
                generatedConcessionIds.Add(conc.Id);

                decimal baseAmt = slab.FeeHeadId.HasValue && headRates.TryGetValue(slab.FeeHeadId.Value, out var hr) ? hr.Amount : 0m;
                string headName = slab.FeeHeadId.HasValue && headRates.TryGetValue(slab.FeeHeadId.Value, out var hrn) ? hrn.Name : "All Academic Heads";
                decimal estSavings = conc.DiscountMode == "Percentage"
                    ? Math.Round(baseAmt * (conc.DiscountValue / 100m), 2)
                    : Math.Min(conc.DiscountValue, baseAmt > 0 ? baseAmt : conc.DiscountValue);

                _dbContext.AdmissionOfferRedemptions.Add(new AdmissionOfferRedemption
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = targetBranchId,
                    CampaignId = campaign.Id,
                    SlabId = slab.Id,
                    StudentId = student.Id,
                    ApproachType = campaign.ApproachType,
                    CampaignTitle = campaign.Title,
                    SlabName = slab.SlabName,
                    FeeHeadId = slab.FeeHeadId,
                    FeeHeadName = headName,
                    DiscountMode = conc.DiscountMode,
                    DiscountValue = conc.DiscountValue,
                    DurationScope = slab.DurationScope,
                    FreeMonthsCount = slab.FreeMonthsCount,
                    AdmissionDate = istDoj,
                    ApplicableFrom = appFrom,
                    ApplicableTo = appTo,
                    EstimatedFirstBillSavings = estSavings,
                    IsCustomDeskOffer = false,
                    GeneratedConcessionIdsJson = System.Text.Json.JsonSerializer.Serialize(new[] { conc.Id }),
                    AppliedBy = actor,
                    RedeemedAt = DateTime.UtcNow
                });
            }

            return null;
        }

        // SelectionType == "CustomDesk": Admission Desk User freely picks any of the 3 Approaches directly
        var customApproach = (offerDto.ApproachType ?? "DateRangeWaiver").Trim() switch
        {
            "PhaseWiseSlabs" => "PhaseWiseSlabs",
            "FirstNMonthsFree" => "FirstNMonthsFree",
            _ => "DateRangeWaiver"
        };

        if (customApproach == "PhaseWiseSlabs" && offerDto.CustomSlabs != null && offerDto.CustomSlabs.Count > 0)
        {
            var matchedCustom = offerDto.CustomSlabs
                .Where(s => istDoj >= ToIstDate(s.FromDate) && istDoj <= ToIstDate(s.ToDate))
                .ToList();
            if (matchedCustom.Count == 0)
                return $"No Phase/Slab window matches Admission Date ({istDoj:dd MMM yyyy}). Please check slab dates.";

            foreach (var cs in matchedCustom)
            {
                if (cs.DiscountValue <= 0) continue;
                var dMode = string.Equals(cs.DiscountMode, "FixedAmount", StringComparison.OrdinalIgnoreCase) ? "FixedAmount" : "Percentage";
                var dVal = dMode == "FixedAmount" ? Math.Max(0m, cs.DiscountValue) : Math.Clamp(cs.DiscountValue, 0m, 100m);
                var durScope = string.IsNullOrWhiteSpace(cs.DurationScope) ? "AdmissionMonthOnly" : cs.DurationScope;
                var (appFrom, appTo) = ResolveOfferBillingWindow(istDoj, durScope, cs.FreeMonthsCount);
                string title = FormatOfferConcessionTitle(offerDto.CustomTitle?.Trim() ?? "", cs.SlabName ?? "Phase Offer", matchedCustom.Count == 1);

                var conc = new StudentFeeConcession
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = targetBranchId,
                    StudentId = student.Id,
                    ConcessionType = "SpecialManagement",
                    Title = title,
                    DiscountMode = dMode,
                    DiscountValue = dVal,
                    FeeHeadId = cs.FeeHeadId.HasValue && cs.FeeHeadId.Value != Guid.Empty ? cs.FeeHeadId : null,
                    ApplicableFrom = appFrom,
                    ApplicableTo = appTo,
                    Status = "Active",
                    ApprovedBy = actor,
                    Remarks = "Custom Admission Offer (PhaseWiseSlabs)",
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.StudentFeeConcessions.Add(conc);

                decimal baseAmt = conc.FeeHeadId.HasValue && headRates.TryGetValue(conc.FeeHeadId.Value, out var hr) ? hr.Amount : 0m;
                string headName = conc.FeeHeadId.HasValue && headRates.TryGetValue(conc.FeeHeadId.Value, out var hrn) ? hrn.Name : "All Academic Heads";
                decimal estSavings = dMode == "Percentage"
                    ? Math.Round(baseAmt * (dVal / 100m), 2)
                    : Math.Min(dVal, baseAmt > 0 ? baseAmt : dVal);

                _dbContext.AdmissionOfferRedemptions.Add(new AdmissionOfferRedemption
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = targetBranchId,
                    CampaignId = null,
                    SlabId = null,
                    StudentId = student.Id,
                    ApproachType = customApproach,
                    CampaignTitle = offerDto.CustomTitle?.Trim() ?? "Custom Phase Offer",
                    SlabName = cs.SlabName ?? "Phase Slab",
                    FeeHeadId = conc.FeeHeadId,
                    FeeHeadName = headName,
                    DiscountMode = dMode,
                    DiscountValue = dVal,
                    DurationScope = durScope,
                    FreeMonthsCount = cs.FreeMonthsCount,
                    AdmissionDate = istDoj,
                    ApplicableFrom = appFrom,
                    ApplicableTo = appTo,
                    EstimatedFirstBillSavings = estSavings,
                    IsCustomDeskOffer = true,
                    GeneratedConcessionIdsJson = System.Text.Json.JsonSerializer.Serialize(new[] { conc.Id }),
                    AppliedBy = actor,
                    RedeemedAt = DateTime.UtcNow
                });
            }
            return null;
        }

        // Single Custom Offer (DateRangeWaiver OR FirstNMonthsFree)
        if (offerDto.OfferFromDate.HasValue && istDoj < ToIstDate(offerDto.OfferFromDate.Value))
            return $"Admission Date ({istDoj:dd MMM yyyy}) is before the Offer From Date ({ToIstDate(offerDto.OfferFromDate.Value):dd MMM yyyy}).";
        if (offerDto.OfferToDate.HasValue && istDoj > ToIstDate(offerDto.OfferToDate.Value))
            return $"Admission Date ({istDoj:dd MMM yyyy}) is after the Offer To Date ({ToIstDate(offerDto.OfferToDate.Value):dd MMM yyyy}).";

        if (offerDto.DiscountValue <= 0)
            return "Custom admission offer discount value must be greater than 0.";

        string singleMode = string.Equals(offerDto.DiscountMode, "FixedAmount", StringComparison.OrdinalIgnoreCase) ? "FixedAmount" : "Percentage";
        decimal singleVal = singleMode == "FixedAmount" ? Math.Max(0m, offerDto.DiscountValue) : Math.Clamp(offerDto.DiscountValue, 0m, 100m);
        string singleDurScope = customApproach == "FirstNMonthsFree"
            ? "FirstNMonths"
            : (!string.IsNullOrWhiteSpace(offerDto.DurationScope) ? offerDto.DurationScope! : "AdmissionMonthOnly");
        int singleMonths = Math.Clamp(offerDto.FreeMonthsCount <= 0 ? 1 : offerDto.FreeMonthsCount, 1, 24);
        var (winFrom, winTo) = ResolveOfferBillingWindow(istDoj, singleDurScope, singleMonths);
        Guid? targetHead = offerDto.FeeHeadId.HasValue && offerDto.FeeHeadId.Value != Guid.Empty ? offerDto.FeeHeadId : null;
        string singleTitle = !string.IsNullOrWhiteSpace(offerDto.CustomTitle)
            ? offerDto.CustomTitle.Trim()
            : (customApproach == "FirstNMonthsFree" ? $"Admission First {singleMonths} Month(s) Offer" : "Early Bird Admission Offer");

        var singleConc = new StudentFeeConcession
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            StudentId = student.Id,
            ConcessionType = "SpecialManagement",
            Title = singleTitle,
            DiscountMode = singleMode,
            DiscountValue = singleVal,
            FeeHeadId = targetHead,
            ApplicableFrom = winFrom,
            ApplicableTo = winTo,
            Status = "Active",
            ApprovedBy = actor,
            Remarks = $"Custom Admission Offer ({customApproach})",
            CreatedAt = DateTime.UtcNow
        };
        _dbContext.StudentFeeConcessions.Add(singleConc);

        decimal singleBase = targetHead.HasValue && headRates.TryGetValue(targetHead.Value, out var hRate) ? hRate.Amount : 0m;
        string singleHeadName = targetHead.HasValue && headRates.TryGetValue(targetHead.Value, out var hName) ? hName.Name : "All Academic Heads";
        decimal singleSavings = singleMode == "Percentage"
            ? Math.Round(singleBase * (singleVal / 100m), 2)
            : Math.Min(singleVal, singleBase > 0 ? singleBase : singleVal);

        _dbContext.AdmissionOfferRedemptions.Add(new AdmissionOfferRedemption
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            CampaignId = null,
            SlabId = null,
            StudentId = student.Id,
            ApproachType = customApproach,
            CampaignTitle = singleTitle,
            SlabName = customApproach == "FirstNMonthsFree" ? $"First {singleMonths} Month(s)" : "Admission Date Window",
            FeeHeadId = targetHead,
            FeeHeadName = singleHeadName,
            DiscountMode = singleMode,
            DiscountValue = singleVal,
            DurationScope = singleDurScope,
            FreeMonthsCount = singleMonths,
            AdmissionDate = istDoj,
            ApplicableFrom = winFrom,
            ApplicableTo = winTo,
            EstimatedFirstBillSavings = singleSavings,
            IsCustomDeskOffer = true,
            GeneratedConcessionIdsJson = System.Text.Json.JsonSerializer.Serialize(new[] { singleConc.Id }),
            AppliedBy = actor,
            RedeemedAt = DateTime.UtcNow
        });

        return null;
    }

    [HttpGet("check-phone")]
    public async Task<IActionResult> CheckPhoneDuplicate(
        [FromQuery] string phone, 
        [FromQuery] Guid? excludeStudentId = null,
        [FromQuery] string? currentStudentName = null)
    {
        if (string.IsNullOrWhiteSpace(phone))
            return BadRequest(new { message = "phone is required." });

        var tenantId = _currentUser.TenantId;
        var tenantModules = await _dbContext.Tenants
            .AsNoTracking()
            .Where(t => t.Id == tenantId)
            .Select(t => new { t.HasSchoolModule, t.HasCoachingModule })
            .FirstOrDefaultAsync();
        bool hasCoaching = tenantModules?.HasCoachingModule ?? false;

        var clean = phone.Trim().Replace(" ", "").Replace("-", "");
        var withPrefix = clean.StartsWith("+91") ? clean : "+91" + clean;
        var withoutPrefix = clean.StartsWith("+91") ? clean.Substring(3) : clean;

        var query = _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Batch)
            .ThenInclude(b => b.Branch)
            .Include(s => s.Branch)
            .Where(s => s.TenantId == tenantId)
            .Where(s => s.ParentWhatsAppPhone == clean || s.ParentWhatsAppPhone == withPrefix || s.ParentWhatsAppPhone == withoutPrefix);

        if (excludeStudentId.HasValue && excludeStudentId != Guid.Empty)
            query = query.Where(s => s.Id != excludeStudentId.Value);

        var matches = await query
            .OrderBy(s => s.JoiningDate)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ParentName,
                s.MotherName,
                s.Address,
                s.Gender,
                s.AdmissionNumber,
                s.SchoolRollNumber,
                s.IsActive,
                s.IsSuspended,
                s.IsSchoolStudent,
                IsCoachingStudent = hasCoaching && s.IsCoachingStudent,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionName = s.Section != null ? s.Section.Name : null,
                BatchName = hasCoaching && s.Batch != null ? s.Batch.Name : "",
                BranchName = s.Branch != null ? s.Branch.Name : (s.Batch != null && s.Batch.Branch != null ? s.Batch.Branch.Name : "")
            })
            .ToListAsync();

        if (matches.Any())
        {
            var duplicateMatch = !string.IsNullOrWhiteSpace(currentStudentName)
                ? matches.FirstOrDefault(m => string.Equals(m.StudentName.Trim(), currentStudentName.Trim(), StringComparison.OrdinalIgnoreCase))
                : null;
            var isSameStudent = duplicateMatch != null;
            var matchedIds = matches.Select(m => m.Id).ToList();

            // Family discount already configured across this sibling group (tenant data, not hardcoded)
            var familyDiscount = await _dbContext.StudentSiblings.AsNoTracking()
                .Where(l => l.TenantId == tenantId && (matchedIds.Contains(l.StudentId) || matchedIds.Contains(l.SiblingStudentId)))
                .Select(l => (decimal?)l.DiscountPercent)
                .MaxAsync() ?? 0m;

            // Already linked with the student being edited? Prefer the link owned by excludeStudentId
            var existingLink = (excludeStudentId.HasValue && excludeStudentId != Guid.Empty)
                ? await _dbContext.StudentSiblings.AsNoTracking()
                    .Where(l => (l.StudentId == excludeStudentId.Value && matchedIds.Contains(l.SiblingStudentId)) ||
                                (matchedIds.Contains(l.StudentId) && l.SiblingStudentId == excludeStudentId.Value))
                    .OrderByDescending(l => l.StudentId == excludeStudentId.Value)
                    .Select(l => new { l.StudentId, l.SiblingStudentId, l.DiscountPercent, l.Relationship, l.Notes })
                    .FirstOrDefaultAsync()
                : null;
            var alreadyLinked = existingLink != null;
            var ownDiscountPercent = existingLink != null
                ? (excludeStudentId.HasValue && existingLink.StudentId == excludeStudentId.Value ? existingLink.DiscountPercent : 0m)
                : (decimal?)null;

            var linkedPartnerId = existingLink != null
                ? (excludeStudentId.HasValue && existingLink.StudentId == excludeStudentId.Value ? existingLink.SiblingStudentId : existingLink.StudentId)
                : (Guid?)null;

            var existing = duplicateMatch
                ?? (linkedPartnerId.HasValue ? matches.FirstOrDefault(m => m.Id == linkedPartnerId.Value) : null)
                ?? matches.First();

            return Ok(new
            {
                isFound = true,
                isDuplicate = isSameStudent,
                isSibling = !isSameStudent,
                studentId = existing.Id,
                studentName = existing.StudentName,
                parentName = existing.ParentName,
                motherName = existing.MotherName,
                address = existing.Address,
                gender = StudentBulkImportController.IsStudentFemale(existing.Gender, existing.StudentName) ? "Female" : existing.Gender,
                admissionNumber = existing.AdmissionNumber,
                schoolRollNumber = existing.SchoolRollNumber,
                isActive = existing.IsActive,
                isSuspended = existing.IsSuspended,
                isSchoolStudent = existing.IsSchoolStudent,
                isCoachingStudent = existing.IsCoachingStudent,
                className = existing.ClassName,
                sectionName = existing.SectionName,
                batchName = existing.BatchName,
                branchName = existing.BranchName,
                existingFamilyDiscountPercent = familyDiscount,
                isAlreadyLinked = alreadyLinked,
                linkedDiscountPercent = ownDiscountPercent,
                linkedRelationship = (existingLink != null && (!excludeStudentId.HasValue || existingLink.StudentId == excludeStudentId.Value))
                    ? existingLink.Relationship
                    : null,
                linkedNotes = existingLink?.Notes,
                allSiblings = matches.Select(m => new
                {
                    studentId = m.Id,
                    studentName = m.StudentName,
                    gender = StudentBulkImportController.IsStudentFemale(m.Gender, m.StudentName) ? "Female" : m.Gender,
                    admissionNumber = m.AdmissionNumber,
                    schoolRollNumber = m.SchoolRollNumber,
                    isActive = m.IsActive,
                    isSuspended = m.IsSuspended,
                    className = m.ClassName,
                    sectionName = m.SectionName,
                    batchName = m.BatchName,
                    branchName = m.BranchName
                }).ToList()
            });
        }

        return Ok(new
        {
            isFound = false,
            isDuplicate = false,
            isSibling = false,
            studentId = (Guid?)null,
            studentName = (string?)null,
            parentName = (string?)null,
            motherName = (string?)null,
            address = (string?)null,
            gender = (string?)null,
            isSchoolStudent = false,
            isCoachingStudent = false,
            className = (string?)null,
            sectionName = (string?)null,
            batchName = (string?)null,
            branchName = (string?)null,
            existingFamilyDiscountPercent = 0m,
            isAlreadyLinked = false
        });
    }

    [HttpGet("check-admission-number")]
    public async Task<IActionResult> CheckAdmissionNumberDuplicate(
        [FromQuery] string admissionNumber,
        [FromQuery] Guid? excludeStudentId = null)
    {
        if (string.IsNullOrWhiteSpace(admissionNumber))
            return Ok(new { isDuplicate = false });

        var tenantId = _currentUser.TenantId;
        var cleanLower = admissionNumber.Trim().ToLowerInvariant();
        var hasCoaching = await _dbContext.Tenants
            .AsNoTracking()
            .Where(t => t.Id == tenantId)
            .Select(t => t.HasCoachingModule)
            .FirstOrDefaultAsync();

        var query = _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.AdmissionNumber != null && s.AdmissionNumber.Trim().ToLower() == cleanLower);

        if (excludeStudentId.HasValue && excludeStudentId.Value != Guid.Empty)
            query = query.Where(s => s.Id != excludeStudentId.Value);

        var existing = await query
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.AdmissionNumber,
                s.IsActive,
                s.IsSuspended,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionName = s.Section != null ? s.Section.Name : null,
                BatchName = hasCoaching && s.Batch != null ? s.Batch.Name : null,
                BranchName = s.Branch != null ? s.Branch.Name : (s.Batch != null && s.Batch.Branch != null ? s.Batch.Branch.Name : null)
            })
            .FirstOrDefaultAsync();

        if (existing == null)
            return Ok(new { isDuplicate = false });

        return Ok(new
        {
            isDuplicate = true,
            studentId = existing.Id,
            studentName = existing.StudentName,
            admissionNumber = existing.AdmissionNumber,
            isActive = existing.IsActive,
            isSuspended = existing.IsSuspended,
            className = existing.ClassName,
            sectionName = existing.SectionName,
            batchName = existing.BatchName,
            branchName = existing.BranchName
        });
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResult<StudentDto>>> GetStudentsPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "joiningDate",
        [FromQuery] bool sortDescending = true,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] string? stream = null, // "school", "coaching", or null for all
        [FromQuery] string? status = null, // "active", "left" / "inactive", or null / "all"
        [FromQuery] Guid? excludeBatchId = null,
        [FromQuery] bool? unallocatedBatchOnly = null,
        [FromQuery] int? admissionYear = null)
    {
        IQueryable<Student> baseTabQuery;
        IQueryable<Student> query;
        if (!string.IsNullOrWhiteSpace(status) && (status.Equals("left", StringComparison.OrdinalIgnoreCase) || status.Equals("inactive", StringComparison.OrdinalIgnoreCase) || status.Equals("all", StringComparison.OrdinalIgnoreCase)))
        {
            baseTabQuery = _dbContext.Students.IgnoreQueryFilters().AsNoTracking()
                .Where(s => s.TenantId == _currentUser.TenantId && (_currentUser.BranchId == null || s.BranchId == null || s.BranchId == _currentUser.BranchId));
            if (!status.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                baseTabQuery = baseTabQuery.Where(s => !s.IsActive || s.IsDeleted);
            }
            query = baseTabQuery;
        }
        else
        {
            baseTabQuery = _dbContext.Students.AsNoTracking()
                .Where(s => s.IsActive && !s.IsDeleted);
            query = _dbContext.Students.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(status) && status.Equals("suspended", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsActive && !s.IsDeleted && s.IsSuspended);
            }
            else if (!string.IsNullOrWhiteSpace(status) && status.Equals("active", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsActive && !s.IsDeleted);
            }
        }

        // Pre-compute sibling network across the current tenant/branch status scope (so cross-class siblings stay counted when filtering by class)
        static string NormSibPhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            var d = new string(raw.Where(char.IsDigit).ToArray());
            if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
            return d.Length == 10 && d[0] >= '6' && d[0] <= '9' ? d : "";
        }

        var scopedStudentsForSiblings = await baseTabQuery
            .Select(s => new { s.Id, s.ParentWhatsAppPhone })
            .ToListAsync();
        var scopedIdSet = scopedStudentsForSiblings.Select(s => s.Id).ToHashSet();

        // Dynamically aggregate admission counts per IST year directly from DB records (class-scoped below)
        static int GetIstYear(DateTime dt) =>
            (dt.Kind == DateTimeKind.Utc ? dt : DateTime.SpecifyKind(dt, DateTimeKind.Utc)).AddMinutes(330).Year;

        var explicitSibLinks = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(l => l.TenantId == _currentUser.TenantId)
            .Select(l => new { l.StudentId, l.SiblingStudentId })
            .ToListAsync();

        var siblingStudentIdSet = new HashSet<Guid>();
        var siblingAdj = new Dictionary<Guid, HashSet<Guid>>();
        void AddSibEdge(Guid a, Guid b)
        {
            if (!siblingAdj.TryGetValue(a, out var sa)) siblingAdj[a] = sa = new HashSet<Guid>();
            sa.Add(b);
            if (!siblingAdj.TryGetValue(b, out var sb)) siblingAdj[b] = sb = new HashSet<Guid>();
            sb.Add(a);
        }

        foreach (var l in explicitSibLinks)
        {
            if (scopedIdSet.Contains(l.StudentId) && scopedIdSet.Contains(l.SiblingStudentId))
            {
                siblingStudentIdSet.Add(l.StudentId);
                siblingStudentIdSet.Add(l.SiblingStudentId);
                AddSibEdge(l.StudentId, l.SiblingStudentId);
            }
            else if (scopedIdSet.Contains(l.StudentId))
            {
                siblingStudentIdSet.Add(l.StudentId);
            }
            else if (scopedIdSet.Contains(l.SiblingStudentId))
            {
                siblingStudentIdSet.Add(l.SiblingStudentId);
            }
        }

        foreach (var grp in scopedStudentsForSiblings
            .Select(x => new { x.Id, Phone = NormSibPhone10(x.ParentWhatsAppPhone) })
            .Where(x => x.Phone.Length == 10)
            .GroupBy(x => x.Phone)
            .Where(g => g.Count() >= 2))
        {
            var members = grp.Select(x => x.Id).ToList();
            for (int i = 0; i < members.Count; i++)
            {
                siblingStudentIdSet.Add(members[i]);
                if (i > 0) AddSibEdge(members[0], members[i]);
            }
        }

        int siblingCount = siblingStudentIdSet.Count;
        int siblingFamilyCount = 0;
        var visitedSib = new HashSet<Guid>();
        foreach (var sid in siblingStudentIdSet)
        {
            if (!visitedSib.Add(sid)) continue;
            siblingFamilyCount++;
            if (siblingAdj.TryGetValue(sid, out var firstNeighbors))
            {
                var q = new Queue<Guid>();
                foreach (var n in firstNeighbors) q.Enqueue(n);
                while (q.Count > 0)
                {
                    var cur = q.Dequeue();
                    if (!visitedSib.Add(cur)) continue;
                    if (siblingAdj.TryGetValue(cur, out var nextSet))
                    {
                        foreach (var nx in nextSet)
                            if (!visitedSib.Contains(nx)) q.Enqueue(nx);
                    }
                }
            }
        }

        query = query
            .Include(s => s.Batch)
                .ThenInclude(b => b.Class)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Branch)
            .AsQueryable();

        // Apply class / section / batch scope to both main grid query and tab badge aggregation
        if (batchId.HasValue && batchId != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId.Value && s.IsCoachingStudent);
            baseTabQuery = baseTabQuery.Where(s => s.BatchId == batchId.Value && s.IsCoachingStudent);
        }
        else if (unallocatedBatchOnly == true)
        {
            query = query.Where(s => s.BatchId == null);
            baseTabQuery = baseTabQuery.Where(s => s.BatchId == null);
        }
        else if (excludeBatchId.HasValue && excludeBatchId != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == null || s.BatchId != excludeBatchId.Value);
            baseTabQuery = baseTabQuery.Where(s => s.BatchId == null || s.BatchId != excludeBatchId.Value);
        }

        if (classId.HasValue && classId != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value);
            baseTabQuery = baseTabQuery.Where(s => s.ClassId == classId.Value);
        }

        if (sectionId.HasValue && sectionId != Guid.Empty)
        {
            query = query.Where(s => s.SectionId == sectionId.Value);
            baseTabQuery = baseTabQuery.Where(s => s.SectionId == sectionId.Value);
        }

        var classScopedTabRowsBeforeYear = await baseTabQuery
            .Select(s => new
            {
                s.Id,
                s.JoiningDate,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.IsSuspended,
                s.IsHostelStudent,
                s.IsLibraryMember
            })
            .ToListAsync();

        var admissionYearCounts = classScopedTabRowsBeforeYear
            .GroupBy(x => GetIstYear(x.JoiningDate))
            .OrderByDescending(g => g.Key)
            .Select(g => new AdmissionYearCountDto(g.Key, g.Count()))
            .ToList();

        var scopedTabRows = classScopedTabRowsBeforeYear;
        if (admissionYear.HasValue && admissionYear.Value > 1900 && admissionYear.Value < 2200)
        {
            // Filter strictly by IST (Asia/Kolkata) calendar year boundaries
            var istYearStartUtc = new DateTime(admissionYear.Value, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMinutes(-330);
            var istYearEndUtc = new DateTime(admissionYear.Value + 1, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMinutes(-330);
            query = query.Where(s => s.JoiningDate >= istYearStartUtc && s.JoiningDate < istYearEndUtc);
            scopedTabRows = classScopedTabRowsBeforeYear
                .Where(s => s.JoiningDate >= istYearStartUtc && s.JoiningDate < istYearEndUtc)
                .ToList();
        }

        var unfilteredStatusCount = scopedTabRows.Count;
        var schoolStudentsCount = scopedTabRows.Count(s => s.IsSchoolStudent);
        var coachingBatchesCount = scopedTabRows.Count(s => s.IsCoachingStudent);
        var suspendedCount = scopedTabRows.Count(s => s.IsSuspended);
        var hostelResidentsCount = scopedTabRows.Count(s => s.IsHostelStudent);
        var libraryMembersCount = scopedTabRows.Count(s => s.IsLibraryMember);
        var dayScholarsCount = scopedTabRows.Count(s => !s.IsHostelStudent);

        var scopedSibIds = scopedTabRows
            .Where(s => siblingStudentIdSet.Contains(s.Id))
            .Select(s => s.Id)
            .ToHashSet();
        int classScopedSiblingCount = scopedSibIds.Count;
        int classScopedSiblingFamilyCount = 0;
        var visitedScopedSib = new HashSet<Guid>();
        foreach (var sid in scopedSibIds)
        {
            if (!visitedScopedSib.Add(sid)) continue;
            classScopedSiblingFamilyCount++;
            if (siblingAdj.TryGetValue(sid, out var firstNeighbors))
            {
                var q = new Queue<Guid>();
                foreach (var n in firstNeighbors) q.Enqueue(n);
                while (q.Count > 0)
                {
                    var cur = q.Dequeue();
                    if (!visitedScopedSib.Add(cur)) continue;
                    if (siblingAdj.TryGetValue(cur, out var nextSet))
                    {
                        foreach (var nx in nextSet)
                            if (!visitedScopedSib.Contains(nx)) q.Enqueue(nx);
                    }
                }
            }
        }
        siblingCount = classScopedSiblingCount;
        siblingFamilyCount = classScopedSiblingFamilyCount;

        if (!string.IsNullOrWhiteSpace(stream))
        {
            if (stream.Equals("school", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsSchoolStudent);
            }
            else if (stream.Equals("coaching", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsCoachingStudent);
            }
            else if (stream.Equals("hostel", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsHostelStudent);
            }
            else if (stream.Equals("dayscholar", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => !s.IsHostelStudent);
            }
            else if (stream.Equals("library", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsLibraryMember);
            }
            else if (stream.Equals("transport", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsTransportStudent);
            }
            else if (stream.Equals("siblings", StringComparison.OrdinalIgnoreCase))
            {
                var sibList = siblingStudentIdSet.ToList();
                query = query.Where(s => sibList.Contains(s.Id));
            }
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(s => s.RollNumber.ToLower().Contains(term) ||
                                     s.StudentName.ToLower().Contains(term) ||
                                     s.ParentName.ToLower().Contains(term) ||
                                     (s.MotherName != null && s.MotherName.ToLower().Contains(term)) ||
                                     s.ParentWhatsAppPhone.ToLower().Contains(term) ||
                                     (s.EmergencyContactPhone != null && s.EmergencyContactPhone.ToLower().Contains(term)) ||
                                     (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                                     (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                                     (s.CoachingRollNumber != null && s.CoachingRollNumber.ToLower().Contains(term)) ||
                                     (s.TCNumber != null && s.TCNumber.ToLower().Contains(term)) ||
                                     (s.LibraryCardNumber != null && s.LibraryCardNumber.ToLower().Contains(term)) ||
                                     (s.SuspensionReason != null && s.SuspensionReason.ToLower().Contains(term)) ||
                                     (s.Class != null && s.Class.Name.ToLower().Contains(term)) ||
                                     (s.Section != null && s.Section.Name.ToLower().Contains(term)) ||
                                     (s.Batch != null && s.Batch.Name.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(stream) && stream.Equals("siblings", StringComparison.OrdinalIgnoreCase) &&
            (string.IsNullOrWhiteSpace(sortBy) || sortBy.Equals("createdAt", StringComparison.OrdinalIgnoreCase) || sortBy.Equals("joiningDate", StringComparison.OrdinalIgnoreCase)))
        {
            query = query.OrderBy(s => s.ParentWhatsAppPhone).ThenBy(s => s.StudentName);
        }
        else
        {
            query = (sortBy?.ToLower()) switch
            {
                "name" or "studentname" => sortDescending ? query.OrderByDescending(s => s.StudentName) : query.OrderBy(s => s.StudentName),
                "parentname" or "fathername" => sortDescending ? query.OrderByDescending(s => s.ParentName) : query.OrderBy(s => s.ParentName),
                "joiningdate" => sortDescending ? query.OrderByDescending(s => s.JoiningDate) : query.OrderBy(s => s.JoiningDate),
                "createdat" or "addedat" => sortDescending ? query.OrderByDescending(s => s.CreatedAt) : query.OrderBy(s => s.CreatedAt),
                "rollno" or "rollnumber" or "coachingrollnumber" => sortDescending 
                    ? query.OrderByDescending(s => s.CoachingRollNumber ?? s.RollNumber) 
                    : query.OrderBy(s => s.CoachingRollNumber ?? s.RollNumber),
                "phone" or "mobile" or "contact" => sortDescending 
                    ? query.OrderByDescending(s => s.ParentWhatsAppPhone ?? s.EmergencyContactPhone) 
                    : query.OrderBy(s => s.ParentWhatsAppPhone ?? s.EmergencyContactPhone),
                _ => query.OrderByDescending(s => s.CreatedAt).ThenByDescending(s => s.JoiningDate)
            };
        }

        var totalCount = await query.CountAsync();
        var items = await query
            .Include(s => s.HostelBed)
                .ThenInclude(b => b.Room)
                    .ThenInclude(r => r.Hostel)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new StudentDto(
                s.Id,
                s.BatchId,
                s.Batch != null ? s.Batch.Name : "",
                s.RollNumber,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.IsActive,
                s.JoiningDate,
                s.Address,
                s.ProfilePhoto,
                s.BranchId,
                s.Branch != null ? s.Branch.Name : null,
                s.ClassId ?? (s.Batch != null ? s.Batch.ClassId : null),
                s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : null),
                s.SectionId,
                s.Section != null ? s.Section.Name : null,
                s.AdmissionNumber,
                s.SchoolRollNumber,
                s.CoachingRollNumber,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.MotherName,
                s.Gender,
                s.DateOfBirth,
                s.BloodGroup,
                s.IsHostelStudent,
                s.HostelBedId,
                s.HostelBed != null && s.HostelBed.Room != null && s.HostelBed.Room.Hostel != null ? s.HostelBed.Room.Hostel.Name : null,
                s.HostelBed != null && s.HostelBed.Room != null ? s.HostelBed.Room.RoomNumber : null,
                s.HostelBed != null ? s.HostelBed.BedCode : null,
                s.HostelBed != null && s.HostelBed.Room != null ? (Guid?)s.HostelBed.Room.HostelId : null,
                s.LeavingDate,
                s.LeavingReason,
                s.TCNumber,
                s.IsLibraryMember,
                s.LibraryCardNumber,
                s.LibraryMembershipType,
                s.MaxLibraryBooks,
                s.MonthlyLibraryFee,
                s.IsTransportStudent,
                s.TransportAllocationId,
                s.TransportAllocation != null && s.TransportAllocation.Route != null ? s.TransportAllocation.Route.RouteName : null,
                s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.StopName : null,
                s.TransportAllocation != null && s.TransportAllocation.Vehicle != null ? s.TransportAllocation.Vehicle.VehicleNumber : null,
                s.TransportAllocation != null
                    ? (s.TransportAllocation.MonthlyFare > 0 || s.TransportAllocation.IsFreeAllocation
                        ? s.TransportAllocation.MonthlyFare
                        : (s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.MonthlyFare : 0))
                    : 0,
                s.Section != null ? s.Section.ClassTeacherId : null,
                s.Section != null && s.Section.ClassTeacher != null ? s.Section.ClassTeacher.FullName : null,
                s.Section != null && s.Section.ClassTeacher != null ? s.Section.ClassTeacher.PhoneNumber : null,
                s.AadhaarNumber,
                s.PenNumber,
                s.ApaarId,
                s.Category,
                s.Religion,
                s.EmergencyContactName,
                s.EmergencyContactPhone,
                s.PreviousSchoolName,
                s.PreviousBoard,
                s.CoachingJoiningDate,
                null,
                null,
                false,
                null,
                null,
                false,
                false,
                null,
                s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteId : null,
                s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteStopId : null,
                s.TransportAllocation != null ? s.TransportAllocation.PickupDropType : null,
                s.CustomFieldsJson,
                s.CreatedAt,
                0m,
                s.Country,
                s.State,
                s.District,
                s.Block,
                s.CityOrVillage,
                s.PinCode,
                s.HouseStreet,
                null,
                s.IsSuspended,
                s.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(s.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                s.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(s.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                s.SuspensionReason,
                s.SuspensionRemarks,
                s.PauseFeesDuringSuspension
            )).ToListAsync();

        if (items.Count > 0)
        {
            var pagedStudentIds = items.Select(x => x.Id).ToList();
            var kitOutwards = await _dbContext.InventoryOutwards
                .AsNoTracking()
                .Where(o => o.TenantId == _currentUser.TenantId &&
                            o.StudentId.HasValue &&
                            pagedStudentIds.Contains(o.StudentId.Value))
                .Select(o => new { o.StudentId, o.PaymentStatus })
                .ToListAsync();

            var kitByStudent = kitOutwards
                .GroupBy(x => x.StudentId!.Value)
                .ToDictionary(g => g.Key, g => g.First().PaymentStatus);

            // Match Fee Collection default ("Due Till Current Month" in IST) while also flagging any student with created invoices (for Passbook link)
            var nowIstForDues = DateTime.UtcNow.AddHours(5.5);
            var currentMonthEndUtc = new DateTime(
                nowIstForDues.Year,
                nowIstForDues.Month,
                DateTime.DaysInMonth(nowIstForDues.Year, nowIstForDues.Month),
                18, 29, 59, 999, DateTimeKind.Utc);

            var invoiceStatsByStudent = await _dbContext.FeeInvoices
                .AsNoTracking()
                .Where(i => i.TenantId == _currentUser.TenantId &&
                            pagedStudentIds.Contains(i.StudentId) &&
                            i.Status != InvoiceStatus.Cancelled)
                .GroupBy(i => i.StudentId)
                .Select(g => new
                {
                    StudentId = g.Key,
                    Due = g.Where(x => x.Status != InvoiceStatus.Paid && x.TotalAmount > x.PaidAmount && x.DueDate <= currentMonthEndUtc)
                           .Sum(x => x.TotalAmount - x.PaidAmount)
                })
                .ToDictionaryAsync(x => x.StudentId, x => x.Due);

            static string NormPhone10(string? raw)
            {
                if (string.IsNullOrWhiteSpace(raw)) return "";
                var d = new string(raw.Where(char.IsDigit).ToArray());
                if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
                return d.Length == 10 ? d : "";
            }

            var tenantStudentsLite = await _dbContext.Students
                .AsNoTracking()
                .Where(s => s.TenantId == _currentUser.TenantId && s.IsActive)
                .Select(s => new
                {
                    s.Id,
                    s.StudentName,
                    ClassName = s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : null),
                    SectionName = s.Section != null ? s.Section.Name : null,
                    RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber,
                    s.ParentWhatsAppPhone
                })
                .ToListAsync();

            var liteById = tenantStudentsLite.ToDictionary(x => x.Id);
            var liteByPhone = tenantStudentsLite
                .Select(x => new { Item = x, Norm = NormPhone10(x.ParentWhatsAppPhone) })
                .Where(x => x.Norm.Length == 10)
                .GroupBy(x => x.Norm)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Item).ToList());

            var sibLinks = await _dbContext.StudentSiblings
                .AsNoTracking()
                .Where(l => l.TenantId == _currentUser.TenantId &&
                            (pagedStudentIds.Contains(l.StudentId) || pagedStudentIds.Contains(l.SiblingStudentId)))
                .Select(l => new { l.StudentId, l.SiblingStudentId })
                .ToListAsync();

            var siblingsByStudent = new Dictionary<Guid, List<StudentDirectorySiblingDto>>();
            foreach (var it in items)
            {
                var relatedIds = new HashSet<Guid>();
                foreach (var link in sibLinks)
                {
                    if (link.StudentId == it.Id && link.SiblingStudentId != it.Id)
                        relatedIds.Add(link.SiblingStudentId);
                    else if (link.SiblingStudentId == it.Id && link.StudentId != it.Id)
                        relatedIds.Add(link.StudentId);
                }

                var myPhone = NormPhone10(it.ParentWhatsAppPhone);
                if (myPhone.Length == 10 && liteByPhone.TryGetValue(myPhone, out var samePhoneList))
                {
                    foreach (var sp in samePhoneList)
                    {
                        if (sp.Id != it.Id) relatedIds.Add(sp.Id);
                    }
                }

                if (relatedIds.Count > 0)
                {
                    var sibDtos = relatedIds
                        .Where(rid => liteById.ContainsKey(rid))
                        .Select(rid => liteById[rid])
                        .OrderBy(x => x.StudentName)
                        .Select(x => new StudentDirectorySiblingDto(
                            x.Id,
                            x.StudentName,
                            x.ClassName,
                            x.SectionName,
                            x.RollNumber,
                            x.ParentWhatsAppPhone))
                        .ToList();

                    if (sibDtos.Count > 0)
                        siblingsByStudent[it.Id] = sibDtos;
                }
            }

            if (kitByStudent.Count > 0 || invoiceStatsByStudent.Count > 0 || siblingsByStudent.Count > 0)
            {
                items = items.Select(it =>
                {
                    var hasKit = kitByStudent.TryGetValue(it.Id, out var status);
                    var hasInvoices = invoiceStatsByStudent.TryGetValue(it.Id, out var due);
                    siblingsByStudent.TryGetValue(it.Id, out var sibs);
                    return it with
                    {
                        HasAdmissionKit = hasKit ? true : it.HasAdmissionKit,
                        KitStatus = hasKit ? status : it.KitStatus,
                        PendingFeeDues = hasInvoices ? due : 0m,
                        HasFeeInvoices = hasInvoices,
                        Siblings = sibs
                    };
                }).ToList();
            }

            items = await EnrichActiveTransportMappingsAsync(items);
        }

        return Ok(new PagedResult<StudentDto>(items, totalCount, pageNumber, pageSize)
        {
            SiblingCount = siblingCount,
            SiblingFamilyCount = siblingFamilyCount,
            UnfilteredTotalCount = unfilteredStatusCount,
            SuspendedCount = suspendedCount,
            SchoolStudentsCount = schoolStudentsCount,
            CoachingBatchesCount = coachingBatchesCount,
            HostelResidentsCount = hostelResidentsCount,
            LibraryMembersCount = libraryMembersCount,
            DayScholarsCount = dayScholarsCount,
            AdmissionYearCounts = admissionYearCounts
        });
    }

    [HttpGet("class-wise-report")]
    public async Task<IActionResult> GetClassWiseDirectoryReport(
        [FromQuery] Guid? classId = null,
        [FromQuery] List<Guid>? classIds = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] string? stream = null,
        [FromQuery] string? transportFilter = null, // "all", "allowed", "notAllowed"
        [FromQuery] Guid? routeId = null,
        [FromQuery] string? status = "active",
        [FromQuery] string? searchTerm = null)
    {
        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId;

        IQueryable<Student> query;
        if (!string.IsNullOrWhiteSpace(status) &&
            (status.Equals("left", StringComparison.OrdinalIgnoreCase) ||
             status.Equals("inactive", StringComparison.OrdinalIgnoreCase) ||
             status.Equals("all", StringComparison.OrdinalIgnoreCase)))
        {
            query = _dbContext.Students.IgnoreQueryFilters().AsNoTracking()
                .Where(s => s.TenantId == tenantId && (branchId == null || s.BranchId == null || s.BranchId == branchId));
            if (!status.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => !s.IsActive || s.IsDeleted);
            }
        }
        else
        {
            query = _dbContext.Students.AsNoTracking()
                .Where(s => s.IsActive && !s.IsDeleted);
            if (!string.IsNullOrWhiteSpace(status) && status.Equals("suspended", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(s => s.IsSuspended);
            }
        }

        var selectedClassIds = (classIds ?? new List<Guid>()).Where(id => id != Guid.Empty).Distinct().ToList();
        if (classId.HasValue && classId.Value != Guid.Empty && !selectedClassIds.Contains(classId.Value))
        {
            selectedClassIds.Add(classId.Value);
        }
        if (selectedClassIds.Count > 0)
        {
            query = query.Where(s =>
                (s.ClassId.HasValue && selectedClassIds.Contains(s.ClassId.Value)) ||
                (s.Batch != null && s.Batch.ClassId.HasValue && selectedClassIds.Contains(s.Batch.ClassId.Value)));
        }

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            query = query.Where(s => s.SectionId == sectionId.Value);
        }

        if (batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId.Value && s.IsCoachingStudent);
        }

        if (!string.IsNullOrWhiteSpace(stream) && !stream.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var st = stream.Trim().ToLowerInvariant();
            if (st == "school") query = query.Where(s => s.IsSchoolStudent);
            else if (st == "coaching") query = query.Where(s => s.IsCoachingStudent);
            else if (st == "dual") query = query.Where(s => s.IsSchoolStudent && s.IsCoachingStudent);
            else if (st == "hostel") query = query.Where(s => s.IsHostelStudent);
            else if (st == "dayscholar") query = query.Where(s => !s.IsHostelStudent);
            else if (st == "siblings")
            {
                var scoped = await query.Select(s => new { s.Id, s.ParentWhatsAppPhone }).ToListAsync();
                var explicitLinks = await _dbContext.StudentSiblings.AsNoTracking()
                    .Where(l => l.TenantId == tenantId)
                    .Select(l => new { l.StudentId, l.SiblingStudentId })
                    .ToListAsync();

                var sibIds = new HashSet<Guid>();
                foreach (var l in explicitLinks)
                {
                    sibIds.Add(l.StudentId);
                    sibIds.Add(l.SiblingStudentId);
                }
                foreach (var grp in scoped
                    .Select(x =>
                    {
                        var raw = x.ParentWhatsAppPhone ?? "";
                        var d = new string(raw.Where(char.IsDigit).ToArray());
                        if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
                        var ok = d.Length == 10 && d[0] >= '6' && d[0] <= '9' ? d : "";
                        return new { x.Id, Phone = ok };
                    })
                    .Where(x => x.Phone.Length == 10)
                    .GroupBy(x => x.Phone)
                    .Where(g => g.Count() >= 2))
                {
                    foreach (var m in grp) sibIds.Add(m.Id);
                }

                var sibList = sibIds.ToList();
                query = sibList.Count > 0 ? query.Where(s => sibList.Contains(s.Id)) : query.Where(s => false);
            }
        }

        if (!string.IsNullOrWhiteSpace(transportFilter) && !transportFilter.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var tf = transportFilter.Trim().ToLowerInvariant();
            if (tf == "allowed" || tf == "yes")
            {
                query = query.Where(s => s.IsTransportStudent || s.TransportAllocationId != null);
            }
            else if (tf == "notallowed" || tf == "no" || tf == "self")
            {
                query = query.Where(s => !s.IsTransportStudent && s.TransportAllocationId == null);
            }
        }

        if (routeId.HasValue && routeId.Value != Guid.Empty)
        {
            query = query.Where(s => s.TransportAllocation != null && s.TransportAllocation.RouteId == routeId.Value);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                s.ParentName.ToLower().Contains(term) ||
                s.ParentWhatsAppPhone.ToLower().Contains(term) ||
                s.RollNumber.ToLower().Contains(term) ||
                (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.Class != null && s.Class.Name.ToLower().Contains(term)) ||
                (s.TransportAllocation != null && s.TransportAllocation.Route != null &&
                    (s.TransportAllocation.Route.RouteName.ToLower().Contains(term) ||
                     s.TransportAllocation.Route.RouteCode.ToLower().Contains(term))) ||
                (s.TransportAllocation != null && s.TransportAllocation.Stop != null &&
                    s.TransportAllocation.Stop.StopName.ToLower().Contains(term)));
        }

        var rawItems = await query
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Gender,
                s.AdmissionNumber,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber ?? "",
                ClassId = s.ClassId ?? (s.Batch != null ? s.Batch.ClassId : null),
                ClassName = s.Class != null
                    ? s.Class.Name
                    : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : "Unassigned Class"),
                ClassDisplayOrder = s.Class != null
                    ? s.Class.DisplayOrder
                    : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.DisplayOrder : 9999),
                SectionName = s.Section != null ? s.Section.Name : "",
                BatchName = s.Batch != null ? s.Batch.Name : "",
                BranchName = s.Branch != null ? s.Branch.Name : null,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.IsHostelStudent,
                s.IsActive,
                s.IsSuspended,
                s.SuspensionReason,
                SuspendedFromDate = s.SuspendedFromDate.HasValue ? DateTime.SpecifyKind(s.SuspendedFromDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                SuspendedUntilDate = s.SuspendedUntilDate.HasValue ? DateTime.SpecifyKind(s.SuspendedUntilDate.Value, DateTimeKind.Utc) : (DateTime?)null,
                IsTransportAllowed = s.IsTransportStudent || s.TransportAllocationId != null,
                RouteCode = s.TransportAllocation != null && s.TransportAllocation.Route != null ? s.TransportAllocation.Route.RouteCode : null,
                RouteName = s.TransportAllocation != null && s.TransportAllocation.Route != null ? s.TransportAllocation.Route.RouteName : null,
                StopName = s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.StopName : null,
                VehicleNumber = s.TransportAllocation != null && s.TransportAllocation.Vehicle != null ? s.TransportAllocation.Vehicle.VehicleNumber : null,
                PickupDropType = s.TransportAllocation != null ? s.TransportAllocation.PickupDropType : null,
                MonthlyTransportFare = s.TransportAllocation != null
                    ? (decimal?)(s.TransportAllocation.MonthlyFare > 0 || s.TransportAllocation.IsFreeAllocation
                        ? s.TransportAllocation.MonthlyFare
                        : (s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.MonthlyFare : 0m))
                    : null
            })
            .ToListAsync();

        static int ParseRollNumeric(string? roll)
        {
            if (string.IsNullOrWhiteSpace(roll)) return int.MaxValue;
            var digits = new string(roll.Where(char.IsDigit).ToArray());
            return int.TryParse(digits, out var n) ? n : int.MaxValue;
        }

        var ordered = rawItems
            .OrderBy(x => x.ClassDisplayOrder)
            .ThenBy(x => x.ClassName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(x => x.SectionName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(x => ParseRollNumeric(x.RollNumber))
            .ThenBy(x => x.RollNumber, StringComparer.OrdinalIgnoreCase)
            .ThenBy(x => x.StudentName, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var transportAllowedCount = ordered.Count(x => x.IsTransportAllowed);
        var nonTransportCount = ordered.Count - transportAllowedCount;
        var classCount = ordered.Select(x => x.ClassName).Distinct(StringComparer.OrdinalIgnoreCase).Count();

        return Ok(new
        {
            totalStudents = ordered.Count,
            transportAllowedCount,
            nonTransportCount,
            classCount,
            items = ordered
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteStudent(Guid id)
    {
        var student = await _dbContext.Students
            .IgnoreQueryFilters()
            .Include(s => s.TransportAllocation)
            .Include(s => s.HostelBed)
            .FirstOrDefaultAsync(s => s.Id == id && s.TenantId == _currentUser.TenantId);

        if (student == null) return NotFound();

        // 1. Free the hostel bed: clear CurrentStudentId and reset Status to Available
        if (student.HostelBedId.HasValue)
        {
            var bed = await _dbContext.HostelBeds.FindAsync(student.HostelBedId.Value);
            if (bed != null)
            {
                bed.CurrentStudentId = null;
                bed.Status = "Available";
            }
            student.HostelBedId = null;
            student.IsHostelStudent = false;
        }

        var linkedBeds = await _dbContext.HostelBeds
            .IgnoreQueryFilters()
            .Where(b => b.CurrentStudentId == id)
            .ToListAsync();
        foreach (var b in linkedBeds)
        {
            b.CurrentStudentId = null;
            b.Status = "Available";
        }

        // 2. Free Transport Allocation: set Status = "Discontinued" and unassign student
        if (student.TransportAllocationId.HasValue)
        {
            var alloc = await _dbContext.TransportAllocations.FindAsync(student.TransportAllocationId.Value);
            if (alloc != null)
            {
                alloc.Status = "Discontinued";
                alloc.EffectiveTo = DateTime.UtcNow;
            }
            student.TransportAllocationId = null;
            student.IsTransportStudent = false;
        }

        var linkedAllocations = await _dbContext.TransportAllocations
            .IgnoreQueryFilters()
            .Where(a => a.StudentId == id && a.Status == "Active")
            .ToListAsync();
        foreach (var a in linkedAllocations)
        {
            a.Status = "Discontinued";
            a.EffectiveTo = DateTime.UtcNow;
        }

        // 3. Deactivate User Login if student had a portal/app login account
        if (student.UserId.HasValue)
        {
            var user = await _dbContext.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Id == student.UserId.Value);
            if (user != null)
            {
                user.IsActive = false;
            }
        }

        // 4. Mark student as Soft-Deleted (Preserves FeeInvoices, FeePayments, Attendances, TestMarks, Outward Kit History for Audit)
        student.IsDeleted = true;
        student.IsActive = false;
        student.DeletedAt = DateTime.UtcNow;
        student.DeletedBy = _currentUser.UserId;
        student.LeavingDate = DateTime.UtcNow;
        student.BiometricUserId = null; // Release biometric hardware mapping for other students
        if (string.IsNullOrWhiteSpace(student.LeavingReason))
        {
            student.LeavingReason = "Admission Cancelled / Deleted";
        }

        await _dbContext.SaveChangesAsync();

        return NoContent();
    }

    [HttpPost]
    public async Task<ActionResult<StudentDto>> CreateStudent([FromBody] CreateStudentDto dto)
    {
        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<ActionResult<StudentDto>>(async () =>
        {
            using var transaction = await _dbContext.Database.BeginTransactionAsync();

            var tenantModules = await _dbContext.Tenants
                .AsNoTracking()
                .Where(t => t.Id == _currentUser.TenantId)
                .Select(t => new { t.HasSchoolModule, t.HasCoachingModule })
                .FirstOrDefaultAsync();
            bool hasCoachingSub = tenantModules?.HasCoachingModule ?? false;
            bool hasSchoolSub = tenantModules?.HasSchoolModule ?? true;

            bool effectiveIsCoaching = hasCoachingSub && dto.IsCoachingStudent;
            bool effectiveIsSchool = hasSchoolSub && (dto.IsSchoolStudent || !effectiveIsCoaching);
            Guid? effectiveBatchId = effectiveIsCoaching ? dto.BatchId : null;

            var batch = effectiveBatchId.HasValue ? await _dbContext.Batches.Include(b => b.Branch).FirstOrDefaultAsync(b => b.Id == effectiveBatchId.Value) : null;
            var targetBranchId = dto.BranchId ?? batch?.BranchId ?? _currentUser.BranchId;
            if (!targetBranchId.HasValue || targetBranchId.Value == Guid.Empty)
            {
                var mainBranch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.IsMainBranch);
                targetBranchId = mainBranch?.Id;
            }

            var targetClassId = dto.ClassId ?? batch?.ClassId;

            // Handle Admission / SR Number with case-insensitive uniqueness check
            string? admNo = !string.IsNullOrWhiteSpace(dto.AdmissionNumber) ? dto.AdmissionNumber.Trim() : null;
            if (string.IsNullOrWhiteSpace(admNo) && effectiveIsSchool)
            {
                var gen = await GenerateUniqueAdmissionNumberAsync(dto.JoiningDate ?? DateTime.UtcNow.AddMinutes(330));
                admNo = gen.AdmissionNumber;
            }

            if (!string.IsNullOrWhiteSpace(admNo))
            {
                var admLower = admNo.ToLowerInvariant();
                var dupHolder = await _dbContext.Students.IgnoreQueryFilters().AsNoTracking()
                    .Where(s => s.TenantId == _currentUser.TenantId && !s.IsDeleted && s.AdmissionNumber != null && s.AdmissionNumber.Trim().ToLower() == admLower)
                    .Select(s => new { s.StudentName, ClassName = s.Class != null ? s.Class.Name : null })
                    .FirstOrDefaultAsync();
                if (dupHolder != null)
                {
                    var clsInfo = !string.IsNullOrWhiteSpace(dupHolder.ClassName) ? $" ({dupHolder.ClassName})" : "";
                    return BadRequest(new { message = $"Admission / SR Number '{admNo}' is already assigned to '{dupHolder.StudentName}'{clsInfo}." });
                }
            }

            var student = new Student
            {
                TenantId = _currentUser.TenantId,
                BranchId = targetBranchId,
                BatchId = effectiveBatchId,
                ClassId = targetClassId,
                SectionId = dto.SectionId,
                RollNumber = !string.IsNullOrWhiteSpace(dto.RollNumber) ? dto.RollNumber : (dto.SchoolRollNumber ?? (effectiveIsCoaching ? dto.CoachingRollNumber : null) ?? "N/A"),
                SchoolRollNumber = dto.SchoolRollNumber,
                CoachingRollNumber = effectiveIsCoaching ? (!string.IsNullOrWhiteSpace(dto.CoachingRollNumber) ? dto.CoachingRollNumber : dto.RollNumber) : null,
                AdmissionNumber = admNo,
                IsSchoolStudent = effectiveIsSchool,
                IsCoachingStudent = effectiveIsCoaching,
                IsHostelStudent = dto.IsHostelStudent,
                HostelBedId = dto.IsHostelStudent ? dto.HostelBedId : null,
                IsLibraryMember = dto.IsLibraryMember,
                LibraryCardNumber = dto.IsLibraryMember ? dto.LibraryCardNumber : null,
                LibraryMembershipType = dto.IsLibraryMember ? dto.LibraryMembershipType : null,
                MaxLibraryBooks = dto.IsLibraryMember && dto.MaxLibraryBooks > 0 ? dto.MaxLibraryBooks : 2,
                MonthlyLibraryFee = dto.IsLibraryMember ? dto.MonthlyLibraryFee : 0,
                IsTransportStudent = dto.IsTransportStudent,
                StudentName = dto.StudentName,
                ParentName = dto.ParentName,
                ParentWhatsAppPhone = NormalizePhoneWithPrefix(dto.ParentWhatsAppPhone),
                MotherName = dto.MotherName,
                Gender = dto.Gender,
                DateOfBirth = dto.DateOfBirth,
                BloodGroup = dto.BloodGroup,
                Address = dto.Address?.Trim(),
                Country = dto.Country?.Trim().ToUpperInvariant(),
                State = dto.State?.Trim().ToUpperInvariant(),
                District = dto.District?.Trim().ToUpperInvariant(),
                Block = dto.Block?.Trim().ToUpperInvariant(),
                CityOrVillage = dto.CityOrVillage?.Trim().ToUpperInvariant(),
                PinCode = dto.PinCode?.Trim(),
                HouseStreet = dto.HouseStreet?.Trim().ToUpperInvariant(),
                AadhaarNumber = dto.AadhaarNumber,
                PenNumber = dto.PenNumber,
                ApaarId = dto.ApaarId,
                Category = dto.Category,
                Religion = dto.Religion,
                EmergencyContactName = dto.EmergencyContactName,
                EmergencyContactPhone = dto.EmergencyContactPhone,
                PreviousSchoolName = dto.PreviousSchoolName,
                PreviousBoard = dto.PreviousBoard,
                CustomFieldsJson = dto.CustomFieldsJson,
                JoiningDate = (effectiveIsCoaching && !effectiveIsSchool)
                    ? (dto.CoachingJoiningDate ?? dto.JoiningDate ?? DateTime.UtcNow)
                    : (dto.JoiningDate ?? DateTime.UtcNow),
                CoachingJoiningDate = effectiveIsCoaching ? (dto.CoachingJoiningDate ?? dto.JoiningDate ?? DateTime.UtcNow) : null,
                IsActive = true
            };

            _dbContext.Students.Add(student);
            await _dbContext.SaveChangesAsync();

            // Reserve bed if hostel student
            if (dto.IsHostelStudent && dto.HostelBedId.HasValue)
            {
                var bed = await _dbContext.HostelBeds.FindAsync(dto.HostelBedId.Value);
                if (bed != null)
                {
                    bed.Status = "Occupied";
                    bed.CurrentStudentId = student.Id;
                    _dbContext.HostelAllocations.Add(new HostelAllocation
                    {
                        TenantId = _currentUser.TenantId,
                        BranchId = targetBranchId,
                        StudentId = student.Id,
                        BedId = bed.Id,
                        AllocatedDate = DateTime.UtcNow,
                        MonthlyRent = bed.MonthlyRent,
                        IsMessIncluded = true,
                        Status = "Active"
                    });
                }
            }

            // Allocate transport if transport student
            if (dto.IsTransportStudent && dto.TransportRouteId.HasValue && dto.TransportRouteStopId.HasValue)
            {
                var route = await _dbContext.TransportRoutes.FindAsync(dto.TransportRouteId.Value);
                var stop = await _dbContext.TransportRouteStops.FindAsync(dto.TransportRouteStopId.Value);
                if (route != null && stop != null)
                {
                    var allocation = new TransportAllocation
                    {
                        TenantId = _currentUser.TenantId,
                        BranchId = targetBranchId,
                        MemberType = "Student",
                        StudentId = student.Id,
                        RouteId = route.Id,
                        RouteStopId = stop.Id,
                        VehicleId = route.VehicleId,
                        PickupDropType = !string.IsNullOrWhiteSpace(dto.TransportPickupDropType) ? dto.TransportPickupDropType : "Both",
                        MonthlyFare = dto.MonthlyTransportFare > 0 ? dto.MonthlyTransportFare : stop.MonthlyFare,
                        IsFreeAllocation = dto.MonthlyTransportFare == 0,
                        EffectiveFrom = student.JoiningDate,
                        Status = "Active",
                        Remarks = "Allocated during student admission"
                    };
                    _dbContext.TransportAllocations.Add(allocation);
                    await _dbContext.SaveChangesAsync();

                    student.TransportAllocationId = allocation.Id;
                    await _dbContext.SaveChangesAsync();
                }
            }

            // Save profile photo after we have the student Id
            student.ProfilePhoto = ImageStorageHelper.SaveBase64Image(dto.ProfilePhoto, "students", student.Id.ToString(), _env.ContentRootPath);
            await _dbContext.SaveChangesAsync();

            // ── Inventory Kit Issuance on Admission ──
            if (dto.IsIssueAdmissionKit && dto.AdmissionKitItems != null && dto.AdmissionKitItems.Any(i => i.Quantity > 0))
            {
                var issueNumber = $"OUT-{DateTime.UtcNow:yyyyMMddHHmmss}-{new Random().Next(100, 999)}";
                var outward = new InventoryOutward
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = targetBranchId,
                    IssueNumber = issueNumber,
                    IssueDate = DateTime.UtcNow,
                    IssueType = "StudentKitSale",
                    StudentId = student.Id,
                    IssuedToName = student.StudentName,
                    DepartmentOrClass = dto.ClassId.HasValue ? (await _dbContext.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dto.ClassId.Value))?.Name : (batch?.Name ?? "Admission"),
                    PaymentStatus = !string.IsNullOrWhiteSpace(dto.KitPaymentStatus) ? dto.KitPaymentStatus : "Paid",
                    PaymentMode = dto.KitPaymentMode ?? "Cash",
                    Remarks = $"Issued automatically during student admission ({student.AdmissionNumber ?? student.RollNumber})",
                    CreatedBy = _currentUser.UserId,
                    CreatedAt = DateTime.UtcNow
                };

                decimal totalKitAmount = 0;
                foreach (var kitRow in dto.AdmissionKitItems)
                {
                    if (kitRow.Quantity <= 0) continue;
                    var invItem = await _dbContext.InventoryItems.FindAsync(kitRow.ItemId);
                    if (invItem == null) continue;

                    var unitPrice = kitRow.UnitPrice > 0 ? kitRow.UnitPrice : invItem.SellingPrice;
                    var lineTotal = kitRow.Quantity * unitPrice;
                    totalKitAmount += lineTotal;

                    // Deduct stock in store
                    invItem.CurrentStock = Math.Max(0, invItem.CurrentStock - kitRow.Quantity);
                    invItem.UpdatedAt = DateTime.UtcNow;

                    outward.Items.Add(new InventoryOutwardItem
                    {
                        Id = Guid.NewGuid(),
                        TenantId = _currentUser.TenantId,
                        BranchId = outward.BranchId,
                        OutwardId = outward.Id,
                        ItemId = invItem.Id,
                        Quantity = kitRow.Quantity,
                        UnitPrice = unitPrice,
                        TotalAmount = lineTotal,
                        Remarks = "Admission Kit Item"
                    });
                }

                outward.TotalAmount = totalKitAmount;
                _dbContext.InventoryOutwards.Add(outward);

                // If marked as 'AddedToFeeBill', physical kit is issued from store inventory
                // and charges will be automatically bundled into the student's tuition fee invoice (no separate inventory invoice).
                if (dto.KitPaymentStatus == "AddedToFeeBill")
                {
                    outward.PaymentStatus = "AddedToFeeBill";
                    outward.Remarks = string.IsNullOrEmpty(outward.Remarks)
                        ? "Admission Kit - Pending bundling in student fee invoice"
                        : $"{outward.Remarks} (Pending bundling in student fee invoice)";
                }

                await _dbContext.SaveChangesAsync();
            }

            // ── Sibling & Family Linkage chosen on Admission (School + Coaching) ──
            await UpsertSiblingLinkFromFormAsync(student, dto);
            await _dbContext.SaveChangesAsync();

            // ── Dynamic Admission Offer / Early Bird Discount Materialization (Opt-In Only) ──
            if (dto.AdmissionOffer != null && !string.Equals(dto.AdmissionOffer.SelectionType, "None", StringComparison.OrdinalIgnoreCase))
            {
                var applyError = await ApplyAdmissionOfferOnCreateAsync(student, targetBranchId, effectiveIsSchool, effectiveIsCoaching, dto.AdmissionOffer);
                if (applyError != null)
                {
                    return BadRequest(new { message = applyError });
                }
                await _dbContext.SaveChangesAsync();
            }

            await transaction.CommitAsync();

            var branchName = student.BranchId.HasValue
                ? (await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == student.BranchId))?.Name
                : null;

            var className = student.ClassId.HasValue
                ? (await _dbContext.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == student.ClassId))?.Name
                : null;

            var sectionName = student.SectionId.HasValue
                ? (await _dbContext.SchoolSections.AsNoTracking().FirstOrDefaultAsync(sec => sec.Id == student.SectionId))?.Name
                : null;

            TransportAllocation? transAlloc = null;
            if (student.TransportAllocationId.HasValue)
            {
                transAlloc = await _dbContext.TransportAllocations.AsNoTracking()
                    .Include(a => a.Route)
                    .Include(a => a.Stop)
                    .Include(a => a.Vehicle)
                    .FirstOrDefaultAsync(a => a.Id == student.TransportAllocationId.Value);
            }

            return Ok(new StudentDto(
                student.Id,
                student.BatchId,
                batch?.Name ?? "",
                student.RollNumber,
                student.StudentName,
                student.ParentName,
                student.ParentWhatsAppPhone,
                student.IsActive,
                student.JoiningDate,
                student.Address,
                student.ProfilePhoto,
                student.BranchId,
                branchName,
                student.ClassId,
                className,
                student.SectionId,
                sectionName,
                student.AdmissionNumber,
                student.SchoolRollNumber,
                student.CoachingRollNumber,
                student.IsSchoolStudent,
                student.IsCoachingStudent,
                student.MotherName,
                student.Gender,
                student.DateOfBirth,
                student.BloodGroup,
                student.IsHostelStudent,
                student.HostelBedId,
                null,
                null,
                null,
                null,
                student.LeavingDate,
                student.LeavingReason,
                student.TCNumber,
                student.IsLibraryMember,
                student.LibraryCardNumber,
                student.LibraryMembershipType,
                student.MaxLibraryBooks,
                student.MonthlyLibraryFee,
                student.IsTransportStudent,
                student.TransportAllocationId,
                transAlloc?.Route?.RouteName,
                transAlloc?.Stop?.StopName,
                transAlloc?.Vehicle?.VehicleNumber,
                transAlloc?.MonthlyFare ?? 0,
                null,
                null,
                null,
                student.AadhaarNumber,
                student.PenNumber,
                student.ApaarId,
                student.Category,
                student.Religion,
                student.EmergencyContactName,
                student.EmergencyContactPhone,
                student.PreviousSchoolName,
                student.PreviousBoard,
                student.CoachingJoiningDate,
                null,
                null,
                false,
                null,
                null,
                false,
                false,
                null,
                transAlloc?.RouteId,
                transAlloc?.RouteStopId,
                transAlloc?.PickupDropType,
                student.CustomFieldsJson
            ));
        });
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<StudentDto>> UpdateStudent(Guid id, [FromBody] CreateStudentDto dto)
    {
        try
        {
            var student = await _dbContext.Students.FindAsync(id);
            if (student == null) return NotFound(new { message = "Student not found" });

            var batch = dto.BatchId.HasValue ? await _dbContext.Batches.FindAsync(dto.BatchId.Value) : null;
            if (dto.BranchId.HasValue && dto.BranchId.Value != Guid.Empty)
            {
                student.BranchId = dto.BranchId.Value;
            }
            else if (batch?.BranchId.HasValue == true)
            {
                student.BranchId = batch.BranchId;
            }
            else if (!student.BranchId.HasValue && _currentUser.BranchId.HasValue)
            {
                student.BranchId = _currentUser.BranchId;
            }

            var tenantModules = await _dbContext.Tenants
                .AsNoTracking()
                .Where(t => t.Id == _currentUser.TenantId)
                .Select(t => new { t.HasSchoolModule, t.HasCoachingModule })
                .FirstOrDefaultAsync();
            bool hasCoachingSub = tenantModules?.HasCoachingModule ?? false;
            bool hasSchoolSub = tenantModules?.HasSchoolModule ?? true;

            bool effectiveIsCoaching = hasCoachingSub && dto.IsCoachingStudent;
            bool effectiveIsSchool = hasSchoolSub && (dto.IsSchoolStudent || !effectiveIsCoaching);
            Guid? effectiveBatchId = effectiveIsCoaching ? dto.BatchId : null;

            student.BatchId = effectiveBatchId;
            student.ClassId = dto.ClassId ?? batch?.ClassId;
            student.SectionId = dto.SectionId;
            student.IsSchoolStudent = effectiveIsSchool;
            student.IsCoachingStudent = effectiveIsCoaching;
            student.RollNumber = !string.IsNullOrWhiteSpace(dto.RollNumber) 
                ? dto.RollNumber.Trim() 
                : (dto.SchoolRollNumber?.Trim() ?? (effectiveIsCoaching ? dto.CoachingRollNumber?.Trim() : null) ?? student.RollNumber ?? "N/A");
            student.SchoolRollNumber = dto.SchoolRollNumber?.Trim();
            student.CoachingRollNumber = effectiveIsCoaching ? dto.CoachingRollNumber?.Trim() : null;

            var updateAdmNo = !string.IsNullOrWhiteSpace(dto.AdmissionNumber) ? dto.AdmissionNumber.Trim() : null;
            if (!string.IsNullOrWhiteSpace(updateAdmNo))
            {
                var updateAdmLower = updateAdmNo.ToLowerInvariant();
                var dupHolder = await _dbContext.Students.IgnoreQueryFilters().AsNoTracking()
                    .Where(s => s.TenantId == _currentUser.TenantId && s.Id != id && !s.IsDeleted && s.AdmissionNumber != null && s.AdmissionNumber.Trim().ToLower() == updateAdmLower)
                    .Select(s => new { s.StudentName, ClassName = s.Class != null ? s.Class.Name : null })
                    .FirstOrDefaultAsync();
                if (dupHolder != null)
                {
                    var clsInfo = !string.IsNullOrWhiteSpace(dupHolder.ClassName) ? $" ({dupHolder.ClassName})" : "";
                    return BadRequest(new { message = $"Admission / SR Number '{updateAdmNo}' is already assigned to '{dupHolder.StudentName}'{clsInfo}." });
                }
            }
            student.AdmissionNumber = updateAdmNo;
            if (dto.JoiningDate.HasValue)
            {
                student.JoiningDate = dto.JoiningDate.Value;
            }
            if (effectiveIsCoaching)
            {
                if (dto.CoachingJoiningDate.HasValue)
                {
                    student.CoachingJoiningDate = dto.CoachingJoiningDate.Value;
                }
                else if (dto.JoiningDate.HasValue)
                {
                    student.CoachingJoiningDate = dto.JoiningDate.Value;
                }

                if (!effectiveIsSchool && student.CoachingJoiningDate.HasValue)
                {
                    student.JoiningDate = student.CoachingJoiningDate.Value;
                }
            }
            else
            {
                student.CoachingJoiningDate = null;
            }
            // Hostel Bed Allocation / Reallocation / Deallocation
            if (student.IsHostelStudent != dto.IsHostelStudent || student.HostelBedId != dto.HostelBedId)
            {
                if (student.HostelBedId.HasValue && (!dto.IsHostelStudent || student.HostelBedId != dto.HostelBedId))
                {
                    var oldBed = await _dbContext.HostelBeds.FindAsync(student.HostelBedId.Value);
                    if (oldBed != null && oldBed.CurrentStudentId == student.Id)
                    {
                        oldBed.Status = "Available";
                        oldBed.CurrentStudentId = null;
                    }
                    var activeAlloc = await _dbContext.HostelAllocations
                        .FirstOrDefaultAsync(a => a.StudentId == student.Id && a.Status == "Active");
                    if (activeAlloc != null)
                    {
                        activeAlloc.Status = "Vacated";
                        activeAlloc.VacatedDate = DateTime.UtcNow;
                    }
                }

                if (dto.IsHostelStudent && dto.HostelBedId.HasValue && student.HostelBedId != dto.HostelBedId)
                {
                    var newBed = await _dbContext.HostelBeds.FindAsync(dto.HostelBedId.Value);
                    if (newBed != null)
                    {
                        newBed.Status = "Occupied";
                        newBed.CurrentStudentId = student.Id;
                        _dbContext.HostelAllocations.Add(new HostelAllocation
                        {
                            TenantId = _currentUser.TenantId,
                            BranchId = student.BranchId,
                            StudentId = student.Id,
                            BedId = newBed.Id,
                            AllocatedDate = DateTime.UtcNow,
                            MonthlyRent = newBed.MonthlyRent,
                            IsMessIncluded = true,
                            Status = "Active"
                        });
                    }
                }
            }

            student.IsHostelStudent = dto.IsHostelStudent;
            student.HostelBedId = dto.IsHostelStudent ? dto.HostelBedId : null;

            // Transport Allocation / Reallocation / Deallocation
            if (student.IsTransportStudent != dto.IsTransportStudent ||
                (dto.IsTransportStudent && (dto.TransportRouteId.HasValue || dto.TransportRouteStopId.HasValue)))
            {
                var activeAlloc = await _dbContext.TransportAllocations
                    .FirstOrDefaultAsync(a => a.StudentId == student.Id && a.Status == "Active");

                if (!dto.IsTransportStudent)
                {
                    if (activeAlloc != null)
                    {
                        activeAlloc.Status = "Discontinued";
                        activeAlloc.EffectiveTo = DateTime.UtcNow;
                    }
                    student.IsTransportStudent = false;
                    student.TransportAllocationId = null;
                }
                else if (dto.TransportRouteId.HasValue && dto.TransportRouteStopId.HasValue)
                {
                    var route = await _dbContext.TransportRoutes.FindAsync(dto.TransportRouteId.Value);
                    var stop = await _dbContext.TransportRouteStops.FindAsync(dto.TransportRouteStopId.Value);
                    if (route != null && stop != null)
                    {
                        if (activeAlloc != null)
                        {
                            activeAlloc.RouteId = route.Id;
                            activeAlloc.RouteStopId = stop.Id;
                            activeAlloc.VehicleId = route.VehicleId;
                            activeAlloc.PickupDropType = !string.IsNullOrWhiteSpace(dto.TransportPickupDropType) ? dto.TransportPickupDropType : "Both";
                            activeAlloc.MonthlyFare = dto.MonthlyTransportFare > 0 ? dto.MonthlyTransportFare : stop.MonthlyFare;
                            activeAlloc.IsFreeAllocation = dto.MonthlyTransportFare == 0;
                            student.TransportAllocationId = activeAlloc.Id;
                        }
                        else
                        {
                            var allocation = new TransportAllocation
                            {
                                TenantId = _currentUser.TenantId,
                                BranchId = student.BranchId,
                                MemberType = "Student",
                                StudentId = student.Id,
                                RouteId = route.Id,
                                RouteStopId = stop.Id,
                                VehicleId = route.VehicleId,
                                PickupDropType = !string.IsNullOrWhiteSpace(dto.TransportPickupDropType) ? dto.TransportPickupDropType : "Both",
                                MonthlyFare = dto.MonthlyTransportFare > 0 ? dto.MonthlyTransportFare : stop.MonthlyFare,
                                IsFreeAllocation = dto.MonthlyTransportFare == 0,
                                EffectiveFrom = student.JoiningDate,
                                Status = "Active",
                                Remarks = "Allocated during student update"
                            };
                            _dbContext.TransportAllocations.Add(allocation);
                            await _dbContext.SaveChangesAsync();
                            student.TransportAllocationId = allocation.Id;
                        }
                        student.IsTransportStudent = true;
                    }
                }
                else
                {
                    student.IsTransportStudent = dto.IsTransportStudent;
                }
            }

            student.IsLibraryMember = dto.IsLibraryMember;
            student.LibraryCardNumber = dto.IsLibraryMember ? dto.LibraryCardNumber : null;
            student.LibraryMembershipType = dto.IsLibraryMember ? dto.LibraryMembershipType : null;
            student.MaxLibraryBooks = dto.IsLibraryMember && dto.MaxLibraryBooks > 0 ? dto.MaxLibraryBooks : 2;
            student.MonthlyLibraryFee = dto.IsLibraryMember ? dto.MonthlyLibraryFee : 0;
            if (!string.IsNullOrWhiteSpace(dto.StudentName)) student.StudentName = dto.StudentName.Trim();
            if (!string.IsNullOrWhiteSpace(dto.ParentName)) student.ParentName = dto.ParentName.Trim();
            student.ParentWhatsAppPhone = NormalizePhoneWithPrefix(dto.ParentWhatsAppPhone) ?? string.Empty;
            student.MotherName = dto.MotherName?.Trim();
            student.Gender = dto.Gender ?? "Male";
            student.DateOfBirth = dto.DateOfBirth;
            student.BloodGroup = dto.BloodGroup?.Trim();
            student.Address = dto.Address?.Trim();
            student.Country = dto.Country?.Trim().ToUpperInvariant();
            student.State = dto.State?.Trim().ToUpperInvariant();
            student.District = dto.District?.Trim().ToUpperInvariant();
            student.Block = dto.Block?.Trim().ToUpperInvariant();
            student.CityOrVillage = dto.CityOrVillage?.Trim().ToUpperInvariant();
            student.PinCode = dto.PinCode?.Trim();
            student.HouseStreet = dto.HouseStreet?.Trim().ToUpperInvariant();
            student.AadhaarNumber = dto.AadhaarNumber?.Trim();
            student.PenNumber = dto.PenNumber?.Trim();
            student.ApaarId = dto.ApaarId?.Trim();
            student.Category = dto.Category ?? "General";
            student.Religion = dto.Religion;
            student.EmergencyContactName = dto.EmergencyContactName?.Trim();
            student.EmergencyContactPhone = dto.EmergencyContactPhone?.Trim();
            student.PreviousSchoolName = dto.PreviousSchoolName?.Trim();
            student.PreviousBoard = dto.PreviousBoard;
            if (dto.CustomFieldsJson != null)
            {
                student.CustomFieldsJson = dto.CustomFieldsJson;
            }
            student.ProfilePhoto = ImageStorageHelper.SaveBase64Image(dto.ProfilePhoto, "students", student.Id.ToString(), _env.ContentRootPath)
                ?? student.ProfilePhoto;

            if (student.UserId.HasValue)
            {
                var linkedUser = await _dbContext.Users.FirstOrDefaultAsync(u => u.Id == student.UserId.Value);
                if (linkedUser != null)
                {
                    linkedUser.ProfilePhoto = student.ProfilePhoto;
                }
            }

            // ── Inventory Kit Issuance if items issued on Edit ──
            if (dto.IsIssueAdmissionKit && dto.AdmissionKitItems != null && dto.AdmissionKitItems.Any(i => i.Quantity > 0))
            {
                var issueNumber = $"OUT-{DateTime.UtcNow:yyyyMMddHHmmss}-{new Random().Next(100, 999)}";
                var outward = new InventoryOutward
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = student.BranchId,
                    IssueNumber = issueNumber,
                    IssueDate = DateTime.UtcNow,
                    IssueType = "StudentKitSale",
                    StudentId = student.Id,
                    IssuedToName = student.StudentName,
                    DepartmentOrClass = student.ClassId.HasValue ? (await _dbContext.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == student.ClassId.Value))?.Name : "Admission",
                    PaymentStatus = !string.IsNullOrWhiteSpace(dto.KitPaymentStatus) ? dto.KitPaymentStatus : "Paid",
                    PaymentMode = dto.KitPaymentMode ?? "Cash",
                    Remarks = $"Issued during student edit ({student.AdmissionNumber ?? student.RollNumber})",
                    CreatedBy = _currentUser.UserId,
                    CreatedAt = DateTime.UtcNow
                };

                decimal totalKitAmount = 0;
                foreach (var kitRow in dto.AdmissionKitItems)
                {
                    if (kitRow.Quantity <= 0) continue;
                    var invItem = await _dbContext.InventoryItems.FindAsync(kitRow.ItemId);
                    if (invItem == null) continue;

                    var unitPrice = kitRow.UnitPrice > 0 ? kitRow.UnitPrice : invItem.SellingPrice;
                    var lineTotal = kitRow.Quantity * unitPrice;
                    totalKitAmount += lineTotal;

                    invItem.CurrentStock = Math.Max(0, invItem.CurrentStock - kitRow.Quantity);
                    invItem.UpdatedAt = DateTime.UtcNow;

                    outward.Items.Add(new InventoryOutwardItem
                    {
                        Id = Guid.NewGuid(),
                        TenantId = _currentUser.TenantId,
                        BranchId = outward.BranchId,
                        OutwardId = outward.Id,
                        ItemId = invItem.Id,
                        Quantity = kitRow.Quantity,
                        UnitPrice = unitPrice,
                        TotalAmount = lineTotal,
                        Remarks = "Kit Item issued on profile edit"
                    });
                }

                outward.TotalAmount = totalKitAmount;
                _dbContext.InventoryOutwards.Add(outward);

                if (dto.KitPaymentStatus == "AddedToFeeBill")
                {
                    outward.PaymentStatus = "AddedToFeeBill";
                    outward.Remarks = string.IsNullOrEmpty(outward.Remarks)
                        ? "Admission Kit - Pending bundling in student fee invoice"
                        : $"{outward.Remarks} (Pending bundling in student fee invoice)";
                }
            }

            // ── Sibling & Family Linkage chosen on Edit ──
            await UpsertSiblingLinkFromFormAsync(student, dto, isUpdate: true);

            await _dbContext.SaveChangesAsync();

            var branchName = student.BranchId.HasValue
                ? (await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == student.BranchId))?.Name
                : null;

            var className = student.ClassId.HasValue
                ? (await _dbContext.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == student.ClassId))?.Name
                : null;

            var sectionName = student.SectionId.HasValue
                ? (await _dbContext.SchoolSections.AsNoTracking().FirstOrDefaultAsync(sec => sec.Id == student.SectionId))?.Name
                : null;

            string? hostelName = null;
            string? roomNum = null;
            string? bedCode = null;
            Guid? hostelId = null;
            if (student.HostelBedId.HasValue)
            {
                var bedInfo = await _dbContext.HostelBeds
                    .Include(b => b.Room).ThenInclude(r => r.Hostel)
                    .AsNoTracking()
                    .FirstOrDefaultAsync(b => b.Id == student.HostelBedId.Value);
                if (bedInfo != null)
                {
                    bedCode = bedInfo.BedCode;
                    roomNum = bedInfo.Room?.RoomNumber;
                    hostelName = bedInfo.Room?.Hostel?.Name;
                    hostelId = bedInfo.Room?.HostelId;
                }
            }

            TransportAllocation? transAlloc = null;
            if (student.TransportAllocationId.HasValue)
            {
                transAlloc = await _dbContext.TransportAllocations.AsNoTracking()
                    .Include(a => a.Route)
                    .Include(a => a.Stop)
                    .Include(a => a.Vehicle)
                    .FirstOrDefaultAsync(a => a.Id == student.TransportAllocationId.Value);
            }

            return Ok(new StudentDto(
                student.Id,
                student.BatchId,
                batch?.Name ?? "",
                student.RollNumber,
                student.StudentName,
                student.ParentName,
                student.ParentWhatsAppPhone,
                student.IsActive,
                student.JoiningDate,
                student.Address,
                student.ProfilePhoto,
                student.BranchId,
                branchName,
                student.ClassId,
                className,
                student.SectionId,
                sectionName,
                student.AdmissionNumber,
                student.SchoolRollNumber,
                student.CoachingRollNumber,
                student.IsSchoolStudent,
                student.IsCoachingStudent,
                student.MotherName,
                student.Gender,
                student.DateOfBirth,
                student.BloodGroup,
                student.IsHostelStudent,
                student.HostelBedId,
                hostelName,
                roomNum,
                bedCode,
                hostelId,
                student.LeavingDate,
                student.LeavingReason,
                student.TCNumber,
                student.IsLibraryMember,
                student.LibraryCardNumber,
                student.LibraryMembershipType,
                student.MaxLibraryBooks,
                student.MonthlyLibraryFee,
                student.IsTransportStudent,
                student.TransportAllocationId,
                transAlloc?.Route?.RouteName,
                transAlloc?.Stop?.StopName,
                transAlloc?.Vehicle?.VehicleNumber,
                transAlloc?.MonthlyFare ?? 0,
                null,
                null,
                null,
                student.AadhaarNumber,
                student.PenNumber,
                student.ApaarId,
                student.Category,
                student.Religion,
                student.EmergencyContactName,
                student.EmergencyContactPhone,
                student.PreviousSchoolName,
                student.PreviousBoard,
                student.CoachingJoiningDate,
                null,
                null,
                false,
                null,
                null,
                false,
                false,
                null,
                transAlloc?.RouteId,
                transAlloc?.RouteStopId,
                transAlloc?.PickupDropType,
                student.CustomFieldsJson
            ));
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.InnerException?.Message ?? ex.Message });
        }
    }

    [HttpGet("{id}/clearance-status")]
    public async Task<ActionResult<StudentLeavingClearanceDto>> GetClearanceStatus(Guid id)
    {
        var student = await _dbContext.Students
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == id);

        if (student == null) return NotFound(new { message = "Student not found" });

        // 1. Fee Invoices pending
        var unpaidInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.StudentId == id && i.Status != InvoiceStatus.Paid && i.Status != InvoiceStatus.Cancelled)
            .ToListAsync();

        var pendingFees = unpaidInvoices.Sum(i => i.TotalAmount - i.PaidAmount);

        // 2. Hostel allocation
        var activeAlloc = await _dbContext.HostelAllocations
            .AsNoTracking()
            .Include(a => a.Bed)
                .ThenInclude(b => b!.Room)
                    .ThenInclude(r => r!.Hostel)
            .Where(a => a.StudentId == id && a.Status == "Active")
            .FirstOrDefaultAsync();

        bool hasHostelBed = student.IsHostelStudent || student.HostelBedId.HasValue || activeAlloc != null;
        Guid? bedId = student.HostelBedId ?? activeAlloc?.BedId;
        Guid? allocId = activeAlloc?.Id;
        string? hostelName = activeAlloc?.Bed?.Room?.Hostel?.Name;
        string? roomNum = activeAlloc?.Bed?.Room?.RoomNumber;
        string? bedCode = activeAlloc?.Bed?.BedCode;

        // 3. Library circulations
        var issuedBooksCount = await _dbContext.LibraryCirculations
            .AsNoTracking()
            .CountAsync(c => c.StudentId == id && (c.Status == "Issued" || c.Status == "Overdue"));

        var pendingLibFines = await _dbContext.LibraryCirculations
            .AsNoTracking()
            .Where(c => c.StudentId == id && c.FineStatus == "Pending")
            .SumAsync(c => c.FineAmount);

        // 4. Transport allocation
        var activeTransportAlloc = await _dbContext.TransportAllocations
            .AsNoTracking()
            .Include(a => a.Route)
            .Include(a => a.Stop)
            .FirstOrDefaultAsync(a => a.StudentId == id && a.Status == "Active");

        return Ok(new StudentLeavingClearanceDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.IsActive,
            pendingFees,
            unpaidInvoices.Count,
            hasHostelBed,
            bedId,
            allocId,
            hostelName,
            roomNum,
            bedCode,
            issuedBooksCount,
            pendingLibFines,
            student.TCNumber,
            student.LeavingDate,
            student.LeavingReason,
            student.IsTransportStudent || activeTransportAlloc != null,
            activeTransportAlloc?.Id,
            activeTransportAlloc?.Route?.RouteName,
            activeTransportAlloc?.Stop?.StopName
        ));
    }

    [HttpPost("{id}/mark-left")]
    public async Task<ActionResult<MarkStudentLeftResultDto>> MarkStudentLeft(Guid id, [FromBody] MarkStudentLeftDto dto)
    {
        var student = await _dbContext.Students
            .Include(s => s.HostelAllocations)
            .FirstOrDefaultAsync(s => s.Id == id);

        if (student == null) return NotFound(new { message = "Student not found" });

        student.IsActive = false;
        student.LeavingDate = dto.LeavingDate != default ? dto.LeavingDate : DateTime.UtcNow;
        student.LeavingReason = !string.IsNullOrWhiteSpace(dto.Remarks)
            ? $"{dto.LeavingReason} - {dto.Remarks}"
            : dto.LeavingReason;

        // Generate TC number if not already present or provided
        if (!string.IsNullOrWhiteSpace(dto.CustomTCNumber))
        {
            student.TCNumber = dto.CustomTCNumber.Trim();
        }
        else if (string.IsNullOrWhiteSpace(student.TCNumber))
        {
            var year = DateTime.UtcNow.Year;
            var isPassedOut = !string.IsNullOrWhiteSpace(dto.LeavingReason) && 
                (dto.LeavingReason.Contains("Passed Out", StringComparison.OrdinalIgnoreCase) || 
                 dto.LeavingReason.Contains("Completed", StringComparison.OrdinalIgnoreCase));
            var prefix = isPassedOut ? $"SLC-{year}" : $"TC-{year}";
            var countThisYear = await _dbContext.Students
                .IgnoreQueryFilters()
                .CountAsync(s => s.TenantId == _currentUser.TenantId && s.TCNumber != null && s.TCNumber.StartsWith(prefix));
            student.TCNumber = $"{prefix}-{(countThisYear + 1):D4}";
        }

        // Handle hostel bed deallocation
        bool hostelVacated = false;
        if (dto.VacateHostelBed)
        {
            if (student.HostelBedId.HasValue)
            {
                var bed = await _dbContext.HostelBeds.FindAsync(student.HostelBedId.Value);
                if (bed != null)
                {
                    bed.CurrentStudentId = null;
                    bed.Status = "Available";
                }
                student.HostelBedId = null;
                student.IsHostelStudent = false;
                hostelVacated = true;
            }

            var linkedBeds = await _dbContext.HostelBeds
                .Where(b => b.CurrentStudentId == id)
                .ToListAsync();
            foreach (var b in linkedBeds)
            {
                b.CurrentStudentId = null;
                b.Status = "Available";
                hostelVacated = true;
            }

            var activeAllocations = await _dbContext.HostelAllocations
                .Where(a => a.StudentId == id && a.Status == "Active")
                .ToListAsync();

            foreach (var alloc in activeAllocations)
            {
                alloc.Status = "Vacated";
                alloc.VacatedDate = dto.LeavingDate != default ? dto.LeavingDate : DateTime.UtcNow;
                alloc.Remarks = (alloc.Remarks ?? "") + $" | Left School: {dto.LeavingReason}";
                hostelVacated = true;
            }
        }

        // Handle transport seat release
        bool transportReleased = false;
        if (dto.ReleaseTransportSeat && student.IsTransportStudent)
        {
            var activeTransAlloc = await _dbContext.TransportAllocations
                .FirstOrDefaultAsync(a => a.StudentId == id && a.Status == "Active");
            if (activeTransAlloc != null)
            {
                activeTransAlloc.Status = "Discontinued";
                activeTransAlloc.EffectiveTo = dto.LeavingDate != default ? dto.LeavingDate : DateTime.UtcNow;
                activeTransAlloc.Remarks = (activeTransAlloc.Remarks ?? "") + $" | Left School: {dto.LeavingReason}";
                student.IsTransportStudent = false;
                student.TransportAllocationId = null;
                transportReleased = true;
            }
        }

        await _dbContext.SaveChangesAsync();

        var unpaidInvoices = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(i => i.StudentId == id && i.Status != InvoiceStatus.Paid && i.Status != InvoiceStatus.Cancelled)
            .ToListAsync();
        var pendingFeesRemaining = unpaidInvoices.Sum(i => i.TotalAmount - i.PaidAmount);

        return Ok(new MarkStudentLeftResultDto(
            true,
            $"Student marked as left successfully. TC Number: {student.TCNumber}",
            student.TCNumber,
            student.LeavingDate.Value,
            student.LeavingReason,
            pendingFeesRemaining,
            hostelVacated,
            transportReleased
        ));
    }

    [HttpPost("{id}/re-admit")]
    public async Task<IActionResult> ReAdmitStudent(Guid id, [FromBody] ReAdmitStudentDto dto)
    {
        var student = await _dbContext.Students
            .Include(s => s.Class)
            .FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found" });

        // Check if student was marked as Passed Out / Graduated (Point 1 rule)
        if (!string.IsNullOrWhiteSpace(student.LeavingReason) && 
            (student.LeavingReason.Contains("Passed Out", StringComparison.OrdinalIgnoreCase) || 
             student.LeavingReason.Contains("Completed", StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { 
                message = "Graduated / Passed-Out students cannot be re-admitted to the same class. Please register a fresh admission for the next class/stream." 
            });
        }

        student.IsActive = true;
        student.JoiningDate = dto.ReAdmissionDate != default ? dto.ReAdmissionDate : DateTime.UtcNow;

        if (dto.ClassId.HasValue) student.ClassId = dto.ClassId.Value;
        if (dto.SectionId.HasValue) student.SectionId = dto.SectionId.Value;
        if (dto.BatchId.HasValue) student.BatchId = dto.BatchId.Value;
        if (!string.IsNullOrWhiteSpace(dto.NewRollNumber))
        {
            student.RollNumber = dto.NewRollNumber.Trim();
            if (student.IsSchoolStudent) student.SchoolRollNumber = dto.NewRollNumber.Trim();
        }

        if (dto.ResetTC)
        {
            student.TCNumber = null;
            student.LeavingDate = null;
            student.LeavingReason = null;
        }

        // Optional Re-Admission Fee invoice generation
        if (dto.ReAdmissionFee > 0)
        {
            var invoiceNumber = $"INV-READMIT-{DateTime.UtcNow:yyyyMMdd}-{new Random().Next(100, 999)}";
            var invoice = new FeeInvoice
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = student.BranchId ?? _currentUser.BranchId,
                StudentId = student.Id,
                ClassId = student.ClassId,
                ClassName = student.Class?.Name,
                SectionId = student.SectionId,
                SectionName = student.Section?.Name,
                InvoiceNumber = invoiceNumber,
                Title = "Re-Admission Fee",
                InvoiceCategory = student.IsSchoolStudent ? "School" : "Coaching",
                TotalAmount = dto.ReAdmissionFee,
                PaidAmount = 0,
                DueDate = DateTime.UtcNow.AddDays(7),
                Status = InvoiceStatus.Pending,
                CreatedAt = DateTime.UtcNow
            };

            invoice.Items.Add(new FeeInvoiceItem
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                InvoiceId = invoice.Id,
                HeadName = "Re-Admission Fee",
                Amount = dto.ReAdmissionFee,
                PaidAmount = 0,
                CreatedAt = DateTime.UtcNow
            });

            _dbContext.FeeInvoices.Add(invoice);
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Student '{student.StudentName}' successfully re-admitted and restored to active enrollment." });
    }

    [HttpPost("{id}/suspend")]
    public async Task<IActionResult> SuspendStudent(Guid id, [FromBody] SuspendStudentDto dto)
    {
        var student = await _dbContext.Students
            .FirstOrDefaultAsync(s => s.Id == id && !s.IsDeleted);
        if (student == null) return NotFound(new { message = "Student not found" });

        if (!student.IsActive)
        {
            return BadRequest(new { message = "Cannot suspend a student who is already marked Left / TC Issued. Please Re-Admit first if needed." });
        }

        if (string.IsNullOrWhiteSpace(dto.SuspensionReason))
        {
            return BadRequest(new { message = "Please select a suspension reason." });
        }

        var fromDate = dto.SuspendedFromDate != default ? dto.SuspendedFromDate : DateTime.UtcNow;
        if (dto.SuspendedUntilDate.HasValue && dto.SuspendedUntilDate.Value.Date < fromDate.Date)
        {
            return BadRequest(new { message = "Suspension end date cannot be earlier than start date." });
        }

        student.IsSuspended = true;
        student.SuspendedFromDate = DateTime.SpecifyKind(fromDate, DateTimeKind.Utc);
        student.SuspendedUntilDate = dto.SuspendedUntilDate.HasValue
            ? DateTime.SpecifyKind(dto.SuspendedUntilDate.Value, DateTimeKind.Utc)
            : null;
        student.SuspensionReason = dto.SuspensionReason.Trim();
        student.SuspensionRemarks = string.IsNullOrWhiteSpace(dto.SuspensionRemarks) ? null : dto.SuspensionRemarks.Trim();
        student.PauseFeesDuringSuspension = dto.PauseFeesDuringSuspension;
        student.SuspendedByUserId = _currentUser.UserId;
        student.ResumedAt = null;

        await _dbContext.SaveChangesAsync();
        return Ok(new
        {
            message = $"Student '{student.StudentName}' marked temporarily Suspended ({student.SuspensionReason}).",
            isSuspended = student.IsSuspended,
            suspensionReason = student.SuspensionReason,
            suspendedFromDate = student.SuspendedFromDate,
            suspendedUntilDate = student.SuspendedUntilDate
        });
    }

    [HttpPost("{id}/resume")]
    public async Task<IActionResult> ResumeStudent(Guid id, [FromBody] ResumeStudentDto? dto = null)
    {
        var student = await _dbContext.Students
            .FirstOrDefaultAsync(s => s.Id == id && !s.IsDeleted);
        if (student == null) return NotFound(new { message = "Student not found" });

        if (!student.IsActive)
        {
            return BadRequest(new { message = "This student is marked Left / TC Issued. Use Re-Admit Student instead." });
        }

        student.IsSuspended = false;
        student.ResumedAt = DateTime.UtcNow;
        student.PauseFeesDuringSuspension = false;
        if (!string.IsNullOrWhiteSpace(dto?.Remarks))
        {
            student.SuspensionRemarks = string.IsNullOrWhiteSpace(student.SuspensionRemarks)
                ? $"Resumed: {dto.Remarks.Trim()}"
                : $"{student.SuspensionRemarks} | Resumed: {dto.Remarks.Trim()}";
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new
        {
            message = $"Student '{student.StudentName}' suspension lifted and restored to Active status.",
            isSuspended = false,
            resumedAt = student.ResumedAt
        });
    }

    [HttpPost("{id}/exam-fee-override")]
    [SkipMenuPermission]
    public async Task<IActionResult> GrantExamFeeOverride(Guid id, [FromBody] GrantExamFeeOverrideDto? dto = null)
    {
        var permService = HttpContext.RequestServices.GetService<IMenuPermissionService>();
        var canApproveFees = permService == null
            || await permService.HasPermissionAsync("/fees", MenuPermissionOperation.Edit)
            || await permService.HasPermissionAsync("/school/exams", MenuPermissionOperation.Edit)
            || await permService.HasPermissionAsync("/students", MenuPermissionOperation.Edit);
        if (!canApproveFees)
        {
            return Forbid();
        }

        var student = await _dbContext.Students
            .FirstOrDefaultAsync(s => s.Id == id && !s.IsDeleted);
        if (student == null) return NotFound(new { message = "Student not found" });
        if (!student.IsActive) return BadRequest(new { message = "Inactive / Left students cannot receive an exam undertaking override." });

        TimeZoneInfo istZone;
        try { istZone = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata"); }
        catch { istZone = TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "India Standard Time", "IST"); }
        var todayIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;

        var untilDate = dto?.UntilDate?.Date ?? todayIst.AddDays(3);
        if (untilDate < todayIst)
        {
            return BadRequest(new { message = "Override validity date cannot be in the past." });
        }

        student.ExamFeeOverrideUntilDate = DateTime.SpecifyKind(untilDate, DateTimeKind.Utc);
        student.ExamFeeOverrideRemarks = string.IsNullOrWhiteSpace(dto?.Remarks)
            ? "Principal / Admin Fee Undertaking"
            : dto!.Remarks!.Trim();
        student.ExamFeeOverrideByUserId = _currentUser.UserId;

        await _dbContext.SaveChangesAsync();
        return Ok(new
        {
            message = $"Temporary Admit Card fee undertaking granted for '{student.StudentName}' until {untilDate:dd MMM yyyy}.",
            hasFeeOverride = true,
            feeOverrideUntilDate = student.ExamFeeOverrideUntilDate,
            feeOverrideRemarks = student.ExamFeeOverrideRemarks
        });
    }

    [HttpPost("{id}/revoke-exam-fee-override")]
    [SkipMenuPermission]
    public async Task<IActionResult> RevokeExamFeeOverride(Guid id)
    {
        var permService = HttpContext.RequestServices.GetService<IMenuPermissionService>();
        var canApproveFees = permService == null
            || await permService.HasPermissionAsync("/fees", MenuPermissionOperation.Edit)
            || await permService.HasPermissionAsync("/school/exams", MenuPermissionOperation.Edit)
            || await permService.HasPermissionAsync("/students", MenuPermissionOperation.Edit);
        if (!canApproveFees)
        {
            return Forbid();
        }

        var student = await _dbContext.Students
            .FirstOrDefaultAsync(s => s.Id == id && !s.IsDeleted);
        if (student == null) return NotFound(new { message = "Student not found" });

        student.ExamFeeOverrideUntilDate = null;
        student.ExamFeeOverrideRemarks = null;
        student.ExamFeeOverrideByUserId = null;

        await _dbContext.SaveChangesAsync();
        return Ok(new
        {
            message = $"Exam fee undertaking override revoked for '{student.StudentName}'. Standard fee clearance rules now apply.",
            hasFeeOverride = false
        });
    }

    // =========================================================================
    // BULK CLASS-WISE TRANSPORT MAPPING (ROSTER + CUSTOM FARE)
    // =========================================================================

    [HttpGet("bulk-transport-roster")]
    public async Task<IActionResult> GetBulkTransportRoster(
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] string? mappingFilter = "all",
        [FromQuery] string? searchTerm = null)
    {
        var query = _dbContext.Students
            .AsNoTracking()
            .Where(s => s.IsActive && !s.IsDeleted);

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value || (s.Batch != null && s.Batch.ClassId == classId.Value));
        }

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            query = query.Where(s => s.SectionId == sectionId.Value);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                s.ParentName.ToLower().Contains(term) ||
                s.ParentWhatsAppPhone.ToLower().Contains(term) ||
                s.RollNumber.ToLower().Contains(term) ||
                (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.TransportAllocation != null && s.TransportAllocation.Stop != null &&
                    s.TransportAllocation.Stop.StopName.ToLower().Contains(term)));
        }

        var rawList = await query
            .Select(s => new
            {
                s.Id,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber ?? "",
                s.AdmissionNumber,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                ClassId = s.ClassId ?? (s.Batch != null ? s.Batch.ClassId : null),
                ClassName = s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : ""),
                ClassDisplayOrder = s.Class != null ? s.Class.DisplayOrder : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.DisplayOrder : 9999),
                s.SectionId,
                SectionName = s.Section != null ? s.Section.Name : "",
                IsMapped = s.IsTransportStudent || s.TransportAllocationId != null,
                s.TransportAllocationId,
                RouteId = s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteId : null,
                RouteCode = s.TransportAllocation != null && s.TransportAllocation.Route != null ? s.TransportAllocation.Route.RouteCode : null,
                RouteName = s.TransportAllocation != null && s.TransportAllocation.Route != null ? s.TransportAllocation.Route.RouteName : null,
                StopId = s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteStopId : null,
                StopName = s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.StopName : null,
                PickupDropType = s.TransportAllocation != null && !string.IsNullOrWhiteSpace(s.TransportAllocation.PickupDropType)
                    ? s.TransportAllocation.PickupDropType
                    : "Both",
                AllocMonthlyFare = s.TransportAllocation != null ? (decimal?)s.TransportAllocation.MonthlyFare : null,
                IsFreeAllocation = s.TransportAllocation != null && s.TransportAllocation.IsFreeAllocation,
                StopDefaultFare = s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.MonthlyFare : 0m
            })
            .ToListAsync();

        static int ParseRoll(string? roll)
        {
            if (string.IsNullOrWhiteSpace(roll)) return int.MaxValue;
            var d = new string(roll.Where(char.IsDigit).ToArray());
            return int.TryParse(d, out var n) ? n : int.MaxValue;
        }

        var mappedCount = rawList.Count(x => x.IsMapped);
        var unmappedCount = rawList.Count - mappedCount;

        var ordered = rawList
            .OrderBy(x => x.ClassDisplayOrder)
            .ThenBy(x => x.SectionName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(x => ParseRoll(x.RollNumber))
            .ThenBy(x => x.StudentName, StringComparer.OrdinalIgnoreCase)
            .AsEnumerable();

        if (!string.IsNullOrWhiteSpace(mappingFilter) && mappingFilter.Equals("mapped", StringComparison.OrdinalIgnoreCase))
        {
            ordered = ordered.Where(x => x.IsMapped);
        }
        else if (!string.IsNullOrWhiteSpace(mappingFilter) && mappingFilter.Equals("unmapped", StringComparison.OrdinalIgnoreCase))
        {
            ordered = ordered.Where(x => !x.IsMapped);
        }

        var items = ordered.Select(x => new BulkTransportRosterItemDto(
            x.Id,
            x.RollNumber,
            x.AdmissionNumber,
            x.StudentName,
            x.ParentName,
            x.ParentWhatsAppPhone,
            x.ClassId,
            x.ClassName,
            x.SectionId,
            x.SectionName,
            x.IsMapped,
            x.TransportAllocationId,
            x.RouteId,
            x.RouteCode,
            x.RouteName,
            x.StopId,
            x.StopName,
            x.PickupDropType,
            x.AllocMonthlyFare.HasValue && (x.AllocMonthlyFare.Value > 0 || x.IsFreeAllocation)
                ? x.AllocMonthlyFare.Value
                : x.StopDefaultFare,
            x.StopDefaultFare
        )).ToList();

        // Resolve Siblings across active students in tenant (explicit links OR matching 10-digit parent phone)
        static string NormSibPhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            var d = new string(raw.Where(char.IsDigit).ToArray());
            if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
            return d.Length == 10 && d[0] >= '6' && d[0] <= '9' ? d : "";
        }

        var allTenantStudents = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId && s.IsActive && !s.IsDeleted)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                ClassName = s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : null),
                SectionName = s.Section != null ? s.Section.Name : null,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber,
                s.ParentWhatsAppPhone,
                IsTransportMapped = s.IsTransportStudent || s.TransportAllocationId != null,
                RouteId = s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteId : null,
                StopId = s.TransportAllocation != null ? (Guid?)s.TransportAllocation.RouteStopId : null,
                StopName = s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.StopName : null,
                PickupDropType = s.TransportAllocation != null && !string.IsNullOrWhiteSpace(s.TransportAllocation.PickupDropType)
                    ? s.TransportAllocation.PickupDropType
                    : "Both",
                AllocFare = s.TransportAllocation != null ? (decimal?)s.TransportAllocation.MonthlyFare : null,
                IsFreeAlloc = s.TransportAllocation != null && s.TransportAllocation.IsFreeAllocation,
                StopFare = s.TransportAllocation != null && s.TransportAllocation.Stop != null ? s.TransportAllocation.Stop.MonthlyFare : 0m
            })
            .ToListAsync();

        var allById = allTenantStudents.ToDictionary(s => s.Id);
        var byPhone10 = allTenantStudents
            .Select(s => new { St = s, Phone = NormSibPhone10(s.ParentWhatsAppPhone) })
            .Where(x => x.Phone.Length == 10)
            .GroupBy(x => x.Phone)
            .ToDictionary(g => g.Key, g => g.Select(x => x.St).ToList());

        var explicitLinks = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(l => l.TenantId == _currentUser.TenantId)
            .Select(l => new { l.StudentId, l.SiblingStudentId })
            .ToListAsync();

        int siblingCount = 0;
        for (int i = 0; i < items.Count; i++)
        {
            var cur = items[i];
            var relIds = new HashSet<Guid>();
            foreach (var link in explicitLinks)
            {
                if (link.StudentId == cur.StudentId && link.SiblingStudentId != cur.StudentId)
                    relIds.Add(link.SiblingStudentId);
                else if (link.SiblingStudentId == cur.StudentId && link.StudentId != cur.StudentId)
                    relIds.Add(link.StudentId);
            }
            var p10 = NormSibPhone10(cur.ParentWhatsAppPhone);
            if (p10.Length == 10 && byPhone10.TryGetValue(p10, out var samePhone))
            {
                foreach (var sp in samePhone)
                {
                    if (sp.Id != cur.StudentId) relIds.Add(sp.Id);
                }
            }

            if (relIds.Count > 0)
            {
                var sibList = relIds
                    .Where(rid => allById.ContainsKey(rid))
                    .Select(rid => allById[rid])
                    .OrderBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase)
                    .Select(s => new BulkTransportSiblingDto(
                        s.Id,
                        s.StudentName,
                        s.ClassName,
                        s.SectionName,
                        s.RollNumber,
                        s.IsTransportMapped,
                        s.RouteId,
                        s.StopId,
                        s.StopName,
                        s.PickupDropType,
                        s.AllocFare.HasValue && (s.AllocFare.Value > 0 || s.IsFreeAlloc)
                            ? s.AllocFare.Value
                            : s.StopFare
                    ))
                    .ToList();

                if (sibList.Count > 0)
                {
                    siblingCount++;
                    items[i] = cur with { Siblings = sibList };
                }
            }
        }

        return Ok(new
        {
            totalCount = rawList.Count,
            mappedCount,
            unmappedCount,
            siblingCount,
            items
        });
    }

    [HttpPost("bulk-transport-mapping")]
    public async Task<IActionResult> BulkSaveTransportMappings([FromBody] BulkTransportSaveRequestDto dto)
    {
        if (dto?.Items == null || dto.Items.Count == 0)
        {
            return BadRequest(new { message = "No students selected to update." });
        }

        var studentIds = dto.Items.Select(i => i.StudentId).Distinct().ToList();
        var students = await _dbContext.Students
            .Where(s => s.TenantId == _currentUser.TenantId && studentIds.Contains(s.Id) && !s.IsDeleted)
            .ToDictionaryAsync(s => s.Id);

        var activeAllocs = await _dbContext.TransportAllocations
            .Where(a => a.TenantId == _currentUser.TenantId && a.StudentId.HasValue && studentIds.Contains(a.StudentId.Value) && a.Status == "Active")
            .ToListAsync();
        var allocByStudent = activeAllocs
            .GroupBy(a => a.StudentId!.Value)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.CreatedAt).First());

        var routeIds = dto.Items.Where(i => i.EnableTransport && i.RouteId.HasValue).Select(i => i.RouteId!.Value).Distinct().ToList();
        var stopIds = dto.Items.Where(i => i.EnableTransport && i.StopId.HasValue).Select(i => i.StopId!.Value).Distinct().ToList();

        var routesMap = routeIds.Count > 0
            ? await _dbContext.TransportRoutes.Where(r => r.TenantId == _currentUser.TenantId && routeIds.Contains(r.Id)).ToDictionaryAsync(r => r.Id)
            : new Dictionary<Guid, TransportRoute>();
        var stopsMap = stopIds.Count > 0
            ? await _dbContext.TransportRouteStops.Where(st => st.TenantId == _currentUser.TenantId && stopIds.Contains(st.Id)).ToDictionaryAsync(st => st.Id)
            : new Dictionary<Guid, TransportRouteStop>();

        int mappedUpdated = 0;
        int unmappedCount = 0;

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student)) continue;

            if (!item.EnableTransport)
            {
                if (allocByStudent.TryGetValue(student.Id, out var existingAlloc))
                {
                    existingAlloc.Status = "Discontinued";
                    existingAlloc.EffectiveTo = DateTime.UtcNow;
                }
                student.IsTransportStudent = false;
                student.TransportAllocationId = null;
                unmappedCount++;
                continue;
            }

            if (!item.RouteId.HasValue || !item.StopId.HasValue ||
                !routesMap.TryGetValue(item.RouteId.Value, out var route) ||
                !stopsMap.TryGetValue(item.StopId.Value, out var stop))
            {
                continue;
            }

            var pickupDrop = !string.IsNullOrWhiteSpace(item.PickupDropType) ? item.PickupDropType.Trim() : "Both";
            var finalFare = item.MonthlyFare >= 0 ? item.MonthlyFare : stop.MonthlyFare;
            var isFree = finalFare == 0m;

            if (allocByStudent.TryGetValue(student.Id, out var activeAlloc))
            {
                activeAlloc.RouteId = route.Id;
                activeAlloc.RouteStopId = stop.Id;
                activeAlloc.VehicleId = route.VehicleId;
                activeAlloc.PickupDropType = pickupDrop;
                activeAlloc.MonthlyFare = finalFare;
                activeAlloc.IsFreeAllocation = isFree;
                student.TransportAllocationId = activeAlloc.Id;
            }
            else
            {
                var allocation = new TransportAllocation
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    MemberType = "Student",
                    StudentId = student.Id,
                    RouteId = route.Id,
                    RouteStopId = stop.Id,
                    VehicleId = route.VehicleId,
                    PickupDropType = pickupDrop,
                    MonthlyFare = finalFare,
                    IsFreeAllocation = isFree,
                    EffectiveFrom = student.JoiningDate != default ? student.JoiningDate : DateTime.UtcNow,
                    Status = "Active",
                    Remarks = "Mapped via Bulk Class-Wise Transport Mapper",
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.TransportAllocations.Add(allocation);
                student.TransportAllocationId = allocation.Id;
                allocByStudent[student.Id] = allocation;
            }

            student.IsTransportStudent = true;
            mappedUpdated++;
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"Transport updated: {mappedUpdated} student(s) mapped" + (unmappedCount > 0 ? $", {unmappedCount} unmapped." : "."),
            mappedUpdated,
            unmappedCount
        });
    }

    // =========================================================================
    // CLASS-WISE BULK DOJ & ADMISSION SR YEAR SYNC MANAGER
    // =========================================================================

    [HttpGet("bulk-doj-roster")]
    public async Task<IActionResult> GetBulkDojRoster(
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] int? admissionYear = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? searchTerm = null)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent"))
            return Forbid();

        var tenantId = _currentUser.TenantId;
        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);
        bool hasCoachingModule = tenant?.HasCoachingModule ?? true;

        var effectiveBranchId = branchId ?? _currentUser.BranchId;

        var query = _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted);

        if (effectiveBranchId.HasValue && effectiveBranchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BranchId == effectiveBranchId.Value || (s.Batch != null && s.Batch.BranchId == effectiveBranchId.Value));
        }

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value || (hasCoachingModule && s.Batch != null && s.Batch.ClassId == classId.Value));
        }

        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
        {
            query = query.Where(s => s.SectionId == sectionId.Value);
        }

        if (hasCoachingModule && batchId.HasValue && batchId.Value != Guid.Empty)
        {
            query = query.Where(s => s.BatchId == batchId.Value);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                s.ParentName.ToLower().Contains(term) ||
                s.ParentWhatsAppPhone.ToLower().Contains(term) ||
                s.RollNumber.ToLower().Contains(term) ||
                (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)));
        }

        var rawList = await query
            .Select(s => new
            {
                s.Id,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber ?? "",
                s.AdmissionNumber,
                s.StudentName,
                s.ParentName,
                s.ParentWhatsAppPhone,
                ClassId = s.ClassId ?? (hasCoachingModule && s.Batch != null ? s.Batch.ClassId : null),
                ClassName = s.Class != null ? s.Class.Name : (hasCoachingModule && s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : ""),
                ClassDisplayOrder = s.Class != null ? s.Class.DisplayOrder : (hasCoachingModule && s.Batch != null && s.Batch.Class != null ? s.Batch.Class.DisplayOrder : 9999),
                s.SectionId,
                SectionName = s.Section != null ? s.Section.Name : "",
                BatchId = hasCoachingModule ? s.BatchId : null,
                BatchName = hasCoachingModule && s.Batch != null ? s.Batch.Name : null,
                s.JoiningDate
            })
            .ToListAsync();

        var istNow = DateTime.UtcNow.AddMinutes(330);
        var (instPrefix, _, _) = await ResolveTenantAdmissionTokensAsync(istNow);

        var autoSettings = await _dbContext.AutomationSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(st => st.TenantId == tenantId);
        int cutoffDay = autoSettings?.AdmissionCutoffDay > 0 ? Math.Clamp(autoSettings.AdmissionCutoffDay, 1, 28) : 20;

        // Admission year distribution across current scope BEFORE admissionYear filter
        var admissionYearCounts = rawList
            .Where(x => x.JoiningDate > DateTime.MinValue)
            .GroupBy(x => x.JoiningDate.AddMinutes(330).Year)
            .Select(g => new { Year = g.Key, Count = g.Count() })
            .OrderBy(x => x.Year)
            .ToList();

        var filteredRaw = admissionYear.HasValue
            ? rawList.Where(x => x.JoiningDate > DateTime.MinValue && x.JoiningDate.AddMinutes(330).Year == admissionYear.Value).ToList()
            : rawList;

        var filteredIds = filteredRaw.Select(x => x.Id).ToList();
        var invStats = filteredIds.Count == 0
            ? new Dictionary<Guid, (int Count, DateTime? Earliest)>()
            : (await _dbContext.FeeInvoices
                .AsNoTracking()
                .Where(i => i.TenantId == tenantId &&
                            filteredIds.Contains(i.StudentId) &&
                            i.Status != InvoiceStatus.Cancelled &&
                            i.InvoiceCategory != "Inventory")
                .GroupBy(i => i.StudentId)
                .Select(g => new
                {
                    StudentId = g.Key,
                    Count = g.Count(),
                    Earliest = (DateTime?)g.Min(x => x.DueDate)
                })
                .ToListAsync())
                .ToDictionary(x => x.StudentId, x => (x.Count, x.Earliest));

        static int ParseRollForDoj(string? roll)
        {
            if (string.IsNullOrWhiteSpace(roll)) return int.MaxValue;
            var d = new string(roll.Where(char.IsDigit).ToArray());
            return int.TryParse(d, out var n) ? n : int.MaxValue;
        }

        var ordered = filteredRaw
            .OrderBy(x => x.ClassDisplayOrder)
            .ThenBy(x => x.SectionName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(x => ParseRollForDoj(x.RollNumber))
            .ThenBy(x => x.StudentName, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var items = ordered.Select(x =>
        {
            invStats.TryGetValue(x.Id, out var st);
            return new BulkDojRosterItemDto(
                x.Id,
                x.RollNumber,
                x.AdmissionNumber,
                x.StudentName,
                x.ParentName,
                x.ParentWhatsAppPhone,
                x.ClassId,
                x.ClassName,
                x.SectionId,
                x.SectionName,
                x.BatchId,
                x.BatchName,
                x.JoiningDate,
                st.Count,
                st.Earliest
            );
        }).ToList();

        // Sibling resolution by explicit links + normalized 10-digit parent mobile
        static string NormDojSibPhone10(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            var d = new string(raw.Where(char.IsDigit).ToArray());
            if (d.Length == 12 && d.StartsWith("91")) d = d.Substring(2);
            return d.Length == 10 && d[0] >= '6' && d[0] <= '9' ? d : "";
        }

        var allTenantStudents = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.IsActive && !s.IsDeleted)
            .Select(s => new
            {
                s.Id,
                s.StudentName,
                ClassName = s.Class != null ? s.Class.Name : null,
                SectionName = s.Section != null ? s.Section.Name : null,
                RollNumber = s.SchoolRollNumber ?? s.RollNumber ?? s.CoachingRollNumber,
                s.ParentWhatsAppPhone,
                s.JoiningDate,
                s.AdmissionNumber
            })
            .ToListAsync();

        var allById = allTenantStudents.ToDictionary(s => s.Id);
        var byPhone10 = allTenantStudents
            .Select(s => new { St = s, Phone = NormDojSibPhone10(s.ParentWhatsAppPhone) })
            .Where(x => x.Phone.Length == 10)
            .GroupBy(x => x.Phone)
            .ToDictionary(g => g.Key, g => g.Select(x => x.St).ToList());

        var explicitLinks = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId)
            .Select(l => new { l.StudentId, l.SiblingStudentId })
            .ToListAsync();

        for (int i = 0; i < items.Count; i++)
        {
            var cur = items[i];
            var relIds = new HashSet<Guid>();
            foreach (var link in explicitLinks)
            {
                if (link.StudentId == cur.StudentId && link.SiblingStudentId != cur.StudentId)
                    relIds.Add(link.SiblingStudentId);
                else if (link.SiblingStudentId == cur.StudentId && link.StudentId != cur.StudentId)
                    relIds.Add(link.StudentId);
            }
            var p10 = NormDojSibPhone10(cur.ParentWhatsAppPhone);
            if (p10.Length == 10 && byPhone10.TryGetValue(p10, out var samePhone))
            {
                foreach (var sp in samePhone)
                {
                    if (sp.Id != cur.StudentId) relIds.Add(sp.Id);
                }
            }

            if (relIds.Count > 0)
            {
                var sibList = relIds
                    .Where(rid => allById.ContainsKey(rid))
                    .Select(rid => allById[rid])
                    .OrderBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase)
                    .Select(s => new BulkDojSiblingDto(
                        s.Id,
                        s.StudentName,
                        s.ClassName,
                        s.SectionName,
                        s.RollNumber,
                        s.JoiningDate,
                        s.AdmissionNumber
                    ))
                    .ToList();

                if (sibList.Count > 0)
                {
                    items[i] = cur with { Siblings = sibList };
                }
            }
        }

        return Ok(new
        {
            totalCount = rawList.Count,
            filteredCount = items.Count,
            instPrefix,
            cutoffDay,
            hasCoachingModule,
            admissionYearCounts,
            items
        });
    }

    [HttpPost("bulk-update-doj")]
    public async Task<IActionResult> BulkUpdateStudentsDoj([FromBody] BulkDojUpdateRequestDto dto)
    {
        if (User.IsInRole("Student") || User.IsInRole("Parent") || User.IsInRole("Teacher"))
            return Forbid();

        if (dto?.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No students selected to update." });

        var tenantId = _currentUser.TenantId;
        var studentIds = dto.Items.Select(i => i.StudentId).Distinct().ToList();
        var students = await _dbContext.Students
            .Where(s => s.TenantId == tenantId && studentIds.Contains(s.Id) && !s.IsDeleted)
            .ToDictionaryAsync(s => s.Id);

        if (students.Count == 0)
            return BadRequest(new { message = "No valid matching students found." });

        // Load all existing AdmissionNumbers in this tenant for collision-free SR year syncing
        var allExistingSr = await _dbContext.Students
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted && s.AdmissionNumber != null && s.AdmissionNumber != "")
            .Select(s => new { s.Id, Adm = s.AdmissionNumber!.Trim() })
            .ToListAsync();

        var existingSet = new HashSet<string>(allExistingSr.Select(x => x.Adm), StringComparer.OrdinalIgnoreCase);

        var (instPrefix, _, _) = await ResolveTenantAdmissionTokensAsync(DateTime.UtcNow.AddMinutes(330));
        var yearSeriesRegex = new System.Text.RegularExpressions.Regex(
            @"^([A-Za-z]+[-/_]?)(?:19|20)\d{2}([-/_]?)(\d{1,6})$",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);

        var dominantSeries = allExistingSr
            .Select(x => yearSeriesRegex.Match(x.Adm))
            .Where(m => m.Success)
            .GroupBy(m => $"{m.Groups[1].Value.ToUpperInvariant()}|{m.Groups[2].Value}")
            .OrderByDescending(g => g.Count())
            .FirstOrDefault();

        string domPrefix = instPrefix;
        string domSep = "";
        int domPadWidth = 3;
        if (dominantSeries != null)
        {
            var parts = dominantSeries.Key.Split('|');
            domPrefix = parts[0];
            domSep = parts[1];
            domPadWidth = Math.Max(3, dominantSeries.Max(m => m.Groups[3].Value.Length));
        }

        string AllocateNextUniqueSr(string basePrefix, string sep, int year, int padWidth)
        {
            string fullPrefix = $"{basePrefix}{year}{sep}";
            int maxSeq = 0;
            foreach (var code in existingSet)
            {
                if (code.StartsWith(fullPrefix, StringComparison.OrdinalIgnoreCase))
                {
                    var tail = code.Substring(fullPrefix.Length);
                    if (int.TryParse(tail, out var n) && n > maxSeq) maxSeq = n;
                }
            }
            int nextSeq = maxSeq + 1;
            var cand = $"{fullPrefix}{nextSeq.ToString($"D{padWidth}")}";
            while (existingSet.Contains(cand))
            {
                nextSeq++;
                cand = $"{fullPrefix}{nextSeq.ToString($"D{padWidth}")}";
            }
            return cand;
        }

        int updatedCount = 0;
        int srSyncedCount = 0;

        foreach (var item in dto.Items)
        {
            if (!students.TryGetValue(item.StudentId, out var student)) continue;

            var newDate = item.NewJoiningDate.Date;
            if (newDate.Year < 1990 || newDate.Year > 2050)
            {
                return BadRequest(new { message = $"Invalid admission date '{newDate:dd-MM-yyyy}' for student '{student.StudentName}'." });
            }

            // Store UTC-safe date preserving calendar day cleanly in IST
            var normalizedDate = DateTime.SpecifyKind(newDate, DateTimeKind.Utc);
            int oldYear = student.JoiningDate > DateTime.MinValue ? student.JoiningDate.AddMinutes(330).Year : 0;
            int newYear = newDate.Year;

            student.JoiningDate = normalizedDate;
            if (student.IsCoachingStudent && student.CoachingJoiningDate.HasValue && !student.IsSchoolStudent)
            {
                student.CoachingJoiningDate = normalizedDate;
            }

            string? oldSr = student.AdmissionNumber?.Trim();
            string? desiredSr = !string.IsNullOrWhiteSpace(item.NewAdmissionNumber) ? item.NewAdmissionNumber.Trim() : null;

            if (!string.IsNullOrWhiteSpace(desiredSr) && !string.Equals(desiredSr, oldSr, StringComparison.OrdinalIgnoreCase))
            {
                if (!string.IsNullOrWhiteSpace(oldSr)) existingSet.Remove(oldSr);
                if (existingSet.Contains(desiredSr))
                {
                    return BadRequest(new { message = $"Duplicate SR / Admission Number '{desiredSr}' already exists for another student." });
                }
                student.AdmissionNumber = desiredSr;
                existingSet.Add(desiredSr);
                srSyncedCount++;
            }
            else if (dto.AutoSyncSrYear && oldYear != newYear)
            {
                if (!string.IsNullOrWhiteSpace(oldSr))
                {
                    existingSet.Remove(oldSr);
                    var m = yearSeriesRegex.Match(oldSr);
                    if (m.Success)
                    {
                        string pfx = m.Groups[1].Value.ToUpperInvariant();
                        string sep = m.Groups[2].Value;
                        string seqStr = m.Groups[3].Value;
                        int pw = Math.Max(3, seqStr.Length);
                        string swapped = $"{pfx}{newYear}{sep}{seqStr}";
                        string finalSr = !existingSet.Contains(swapped)
                            ? swapped
                            : AllocateNextUniqueSr(pfx, sep, newYear, pw);
                        student.AdmissionNumber = finalSr;
                        existingSet.Add(finalSr);
                        srSyncedCount++;
                    }
                    else
                    {
                        string finalSr = AllocateNextUniqueSr(domPrefix, domSep, newYear, domPadWidth);
                        student.AdmissionNumber = finalSr;
                        existingSet.Add(finalSr);
                        srSyncedCount++;
                    }
                }
                else
                {
                    string finalSr = AllocateNextUniqueSr(domPrefix, domSep, newYear, domPadWidth);
                    student.AdmissionNumber = finalSr;
                    existingSet.Add(finalSr);
                    srSyncedCount++;
                }
            }

            updatedCount++;
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new
        {
            message = $"Updated DOJ for {updatedCount} student(s)" + (srSyncedCount > 0 ? $" & synced SR/Admission No year for {srSyncedCount} student(s)." : "."),
            updatedCount,
            srSyncedCount
        });
    }

    // =========================================================================
    // STUDENT ID CARD GENERATOR
    // =========================================================================

    [HttpGet("id-cards")]
    public async Task<ActionResult<IEnumerable<StudentIdCardDto>>> GetStudentIdCards(
        [FromQuery] Guid? studentId,
        [FromQuery] Guid? classId,
        [FromQuery] Guid? sectionId,
        [FromQuery] Guid? batchId)
    {
        var branch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == _currentUser.BranchId);
        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        string institutionName = tenant?.Name ?? "School ERP";
        string? branchName = branch?.Name;
        string? instAddress = branch?.Address ?? tenant?.Address;
        string? instPhone = branch?.ContactPhone ?? tenant?.ContactPhone;
        string? affCode = branch?.Code ?? "STUDENT-ID";
        string academicYear = $"{DateTime.UtcNow.Year}-{DateTime.UtcNow.Year + 1}";

        var query = _dbContext.Students.AsNoTracking()
            .Include(s => s.Batch)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Where(s => s.IsActive && s.IsSchoolStudent);

        if (studentId.HasValue && studentId.Value != Guid.Empty)
            query = query.Where(s => s.Id == studentId.Value);
        else if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(s => s.ClassId == classId.Value);
            if (sectionId.HasValue && sectionId.Value != Guid.Empty)
                query = query.Where(s => s.SectionId == sectionId.Value);
        }
        else if (batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(s => s.BatchId == batchId.Value);

        var students = await query.OrderBy(s => s.StudentName).ToListAsync();

        var cards = students.Select(s =>
        {
            string qrData = $"ADM:{s.AdmissionNumber ?? s.RollNumber}|NAME:{s.StudentName}|CLASS:{s.Class?.Name ?? s.Batch?.Name}|DOB:{s.DateOfBirth?.ToString("dd-MMM-yyyy") ?? ""}";
            return new StudentIdCardDto(
                s.Id,
                s.StudentName,
                s.AdmissionNumber,
                s.SchoolRollNumber,
                s.RollNumber,
                s.Class?.Name,
                s.Section?.Name,
                s.Batch?.Name,
                s.DateOfBirth?.ToString("yyyy-MM-dd"),
                s.Gender,
                s.BloodGroup,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Address,
                s.ProfilePhoto,
                s.AadhaarNumber,
                s.Category,
                institutionName,
                branchName,
                instAddress,
                instPhone,
                affCode,
                academicYear,
                qrData
            );
        });

        return Ok(cards);
    }

    // =========================================================================
    // BONAFIDE / CHARACTER CERTIFICATE GENERATOR
    // =========================================================================

    [HttpGet("{id}/bonafide")]
    public async Task<ActionResult<BonafideCertificateDto>> GetBonafideCertificate(
        Guid id,
        [FromQuery] string certType = "Bonafide")
    {
        var s = await _dbContext.Students.AsNoTracking()
            .Include(st => st.Class)
            .Include(st => st.Section)
            .FirstOrDefaultAsync(st => st.Id == id);

        if (s == null) return NotFound(new { message = "Student not found." });

        var branch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == (_currentUser.BranchId ?? s.BranchId));
        var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        string institutionName = tenant?.Name ?? "School ERP";
        string? branchName = branch?.Name;
        string? instAddress = branch?.Address ?? tenant?.Address;
        string? instPhone = branch?.ContactPhone ?? tenant?.ContactPhone;
        string? affCode = branch?.Code;
        string academicYear = $"{DateTime.UtcNow.Year}-{DateTime.UtcNow.Year + 1}";

        // Try to get principal from active teachers
        string? principalName = await _dbContext.Teachers.AsNoTracking()
            .Where(t => t.IsActive && (t.Designation != null && t.Designation.ToLower().Contains("principal")))
            .Select(t => t.FullName)
            .FirstOrDefaultAsync();

        var cert = new BonafideCertificateDto(
            s.Id,
            s.StudentName,
            s.AdmissionNumber,
            s.SchoolRollNumber,
            s.Class?.Name,
            s.Section?.Name,
            academicYear,
            s.DateOfBirth?.ToString("dd MMMM yyyy"),
            s.Gender,
            s.Category,
            s.ParentName,
            s.MotherName,
            s.Address,
            s.ProfilePhoto,
            s.PreviousSchoolName,
            s.BloodGroup,
            s.Religion,
            s.JoiningDate,
            institutionName,
            branchName,
            instAddress,
            instPhone,
            principalName,
            affCode,
            null, // affiliation number can be expanded later
            certType,
            DateTime.UtcNow.ToString("dd MMMM yyyy"),
            s.RollNumber
        );

        return Ok(cert);
    }

    // =========================================================================
    // STUDENT 360° PROFILE DOSSIER
    // =========================================================================

    [HttpGet("my-profile-360")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<Student360Dto>> GetMyProfile360()
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Check if logged in user is a Student directly linked via UserId
        var student = await _dbContext.Students.AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);

        // 2. Check if logged in user is a Parent directly linked via ParentUserId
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

        // 4. Fallback for staff/admin previewing the portal: first active student
        if (student == null)
        {
            student = await _dbContext.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive);
        }

        if (student == null) return NotFound(new { message = "No associated student profile found." });

        return await GetStudentProfile360(student.Id);
    }

    [HttpGet("{id}/profile-360")]
    public async Task<ActionResult<Student360Dto>> GetStudentProfile360(Guid id)
    {
        var student = await _dbContext.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
                .ThenInclude(sec => sec!.ClassTeacher)
            .Include(s => s.Batch)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == id);

        if (student == null) return NotFound(new { message = "Student not found." });

        // 1. Linked Siblings (from explicit StudentSiblings table + matching Parent Phone)
        var explicitSiblingLinks = await _dbContext.StudentSiblings.AsNoTracking()
            .Where(s => s.StudentId == id || s.SiblingStudentId == id)
            .ToListAsync();
        var explicitIds = explicitSiblingLinks
            .Select(l => l.StudentId == id ? l.SiblingStudentId : l.StudentId)
            .ToHashSet();

        var phoneTrimmed = !string.IsNullOrWhiteSpace(student.ParentWhatsAppPhone) ? student.ParentWhatsAppPhone.Trim() : null;

        var siblingStudents = await _dbContext.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.Id != student.Id && (
                explicitIds.Contains(s.Id) ||
                (phoneTrimmed != null && s.ParentWhatsAppPhone == phoneTrimmed)
            ))
            .ToListAsync();

        var siblings = siblingStudents.Select(s => new StudentSibling360Dto(
            s.Id,
            s.StudentName,
            s.SchoolRollNumber ?? s.RollNumber,
            s.Class != null ? s.Class.Name : null,
            s.Section != null ? s.Section.Name : null,
            s.Batch != null ? s.Batch.Name : null,
            s.ProfilePhoto,
            s.IsActive
        )).ToList();

        // 2. Fee Summary & Recent Invoices
        var invoices = await _dbContext.FeeInvoices.AsNoTracking()
            .Include(i => i.Items)
            .Where(i => i.StudentId == id && i.Status != InvoiceStatus.Cancelled)
            .OrderByDescending(i => i.DueDate)
            .ToListAsync();

        var totalInvoiced = invoices.Sum(i => i.TotalAmount);
        var totalPaid = invoices.Sum(i => i.PaidAmount);
        var totalPending = invoices.Where(i => i.Status != InvoiceStatus.Paid).Sum(i => i.TotalAmount - i.PaidAmount);
        var unpaidCount = invoices.Count(i => i.Status != InvoiceStatus.Paid);

        // Earliest joining/admission-time fee invoice stays pinned permanently for Admission Confirmation Form
        var admissionInvoiceEntity = invoices
            .Where(i => !string.Equals(i.InvoiceCategory, "Inventory", StringComparison.OrdinalIgnoreCase))
            .OrderBy(i => i.DueDate)
            .ThenBy(i => i.CreatedAt)
            .FirstOrDefault()
            ?? invoices.OrderBy(i => i.CreatedAt).FirstOrDefault();

        var initialAdmissionInvoice = admissionInvoiceEntity == null
            ? null
            : new StudentAdmissionInvoiceSnapshotDto(
                admissionInvoiceEntity.Id,
                admissionInvoiceEntity.InvoiceNumber,
                admissionInvoiceEntity.Title,
                admissionInvoiceEntity.TotalAmount,
                admissionInvoiceEntity.PaidAmount,
                admissionInvoiceEntity.TotalAmount - admissionInvoiceEntity.PaidAmount,
                admissionInvoiceEntity.Status.ToString(),
                admissionInvoiceEntity.DueDate,
                admissionInvoiceEntity.CreatedAt,
                (admissionInvoiceEntity.Items ?? Enumerable.Empty<FeeInvoiceItem>())
                    .OrderBy(item => item.CreatedAt)
                    .Select(item => new StudentAdmissionFeeHeadDto(item.HeadName, item.Amount))
                    .ToList()
            );

        var recentInvoices = invoices.Take(8).Select(i => new StudentFeeInvoiceItem360Dto(
            i.Id,
            i.InvoiceNumber,
            i.Title,
            i.TotalAmount,
            i.PaidAmount,
            i.TotalAmount - i.PaidAmount,
            i.Status.ToString(),
            i.DueDate,
            i.CreatedAt
        )).ToList();

        var feeSummary = new StudentFeeSummary360Dto(
            totalInvoiced,
            totalPaid,
            totalPending,
            invoices.Count,
            unpaidCount,
            recentInvoices,
            initialAdmissionInvoice
        );

        // 3. Attendance Summary & Recent Logs
        var attendances = await _dbContext.StudentAttendances.AsNoTracking()
            .Where(a => a.StudentId == id)
            .OrderByDescending(a => a.AttendanceDate)
            .ToListAsync();

        int totalRecDays = attendances.Count;
        int presentCount = attendances.Count(a => a.Status == TeacherAttendanceStatus.Present);
        int absentCount = attendances.Count(a => a.Status == TeacherAttendanceStatus.Absent);
        int lateCount = attendances.Count(a => a.Status == TeacherAttendanceStatus.Late);
        int halfCount = attendances.Count(a => a.Status == TeacherAttendanceStatus.HalfDay);
        int leaveCount = attendances.Count(a => a.Status == TeacherAttendanceStatus.Leave);

        decimal attPct = totalRecDays > 0 
            ? Math.Round(((presentCount + lateCount + (halfCount * 0.5m)) / (decimal)totalRecDays) * 100m, 1) 
            : 0m;

        var recentAttLogs = attendances.Take(15).Select(a => new StudentRecentAttendanceItem360Dto(
            a.AttendanceDate,
            a.Status.ToString(),
            a.Remarks,
            a.CaptureSource
        )).ToList();

        var attSummary = new StudentAttendance360Dto(
            totalRecDays,
            presentCount,
            absentCount,
            lateCount,
            halfCount,
            leaveCount,
            attPct,
            recentAttLogs
        );

        // 4. Exams & Test Marks
        var testMarks = await _dbContext.TestMarks.AsNoTracking()
            .Include(m => m.Test)
            .Where(m => m.StudentId == id)
            .OrderByDescending(m => m.Test != null ? m.Test.TestDate : DateTime.MinValue)
            .Take(10)
            .ToListAsync();

        var examMarksList = testMarks.Select(m => {
            var maxMarks = m.Test?.MaxMarks ?? 100m;
            var pct = maxMarks > 0 ? Math.Round((m.MarksObtained / maxMarks) * 100m, 1) : 0m;
            var passMarks = m.Test?.PassingMarks ?? (maxMarks * 0.33m);
            var isPass = m.MarksObtained >= passMarks;
            return new StudentExamMark360Dto(
                m.TestId,
                m.Test?.Title ?? "Assessment Test",
                m.Test?.Subject ?? "General",
                m.Test?.TestDate ?? DateTime.UtcNow,
                m.MarksObtained,
                maxMarks,
                pct,
                isPass ? "Passed" : "Needs Improvement",
                m.Remarks
            );
        }).ToList();

        // 5. Library Info & Issued Books
        var circulations = await _dbContext.LibraryCirculations.AsNoTracking()
            .Include(c => c.BookCopy)
                .ThenInclude(bc => bc!.Book)
            .Where(c => c.StudentId == id && (c.Status == "Issued" || c.Status == "Overdue"))
            .OrderByDescending(c => c.IssueDate)
            .ToListAsync();

        var issuedBooks = circulations.Select(c => new StudentIssuedBook360Dto(
            c.Id,
            c.BookCopy?.Book?.Title ?? "Library Book",
            c.BookCopy?.AccessionNumber ?? "",
            c.IssueDate,
            c.DueDate,
            c.DueDate.Date < DateTime.UtcNow.Date || c.Status == "Overdue",
            c.FineAmount,
            c.FineStatus
        )).ToList();

        var libInfo = new StudentLibrary360Dto(
            student.IsLibraryMember,
            student.LibraryCardNumber,
            student.LibraryMembershipType,
            student.MaxLibraryBooks,
            student.MonthlyLibraryFee,
            issuedBooks.Count,
            issuedBooks
        );

        // 6. Facilities (Hostel & Transport)
        var activeHostel = await _dbContext.HostelAllocations.AsNoTracking()
            .Include(h => h.Bed)
                .ThenInclude(b => b!.Room)
                    .ThenInclude(r => r!.Hostel)
            .FirstOrDefaultAsync(h => h.StudentId == id && h.Status == "Active");

        var activeTransport = await _dbContext.TransportAllocations.AsNoTracking()
            .Include(t => t.Route)
            .Include(t => t.Stop)
            .Include(t => t.Vehicle)
            .FirstOrDefaultAsync(t => t.StudentId == id && t.Status == "Active");

        var facilities = new StudentFacility360Dto(
            student.IsHostelStudent || activeHostel != null,
            activeHostel?.Bed?.Room?.Hostel?.Name,
            activeHostel?.Bed?.Room?.RoomNumber,
            activeHostel?.Bed?.BedCode,
            activeHostel?.MonthlyRent,
            student.IsTransportStudent || activeTransport != null,
            activeTransport?.Route?.RouteName,
            activeTransport?.Stop?.StopName,
            activeTransport?.Vehicle?.VehicleNumber,
            activeTransport?.MonthlyFare
        );

        // 7. Recent Leaves
        var leaves = await _dbContext.StudentLeaves.AsNoTracking()
            .Where(l => l.StudentId == id)
            .OrderByDescending(l => l.FromDate)
            .Take(6)
            .Select(l => new StudentLeave360Dto(
                l.Id,
                l.Reason,
                l.FromDate,
                l.ToDate,
                l.TotalDays,
                l.Status,
                l.CreatedAt
            ))
            .ToListAsync();

        // 8. Recent Gate Passes
        var gatePasses = await _dbContext.CampusGatePasses.AsNoTracking()
            .Where(g => g.StudentId == id)
            .OrderByDescending(g => g.OutDateTime)
            .Take(6)
            .Select(g => new StudentGatePass360Dto(
                g.Id,
                g.PassNumber,
                g.Purpose ?? "Campus Outpass",
                g.OutDateTime,
                g.ActualInDateTime,
                g.Status,
                g.PersonName
            ))
            .ToListAsync();

        // 9. Uploaded Documents
        var docs = await _dbContext.StudentDocuments.AsNoTracking()
            .Where(d => d.StudentId == id)
            .OrderByDescending(d => d.CreatedAt)
            .Select(d => new StudentDocumentDto(
                d.Id,
                d.StudentId,
                student.StudentName,
                d.DocumentType,
                d.Title,
                d.DocumentNumber,
                d.FileUrl,
                d.FileName,
                d.VerificationStatus,
                d.VerifiedBy,
                d.VerifiedAt,
                d.Remarks,
                d.CreatedAt
            ))
            .ToListAsync();

        // 10. Achievements & Awards
        var achievements = await _dbContext.StudentAchievements.AsNoTracking()
            .Where(a => a.StudentId == id)
            .OrderByDescending(a => a.AwardDate)
            .Select(a => new StudentAchievementDto(
                a.Id,
                a.StudentId,
                a.Title,
                a.Category,
                a.AwardLevel,
                a.AwardDate,
                a.BadgeIcon,
                a.CertificateNumber,
                a.Description,
                a.AwardedBy,
                a.CreatedAt
            ))
            .ToListAsync();

        // 11. Disciplinary Records
        var disciplinary = await _dbContext.StudentDisciplinaryRecords.AsNoTracking()
            .Where(d => d.StudentId == id)
            .OrderByDescending(d => d.IncidentDate)
            .Select(d => new StudentDisciplinaryDto(
                d.Id,
                d.StudentId,
                d.IncidentDate,
                d.IncidentType,
                d.Severity,
                d.Title,
                d.Description,
                d.ActionTaken,
                d.ReportedBy,
                d.ParentNotified,
                d.IsResolved,
                d.CreatedAt
            ))
            .ToListAsync();

        // 12. PTM Records
        var ptmRecords = await _dbContext.StudentPtmRecords.AsNoTracking()
            .Where(p => p.StudentId == id)
            .OrderByDescending(p => p.PtmDate)
            .Select(p => new StudentPtmDto(
                p.Id,
                p.StudentId,
                p.PtmDate,
                p.TeacherName,
                p.TeacherRemarks,
                p.ParentFeedback,
                p.ChildStrengths,
                p.AreasOfImprovement,
                p.ParentAttended,
                p.FollowUpRequired,
                p.CreatedAt
            ))
            .ToListAsync();

        // 13. Health Profile
        var healthEntity = await _dbContext.StudentHealthRecords.AsNoTracking()
            .FirstOrDefaultAsync(h => h.StudentId == id);
        
        StudentHealthDto? healthProfile = null;
        if (healthEntity != null)
        {
            healthProfile = new StudentHealthDto(
                healthEntity.Id,
                healthEntity.StudentId,
                healthEntity.HeightCm,
                healthEntity.WeightKg,
                healthEntity.Bmi,
                healthEntity.BmiCategory,
                healthEntity.VisionLeft,
                healthEntity.VisionRight,
                healthEntity.BloodGroup ?? student.BloodGroup,
                healthEntity.KnownAllergies,
                healthEntity.ChronicConditions,
                healthEntity.RegularMedications,
                healthEntity.EmergencyDoctorName,
                healthEntity.EmergencyDoctorPhone,
                healthEntity.LastCheckupDate,
                healthEntity.DoctorRemarks
            );
        }
        else if (!string.IsNullOrWhiteSpace(student.BloodGroup))
        {
            healthProfile = new StudentHealthDto(
                null,
                student.Id,
                null, null, null, null, null, null,
                student.BloodGroup,
                null, null, null, null, null, null, null
            );
        }

        // 14. Academic Early-Warning & Performance Radar
        bool hasAttendanceWarning = attSummary.AttendancePercentage < 75 && attSummary.TotalRecordedDays >= 5;
        string? attMsg = hasAttendanceWarning ? $"Attendance ({attSummary.AttendancePercentage:F1}%) is below CBSE/State minimum 75% threshold." : null;

        var failingExams = examMarksList.Where(e => e.Status == "Needs Improvement" || e.Status == "Failed" || e.Percentage < 35).ToList();
        bool hasExamWarning = failingExams.Any();
        string? examMsg = hasExamWarning ? $"Needs academic intervention in {string.Join(", ", failingExams.Select(f => f.SubjectName))}" : null;

        var strongSubs = examMarksList.Where(e => e.Percentage >= 75).Select(e => e.SubjectName).Distinct().ToList();
        var weakSubs = examMarksList.Where(e => e.Percentage < 45).Select(e => e.SubjectName).Distinct().ToList();

        bool isStar = attSummary.AttendancePercentage >= 90 && examMarksList.Any() && examMarksList.Average(e => e.Percentage) >= 80;
        string badgeText = isStar ? "Star Scholar (Top Performer)" : (hasAttendanceWarning || hasExamWarning ? "Remedial Attention Needed" : "Consistent Performer");

        var perfAlert = new StudentAcademicAlert360Dto(
            hasAttendanceWarning,
            attMsg,
            hasExamWarning,
            examMsg,
            isStar,
            badgeText,
            strongSubs,
            weakSubs
        );

        // 15. Student Detail DTO
        var studentDetail = new StudentDetail360Dto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.SchoolRollNumber,
            student.CoachingRollNumber,
            student.AdmissionNumber,
            student.IsSchoolStudent,
            student.IsCoachingStudent,
            student.IsHostelStudent,
            student.IsLibraryMember,
            student.IsTransportStudent,
            student.ClassId,
            student.Class?.Name,
            student.SectionId,
            student.Section?.Name,
            student.Section?.ClassTeacher?.FullName,
            student.Section?.ClassTeacher?.PhoneNumber,
            student.BatchId,
            student.Batch?.Name,
            student.Batch?.Subject,
            student.ParentName,
            student.ParentWhatsAppPhone,
            student.MotherName,
            student.Gender,
            student.DateOfBirth,
            student.DateOfBirth.HasValue ? DateTime.UtcNow.Year - student.DateOfBirth.Value.Year : null,
            student.BloodGroup,
            student.Address,
            student.ProfilePhoto,
            student.IsActive,
            student.JoiningDate,
            student.AadhaarNumber,
            student.PenNumber,
            student.ApaarId,
            student.Category,
            student.Religion,
            student.EmergencyContactName,
            student.EmergencyContactPhone,
            student.PreviousSchoolName,
            student.PreviousBoard,
            student.Branch?.Name,
            student.CoachingJoiningDate
        );

        var inventoryKits = await _dbContext.InventoryOutwards
            .AsNoTracking()
            .Include(o => o.Items)
                .ThenInclude(i => i.Item)
            .Where(o => o.StudentId == id)
            .OrderByDescending(o => o.IssueDate)
            .Select(o => new StudentInventoryKit360Dto(
                o.Id,
                o.IssueNumber,
                o.IssueDate,
                string.Join(", ", o.Items.Select(oi => $"{(oi.Item != null ? oi.Item.ItemName : "Item")} (x{oi.Quantity})")),
                o.Items.Sum(oi => oi.Quantity),
                o.TotalAmount,
                o.PaymentStatus,
                o.Remarks
            ))
            .ToListAsync();

        return Ok(new Student360Dto(
            studentDetail,
            siblings,
            feeSummary,
            attSummary,
            examMarksList,
            libInfo,
            facilities,
            leaves,
            gatePasses,
            docs,
            perfAlert,
            achievements,
            disciplinary,
            ptmRecords,
            healthProfile,
            inventoryKits
        ));
    }

    // =========================================================================
    // STUDENT LIVE CLASS ROUTINE & TIMETABLE
    // =========================================================================

    [HttpGet("my-timetable")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<StudentWeeklyTimetableDto>> GetMyTimetable([FromQuery] string? dayOfWeek)
    {
        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Resolve student from UserId, ParentUserId, or phone/name
        var student = await _dbContext.Students.AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId && s.TenantId == tenantId);

        if (student == null)
        {
            student = await _dbContext.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.ParentUserId == userId && s.TenantId == tenantId);
        }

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

        if (student == null)
        {
            student = await _dbContext.Students.AsNoTracking()
                .FirstOrDefaultAsync(s => s.TenantId == tenantId && s.IsActive);
        }

        if (student == null) return NotFound(new { message = "No associated student profile found." });

        return await GetStudentTimetable(student.Id, dayOfWeek);
    }

    [HttpGet("{id}/timetable")]
    public async Task<ActionResult<StudentWeeklyTimetableDto>> GetStudentTimetable(Guid id, [FromQuery] string? dayOfWeek)
    {
        var tenantId = _currentUser.TenantId;
        var student = await _dbContext.Students.AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
                .ThenInclude(sec => sec!.ClassTeacher)
            .Include(s => s.Section)
                .ThenInclude(sec => sec!.Room)
            .Include(s => s.Batch)
                .ThenInclude(b => b!.Room)
            .Include(s => s.Branch)
            .FirstOrDefaultAsync(s => s.Id == id && s.TenantId == tenantId);

        if (student == null) return NotFound(new { message = "Student not found." });

        // Indian Standard Time (IST)
        TimeZoneInfo istTz;
        try { istTz = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { istTz = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istTz);
        var currentLiveTimeIst = istNow.ToString("hh:mm tt");
        var todayDow = istNow.DayOfWeek.ToString(); // e.g. "Wednesday"
        var todayDate = istNow.Date;

        var sectionId = student.SectionId;
        var classId = student.ClassId;
        var batchId = student.BatchId;

        // Fetch active assignments (School Section/Class or Coaching Batch)
        var assignments = await _dbContext.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Class)
            .Include(a => a.Section)
                .ThenInclude(sec => sec!.Room)
            .Include(a => a.Batch)
                .ThenInclude(b => b!.Room)
            .Where(a => a.TenantId == tenantId && a.IsActive &&
                        ((sectionId.HasValue && a.SectionId == sectionId.Value) ||
                         (classId.HasValue && a.ClassId == classId.Value && !a.SectionId.HasValue) ||
                         (batchId.HasValue && a.BatchId == batchId.Value)))
            .ToListAsync();

        // Fetch today's substitutions
        var substitutions = await _dbContext.TeacherSubstitutions.AsNoTracking()
            .Include(s => s.SubstituteTeacher)
            .Where(s => s.TenantId == tenantId && s.SubstitutionDate.Date == todayDate && s.Status == "Assigned" &&
                        ((sectionId.HasValue && s.ClassSectionId == sectionId.Value) ||
                         (batchId.HasValue && s.BatchId == batchId.Value)))
            .ToListAsync();

        var timetablePattern = await GetStudentWeeklyOffPatternAsync(tenantId, batchId.HasValue ? "Coaching" : null);
        var daysOfWeekList = WeeklyOffHelper.GetWorkingDaysOfWeek(timetablePattern);
        var defaultDaysLabel = WeeklyOffHelper.GetWorkingShortRangeLabel(timetablePattern);
        var weeklySchedule = new Dictionary<string, List<StudentTimetableSlotDto>>();

        TimeSpan? ParseTime(string? slot, bool isStart)
        {
            if (string.IsNullOrWhiteSpace(slot)) return null;
            var parts = slot.Split(new[] { "-", "–", "to" }, StringSplitOptions.RemoveEmptyEntries);
            string target = isStart ? parts.FirstOrDefault()?.Trim() ?? "" : parts.LastOrDefault()?.Trim() ?? "";
            if (DateTime.TryParse(target, out var dt)) return dt.TimeOfDay;
            if (TimeSpan.TryParse(target, out var ts)) return ts;
            return null;
        }

        List<StudentTimetableSlotDto> BuildSlotsForDay(string dow)
        {
            var isCurrentDay = string.Equals(dow, todayDow, StringComparison.OrdinalIgnoreCase);
            var daySlots = new List<StudentTimetableSlotDto>();

            var matching = assignments.Where(a =>
                string.IsNullOrEmpty(a.DaysOfWeek) ||
                a.DaysOfWeek.Contains(dow, StringComparison.OrdinalIgnoreCase) ||
                (dow.Length >= 3 && a.DaysOfWeek.Contains(dow.Substring(0, 3), StringComparison.OrdinalIgnoreCase))
            ).ToList();

            matching = matching.OrderBy(m => ParseTime(m.TimeSlot, true) ?? TimeSpan.MaxValue)
                               .ThenBy(m => m.TimeSlot)
                               .ToList();

            int periodNum = 1;
            foreach (var a in matching)
            {
                var startTimeSpan = ParseTime(a.TimeSlot, true);
                var endTimeSpan = ParseTime(a.TimeSlot, false);

                bool isLiveNow = false;
                bool isUpcoming = false;
                bool isCompleted = false;

                if (isCurrentDay && startTimeSpan.HasValue && endTimeSpan.HasValue)
                {
                    var nowTs = istNow.TimeOfDay;
                    if (nowTs >= startTimeSpan.Value && nowTs <= endTimeSpan.Value) isLiveNow = true;
                    else if (nowTs < startTimeSpan.Value) isUpcoming = true;
                    else if (nowTs > endTimeSpan.Value) isCompleted = true;
                }

                TeacherSubstitution? sub = null;
                if (isCurrentDay)
                {
                    sub = substitutions.FirstOrDefault(s =>
                        (s.TimeSlot != null && a.TimeSlot != null && s.TimeSlot.Trim().Equals(a.TimeSlot.Trim(), StringComparison.OrdinalIgnoreCase)) ||
                        (!string.IsNullOrEmpty(s.SubjectName) && s.SubjectName.Trim().Equals(a.Subject?.Trim(), StringComparison.OrdinalIgnoreCase))
                    );
                }

                var defaultRoom = a.Section?.Room?.RoomNumber ??
                                  student.Section?.Room?.RoomNumber ??
                                  a.Batch?.Room?.RoomNumber ??
                                  student.Batch?.Room?.RoomNumber;

                var stream = a.BatchId.HasValue ? "Coaching" : "School";
                var isClassTeacher = student.Section?.ClassTeacherId.HasValue == true &&
                                     a.TeacherId == student.Section.ClassTeacherId.Value;

                daySlots.Add(new StudentTimetableSlotDto(
                    a.Id,
                    periodNum++,
                    a.Subject,
                    a.TimeSlot ?? $"Period {periodNum - 1}",
                    startTimeSpan?.ToString(@"hh\:mm"),
                    endTimeSpan?.ToString(@"hh\:mm"),
                    a.TeacherId,
                    a.Teacher?.FullName ?? "Faculty",
                    a.Teacher?.PhoneNumber,
                    a.Teacher?.PhotoUrl,
                    isClassTeacher,
                    sub?.RoomNumber ?? defaultRoom ?? "Classroom",
                    a.DaysOfWeek ?? defaultDaysLabel,
                    stream,
                    isLiveNow,
                    isUpcoming,
                    isCompleted,
                    sub != null,
                    sub?.SubstituteTeacher?.FullName,
                    sub?.Reason,
                    sub?.TopicToCover
                ));
            }

            return daySlots;
        }

        foreach (var dow in daysOfWeekList)
        {
            weeklySchedule[dow] = BuildSlotsForDay(dow);
        }

        var todayPeriods = weeklySchedule.ContainsKey(todayDow)
            ? weeklySchedule[todayDow]
            : new List<StudentTimetableSlotDto>();

        var facultyContacts = assignments
            .Where(a => a.Teacher != null)
            .GroupBy(a => a.TeacherId)
            .Select(g =>
            {
                var first = g.First();
                var isCt = student.Section?.ClassTeacherId.HasValue == true &&
                           first.TeacherId == student.Section.ClassTeacherId.Value;
                var allSubjects = string.Join(", ", g.Select(x => x.Subject).Distinct());
                var room = first.Section?.Room?.RoomNumber ?? student.Section?.Room?.RoomNumber ?? first.Batch?.Room?.RoomNumber;

                return new StudentFacultyContactDto(
                    first.TeacherId,
                    first.Teacher!.FullName,
                    allSubjects,
                    first.Teacher.PhoneNumber,
                    first.Teacher.Email,
                    first.Teacher.PhotoUrl,
                    isCt,
                    room ?? "Staff Room"
                );
            })
            .OrderByDescending(f => f.IsClassTeacher)
            .ThenBy(f => f.TeacherName)
            .ToList();

        var result = new StudentWeeklyTimetableDto(
            student.Id,
            student.StudentName,
            student.RollNumber,
            student.Class?.Name,
            student.Section?.Name,
            student.Batch?.Name,
            student.Branch?.Name,
            student.Section?.ClassTeacher?.FullName,
            student.Section?.ClassTeacher?.PhoneNumber,
            todayDow,
            currentLiveTimeIst,
            todayPeriods,
            weeklySchedule,
            facultyContacts
        );

        return Ok(result);
    }

    // =========================================================================
    // STUDENT KYC DOCUMENTS
    // =========================================================================

    [HttpGet("{id}/documents")]
    public async Task<ActionResult<IEnumerable<StudentDocumentDto>>> GetStudentDocuments(Guid id)
    {
        var student = await _dbContext.Students.AsNoTracking().FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var docs = await _dbContext.StudentDocuments.AsNoTracking()
            .Where(d => d.StudentId == id)
            .OrderByDescending(d => d.CreatedAt)
            .Select(d => new StudentDocumentDto(
                d.Id,
                d.StudentId,
                student.StudentName,
                d.DocumentType,
                d.Title,
                d.DocumentNumber,
                d.FileUrl,
                d.FileName,
                d.VerificationStatus,
                d.VerifiedBy,
                d.VerifiedAt,
                d.Remarks,
                d.CreatedAt
            ))
            .ToListAsync();

        return Ok(docs);
    }

    [HttpPost("{id}/documents")]
    public async Task<ActionResult<StudentDocumentDto>> AddStudentDocument(Guid id, [FromBody] CreateStudentDocumentDto dto)
    {
        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var docId = Guid.NewGuid();
        string? fileUrl = dto.FileUrl;

        // If file base64 is provided, save it to uploads/students/documents
        if (!string.IsNullOrWhiteSpace(dto.FileBase64))
        {
            fileUrl = ImageStorageHelper.SaveBase64File(dto.FileBase64, "students/documents", docId.ToString(), _env.ContentRootPath);
        }

        var doc = new StudentDocument
        {
            Id = docId,
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId ?? student.BranchId,
            StudentId = id,
            DocumentType = dto.DocumentType,
            Title = string.IsNullOrWhiteSpace(dto.Title) ? dto.DocumentType : dto.Title.Trim(),
            DocumentNumber = dto.DocumentNumber?.Trim(),
            FileUrl = fileUrl,
            FileName = dto.FileName,
            VerificationStatus = "Verified",
            VerifiedBy = _currentUser.UserRole,
            VerifiedAt = DateTime.UtcNow,
            Remarks = dto.Remarks?.Trim(),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _dbContext.StudentDocuments.Add(doc);
        await _dbContext.SaveChangesAsync();

        return Ok(new StudentDocumentDto(
            doc.Id,
            doc.StudentId,
            student.StudentName,
            doc.DocumentType,
            doc.Title,
            doc.DocumentNumber,
            doc.FileUrl,
            doc.FileName,
            doc.VerificationStatus,
            doc.VerifiedBy,
            doc.VerifiedAt,
            doc.Remarks,
            doc.CreatedAt
        ));
    }

    [HttpDelete("{id}/documents/{docId}")]
    public async Task<IActionResult> DeleteStudentDocument(Guid id, Guid docId)
    {
        var doc = await _dbContext.StudentDocuments.FirstOrDefaultAsync(d => d.Id == docId && d.StudentId == id);
        if (doc == null) return NotFound(new { message = "Document not found." });

        _dbContext.StudentDocuments.Remove(doc);
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = "Document deleted successfully." });
    }

    // =========================================================================
    // STUDENT ACHIEVEMENTS & WALL OF FAME
    // =========================================================================

    [HttpPost("{id}/achievements")]
    public async Task<ActionResult<StudentAchievementDto>> AddStudentAchievement(Guid id, [FromBody] CreateStudentAchievementDto dto)
    {
        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var achievement = new StudentAchievement
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId ?? student.BranchId,
            StudentId = id,
            Title = dto.Title.Trim(),
            Category = dto.Category ?? "Academic",
            AwardLevel = dto.AwardLevel ?? "School",
            AwardDate = dto.AwardDate,
            BadgeIcon = string.IsNullOrWhiteSpace(dto.BadgeIcon) ? "emoji_events" : dto.BadgeIcon,
            CertificateNumber = dto.CertificateNumber?.Trim(),
            Description = dto.Description?.Trim(),
            AwardedBy = dto.AwardedBy?.Trim() ?? _currentUser.UserRole,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.StudentAchievements.Add(achievement);
        await _dbContext.SaveChangesAsync();

        return Ok(new StudentAchievementDto(
            achievement.Id,
            achievement.StudentId,
            achievement.Title,
            achievement.Category,
            achievement.AwardLevel,
            achievement.AwardDate,
            achievement.BadgeIcon,
            achievement.CertificateNumber,
            achievement.Description,
            achievement.AwardedBy,
            achievement.CreatedAt
        ));
    }

    [HttpDelete("{id}/achievements/{achId}")]
    public async Task<IActionResult> DeleteStudentAchievement(Guid id, Guid achId)
    {
        var ach = await _dbContext.StudentAchievements.FirstOrDefaultAsync(a => a.Id == achId && a.StudentId == id);
        if (ach == null) return NotFound(new { message = "Achievement record not found." });

        _dbContext.StudentAchievements.Remove(ach);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Achievement removed successfully." });
    }

    // =========================================================================
    // STUDENT DISCIPLINARY & CONDUCT REGISTER
    // =========================================================================

    [HttpPost("{id}/discipline")]
    public async Task<ActionResult<StudentDisciplinaryDto>> AddStudentDisciplinaryRecord(Guid id, [FromBody] CreateStudentDisciplinaryDto dto)
    {
        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var record = new StudentDisciplinaryRecord
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId ?? student.BranchId,
            StudentId = id,
            IncidentDate = dto.IncidentDate,
            IncidentType = dto.IncidentType ?? "Warning",
            Severity = dto.Severity ?? "Low",
            Title = dto.Title.Trim(),
            Description = dto.Description.Trim(),
            ActionTaken = dto.ActionTaken?.Trim(),
            ReportedBy = dto.ReportedBy?.Trim() ?? _currentUser.UserRole,
            ParentNotified = dto.ParentNotified,
            IsResolved = dto.IsResolved,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.StudentDisciplinaryRecords.Add(record);
        await _dbContext.SaveChangesAsync();

        return Ok(new StudentDisciplinaryDto(
            record.Id,
            record.StudentId,
            record.IncidentDate,
            record.IncidentType,
            record.Severity,
            record.Title,
            record.Description,
            record.ActionTaken,
            record.ReportedBy,
            record.ParentNotified,
            record.IsResolved,
            record.CreatedAt
        ));
    }

    [HttpDelete("{id}/discipline/{recId}")]
    public async Task<IActionResult> DeleteStudentDisciplinaryRecord(Guid id, Guid recId)
    {
        var rec = await _dbContext.StudentDisciplinaryRecords.FirstOrDefaultAsync(r => r.Id == recId && r.StudentId == id);
        if (rec == null) return NotFound(new { message = "Disciplinary record not found." });

        _dbContext.StudentDisciplinaryRecords.Remove(rec);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Disciplinary record removed successfully." });
    }

    // =========================================================================
    // PTM & PARENT INTERACTION DESK
    // =========================================================================

    [HttpPost("{id}/ptm")]
    public async Task<ActionResult<StudentPtmDto>> AddStudentPtmRecord(Guid id, [FromBody] CreateStudentPtmDto dto)
    {
        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var record = new StudentPtmRecord
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId ?? student.BranchId,
            StudentId = id,
            PtmDate = dto.PtmDate,
            TeacherName = dto.TeacherName.Trim(),
            TeacherRemarks = dto.TeacherRemarks.Trim(),
            ParentFeedback = dto.ParentFeedback?.Trim(),
            ChildStrengths = dto.ChildStrengths?.Trim(),
            AreasOfImprovement = dto.AreasOfImprovement?.Trim(),
            ParentAttended = dto.ParentAttended ?? "Both",
            FollowUpRequired = dto.FollowUpRequired,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.StudentPtmRecords.Add(record);
        await _dbContext.SaveChangesAsync();

        return Ok(new StudentPtmDto(
            record.Id,
            record.StudentId,
            record.PtmDate,
            record.TeacherName,
            record.TeacherRemarks,
            record.ParentFeedback,
            record.ChildStrengths,
            record.AreasOfImprovement,
            record.ParentAttended,
            record.FollowUpRequired,
            record.CreatedAt
        ));
    }

    [HttpDelete("{id}/ptm/{ptmId}")]
    public async Task<IActionResult> DeleteStudentPtmRecord(Guid id, Guid ptmId)
    {
        var ptm = await _dbContext.StudentPtmRecords.FirstOrDefaultAsync(p => p.Id == ptmId && p.StudentId == id);
        if (ptm == null) return NotFound(new { message = "PTM record not found." });

        _dbContext.StudentPtmRecords.Remove(ptm);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "PTM record removed successfully." });
    }

    // =========================================================================
    // STUDENT HEALTH & MEDICAL PROFILE
    // =========================================================================

    [HttpPost("{id}/health")]
    public async Task<ActionResult<StudentHealthDto>> SaveStudentHealth(Guid id, [FromBody] SaveStudentHealthDto dto)
    {
        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        // Calculate BMI if height and weight available
        decimal? bmi = null;
        string? bmiCategory = null;
        if (dto.HeightCm.HasValue && dto.HeightCm.Value > 0 && dto.WeightKg.HasValue && dto.WeightKg.Value > 0)
        {
            var heightM = dto.HeightCm.Value / 100m;
            bmi = Math.Round(dto.WeightKg.Value / (heightM * heightM), 2);
            if (bmi < 18.5m) bmiCategory = "Underweight";
            else if (bmi < 25m) bmiCategory = "Normal";
            else if (bmi < 30m) bmiCategory = "Overweight";
            else bmiCategory = "Obese";
        }

        var health = await _dbContext.StudentHealthRecords.FirstOrDefaultAsync(h => h.StudentId == id);
        if (health == null)
        {
            health = new StudentHealthRecord
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = _currentUser.BranchId ?? student.BranchId,
                StudentId = id,
                HeightCm = dto.HeightCm,
                WeightKg = dto.WeightKg,
                Bmi = bmi,
                BmiCategory = bmiCategory,
                VisionLeft = dto.VisionLeft?.Trim(),
                VisionRight = dto.VisionRight?.Trim(),
                BloodGroup = dto.BloodGroup?.Trim() ?? student.BloodGroup,
                KnownAllergies = dto.KnownAllergies?.Trim(),
                ChronicConditions = dto.ChronicConditions?.Trim(),
                RegularMedications = dto.RegularMedications?.Trim(),
                EmergencyDoctorName = dto.EmergencyDoctorName?.Trim(),
                EmergencyDoctorPhone = dto.EmergencyDoctorPhone?.Trim(),
                LastCheckupDate = dto.LastCheckupDate,
                DoctorRemarks = dto.DoctorRemarks?.Trim(),
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _dbContext.StudentHealthRecords.Add(health);
        }
        else
        {
            health.HeightCm = dto.HeightCm;
            health.WeightKg = dto.WeightKg;
            health.Bmi = bmi;
            health.BmiCategory = bmiCategory;
            health.VisionLeft = dto.VisionLeft?.Trim();
            health.VisionRight = dto.VisionRight?.Trim();
            health.BloodGroup = dto.BloodGroup?.Trim() ?? student.BloodGroup;
            health.KnownAllergies = dto.KnownAllergies?.Trim();
            health.ChronicConditions = dto.ChronicConditions?.Trim();
            health.RegularMedications = dto.RegularMedications?.Trim();
            health.EmergencyDoctorName = dto.EmergencyDoctorName?.Trim();
            health.EmergencyDoctorPhone = dto.EmergencyDoctorPhone?.Trim();
            health.LastCheckupDate = dto.LastCheckupDate;
            health.DoctorRemarks = dto.DoctorRemarks?.Trim();
            health.UpdatedAt = DateTime.UtcNow;
        }

        if (!string.IsNullOrWhiteSpace(dto.BloodGroup) && student.BloodGroup != dto.BloodGroup)
        {
            student.BloodGroup = dto.BloodGroup.Trim();
        }

        await _dbContext.SaveChangesAsync();

        return Ok(new StudentHealthDto(
            health.Id,
            health.StudentId,
            health.HeightCm,
            health.WeightKg,
            health.Bmi,
            health.BmiCategory,
            health.VisionLeft,
            health.VisionRight,
            health.BloodGroup,
            health.KnownAllergies,
            health.ChronicConditions,
            health.RegularMedications,
            health.EmergencyDoctorName,
            health.EmergencyDoctorPhone,
            health.LastCheckupDate,
            health.DoctorRemarks
        ));
    }

    // =========================================================================
    // FEATURE 1: SIBLING & FAMILY MAPPING
    // =========================================================================

    [HttpGet("{id}/siblings")]
    public async Task<ActionResult<List<StudentSiblingDto>>> GetStudentSiblings(Guid id)
    {
        var links = await _dbContext.StudentSiblings
            .AsNoTracking()
            .Where(s => s.StudentId == id || s.SiblingStudentId == id)
            .ToListAsync();

        if (!links.Any()) return Ok(new List<StudentSiblingDto>());

        var siblingStudentIds = links
            .Select(l => l.StudentId == id ? l.SiblingStudentId : l.StudentId)
            .Distinct()
            .ToList();

        var siblingStudents = await _dbContext.Students
            .AsNoTracking()
            .Include(st => st.Class)
            .Include(st => st.Section)
            .Include(st => st.Batch)
            .Where(st => siblingStudentIds.Contains(st.Id))
            .ToDictionaryAsync(st => st.Id);

        var duesByStudent = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(f => siblingStudentIds.Contains(f.StudentId) && f.Status != InvoiceStatus.Paid && f.Status != InvoiceStatus.Cancelled)
            .GroupBy(f => f.StudentId)
            .Select(g => new { StudentId = g.Key, TotalDue = g.Sum(f => f.TotalAmount - f.PaidAmount) })
            .ToDictionaryAsync(x => x.StudentId, x => x.TotalDue);

        var result = new List<StudentSiblingDto>();
        var seenSiblingIds = new HashSet<Guid>();

        foreach (var link in links)
        {
            var targetId = link.StudentId == id ? link.SiblingStudentId : link.StudentId;
            if (!seenSiblingIds.Add(targetId) || !siblingStudents.TryGetValue(targetId, out var targetStudent)) continue;

            duesByStudent.TryGetValue(targetId, out var dues);

            result.Add(new StudentSiblingDto(
                link.Id,
                id,
                targetStudent.Id,
                targetStudent.StudentName,
                targetStudent.AdmissionNumber,
                targetStudent.Class?.Name,
                targetStudent.Section?.Name,
                targetStudent.Batch?.Name,
                targetStudent.SchoolRollNumber,
                targetStudent.RollNumber,
                targetStudent.Gender,
                targetStudent.ProfilePhoto,
                link.Relationship,
                link.DiscountPercent,
                targetStudent.ParentName,
                targetStudent.ParentWhatsAppPhone,
                dues,
                link.Notes,
                link.CreatedAt
            ));
        }

        return Ok(result);
    }

    [HttpPost("{id}/siblings")]
    public async Task<ActionResult<StudentSiblingDto>> AddStudentSibling(Guid id, [FromBody] AddStudentSiblingDto dto)
    {
        if (id == dto.SiblingStudentId)
            return BadRequest(new { message = "A student cannot be added as their own sibling." });

        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Primary student not found." });

        var siblingStudent = await _dbContext.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .FirstOrDefaultAsync(s => s.Id == dto.SiblingStudentId);
        if (siblingStudent == null) return NotFound(new { message = "Sibling student not found." });

        var alreadyLinked = await _dbContext.StudentSiblings.AnyAsync(s => 
            (s.StudentId == id && s.SiblingStudentId == dto.SiblingStudentId) ||
            (s.StudentId == dto.SiblingStudentId && s.SiblingStudentId == id));
        if (alreadyLinked)
            return BadRequest(new { message = "These students are already linked as siblings." });

        var link = new StudentSibling
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId ?? student.BranchId,
            StudentId = id,
            SiblingStudentId = dto.SiblingStudentId,
            Relationship = string.IsNullOrWhiteSpace(dto.Relationship) ? "Brother" : dto.Relationship.Trim(),
            DiscountPercent = dto.DiscountPercent,
            Notes = dto.Notes?.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.StudentSiblings.Add(link);
        await _dbContext.SaveChangesAsync();

        var dues = await _dbContext.FeeInvoices
            .AsNoTracking()
            .Where(f => f.StudentId == siblingStudent.Id && f.Status != InvoiceStatus.Paid && f.Status != InvoiceStatus.Cancelled)
            .SumAsync(f => (decimal?)(f.TotalAmount - f.PaidAmount)) ?? 0m;

        return Ok(new StudentSiblingDto(
            link.Id,
            id,
            siblingStudent.Id,
            siblingStudent.StudentName,
            siblingStudent.AdmissionNumber,
            siblingStudent.Class?.Name,
            siblingStudent.Section?.Name,
            siblingStudent.Batch?.Name,
            siblingStudent.SchoolRollNumber,
            siblingStudent.RollNumber,
            siblingStudent.Gender,
            siblingStudent.ProfilePhoto,
            link.Relationship,
            link.DiscountPercent,
            siblingStudent.ParentName,
            siblingStudent.ParentWhatsAppPhone,
            dues,
            link.Notes,
            link.CreatedAt
        ));
    }

    [HttpDelete("siblings/{linkId}")]
    public async Task<IActionResult> DeleteStudentSibling(Guid linkId)
    {
        var link = await _dbContext.StudentSiblings.FirstOrDefaultAsync(s => s.Id == linkId);
        if (link == null) return NotFound(new { message = "Sibling linkage not found." });

        _dbContext.StudentSiblings.Remove(link);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Sibling linkage removed successfully." });
    }

    [HttpGet("search-for-sibling")]
    public async Task<ActionResult<List<SiblingCandidateSearchDto>>> SearchStudentsForSibling(
        [FromQuery] string query,
        [FromQuery] Guid? excludeStudentId)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Trim().Length < 2)
            return Ok(new List<SiblingCandidateSearchDto>());

        var q = query.Trim().ToLower();
        var students = await _dbContext.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .Where(s => s.IsActive &&
                (!excludeStudentId.HasValue || s.Id != excludeStudentId.Value) &&
                (s.StudentName.ToLower().Contains(q) ||
                 (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(q)) ||
                 (s.CoachingRollNumber != null && s.CoachingRollNumber.ToLower().Contains(q)) ||
                 (s.ParentWhatsAppPhone != null && s.ParentWhatsAppPhone.Contains(q)) ||
                 (s.ParentName != null && s.ParentName.ToLower().Contains(q))))
            .Take(15)
            .Select(s => new SiblingCandidateSearchDto(
                s.Id,
                s.StudentName,
                s.AdmissionNumber,
                s.Class != null ? s.Class.Name : null,
                s.Section != null ? s.Section.Name : null,
                s.CoachingRollNumber ?? s.RollNumber,
                s.SchoolRollNumber,
                s.ParentName,
                s.ParentWhatsAppPhone,
                s.Gender,
                s.ProfilePhoto,
                s.Batch != null ? s.Batch.Name : null,
                s.IsSchoolStudent,
                s.IsCoachingStudent
            ))
            .ToListAsync();

        return Ok(students);
    }

    // =========================================================================
    // FEATURE 2: CLASS ROLL NUMBER RE-SEQUENCER
    // =========================================================================

    [HttpPost("resequence-roll-numbers")]
    public async Task<ActionResult<ResequenceRollNumbersResultDto>> ResequenceRollNumbers([FromBody] ResequenceRollNumbersRequestDto dto)
    {
        bool isAdmission = string.Equals(dto.TargetScope, "admission", StringComparison.OrdinalIgnoreCase);
        bool isCoaching = !isAdmission && (string.Equals(dto.TargetScope, "coaching", StringComparison.OrdinalIgnoreCase) ||
                          (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty));

        List<Student> students;
        string resolvedPrefix = dto.Prefix?.Trim() ?? "";
        int padding = Math.Clamp(dto.NumberPadding, 1, 6);

        var istNow = DateTime.UtcNow.AddMinutes(330);
        var (instPrefix, estYear, fyCode) = await ResolveTenantAdmissionTokensAsync(istNow);

        if (!string.IsNullOrEmpty(resolvedPrefix))
        {
            resolvedPrefix = resolvedPrefix
                .Replace("{INST}", instPrefix, StringComparison.OrdinalIgnoreCase)
                .Replace("{EST}", estYear, StringComparison.OrdinalIgnoreCase)
                .Replace("{FY}", fyCode, StringComparison.OrdinalIgnoreCase);
        }

        if (isAdmission)
        {
            var query = _dbContext.Students.Where(s => s.IsActive && !s.IsDeleted);
            if (dto.ClassId.HasValue && dto.ClassId.Value != Guid.Empty)
            {
                var schoolClass = await _dbContext.SchoolClasses
                    .Include(c => c.Branch)
                    .FirstOrDefaultAsync(c => c.Id == dto.ClassId.Value);

                if (!string.IsNullOrEmpty(resolvedPrefix) && schoolClass != null)
                {
                    resolvedPrefix = resolvedPrefix
                        .Replace("{CLASS}", schoolClass.Name ?? "", StringComparison.OrdinalIgnoreCase)
                        .Replace("{BRANCH}", schoolClass.Branch?.Code ?? schoolClass.Branch?.Name ?? "MAIN", StringComparison.OrdinalIgnoreCase)
                        .Replace("{YEAR}", istNow.Year.ToString(), StringComparison.OrdinalIgnoreCase);
                }

                query = query.Where(s => s.ClassId == dto.ClassId.Value);
                if (dto.SectionId.HasValue && dto.SectionId.Value != Guid.Empty)
                {
                    query = query.Where(s => s.SectionId == dto.SectionId.Value);
                }
            }
            else if (!string.IsNullOrEmpty(resolvedPrefix))
            {
                resolvedPrefix = resolvedPrefix
                    .Replace("{CLASS}", "", StringComparison.OrdinalIgnoreCase)
                    .Replace("{BRANCH}", "MAIN", StringComparison.OrdinalIgnoreCase)
                    .Replace("{YEAR}", istNow.Year.ToString(), StringComparison.OrdinalIgnoreCase);
            }

            students = await query.ToListAsync();
        }
        else if (isCoaching)
        {
            if (!dto.BatchId.HasValue || dto.BatchId.Value == Guid.Empty)
            {
                return BadRequest(new { message = "Coaching BatchId is required for coaching roll number resequencing." });
            }

            var batch = await _dbContext.Batches
                .Include(b => b.Branch)
                .FirstOrDefaultAsync(b => b.Id == dto.BatchId.Value);

            if (batch == null)
            {
                return NotFound(new { message = "Selected Coaching Batch not found." });
            }

            // Resolve dynamic tokens in prefix if provided (e.g. {BATCH}, {BRANCH}, {YEAR})
            if (!string.IsNullOrEmpty(resolvedPrefix))
            {
                resolvedPrefix = resolvedPrefix
                    .Replace("{BATCH}", batch.Name ?? "", StringComparison.OrdinalIgnoreCase)
                    .Replace("{BRANCH}", batch.Branch?.Code ?? batch.Branch?.Name ?? "MAIN", StringComparison.OrdinalIgnoreCase)
                    .Replace("{YEAR}", !string.IsNullOrWhiteSpace(batch.AcademicYear) ? batch.AcademicYear : DateTime.UtcNow.Year.ToString(), StringComparison.OrdinalIgnoreCase)
                    .Replace("{SESSION}", !string.IsNullOrWhiteSpace(batch.AcademicYear) ? batch.AcademicYear : DateTime.UtcNow.Year.ToString(), StringComparison.OrdinalIgnoreCase);
            }

            students = await _dbContext.Students
                .Where(s => s.IsActive && s.BatchId == dto.BatchId.Value)
                .ToListAsync();
        }
        else
        {
            if (!dto.ClassId.HasValue || dto.ClassId.Value == Guid.Empty)
            {
                return BadRequest(new { message = "School ClassId is required for class roll number resequencing." });
            }

            var schoolClass = await _dbContext.SchoolClasses
                .Include(c => c.Branch)
                .FirstOrDefaultAsync(c => c.Id == dto.ClassId.Value);

            if (!string.IsNullOrEmpty(resolvedPrefix) && schoolClass != null)
            {
                resolvedPrefix = resolvedPrefix
                    .Replace("{CLASS}", schoolClass.Name ?? "", StringComparison.OrdinalIgnoreCase)
                    .Replace("{BRANCH}", schoolClass.Branch?.Code ?? schoolClass.Branch?.Name ?? "MAIN", StringComparison.OrdinalIgnoreCase)
                    .Replace("{YEAR}", DateTime.UtcNow.Year.ToString(), StringComparison.OrdinalIgnoreCase);
            }

            var query = _dbContext.Students
                .Where(s => s.IsActive && s.ClassId == dto.ClassId.Value);

            if (dto.SectionId.HasValue && dto.SectionId.Value != Guid.Empty)
            {
                query = query.Where(s => s.SectionId == dto.SectionId.Value);
            }

            students = await query.ToListAsync();
        }

        if (!students.Any())
        {
            return Ok(new ResequenceRollNumbersResultDto(0, 0, dto.IsDryRun, dto.SortRule, new List<StudentRollNumberPreviewItemDto>()));
        }

        Func<Student, string?> getCurrentRoll = (s) => isAdmission
            ? (!string.IsNullOrWhiteSpace(s.AdmissionNumber) ? s.AdmissionNumber : null)
            : (isCoaching
                ? (!string.IsNullOrWhiteSpace(s.CoachingRollNumber) ? s.CoachingRollNumber : null)
                : (!string.IsNullOrWhiteSpace(s.SchoolRollNumber) ? s.SchoolRollNumber : (!string.IsNullOrWhiteSpace(s.RollNumber) ? s.RollNumber : null)));

        Func<IEnumerable<Student>, IEnumerable<Student>> applySort = (list) => dto.SortRule?.ToLower() switch
        {
            "gender_alphabetical" => list
                .OrderBy(s => (s.Gender?.ToLower() == "female" || s.Gender?.ToLower() == "girl") ? 0 : 1)
                .ThenBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase),
            "admission_date" => list
                .OrderBy(s => s.JoiningDate)
                .ThenBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase),
            "admission_no" => list
                .OrderBy(s => s.AdmissionNumber ?? "")
                .ThenBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase),
            "current_roll" => list
                .OrderBy(s => {
                    var r = getCurrentRoll(s) ?? "";
                    var match = System.Text.RegularExpressions.Regex.Match(r, @"\d+");
                    return match.Success && int.TryParse(match.Value, out int n) ? n : int.MaxValue;
                })
                .ThenBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase),
            _ => list
                .OrderBy(s => s.StudentName, StringComparer.OrdinalIgnoreCase)
        };

        var previewItems = new List<StudentRollNumberPreviewItemDto>();
        string FormatNumber(int num) => num.ToString($"D{padding}");

        if (dto.FillBlanksOnly)
        {
            var assigned = students.Where(s => !string.IsNullOrWhiteSpace(getCurrentRoll(s))).ToList();
            var unassigned = students.Where(s => string.IsNullOrWhiteSpace(getCurrentRoll(s))).ToList();

            // Retain existing roll numbers for already assigned students
            foreach (var s in assigned)
            {
                var cur = getCurrentRoll(s)!;
                previewItems.Add(new StudentRollNumberPreviewItemDto(
                    s.Id,
                    s.StudentName,
                    s.AdmissionNumber,
                    s.Gender,
                    cur,
                    cur,
                    "Unchanged"
                ));
            }

            // Find next available number
            int nextNum = Math.Max(1, dto.StartFrom);
            if (dto.StartFrom <= 1 && assigned.Any())
            {
                int maxExisting = 0;
                foreach (var s in assigned)
                {
                    var r = getCurrentRoll(s) ?? "";
                    var match = System.Text.RegularExpressions.Regex.Match(r, @"\d+");
                    if (match.Success && int.TryParse(match.Value, out int val) && val > maxExisting)
                    {
                        maxExisting = val;
                    }
                }
                nextNum = Math.Max(nextNum, maxExisting + 1);
            }

            var sortedUnassigned = applySort(unassigned);
            foreach (var student in sortedUnassigned)
            {
                var formattedNum = FormatNumber(nextNum);
                var newRoll = string.IsNullOrEmpty(resolvedPrefix) ? formattedNum : $"{resolvedPrefix}{formattedNum}";
                previewItems.Add(new StudentRollNumberPreviewItemDto(
                    student.Id,
                    student.StudentName,
                    student.AdmissionNumber,
                    student.Gender,
                    getCurrentRoll(student),
                    newRoll,
                    "New Assigned"
                ));

                if (!dto.IsDryRun)
                {
                    if (isAdmission)
                    {
                        student.AdmissionNumber = newRoll;
                    }
                    else if (isCoaching)
                    {
                        student.CoachingRollNumber = newRoll;
                        if (!student.IsSchoolStudent || string.IsNullOrWhiteSpace(student.RollNumber))
                        {
                            student.RollNumber = newRoll;
                        }
                    }
                    else
                    {
                        student.SchoolRollNumber = newRoll;
                        student.RollNumber = newRoll;
                    }
                }

                nextNum++;
            }
        }
        else
        {
            var sorted = applySort(students);
            int currentNumber = Math.Max(1, dto.StartFrom);

            foreach (var student in sorted)
            {
                var formattedNum = FormatNumber(currentNumber);
                var newRoll = string.IsNullOrEmpty(resolvedPrefix) ? formattedNum : $"{resolvedPrefix}{formattedNum}";
                var cur = getCurrentRoll(student);
                var status = string.Equals(cur, newRoll, StringComparison.OrdinalIgnoreCase)
                    ? "Unchanged"
                    : (string.IsNullOrWhiteSpace(cur) ? "New Assigned" : "Updated");

                previewItems.Add(new StudentRollNumberPreviewItemDto(
                    student.Id,
                    student.StudentName,
                    student.AdmissionNumber,
                    student.Gender,
                    cur,
                    newRoll,
                    status
                ));

                if (!dto.IsDryRun)
                {
                    if (isAdmission)
                    {
                        student.AdmissionNumber = newRoll;
                    }
                    else if (isCoaching)
                    {
                        student.CoachingRollNumber = newRoll;
                        if (!student.IsSchoolStudent || string.IsNullOrWhiteSpace(student.RollNumber))
                        {
                            student.RollNumber = newRoll;
                        }
                    }
                    else
                    {
                        student.SchoolRollNumber = newRoll;
                        student.RollNumber = newRoll;
                    }
                }

                currentNumber++;
            }
        }

        if (!dto.IsDryRun)
        {
            await _dbContext.SaveChangesAsync();
        }

        int updatedCount = dto.IsDryRun ? 0 : previewItems.Count(p => p.Status != "Unchanged");

        return Ok(new ResequenceRollNumbersResultDto(
            previewItems.Count,
            updatedCount,
            dto.IsDryRun,
            dto.SortRule ?? "alphabetical",
            previewItems
        ));
    }

    // =========================================================================
    // FEATURE: STUDENT & PARENT ERP PORTAL LOGINS
    // =========================================================================

    [HttpGet("{id}/portal-logins")]
    public async Task<ActionResult<StudentPortalLoginInfoDto>> GetStudentPortalLogins(Guid id)
    {
        var student = await _dbContext.Students
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == id);

        if (student == null) return NotFound(new { message = "Student not found." });

        // Retrieve student user if exists (linked via student.UserId)
        string? studentUsername = null;
        bool hasActiveStudentUser = false;
        if (student.UserId.HasValue)
        {
            var sUser = await _dbContext.Users
                .IgnoreQueryFilters()
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == student.UserId.Value && u.TenantId == student.TenantId);
            if (sUser != null)
            {
                studentUsername = sUser.Username;
                hasActiveStudentUser = sUser.IsActive;
            }
        }

        // Retrieve parent user if exists (linked via student.ParentUserId)
        string? parentUsername = null;
        bool hasActiveParentUser = false;
        if (student.ParentUserId.HasValue)
        {
            var pUser = await _dbContext.Users
                .IgnoreQueryFilters()
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == student.ParentUserId.Value && u.TenantId == student.TenantId);
            if (pUser != null)
            {
                parentUsername = pUser.Username;
                hasActiveParentUser = pUser.IsActive;
            }
        }

        // Check if Parent phone is linked to siblings
        var cleanPhone = (student.ParentWhatsAppPhone ?? "").Trim();
        var siblingNames = new List<string>();
        if (!string.IsNullOrWhiteSpace(cleanPhone))
        {
            siblingNames = await _dbContext.Students
                .AsNoTracking()
                .Where(s => s.Id != student.Id && s.IsActive && s.ParentWhatsAppPhone == cleanPhone)
                .Select(s => s.StudentName)
                .ToListAsync();

            // If parent user wasn't directly set on this student, check if another sibling already has a parent user with this phone!
            if (string.IsNullOrEmpty(parentUsername))
            {
                var existingParentByPhone = await _dbContext.Users
                    .AsNoTracking()
                    .FirstOrDefaultAsync(u => (u.PhoneNumber == cleanPhone || u.Username == cleanPhone) &&
                        _dbContext.Students.Any(s => s.ParentUserId == u.Id && s.TenantId == _currentUser.TenantId));
                if (existingParentByPhone != null)
                {
                    parentUsername = existingParentByPhone.Username;
                }
            }
        }

        // Calculate default credentials
        // Student default username: Clean Admission No or Roll No
        string defaultStudUser = !string.IsNullOrWhiteSpace(student.AdmissionNumber)
            ? student.AdmissionNumber.Trim().ToLower().Replace(" ", "").Replace("/", "-")
            : (!string.IsNullOrWhiteSpace(student.RollNumber)
                ? student.RollNumber.Trim().ToLower().Replace(" ", "").Replace("/", "-")
                : $"student.{student.StudentName.ToLower().Replace(" ", "")}");

        // Student default password: DOB in DDMMYYYY or Student@2026
        string defaultStudPass = student.DateOfBirth.HasValue
            ? student.DateOfBirth.Value.ToString("ddMMyyyy")
            : $"Student@{DateTime.UtcNow.Year}";

        // Parent default username: Phone number or parent.name
        string defaultParentUser = !string.IsNullOrWhiteSpace(cleanPhone)
            ? cleanPhone
            : $"parent.{student.ParentName.ToLower().Replace(" ", "")}";

        string defaultParentPass = $"Parent@{DateTime.UtcNow.Year}";

        string classOrBatch = student.Class != null
            ? $"{student.Class.Name}{(student.Section != null ? " - " + student.Section.Name : "")}"
            : (student.Batch != null ? student.Batch.Name : "");

        var result = new StudentPortalLoginInfoDto
        {
            StudentId = student.Id,
            StudentName = student.StudentName,
            RollNumber = student.RollNumber,
            AdmissionNumber = student.AdmissionNumber,
            ClassOrBatch = classOrBatch,
            ParentName = student.ParentName,
            ParentPhone = cleanPhone,
            ProfilePhoto = student.ProfilePhoto,
            HasStudentAccount = hasActiveStudentUser || !string.IsNullOrEmpty(studentUsername),
            StudentUsername = studentUsername,
            DefaultStudentUsername = defaultStudUser,
            DefaultStudentPassword = defaultStudPass,
            HasParentAccount = hasActiveParentUser || !string.IsNullOrEmpty(parentUsername),
            ParentUsername = parentUsername,
            DefaultParentUsername = defaultParentUser,
            DefaultParentPassword = defaultParentPass,
            IsParentLinkedToSiblings = siblingNames.Count > 0,
            SiblingNames = siblingNames
        };

        return Ok(result);
    }

    private async Task<Guid> EnsurePortalRoleIdAsync(Guid tenantId, string roleName)
    {
        var lower = roleName.Trim().ToLowerInvariant();
        var existing = await _dbContext.Roles
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.IsActive &&
                                      (r.Name.ToLower() == lower || r.Name.ToLower().StartsWith(lower + " ")));
        if (existing != null)
        {
            return existing.Id;
        }

        var created = new RoleEntity
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Name = roleName.Trim(),
            Description = $"Standard {roleName.Trim()} portal role",
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };
        _dbContext.Roles.Add(created);
        await _dbContext.SaveChangesAsync();
        return created.Id;
    }

    [HttpPost("{id}/create-portal-login")]
    public async Task<ActionResult<StudentPortalLoginResultDto>> CreateStudentPortalLogin(Guid id, [FromBody] CreateStudentPortalLoginRequestDto dto)
    {
        var student = await _dbContext.Students.FirstOrDefaultAsync(s => s.Id == id);
        if (student == null) return NotFound(new { message = "Student not found." });

        var tenantCode = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .Where(t => t.Id == student.TenantId)
            .Select(t => t.Code)
            .FirstOrDefaultAsync() ?? string.Empty;

        var messages = new List<string>();

        // Find or create real Student Role and Parent Role in this tenant
        var studentRoleId = await EnsurePortalRoleIdAsync(student.TenantId, "Student");
        var parentRoleId = await EnsurePortalRoleIdAsync(student.TenantId, "Parent");

        // 1. Handle Student Account
        if (dto.AccountType == "Student" || dto.AccountType == "Both")
        {
            var rawSUsername = !string.IsNullOrWhiteSpace(dto.StudentUsername)
                ? dto.StudentUsername
                : (!string.IsNullOrWhiteSpace(student.AdmissionNumber) ? student.AdmissionNumber : student.RollNumber ?? "");
            var sUsername = rawSUsername.Trim().TrimStart('@');
            var sPassword = (dto.StudentPassword ?? $"Student@{DateTime.UtcNow.Year}").Trim();

            if (string.IsNullOrWhiteSpace(sUsername))
            {
                return BadRequest(new { message = "Student username is required to create or update student login." });
            }

            string? sPhotoToSet = student.ProfilePhoto;
            if (!string.IsNullOrWhiteSpace(dto.StudentProfilePhoto))
            {
                if (dto.StudentProfilePhoto.StartsWith("data:image"))
                {
                    sPhotoToSet = ImageStorageHelper.SaveBase64Image(dto.StudentProfilePhoto, "students", student.Id.ToString(), _env.ContentRootPath);
                }
                else
                {
                    sPhotoToSet = dto.StudentProfilePhoto.Trim();
                }
                student.ProfilePhoto = sPhotoToSet;
            }

            User? existingUser = null;
            if (student.UserId.HasValue)
            {
                existingUser = await _dbContext.Users
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(u => u.Id == student.UserId.Value);
            }

            if (existingUser != null)
            {
                existingUser.TenantId = student.TenantId;
                existingUser.BranchId ??= student.BranchId ?? _currentUser.BranchId;
                existingUser.FullName = student.StudentName;
                if (string.IsNullOrWhiteSpace(existingUser.PhoneNumber) && !string.IsNullOrWhiteSpace(student.ParentWhatsAppPhone))
                {
                    existingUser.PhoneNumber = student.ParentWhatsAppPhone.Trim();
                }
                existingUser.Role = UserRole.Student;
                existingUser.RoleId = studentRoleId;
                existingUser.IsActive = true;

                if (!string.Equals(existingUser.Username?.Trim(), sUsername, StringComparison.OrdinalIgnoreCase))
                {
                    var isTaken = await _dbContext.Users
                        .IgnoreQueryFilters()
                        .AnyAsync(u => u.Id != existingUser.Id && u.TenantId == student.TenantId && u.Username.Trim().ToLower() == sUsername.ToLower());
                    if (isTaken)
                    {
                        return BadRequest(new { message = $"Student username '{sUsername}' is already taken by another user." });
                    }
                    existingUser.Username = sUsername;
                }
                else
                {
                    existingUser.Username = sUsername;
                }

                if (dto.ResetExistingPassword && !string.IsNullOrWhiteSpace(sPassword))
                {
                    existingUser.PasswordHash = _passwordHasher.HashPassword(sPassword);
                    messages.Add($"Student login '@{sUsername}' password reset and activated.");
                }
                if (!string.IsNullOrEmpty(sPhotoToSet))
                {
                    existingUser.ProfilePhoto = sPhotoToSet;
                }

                if (!string.IsNullOrWhiteSpace(tenantCode))
                {
                    _loginTracker.ClearUserLockouts(tenantCode, sUsername);
                }
            }
            else
            {
                var isTaken = await _dbContext.Users
                    .IgnoreQueryFilters()
                    .AnyAsync(u => u.TenantId == student.TenantId && u.Username.Trim().ToLower() == sUsername.ToLower());
                if (isTaken)
                {
                    return BadRequest(new { message = $"Student username '{sUsername}' is already taken by another user." });
                }

                var newUser = new User
                {
                    TenantId = student.TenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    Username = sUsername,
                    PasswordHash = _passwordHasher.HashPassword(sPassword),
                    FullName = student.StudentName,
                    PhoneNumber = student.ParentWhatsAppPhone,
                    Role = UserRole.Student,
                    RoleId = studentRoleId,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow,
                    ProfilePhoto = sPhotoToSet
                };
                _dbContext.Users.Add(newUser);
                await _dbContext.SaveChangesAsync();

                student.UserId = newUser.Id;
                if (!string.IsNullOrWhiteSpace(tenantCode))
                {
                    _loginTracker.ClearUserLockouts(tenantCode, sUsername);
                }
                messages.Add($"Student login account '@{sUsername}' created.");
            }
        }

        // 2. Handle Parent Account
        if (dto.AccountType == "Parent" || dto.AccountType == "Both")
        {
            var pPhone = (student.ParentWhatsAppPhone ?? "").Trim();
            var pUsername = (!string.IsNullOrWhiteSpace(dto.ParentUsername) ? dto.ParentUsername : pPhone).Trim().TrimStart('@');
            var pPassword = (dto.ParentPassword ?? $"Parent@{DateTime.UtcNow.Year}").Trim();

            if (string.IsNullOrWhiteSpace(pUsername))
            {
                return BadRequest(new { message = "Parent mobile phone / username is required to create parent login." });
            }

            User? existingPUser = null;
            if (student.ParentUserId.HasValue)
            {
                existingPUser = await _dbContext.Users
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(u => u.Id == student.ParentUserId.Value);
            }

            if (existingPUser != null)
            {
                existingPUser.TenantId = student.TenantId;
                existingPUser.BranchId ??= student.BranchId ?? _currentUser.BranchId;
                existingPUser.IsActive = true;
                existingPUser.Role = UserRole.Parent;
                existingPUser.RoleId = parentRoleId;
                if (dto.ResetExistingPassword && !string.IsNullOrWhiteSpace(pPassword))
                {
                    existingPUser.PasswordHash = _passwordHasher.HashPassword(pPassword);
                    messages.Add($"Parent login '@{existingPUser.Username}' password reset and activated.");
                }
                if (!string.IsNullOrWhiteSpace(tenantCode))
                {
                    _loginTracker.ClearUserLockouts(tenantCode, existingPUser.Username);
                }
            }
            else
            {
                // Check if user already exists with this username or phone (e.g. Sibling's parent)
                var linkedParentUser = await _dbContext.Users
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(u =>
                        u.TenantId == student.TenantId &&
                        (u.Username.Trim().ToLower() == pUsername.ToLower() ||
                        (!string.IsNullOrEmpty(pPhone) && u.PhoneNumber == pPhone)) &&
                        _dbContext.Students.Any(s => s.ParentUserId == u.Id && s.TenantId == student.TenantId));

                if (linkedParentUser != null)
                {
                    // Seamless Sibling linking!
                    student.ParentUserId = linkedParentUser.Id;
                    linkedParentUser.IsActive = true;
                    linkedParentUser.RoleId = parentRoleId;
                    if (dto.ResetExistingPassword && !string.IsNullOrWhiteSpace(pPassword))
                    {
                        linkedParentUser.PasswordHash = _passwordHasher.HashPassword(pPassword);
                    }
                    if (!string.IsNullOrWhiteSpace(tenantCode))
                    {
                        _loginTracker.ClearUserLockouts(tenantCode, linkedParentUser.Username);
                    }
                    messages.Add($"Linked to existing parent account '@{linkedParentUser.Username}'.");
                }
                else
                {
                    var newParentUser = new User
                    {
                        TenantId = student.TenantId,
                        BranchId = student.BranchId ?? _currentUser.BranchId,
                        Username = pUsername,
                        PasswordHash = _passwordHasher.HashPassword(pPassword),
                        FullName = student.ParentName,
                        PhoneNumber = pPhone,
                        Role = UserRole.Parent,
                        RoleId = parentRoleId,
                        IsActive = true,
                        CreatedAt = DateTime.UtcNow
                    };
                    _dbContext.Users.Add(newParentUser);
                    await _dbContext.SaveChangesAsync();

                    student.ParentUserId = newParentUser.Id;
                    if (!string.IsNullOrWhiteSpace(tenantCode))
                    {
                        _loginTracker.ClearUserLockouts(tenantCode, pUsername);
                    }
                    messages.Add($"Parent login account '@{pUsername}' created.");
                }
            }
        }

        await _dbContext.SaveChangesAsync();

        // Get updated details
        var updatedInfoResult = await GetStudentPortalLogins(student.Id);
        var updatedInfo = (updatedInfoResult.Result as OkObjectResult)?.Value as StudentPortalLoginInfoDto
            ?? updatedInfoResult.Value;

        return Ok(new StudentPortalLoginResultDto
        {
            Success = true,
            Message = string.Join(" ", messages),
            LoginInfo = updatedInfo!
        });
    }
}


[ApiController]
[Route("api/[controller]")]
[Authorize]
public class BatchesController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    public BatchesController(IIMSERPDbContext dbContext, ICurrentUserService currentUser)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    [HttpGet]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<BatchDto>>> GetBatches([FromQuery] Guid? branchId = null)
    {
        var query = _dbContext.Batches
            .AsNoTracking()
            .Include(b => b.Branch)
            .Include(b => b.Room)
            .Include(b => b.Class)
            .Include(b => b.MentorTeacher)
            .AsQueryable();

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(b => b.BranchId == branchId.Value || b.BranchId == null);
        }
        else if (_currentUser.BranchId.HasValue && _currentUser.BranchId.Value != Guid.Empty)
        {
            query = query.Where(b => b.BranchId == _currentUser.BranchId.Value || b.BranchId == null);
        }

        var list = await query
            .Select(b => new BatchDto(
                b.Id,
                b.Name,
                b.Subject,
                b.AcademicYear,
                b.StandardMonthlyFee,
                b.Students.Count(s => s.IsActive && !s.IsDeleted && s.IsCoachingStudent),
                b.BranchId,
                b.Branch != null ? b.Branch.Name : null,
                b.RoomId,
                b.Room != null ? b.Room.RoomNumber : null,
                "Coaching",
                b.ClassId,
                null,
                null,
                b.Class != null ? b.Class.Name : null,
                b.MentorTeacherId,
                b.MentorTeacher != null ? b.MentorTeacher.FullName : null,
                b.MentorTeacher != null ? b.MentorTeacher.PhoneNumber : null,
                b.Shift ?? "Morning",
                b.StartTime,
                b.EndTime
            )).ToListAsync();

        return Ok(list);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResult<BatchDto>>> GetBatchesPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "name",
        [FromQuery] bool sortDescending = false,
        [FromQuery] string? academicYear = null,
        [FromQuery] Guid? classId = null)
    {
        var query = _dbContext.Batches
            .AsNoTracking()
            .Include(b => b.Branch)
            .Include(b => b.Room)
            .Include(b => b.Class)
            .Include(b => b.MentorTeacher)
            .AsQueryable();

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = query.Where(b => b.ClassId == classId.Value);
        }

        if (!string.IsNullOrWhiteSpace(academicYear))
        {
            query = query.Where(b => b.AcademicYear == academicYear.Trim());
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(b => b.Name.ToLower().Contains(term) ||
                                     b.Subject.ToLower().Contains(term) ||
                                     b.AcademicYear.ToLower().Contains(term) ||
                                     (b.MentorTeacher != null && b.MentorTeacher.FullName.ToLower().Contains(term)) ||
                                     (b.Class != null && b.Class.Name.ToLower().Contains(term)));
        }

        query = (sortBy?.ToLower()) switch
        {
            "class" or "classname" => sortDescending ? query.OrderByDescending(b => b.Class != null ? b.Class.Name : "") : query.OrderBy(b => b.Class != null ? b.Class.Name : ""),
            "subject" => sortDescending ? query.OrderByDescending(b => b.Subject) : query.OrderBy(b => b.Subject),
            "mentor" or "mentorteacher" => sortDescending ? query.OrderByDescending(b => b.MentorTeacher != null ? b.MentorTeacher.FullName : "") : query.OrderBy(b => b.MentorTeacher != null ? b.MentorTeacher.FullName : ""),
            "academicyear" => sortDescending ? query.OrderByDescending(b => b.AcademicYear) : query.OrderBy(b => b.AcademicYear),
            "fee" => sortDescending ? query.OrderByDescending(b => b.StandardMonthlyFee) : query.OrderBy(b => b.StandardMonthlyFee),
            "students" => sortDescending ? query.OrderByDescending(b => b.Students.Count) : query.OrderBy(b => b.Students.Count),
            _ => sortDescending ? query.OrderByDescending(b => b.Name) : query.OrderBy(b => b.Name)
        };

        var totalCount = await query.CountAsync();
        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(b => new BatchDto(
                b.Id,
                b.Name,
                b.Subject,
                b.AcademicYear,
                b.StandardMonthlyFee,
                b.Students.Count(s => s.IsActive && !s.IsDeleted && s.IsCoachingStudent),
                b.BranchId,
                b.Branch != null ? b.Branch.Name : null,
                b.RoomId,
                b.Room != null ? b.Room.RoomNumber : null,
                "Coaching",
                b.ClassId,
                null,
                null,
                b.Class != null ? b.Class.Name : null,
                b.MentorTeacherId,
                b.MentorTeacher != null ? b.MentorTeacher.FullName : null,
                b.MentorTeacher != null ? b.MentorTeacher.PhoneNumber : null,
                b.Shift ?? "Morning",
                b.StartTime,
                b.EndTime
            )).ToListAsync();

        return Ok(new PagedResult<BatchDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<BatchDto>> GetBatchById(Guid id)
    {
        var batch = await _dbContext.Batches
            .AsNoTracking()
            .Include(b => b.Students)
            .Include(b => b.Branch)
            .Include(b => b.Room)
            .Include(b => b.Class)
            .Include(b => b.MentorTeacher)
            .FirstOrDefaultAsync(b => b.Id == id);

        if (batch == null) return NotFound();

        return Ok(new BatchDto(
            batch.Id,
            batch.Name,
            batch.Subject,
            batch.AcademicYear,
            batch.StandardMonthlyFee,
            batch.Students.Count,
            batch.BranchId,
            batch.Branch?.Name,
            batch.RoomId,
            batch.Room?.RoomNumber,
            "Coaching",
            batch.ClassId,
            null,
            null,
            batch.Class?.Name,
            batch.MentorTeacherId,
            batch.MentorTeacher?.FullName,
            batch.MentorTeacher?.PhoneNumber,
            batch.Shift ?? "Morning",
            batch.StartTime,
            batch.EndTime
        ));
    }

    [HttpPost]
    public async Task<ActionResult<BatchDto>> CreateBatch([FromBody] CreateBatchDto dto)
    {
        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;
        if (!targetBranchId.HasValue || targetBranchId.Value == Guid.Empty)
        {
            var mainBranch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.IsMainBranch);
            targetBranchId = mainBranch?.Id;
        }

        var batch = new Batch
        {
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            RoomId = dto.RoomId,
            ClassId = dto.ClassId,
            MentorTeacherId = dto.MentorTeacherId,
            Name = dto.Name,
            Subject = dto.Subject,
            AcademicYear = dto.AcademicYear,
            StandardMonthlyFee = dto.StandardMonthlyFee,
            Shift = !string.IsNullOrWhiteSpace(dto.Shift) ? dto.Shift : "Morning",
            StartTime = dto.StartTime,
            EndTime = dto.EndTime
        };

        _dbContext.Batches.Add(batch);
        await _dbContext.SaveChangesAsync();

        // Bidirectional sync: Auto-create/sync Fee Structure Matrix entry
        await SyncBatchFeeStructureAsync(batch.Id, batch.BranchId, batch.ClassId, batch.StandardMonthlyFee);

        var branchName = (await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == batch.BranchId))?.Name;
        var roomNumber = batch.RoomId.HasValue ? (await _dbContext.Rooms.AsNoTracking().FirstOrDefaultAsync(r => r.Id == batch.RoomId))?.RoomNumber : null;
        var className = batch.ClassId.HasValue ? (await _dbContext.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == batch.ClassId))?.Name : null;
        var mentorTeacher = batch.MentorTeacherId.HasValue ? await _dbContext.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == batch.MentorTeacherId.Value) : null;

        return Ok(new BatchDto(
            batch.Id,
            batch.Name,
            batch.Subject,
            batch.AcademicYear,
            batch.StandardMonthlyFee,
            0,
            batch.BranchId,
            branchName,
            batch.RoomId,
            roomNumber,
            "Coaching",
            batch.ClassId,
            null,
            null,
            className,
            batch.MentorTeacherId,
            mentorTeacher?.FullName,
            mentorTeacher?.PhoneNumber,
            batch.Shift ?? "Morning",
            batch.StartTime,
            batch.EndTime
        ));
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<BatchDto>> UpdateBatch(Guid id, [FromBody] CreateBatchDto dto)
    {
        var batch = await _dbContext.Batches.FindAsync(id);
        if (batch == null) return NotFound();

        batch.Name = dto.Name;
        batch.Subject = dto.Subject;
        batch.AcademicYear = dto.AcademicYear;
        batch.StandardMonthlyFee = dto.StandardMonthlyFee;
        if (dto.BranchId.HasValue && dto.BranchId.Value != Guid.Empty) batch.BranchId = dto.BranchId.Value;
        batch.RoomId = dto.RoomId;
        batch.ClassId = dto.ClassId;
        batch.MentorTeacherId = dto.MentorTeacherId;
        if (!string.IsNullOrWhiteSpace(dto.Shift)) batch.Shift = dto.Shift;
        batch.StartTime = dto.StartTime;
        batch.EndTime = dto.EndTime;

        await _dbContext.SaveChangesAsync();

        // Bidirectional sync: Auto-create/sync Fee Structure Matrix entry
        await SyncBatchFeeStructureAsync(batch.Id, batch.BranchId, batch.ClassId, batch.StandardMonthlyFee);

        var studentCount = await _dbContext.Students.CountAsync(s => s.BatchId == id);
        var branchName = (await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == batch.BranchId))?.Name;
        var roomNumber = batch.RoomId.HasValue ? (await _dbContext.Rooms.AsNoTracking().FirstOrDefaultAsync(r => r.Id == batch.RoomId))?.RoomNumber : null;
        var className = batch.ClassId.HasValue ? (await _dbContext.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == batch.ClassId))?.Name : null;
        var mentorTeacher = batch.MentorTeacherId.HasValue ? await _dbContext.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == batch.MentorTeacherId.Value) : null;

        return Ok(new BatchDto(
            batch.Id,
            batch.Name,
            batch.Subject,
            batch.AcademicYear,
            batch.StandardMonthlyFee,
            studentCount,
            batch.BranchId,
            branchName,
            batch.RoomId,
            roomNumber,
            "Coaching",
            batch.ClassId,
            null,
            null,
            className,
            batch.MentorTeacherId,
            mentorTeacher?.FullName,
            mentorTeacher?.PhoneNumber,
            batch.Shift ?? "Morning",
            batch.StartTime,
            batch.EndTime
        ));
    }

    [HttpPut("timings/bulk")]
    public async Task<IActionResult> UpdateBatchTimingsBulk([FromBody] List<UpdateBatchTimingDto> batchTimings)
    {
        if (batchTimings == null || !batchTimings.Any())
            return BadRequest(new { message = "No batch timing records provided." });

        var batchIds = batchTimings.Select(b => b.BatchId).Distinct().ToList();
        var batches = await _dbContext.Batches
            .Where(b => batchIds.Contains(b.Id) && b.TenantId == _currentUser.TenantId)
            .ToListAsync();

        foreach (var b in batches)
        {
            var update = batchTimings.FirstOrDefault(x => x.BatchId == b.Id);
            if (update != null)
            {
                if (!string.IsNullOrWhiteSpace(update.Shift)) b.Shift = update.Shift;
                b.StartTime = update.StartTime;
                b.EndTime = update.EndTime;
            }
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Batch timings updated successfully.", count = batches.Count });
    }

    [HttpPut("{id}/mentor")]
    public async Task<ActionResult<BatchDto>> AssignBatchMentor(Guid id, [FromBody] AssignBatchMentorDto dto)
    {
        var batch = await _dbContext.Batches
            .Include(b => b.Branch)
            .Include(b => b.Room)
            .Include(b => b.Class)
            .FirstOrDefaultAsync(b => b.Id == id);

        if (batch == null) return NotFound(new { message = "Batch not found." });

        if (dto.MentorTeacherId.HasValue && dto.MentorTeacherId.Value != Guid.Empty)
        {
            var teacherExists = await _dbContext.Teachers.AnyAsync(t => t.Id == dto.MentorTeacherId.Value);
            if (!teacherExists) return BadRequest(new { message = "Selected faculty not found." });
            batch.MentorTeacherId = dto.MentorTeacherId.Value;
        }
        else
        {
            batch.MentorTeacherId = null;
        }

        await _dbContext.SaveChangesAsync();

        Teacher? mentorTeacher = null;
        if (batch.MentorTeacherId.HasValue)
        {
            mentorTeacher = await _dbContext.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == batch.MentorTeacherId.Value);
        }

        var studentCount = await _dbContext.Students.CountAsync(s => s.BatchId == id);
        return Ok(new BatchDto(
            batch.Id,
            batch.Name,
            batch.Subject,
            batch.AcademicYear,
            batch.StandardMonthlyFee,
            studentCount,
            batch.BranchId,
            batch.Branch?.Name,
            batch.RoomId,
            batch.Room?.RoomNumber,
            "Coaching",
            batch.ClassId,
            null,
            null,
            batch.Class?.Name,
            batch.MentorTeacherId,
            mentorTeacher?.FullName,
            mentorTeacher?.PhoneNumber,
            batch.Shift ?? "Morning",
            batch.StartTime,
            batch.EndTime
        ));
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteBatch(Guid id)
    {
        var batch = await _dbContext.Batches
            .Include(b => b.Students)
            .FirstOrDefaultAsync(b => b.Id == id && b.TenantId == _currentUser.TenantId);

        if (batch == null) return NotFound();

        batch.IsDeleted = true;
        batch.DeletedAt = DateTime.UtcNow;
        batch.DeletedBy = _currentUser.UserId;

        // Unassign active students from deleted batch so they are vacant/free to allocate to another batch
        foreach (var student in batch.Students)
        {
            student.BatchId = null;
        }

        await _dbContext.SaveChangesAsync();

        return NoContent();
    }

    [HttpPost("{batchId}/allocate-students")]
    public async Task<IActionResult> AllocateStudentsToBatch(Guid batchId, [FromBody] List<Guid> studentIds)
    {
        var batch = await _dbContext.Batches.FirstOrDefaultAsync(b => b.Id == batchId && b.TenantId == _currentUser.TenantId);
        if (batch == null) return NotFound(new { message = "Batch not found" });

        var students = await _dbContext.Students
            .Where(s => studentIds.Contains(s.Id) && s.TenantId == _currentUser.TenantId)
            .ToListAsync();

        foreach (var student in students)
        {
            student.BatchId = batchId;
            student.IsCoachingStudent = true;
            if (!student.ClassId.HasValue && batch.ClassId.HasValue)
            {
                student.ClassId = batch.ClassId.Value;
            }
        }

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"{students.Count} student(s) successfully allocated to batch '{batch.Name}'." });
    }

    [HttpPost("{batchId}/remove-student/{studentId}")]
    public async Task<IActionResult> RemoveStudentFromBatch(Guid batchId, Guid studentId)
    {
        var student = await _dbContext.Students
            .FirstOrDefaultAsync(s => s.Id == studentId && s.BatchId == batchId && s.TenantId == _currentUser.TenantId);
        if (student == null) return NotFound(new { message = "Student not found in this batch" });

        student.BatchId = null;
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = $"Student '{student.StudentName}' removed from batch." });
    }

    // ─── Bidirectional Fee Sync Helper ─────────────────────────────────────
    /// <summary>
    /// When a Batch is created or its StandardMonthlyFee is updated,
    /// this method ensures the Fee Structure Matrix (ClassFeeStructures)
    /// has a matching entry under the 'COACH' fee head so both sources
    /// stay perfectly in sync — no manual double-entry needed.
    /// </summary>
    private async Task SyncBatchFeeStructureAsync(Guid batchId, Guid? branchId, Guid? classId, decimal standardMonthlyFee)
    {
        try
        {
            // Find the active COACH fee head for this tenant
            var coachHead = await _dbContext.FeeHeads
                .AsNoTracking()
                .FirstOrDefaultAsync(h => h.TenantId == _currentUser.TenantId && h.IsActive &&
                                          (h.Code == "COACH" || h.Code == "COACHING"));

            if (coachHead == null) return; // No COACH fee head seeded yet — skip silently

            if (standardMonthlyFee <= 0) return; // No fee set — skip

            // Check if a ClassFeeStructure entry already exists for this batch + COACH head
            var existing = await _dbContext.ClassFeeStructures
                .FirstOrDefaultAsync(s => s.BatchId == batchId && s.FeeHeadId == coachHead.Id && s.TenantId == _currentUser.TenantId);

            if (existing != null)
            {
                // Update existing record
                existing.Amount = standardMonthlyFee;
                existing.IsActive = true;
                existing.ApplicableMonth = null; // Monthly recurring
            }
            else
            {
                // Create new ClassFeeStructure entry
                var newStructure = new ClassFeeStructure
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = branchId ?? _currentUser.BranchId,
                    ClassId = classId,
                    BatchId = batchId,
                    FeeHeadId = coachHead.Id,
                    Amount = standardMonthlyFee,
                    ApplicableMonth = null, // Monthly recurring
                    IsActive = true
                };
                _dbContext.ClassFeeStructures.Add(newStructure);
            }

            await _dbContext.SaveChangesAsync();
        }
        catch
        {
            // Sync is best-effort; swallow errors to not break Batch CRUD
        }
    }

    #region Coaching Batch Routine & Timetable

    [HttpGet("{batchId}/routine")]
    public async Task<ActionResult<IEnumerable<SectionPeriodRoutineDto>>> GetBatchRoutine(Guid batchId)
    {
        var tenantId = _currentUser.TenantId;
        var batch = await _dbContext.Batches
            .AsNoTracking()
            .Include(b => b.Class)
            .FirstOrDefaultAsync(b => b.Id == batchId && b.TenantId == tenantId);

        if (batch == null) return NotFound(new { message = "Coaching Batch not found." });

        var assignments = await _dbContext.TeacherBatchAssignments
            .AsNoTracking()
            .Include(a => a.Teacher)
            .Where(a => a.BatchId == batchId && a.TenantId == tenantId && a.IsActive)
            .OrderBy(a => a.TimeSlot)
            .ThenBy(a => a.Subject)
            .ToListAsync();

        var list = assignments.Select(a => new SectionPeriodRoutineDto(
            a.Id,
            batch.Id,
            batch.Name,
            batch.ClassId ?? Guid.Empty,
            batch.Class?.Name ?? "Coaching",
            a.TeacherId,
            a.Teacher?.FullName ?? "Unknown",
            a.Teacher?.EmployeeCode ?? "N/A",
            a.Teacher?.PhoneNumber,
            a.Subject,
            a.DaysOfWeek,
            a.TimeSlot,
            false,
            a.AssignedAt
        )).ToList();

        return Ok(list);
    }

    [HttpPost("{batchId}/routine")]
    public async Task<ActionResult<SectionPeriodRoutineDto>> AddBatchPeriod(Guid batchId, [FromBody] CreateSectionPeriodRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var batch = await _dbContext.Batches
            .Include(b => b.Class)
            .FirstOrDefaultAsync(b => b.Id == batchId && b.TenantId == tenantId);

        if (batch == null) return NotFound(new { message = "Coaching Batch not found." });

        var teacher = await _dbContext.Teachers.FirstOrDefaultAsync(t => t.Id == dto.TeacherId && t.TenantId == tenantId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var assignment = new TeacherBatchAssignment
        {
            TenantId = tenantId,
            TeacherId = dto.TeacherId,
            BatchId = batch.Id,
            ClassId = batch.ClassId,
            Subject = dto.Subject.Trim(),
            DaysOfWeek = dto.DaysOfWeek?.Trim(),
            TimeSlot = dto.TimeSlot?.Trim(),
            IsActive = true,
            AssignedAt = DateTime.UtcNow
        };

        _dbContext.TeacherBatchAssignments.Add(assignment);
        await _dbContext.SaveChangesAsync();

        var resultDto = new SectionPeriodRoutineDto(
            assignment.Id,
            batch.Id,
            batch.Name,
            batch.ClassId ?? Guid.Empty,
            batch.Class?.Name ?? "Coaching",
            teacher.Id,
            teacher.FullName,
            teacher.EmployeeCode,
            teacher.PhoneNumber,
            assignment.Subject,
            assignment.DaysOfWeek,
            assignment.TimeSlot,
            false,
            assignment.AssignedAt
        );

        return Ok(resultDto);
    }

    [HttpPut("routine/{assignmentId}")]
    public async Task<ActionResult<SectionPeriodRoutineDto>> UpdateBatchPeriod(Guid assignmentId, [FromBody] CreateSectionPeriodRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var assignment = await _dbContext.TeacherBatchAssignments
            .Include(a => a.Batch)
                .ThenInclude(b => b!.Class)
            .Include(a => a.Teacher)
            .FirstOrDefaultAsync(a => a.Id == assignmentId && a.TenantId == tenantId);

        if (assignment == null) return NotFound(new { message = "Period routine assignment not found." });

        var teacher = await _dbContext.Teachers.FirstOrDefaultAsync(t => t.Id == dto.TeacherId && t.TenantId == tenantId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        assignment.TeacherId = dto.TeacherId;
        assignment.Subject = dto.Subject.Trim();
        assignment.DaysOfWeek = dto.DaysOfWeek?.Trim();
        assignment.TimeSlot = dto.TimeSlot?.Trim();
        assignment.AssignedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync();

        var resultDto = new SectionPeriodRoutineDto(
            assignment.Id,
            assignment.BatchId ?? Guid.Empty,
            assignment.Batch?.Name ?? "Batch",
            assignment.ClassId ?? Guid.Empty,
            assignment.Class?.Name ?? "Coaching",
            teacher.Id,
            teacher.FullName,
            teacher.EmployeeCode,
            teacher.PhoneNumber,
            assignment.Subject,
            assignment.DaysOfWeek,
            assignment.TimeSlot,
            false,
            assignment.AssignedAt
        );

        return Ok(resultDto);
    }

    [HttpDelete("routine/{assignmentId}")]
    public async Task<IActionResult> RemoveBatchPeriod(Guid assignmentId)
    {
        var tenantId = _currentUser.TenantId;
        var assignment = await _dbContext.TeacherBatchAssignments
            .FirstOrDefaultAsync(a => a.Id == assignmentId && a.TenantId == tenantId);

        if (assignment == null) return NotFound(new { message = "Period routine assignment not found." });

        _dbContext.TeacherBatchAssignments.Remove(assignment);
        await _dbContext.SaveChangesAsync();

        return NoContent();
    }

    [HttpGet("{batchId}/timetable")]
    public async Task<ActionResult<StudentWeeklyTimetableDto>> GetBatchTimetable(Guid batchId, [FromQuery] string? dayOfWeek)
    {
        var tenantId = _currentUser.TenantId;
        var batch = await _dbContext.Batches.AsNoTracking()
            .Include(b => b.Class)
            .Include(b => b.Room)
            .Include(b => b.Branch)
            .FirstOrDefaultAsync(b => b.Id == batchId && b.TenantId == tenantId);

        if (batch == null) return NotFound(new { message = "Coaching Batch not found." });

        TimeZoneInfo istTz;
        try { istTz = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { istTz = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        var istNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istTz);
        var currentLiveTimeIst = istNow.ToString("hh:mm tt");
        var todayDow = istNow.DayOfWeek.ToString();
        var todayDate = istNow.Date;

        var assignments = await _dbContext.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Batch)
                .ThenInclude(b => b!.Room)
            .Where(a => a.TenantId == tenantId && a.IsActive && a.BatchId == batchId)
            .ToListAsync();

        var substitutions = await _dbContext.TeacherSubstitutions.AsNoTracking()
            .Include(s => s.SubstituteTeacher)
            .Where(s => s.TenantId == tenantId && s.SubstitutionDate.Date == todayDate && s.Status == "Assigned" && s.BatchId == batchId)
            .ToListAsync();

        var attSettings = await _dbContext.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenantId);
        var coachingPattern = attSettings?.CoachingWeeklyOffPattern ?? attSettings?.StudentWeeklyOffPattern ?? "SundayOnly";
        var daysOfWeekList = WeeklyOffHelper.GetWorkingDaysOfWeek(coachingPattern);
        var defaultDaysLabel = WeeklyOffHelper.GetWorkingShortRangeLabel(coachingPattern);
        var weeklySchedule = new Dictionary<string, List<StudentTimetableSlotDto>>();

        TimeSpan? ParseTime(string? slot, bool isStart)
        {
            if (string.IsNullOrWhiteSpace(slot)) return null;
            var parts = slot.Split(new[] { "-", "–", "to" }, StringSplitOptions.RemoveEmptyEntries);
            string target = isStart ? parts.FirstOrDefault()?.Trim() ?? "" : parts.LastOrDefault()?.Trim() ?? "";
            if (DateTime.TryParse(target, out var dt)) return dt.TimeOfDay;
            if (TimeSpan.TryParse(target, out var ts)) return ts;
            return null;
        }

        List<StudentTimetableSlotDto> BuildSlotsForDay(string dow)
        {
            var isCurrentDay = string.Equals(dow, todayDow, StringComparison.OrdinalIgnoreCase);
            var daySlots = new List<StudentTimetableSlotDto>();

            var matching = assignments.Where(a =>
                string.IsNullOrEmpty(a.DaysOfWeek) ||
                a.DaysOfWeek.Contains(dow, StringComparison.OrdinalIgnoreCase) ||
                (dow.Length >= 3 && a.DaysOfWeek.Contains(dow.Substring(0, 3), StringComparison.OrdinalIgnoreCase))
            ).ToList();

            matching = matching.OrderBy(m => ParseTime(m.TimeSlot, true) ?? TimeSpan.MaxValue)
                               .ThenBy(m => m.TimeSlot)
                               .ToList();

            int periodNum = 1;
            foreach (var a in matching)
            {
                var startTimeSpan = ParseTime(a.TimeSlot, true);
                var endTimeSpan = ParseTime(a.TimeSlot, false);

                bool isLiveNow = false;
                bool isUpcoming = false;
                bool isCompleted = false;

                if (isCurrentDay && startTimeSpan.HasValue && endTimeSpan.HasValue)
                {
                    var nowTs = istNow.TimeOfDay;
                    if (nowTs >= startTimeSpan.Value && nowTs <= endTimeSpan.Value) isLiveNow = true;
                    else if (nowTs < startTimeSpan.Value) isUpcoming = true;
                    else if (nowTs > endTimeSpan.Value) isCompleted = true;
                }

                TeacherSubstitution? sub = null;
                if (isCurrentDay)
                {
                    sub = substitutions.FirstOrDefault(s =>
                        (s.TimeSlot != null && a.TimeSlot != null && s.TimeSlot.Trim().Equals(a.TimeSlot.Trim(), StringComparison.OrdinalIgnoreCase)) ||
                        (!string.IsNullOrEmpty(s.SubjectName) && s.SubjectName.Trim().Equals(a.Subject?.Trim(), StringComparison.OrdinalIgnoreCase))
                    );
                }

                var defaultRoom = a.Batch?.Room?.RoomNumber ?? batch.Room?.RoomNumber;

                daySlots.Add(new StudentTimetableSlotDto(
                    a.Id,
                    periodNum++,
                    a.Subject,
                    a.TimeSlot ?? $"Slot {periodNum - 1}",
                    startTimeSpan?.ToString(@"hh\:mm"),
                    endTimeSpan?.ToString(@"hh\:mm"),
                    a.TeacherId,
                    a.Teacher?.FullName ?? "Faculty",
                    a.Teacher?.PhoneNumber,
                    a.Teacher?.PhotoUrl,
                    false,
                    sub?.RoomNumber ?? defaultRoom ?? "Batch Room",
                    a.DaysOfWeek ?? defaultDaysLabel,
                    "Coaching",
                    isLiveNow,
                    isUpcoming,
                    isCompleted,
                    sub != null,
                    sub?.SubstituteTeacher?.FullName,
                    sub?.Reason,
                    sub?.TopicToCover
                ));
            }
            return daySlots;
        }

        foreach (var day in daysOfWeekList)
        {
            weeklySchedule[day] = BuildSlotsForDay(day);
        }

        var todayPeriods = weeklySchedule.ContainsKey(todayDow) ? weeklySchedule[todayDow] : new List<StudentTimetableSlotDto>();

        var facultyContacts = assignments
            .Where(a => a.Teacher != null)
            .GroupBy(a => a.TeacherId)
            .Select(g =>
            {
                var t = g.First().Teacher!;
                var subjects = string.Join(", ", g.Select(x => x.Subject).Distinct());
                return new StudentFacultyContactDto(
                    t.Id,
                    t.FullName,
                    subjects,
                    t.PhoneNumber,
                    t.Email,
                    t.PhotoUrl,
                    false,
                    batch.Room?.RoomNumber
                );
            }).ToList();

        var result = new StudentWeeklyTimetableDto(
            batch.Id,
            batch.Name,
            batch.Subject ?? "Coaching",
            batch.Class?.Name,
            null,
            batch.Name,
            batch.Branch?.Name,
            null,
            null,
            todayDow,
            currentLiveTimeIst,
            todayPeriods,
            weeklySchedule,
            facultyContacts
        );

        return Ok(result);
    }

    #endregion
}
