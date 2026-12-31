using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/attendance")]
[Authorize]
public class AttendanceController : ControllerBase
{
    private const string ModeSettingsRoute = "/attendance/permissions/mode-settings";
    private const string ManualRoute = "/attendance/permissions/manual";
    private const string BiometricRoute = "/attendance/permissions/biometric";
    private const string MappingRoute = "/attendance/permissions/biometric-mapping";
    private const string CorrectionRoute = "/attendance/permissions/correction";
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IConfiguration _configuration;
    private readonly IMSERP.API.Services.IMenuPermissionService _menuPermissions;
    private readonly IWebHostEnvironment _env;

    private static readonly object _bridgeHashLock = new();
    private static long _cachedBridgeTicks;
    private static long _cachedBridgeLength;
    private static string? _cachedBridgeSha256;

    public AttendanceController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IConfiguration configuration,
        IMSERP.API.Services.IMenuPermissionService menuPermissions,
        IWebHostEnvironment env)
    {
        _db = db;
        _currentUser = currentUser;
        _configuration = configuration;
        _menuPermissions = menuPermissions;
        _env = env;
    }

    [HttpGet("permissions")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<AttendancePermissionsDto>> GetPermissions()
    {
        return Ok(new AttendancePermissionsDto(
            await HasPermissionAsync(ModeSettingsRoute, IMSERP.API.Services.MenuPermissionOperation.Edit),
            await HasPermissionAsync(ManualRoute, IMSERP.API.Services.MenuPermissionOperation.Create),
            await HasPermissionAsync(BiometricRoute, IMSERP.API.Services.MenuPermissionOperation.Create),
            await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit),
            await HasPermissionAsync(CorrectionRoute, IMSERP.API.Services.MenuPermissionOperation.Edit)));
    }

    [HttpGet("settings")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<AttendanceSettingsDto>> GetSettings()
    {
        var settings = await _db.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        return Ok(new AttendanceSettingsDto(
            settings?.StudentMode ?? "Both",
            settings?.TeacherMode ?? "Both",
            settings?.HostelMode ?? "Both",
            settings?.TeacherShiftStartTime ?? "08:00",
            settings?.TeacherShiftEndTime ?? "17:00",
            settings?.TeacherGracePeriodMinutes ?? 15,
            settings?.TeacherHalfDayThresholdMinutes ?? 240,
            settings?.TeacherAllowedLateDaysPerMonth ?? 3,
            settings?.StudentShiftStartTime ?? "08:00",
            settings?.StudentShiftEndTime ?? "14:00",
            settings?.StudentGracePeriodMinutes ?? 15,
            settings?.StudentHalfDayThresholdMinutes ?? 240,
            settings?.StudentAllowedLateDaysPerMonth ?? 3,
            settings?.TeacherWeeklyOffPattern ?? "SundayOnly",
            settings?.StudentWeeklyOffPattern ?? "SundayOnly",
            settings?.EnableStudentAbsenceFine ?? true,
            settings?.AbsenceFineDaysThreshold ?? 3,
            settings?.AbsenceFineAmount ?? 10.00m,
            settings?.AbsenceFineMode ?? "PerBlock",
            settings?.CoachingMode ?? "Both",
            settings?.CoachingWeeklyOffPattern ?? "SundayOnly",
            settings?.CoachingMorningStartTime ?? "07:00",
            settings?.CoachingMorningEndTime ?? "10:00",
            settings?.CoachingMorningGraceMinutes ?? 15,
            settings?.CoachingEveningStartTime ?? "16:00",
            settings?.CoachingEveningEndTime ?? "19:00",
            settings?.CoachingEveningGraceMinutes ?? 15,
            Math.Clamp(settings?.BiometricLookbackDays ?? 2, 1, 30)
        ));
    }

    [HttpGet("mappings")]
    public async Task<ActionResult<IEnumerable<BiometricMappingPersonDto>>> GetMappings()
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit)) return Forbid();

        var rawStudents = await _db.Students.AsNoTracking()
            .Where(s => s.IsActive && !s.IsDeleted)
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch)
            .OrderBy(s => s.StudentName)
            .ToListAsync();

        var rawTeachers = await _db.Teachers.AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.EmployeeCode)
            .ThenBy(t => t.FullName)
            .ToListAsync();

        var usedIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var s in rawStudents)
        {
            if (!string.IsNullOrWhiteSpace(s.BiometricUserId))
                usedIds.Add(s.BiometricUserId.Trim());
        }
        foreach (var t in rawTeachers)
        {
            if (!string.IsNullOrWhiteSpace(t.BiometricUserId))
                usedIds.Add(t.BiometricUserId.Trim());
        }

        var batches = rawStudents.Where(s => s.BatchId != null)
            .Select(s => s.Batch!)
            .DistinctBy(b => b.Id)
            .OrderBy(b => b.Name)
            .ToList();
        var batchIndexMap = batches.Select((b, idx) => new { b.Id, Index = idx + 1 }).ToDictionary(x => x.Id, x => x.Index);

        var (punchByBioId, punchByStudentId, punchByTeacherId) = await GetBiometricEnrollmentLookupAsync();

        var students = new List<BiometricMappingPersonDto>();
        for (int idx = 0; idx < rawStudents.Count; idx++)
        {
            var s = rawStudents[idx];
            var roll = s.IsSchoolStudent && !string.IsNullOrEmpty(s.SchoolRollNumber)
                ? s.SchoolRollNumber
                : (!string.IsNullOrEmpty(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber);
            var stream = s.IsSchoolStudent && s.IsCoachingStudent ? "Both" : (s.IsSchoolStudent ? "School" : "Coaching");

            string suggested = "";
            if (string.IsNullOrWhiteSpace(s.BiometricUserId))
            {
                if (s.IsSchoolStudent)
                {
                    int cCode = GetClassNumericCode(s.Class?.Name);
                    int rNum = ExtractNumericRoll(roll, idx + 1);
                    string candidate = $"{cCode}{rNum:D2}";
                    int offset = 1;
                    while (usedIds.Contains(candidate))
                    {
                        candidate = $"{cCode}{(rNum + offset):D2}";
                        offset++;
                    }
                    suggested = candidate;
                    usedIds.Add(suggested);
                }
                else if (s.IsCoachingStudent || s.BatchId != null)
                {
                    int bIdx = s.BatchId != null && batchIndexMap.TryGetValue(s.BatchId.Value, out int bi) ? bi : 1;
                    int bPrefix = 80 + (bIdx % 10);
                    int rNum = ExtractNumericRoll(roll, idx + 1);
                    string candidate = $"{bPrefix}{rNum:D2}";
                    int offset = 1;
                    while (usedIds.Contains(candidate))
                    {
                        candidate = $"{bPrefix}{(rNum + offset):D2}";
                        offset++;
                    }
                    suggested = candidate;
                    usedIds.Add(suggested);
                }
            }

            var (isEnrolled, lastPunchAt) = ResolveEnrollmentStatus(s.Id, s.BiometricUserId, roll, punchByBioId, punchByStudentId);

            students.Add(new BiometricMappingPersonDto(
                s.Id,
                "Student",
                s.StudentName,
                roll ?? "",
                s.BiometricUserId,
                s.Batch?.Name,
                s.Class?.Name,
                s.Section?.Name,
                stream,
                suggested,
                isEnrolled,
                lastPunchAt,
                ParentName: string.IsNullOrWhiteSpace(s.ParentName) ? null : s.ParentName.Trim(),
                MobileNumber: !string.IsNullOrWhiteSpace(s.ParentWhatsAppPhone) ? s.ParentWhatsAppPhone.Trim() : (string.IsNullOrWhiteSpace(s.EmergencyContactPhone) ? null : s.EmergencyContactPhone.Trim())
            ));
        }

        var teachers = new List<BiometricMappingPersonDto>();
        for (int idx = 0; idx < rawTeachers.Count; idx++)
        {
            var t = rawTeachers[idx];
            string suggested = "";
            if (string.IsNullOrWhiteSpace(t.BiometricUserId))
            {
                int empDigits = ExtractNumericRoll(t.EmployeeCode, idx + 1);
                string candidate = (empDigits > 0 && empDigits < 1000) ? $"9{empDigits:D3}" : $"9{(idx + 1):D3}";
                int offset = 1;
                while (usedIds.Contains(candidate))
                {
                    candidate = $"9{(idx + 1 + offset):D3}";
                    offset++;
                }
                suggested = candidate;
                usedIds.Add(suggested);
            }

            var (isEnrolled, lastPunchAt) = ResolveEnrollmentStatus(t.Id, t.BiometricUserId, t.EmployeeCode, punchByBioId, punchByTeacherId);

            teachers.Add(new BiometricMappingPersonDto(
                t.Id,
                "Teacher",
                t.FullName,
                t.EmployeeCode ?? "",
                t.BiometricUserId,
                null,
                null,
                null,
                null,
                suggested,
                isEnrolled,
                lastPunchAt,
                ResolveStaffRoleLabel(t),
                false,
                MobileNumber: !string.IsNullOrWhiteSpace(t.WhatsAppPhone) ? t.WhatsAppPhone.Trim() : (string.IsNullOrWhiteSpace(t.PhoneNumber) ? null : t.PhoneNumber.Trim())
            ));
        }

        var unlinkedUsers = await GetUnlinkedStaffUsersAsync(rawTeachers);
        int userSeq = rawTeachers.Count + 1;
        foreach (var u in unlinkedUsers)
        {
            string candidate = $"9{userSeq:D3}";
            int offset = 1;
            while (usedIds.Contains(candidate))
            {
                candidate = $"9{(userSeq + offset):D3}";
                offset++;
            }
            usedIds.Add(candidate);
            userSeq++;

            teachers.Add(new BiometricMappingPersonDto(
                u.Id,
                "User",
                u.FullName,
                $"USR-{u.Username}",
                null,
                null,
                null,
                null,
                null,
                candidate,
                false,
                null,
                ResolveErpUserRoleLabel(u),
                true,
                MobileNumber: string.IsNullOrWhiteSpace(u.PhoneNumber) ? null : u.PhoneNumber.Trim()
            ));
        }

        return Ok(students.Concat(teachers).OrderBy(x => x.Name));
    }

    [HttpGet("mappings/paged")]
    public async Task<ActionResult<BiometricMappingPagedResultDto>> GetPagedMappings(
        [FromQuery] string category = "all",       // "coaching" | "school" | "teacher" | "all" | "all_students" | "hybrid"
        [FromQuery] string? searchName = null,
        [FromQuery] string? searchCode = null,
        [FromQuery] string? searchGroup = null,    // inline table filter: batchName, className, sectionName, or staff
        [FromQuery] string? className = null,      // exact Academic Class filter
        [FromQuery] string? sectionName = null,    // exact Section filter
        [FromQuery] string? batchName = null,      // exact Coaching Batch filter
        [FromQuery] string? mappingStatus = null,  // "all" | "mapped" | "unmapped" | "enrolled" | "pending_thumb"
        [FromQuery] string? sortBy = "name",       // "name" | "code" | "group" | "biometricId"
        [FromQuery] string? sortDir = "asc",       // "asc" | "desc"
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25
    )
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit)) return Forbid();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 5, 1000);

        var studentQuery = _db.Students.AsNoTracking()
            .Where(s => s.TenantId == _currentUser.TenantId && s.IsActive && !s.IsDeleted);
        if (_currentUser.BranchId.HasValue)
        {
            studentQuery = studentQuery.Where(s => s.BranchId == null || s.BranchId == _currentUser.BranchId);
        }

        var teacherQuery = _db.Teachers.AsNoTracking()
            .Where(t => t.TenantId == _currentUser.TenantId && t.IsActive);
        if (_currentUser.BranchId.HasValue)
        {
            teacherQuery = teacherQuery.Where(t => t.BranchId == null || t.BranchId == _currentUser.BranchId);
        }

        int allStudentCount = await studentQuery.CountAsync();
        int hybridCount = await studentQuery.CountAsync(s => s.IsSchoolStudent && s.IsCoachingStudent);
        int coachingCount = await studentQuery.CountAsync(s => !s.IsSchoolStudent && (s.IsCoachingStudent || s.BatchId != null));
        int schoolCount = Math.Max(0, allStudentCount - hybridCount - coachingCount);
        var allTeachersForLinkCheck = await _db.Teachers
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => t.TenantId == _currentUser.TenantId)
            .ToListAsync();
        var unlinkedUsersAll = await GetUnlinkedStaffUsersAsync(allTeachersForLinkCheck);
        int pendingUserCount = unlinkedUsersAll.Count;
        int teacherCount = await teacherQuery.CountAsync() + pendingUserCount;

        var sUsed = await studentQuery.Where(s => !string.IsNullOrEmpty(s.BiometricUserId)).Select(s => s.BiometricUserId!).ToListAsync();
        var tUsed = await teacherQuery.Where(t => !string.IsNullOrEmpty(t.BiometricUserId)).Select(t => t.BiometricUserId!).ToListAsync();
        var usedIds = new HashSet<string>(sUsed.Concat(tUsed), StringComparer.OrdinalIgnoreCase);

        var cat = (category ?? "all").Trim().ToLowerInvariant();
        bool includeStudents = cat == "all" || cat == "all_students" || cat == "school" || cat == "coaching" || cat == "hybrid";
        bool includeTeachers = cat == "all" || cat == "teacher";

        var (punchByBioId, punchByStudentId, punchByTeacherId) = await GetBiometricEnrollmentLookupAsync();

        var students = new List<BiometricMappingPersonDto>();
        if (includeStudents)
        {
            var sq = studentQuery;
            if (cat == "school")
            {
                sq = sq.Where(s => (s.IsSchoolStudent && !s.IsCoachingStudent) || (!s.IsSchoolStudent && !s.IsCoachingStudent && s.BatchId == null));
            }
            else if (cat == "coaching")
            {
                sq = sq.Where(s => !s.IsSchoolStudent && (s.IsCoachingStudent || s.BatchId != null));
            }
            else if (cat == "hybrid")
            {
                sq = sq.Where(s => s.IsSchoolStudent && s.IsCoachingStudent);
            }

            var rawStudents = await sq
                .Include(s => s.Class)
                .Include(s => s.Section)
                .Include(s => s.Batch)
                .OrderBy(s => s.StudentName)
                .ToListAsync();

            var batches = rawStudents.Where(s => s.BatchId != null)
                .Select(s => s.Batch!)
                .DistinctBy(b => b.Id)
                .OrderBy(b => b.Name)
                .ToList();
            var batchIndexMap = batches.Select((b, idx) => new { b.Id, Index = idx + 1 }).ToDictionary(x => x.Id, x => x.Index);

            for (int idx = 0; idx < rawStudents.Count; idx++)
            {
                var s = rawStudents[idx];
                var roll = s.IsSchoolStudent && !string.IsNullOrEmpty(s.SchoolRollNumber)
                    ? s.SchoolRollNumber
                    : (!string.IsNullOrEmpty(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber);
                var stream = s.IsSchoolStudent && s.IsCoachingStudent ? "Both" : (s.IsSchoolStudent ? "School" : "Coaching");

                string suggested = "";
                if (string.IsNullOrWhiteSpace(s.BiometricUserId))
                {
                    if (s.IsSchoolStudent)
                    {
                        int cCode = GetClassNumericCode(s.Class?.Name);
                        int rNum = ExtractNumericRoll(roll, idx + 1);
                        string candidate = $"{cCode}{rNum:D2}";
                        int offset = 1;
                        while (usedIds.Contains(candidate))
                        {
                            candidate = $"{cCode}{(rNum + offset):D2}";
                            offset++;
                        }
                        suggested = candidate;
                        usedIds.Add(suggested);
                    }
                    else if (s.IsCoachingStudent || s.BatchId != null)
                    {
                        int bIdx = s.BatchId != null && batchIndexMap.TryGetValue(s.BatchId.Value, out int bi) ? bi : 1;
                        int bPrefix = 80 + (bIdx % 10);
                        int rNum = ExtractNumericRoll(roll, idx + 1);
                        string candidate = $"{bPrefix}{rNum:D2}";
                        int offset = 1;
                        while (usedIds.Contains(candidate))
                        {
                            candidate = $"{bPrefix}{(rNum + offset):D2}";
                            offset++;
                        }
                        suggested = candidate;
                        usedIds.Add(suggested);
                    }
                }

                var (isEnrolled, lastPunchAt) = ResolveEnrollmentStatus(s.Id, s.BiometricUserId, roll, punchByBioId, punchByStudentId);

                students.Add(new BiometricMappingPersonDto(
                    s.Id,
                    "Student",
                    s.StudentName,
                    roll ?? "",
                    s.BiometricUserId,
                    s.Batch?.Name,
                    s.Class?.Name,
                    s.Section?.Name,
                    stream,
                    suggested,
                    isEnrolled,
                    lastPunchAt,
                    ParentName: string.IsNullOrWhiteSpace(s.ParentName) ? null : s.ParentName.Trim(),
                    MobileNumber: !string.IsNullOrWhiteSpace(s.ParentWhatsAppPhone) ? s.ParentWhatsAppPhone.Trim() : (string.IsNullOrWhiteSpace(s.EmergencyContactPhone) ? null : s.EmergencyContactPhone.Trim())
                ));
            }
        }

        var teachers = new List<BiometricMappingPersonDto>();
        if (includeTeachers)
        {
            var rawTeachers = await teacherQuery
                .OrderBy(t => t.EmployeeCode)
                .ThenBy(t => t.FullName)
                .ToListAsync();

            for (int idx = 0; idx < rawTeachers.Count; idx++)
            {
                var t = rawTeachers[idx];
                string suggested = "";
                if (string.IsNullOrWhiteSpace(t.BiometricUserId))
                {
                    int empDigits = ExtractNumericRoll(t.EmployeeCode, idx + 1);
                    string candidate = (empDigits > 0 && empDigits < 1000) ? $"9{empDigits:D3}" : $"9{(idx + 1):D3}";
                    int offset = 1;
                    while (usedIds.Contains(candidate))
                    {
                        candidate = $"9{(idx + 1 + offset):D3}";
                        offset++;
                    }
                    suggested = candidate;
                    usedIds.Add(suggested);
                }

                var (isEnrolled, lastPunchAt) = ResolveEnrollmentStatus(t.Id, t.BiometricUserId, t.EmployeeCode, punchByBioId, punchByTeacherId);

                teachers.Add(new BiometricMappingPersonDto(
                    t.Id,
                    "Teacher",
                    t.FullName,
                    t.EmployeeCode ?? "",
                    t.BiometricUserId,
                    null,
                    null,
                    null,
                    null,
                    suggested,
                    isEnrolled,
                    lastPunchAt,
                    ResolveStaffRoleLabel(t),
                    false,
                    MobileNumber: !string.IsNullOrWhiteSpace(t.WhatsAppPhone) ? t.WhatsAppPhone.Trim() : (string.IsNullOrWhiteSpace(t.PhoneNumber) ? null : t.PhoneNumber.Trim())
                ));
            }

            int uSeq = rawTeachers.Count + 1;
            foreach (var u in unlinkedUsersAll)
            {
                string candidate = $"9{uSeq:D3}";
                int offset = 1;
                while (usedIds.Contains(candidate))
                {
                    candidate = $"9{(uSeq + offset):D3}";
                    offset++;
                }
                usedIds.Add(candidate);
                uSeq++;

                teachers.Add(new BiometricMappingPersonDto(
                    u.Id,
                    "User",
                    u.FullName,
                    $"USR-{u.Username}",
                    null,
                    null,
                    null,
                    null,
                    null,
                    candidate,
                    false,
                    null,
                    ResolveErpUserRoleLabel(u),
                    true,
                    MobileNumber: string.IsNullOrWhiteSpace(u.PhoneNumber) ? null : u.PhoneNumber.Trim()
                ));
            }
        }

        IEnumerable<BiometricMappingPersonDto> combined = students.Concat(teachers);

        if (!string.IsNullOrWhiteSpace(searchName))
        {
            var nameTerm = searchName.Trim().ToLowerInvariant();
            combined = combined.Where(x =>
                (x.Name != null && x.Name.ToLowerInvariant().Contains(nameTerm)) ||
                (x.ParentName != null && x.ParentName.ToLowerInvariant().Contains(nameTerm)) ||
                (x.MobileNumber != null && x.MobileNumber.ToLowerInvariant().Contains(nameTerm)) ||
                (x.StaffRoleLabel != null && x.StaffRoleLabel.ToLowerInvariant().Contains(nameTerm)));
        }

        if (!string.IsNullOrWhiteSpace(searchCode))
        {
            var codeTerm = searchCode.Trim().ToLowerInvariant();
            combined = combined.Where(x => (x.Code ?? "").ToLowerInvariant().Contains(codeTerm));
        }

        if (!string.IsNullOrWhiteSpace(className))
        {
            var clsTerm = className.Trim();
            combined = combined.Where(x => string.Equals(x.ClassName?.Trim(), clsTerm, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(sectionName))
        {
            var secTerm = sectionName.Trim();
            combined = combined.Where(x => string.Equals(x.SectionName?.Trim(), secTerm, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(batchName))
        {
            var batTerm = batchName.Trim();
            combined = combined.Where(x => string.Equals(x.BatchName?.Trim(), batTerm, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(searchGroup))
        {
            var groupTerm = searchGroup.Trim().ToLowerInvariant();
            combined = combined.Where(x =>
                (x.BatchName ?? "").ToLowerInvariant().Contains(groupTerm) ||
                (x.ClassName ?? "").ToLowerInvariant().Contains(groupTerm) ||
                (x.SectionName ?? "").ToLowerInvariant().Contains(groupTerm) ||
                (x.StaffRoleLabel ?? "").ToLowerInvariant().Contains(groupTerm) ||
                ((x.PersonType == "Teacher" || x.PersonType == "User") && "faculty staff teacher admin user".Contains(groupTerm))
            );
        }

        if (!string.IsNullOrWhiteSpace(mappingStatus) && !mappingStatus.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            if (mappingStatus.Equals("mapped", StringComparison.OrdinalIgnoreCase))
            {
                combined = combined.Where(x => !string.IsNullOrEmpty(x.BiometricUserId));
            }
            else if (mappingStatus.Equals("unmapped", StringComparison.OrdinalIgnoreCase))
            {
                combined = combined.Where(x => string.IsNullOrEmpty(x.BiometricUserId));
            }
            else if (mappingStatus.Equals("enrolled", StringComparison.OrdinalIgnoreCase))
            {
                combined = combined.Where(x => x.IsThumbEnrolled);
            }
            else if (mappingStatus.Equals("pending_thumb", StringComparison.OrdinalIgnoreCase))
            {
                combined = combined.Where(x => !x.IsThumbEnrolled);
            }
        }

        var isDesc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        var sortKey = (sortBy ?? "name").Trim().ToLowerInvariant();

        combined = (sortKey, isDesc) switch
        {
            ("name", false) => combined.OrderBy(x => x.Name),
            ("name", true) => combined.OrderByDescending(x => x.Name),
            ("code", false) => combined.OrderBy(x => x.Code),
            ("code", true) => combined.OrderByDescending(x => x.Code),
            ("group", false) => combined.OrderBy(x => x.BatchName ?? x.ClassName ?? (x.PersonType == "Teacher" ? "Staff" : "")),
            ("group", true) => combined.OrderByDescending(x => x.BatchName ?? x.ClassName ?? (x.PersonType == "Teacher" ? "Staff" : "")),
            ("biometricid", false) => combined.OrderBy(x => x.BiometricUserId ?? x.SuggestedBiometricId ?? "ZZZ"),
            ("biometricid", true) => combined.OrderByDescending(x => x.BiometricUserId ?? x.SuggestedBiometricId ?? ""),
            _ => isDesc ? combined.OrderByDescending(x => x.Name) : combined.OrderBy(x => x.Name)
        };

        var totalCount = combined.Count();
        var totalPages = pageSize > 0 ? Math.Max(1, (int)Math.Ceiling(totalCount / (double)pageSize)) : 1;
        if (page > totalPages) page = totalPages;
        var pagedItems = combined.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return Ok(new BiometricMappingPagedResultDto(
            pagedItems,
            totalCount,
            page,
            pageSize,
            totalPages,
            coachingCount,
            schoolCount,
            teacherCount,
            hybridCount,
            allStudentCount,
            pendingUserCount
        ));
    }

    [HttpPut("settings")]
    public async Task<ActionResult<AttendanceSettingsDto>> UpdateSettings([FromBody] AttendanceSettingsDto dto)
    {
        if (!await HasPermissionAsync(ModeSettingsRoute, IMSERP.API.Services.MenuPermissionOperation.Edit))
            return Forbid();

        if (!IsValidMode(dto.StudentMode) || !IsValidMode(dto.TeacherMode) || (!string.IsNullOrEmpty(dto.HostelMode) && !IsValidMode(dto.HostelMode)))
            return BadRequest(new { message = "Mode must be Manual, Biometric, or Both." });

        var settings = await _db.AttendanceSettings.FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        if (settings == null)
        {
            settings = new AttendanceSettings { TenantId = _currentUser.TenantId, BranchId = _currentUser.BranchId };
            _db.AttendanceSettings.Add(settings);
        }
        else if (!settings.BranchId.HasValue && _currentUser.BranchId.HasValue)
        {
            settings.BranchId = _currentUser.BranchId;
        }

        settings.StudentMode = dto.StudentMode;
        settings.TeacherMode = dto.TeacherMode;
        if (!string.IsNullOrWhiteSpace(dto.HostelMode))
        {
            settings.HostelMode = dto.HostelMode;
        }

        // Save dynamic shift & policy settings
        if (!string.IsNullOrWhiteSpace(dto.TeacherShiftStartTime)) settings.TeacherShiftStartTime = dto.TeacherShiftStartTime.Trim();
        if (!string.IsNullOrWhiteSpace(dto.TeacherShiftEndTime)) settings.TeacherShiftEndTime = dto.TeacherShiftEndTime.Trim();
        if (dto.TeacherGracePeriodMinutes >= 0) settings.TeacherGracePeriodMinutes = dto.TeacherGracePeriodMinutes;
        if (dto.TeacherHalfDayThresholdMinutes > 0) settings.TeacherHalfDayThresholdMinutes = dto.TeacherHalfDayThresholdMinutes;
        if (dto.TeacherAllowedLateDaysPerMonth >= 0) settings.TeacherAllowedLateDaysPerMonth = dto.TeacherAllowedLateDaysPerMonth;
        if (!string.IsNullOrWhiteSpace(dto.TeacherWeeklyOffPattern)) settings.TeacherWeeklyOffPattern = dto.TeacherWeeklyOffPattern.Trim();

        if (!string.IsNullOrWhiteSpace(dto.StudentShiftStartTime)) settings.StudentShiftStartTime = dto.StudentShiftStartTime.Trim();
        if (!string.IsNullOrWhiteSpace(dto.StudentShiftEndTime)) settings.StudentShiftEndTime = dto.StudentShiftEndTime.Trim();
        if (dto.StudentGracePeriodMinutes >= 0) settings.StudentGracePeriodMinutes = dto.StudentGracePeriodMinutes;
        if (dto.StudentHalfDayThresholdMinutes > 0) settings.StudentHalfDayThresholdMinutes = dto.StudentHalfDayThresholdMinutes;
        if (dto.StudentAllowedLateDaysPerMonth >= 0) settings.StudentAllowedLateDaysPerMonth = dto.StudentAllowedLateDaysPerMonth;
        if (!string.IsNullOrWhiteSpace(dto.StudentWeeklyOffPattern)) settings.StudentWeeklyOffPattern = dto.StudentWeeklyOffPattern.Trim();

        // Save dynamic student absence fine policy
        settings.EnableStudentAbsenceFine = dto.EnableStudentAbsenceFine;
        settings.AbsenceFineDaysThreshold = dto.AbsenceFineDaysThreshold > 0 ? dto.AbsenceFineDaysThreshold : 3;
        settings.AbsenceFineAmount = dto.AbsenceFineAmount >= 0 ? dto.AbsenceFineAmount : 10.00m;
        settings.AbsenceFineMode = !string.IsNullOrWhiteSpace(dto.AbsenceFineMode) ? dto.AbsenceFineMode.Trim() : "PerBlock";

        // Save dynamic coaching shift policy (Morning & Evening)
        if (!string.IsNullOrWhiteSpace(dto.CoachingMode)) settings.CoachingMode = dto.CoachingMode.Trim();
        if (!string.IsNullOrWhiteSpace(dto.CoachingWeeklyOffPattern)) settings.CoachingWeeklyOffPattern = dto.CoachingWeeklyOffPattern.Trim();
        if (!string.IsNullOrWhiteSpace(dto.CoachingMorningStartTime)) settings.CoachingMorningStartTime = dto.CoachingMorningStartTime.Trim();
        if (!string.IsNullOrWhiteSpace(dto.CoachingMorningEndTime)) settings.CoachingMorningEndTime = dto.CoachingMorningEndTime.Trim();
        if (dto.CoachingMorningGraceMinutes >= 0) settings.CoachingMorningGraceMinutes = dto.CoachingMorningGraceMinutes;
        if (!string.IsNullOrWhiteSpace(dto.CoachingEveningStartTime)) settings.CoachingEveningStartTime = dto.CoachingEveningStartTime.Trim();
        if (!string.IsNullOrWhiteSpace(dto.CoachingEveningEndTime)) settings.CoachingEveningEndTime = dto.CoachingEveningEndTime.Trim();
        if (dto.CoachingEveningGraceMinutes >= 0) settings.CoachingEveningGraceMinutes = dto.CoachingEveningGraceMinutes;
        if (dto.BiometricLookbackDays > 0) settings.BiometricLookbackDays = Math.Clamp(dto.BiometricLookbackDays, 1, 30);

        settings.UpdatedAt = DateTime.UtcNow;

        // Keep LeaveAndAttendancePolicies.LatePenaltyThresholdDays in sync when edited from Shift Settings
        if (dto.TeacherAllowedLateDaysPerMonth >= 0)
        {
            var existingLeavePolicy = await _db.LeaveAndAttendancePolicies
                .FirstOrDefaultAsync(p => p.TenantId == _currentUser.TenantId);
            if (existingLeavePolicy != null)
            {
                existingLeavePolicy.LatePenaltyThresholdDays = settings.TeacherAllowedLateDaysPerMonth;
                existingLeavePolicy.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new AttendanceSettingsDto(
            settings.StudentMode,
            settings.TeacherMode,
            settings.HostelMode,
            settings.TeacherShiftStartTime,
            settings.TeacherShiftEndTime,
            settings.TeacherGracePeriodMinutes,
            settings.TeacherHalfDayThresholdMinutes,
            settings.TeacherAllowedLateDaysPerMonth,
            settings.StudentShiftStartTime,
            settings.StudentShiftEndTime,
            settings.StudentGracePeriodMinutes,
            settings.StudentHalfDayThresholdMinutes,
            settings.StudentAllowedLateDaysPerMonth,
            settings.TeacherWeeklyOffPattern,
            settings.StudentWeeklyOffPattern,
            settings.EnableStudentAbsenceFine,
            settings.AbsenceFineDaysThreshold,
            settings.AbsenceFineAmount,
            settings.AbsenceFineMode,
            settings.CoachingMode,
            settings.CoachingWeeklyOffPattern,
            settings.CoachingMorningStartTime,
            settings.CoachingMorningEndTime,
            settings.CoachingMorningGraceMinutes,
            settings.CoachingEveningStartTime,
            settings.CoachingEveningEndTime,
            settings.CoachingEveningGraceMinutes,
            Math.Clamp(settings.BiometricLookbackDays, 1, 30)
        ));
    }

    [HttpPost("biometric-events")]
    public async Task<IActionResult> ReceiveBiometricEvent([FromBody] BiometricAttendanceEventDto dto)
    {
        if (!await HasPermissionAsync(BiometricRoute, IMSERP.API.Services.MenuPermissionOperation.Create))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.BiometricUserId) || dto.EventTime == default)
            return BadRequest(new { message = "BiometricUserId and EventTime are required." });

        var personType = dto.PersonType.Trim().ToLowerInvariant();
        var settings = await _db.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        var mode = personType == "student" ? settings?.StudentMode :
                   personType == "teacher" ? settings?.TeacherMode :
                   (personType == "hostel" || personType == "hostel_student") ? (settings?.HostelMode ?? "Both") : null;
        if (mode == null) return BadRequest(new { message = "PersonType must be Student, Teacher, or Hostel." });
        if (string.Equals(mode, "Manual", StringComparison.OrdinalIgnoreCase))
            return Conflict(new { message = "Biometric attendance is disabled for this person type." });

        var eventLog = new BiometricEventLog
        {
            TenantId = _currentUser.TenantId,
            DeviceId = Guid.TryParse(dto.DeviceId, out var parsedDeviceId) ? parsedDeviceId : null,
            PersonType = personType,
            BiometricUserId = dto.BiometricUserId,
            EventTime = dto.EventTime,
            DeviceEventId = dto.EventId,
            Status = "Received"
        };
        _db.BiometricEventLogs.Add(eventLog);
        await _db.SaveChangesAsync();

        var indiaTime = TimeZoneInfo.ConvertTimeBySystemTimeZoneId(
            DateTime.SpecifyKind(dto.EventTime, DateTimeKind.Utc), "India Standard Time");

        if (personType == "student")
        {
            var student = await _db.Students.Include(s => s.Batch).FirstOrDefaultAsync(s => s.BiometricUserId == dto.BiometricUserId);
            if (student == null)
            {
                eventLog.Status = "Failed";
                eventLog.ErrorMessage = "No student is mapped to this biometric user ID.";
                await _db.SaveChangesAsync();
                return NotFound(new { message = eventLog.ErrorMessage });
            }

            var record = await _db.StudentAttendances.FirstOrDefaultAsync(a =>
                (dto.EventId != null && a.BiometricEventId == dto.EventId) ||
                (a.StudentId == student.Id && a.AttendanceDate == dto.EventTime.Date));
            if (record == null)
            {
                record = new StudentAttendance { TenantId = _currentUser.TenantId, BranchId = student.BranchId ?? _currentUser.BranchId, StudentId = student.Id, AttendanceDate = dto.EventTime.Date };
                _db.StudentAttendances.Add(record);
            }
            record.Status = TeacherAttendanceStatus.Present;
            record.CaptureSource = "Biometric";
            record.BiometricDeviceId = dto.DeviceId;
            record.BiometricEventId = dto.EventId;
            record.CapturedAt = dto.EventTime;
            record.MarkedBy = "biometric-device";
            if (dto.IsCheckOut)
            {
                record.CheckOutTime = indiaTime.ToString("HH:mm");
            }
            else
            {
                if (string.IsNullOrEmpty(record.CheckInTime))
                {
                    record.CheckInTime = indiaTime.ToString("HH:mm");
                }
                else if (string.IsNullOrEmpty(record.CheckOutTime))
                {
                    record.CheckOutTime = indiaTime.ToString("HH:mm");
                }
            }

            // Solution B: Smart attendance evaluation for student biometric punch
            string shiftScope = student.IsCoachingStudent && !student.IsSchoolStudent
                ? (student.Batch?.Shift ?? (indiaTime.Hour >= 12 ? "coaching_evening" : "coaching_morning"))
                : (student.IsSchoolStudent ? "school" : (student.Batch?.Shift ?? (indiaTime.Hour >= 12 ? "coaching_evening" : "coaching_morning")));

            record.Status = StudentsController.EvaluateStudentSmartAttendanceStatus(
                TeacherAttendanceStatus.Present,
                record.CheckInTime,
                record.CheckOutTime,
                settings,
                shiftScope,
                shiftScope != "school" ? student.Batch?.StartTime : null,
                shiftScope != "school" ? student.Batch?.EndTime : null);

            // If student had approved leave on this date, update remarks noting turnstile attendance
            var approvedStudentLeave = await _db.StudentLeaves.FirstOrDefaultAsync(l =>
                l.TenantId == _currentUser.TenantId &&
                l.StudentId == student.Id &&
                l.Status == "Approved" &&
                l.FromDate.Date <= dto.EventTime.Date &&
                l.ToDate.Date >= dto.EventTime.Date);
            if (approvedStudentLeave != null)
            {
                record.Remarks = $"Present via Biometric Gate/Turnstile. Sanctioned leave overridden by attendance punch.";
            }

            eventLog.Status = "Processed";
            eventLog.AttendanceId = record.Id;
            await _db.SaveChangesAsync();
            return Ok(new { message = "Student biometric attendance captured.", attendanceId = record.Id });
        }

        if (personType == "hostel" || personType == "hostel_student")
        {
            var student = await _db.Students
                .Include(s => s.HostelBed)
                    .ThenInclude(b => b.Room)
                .FirstOrDefaultAsync(s => s.BiometricUserId == dto.BiometricUserId);

            if (student == null)
            {
                eventLog.Status = "Failed";
                eventLog.ErrorMessage = "No student is mapped to this biometric user ID.";
                await _db.SaveChangesAsync();
                return NotFound(new { message = eventLog.ErrorMessage });
            }

            if (!student.IsHostelStudent || student.HostelBed?.Room?.HostelId == null)
            {
                eventLog.Status = "Failed";
                eventLog.ErrorMessage = "Student is not registered as an active hostel resident.";
                await _db.SaveChangesAsync();
                return BadRequest(new { message = eventLog.ErrorMessage });
            }

            var hostelId = student.HostelBed.Room.HostelId;
            var record = await _db.HostelAttendances.FirstOrDefaultAsync(a =>
                (dto.EventId != null && a.BiometricEventId == dto.EventId) ||
                (a.StudentId == student.Id && a.AttendanceDate == dto.EventTime.Date));

            if (record == null)
            {
                record = new HostelAttendance
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = student.BranchId ?? _currentUser.BranchId,
                    StudentId = student.Id,
                    HostelId = hostelId,
                    AttendanceDate = dto.EventTime.Date,
                    RollCallShift = "Night"
                };
                _db.HostelAttendances.Add(record);
            }

            record.Status = "Present";
            record.CaptureSource = "Biometric";
            record.BiometricDeviceId = dto.DeviceId;
            record.BiometricEventId = dto.EventId;
            record.CapturedAt = dto.EventTime;
            record.PunchTime = indiaTime.ToString("HH:mm");
            record.MarkedBy = "biometric-turnstile";

            eventLog.Status = "Processed";
            eventLog.AttendanceId = record.Id;
            await _db.SaveChangesAsync();
            return Ok(new { message = "Hostel resident biometric attendance captured.", attendanceId = record.Id, student = student.StudentName });
        }

        var teacher = await _db.Teachers.Include(t => t.BatchAssignments).ThenInclude(a => a.Batch).FirstOrDefaultAsync(t => t.BiometricUserId == dto.BiometricUserId);
        if (teacher == null)
        {
            eventLog.Status = "Failed";
            eventLog.ErrorMessage = "No teacher is mapped to this biometric user ID.";
            await _db.SaveChangesAsync();
            return NotFound(new { message = eventLog.ErrorMessage });
        }

        var todayTeacherRecords = await _db.TeacherAttendances
            .Where(a => a.TeacherId == teacher.Id && a.AttendanceDate == indiaTime.Date)
            .ToListAsync();
        var (resolvedTeacherStream, _) = ResolveBiometricTeacherStream(teacher, indiaTime, settings, todayTeacherRecords);

        var teacherRecord = await _db.TeacherAttendances.FirstOrDefaultAsync(a =>
            (dto.EventId != null && a.BiometricEventId == dto.EventId) ||
            (a.TeacherId == teacher.Id && a.AttendanceDate == indiaTime.Date && a.Stream == resolvedTeacherStream));
        if (teacherRecord == null)
        {
            teacherRecord = new TeacherAttendance
            {
                TenantId = _currentUser.TenantId,
                BranchId = teacher.BranchId ?? _currentUser.BranchId,
                TeacherId = teacher.Id,
                AttendanceDate = indiaTime.Date,
                Stream = resolvedTeacherStream
            };
            _db.TeacherAttendances.Add(teacherRecord);
        }

        teacherRecord.Status = TeacherAttendanceStatus.Present;
        teacherRecord.CaptureSource = "Biometric";
        teacherRecord.BiometricDeviceId = dto.DeviceId;
        teacherRecord.BiometricEventId = dto.EventId;
        teacherRecord.CapturedAt = dto.EventTime;
        teacherRecord.MarkedBy = "biometric-device";
        if (dto.IsCheckOut)
            teacherRecord.CheckOutTime = indiaTime.ToString("HH:mm");
        else
            teacherRecord.CheckInTime ??= indiaTime.ToString("HH:mm");

        // Dynamic smart attendance evaluation strictly scoped to the record's resolved Stream + CheckInTime
        teacherRecord.Status = TeachersController.EvaluateSmartAttendanceStatus(
            TeacherAttendanceStatus.Present,
            teacherRecord.CheckInTime,
            teacherRecord.CheckOutTime,
            settings,
            teacherRecord.Stream);

        // Biometric Conflict Resolution: Check if teacher had an approved leave on this date
        var approvedLeave = await _db.TeacherLeaves.FirstOrDefaultAsync(l =>
            l.TenantId == _currentUser.TenantId &&
            l.TeacherId == teacher.Id &&
            (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) &&
            l.FromDate.Date <= indiaTime.Date &&
            l.ToDate.Date >= indiaTime.Date &&
            !(l.IsCancellationApproved == true &&
              l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
              indiaTime.Date >= l.CancellationFromDate.Value.Date &&
              indiaTime.Date <= l.CancellationToDate.Value.Date));

        var policy = await _db.LeaveAndAttendancePolicies.AsNoTracking()
            .FirstOrDefaultAsync(p => p.TenantId == _currentUser.TenantId);
        bool autoCancelLeave = policy?.AutoCancelLeaveOnBiometricPunch ?? true;

        if (approvedLeave != null && autoCancelLeave)
        {
            approvedLeave.Status = LeaveStatus.OverriddenByPunch;
            teacherRecord.Remarks = $"Present via Biometric Punch. Sanctioned {approvedLeave.LeaveType} overridden and leave balance quota restored.";
        }

        await _db.SaveChangesAsync();
        eventLog.Status = "Processed";
        eventLog.AttendanceId = teacherRecord.Id;
        await _db.SaveChangesAsync();
        return Ok(new { message = "Teacher biometric attendance captured.", attendanceId = teacherRecord.Id });
    }

    [HttpPut("mappings/{personType}/{personId:guid}")]
    public async Task<IActionResult> UpdateBiometricMapping(string personType, Guid personId, [FromBody] BiometricMappingDto dto)
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.BiometricUserId))
            return BadRequest(new { message = "BiometricUserId is required." });

        var trimmedId = dto.BiometricUserId.Trim();

        if (personType.Equals("student", StringComparison.OrdinalIgnoreCase))
        {
            var student = await _db.Students.FirstOrDefaultAsync(s => s.Id == personId && !s.IsDeleted);
            if (student == null) return NotFound(new { message = "Student not found." });

            var duplicateStudent = await _db.Students.AnyAsync(s => s.Id != personId && !s.IsDeleted && s.BiometricUserId == trimmedId);
            if (duplicateStudent)
            {
                return BadRequest(new { message = $"Biometric ID '{trimmedId}' is already assigned to another active student." });
            }

            var duplicateTeacher = await _db.Teachers.AnyAsync(t => t.IsActive && t.BiometricUserId == trimmedId);
            if (duplicateTeacher)
            {
                return BadRequest(new { message = $"Biometric ID '{trimmedId}' is already assigned to a staff/teacher member." });
            }

            student.BiometricUserId = trimmedId;
        }
        else if (personType.Equals("teacher", StringComparison.OrdinalIgnoreCase))
        {
            var teacher = await _db.Teachers.FirstOrDefaultAsync(t => t.Id == personId && t.IsActive);
            if (teacher == null) return NotFound(new { message = "Teacher not found." });

            var duplicateTeacher = await _db.Teachers.AnyAsync(t => t.Id != personId && t.IsActive && t.BiometricUserId == trimmedId);
            if (duplicateTeacher)
            {
                return BadRequest(new { message = $"Biometric ID '{trimmedId}' is already assigned to another teacher." });
            }

            var duplicateStudent = await _db.Students.AnyAsync(s => !s.IsDeleted && s.BiometricUserId == trimmedId);
            if (duplicateStudent)
            {
                return BadRequest(new { message = $"Biometric ID '{trimmedId}' is already assigned to a student." });
            }

            teacher.BiometricUserId = trimmedId;
        }
        else if (personType.Equals("user", StringComparison.OrdinalIgnoreCase))
        {
            var user = await _db.Users
                .Include(u => u.AssignedRole)
                .FirstOrDefaultAsync(u => u.Id == personId && u.TenantId == _currentUser.TenantId && u.IsActive);
            if (user == null) return NotFound(new { message = "ERP User not found." });

            var duplicateTeacher = await _db.Teachers.AnyAsync(t => t.IsActive && t.UserId != user.Id && t.BiometricUserId == trimmedId);
            if (duplicateTeacher)
            {
                return BadRequest(new { message = $"Biometric ID '{trimmedId}' is already assigned to another staff member." });
            }

            var duplicateStudent = await _db.Students.AnyAsync(s => !s.IsDeleted && s.BiometricUserId == trimmedId);
            if (duplicateStudent)
            {
                return BadRequest(new { message = $"Biometric ID '{trimmedId}' is already assigned to a student." });
            }

            var usedIds = await GetAllUsedBiometricIdsAsync();
            await EnrollUserIntoStaffAsync(user, usedIds, trimmedId);
            await _db.SaveChangesAsync();
            return NoContent();
        }
        else
        {
            return BadRequest(new { message = "PersonType must be Student, Teacher, or User." });
        }

        await _db.SaveChangesAsync();
        return NoContent();
    }

    public record ToggleThumbEnrollmentRequest(bool Enrolled, string? BiometricUserId = null);

    [HttpPost("mappings/{personType}/{personId:guid}/toggle-thumb")]
    public async Task<IActionResult> ToggleThumbEnrollment(string personType, Guid personId, [FromBody] ToggleThumbEnrollmentRequest dto)
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit))
            return Forbid();

        string? bioId = dto.BiometricUserId?.Trim();
        string personName = "";

        if (personType.Equals("student", StringComparison.OrdinalIgnoreCase))
        {
            var student = await _db.Students.FirstOrDefaultAsync(s => s.Id == personId && !s.IsDeleted);
            if (student == null) return NotFound(new { message = "Student not found." });

            personName = student.StudentName;
            if (string.IsNullOrWhiteSpace(student.BiometricUserId) && !string.IsNullOrWhiteSpace(bioId))
            {
                var dupS = await _db.Students.AnyAsync(s => s.Id != personId && !s.IsDeleted && s.BiometricUserId == bioId);
                var dupT = await _db.Teachers.AnyAsync(t => t.IsActive && t.BiometricUserId == bioId);
                if (!dupS && !dupT)
                {
                    student.BiometricUserId = bioId;
                }
            }
            bioId = !string.IsNullOrWhiteSpace(student.BiometricUserId) ? student.BiometricUserId.Trim() : bioId;
        }
        else if (personType.Equals("teacher", StringComparison.OrdinalIgnoreCase))
        {
            var teacher = await _db.Teachers.FirstOrDefaultAsync(t => t.Id == personId && t.IsActive);
            if (teacher == null) return NotFound(new { message = "Teacher not found." });

            personName = teacher.FullName;
            if (string.IsNullOrWhiteSpace(teacher.BiometricUserId) && !string.IsNullOrWhiteSpace(bioId))
            {
                var dupT = await _db.Teachers.AnyAsync(t => t.Id != personId && t.IsActive && t.BiometricUserId == bioId);
                var dupS = await _db.Students.AnyAsync(s => !s.IsDeleted && s.BiometricUserId == bioId);
                if (!dupT && !dupS)
                {
                    teacher.BiometricUserId = bioId;
                }
            }
            bioId = !string.IsNullOrWhiteSpace(teacher.BiometricUserId) ? teacher.BiometricUserId.Trim() : bioId;
        }
        else if (personType.Equals("user", StringComparison.OrdinalIgnoreCase))
        {
            var user = await _db.Users
                .Include(u => u.AssignedRole)
                .FirstOrDefaultAsync(u => u.Id == personId && u.TenantId == _currentUser.TenantId && u.IsActive);
            if (user == null) return NotFound(new { message = "ERP User not found." });

            var usedIds = await GetAllUsedBiometricIdsAsync();
            var enrolled = await EnrollUserIntoStaffAsync(user, usedIds, bioId);
            personType = "teacher";
            personName = enrolled.FullName;
            bioId = enrolled.BiometricUserId;
        }
        else
        {
            return BadRequest(new { message = "PersonType must be Student, Teacher, or User." });
        }

        if (string.IsNullOrWhiteSpace(bioId))
        {
            return BadRequest(new { message = "Please assign a Biometric Device ID first before marking thumb enrollment." });
        }

        var enrollEventId = $"THUMB-ENROLLED-{bioId}";

        // Migrate any legacy plain "THUMB-ENROLLED" log so it never blocks the unique index
        var legacyLogs = await _db.BiometricEventLogs
            .Where(e => e.TenantId == _currentUser.TenantId && e.DeviceEventId == "THUMB-ENROLLED")
            .ToListAsync();
        foreach (var leg in legacyLogs)
        {
            leg.DeviceEventId = $"THUMB-ENROLLED-{leg.BiometricUserId}";
        }

        var existingManualLogs = await _db.BiometricEventLogs
            .Where(e => e.TenantId == _currentUser.TenantId &&
                        e.BiometricUserId == bioId &&
                        (e.DeviceEventId == enrollEventId || e.DeviceEventId == "THUMB-ENROLLED" || e.Status == "Enrolled"))
            .ToListAsync();

        if (dto.Enrolled)
        {
            if (existingManualLogs.Count == 0 && !legacyLogs.Any(l => l.BiometricUserId == bioId))
            {
                _db.BiometricEventLogs.Add(new BiometricEventLog
                {
                    TenantId = _currentUser.TenantId,
                    PersonType = personType.ToLowerInvariant(),
                    BiometricUserId = bioId,
                    EventTime = DateTime.UtcNow,
                    DeviceEventId = enrollEventId,
                    Status = "Enrolled",
                    ErrorMessage = $"Thumb enrollment verified for {personName}"
                });
            }
        }
        else
        {
            if (existingManualLogs.Count > 0)
            {
                _db.BiometricEventLogs.RemoveRange(existingManualLogs);
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new
        {
            enrolled = dto.Enrolled,
            biometricUserId = bioId,
            lastBiometricPunchAt = dto.Enrolled ? DateTime.SpecifyKind(DateTime.UtcNow, DateTimeKind.Utc) : (DateTime?)null
        });
    }

    private async Task<(Dictionary<string, DateTime> ByBioId, Dictionary<Guid, DateTime> ByStudentId, Dictionary<Guid, DateTime> ByTeacherId)> GetBiometricEnrollmentLookupAsync()
    {
        var eventLogs = await _db.BiometricEventLogs.AsNoTracking()
            .Where(e => e.TenantId == _currentUser.TenantId &&
                        !string.IsNullOrEmpty(e.BiometricUserId) &&
                        e.Status != "Unmapped")
            .Select(e => new { e.BiometricUserId, e.EventTime })
            .ToListAsync();

        var byBioId = new Dictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
        foreach (var log in eventLogs)
        {
            var key = log.BiometricUserId.Trim();
            var utcTime = DateTime.SpecifyKind(log.EventTime, DateTimeKind.Utc);
            if (!byBioId.TryGetValue(key, out var existing) || utcTime > existing)
            {
                byBioId[key] = utcTime;
            }
        }

        var studentPunches = await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.TenantId == _currentUser.TenantId &&
                        (a.MarkedBy == "biometric-hikvision" ||
                         (a.CaptureSource != null && (a.CaptureSource.Contains("Hikvision") || a.CaptureSource.Contains("Biometric")))))
            .GroupBy(a => a.StudentId)
            .Select(g => new { StudentId = g.Key, LastAt = g.Max(x => x.CapturedAt ?? x.AttendanceDate) })
            .ToListAsync();

        var byStudentId = studentPunches.ToDictionary(
            x => x.StudentId,
            x => DateTime.SpecifyKind(x.LastAt, DateTimeKind.Utc));

        var teacherPunches = await _db.TeacherAttendances.AsNoTracking()
            .Where(a => a.TenantId == _currentUser.TenantId &&
                        (a.MarkedBy == "biometric-hikvision" ||
                         (a.CaptureSource != null && (a.CaptureSource.Contains("Hikvision") || a.CaptureSource.Contains("Biometric")))))
            .GroupBy(a => a.TeacherId)
            .Select(g => new { TeacherId = g.Key, LastAt = g.Max(x => x.CapturedAt ?? x.AttendanceDate) })
            .ToListAsync();

        var byTeacherId = teacherPunches.ToDictionary(
            x => x.TeacherId,
            x => DateTime.SpecifyKind(x.LastAt, DateTimeKind.Utc));

        return (byBioId, byStudentId, byTeacherId);
    }

    private static (bool IsEnrolled, DateTime? LastPunchAt) ResolveEnrollmentStatus(
        Guid personId,
        string? biometricUserId,
        string? code,
        Dictionary<string, DateTime> byBioId,
        Dictionary<Guid, DateTime> byPersonId)
    {
        DateTime? latest = null;

        if (!string.IsNullOrWhiteSpace(biometricUserId) && byBioId.TryGetValue(biometricUserId.Trim(), out var dtBio))
        {
            latest = dtBio;
        }
        if (!string.IsNullOrWhiteSpace(code) && byBioId.TryGetValue(code.Trim(), out var dtCode))
        {
            if (!latest.HasValue || dtCode > latest.Value)
                latest = dtCode;
        }
        if (byPersonId.TryGetValue(personId, out var dtPerson))
        {
            if (!latest.HasValue || dtPerson > latest.Value)
                latest = dtPerson;
        }

        return (latest.HasValue, latest);
    }

    private static string ResolveErpUserRoleLabel(User u)
    {
        if (!string.IsNullOrWhiteSpace(u.AssignedRole?.Name))
            return u.AssignedRole.Name.Trim();
        return u.Role switch
        {
            UserRole.InstituteAdmin => "Admin / Director",
            UserRole.HR => "HR & Operations",
            _ => u.Role.ToString()
        };
    }

    private static string ResolveStaffRoleLabel(Teacher t)
    {
        var desig = t.Designation?.Trim();
        if (t.StaffType == StaffType.Teaching)
        {
            var blob = $"{t.Designation} {t.Department}".ToLowerInvariant();
            if (blob.Contains("principal") || blob.Contains("director") || blob.Contains("admin") ||
                blob.Contains("account") || blob.Contains("clerk") || blob.Contains("peon") ||
                blob.Contains("sweeper") || blob.Contains("reception") || blob.Contains("guard") ||
                blob.Contains("driver") || blob.Contains("cleaner") || blob.Contains("helper") ||
                blob.Contains("librarian") || blob.Contains("attendant") || blob.Contains("watchman"))
            {
                return !string.IsNullOrWhiteSpace(desig) ? desig : "Non-Teaching Staff";
            }
            if (!string.IsNullOrWhiteSpace(desig) && !string.Equals(desig, "Faculty", StringComparison.OrdinalIgnoreCase))
            {
                return desig;
            }
            return "Teacher";
        }
        return !string.IsNullOrWhiteSpace(desig)
            ? desig
            : (!string.IsNullOrWhiteSpace(t.Department) ? t.Department.Trim() : "Non-Teaching Staff");
    }

    private static string NormalizeLast10Phone(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var d = new string(raw.Where(char.IsDigit).ToArray());
        return d.Length > 10 ? d[^10..] : d;
    }

    private async Task<List<User>> GetUnlinkedStaffUsersAsync(List<Teacher> existingTeachers)
    {
        var linkedUserIds = existingTeachers
            .Where(t => t.UserId.HasValue)
            .Select(t => t.UserId!.Value)
            .ToHashSet();

        // Only match an unlinked legacy Teacher row if BOTH Name AND (Email or Phone) match — never hide distinct users sharing school phone/email
        var unlinkedTeachers = existingTeachers
            .Where(t => !t.UserId.HasValue && t.IsActive)
            .ToList();

        var query = _db.Users
            .AsNoTracking()
            .Include(u => u.AssignedRole)
            .Where(u => u.TenantId == _currentUser.TenantId &&
                        u.IsActive &&
                        u.Role != UserRole.SuperAdmin &&
                        u.Role != UserRole.Parent &&
                        u.Role != UserRole.Student);

        if (_currentUser.BranchId.HasValue)
        {
            query = query.Where(u => u.BranchId == null || u.BranchId == _currentUser.BranchId);
        }

        var users = await query.OrderBy(u => u.FullName).ToListAsync();
        return users.Where(u =>
        {
            var roleName = (u.AssignedRole?.Name ?? "").Trim().ToLowerInvariant();
            if (roleName == "student" || roleName == "parent" || roleName == "superadmin")
                return false;
            if (linkedUserIds.Contains(u.Id))
                return false;

            var uName = (u.FullName ?? "").Trim();
            var uEmail = (u.Email ?? "").Trim();
            var uPhone10 = NormalizeLast10Phone(u.PhoneNumber);

            var legacyMatch = unlinkedTeachers.Any(t =>
                string.Equals((t.FullName ?? "").Trim(), uName, StringComparison.OrdinalIgnoreCase) &&
                ((!string.IsNullOrEmpty(uEmail) && string.Equals((t.Email ?? "").Trim(), uEmail, StringComparison.OrdinalIgnoreCase)) ||
                 (uPhone10.Length == 10 && NormalizeLast10Phone(t.PhoneNumber) == uPhone10)));

            return !legacyMatch;
        }).ToList();
    }

    private async Task<HashSet<string>> GetAllUsedBiometricIdsAsync()
    {
        var tUsed = await _db.Teachers
            .IgnoreQueryFilters()
            .Where(t => t.TenantId == _currentUser.TenantId && !string.IsNullOrEmpty(t.BiometricUserId))
            .Select(t => t.BiometricUserId!)
            .ToListAsync();
        var sUsed = await _db.Students
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == _currentUser.TenantId && !string.IsNullOrEmpty(s.BiometricUserId))
            .Select(s => s.BiometricUserId!)
            .ToListAsync();
        var used = new HashSet<string>(tUsed.Concat(sUsed), StringComparer.OrdinalIgnoreCase);
        foreach (var lt in _db.Teachers.Local)
        {
            if (!string.IsNullOrWhiteSpace(lt.BiometricUserId)) used.Add(lt.BiometricUserId.Trim());
        }
        foreach (var ls in _db.Students.Local)
        {
            if (!string.IsNullOrWhiteSpace(ls.BiometricUserId)) used.Add(ls.BiometricUserId.Trim());
        }
        return used;
    }

    private async Task<Teacher> EnrollUserIntoStaffAsync(
        User user,
        HashSet<string> usedBioIds,
        string? preferredBiometricId = null,
        HashSet<string>? usedEmpCodes = null,
        HashSet<string>? usedPhones = null)
    {
        var userFullName = (user.FullName ?? "").Trim();
        var existingStaff = await _db.Teachers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.TenantId == _currentUser.TenantId && t.UserId == user.Id);

        if (existingStaff == null && !string.IsNullOrWhiteSpace(userFullName))
        {
            var uEmailLower = (user.Email ?? "").Trim().ToLower();
            var uPhone10 = NormalizeLast10Phone(user.PhoneNumber);
            var candidates = await _db.Teachers
                .IgnoreQueryFilters()
                .Where(t => t.TenantId == _currentUser.TenantId &&
                            t.UserId == null &&
                            (!_currentUser.BranchId.HasValue || t.BranchId == null || t.BranchId == _currentUser.BranchId.Value) &&
                            t.FullName.ToLower() == userFullName.ToLower())
                .ToListAsync();

            existingStaff = candidates.FirstOrDefault(t =>
                (!string.IsNullOrEmpty(uEmailLower) && string.Equals((t.Email ?? "").Trim(), uEmailLower, StringComparison.OrdinalIgnoreCase)) ||
                (uPhone10.Length == 10 && NormalizeLast10Phone(t.PhoneNumber) == uPhone10));
        }

        string AssignUniqueBioId()
        {
            if (!string.IsNullOrWhiteSpace(preferredBiometricId) && !usedBioIds.Contains(preferredBiometricId.Trim()))
            {
                var chosen = preferredBiometricId.Trim();
                usedBioIds.Add(chosen);
                return chosen;
            }
            int num = 9001;
            while (usedBioIds.Contains(num.ToString())) num++;
            var candidate = num.ToString();
            usedBioIds.Add(candidate);
            return candidate;
        }

        if (existingStaff != null)
        {
            existingStaff.UserId = user.Id;
            existingStaff.IsActive = true;
            if (!string.IsNullOrWhiteSpace(preferredBiometricId))
            {
                existingStaff.BiometricUserId = preferredBiometricId.Trim();
                usedBioIds.Add(existingStaff.BiometricUserId);
            }
            else if (string.IsNullOrWhiteSpace(existingStaff.BiometricUserId))
            {
                existingStaff.BiometricUserId = AssignUniqueBioId();
            }
            return existingStaff;
        }

        if (usedEmpCodes == null)
        {
            var dbCodes = await _db.Teachers
                .IgnoreQueryFilters()
                .Where(t => t.TenantId == _currentUser.TenantId && !string.IsNullOrEmpty(t.EmployeeCode))
                .Select(t => t.EmployeeCode)
                .ToListAsync();
            usedEmpCodes = new HashSet<string>(dbCodes, StringComparer.OrdinalIgnoreCase);
        }
        foreach (var lt in _db.Teachers.Local)
        {
            if (!string.IsNullOrWhiteSpace(lt.EmployeeCode)) usedEmpCodes.Add(lt.EmployeeCode.Trim());
        }

        if (usedPhones == null)
        {
            var dbPhones = await _db.Teachers
                .IgnoreQueryFilters()
                .Where(t => t.TenantId == _currentUser.TenantId && !string.IsNullOrEmpty(t.PhoneNumber))
                .Select(t => t.PhoneNumber)
                .ToListAsync();
            usedPhones = new HashSet<string>(dbPhones, StringComparer.OrdinalIgnoreCase);
        }
        foreach (var lt in _db.Teachers.Local)
        {
            if (!string.IsNullOrWhiteSpace(lt.PhoneNumber)) usedPhones.Add(lt.PhoneNumber.Trim());
        }

        var roleLabel = ResolveErpUserRoleLabel(user);
        var isAdminRole = user.Role == UserRole.InstituteAdmin ||
                          (user.AssignedRole?.Name?.Contains("admin", StringComparison.OrdinalIgnoreCase) ?? false) ||
                          (user.AssignedRole?.Name?.Contains("director", StringComparison.OrdinalIgnoreCase) ?? false) ||
                          (user.AssignedRole?.Name?.Contains("principal", StringComparison.OrdinalIgnoreCase) ?? false);
        var isTeachingRole = !isAdminRole &&
                             (string.Equals(roleLabel, "Teacher", StringComparison.OrdinalIgnoreCase) ||
                              roleLabel.Contains("faculty", StringComparison.OrdinalIgnoreCase));

        var prefix = isAdminRole ? "ADM" : (isTeachingRole ? "TCH" : "STF");
        int seqNum = usedEmpCodes.Count + 1;
        var empCode = $"{prefix}-{seqNum:D3}";
        while (usedEmpCodes.Contains(empCode))
        {
            seqNum++;
            empCode = $"{prefix}-{seqNum:D3}";
        }
        usedEmpCodes.Add(empCode);

        var bioId = AssignUniqueBioId();
        var phone = !string.IsNullOrWhiteSpace(user.PhoneNumber) ? user.PhoneNumber.Trim() : $"9{Random.Shared.Next(100000000, 999999999)}";
        while (usedPhones.Contains(phone))
        {
            phone = "9" + Random.Shared.Next(100000000, 999999999).ToString();
        }
        usedPhones.Add(phone);

        Guid? resolvedBranchId = (_currentUser.BranchId.HasValue && _currentUser.BranchId.Value != Guid.Empty)
            ? _currentUser.BranchId.Value
            : ((user.BranchId.HasValue && user.BranchId.Value != Guid.Empty) ? user.BranchId.Value : null);

        var newStaff = new Teacher
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = resolvedBranchId,
            UserId = user.Id,
            EmployeeCode = empCode,
            FullName = !string.IsNullOrWhiteSpace(user.FullName) ? user.FullName.Trim() : user.Username,
            PhoneNumber = phone,
            Email = user.Email?.Trim(),
            Designation = !string.IsNullOrWhiteSpace(roleLabel) ? roleLabel : (isAdminRole ? "Principal / Administrator" : "Staff"),
            Department = isAdminRole ? "Administration & Management" : (isTeachingRole ? "Academics & Teaching" : "Staff & Operations"),
            StaffType = isTeachingRole ? StaffType.Teaching : StaffType.NonTeaching,
            Gender = Gender.Male,
            JoiningDate = DateTime.UtcNow,
            IsActive = true,
            BiometricUserId = bioId,
            CreatedAt = DateTime.UtcNow
        };

        _db.Teachers.Add(newStaff);
        return newStaff;
    }

    [HttpPost("mappings/enroll-admin")]
    public async Task<IActionResult> EnrollAdminAsStaff()
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit))
            return Forbid();

        var userId = _currentUser.UserId;
        if (userId == Guid.Empty)
            return Unauthorized(new { message = "User session expired or not authenticated." });

        var user = await _db.Users
            .Include(u => u.AssignedRole)
            .FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == _currentUser.TenantId);
        if (user == null)
            return NotFound(new { message = "Administrator user account not found." });

        var usedIds = await GetAllUsedBiometricIdsAsync();
        var staff = await EnrollUserIntoStaffAsync(user, usedIds);
        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = $"Enrolled {staff.FullName} ({staff.Designation}) as Staff with Biometric Device ID {staff.BiometricUserId}.",
            personId = staff.Id,
            biometricUserId = staff.BiometricUserId
        });
    }

    [HttpPost("mappings/enroll-users")]
    public async Task<IActionResult> EnrollAllUsersAsStaff()
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit))
            return Forbid();

        try
        {
            var existingTeachers = await _db.Teachers
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(t => t.TenantId == _currentUser.TenantId)
                .ToListAsync();
            var pendingUsers = await GetUnlinkedStaffUsersAsync(existingTeachers);
            if (pendingUsers.Count == 0)
            {
                return Ok(new
                {
                    enrolledCount = 0,
                    message = "All active ERP Staff & Admin users are already enrolled in the Biometric directory."
                });
            }

            var usedIds = await GetAllUsedBiometricIdsAsync();
            var usedEmpCodes = new HashSet<string>(
                existingTeachers.Where(t => !string.IsNullOrEmpty(t.EmployeeCode)).Select(t => t.EmployeeCode),
                StringComparer.OrdinalIgnoreCase);
            var usedPhones = new HashSet<string>(
                existingTeachers.Where(t => !string.IsNullOrEmpty(t.PhoneNumber)).Select(t => t.PhoneNumber),
                StringComparer.OrdinalIgnoreCase);

            int enrolledCount = 0;
            foreach (var user in pendingUsers)
            {
                await EnrollUserIntoStaffAsync(user, usedIds, null, usedEmpCodes, usedPhones);
                enrolledCount++;
            }

            await _db.SaveChangesAsync();

            return Ok(new
            {
                enrolledCount,
                message = $"Successfully enrolled {enrolledCount} ERP user(s) as Staff and assigned unique Biometric Device IDs!"
            });
        }
        catch (Exception ex)
        {
            var rootMsg = ex.InnerException?.Message ?? ex.Message;
            return BadRequest(new { message = $"Could not enroll ERP users: {rootMsg}" });
        }
    }

    public record AutoGenerateMappingRequest(string? Category = "all", bool OverwriteExisting = false);

    [HttpPost("mappings/auto-generate")]
    public async Task<IActionResult> AutoGenerateBiometricMappings([FromBody] AutoGenerateMappingRequest? request)
    {
        if (!await HasPermissionAsync(MappingRoute, IMSERP.API.Services.MenuPermissionOperation.Edit))
            return Forbid();

        var category = (request?.Category ?? "all").Trim().ToLowerInvariant();
        var overwrite = request?.OverwriteExisting ?? false;
        int updatedCount = 0;

        // Track all used IDs across both students and teachers (only active and non-deleted)
        var usedIds = await _db.Students
            .Where(s => !s.IsDeleted && !string.IsNullOrEmpty(s.BiometricUserId))
            .Select(s => s.BiometricUserId!)
            .ToHashSetAsync();

        var teacherUsedIds = await _db.Teachers
            .Where(t => t.IsActive && !string.IsNullOrEmpty(t.BiometricUserId))
            .Select(t => t.BiometricUserId!)
            .ToHashSetAsync();

        foreach (var tid in teacherUsedIds)
        {
            usedIds.Add(tid);
        }

        if (overwrite)
        {
            if (category == "all")
            {
                usedIds.Clear();
            }
            else if (category == "teacher")
            {
                foreach (var tid in teacherUsedIds) usedIds.Remove(tid);
            }
            else
            {
                usedIds.RemoveWhere(id => !teacherUsedIds.Contains(id));
            }
        }

        // 1. School Students
        if (category == "all" || category == "all_students" || category == "school" || category == "hybrid")
        {
            var schoolQuery = _db.Students
                .Include(s => s.Class)
                .Where(s => !s.IsDeleted && s.IsActive && s.IsSchoolStudent && (overwrite || string.IsNullOrEmpty(s.BiometricUserId)));

            if (category == "school")
                schoolQuery = schoolQuery.Where(s => !s.IsCoachingStudent);
            else if (category == "hybrid")
                schoolQuery = schoolQuery.Where(s => s.IsCoachingStudent);

            var schoolStudents = await schoolQuery.ToListAsync();

            foreach (var group in schoolStudents.GroupBy(s => s.ClassId))
            {
                var sample = group.FirstOrDefault();
                int classCode = GetClassNumericCode(sample?.Class?.Name);
                int seq = 1;
                foreach (var student in group.OrderBy(s => ExtractNumericRoll(s.SchoolRollNumber ?? s.RollNumber, seq)))
                {
                    int rollNum = ExtractNumericRoll(student.SchoolRollNumber ?? student.RollNumber, seq++);
                    string candidate = $"{classCode}{rollNum:D2}";
                    int offset = 1;
                    while (usedIds.Contains(candidate))
                    {
                        candidate = $"{classCode}{(rollNum + offset):D2}";
                        offset++;
                    }
                    usedIds.Add(candidate);
                    student.BiometricUserId = candidate;
                    updatedCount++;
                }
            }
        }

        // 2. Coaching Students
        if (category == "all" || category == "all_students" || category == "coaching")
        {
            var coachingStudents = await _db.Students
                .Include(s => s.Batch)
                .Where(s => !s.IsDeleted && s.IsActive && !s.IsSchoolStudent && (s.IsCoachingStudent || s.BatchId != null) && (overwrite || string.IsNullOrEmpty(s.BiometricUserId)))
                .ToListAsync();

            var batches = coachingStudents.Where(s => s.BatchId != null)
                .Select(s => s.Batch!)
                .DistinctBy(b => b.Id)
                .OrderBy(b => b.Name)
                .ToList();
            var batchIndexMap = batches.Select((b, idx) => new { b.Id, Index = idx + 1 }).ToDictionary(x => x.Id, x => x.Index);

            foreach (var group in coachingStudents.GroupBy(s => s.BatchId))
            {
                int bIdx = group.Key != null && batchIndexMap.TryGetValue(group.Key.Value, out int bi) ? bi : 1;
                int batchPrefix = 80 + (bIdx % 10);
                int seq = 1;
                foreach (var student in group.OrderBy(s => ExtractNumericRoll(s.CoachingRollNumber ?? s.RollNumber, seq)))
                {
                    int rollNum = ExtractNumericRoll(student.CoachingRollNumber ?? student.RollNumber, seq++);
                    string candidate = $"{batchPrefix}{rollNum:D2}";
                    int offset = 1;
                    while (usedIds.Contains(candidate))
                    {
                        candidate = $"{batchPrefix}{(rollNum + offset):D2}";
                        offset++;
                    }
                    usedIds.Add(candidate);
                    student.BiometricUserId = candidate;
                    updatedCount++;
                }
            }
        }

        // 3. Teachers & Faculty
        if (category == "all" || category == "teacher")
        {
            var teachers = await _db.Teachers
                .Where(t => t.IsActive && (overwrite || string.IsNullOrEmpty(t.BiometricUserId)))
                .OrderBy(t => t.EmployeeCode)
                .ThenBy(t => t.FullName)
                .ToListAsync();

            int tSeq = 1;
            foreach (var teacher in teachers)
            {
                int empDigits = ExtractNumericRoll(teacher.EmployeeCode, tSeq);
                string candidate = (empDigits > 0 && empDigits < 1000) ? $"9{empDigits:D3}" : $"9{tSeq:D3}";
                int offset = 1;
                while (usedIds.Contains(candidate))
                {
                    candidate = $"9{(tSeq + offset):D3}";
                    offset++;
                }
                usedIds.Add(candidate);
                teacher.BiometricUserId = candidate;
                tSeq++;
                updatedCount++;
            }

            // Also enroll any unlinked active ERP Staff/Admin Users and assign unique IDs
            var existingTeachersAll = await _db.Teachers
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(t => t.TenantId == _currentUser.TenantId)
                .ToListAsync();
            var pendingUsers = await GetUnlinkedStaffUsersAsync(existingTeachersAll);
            var usedEmpCodes = new HashSet<string>(
                existingTeachersAll.Where(t => !string.IsNullOrEmpty(t.EmployeeCode)).Select(t => t.EmployeeCode),
                StringComparer.OrdinalIgnoreCase);
            var usedPhones = new HashSet<string>(
                existingTeachersAll.Where(t => !string.IsNullOrEmpty(t.PhoneNumber)).Select(t => t.PhoneNumber),
                StringComparer.OrdinalIgnoreCase);
            foreach (var u in pendingUsers)
            {
                await EnrollUserIntoStaffAsync(u, usedIds, null, usedEmpCodes, usedPhones);
                updatedCount++;
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Successfully generated and saved biometric device IDs for {updatedCount} person(s).", updatedCount });
    }

    private static int GetClassNumericCode(string? className)
    {
        if (string.IsNullOrWhiteSpace(className)) return 20;
        var name = className.Trim().ToLowerInvariant();
        if (name.Contains("play")) return 10;
        if (name.Contains("nursery") || name.Contains("nur")) return 11;
        if (name.Contains("lkg") || name.Contains("l.k.g") || name.Contains("lower")) return 12;
        if (name.Contains("ukg") || name.Contains("u.k.g") || name.Contains("upper") || name.Contains("kg")) return 13;

        // Matches 1st, 2nd, 3rd, 4th, 5th, 10th, or pure digits 1, 2, 3...
        var match = System.Text.RegularExpressions.Regex.Match(name, @"(\d{1,2})");
        if (match.Success && int.TryParse(match.Groups[1].Value, out int grade))
        {
            return 20 + grade; // 1st -> 21, 2nd -> 22, 5th -> 25, 10th -> 30
        }
        return 20;
    }

    private static int ExtractNumericRoll(string? rollStr, int fallback)
    {
        if (string.IsNullOrWhiteSpace(rollStr)) return fallback;
        var match = System.Text.RegularExpressions.Regex.Match(rollStr, @"(\d+)");
        if (match.Success && int.TryParse(match.Groups[1].Value, out int num))
        {
            return num;
        }
        return fallback;
    }

    [HttpPost("biometric-events/{eventId:guid}/retry")]
    public async Task<IActionResult> RetryBiometricEvent(Guid eventId)
    {
        if (!await HasPermissionAsync(BiometricRoute, IMSERP.API.Services.MenuPermissionOperation.Create)) return Forbid();
        var failed = await _db.BiometricEventLogs.FirstOrDefaultAsync(e => e.Id == eventId);
        if (failed == null) return NotFound(new { message = "Biometric event not found." });
        if (!string.Equals(failed.Status, "Failed", StringComparison.OrdinalIgnoreCase))
            return Conflict(new { message = "Only failed biometric events can be retried." });
        var request = new BiometricAttendanceEventDto(failed.PersonType, failed.BiometricUserId, failed.EventTime,
            failed.DeviceId?.ToString(), $"{failed.DeviceEventId}-RETRY-{DateTime.UtcNow.Ticks}");
        return await ReceiveBiometricEvent(request);
    }

    /// <summary>
    /// Direct ISAPI / HTTP Push webhook for Hikvision DS-K1A802AEF (and any biometric + RFID device).
    /// Receives real-time fingerprint and RFID card events over LAN/WAN without requiring a user JWT token.
    /// </summary>
    [HttpPost("biometric/hikvision")]
    [HttpPost("biometric/push")]
    [AllowAnonymous]
    public async Task<IActionResult> ReceiveHikvisionPushEvent(
        [FromQuery] Guid? tenantId,
        [FromQuery] string? serialNumber)
    {
        if (!ValidateWebhookKey(out var authError))
        {
            return authError!;
        }

        string? employeeNo = null;
        string? cardNo = null;
        string? serialNo = serialNumber;
        string? verifyMode = null;
        string? incomingDeviceEventId = Request.Query["deviceEventId"].FirstOrDefault();
        bool backfillDone = false;
        int? backfillSyncedCount = null;
        string? backfillError = null;
        DateTime eventTime = DateTime.UtcNow;
        string rawBody = string.Empty;

        if (Request.HasFormContentType)
        {
            try
            {
                var form = await Request.ReadFormAsync();
                rawBody = form["event_log"].FirstOrDefault()
                    ?? form["AccessControllerEvent"].FirstOrDefault()
                    ?? form.FirstOrDefault().Value.FirstOrDefault()
                    ?? string.Empty;

                if (string.IsNullOrWhiteSpace(employeeNo))
                    employeeNo = form["employeeNo"].FirstOrDefault() ?? form["employeeNoString"].FirstOrDefault() ?? form["userId"].FirstOrDefault();
                if (string.IsNullOrWhiteSpace(cardNo))
                    cardNo = form["cardNo"].FirstOrDefault();
                if (string.IsNullOrWhiteSpace(serialNo))
                    serialNo = form["serialNo"].FirstOrDefault() ?? form["serialNumber"].FirstOrDefault();
            }
            catch { }
        }

        if (string.IsNullOrWhiteSpace(rawBody))
        {
            try
            {
                Request.EnableBuffering();
                if (Request.Body.CanSeek) Request.Body.Position = 0;
                using var reader = new System.IO.StreamReader(Request.Body, System.Text.Encoding.UTF8, leaveOpen: true);
                rawBody = await reader.ReadToEndAsync();
            }
            catch { }
        }

        rawBody = rawBody?.Trim('\uFEFF', ' ', '\r', '\n', '\t') ?? string.Empty;

        if (string.IsNullOrWhiteSpace(rawBody) && Request.Query.Count == 0 && string.IsNullOrWhiteSpace(employeeNo) && string.IsNullOrWhiteSpace(cardNo))
        {
            return Ok(new { message = "Heartbeat received. Endpoint ready for Hikvision ISAPI events." });
        }

        if (!string.IsNullOrWhiteSpace(rawBody))
        {
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(rawBody);
                var root = doc.RootElement;

                string? GetVal(System.Text.Json.JsonElement elem, string prop)
                {
                    if (elem.TryGetProperty(prop, out var v))
                    {
                        return v.ValueKind switch
                        {
                            System.Text.Json.JsonValueKind.String => v.GetString(),
                            System.Text.Json.JsonValueKind.Number => v.GetRawText(),
                            _ => null
                        };
                    }
                    return null;
                }

                if (root.TryGetProperty("AccessControllerEvent", out var acs))
                {
                    employeeNo = GetVal(acs, "employeeNoString") ?? GetVal(acs, "employeeNo");
                    cardNo = GetVal(acs, "cardNo");
                    serialNo ??= GetVal(acs, "serialNo") ?? GetVal(acs, "serialNumber");
                    verifyMode ??= GetVal(acs, "currentVerifyMode") ?? GetVal(acs, "verifyMode");
                }

                employeeNo ??= GetVal(root, "employeeNoString") ?? GetVal(root, "employeeNo") ?? GetVal(root, "userId");
                cardNo ??= GetVal(root, "cardNo");
                serialNo ??= GetVal(root, "serialNumber") ?? GetVal(root, "serialNo");
                verifyMode ??= GetVal(root, "currentVerifyMode") ?? GetVal(root, "verifyMode");
                incomingDeviceEventId ??= GetVal(root, "deviceEventId");

                if (root.TryGetProperty("backfillDone", out var bdEl) && bdEl.ValueKind == System.Text.Json.JsonValueKind.True)
                {
                    backfillDone = true;
                }
                if (root.TryGetProperty("backfillSyncedCount", out var bcEl) && bcEl.TryGetInt32(out var bcVal))
                {
                    backfillSyncedCount = bcVal;
                }
                backfillError = GetVal(root, "backfillError");

                var rawTimeStr = GetVal(root, "dateTime") ?? GetVal(root, "eventTime");
                if (!string.IsNullOrWhiteSpace(rawTimeStr))
                {
                    eventTime = ParseHikvisionEventTimeUtc(rawTimeStr);
                }
                else if (root.TryGetProperty("dateTime", out var dt) && dt.TryGetDateTime(out var parsedDt))
                {
                    eventTime = parsedDt.Kind == DateTimeKind.Utc ? parsedDt : parsedDt.ToUniversalTime();
                }
                else if (root.TryGetProperty("eventTime", out var et) && et.TryGetDateTime(out var parsedEt))
                {
                    eventTime = parsedEt.Kind == DateTimeKind.Utc ? parsedEt : parsedEt.ToUniversalTime();
                }
            }
            catch
            {
                // Fallback: Regex for JSON
                var jsonEmp = System.Text.RegularExpressions.Regex.Match(rawBody, @"""employeeNo(?:String)?""\s*:\s*""?([^"",}\s]+)""?", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (jsonEmp.Success) employeeNo = jsonEmp.Groups[1].Value.Trim();

                var jsonCard = System.Text.RegularExpressions.Regex.Match(rawBody, @"""cardNo""\s*:\s*""?([^"",}\s]+)""?", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (jsonCard.Success) cardNo = jsonCard.Groups[1].Value.Trim();

                var jsonSerial = System.Text.RegularExpressions.Regex.Match(rawBody, @"""serialNo(?:String|Number)?""\s*:\s*""?([^"",}\s]+)""?", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (jsonSerial.Success) serialNo ??= jsonSerial.Groups[1].Value.Trim();

                // Fallback: Regex for XML
                var empMatch = System.Text.RegularExpressions.Regex.Match(rawBody, @"<employeeNo(?:String)?>([^<]+)</employeeNo(?:String)?>", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (empMatch.Success) employeeNo ??= empMatch.Groups[1].Value.Trim();

                var cardMatch = System.Text.RegularExpressions.Regex.Match(rawBody, @"<cardNo>([^<]+)</cardNo>", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (cardMatch.Success) cardNo ??= cardMatch.Groups[1].Value.Trim();

                var serialMatch = System.Text.RegularExpressions.Regex.Match(rawBody, @"<serialNo(?:String)?>([^<]+)</serialNo(?:String)?>", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (serialMatch.Success) serialNo ??= serialMatch.Groups[1].Value.Trim();

                var timeMatch = System.Text.RegularExpressions.Regex.Match(rawBody, @"<dateTime>([^<]+)</dateTime>", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (timeMatch.Success && DateTime.TryParse(timeMatch.Groups[1].Value.Trim(), out var parsedXmlTime)) eventTime = parsedXmlTime;
            }
        }

        if (Request.HasFormContentType)
        {
            employeeNo ??= Request.Form["employeeNo"].FirstOrDefault() ?? Request.Form["employeeNoString"].FirstOrDefault() ?? Request.Form["userId"].FirstOrDefault();
            cardNo ??= Request.Form["cardNo"].FirstOrDefault();
            serialNo ??= Request.Form["serialNo"].FirstOrDefault() ?? Request.Form["serialNumber"].FirstOrDefault();
        }

        employeeNo ??= Request.Query["employeeNo"].FirstOrDefault() ?? Request.Query["employeeNoString"].FirstOrDefault() ?? Request.Query["userId"].FirstOrDefault();
        cardNo ??= Request.Query["cardNo"].FirstOrDefault();
        serialNo ??= Request.Query["serialNo"].FirstOrDefault() ?? Request.Query["serialNumber"].FirstOrDefault();
        verifyMode ??= Request.Query["verifyMode"].FirstOrDefault() ?? Request.Query["currentVerifyMode"].FirstOrDefault();

        if (string.Equals(verifyMode?.Trim(), "invalid", StringComparison.OrdinalIgnoreCase))
        {
            return Ok(new { message = "Ignored invalid/failed biometric verification attempt.", ignored = true });
        }

        var punchId = !string.IsNullOrWhiteSpace(employeeNo) ? employeeNo.Trim() : cardNo?.Trim();
        if (string.IsNullOrWhiteSpace(punchId))
        {
            if (!string.IsNullOrWhiteSpace(serialNo))
            {
                var hbDevice = await _db.BiometricDevices.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(d => d.SerialNumber == serialNo.Trim() && d.IsActive && (!tenantId.HasValue || d.TenantId == tenantId.Value));
                if (hbDevice != null)
                {
                    HttpContext.Items["TrustedTenantWrite"] = true;
                    hbDevice.LastSeenAt = DateTime.UtcNow;
                    hbDevice.Status = "Online";
                    hbDevice.LastError = null;

                    object? pendingBackfill = null;
                    if (backfillDone)
                    {
                        hbDevice.BackfillCompletedAt = DateTime.UtcNow;
                        hbDevice.BackfillSyncedCount = backfillSyncedCount ?? 0;
                        hbDevice.BackfillError = string.IsNullOrWhiteSpace(backfillError)
                            ? null
                            : (backfillError.Length > 480 ? backfillError[..480] : backfillError);
                        hbDevice.BackfillStatus = string.IsNullOrWhiteSpace(backfillError) ? "Completed" : "Failed";
                    }
                    else if (string.Equals(hbDevice.BackfillStatus, "Queued", StringComparison.OrdinalIgnoreCase) &&
                             !string.IsNullOrWhiteSpace(hbDevice.BackfillFromDate) &&
                             !string.IsNullOrWhiteSpace(hbDevice.BackfillToDate))
                    {
                        pendingBackfill = new
                        {
                            fromDate = hbDevice.BackfillFromDate,
                            toDate = hbDevice.BackfillToDate
                        };
                        hbDevice.BackfillStatus = "InProgress";
                    }
                    else if (string.Equals(hbDevice.BackfillStatus, "InProgress", StringComparison.OrdinalIgnoreCase) &&
                             backfillSyncedCount.HasValue)
                    {
                        hbDevice.BackfillSyncedCount = backfillSyncedCount.Value;
                    }

                    await _db.SaveChangesAsync();
                    var attSettings = await _db.AttendanceSettings.IgnoreQueryFilters().AsNoTracking()
                        .FirstOrDefaultAsync(s => s.TenantId == hbDevice.TenantId);
                    int lookbackDays = Math.Clamp(attSettings?.BiometricLookbackDays ?? 2, 1, 30);
                    var (bridgeSha256, bridgeSize) = GetBridgeBinaryMetadata();
                    return Ok(new
                    {
                        message = "Heartbeat received. Biometric terminal marked Online.",
                        device = hbDevice.Name,
                        status = "Online",
                        lookbackDays,
                        pendingBackfill,
                        bridgeSha256,
                        bridgeSize
                    });
                }
            }
            return Ok(new { message = "Heartbeat or non-punch event received. No employeeNo or cardNo detected." });
        }

        if (string.IsNullOrWhiteSpace(serialNo))
        {
            return BadRequest(new { message = "A registered biometric device serial number is required." });
        }

        var matchedDevice = await _db.BiometricDevices.IgnoreQueryFilters()
            .FirstOrDefaultAsync(d => d.SerialNumber == serialNo.Trim() && d.IsActive && (!tenantId.HasValue || d.TenantId == tenantId.Value));
        if (matchedDevice == null)
        {
            return Unauthorized();
        }

        try
        {
            HttpContext.Items["TrustedTenantWrite"] = true;

            var resolvedTenantId = matchedDevice.TenantId;
            Guid? resolvedBranchId = matchedDevice.BranchId;
            matchedDevice.LastSeenAt = DateTime.UtcNow;
            matchedDevice.LastSyncAt = DateTime.UtcNow;
            matchedDevice.Status = "Online";
            matchedDevice.LastError = null;

            var hasCoachingModule = await _db.Tenants.IgnoreQueryFilters()
                .AsNoTracking()
                .Where(t => t.Id == resolvedTenantId)
                .Select(t => t.HasCoachingModule)
                .FirstOrDefaultAsync();

        var resolvedEventId = !string.IsNullOrWhiteSpace(incomingDeviceEventId)
            ? incomingDeviceEventId.Trim()
            : $"HIK-{DateTime.UtcNow.Ticks}";

        if (!string.IsNullOrWhiteSpace(incomingDeviceEventId))
        {
            var alreadySynced = await _db.BiometricEventLogs.IgnoreQueryFilters()
                .AnyAsync(e => e.TenantId == resolvedTenantId && e.DeviceEventId == resolvedEventId && e.Status == "Processed");
            if (alreadySynced)
            {
                await _db.SaveChangesAsync();
                return Ok(new { message = "Duplicate biometric punch already processed.", duplicate = true });
            }
        }

        var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
        var indiaTime = TimeZoneInfo.ConvertTimeBySystemTimeZoneId(
            DateTime.SpecifyKind(eventTime, DateTimeKind.Utc), OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");
        var istDate = indiaTime.Date;

        var eventLog = new BiometricEventLog
        {
            TenantId = resolvedTenantId,
            DeviceId = matchedDevice.Id,
            PersonType = "Auto",
            BiometricUserId = punchId,
            EventTime = eventTime,
            DeviceEventId = resolvedEventId,
            Status = "Received"
        };
        _db.BiometricEventLogs.Add(eventLog);

        var settings = await _db.AttendanceSettings.IgnoreQueryFilters().AsNoTracking()
            .Where(s => s.TenantId == resolvedTenantId)
            .OrderByDescending(s => resolvedBranchId.HasValue && s.BranchId == resolvedBranchId)
            .FirstOrDefaultAsync();

        // Check Student first (active & non-deleted preferred, prioritizing same branch & exact BiometricUserId)
        var candidateStudentsSingle = await _db.Students.IgnoreQueryFilters()
            .Include(s => s.Batch)
            .Where(s => s.TenantId == resolvedTenantId && !s.IsDeleted &&
                (s.BiometricUserId == punchId ||
                 s.AdmissionNumber == punchId ||
                 s.RollNumber == punchId ||
                 s.CoachingRollNumber == punchId ||
                 s.SchoolRollNumber == punchId ||
                 (cardNo != null && (s.BiometricUserId == cardNo || s.LibraryCardNumber == cardNo))))
            .ToListAsync();
        var student = SelectMatchedStudent(candidateStudentsSingle, punchId, cardNo, resolvedBranchId);

        if (student != null)
        {
            eventLog.PersonType = "student";
            var resolvedStream = ResolveBiometricStudentStream(student, indiaTime, settings);
            var activeStudentMode = resolvedStream == "Coaching" ? settings?.CoachingMode : settings?.StudentMode;
            if (string.Equals(activeStudentMode, "Manual", StringComparison.OrdinalIgnoreCase))
            {
                eventLog.Status = "Skipped";
                eventLog.ErrorMessage = $"Biometric skipped: {resolvedStream} attendance mode is set to Manual Only.";
                await _db.SaveChangesAsync();
                return Ok(new { message = eventLog.ErrorMessage, skipped = true });
            }

            var record = await _db.StudentAttendances.IgnoreQueryFilters().FirstOrDefaultAsync(a =>
                a.TenantId == resolvedTenantId && a.StudentId == student.Id && a.AttendanceDate == istDate && a.Stream == resolvedStream);

            if (record == null)
            {
                record = new StudentAttendance
                {
                    TenantId = resolvedTenantId,
                    BranchId = student.BranchId ?? resolvedBranchId,
                    StudentId = student.Id,
                    AttendanceDate = istDate,
                    Stream = resolvedStream,
                    CheckInTime = indiaTime.ToString("HH:mm"),
                    Status = TeacherAttendanceStatus.Present,
                    CaptureSource = "Biometric",
                    MarkedBy = "biometric-hikvision",
                    CapturedAt = eventTime
                };
                _db.StudentAttendances.Add(record);
            }
            else
            {
                record.Status = TeacherAttendanceStatus.Present;
                if (string.IsNullOrEmpty(record.CheckInTime))
                {
                    record.CheckInTime = indiaTime.ToString("HH:mm");
                }
                else
                {
                    // Ignore accidental double-tap within 5 minutes of Check-In so it doesn't prematurely register Check-Out
                    var punchMin = indiaTime.Hour * 60 + indiaTime.Minute;
                    var inParts = record.CheckInTime.Split(':');
                    bool isDuplicateScan = inParts.Length >= 2 &&
                                           int.TryParse(inParts[0], out var inH) &&
                                           int.TryParse(inParts[1], out var inM) &&
                                           Math.Abs(punchMin - (inH * 60 + inM)) < 5;
                    if (!isDuplicateScan)
                    {
                        record.CheckOutTime = indiaTime.ToString("HH:mm");
                    }
                }
                record.CaptureSource = "Biometric";
                record.CapturedAt = eventTime;
            }

            // Solution B: Smart attendance evaluation strictly scoped to resolved stream (School vs Coaching)
            string shiftScope = resolvedStream == "Coaching"
                ? (student.Batch?.Shift ?? (indiaTime.Hour >= 12 ? "coaching_evening" : "coaching_morning"))
                : "school";

            record.Status = StudentsController.EvaluateStudentSmartAttendanceStatus(
                TeacherAttendanceStatus.Present,
                record.CheckInTime,
                record.CheckOutTime,
                settings,
                shiftScope,
                resolvedStream == "Coaching" ? student.Batch?.StartTime : null,
                resolvedStream == "Coaching" ? student.Batch?.EndTime : null);

            eventLog.Status = "Processed";
            eventLog.AttendanceId = record.Id;
            await _db.SaveChangesAsync();

            return Ok(new
            {
                message = "Student attendance recorded successfully via Hikvision punch.",
                student = student.StudentName,
                checkIn = record.CheckInTime,
                checkOut = record.CheckOutTime
            });
        }

        // Check Teacher next (active & same branch & exact BiometricUserId preferred)
        var candidateTeachersSingle = await _db.Teachers.IgnoreQueryFilters()
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Batch)
            .Where(t => t.TenantId == resolvedTenantId &&
                (t.BiometricUserId == punchId ||
                 t.EmployeeCode == punchId ||
                 (cardNo != null && t.BiometricUserId == cardNo)))
            .ToListAsync();
        var teacher = SelectMatchedTeacher(candidateTeachersSingle, punchId, cardNo, resolvedBranchId);

        if (teacher != null)
        {
            eventLog.PersonType = "teacher";
            if (string.Equals(settings?.TeacherMode, "Manual", StringComparison.OrdinalIgnoreCase))
            {
                eventLog.Status = "Skipped";
                eventLog.ErrorMessage = "Biometric skipped: Staff & Faculty attendance mode is set to Manual Only.";
                await _db.SaveChangesAsync();
                return Ok(new { message = eventLog.ErrorMessage, skipped = true });
            }

            var todayTeacherRecords = await _db.TeacherAttendances.IgnoreQueryFilters()
                .Where(a => a.TenantId == resolvedTenantId && a.TeacherId == teacher.Id && a.AttendanceDate == istDate)
                .ToListAsync();

            var (resolvedStream, _) = ResolveBiometricTeacherStream(teacher, indiaTime, settings, todayTeacherRecords, hasCoachingModule);
            var record = todayTeacherRecords.FirstOrDefault(a => a.Stream == resolvedStream);

            if (record == null)
            {
                record = new TeacherAttendance
                {
                    TenantId = resolvedTenantId,
                    BranchId = teacher.BranchId ?? resolvedBranchId,
                    TeacherId = teacher.Id,
                    AttendanceDate = istDate,
                    Stream = resolvedStream,
                    CheckInTime = indiaTime.ToString("HH:mm"),
                    Status = TeacherAttendanceStatus.Present,
                    CaptureSource = "Biometric",
                    MarkedBy = "biometric-hikvision",
                    CapturedAt = eventTime
                };
                _db.TeacherAttendances.Add(record);
            }
            else
            {
                record.Status = TeacherAttendanceStatus.Present;
                if (string.IsNullOrEmpty(record.CheckInTime))
                {
                    record.CheckInTime = indiaTime.ToString("HH:mm");
                }
                else
                {
                    // Ignore accidental double-tap within 5 minutes of Check-In so it doesn't prematurely register Check-Out
                    var punchMin = indiaTime.Hour * 60 + indiaTime.Minute;
                    var inParts = record.CheckInTime.Split(':');
                    bool isDuplicateScan = inParts.Length >= 2 &&
                                           int.TryParse(inParts[0], out var inH) &&
                                           int.TryParse(inParts[1], out var inM) &&
                                           Math.Abs(punchMin - (inH * 60 + inM)) < 5;
                    if (!isDuplicateScan)
                    {
                        record.CheckOutTime = indiaTime.ToString("HH:mm");
                    }
                }
                record.CaptureSource = "Biometric";
                record.CapturedAt = eventTime;
            }

            // Dynamic smart attendance evaluation strictly scoped to record.Stream + CheckInTime (never Check-Out hour)
            record.Status = TeachersController.EvaluateSmartAttendanceStatus(
                TeacherAttendanceStatus.Present,
                record.CheckInTime,
                record.CheckOutTime,
                settings,
                record.Stream);

            eventLog.Status = "Processed";
            eventLog.AttendanceId = record.Id;
            await _db.SaveChangesAsync();

            return Ok(new
            {
                message = "Teacher attendance recorded successfully via Hikvision punch.",
                teacher = teacher.FullName,
                checkIn = record.CheckInTime,
                checkOut = record.CheckOutTime
            });
        }

            eventLog.Status = "Unmapped";
            eventLog.ErrorMessage = $"Unrecognized Biometric ID '{punchId}' (Card: '{cardNo}'). Assign this ID to a Student or Teacher in Biometric Mapping UI.";
            await _db.SaveChangesAsync();

            return Ok(new
            {
                message = "Punch received but ID is unmapped.",
                unmappedId = punchId,
                cardNo = cardNo
            });
        }
        catch (Exception ex)
        {
            var rootMsg = ex.InnerException?.Message ?? ex.Message;
            Console.WriteLine($"[Hikvision Webhook Error] ID={punchId}, Serial={serialNo}: {rootMsg}");
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                message = $"Biometric punch processing failed: {rootMsg}"
            });
        }
    }

    [HttpPost("biometric/hikvision/batch")]
    [HttpPost("biometric/push/batch")]
    [AllowAnonymous]
    public async Task<IActionResult> ReceiveHikvisionBatchPush(
        [FromQuery] Guid? tenantId,
        [FromQuery] string? serialNumber,
        [FromBody] HikvisionBatchPushRequestDto dto)
    {
        if (!ValidateWebhookKey(out var authError))
        {
            return authError!;
        }

        var resolvedSerial = !string.IsNullOrWhiteSpace(dto?.SerialNumber) ? dto.SerialNumber.Trim() : serialNumber?.Trim();
        if (string.IsNullOrWhiteSpace(resolvedSerial))
        {
            return BadRequest(new { message = "A registered biometric device serial number is required." });
        }

        var matchedDevice = await _db.BiometricDevices.IgnoreQueryFilters()
            .FirstOrDefaultAsync(d => d.SerialNumber == resolvedSerial && d.IsActive && (!tenantId.HasValue || d.TenantId == tenantId.Value));
        if (matchedDevice == null)
        {
            return Unauthorized();
        }

        HttpContext.Items["TrustedTenantWrite"] = true;
        var resolvedTenantId = matchedDevice.TenantId;
        var resolvedBranchId = matchedDevice.BranchId;
        matchedDevice.LastSeenAt = DateTime.UtcNow;
        matchedDevice.LastSyncAt = DateTime.UtcNow;
        matchedDevice.Status = "Online";
        matchedDevice.LastError = null;

        var rawEvents = dto?.Events ?? new List<HikvisionBatchPunchItemDto>();
        if (rawEvents.Count == 0)
        {
            await _db.SaveChangesAsync();
            return Ok(new { processed = 0, duplicates = 0, skipped = 0, unmapped = 0 });
        }

        var tz = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "India Standard Time" : "Asia/Kolkata");

        var prepared = rawEvents
            .Select(ev =>
            {
                var emp = ev.EmployeeNoString?.Trim();
                if (string.IsNullOrWhiteSpace(emp)) emp = ev.EmployeeNo?.Trim();
                var card = ev.CardNo?.Trim();
                var punchId = !string.IsNullOrWhiteSpace(emp) ? emp : card;
                var utcTime = ParseHikvisionEventTimeUtc(ev.DateTime);
                var istTime = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcTime, DateTimeKind.Utc), tz);
                var evtId = !string.IsNullOrWhiteSpace(ev.DeviceEventId)
                    ? ev.DeviceEventId.Trim()
                    : $"HIK-{resolvedSerial}-{punchId}-{utcTime.Ticks}";
                return new
                {
                    PunchId = punchId,
                    CardNo = card,
                    VerifyMode = ev.VerifyMode?.Trim(),
                    EventTimeUtc = utcTime,
                    IndiaTime = istTime,
                    IstDate = istTime.Date,
                    EventId = evtId
                };
            })
            .Where(x => !string.IsNullOrWhiteSpace(x.PunchId) &&
                        !string.Equals(x.VerifyMode, "invalid", StringComparison.OrdinalIgnoreCase))
            .OrderBy(x => x.EventTimeUtc)
            .ToList();

        if (prepared.Count == 0)
        {
            await _db.SaveChangesAsync();
            return Ok(new { processed = 0, duplicates = 0, skipped = rawEvents.Count, unmapped = 0 });
        }

        var batchEventIds = prepared.Select(x => x.EventId).Distinct().ToList();
        var processedEventIdSet = (await _db.BiometricEventLogs.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(e => e.TenantId == resolvedTenantId && e.Status == "Processed" && e.DeviceEventId != null && batchEventIds.Contains(e.DeviceEventId))
            .Select(e => e.DeviceEventId!)
            .ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var hasCoachingModule = await _db.Tenants.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => t.Id == resolvedTenantId)
            .Select(t => t.HasCoachingModule)
            .FirstOrDefaultAsync();

        var settings = await _db.AttendanceSettings.IgnoreQueryFilters().AsNoTracking()
            .Where(s => s.TenantId == resolvedTenantId)
            .OrderByDescending(s => resolvedBranchId.HasValue && s.BranchId == resolvedBranchId)
            .FirstOrDefaultAsync();

        var batchIds = prepared
            .SelectMany(x => new[] { x.PunchId, x.CardNo })
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Select(s => s!)
            .Distinct()
            .ToList();

        var candidateStudents = await _db.Students.IgnoreQueryFilters()
            .Include(s => s.Batch)
            .Where(s => s.TenantId == resolvedTenantId && !s.IsDeleted &&
                ((s.BiometricUserId != null && batchIds.Contains(s.BiometricUserId)) ||
                 (s.AdmissionNumber != null && batchIds.Contains(s.AdmissionNumber)) ||
                 (s.RollNumber != null && batchIds.Contains(s.RollNumber)) ||
                 (s.CoachingRollNumber != null && batchIds.Contains(s.CoachingRollNumber)) ||
                 (s.SchoolRollNumber != null && batchIds.Contains(s.SchoolRollNumber)) ||
                 (s.LibraryCardNumber != null && batchIds.Contains(s.LibraryCardNumber))))
            .ToListAsync();

        var candidateTeachers = await _db.Teachers.IgnoreQueryFilters()
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Batch)
            .Where(t => t.TenantId == resolvedTenantId &&
                ((t.BiometricUserId != null && batchIds.Contains(t.BiometricUserId)) ||
                 (t.EmployeeCode != null && batchIds.Contains(t.EmployeeCode))))
            .ToListAsync();

        var minDate = prepared.Min(x => x.IstDate);
        var maxDate = prepared.Max(x => x.IstDate);
        var studentIds = candidateStudents.Select(s => s.Id).Distinct().ToList();
        var teacherIds = candidateTeachers.Select(t => t.Id).Distinct().ToList();

        var existingStudentAttendance = studentIds.Count == 0
            ? new List<StudentAttendance>()
            : await _db.StudentAttendances.IgnoreQueryFilters()
                .Where(a => a.TenantId == resolvedTenantId && studentIds.Contains(a.StudentId) && a.AttendanceDate >= minDate && a.AttendanceDate <= maxDate)
                .ToListAsync();

        var existingTeacherAttendance = teacherIds.Count == 0
            ? new List<TeacherAttendance>()
            : await _db.TeacherAttendances.IgnoreQueryFilters()
                .Where(a => a.TenantId == resolvedTenantId && teacherIds.Contains(a.TeacherId) && a.AttendanceDate >= minDate && a.AttendanceDate <= maxDate)
                .ToListAsync();

        var studentAttMap = existingStudentAttendance
            .GroupBy(a => (a.StudentId, a.AttendanceDate.Date, a.Stream ?? ""))
            .ToDictionary(g => g.Key, g => g.First());

        var teacherAttMap = existingTeacherAttendance
            .GroupBy(a => (a.TeacherId, a.AttendanceDate.Date))
            .ToDictionary(g => g.Key, g => g.ToList());

        int processedCount = 0, duplicateCount = 0, skippedCount = 0, unmappedCount = 0;
        var cacheableEventIds = new List<string>();

        foreach (var item in prepared)
        {
            if (processedEventIdSet.Contains(item.EventId))
            {
                duplicateCount++;
                cacheableEventIds.Add(item.EventId);
                continue;
            }
            processedEventIdSet.Add(item.EventId);

            var eventLog = new BiometricEventLog
            {
                TenantId = resolvedTenantId,
                DeviceId = matchedDevice.Id,
                PersonType = "Auto",
                BiometricUserId = item.PunchId!,
                EventTime = item.EventTimeUtc,
                DeviceEventId = item.EventId,
                Status = "Received"
            };
            _db.BiometricEventLogs.Add(eventLog);

            var student = SelectMatchedStudent(candidateStudents, item.PunchId!, item.CardNo, resolvedBranchId);

            if (student != null)
            {
                eventLog.PersonType = "student";
                var resolvedStream = ResolveBiometricStudentStream(student, item.IndiaTime, settings);
                var activeStudentMode = resolvedStream == "Coaching" ? settings?.CoachingMode : settings?.StudentMode;
                if (string.Equals(activeStudentMode, "Manual", StringComparison.OrdinalIgnoreCase))
                {
                    eventLog.Status = "Skipped";
                    eventLog.ErrorMessage = $"Biometric skipped: {resolvedStream} attendance mode is set to Manual Only.";
                    skippedCount++;
                    continue;
                }

                var key = (student.Id, item.IstDate, resolvedStream ?? "");
                studentAttMap.TryGetValue(key, out var record);
                if (record == null)
                {
                    record = new StudentAttendance
                    {
                        TenantId = resolvedTenantId,
                        BranchId = student.BranchId ?? resolvedBranchId,
                        StudentId = student.Id,
                        AttendanceDate = item.IstDate,
                        Stream = resolvedStream,
                        CheckInTime = item.IndiaTime.ToString("HH:mm"),
                        Status = TeacherAttendanceStatus.Present,
                        CaptureSource = "Biometric",
                        MarkedBy = "biometric-hikvision",
                        CapturedAt = item.EventTimeUtc
                    };
                    _db.StudentAttendances.Add(record);
                    studentAttMap[key] = record;
                }
                else
                {
                    record.Status = TeacherAttendanceStatus.Present;
                    if (string.IsNullOrEmpty(record.CheckInTime))
                    {
                        record.CheckInTime = item.IndiaTime.ToString("HH:mm");
                    }
                    else
                    {
                        var punchMin = item.IndiaTime.Hour * 60 + item.IndiaTime.Minute;
                        var inParts = record.CheckInTime.Split(':');
                        bool isDuplicateScan = inParts.Length >= 2 &&
                                               int.TryParse(inParts[0], out var inH) &&
                                               int.TryParse(inParts[1], out var inM) &&
                                               Math.Abs(punchMin - (inH * 60 + inM)) < 5;
                        if (!isDuplicateScan)
                        {
                            record.CheckOutTime = item.IndiaTime.ToString("HH:mm");
                        }
                    }
                    record.CaptureSource = "Biometric";
                    record.CapturedAt = item.EventTimeUtc;
                }

                string shiftScope = resolvedStream == "Coaching"
                    ? (student.Batch?.Shift ?? (item.IndiaTime.Hour >= 12 ? "coaching_evening" : "coaching_morning"))
                    : "school";

                record.Status = StudentsController.EvaluateStudentSmartAttendanceStatus(
                    TeacherAttendanceStatus.Present,
                    record.CheckInTime,
                    record.CheckOutTime,
                    settings,
                    shiftScope,
                    resolvedStream == "Coaching" ? student.Batch?.StartTime : null,
                    resolvedStream == "Coaching" ? student.Batch?.EndTime : null);

                eventLog.Status = "Processed";
                eventLog.AttendanceId = record.Id;
                processedCount++;
                cacheableEventIds.Add(item.EventId);
                continue;
            }

            var teacher = SelectMatchedTeacher(candidateTeachers, item.PunchId!, item.CardNo, resolvedBranchId);

            if (teacher != null)
            {
                eventLog.PersonType = "teacher";
                if (string.Equals(settings?.TeacherMode, "Manual", StringComparison.OrdinalIgnoreCase))
                {
                    eventLog.Status = "Skipped";
                    eventLog.ErrorMessage = "Biometric skipped: Staff & Faculty attendance mode is set to Manual Only.";
                    skippedCount++;
                    continue;
                }

                var tKey = (teacher.Id, item.IstDate);
                if (!teacherAttMap.TryGetValue(tKey, out var dayTeacherRecords))
                {
                    dayTeacherRecords = new List<TeacherAttendance>();
                    teacherAttMap[tKey] = dayTeacherRecords;
                }

                var (resolvedStream, _) = ResolveBiometricTeacherStream(teacher, item.IndiaTime, settings, dayTeacherRecords, hasCoachingModule);
                var record = dayTeacherRecords.FirstOrDefault(a => a.Stream == resolvedStream);
                if (record == null)
                {
                    record = new TeacherAttendance
                    {
                        TenantId = resolvedTenantId,
                        BranchId = teacher.BranchId ?? resolvedBranchId,
                        TeacherId = teacher.Id,
                        AttendanceDate = item.IstDate,
                        Stream = resolvedStream,
                        CheckInTime = item.IndiaTime.ToString("HH:mm"),
                        Status = TeacherAttendanceStatus.Present,
                        CaptureSource = "Biometric",
                        MarkedBy = "biometric-hikvision",
                        CapturedAt = item.EventTimeUtc
                    };
                    _db.TeacherAttendances.Add(record);
                    dayTeacherRecords.Add(record);
                }
                else
                {
                    record.Status = TeacherAttendanceStatus.Present;
                    if (string.IsNullOrEmpty(record.CheckInTime))
                    {
                        record.CheckInTime = item.IndiaTime.ToString("HH:mm");
                    }
                    else
                    {
                        var punchMin = item.IndiaTime.Hour * 60 + item.IndiaTime.Minute;
                        var inParts = record.CheckInTime.Split(':');
                        bool isDuplicateScan = inParts.Length >= 2 &&
                                               int.TryParse(inParts[0], out var inH) &&
                                               int.TryParse(inParts[1], out var inM) &&
                                               Math.Abs(punchMin - (inH * 60 + inM)) < 5;
                        if (!isDuplicateScan)
                        {
                            record.CheckOutTime = item.IndiaTime.ToString("HH:mm");
                        }
                    }
                    record.CaptureSource = "Biometric";
                    record.CapturedAt = item.EventTimeUtc;
                }

                record.Status = TeachersController.EvaluateSmartAttendanceStatus(
                    TeacherAttendanceStatus.Present,
                    record.CheckInTime,
                    record.CheckOutTime,
                    settings,
                    record.Stream);

                eventLog.Status = "Processed";
                eventLog.AttendanceId = record.Id;
                processedCount++;
                cacheableEventIds.Add(item.EventId);
                continue;
            }

            eventLog.Status = "Unmapped";
            eventLog.ErrorMessage = $"Unrecognized Biometric ID '{item.PunchId}' (Card: '{item.CardNo}'). Assign this ID to a Student or Teacher in Biometric Mapping UI.";
            unmappedCount++;
        }

        await _db.SaveChangesAsync();
        return Ok(new
        {
            message = "Biometric batch processed.",
            processed = processedCount,
            duplicates = duplicateCount,
            skipped = skippedCount,
            unmapped = unmappedCount,
            cacheableEventIds
        });
    }

    /// <summary>
    /// Streams the latest platform-built Biometric Bridge binary to authenticated customer Bridge instances
    /// for automatic self-update without requiring manual PC visits.
    /// </summary>
    [HttpGet("biometric/bridge-binary")]
    [AllowAnonymous]
    public async Task<IActionResult> DownloadLatestBridgeBinary(
        [FromQuery] Guid? tenantId,
        [FromQuery] string? serialNumber)
    {
        if (!ValidateWebhookKey(out var authError))
        {
            return authError!;
        }

        if (!string.IsNullOrWhiteSpace(serialNumber) && tenantId.HasValue && tenantId.Value != Guid.Empty)
        {
            var validDevice = await _db.BiometricDevices.IgnoreQueryFilters()
                .AsNoTracking()
                .AnyAsync(d => d.SerialNumber == serialNumber.Trim() && d.TenantId == tenantId.Value && d.IsActive);
            if (!validDevice)
            {
                return Unauthorized();
            }
        }

        var bridgePath = Path.Combine(_env.ContentRootPath, "Assets", "IMSERP.BiometricBridge.exe");
        if (!System.IO.File.Exists(bridgePath))
        {
            return NotFound(new { message = "IMSERP Biometric Bridge binary is not present on the server." });
        }

        Response.Headers["Cache-Control"] = "no-store, no-cache, must-revalidate";
        return PhysicalFile(bridgePath, "application/octet-stream", "IMSERP.BiometricBridge.exe");
    }

    private (string? Sha256, long Size) GetBridgeBinaryMetadata()
    {
        try
        {
            var bridgePath = Path.Combine(_env.ContentRootPath, "Assets", "IMSERP.BiometricBridge.exe");
            if (!System.IO.File.Exists(bridgePath))
            {
                return (null, 0L);
            }

            var fi = new FileInfo(bridgePath);
            var ticks = fi.LastWriteTimeUtc.Ticks;
            var length = fi.Length;

            lock (_bridgeHashLock)
            {
                if (_cachedBridgeSha256 != null && _cachedBridgeTicks == ticks && _cachedBridgeLength == length)
                {
                    return (_cachedBridgeSha256, _cachedBridgeLength);
                }
            }

            using var stream = System.IO.File.OpenRead(bridgePath);
            var hashBytes = System.Security.Cryptography.SHA256.HashData(stream);
            var hex = Convert.ToHexString(hashBytes).ToLowerInvariant();

            lock (_bridgeHashLock)
            {
                _cachedBridgeTicks = ticks;
                _cachedBridgeLength = length;
                _cachedBridgeSha256 = hex;
            }

            return (hex, length);
        }
        catch
        {
            return (null, 0L);
        }
    }

    private bool ValidateWebhookKey(out IActionResult? errorResult)
    {
        var webhookKey = _configuration["Biometric:WebhookKey"];
        var suppliedWebhookKey = Request.Headers["X-Biometric-Webhook-Key"].ToString();
        if (string.IsNullOrWhiteSpace(webhookKey) || System.Text.Encoding.UTF8.GetByteCount(webhookKey) < 32)
        {
            errorResult = StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Biometric webhook authentication is not configured." });
            return false;
        }

        if (!System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                System.Text.Encoding.UTF8.GetBytes(webhookKey),
                System.Text.Encoding.UTF8.GetBytes(suppliedWebhookKey)))
        {
            errorResult = Unauthorized();
            return false;
        }

        errorResult = null;
        return true;
    }

    private static Student? SelectMatchedStudent(
        IEnumerable<Student> candidates,
        string punchId,
        string? cardNo,
        Guid? deviceBranchId) =>
        candidates
            .Where(s => !s.IsDeleted &&
                (s.BiometricUserId == punchId ||
                 s.AdmissionNumber == punchId ||
                 s.SchoolRollNumber == punchId ||
                 s.CoachingRollNumber == punchId ||
                 s.RollNumber == punchId ||
                 (cardNo != null && (s.BiometricUserId == cardNo || s.LibraryCardNumber == cardNo))))
            .OrderByDescending(s => s.IsActive)
            .ThenByDescending(s => deviceBranchId.HasValue && s.BranchId == deviceBranchId.Value)
            .ThenByDescending(s => s.BiometricUserId == punchId)
            .ThenByDescending(s => s.AdmissionNumber == punchId)
            .FirstOrDefault();

    private static Teacher? SelectMatchedTeacher(
        IEnumerable<Teacher> candidates,
        string punchId,
        string? cardNo,
        Guid? deviceBranchId) =>
        candidates
            .Where(t =>
                t.BiometricUserId == punchId ||
                t.EmployeeCode == punchId ||
                (cardNo != null && t.BiometricUserId == cardNo))
            .OrderByDescending(t => t.IsActive)
            .ThenByDescending(t => deviceBranchId.HasValue && t.BranchId == deviceBranchId.Value)
            .ThenByDescending(t => t.BiometricUserId == punchId)
            .FirstOrDefault();

    private static DateTime ParseHikvisionEventTimeUtc(string? rawTimeStr)
    {
        if (!string.IsNullOrWhiteSpace(rawTimeStr))
        {
            var trimmed = rawTimeStr.Trim();
            // Hikvision terminals ship with China factory timezone (+08:00) while Indian schools set local IST wall-clock time on the screen.
            if (trimmed.EndsWith("+08:00", StringComparison.OrdinalIgnoreCase) &&
                DateTime.TryParseExact(
                    trimmed[..^6],
                    ["yyyy-MM-ddTHH:mm:ss", "yyyy-MM-dd HH:mm:ss", "yyyy-MM-ddTHH:mm:ss.fff"],
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var wallClockIst))
            {
                return new DateTimeOffset(wallClockIst, TimeSpan.FromHours(5.5)).UtcDateTime;
            }

            bool hasExplicitOffset =
                trimmed.EndsWith("Z", StringComparison.OrdinalIgnoreCase) ||
                System.Text.RegularExpressions.Regex.IsMatch(trimmed, @"[+-]\d{2}:?\d{2}$");

            if (hasExplicitOffset &&
                DateTimeOffset.TryParse(
                    trimmed,
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.RoundtripKind,
                    out var parsedDto))
            {
                return parsedDto.UtcDateTime;
            }

            if (DateTime.TryParse(
                    trimmed,
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.None,
                    out var localWallClock))
            {
                return new DateTimeOffset(DateTime.SpecifyKind(localWallClock, DateTimeKind.Unspecified), TimeSpan.FromHours(5.5)).UtcDateTime;
            }
        }
        return DateTime.UtcNow;
    }

    public sealed record HikvisionBatchPunchItemDto(
        string? EmployeeNoString,
        string? EmployeeNo,
        string? CardNo,
        string? DateTime,
        string? DeviceEventId,
        string? VerifyMode);

    public sealed record HikvisionBatchPushRequestDto(
        string? SerialNumber,
        List<HikvisionBatchPunchItemDto> Events);

    private static string ResolveBiometricStudentStream(Student student, DateTime indiaTime, AttendanceSettings? settings)
    {
        if (student.IsCoachingStudent && !student.IsSchoolStudent)
            return "Coaching";

        if (student.IsSchoolStudent && !student.IsCoachingStudent)
            return "School";

        var punchMin = indiaTime.Hour * 60 + indiaTime.Minute;

        static int? TryParseMin(string? hhmm)
        {
            if (string.IsNullOrWhiteSpace(hhmm)) return null;
            var p = hhmm.Trim().Split(':');
            if (p.Length >= 2 && int.TryParse(p[0], out var h) && int.TryParse(p[1], out var m))
                return h * 60 + m;
            return null;
        }

        var batchStart = TryParseMin(student.Batch?.StartTime);
        var batchEnd = TryParseMin(student.Batch?.EndTime);
        var schoolStart = TryParseMin(settings?.StudentShiftStartTime) ?? (8 * 60 + 30);
        var schoolEnd = TryParseMin(settings?.StudentShiftEndTime) ?? (14 * 60 + 30);

        if (batchStart.HasValue)
        {
            var bEnd = batchEnd ?? (batchStart.Value + 90);
            var upperCap = bEnd < schoolStart ? Math.Min(bEnd + 75, schoolStart - 15) : (bEnd + 90);
            var lowerCap = Math.Max(0, batchStart.Value - 60);
            if (punchMin >= lowerCap && punchMin <= upperCap)
                return "Coaching";
        }
        else
        {
            var cMornStart = TryParseMin(settings?.CoachingMorningStartTime) ?? (6 * 60);
            var cMornEnd = TryParseMin(settings?.CoachingMorningEndTime) ?? (8 * 60);
            var cEveStart = TryParseMin(settings?.CoachingEveningStartTime) ?? (15 * 60 + 30);
            var cEveEnd = TryParseMin(settings?.CoachingEveningEndTime) ?? (20 * 60);

            if ((punchMin >= cMornStart - 45 && punchMin <= Math.Min(cMornEnd + 45, schoolStart - 15)) ||
                (punchMin >= Math.Max(cEveStart - 45, schoolEnd + 30) && punchMin <= cEveEnd + 60))
                return "Coaching";
        }

        return "School";
    }

    /// <summary>
    /// Dynamically resolves whether a teacher biometric punch belongs to School or Coaching
    /// based strictly on AttendanceSettings timings and open/closed sessions for the day.
    /// </summary>
    private static (string Stream, string ShiftScope) ResolveBiometricTeacherStream(
        Teacher teacher,
        DateTime indiaTime,
        AttendanceSettings? settings,
        List<TeacherAttendance> todayRecords,
        bool hasCoachingModule = true)
    {
        if (!hasCoachingModule)
        {
            return ("School", "school");
        }
        var punchMin = indiaTime.Hour * 60 + indiaTime.Minute;

        static int? TryParseMin(string? hhmm)
        {
            if (string.IsNullOrWhiteSpace(hhmm)) return null;
            var p = hhmm.Trim().Split(':');
            if (p.Length >= 2 && int.TryParse(p[0], out var h) && int.TryParse(p[1], out var m))
                return h * 60 + m;
            return null;
        }

        var schoolStart = TryParseMin(settings?.TeacherShiftStartTime) ?? 480;
        var schoolEnd = TryParseMin(settings?.TeacherShiftEndTime) ?? 1020;
        var cMornStart = TryParseMin(settings?.CoachingMorningStartTime);
        var cMornEnd = TryParseMin(settings?.CoachingMorningEndTime);
        var cEveStart = TryParseMin(settings?.CoachingEveningStartTime);

        var activeBatches = teacher.BatchAssignments?
            .Where(a => a.IsActive && a.Batch != null && !a.Batch.IsDeleted)
            .Select(a => a.Batch!)
            .ToList() ?? new List<Batch>();

        // Determine if teacher actually teaches Morning Coaching vs Evening/Afternoon Coaching from their assigned batches
        var morningBatches = activeBatches.Where(b =>
        {
            var bStart = TryParseMin(b.StartTime);
            return string.Equals(b.Shift, "Morning", StringComparison.OrdinalIgnoreCase) ||
                   (bStart.HasValue && bStart.Value < schoolStart);
        }).ToList();

        var eveningBatches = activeBatches.Where(b =>
        {
            var bStart = TryParseMin(b.StartTime);
            return string.Equals(b.Shift, "Evening", StringComparison.OrdinalIgnoreCase) ||
                   string.Equals(b.Shift, "Afternoon", StringComparison.OrdinalIgnoreCase) ||
                   (bStart.HasValue && bStart.Value >= schoolEnd - 30);
        }).ToList();

        bool hasMorningBatch = morningBatches.Count > 0;
        bool hasEveningBatch = eveningBatches.Count > 0;

        // Effective Morning Coaching window (prefer teacher's actual assigned morning batch bounds if set, else global settings)
        int? effMornStart = morningBatches.Select(b => TryParseMin(b.StartTime)).Where(v => v.HasValue).Min() ?? cMornStart;
        int? effMornEnd = morningBatches.Select(b => TryParseMin(b.EndTime)).Where(v => v.HasValue).Max() ?? cMornEnd;

        var mornRec = todayRecords.FirstOrDefault(r =>
            string.Equals(r.Stream, "CoachingMorning", StringComparison.OrdinalIgnoreCase) ||
            (string.Equals(r.Stream, "Coaching", StringComparison.OrdinalIgnoreCase) &&
             (TryParseMin(r.CheckInTime) ?? schoolStart) < schoolStart));
        var schoolRec = todayRecords.FirstOrDefault(r => string.Equals(r.Stream, "School", StringComparison.OrdinalIgnoreCase));
        var eveRec = todayRecords.FirstOrDefault(r =>
            string.Equals(r.Stream, "CoachingEvening", StringComparison.OrdinalIgnoreCase) ||
            (string.Equals(r.Stream, "Coaching", StringComparison.OrdinalIgnoreCase) &&
             (TryParseMin(r.CheckInTime) ?? 0) >= schoolEnd - 30));

        // 1. If Morning Coaching session exists and punch is before School starts -> update same Morning Coaching record
        if (mornRec != null && punchMin < schoolStart - 15)
        {
            return (mornRec.Stream, "coaching_morning");
        }

        // 2. If School session is already OPEN (checked in, no check-out) -> this punch is School Check-Out
        if (schoolRec != null && string.IsNullOrEmpty(schoolRec.CheckOutTime))
        {
            return ("School", "school");
        }

        // 3. If Evening Coaching session exists and punch is still in post-school evening window -> update same Evening Coaching record
        var postSchoolBoundary = cEveStart.HasValue ? Math.Min(schoolEnd, cEveStart.Value) : schoolEnd;
        if (eveRec != null && (string.IsNullOrEmpty(eveRec.CheckOutTime) || punchMin >= postSchoolBoundary - 15))
        {
            return (eveRec.Stream, "coaching_evening");
        }

        // 4. Pre-School Morning Coaching Check-In:
        //    Only if teacher has an active Morning Coaching batch, no Morning Coaching record yet today,
        //    morning window ends at or before school starts, and punch falls inside that morning window.
        if (hasMorningBatch && mornRec == null && effMornStart.HasValue && effMornEnd.HasValue && effMornEnd.Value <= schoolStart)
        {
            if (punchMin >= Math.Max(0, effMornStart.Value - 30) && punchMin < effMornEnd.Value)
            {
                return ("CoachingMorning", "coaching_morning");
            }
        }

        // 5. Post-School Evening Coaching Check-In:
        //    Either School is already checked out and punch is at/after post-school boundary,
        //    OR teacher has no School record today and punches after School Shift End Time (evening-only coaching faculty).
        if (eveRec == null &&
            ((schoolRec != null && !string.IsNullOrEmpty(schoolRec.CheckOutTime) && punchMin >= postSchoolBoundary - 15) ||
             (schoolRec == null && punchMin >= schoolEnd && (hasEveningBatch || cEveStart.HasValue))))
        {
            return ("CoachingEvening", "coaching_evening");
        }

        // Default: School shift (first punch before school ends always routes to School)
        return ("School", "school");
    }

    private static bool IsValidMode(string mode) =>
        mode.Equals("Manual", StringComparison.OrdinalIgnoreCase) ||
        mode.Equals("Biometric", StringComparison.OrdinalIgnoreCase) ||
        mode.Equals("Both", StringComparison.OrdinalIgnoreCase);

    private async Task<bool> HasPermissionAsync(string route, IMSERP.API.Services.MenuPermissionOperation operation)
    {
        if (await _menuPermissions.HasPermissionAsync(route, operation))
        {
            return true;
        }

        // Fallback for Manual Attendance: If checking ManualRoute or CorrectionRoute, check if role has CanCreate / CanEdit on Teacher Attendance or Student Attendance
        if (route == ManualRoute && (operation == IMSERP.API.Services.MenuPermissionOperation.Create || operation == IMSERP.API.Services.MenuPermissionOperation.View))
        {
            return await _menuPermissions.HasAnyPermissionAsync("/teachers/attendance", default, IMSERP.API.Services.MenuPermissionOperation.Create, IMSERP.API.Services.MenuPermissionOperation.Edit) ||
                   await _menuPermissions.HasAnyPermissionAsync("/students/attendance", default, IMSERP.API.Services.MenuPermissionOperation.Create, IMSERP.API.Services.MenuPermissionOperation.Edit);
        }

        if (route == CorrectionRoute && (operation == IMSERP.API.Services.MenuPermissionOperation.Edit || operation == IMSERP.API.Services.MenuPermissionOperation.View))
        {
            return await _menuPermissions.HasPermissionAsync("/teachers/attendance", IMSERP.API.Services.MenuPermissionOperation.Edit) ||
                   await _menuPermissions.HasPermissionAsync("/students/attendance", IMSERP.API.Services.MenuPermissionOperation.Edit);
        }

        return false;
    }
}