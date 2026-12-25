using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Common;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using IMSERP.API.Helpers;
using IMSERP.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TeachersController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IPasswordHasherService _passwordHasher;
    private readonly IWebHostEnvironment _env;
    private readonly IMenuPermissionService _menuPermissions;

    public TeachersController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IPasswordHasherService passwordHasher,
        IWebHostEnvironment env,
        IMenuPermissionService menuPermissions)
    {
        _db = db;
        _currentUser = currentUser;
        _passwordHasher = passwordHasher;
        _env = env;
        _menuPermissions = menuPermissions;
    }

    // ─── Helper ──────────────────────────────────────────────
    private static TeacherDto MapTeacher(Teacher t, int batchCount, string? classTeacherOf = null, List<string>? assignedClasses = null, bool maskFinancials = false) => new(
        t.Id, t.EmployeeCode, t.FullName, t.FatherName,
        t.Gender.ToString(), t.DateOfBirth, t.Qualification,
        t.Specialization, t.ExperienceYears, t.PhoneNumber,
        t.WhatsAppPhone, t.Email, t.Address, t.PhotoUrl,
        t.JoiningDate, t.LeavingDate, t.IsActive, t.CreatedAt, batchCount,
        t.BranchId, t.Branch?.Name,
        t.UserId, t.User?.Username, t.UserId.HasValue,
        t.IsTransportStaff, t.TransportAllocationId,
        t.TransportAllocation?.Route?.RouteName,
        t.TransportAllocation?.Stop?.StopName,
        t.TransportAllocation?.Vehicle?.VehicleNumber,
        t.IsHostelResident, t.HostelBedId,
        t.HostelBed?.Room?.Hostel?.Name,
        t.HostelBed?.Room?.RoomNumber,
        t.HostelBed?.BedCode,
        0, 0,
        t.StaffType.ToString(), t.Department, t.Designation,
        maskFinancials ? null : t.BankName,
        maskFinancials ? null : t.BankAccountNumber,
        maskFinancials ? null : t.BankIfscCode,
        maskFinancials ? null : t.BankAccountHolder,
        maskFinancials ? null : t.PanNumber,
        maskFinancials ? null : t.AadhaarNumber,
        maskFinancials ? null : t.UanNumber,
        t.EmploymentType,
        t.BloodGroup, t.EmergencyContactName, t.EmergencyContactPhone,
        t.BiometricUserId,
        classTeacherOf,
        assignedClasses ?? new List<string>(),
        maskFinancials ? null : t.UpiId,
        t.ClassificationId,
        t.Classification?.Name);

    private Task<IMSERP.Domain.Entities.User?> GetCurrentUserWithRoleAsync() =>
        _currentUser.UserId == Guid.Empty
            ? Task.FromResult<IMSERP.Domain.Entities.User?>(null)
            : _db.Users.IgnoreQueryFilters().AsNoTracking()
                .Include(u => u.AssignedRole)
                .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);

    private static bool IsSelfServiceRoleLabel(IMSERP.Domain.Entities.User user)
    {
        var roleLabel = (user.AssignedRole?.Name ?? user.Role.ToString()).Trim();
        return roleLabel.Equals("Teacher", StringComparison.OrdinalIgnoreCase) ||
               roleLabel.Equals("Faculty", StringComparison.OrdinalIgnoreCase) ||
               user.Role == IMSERP.Domain.Enums.UserRole.Student ||
               user.Role == IMSERP.Domain.Enums.UserRole.Parent;
    }

    private async Task<bool> CanManageStaffAsync()
    {
        if (_currentUser.UserId == Guid.Empty) return false;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking()
            .Include(u => u.AssignedRole)
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId && u.IsActive);
        if (user == null) return false;

        // Core Admin, HR, or Accountant roles have staff management / salary authority
        if (user.Role == IMSERP.Domain.Enums.UserRole.SuperAdmin ||
            user.Role == IMSERP.Domain.Enums.UserRole.InstituteAdmin ||
            user.Role == IMSERP.Domain.Enums.UserRole.HR ||
            user.Role == IMSERP.Domain.Enums.UserRole.Accountant)
        {
            return true;
        }

        // Dynamically honor Roles & Permissions across any custom role (e.g., Principal, Coordinator, Office Admin)
        if (await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Create) ||
            await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Edit) ||
            await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Delete) ||
            await _menuPermissions.HasPermissionAsync("/teachers/payments", MenuPermissionOperation.View) ||
            await _menuPermissions.HasPermissionAsync("/teachers/salary", MenuPermissionOperation.View) ||
            await _menuPermissions.HasPermissionAsync("/teachers/fnf", MenuPermissionOperation.View))
        {
            return true;
        }

        if (await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.View) &&
            !IsSelfServiceRoleLabel(user))
        {
            return true;
        }

        return false;
    }

    private async Task<bool> CanManageSubModuleAsync(
        IMSERP.Domain.Entities.User? user,
        string subModuleRoute,
        params MenuPermissionOperation[] operations)
    {
        if (user == null || !user.IsActive) return false;

        if (user.Role == IMSERP.Domain.Enums.UserRole.SuperAdmin ||
            user.Role == IMSERP.Domain.Enums.UserRole.InstituteAdmin ||
            user.Role == IMSERP.Domain.Enums.UserRole.HR)
        {
            return true;
        }

        if (await CanManageStaffAsync())
        {
            return true;
        }

        var isSelfService = IsSelfServiceRoleLabel(user);
        foreach (var op in operations)
        {
            if (isSelfService && op == MenuPermissionOperation.View)
            {
                continue;
            }
            if (await _menuPermissions.HasPermissionAsync(subModuleRoute, op))
            {
                return true;
            }
        }

        return false;
    }

    private async Task<bool> CanManageAttendanceRecordsAsync(IMSERP.Domain.Entities.User? user, bool requireDelete = false)
    {
        if (user == null || !user.IsActive) return false;

        if (user.Role == IMSERP.Domain.Enums.UserRole.SuperAdmin ||
            user.Role == IMSERP.Domain.Enums.UserRole.InstituteAdmin ||
            user.Role == IMSERP.Domain.Enums.UserRole.HR)
        {
            return true;
        }

        if (requireDelete)
        {
            if (await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Delete) ||
                await _menuPermissions.HasPermissionAsync("/attendance/permissions/correction", MenuPermissionOperation.Delete))
            {
                return true;
            }
            return !IsSelfServiceRoleLabel(user) &&
                   await _menuPermissions.HasPermissionAsync("/teachers/attendance", MenuPermissionOperation.Delete);
        }

        if (await CanManageStaffAsync())
        {
            return true;
        }

        if (!IsSelfServiceRoleLabel(user) &&
            (await _menuPermissions.HasPermissionAsync("/teachers/attendance", MenuPermissionOperation.View) ||
             await _menuPermissions.HasPermissionAsync("/teachers/attendance", MenuPermissionOperation.Edit) ||
             await _menuPermissions.HasPermissionAsync("/attendance/permissions/manual", MenuPermissionOperation.Create) ||
             await _menuPermissions.HasPermissionAsync("/attendance/permissions/correction", MenuPermissionOperation.Edit)))
        {
            return true;
        }

        return await HasAttendancePermissionAsync("/attendance/permissions/correction", edit: true);
    }

    private async Task<bool> CanEditPublicHolidayOrSundayAsync()
    {
        if (_currentUser.UserId == Guid.Empty) return false;

        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user?.RoleId == null) return false;

        return await _db.RolePermissions.AsNoTracking()
            .Where(rp => rp.RoleId == user.RoleId && rp.CanEdit)
            .Join(_db.MenuItems,
                permission => permission.MenuItemId,
                menu => menu.Id,
                (permission, menu) => menu.RouteUrl)
            .AnyAsync(route => route == "/teachers/attendance/ph-sun-edit");
    }

    private async Task<string> GetTeacherWeeklyOffPatternAsync(Guid? tenantId = null, string? stream = null)
    {
        var tid = tenantId ?? _currentUser.TenantId;
        var settings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tid);
        if (string.Equals(stream, "Coaching", StringComparison.OrdinalIgnoreCase))
            return settings?.CoachingWeeklyOffPattern ?? "SundayOnly";
        return settings?.TeacherWeeklyOffPattern ?? "SundayOnly";
    }

    private async Task<bool> IsPublicHolidayOrSundayAsync(DateTime date, string? stream = null)
    {
        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync(_currentUser.TenantId, stream);
        if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) return true;

        return await _db.Holidays.AsNoTracking()
            .AnyAsync(h => h.IsActive && h.StartDate.Date <= date.Date && h.EndDate.Date >= date.Date);
    }

    private async Task<bool> IsManualAttendanceAllowedAsync()
    {
        var settings = await _db.AttendanceSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        return !string.Equals(settings?.TeacherMode, "Biometric", StringComparison.OrdinalIgnoreCase);
    }

    private async Task<bool> HasAttendancePermissionAsync(string route, bool edit, bool delete = false)
    {
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking()
            .Include(u => u.AssignedRole)
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user == null) return false;
        if (user.Role == IMSERP.Domain.Enums.UserRole.SuperAdmin || user.Role == IMSERP.Domain.Enums.UserRole.InstituteAdmin) return true;
        if (user.RoleId == null) return false;

        var hasDirect = await _db.RolePermissions.AsNoTracking()
            .Where(permission => permission.RoleId == user.RoleId && (delete ? permission.CanDelete : edit ? permission.CanEdit : permission.CanCreate))
            .Join(_db.MenuItems, permission => permission.MenuItemId, menu => menu.Id, (permission, menu) => menu.RouteUrl)
            .AnyAsync(routeUrl => routeUrl == route);
        if (hasDirect) return true;

        // Fallback: If user has permission on /teachers/attendance, allow manual marking/correction/delete
        if (route == "/attendance/permissions/manual" || route == "/attendance/permissions/correction")
        {
            if (IsSelfServiceRoleLabel(user) && (route == "/attendance/permissions/correction" || delete))
                return false;

            return await _db.RolePermissions.AsNoTracking()
                .Where(permission => permission.RoleId == user.RoleId && (delete ? permission.CanDelete : edit ? permission.CanEdit : (permission.CanCreate || permission.CanEdit)))
                .Join(_db.MenuItems, permission => permission.MenuItemId, menu => menu.Id, (permission, menu) => menu.RouteUrl)
                .AnyAsync(routeUrl => routeUrl == "/teachers/attendance");
        }

        return false;
    }

    // ─── Teacher CRUD ─────────────────────────────────────────

    /// <summary>
    /// Generates a clean, short company prefix (2-4 uppercase characters) based on Company / Tenant Name.
    /// E.g. "National Public School" -> "NPS", "Delhi Coaching Hub" -> "DCH", "Galaxy Academy" -> "GA"
    /// </summary>
    public static string GenerateShortCompanyPrefix(string? companyName, string? tenantCode)
    {
        if (!string.IsNullOrWhiteSpace(companyName))
        {
            var cleaned = System.Text.RegularExpressions.Regex.Replace(companyName.Trim(), @"[^\w\s]", " ");
            var words = cleaned.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

            if (words.Length >= 2)
            {
                var significant = words
                    .Where(w => !new[] { "AND", "THE", "OF", "FOR", "IN", "TO", "A", "AN" }.Contains(w.ToUpperInvariant()))
                    .ToList();

                var targetWords = significant.Count >= 2 ? significant : words.ToList();
                var initials = string.Concat(targetWords.Take(3).Select(w => char.ToUpperInvariant(w[0])));
                if (initials.Length >= 2)
                {
                    return initials;
                }
            }
            else if (words.Length == 1 && words[0].Length >= 2)
            {
                var w = words[0].Trim();
                return (w.Length <= 3 ? w : w.Substring(0, 3)).ToUpperInvariant();
            }
        }

        if (!string.IsNullOrWhiteSpace(tenantCode))
        {
            var code = tenantCode.Trim();
            return (code.Length <= 4 ? code : code.Substring(0, 3)).ToUpperInvariant();
        }

        return "EMP";
    }

    /// <summary>
    /// Auto-generate next employee code for this tenant.
    /// Format: {DynamicCompanyPrefix}-{StaffType}-{001}  e.g. JC-TCH-040
    /// </summary>
    [HttpGet("next-employee-code")]
    public async Task<ActionResult<object>> GetNextEmployeeCode([FromQuery] string? staffType = null, [FromQuery] Guid? classificationId = null)
    {
        var tenant = await _db.Tenants
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        var tenantPrefix = GenerateShortCompanyPrefix(tenant?.Name, tenant?.Code);

        string? dbPrefix = null;
        if (classificationId.HasValue && classificationId.Value != Guid.Empty)
        {
            var cls = await _db.StaffClassifications.AsNoTracking().FirstOrDefaultAsync(c => c.Id == classificationId.Value);
            if (cls != null)
            {
                dbPrefix = !string.IsNullOrWhiteSpace(cls.CodePrefix)
                    ? cls.CodePrefix.Trim().ToUpperInvariant()
                    : (cls.BaseStaffType == StaffType.Teaching ? "TCH" : "ADM");
            }
        }

        // Approach 1: Category-specific prefix
        var normalized = (staffType ?? "1").Trim().ToLowerInvariant();
        string typePrefix = dbPrefix ?? (normalized switch
        {
            "1" or "teaching" or "teacher" or "tch" => "TCH",
            "2" or "admin" or "administrative" or "management" or "adm" => "ADM",
            "3" or "hr" or "operations" => "HR",
            "4" or "accounts" or "finance" or "accountant" or "acc" => "ACC",
            "5" or "support" or "facility" or "sup" => "SUP",
            _ => "TCH"
        });

        var prefixPattern = $"{tenantPrefix}-{typePrefix}-";
        var existingCodes = await _db.Teachers
            .Where(t => t.TenantId == _currentUser.TenantId && (t.EmployeeCode.StartsWith(prefixPattern) || t.EmployeeCode.Contains($"-{typePrefix}-")))
            .Select(t => t.EmployeeCode)
            .ToListAsync();

        int maxNumber = 0;
        foreach (var c in existingCodes)
        {
            var idx = c.LastIndexOf('-');
            if (idx >= 0 && idx < c.Length - 1)
            {
                var suffix = c.Substring(idx + 1);
                if (int.TryParse(suffix, out var num) && num > maxNumber)
                {
                    maxNumber = num;
                }
            }
        }

        var nextNumber = maxNumber + 1;
        var code = $"{tenantPrefix}-{typePrefix}-{nextNumber:D3}";

        while (await _db.Teachers.AnyAsync(t => t.TenantId == _currentUser.TenantId && t.EmployeeCode == code))
        {
            nextNumber++;
            code = $"{tenantPrefix}-{typePrefix}-{nextNumber:D3}";
        }

        return Ok(new { code });
    }

    /// <summary>
    /// Check if phone, email, or WhatsApp already exists for another teacher in this tenant.
    /// Pass excludeId when editing to skip the current teacher.
    /// </summary>
    [HttpGet("check-duplicate")]
    public async Task<ActionResult<object>> CheckDuplicate(
        [FromQuery] string? phone = null,
        [FromQuery] string? email = null,
        [FromQuery] string? whatsApp = null,
        [FromQuery] Guid? excludeId = null)
    {
        var phoneExists = false;
        var emailExists = false;
        var whatsAppExists = false;

        if (!string.IsNullOrWhiteSpace(phone))
        {
            var p = phone.Trim();
            var q = _db.Teachers.Where(t => t.IsActive && t.PhoneNumber == p);
            if (excludeId.HasValue) q = q.Where(t => t.Id != excludeId.Value);
            phoneExists = await q.AnyAsync();
        }

        if (!string.IsNullOrWhiteSpace(whatsApp))
        {
            var w = whatsApp.Trim();
            var q = _db.Teachers.Where(t => t.IsActive && (t.WhatsAppPhone == w || t.PhoneNumber == w));
            if (excludeId.HasValue) q = q.Where(t => t.Id != excludeId.Value);
            whatsAppExists = await q.AnyAsync();
        }

        if (!string.IsNullOrWhiteSpace(email))
        {
            var e = email.Trim().ToLower();
            var q = _db.Teachers.Where(t => t.IsActive && t.Email != null && t.Email.ToLower() == e);
            if (excludeId.HasValue) q = q.Where(t => t.Id != excludeId.Value);
            emailExists = await q.AnyAsync();
        }

        return Ok(new { phoneExists, emailExists, whatsAppExists });
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<TeacherDto>>> GetTeachers([FromQuery] bool activeOnly = true, [FromQuery] string? staffType = null)
    {
        var q = _db.Teachers.AsNoTracking()
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Class)
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Section)
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Batch)
            .Include(t => t.Branch)
            .Include(t => t.User)
            .Include(t => t.Classification)
            .AsSplitQuery()
            .AsQueryable();

        var settledTeacherIds = _db.TeacherFnFSettlements
            .Where(s => s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed")
            .Select(s => s.TeacherId);
        q = q.Where(t => t.IsActive && t.EmploymentType != "Deleted" && !settledTeacherIds.Contains(t.Id) && (!t.LeavingDate.HasValue || t.LeavingDate.Value.Date >= DateTime.UtcNow.Date));

        if (!string.IsNullOrWhiteSpace(staffType) && !string.Equals(staffType, "All", StringComparison.OrdinalIgnoreCase))
        {
            if (Enum.TryParse<StaffType>(staffType, true, out var parsedStaffType))
            {
                q = q.Where(t => t.StaffType == parsedStaffType);

                if (parsedStaffType == StaffType.Teaching)
                {
                    // Strict protection: exclude any non-teaching staff (Accountant, clerk, peon, driver, etc.)
                    // even if legacy database record had default StaffType=1
                    var nonTeachingKeywords = new[] { "account", "clerk", "peon", "driver", "conductor", "guard", "cashier", "receptionist", "librarian", "sweeper", "security", "gatekeeper", "warden" };
                    foreach (var kw in nonTeachingKeywords)
                    {
                        q = q.Where(t =>
                            (t.Designation == null || !t.Designation.ToLower().Contains(kw)) &&
                            (t.Department == null || !t.Department.ToLower().Contains(kw)) &&
                            (t.FullName == null || !t.FullName.ToLower().Contains(kw))
                        );
                    }
                }
            }
        }

        // Pehle DB se raw data lo, phir C# mein map karo (EF Core translation issue avoid)
        var rawList = await q.OrderBy(t => t.FullName).ToListAsync();
        var allTeacherIds = rawList.Select(t => t.Id).ToList();
        var ctSections = await _db.SchoolSections.AsNoTracking()
            .Where(s => s.ClassTeacherId != null && allTeacherIds.Contains(s.ClassTeacherId.Value) && s.IsActive)
            .Include(s => s.Class)
            .ToListAsync();
        var ctMap = ctSections
            .GroupBy(s => s.ClassTeacherId!.Value)
            .ToDictionary(
                g => g.Key,
                g => g.First().Class != null ? $"{g.First().Class!.Name} - {g.First().Name}" : g.First().Name
            );

        var canManage = await CanManageStaffAsync();
        var currentUserId = _currentUser.UserId;

        var list = rawList.Select(t => {
            var assignedClasses = t.BatchAssignments
                .Where(a => a.IsActive)
                .Select(a => a.Class != null
                    ? (a.Section != null ? $"{a.Class.Name}-{a.Section.Name}" : a.Class.Name)
                    : (a.Batch != null ? a.Batch.Name : null))
                .Where(x => !string.IsNullOrEmpty(x))
                .Select(x => x!)
                .Distinct()
                .ToList();
            ctMap.TryGetValue(t.Id, out var classTeacherOf);
            bool isSelf = t.UserId.HasValue && t.UserId.Value == currentUserId;
            bool maskFinancials = !canManage && !isSelf;
            return MapTeacher(t, t.BatchAssignments.Count(a => a.IsActive), classTeacherOf, assignedClasses, maskFinancials);
        }).ToList();

        return Ok(list);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResult<TeacherDto>>> GetTeachersPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "fullName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] bool? isActive = null,
        [FromQuery] string? staffType = null)
    {
        var q = _db.Teachers.AsNoTracking()
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Class)
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Section)
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Batch)
            .Include(t => t.Branch)
            .Include(t => t.User)
            .Include(t => t.Classification)
            .AsSplitQuery()
            .AsQueryable();

        var settledTeacherIds = _db.TeacherFnFSettlements
            .Where(s => s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed")
            .Select(s => s.TeacherId);

        q = q.Where(t => t.EmploymentType != "Deleted");
        if (!isActive.HasValue || isActive.Value)
        {
            q = q.Where(t => t.IsActive && !settledTeacherIds.Contains(t.Id));
        }
        else
        {
            q = q.Where(t => !t.IsActive);
        }

        if (!string.IsNullOrWhiteSpace(staffType) && !string.Equals(staffType, "All", StringComparison.OrdinalIgnoreCase))
        {
            if (Enum.TryParse<StaffType>(staffType, true, out var parsedStaffType))
            {
                q = q.Where(t => t.StaffType == parsedStaffType);

                if (parsedStaffType == StaffType.Teaching)
                {
                    // Strict protection: exclude any non-teaching staff (Accountant, clerk, peon, driver, etc.)
                    // even if legacy database record had default StaffType=1
                    var nonTeachingKeywords = new[] { "account", "clerk", "peon", "driver", "conductor", "guard", "cashier", "receptionist", "librarian", "sweeper", "security", "gatekeeper", "warden" };
                    foreach (var kw in nonTeachingKeywords)
                    {
                        q = q.Where(t =>
                            (t.Designation == null || !t.Designation.ToLower().Contains(kw)) &&
                            (t.Department == null || !t.Department.ToLower().Contains(kw)) &&
                            (t.FullName == null || !t.FullName.ToLower().Contains(kw))
                        );
                    }
                }
            }
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            q = q.Where(t => t.FullName.ToLower().Contains(term) ||
                              t.EmployeeCode.ToLower().Contains(term) ||
                              (t.Specialization != null && t.Specialization.ToLower().Contains(term)) ||
                              (t.Department != null && t.Department.ToLower().Contains(term)) ||
                              (t.Designation != null && t.Designation.ToLower().Contains(term)) ||
                              t.PhoneNumber.Contains(term));
        }

        // if-else instead of switch — avoids EF Core expression tree ambiguity with mixed key types
        var sortKey = sortBy?.ToLower() ?? "fullname";
        if (sortKey == "employeecode")
            q = sortDescending ? q.OrderByDescending(t => t.EmployeeCode) : q.OrderBy(t => t.EmployeeCode);
        else if (sortKey == "specialization")
            q = sortDescending ? q.OrderByDescending(t => t.Specialization) : q.OrderBy(t => t.Specialization);
        else if (sortKey == "joiningdate")
            q = sortDescending ? q.OrderByDescending(t => t.JoiningDate) : q.OrderBy(t => t.JoiningDate);
        else if (sortKey == "experience")
            q = sortDescending ? q.OrderByDescending(t => t.ExperienceYears) : q.OrderBy(t => t.ExperienceYears);
        else
            q = sortDescending ? q.OrderByDescending(t => t.FullName) : q.OrderBy(t => t.FullName);

        var totalCount = await q.CountAsync();

        // Pehle DB se raw data lo, phir C# mein map karo (EF Core translation issue avoid)
        var rawItems = await q
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var pageTeacherIds = rawItems.Select(t => t.Id).ToList();
        var ctSections = await _db.SchoolSections.AsNoTracking()
            .Where(s => s.ClassTeacherId != null && pageTeacherIds.Contains(s.ClassTeacherId.Value) && s.IsActive)
            .Include(s => s.Class)
            .ToListAsync();
        var ctMap = ctSections
            .GroupBy(s => s.ClassTeacherId!.Value)
            .ToDictionary(
                g => g.Key,
                g => g.First().Class != null ? $"{g.First().Class!.Name} - {g.First().Name}" : g.First().Name
            );

        var canManagePaged = await CanManageStaffAsync();
        var currentUserIdPaged = _currentUser.UserId;

        var items = rawItems
            .Select(t => {
                var assignedClasses = t.BatchAssignments
                    .Where(a => a.IsActive)
                    .Select(a => a.Class != null
                        ? (a.Section != null ? $"{a.Class.Name}-{a.Section.Name}" : a.Class.Name)
                        : (a.Batch != null ? a.Batch.Name : null))
                    .Where(x => !string.IsNullOrEmpty(x))
                    .Select(x => x!)
                    .Distinct()
                    .ToList();
                ctMap.TryGetValue(t.Id, out var classTeacherOf);
                bool isSelf = t.UserId.HasValue && t.UserId.Value == currentUserIdPaged;
                bool maskFinancials = !canManagePaged && !isSelf;
                return MapTeacher(t, t.BatchAssignments.Count(a => a.IsActive), classTeacherOf, assignedClasses, maskFinancials);
            })
            .ToList();

        return Ok(new PagedResult<TeacherDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<TeacherDto>> GetTeacherById(Guid id)
    {
        var t = await _db.Teachers.AsNoTracking()
            .Include(x => x.BatchAssignments).ThenInclude(a => a.Class)
            .Include(x => x.BatchAssignments).ThenInclude(a => a.Section)
            .Include(x => x.BatchAssignments).ThenInclude(a => a.Batch)
            .Include(x => x.Branch)
            .Include(x => x.User)
            .Include(x => x.Classification)
            .FirstOrDefaultAsync(x => x.Id == id);
        if (t == null) return NotFound();

        var ctSection = await _db.SchoolSections.AsNoTracking()
            .Where(s => s.ClassTeacherId == id && s.IsActive)
            .Include(s => s.Class)
            .FirstOrDefaultAsync();
        string? classTeacherOf = ctSection != null
            ? (ctSection.Class != null ? $"{ctSection.Class.Name} - {ctSection.Name}" : ctSection.Name)
            : null;

        var assignedClasses = t.BatchAssignments
            .Where(a => a.IsActive)
            .Select(a => a.Class != null
                ? (a.Section != null ? $"{a.Class.Name}-{a.Section.Name}" : a.Class.Name)
                : (a.Batch != null ? a.Batch.Name : null))
            .Where(x => !string.IsNullOrEmpty(x))
            .Select(x => x!)
            .Distinct()
            .ToList();

        var canManageSingle = await CanManageStaffAsync();
        bool isSelfSingle = t.UserId.HasValue && t.UserId.Value == _currentUser.UserId;
        bool maskFinancialsSingle = !canManageSingle && !isSelfSingle;

        return Ok(MapTeacher(t, t.BatchAssignments.Count(a => a.IsActive), classTeacherOf, assignedClasses, maskFinancialsSingle));
    }

    /// <summary>
    /// Creates or links an ERP login User account for this Teacher.
    /// </summary>
    [HttpPost("{id}/create-user")]
    public async Task<ActionResult<object>> CreateUserAccount(Guid id, [FromBody] CreateTeacherUserAccountDto dto)
    {
        var teacher = await _db.Teachers.Include(t => t.User).FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        if (teacher.UserId.HasValue)
        {
            return BadRequest(new { message = "Teacher already has a linked login account." });
        }

        var username = dto.Username.Trim();
        var existingUser = await _db.Users.AnyAsync(u => u.Username.ToLower() == username.ToLower());
        if (existingUser)
        {
            return BadRequest(new { message = $"Username '{username}' is already taken." });
        }

        Guid roleId;
        UserRole userRole = UserRole.Teacher;
        if (dto.RoleId.HasValue && dto.RoleId.Value != Guid.Empty)
        {
            roleId = dto.RoleId.Value;
            var assignedRole = await _db.Roles.FirstOrDefaultAsync(r => r.Id == roleId);
            if (assignedRole != null && Enum.TryParse<UserRole>(assignedRole.Name, true, out var parsedRole))
            {
                userRole = parsedRole;
            }
        }
        else
        {
            var teacherRole = await _db.Roles.FirstOrDefaultAsync(r => r.Name.ToLower() == "teacher")
                ?? await _db.Roles.FirstOrDefaultAsync(r => r.IsActive);
            roleId = teacherRole?.Id ?? Guid.NewGuid();
        }

        string? photoToSet = teacher.PhotoUrl;
        if (!string.IsNullOrWhiteSpace(dto.ProfilePhoto))
        {
            if (dto.ProfilePhoto.StartsWith("data:image"))
            {
                photoToSet = ImageStorageHelper.SaveBase64Image(dto.ProfilePhoto, "teachers", teacher.Id.ToString(), _env.ContentRootPath);
            }
            else
            {
                photoToSet = dto.ProfilePhoto.Trim();
            }
            teacher.PhotoUrl = photoToSet;
        }

        var user = new User
        {
            TenantId = _currentUser.TenantId,
            BranchId = teacher.BranchId ?? _currentUser.BranchId,
            Username = username,
            PasswordHash = _passwordHasher.HashPassword(dto.Password),
            FullName = teacher.FullName,
            Email = teacher.Email,
            PhoneNumber = teacher.PhoneNumber,
            Role = userRole,
            RoleId = roleId,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            ProfilePhoto = photoToSet
        };

        _db.Users.Add(user);
        teacher.UserId = user.Id;
        await _db.SaveChangesAsync();

        return Ok(new { 
            message = "Staff user account created successfully.", 
            userId = user.Id, 
            username = user.Username,
            photoUrl = photoToSet
        });
    }

    [HttpPost]
    public async Task<ActionResult<TeacherDto>> CreateTeacher([FromBody] CreateTeacherDto dto)
    {
        var exists = await _db.Teachers.AnyAsync(t => t.IsActive && t.EmployeeCode == dto.EmployeeCode.Trim());
        if (exists) return BadRequest(new { message = "Employee code already exists." });

        if (!Enum.TryParse<Gender>(dto.Gender, true, out var gender))
            return BadRequest(new { message = "Invalid gender value." });

        // Server-side duplicate checks
        var phone = dto.PhoneNumber.Trim();
        if (await _db.Teachers.AnyAsync(t => t.IsActive && t.PhoneNumber == phone))
        {
            return BadRequest(new { message = $"Phone number '{phone}' is already registered with another staff member." });
        }

        if (!string.IsNullOrWhiteSpace(dto.WhatsAppPhone))
        {
            var wa = dto.WhatsAppPhone.Trim();
            if (await _db.Teachers.AnyAsync(t => t.IsActive && (t.WhatsAppPhone == wa || t.PhoneNumber == wa)))
            {
                return BadRequest(new { message = $"WhatsApp number '{wa}' is already registered with another staff member." });
            }
        }

        if (!string.IsNullOrWhiteSpace(dto.Email))
        {
            var email = dto.Email.Trim().ToLower();
            if (await _db.Teachers.AnyAsync(t => t.IsActive && t.Email != null && t.Email.ToLower() == email))
            {
                return BadRequest(new { message = $"Email '{dto.Email.Trim()}' is already registered with another staff member." });
            }
        }

        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;
        if (!targetBranchId.HasValue || targetBranchId.Value == Guid.Empty)
        {
            var mainBranch = await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.IsMainBranch);
            targetBranchId = mainBranch?.Id;
        }

        StaffType staffType = StaffType.Teaching;
        if (dto.ClassificationId.HasValue && dto.ClassificationId.Value != Guid.Empty)
        {
            var clsEntity = await _db.StaffClassifications.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dto.ClassificationId.Value);
            if (clsEntity != null)
            {
                staffType = clsEntity.BaseStaffType;
            }
        }
        else if (!string.IsNullOrWhiteSpace(dto.StaffType) && Enum.TryParse<StaffType>(dto.StaffType, true, out var st))
        {
            staffType = st;
        }

        var teacherId = Guid.NewGuid();
        string? savedPhoto = null;
        if (!string.IsNullOrWhiteSpace(dto.PhotoUrl))
        {
            savedPhoto = ImageStorageHelper.SaveBase64Image(dto.PhotoUrl, "teachers", teacherId.ToString(), _env.ContentRootPath) ?? dto.PhotoUrl.Trim();
        }

        var teacher = new Teacher
        {
            Id = teacherId,
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            EmployeeCode = dto.EmployeeCode.Trim(),
            FullName = dto.FullName.Trim(),
            FatherName = dto.FatherName?.Trim(),
            Gender = gender,
            StaffType = staffType,
            ClassificationId = dto.ClassificationId,
            Department = dto.Department?.Trim(),
            Designation = dto.Designation?.Trim(),
            DateOfBirth = dto.DateOfBirth,
            Qualification = dto.Qualification?.Trim(),
            Specialization = dto.Specialization?.Trim(),
            ExperienceYears = dto.ExperienceYears,
            PhoneNumber = phone,
            WhatsAppPhone = dto.WhatsAppPhone?.Trim(),
            Email = dto.Email?.Trim(),
            Address = dto.Address?.Trim(),
            PhotoUrl = savedPhoto,
            JoiningDate = dto.JoiningDate,
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            // Bank & Statutory Details
            BankName = dto.BankName?.Trim(),
            BankAccountNumber = dto.BankAccountNumber?.Trim(),
            BankIfscCode = dto.BankIfscCode?.Trim()?.ToUpper(),
            BankAccountHolder = dto.BankAccountHolder?.Trim(),
            UpiId = string.IsNullOrWhiteSpace(dto.UpiId) ? null : dto.UpiId.Trim().ToLowerInvariant(),
            PanNumber = dto.PanNumber?.Trim()?.ToUpper(),
            AadhaarNumber = dto.AadhaarNumber?.Trim(),
            UanNumber = dto.UanNumber?.Trim(),
            EmploymentType = dto.EmploymentType?.Trim(),
            BloodGroup = dto.BloodGroup?.Trim(),
            EmergencyContactName = dto.EmergencyContactName?.Trim(),
            EmergencyContactPhone = dto.EmergencyContactPhone?.Trim(),
            BiometricUserId = string.IsNullOrWhiteSpace(dto.BiometricUserId) ? null : dto.BiometricUserId.Trim()
        };

        _db.Teachers.Add(teacher);
        await _db.SaveChangesAsync();

        if (teacher.BranchId.HasValue)
        {
            teacher.Branch = await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == teacher.BranchId);
        }

        return Ok(MapTeacher(teacher, 0));
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<TeacherDto>> UpdateTeacher(Guid id, [FromBody] CreateTeacherDto dto)
    {
        var teacher = await _db.Teachers.Include(t => t.BatchAssignments).Include(t => t.Branch).FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound();

        if (!Enum.TryParse<Gender>(dto.Gender, true, out var gender))
            return BadRequest(new { message = "Invalid gender value." });

        // Server-side duplicate checks excluding current teacher
        var phone = dto.PhoneNumber.Trim();
        if (await _db.Teachers.AnyAsync(t => t.PhoneNumber == phone && t.Id != id))
        {
            return BadRequest(new { message = $"Phone number '{phone}' is already registered with another staff member." });
        }

        if (!string.IsNullOrWhiteSpace(dto.WhatsAppPhone))
        {
            var wa = dto.WhatsAppPhone.Trim();
            if (await _db.Teachers.AnyAsync(t => (t.WhatsAppPhone == wa || t.PhoneNumber == wa) && t.Id != id))
            {
                return BadRequest(new { message = $"WhatsApp number '{wa}' is already registered with another staff member." });
            }
        }

        if (!string.IsNullOrWhiteSpace(dto.Email))
        {
            var email = dto.Email.Trim().ToLower();
            if (await _db.Teachers.AnyAsync(t => t.Email != null && t.Email.ToLower() == email && t.Id != id))
            {
                return BadRequest(new { message = $"Email '{dto.Email.Trim()}' is already registered with another staff member." });
            }
        }

        if (dto.BranchId.HasValue && dto.BranchId.Value != Guid.Empty)
        {
            teacher.BranchId = dto.BranchId.Value;
        }
        else if (!teacher.BranchId.HasValue && _currentUser.BranchId.HasValue)
        {
            teacher.BranchId = _currentUser.BranchId;
        }

        if (dto.ClassificationId.HasValue && dto.ClassificationId.Value != Guid.Empty)
        {
            var clsUpdate = await _db.StaffClassifications.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dto.ClassificationId.Value);
            if (clsUpdate != null)
            {
                teacher.ClassificationId = clsUpdate.Id;
                teacher.StaffType = clsUpdate.BaseStaffType;
            }
        }
        else if (!string.IsNullOrWhiteSpace(dto.StaffType) && Enum.TryParse<StaffType>(dto.StaffType, true, out var stUpdate))
        {
            teacher.StaffType = stUpdate;
            teacher.ClassificationId = dto.ClassificationId;
        }
        teacher.Department = dto.Department?.Trim();
        teacher.Designation = dto.Designation?.Trim();

        teacher.FullName = dto.FullName.Trim();
        teacher.FatherName = dto.FatherName?.Trim();
        teacher.Gender = gender;
        teacher.DateOfBirth = dto.DateOfBirth;
        teacher.Qualification = dto.Qualification?.Trim();
        teacher.Specialization = dto.Specialization?.Trim();
        teacher.ExperienceYears = dto.ExperienceYears;
        teacher.PhoneNumber = phone;
        teacher.WhatsAppPhone = dto.WhatsAppPhone?.Trim();
        teacher.Email = dto.Email?.Trim();
        teacher.Address = dto.Address?.Trim();

        // Bank & Statutory Details
        teacher.BankName = dto.BankName?.Trim();
        teacher.BankAccountNumber = dto.BankAccountNumber?.Trim();
        teacher.BankIfscCode = dto.BankIfscCode?.Trim()?.ToUpper();
        teacher.BankAccountHolder = dto.BankAccountHolder?.Trim();
        teacher.UpiId = string.IsNullOrWhiteSpace(dto.UpiId) ? null : dto.UpiId.Trim().ToLowerInvariant();
        teacher.PanNumber = dto.PanNumber?.Trim()?.ToUpper();
        teacher.AadhaarNumber = dto.AadhaarNumber?.Trim();
        teacher.UanNumber = dto.UanNumber?.Trim();
        teacher.EmploymentType = dto.EmploymentType?.Trim();
        teacher.BloodGroup = dto.BloodGroup?.Trim();
        teacher.EmergencyContactName = dto.EmergencyContactName?.Trim();
        teacher.EmergencyContactPhone = dto.EmergencyContactPhone?.Trim();
        // BiometricUserId is locked and managed exclusively via Biometric Devices mapping (/attendance/devices)
        // Existing teacher.BiometricUserId cannot be updated or overwritten here.

        if (string.IsNullOrWhiteSpace(dto.PhotoUrl))
        {
            teacher.PhotoUrl = null;
        }
        else
        {
            teacher.PhotoUrl = ImageStorageHelper.SaveBase64Image(dto.PhotoUrl, "teachers", teacher.Id.ToString(), _env.ContentRootPath) ?? dto.PhotoUrl.Trim();
        }

        teacher.JoiningDate = dto.JoiningDate;
        teacher.IsActive = dto.IsActive;

        if (teacher.UserId.HasValue)
        {
            var linkedUser = await _db.Users.FirstOrDefaultAsync(u => u.Id == teacher.UserId.Value);
            if (linkedUser != null)
            {
                linkedUser.ProfilePhoto = teacher.PhotoUrl;
            }
        }

        await _db.SaveChangesAsync();

        if (teacher.BranchId.HasValue && teacher.Branch == null)
        {
            teacher.Branch = await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == teacher.BranchId);
        }

        return Ok(MapTeacher(teacher, teacher.BatchAssignments.Count(a => a.IsActive)));
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteTeacher(Guid id)
    {
        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound(new { message = "Staff member not found." });

        // Dual-tier check: Block direct removal if staff has outstanding financial dues or unreturned assets
        // 1. Pending / Unrecovered Salary Advances check
        var pendingAdvances = await _db.TeacherSalaryAdvances
            .Where(a => a.TeacherId == id && (a.Status == AdvanceStatus.Approved || a.Status == AdvanceStatus.Pending) && a.RecoveredAmount < a.Amount)
            .ToListAsync();
        if (pendingAdvances.Count > 0)
        {
            var totalPending = pendingAdvances.Sum(a => a.Amount - a.RecoveredAmount);
            return BadRequest(new { 
                message = $"Cannot remove {teacher.FullName}: There is an outstanding unrecovered salary advance of ₹{totalPending:N2}. Outstanding advances must be recovered or adjusted through 'Exit / FNF Settlement' before deleting." 
            });
        }

        // 2. Issued Library Books check
        var unreturnedBooks = await _db.LibraryCirculations
            .Where(c => c.TeacherId == id && (c.Status == "Issued" || c.Status == "Overdue"))
            .CountAsync();
        if (unreturnedBooks > 0)
        {
            return BadRequest(new { 
                message = $"Cannot remove {teacher.FullName}: There are {unreturnedBooks} library book(s) currently issued. Please receive all library books back or clear them via Exit / FNF Settlement." 
            });
        }

        // 3. Service History check for Active Staff (Attendance, Salary structure, or Disbursed Payments)
        var hasAttendance = await _db.TeacherAttendances.AnyAsync(a => a.TeacherId == id);
        var hasSalaryPayments = await _db.TeacherSalaryPayments.AnyAsync(p => p.TeacherId == id);
        var hasActiveBatches = await _db.TeacherBatchAssignments.AnyAsync(a => a.TeacherId == id && a.IsActive);
        var hasClassTeacherSec = await _db.SchoolSections.AnyAsync(s => s.ClassTeacherId == id);
        var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == id && s.Status == "Settled");

        // If staff is currently active and has institutional records, direct removal is strictly prohibited
        if (teacher.IsActive && (hasAttendance || hasSalaryPayments || hasActiveBatches || hasClassTeacherSec) && !isFnFSettled)
        {
            return BadRequest(new { 
                message = $"Direct removal is blocked for active staff member '{teacher.FullName}'. This staff member has active institutional service records (Attendance, Payroll, or Batch assignments). To preserve audit trails and statutory compliance, please offboard this faculty member officially via 'Exit / FNF Settlement'." 
            });
        }

        // Proceed with soft-delete / archival (allowed for fresh dummy entries or already FNF settled staff)
        teacher.IsActive = false;
        teacher.EmploymentType = isFnFSettled ? "Relieved" : "Deleted";

        // 1. Deactivate linked ERP User account
        if (teacher.UserId.HasValue)
        {
            var user = await _db.Users.FindAsync(teacher.UserId.Value);
            if (user != null) user.IsActive = false;
        }

        // 2. Release active batch & class assignments
        var assignments = await _db.TeacherBatchAssignments
            .Where(a => a.TeacherId == id && a.IsActive)
            .ToListAsync();
        foreach (var a in assignments) a.IsActive = false;

        // 3. Unlink School Section Class Teacher references
        var sections = await _db.SchoolSections
            .Where(s => s.ClassTeacherId == id)
            .ToListAsync();
        foreach (var s in sections) s.ClassTeacherId = null;

        // 4. Release Hostel, Transport, and Library allocations
        await CleanupRelievedTeacherAllocationsAsync(id, DateTime.UtcNow.Date);
        teacher.HostelBedId = null;
        teacher.IsHostelResident = false;
        teacher.TransportAllocationId = null;
        teacher.IsTransportStaff = false;

        // IMPORTANT AUDIT RULE: NEVER remove TeacherFnFSettlements records!
        // Historical FNF settlement vouchers, clearances, and relieving certificates must remain permanently in the database.

        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ─── Teacher Dashboard Card ───────────────────────────────

    [HttpGet("{id}/dashboard")]
    public async Task<ActionResult<TeacherDashboardDto>> GetTeacherDashboard(Guid id)
    {
        var teacher = await _db.Teachers.AsNoTracking()
            .Include(t => t.BatchAssignments).ThenInclude(a => a.Batch).ThenInclude(b => b!.Students)
            .Include(t => t.Salaries)
            .FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound();

        var now = DateTime.UtcNow;
        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);
        var attendances = await _db.TeacherAttendances.AsNoTracking()
            .Where(a => a.TeacherId == id && a.AttendanceDate.Month == now.Month && a.AttendanceDate.Year == now.Year)
            .ToListAsync();

        int present = 0, absent = 0, late = 0, half = 0;
        // Group by date to avoid double-counting when teacher has both School and Coaching records per day
        var dashDailyGroups = attendances
            .GroupBy(a => a.AttendanceDate.Date)
            .ToDictionary(g => g.Key, g =>
            {
                var evals = g.Select(rec => EvaluateSmartAttendanceStatus(rec.Status, rec.CheckInTime, rec.CheckOutTime, attSettings, rec.Stream)).ToList();
                if (evals.Contains(TeacherAttendanceStatus.Present)) return TeacherAttendanceStatus.Present;
                if (evals.Contains(TeacherAttendanceStatus.Late)) return TeacherAttendanceStatus.Late;
                if (evals.Contains(TeacherAttendanceStatus.HalfDay)) return TeacherAttendanceStatus.HalfDay;
                if (evals.Contains(TeacherAttendanceStatus.Leave)) return TeacherAttendanceStatus.Leave;
                return evals.First();
            });
        foreach (var kv in dashDailyGroups)
        {
            if (kv.Value == TeacherAttendanceStatus.Present) present++;
            else if (kv.Value == TeacherAttendanceStatus.Absent) absent++;
            else if (kv.Value == TeacherAttendanceStatus.Late) late++;
            else if (kv.Value == TeacherAttendanceStatus.HalfDay) half++;
        }

        var monthStart = new DateTime(now.Year, now.Month, 1);
        var monthEnd = new DateTime(now.Year, now.Month, DateTime.DaysInMonth(now.Year, now.Month));
        var declaredHolidays = await _db.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        int daysInMonth = DateTime.DaysInMonth(now.Year, now.Month);
        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync();
        var offDates = new HashSet<DateTime>();
        for (int d = 1; d <= daysInMonth; d++)
        {
            var date = new DateTime(now.Year, now.Month, d);
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) offDates.Add(date.Date);
        }
        foreach (var h in declaredHolidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > monthEnd ? monthEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1))
            {
                offDates.Add(dt);
            }
        }
        foreach (var r in attendances.Where(a => a.Status == TeacherAttendanceStatus.Holiday || a.Status == TeacherAttendanceStatus.WeekOff))
        {
            offDates.Add(r.AttendanceDate.Date);
        }

        int holiday = offDates.Count;
        int totalWorkingDays = Math.Max(0, daysInMonth - holiday);

        int evaluatedDays = present + absent + late + half;
        decimal pct = 0;
        int denominator = Math.Max(totalWorkingDays, evaluatedDays);
        if (denominator > 0)
        {
            decimal attendedEffective = present + late + (half * 0.5m);
            pct = Math.Min(100m, Math.Round((attendedEffective / (decimal)denominator) * 100, 1));
        }

        var activeSalary = teacher.Salaries.Where(s => s.IsActive).OrderByDescending(s => s.EffectiveFrom).FirstOrDefault();
        var netSalary = activeSalary != null ? activeSalary.BasicSalary + activeSalary.HRA + activeSalary.OtherAllowances - activeSalary.PFDeduction - activeSalary.TDSDeduction - activeSalary.OtherDeductions : (decimal?)null;

        var totalPaid = await _db.TeacherSalaryPayments.AsNoTracking()
            .Where(p => p.TeacherId == id && p.PaymentYear == now.Year)
            .SumAsync(p => p.NetPaid);

        var pendingLeaves = await _db.TeacherLeaves.AsNoTracking()
            .CountAsync(l => l.TeacherId == id && l.Status == LeaveStatus.Pending);

        var approvedLeaves = await _db.TeacherLeaves.AsNoTracking()
            .CountAsync(l => l.TeacherId == id && (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) && l.FromDate.Year == now.Year);

        var pendingAdvance = await _db.TeacherSalaryAdvances.AsNoTracking()
            .Where(a => a.TeacherId == id && (a.Status == AdvanceStatus.Approved || a.Status == AdvanceStatus.Pending))
            .SumAsync(a => a.Amount);

        int assignedBatches = teacher.BatchAssignments.Count(a => a.IsActive);
        int totalStudents = teacher.BatchAssignments.Where(a => a.IsActive)
            .SelectMany(a => a.Batch?.Students ?? new List<Student>())
            .Select(s => s.Id).Distinct().Count();

        var dashPolicy = await _db.LeaveAndAttendancePolicies.AsNoTracking().FirstOrDefaultAsync(p => p.TenantId == teacher.TenantId);
        var dashAttSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);
        int allowedLateDays = dashPolicy?.LatePenaltyThresholdDays ?? dashAttSettings?.TeacherAllowedLateDaysPerMonth ?? 3;
        decimal dashLateFactor = dashPolicy?.LatePenaltyDeductionFactor ?? 0.5m;
        int excessLateDays = Math.Max(0, late - allowedLateDays);
        decimal latePenaltyDays = Math.Floor(excessLateDays / 3.0m) * dashLateFactor;
        decimal payableDays = Math.Max(0, present + (half * 0.5m) + holiday - latePenaltyDays);

        return Ok(new TeacherDashboardDto(
            teacher.Id, teacher.FullName, teacher.EmployeeCode, teacher.Specialization,
            assignedBatches, totalStudents,
            new TeacherAttendanceSummaryDto(present, absent, late, half, holiday, totalWorkingDays, pct, allowedLateDays, excessLateDays, latePenaltyDays, payableDays),
            netSalary, totalPaid, pendingLeaves, approvedLeaves, pendingAdvance));
    }

    // ─── Batch Assignments ────────────────────────────────────

    [HttpGet("{id}/batch-assignments")]
    public async Task<ActionResult<IEnumerable<TeacherBatchAssignmentDto>>> GetBatchAssignments(Guid id)
    {
        var rawList = await _db.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Batch)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Where(a => a.TeacherId == id)
            .OrderByDescending(a => a.AssignedAt)
            .ToListAsync();

        var list = rawList.Select(a => new TeacherBatchAssignmentDto(
            a.Id, a.TeacherId, a.Teacher?.FullName ?? "", a.BatchId,
            a.Batch != null ? a.Batch.Name : (a.Class != null ? (a.Section != null ? $"{a.Class.Name} - {a.Section.Name}" : a.Class.Name) : "N/A"),
            a.Subject, a.DaysOfWeek, a.TimeSlot, a.IsActive, a.AssignedAt,
            a.ClassId, a.Class?.Name,
            a.SectionId, a.Section?.Name)).ToList();

        return Ok(list);
    }

    [HttpPost("batch-assignments")]
    public async Task<ActionResult<TeacherBatchAssignmentDto>> AssignBatch([FromBody] CreateTeacherBatchAssignmentDto dto)
    {
        if (!await CanManageStaffAsync())
        {
            return Forbid();
        }

        var teacher = await _db.Teachers.FindAsync(dto.TeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.TeacherId && s.Status == "Settled");
        if (!teacher.IsActive || isFnFSettled)
        {
            return BadRequest(new { message = $"Cannot assign batch: {teacher.FullName} is inactive or offboarded (FnF settled)." });
        }

        string displayName = string.Empty;
        string? className = null;
        string? sectionName = null;

        if (dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty)
        {
            var batch = await _db.Batches.FindAsync(dto.BatchId.Value);
            if (batch == null) return NotFound(new { message = "Batch not found." });
            displayName = batch.Name;
        }
        else if (dto.ClassId.HasValue && dto.ClassId.Value != Guid.Empty)
        {
            var cls = await _db.SchoolClasses.FindAsync(dto.ClassId.Value);
            if (cls == null) return NotFound(new { message = "School class not found." });
            className = cls.Name;

            if (dto.SectionId.HasValue && dto.SectionId.Value != Guid.Empty)
            {
                var sec = await _db.SchoolSections.FindAsync(dto.SectionId.Value);
                sectionName = sec?.Name;
            }
            displayName = string.IsNullOrEmpty(sectionName) ? cls.Name : $"{cls.Name} - {sectionName}";
        }
        else
        {
            return BadRequest(new { message = "Either Batch or School Class must be selected." });
        }

        var assignment = new TeacherBatchAssignment
        {
            TenantId = _currentUser.TenantId,
            TeacherId = dto.TeacherId,
            BatchId = dto.BatchId.HasValue && dto.BatchId.Value != Guid.Empty ? dto.BatchId : null,
            ClassId = dto.ClassId.HasValue && dto.ClassId.Value != Guid.Empty ? dto.ClassId : null,
            SectionId = dto.SectionId.HasValue && dto.SectionId.Value != Guid.Empty ? dto.SectionId : null,
            Subject = dto.Subject.Trim(),
            DaysOfWeek = dto.DaysOfWeek?.Trim(),
            TimeSlot = dto.TimeSlot?.Trim(),
            IsActive = true,
            AssignedAt = DateTime.UtcNow
        };

        _db.TeacherBatchAssignments.Add(assignment);
        await _db.SaveChangesAsync();

        return Ok(new TeacherBatchAssignmentDto(
            assignment.Id, assignment.TeacherId, teacher.FullName,
            assignment.BatchId, displayName, assignment.Subject,
            assignment.DaysOfWeek, assignment.TimeSlot, assignment.IsActive, assignment.AssignedAt,
            assignment.ClassId, className, assignment.SectionId, sectionName));
    }

    [HttpPost("batch-assignments/bulk")]
    public async Task<ActionResult<IEnumerable<TeacherBatchAssignmentDto>>> AssignBatchesBulk([FromBody] BulkCreateTeacherBatchAssignmentDto dto)
    {
        if (!await CanManageStaffAsync())
        {
            return Forbid();
        }

        var teacher = await _db.Teachers.FindAsync(dto.TeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var isFnFSettled = await _db.TeacherFnFSettlements.AnyAsync(s => s.TeacherId == dto.TeacherId && s.Status == "Settled");
        if (!teacher.IsActive || isFnFSettled)
        {
            return BadRequest(new { message = $"Cannot assign batch: {teacher.FullName} is inactive or offboarded (FnF settled)." });
        }

        if (dto.Slots == null || dto.Slots.Count == 0)
        {
            return BadRequest(new { message = "At least one slot must be provided." });
        }

        var results = new List<TeacherBatchAssignmentDto>();

        foreach (var slot in dto.Slots)
        {
            string displayName = string.Empty;
            string? className = null;
            string? sectionName = null;

            if (slot.BatchId.HasValue && slot.BatchId.Value != Guid.Empty)
            {
                var batch = await _db.Batches.FindAsync(slot.BatchId.Value);
                if (batch == null) continue;
                displayName = batch.Name;
            }
            else if (slot.ClassId.HasValue && slot.ClassId.Value != Guid.Empty)
            {
                var cls = await _db.SchoolClasses.FindAsync(slot.ClassId.Value);
                if (cls == null) continue;
                className = cls.Name;

                if (slot.SectionId.HasValue && slot.SectionId.Value != Guid.Empty)
                {
                    var sec = await _db.SchoolSections.FindAsync(slot.SectionId.Value);
                    sectionName = sec?.Name;
                }
                displayName = string.IsNullOrEmpty(sectionName) ? cls.Name : $"{cls.Name} - {sectionName}";
            }
            else
            {
                continue;
            }

            var assignment = new TeacherBatchAssignment
            {
                TenantId = _currentUser.TenantId,
                TeacherId = dto.TeacherId,
                BatchId = slot.BatchId.HasValue && slot.BatchId.Value != Guid.Empty ? slot.BatchId : null,
                ClassId = slot.ClassId.HasValue && slot.ClassId.Value != Guid.Empty ? slot.ClassId : null,
                SectionId = slot.SectionId.HasValue && slot.SectionId.Value != Guid.Empty ? slot.SectionId : null,
                Subject = slot.Subject?.Trim() ?? string.Empty,
                DaysOfWeek = slot.DaysOfWeek?.Trim(),
                TimeSlot = slot.TimeSlot?.Trim(),
                IsActive = true,
                AssignedAt = DateTime.UtcNow
            };

            _db.TeacherBatchAssignments.Add(assignment);
            results.Add(new TeacherBatchAssignmentDto(
                assignment.Id, assignment.TeacherId, teacher.FullName,
                assignment.BatchId, displayName, assignment.Subject,
                assignment.DaysOfWeek, assignment.TimeSlot, assignment.IsActive, assignment.AssignedAt,
                assignment.ClassId, className, assignment.SectionId, sectionName));
        }

        await _db.SaveChangesAsync();
        return Ok(results);
    }

    [HttpDelete("batch-assignments/{assignmentId}")]
    public async Task<IActionResult> RemoveBatchAssignment(Guid assignmentId)
    {
        if (!await CanManageStaffAsync())
        {
            return Forbid();
        }

        var a = await _db.TeacherBatchAssignments.FindAsync(assignmentId);
        if (a == null) return NotFound();
        _db.TeacherBatchAssignments.Remove(a);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ─── Teacher Reports & Analytics ──────────────────────────

    [HttpGet("reports/workload")]
    public async Task<ActionResult<TeacherWorkloadReportDto>> GetWorkloadReport(
        [FromQuery] string? search = null,
        [FromQuery] string? loadCategory = null,
        [FromQuery] string? sortBy = "name",
        [FromQuery] string? sortDirection = "asc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var teachers = await _db.Teachers.AsNoTracking()
            .Where(t => t.IsActive && t.StaffType == StaffType.Teaching)
            .OrderBy(t => t.FullName)
            .ToListAsync();

        var assignments = await _db.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Batch)
                .ThenInclude(b => b!.Students)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Where(a => a.IsActive)
            .ToListAsync();

        var sectionStudentCounts = await _db.Students.AsNoTracking()
            .Where(s => s.IsActive && s.SectionId.HasValue)
            .GroupBy(s => s.SectionId!.Value)
            .Select(g => new { SectionId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SectionId, x => x.Count);

        var teacherItems = teachers.Select(t =>
        {
            var tAssignments = assignments.Where(a => a.TeacherId == t.Id).ToList();
            var assignedBatchesDto = tAssignments.Select(a =>
            {
                string targetName = a.Batch != null
                    ? a.Batch.Name
                    : (a.Class != null
                        ? (a.Section != null ? $"{a.Class.Name} - {a.Section.Name}" : a.Class.Name)
                        : "Teaching Unit");

                return new TeacherBatchAssignmentDto(
                    a.Id, a.TeacherId, t.FullName, a.BatchId,
                    targetName, a.Subject, a.DaysOfWeek, a.TimeSlot, a.IsActive, a.AssignedAt,
                    a.ClassId, a.Class?.Name, a.SectionId, a.Section?.Name
                );
            }).ToList();

            var weeklyClasses = tAssignments.Sum(a =>
                string.IsNullOrWhiteSpace(a.DaysOfWeek) ? 0 : a.DaysOfWeek.Split(',', StringSplitOptions.RemoveEmptyEntries).Length);

            var weeklyHours = tAssignments.Sum(a => CalculateWeeklyHours(a.DaysOfWeek, a.TimeSlot));

            var batchStudents = tAssignments
                .Where(a => a.Batch != null)
                .SelectMany(a => a.Batch!.Students.Where(s => s.IsActive).Select(s => s.Id));

            var schoolStudents = tAssignments
                .Where(a => a.SectionId.HasValue && sectionStudentCounts.ContainsKey(a.SectionId.Value))
                .Select(a => a.SectionId!.Value)
                .Distinct()
                .Sum(secId => sectionStudentCounts[secId]);

            var studentCount = batchStudents.Distinct().Count() + schoolStudents;

            return new TeacherWorkloadSummaryItemDto(
                t.Id,
                t.FullName,
                t.EmployeeCode,
                t.Qualification,
                t.Specialization,
                tAssignments.Count,
                weeklyClasses,
                weeklyHours,
                studentCount,
                assignedBatchesDto,
                t.PhotoUrl
            );
        }).ToList();

        var totalTeachers = teachers.Count;
        var totalAssignedBatches = assignments.Select(a => a.BatchId.HasValue ? a.BatchId.ToString() : (a.SectionId.HasValue ? a.SectionId.ToString() : a.ClassId.ToString())).Distinct().Count();
        var totalWeeklyClasses = teacherItems.Sum(i => i.WeeklyClassesCount);
        var totalWeeklyHours = teacherItems.Sum(i => i.WeeklyHours);
        var totalBatchStudents = assignments
            .Where(a => a.Batch != null)
            .SelectMany(a => a.Batch!.Students.Where(s => s.IsActive).Select(s => s.Id))
            .Distinct()
            .Count();
        var totalSchoolStudents = assignments
            .Where(a => a.SectionId.HasValue && sectionStudentCounts.ContainsKey(a.SectionId.Value))
            .Select(a => a.SectionId!.Value)
            .Distinct()
            .Sum(secId => sectionStudentCounts[secId]);
        var totalStudentsReached = totalBatchStudents + totalSchoolStudents;

        // 1. Server-side Search
        var filteredList = teacherItems.AsEnumerable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            filteredList = filteredList.Where(t =>
                (!string.IsNullOrEmpty(t.TeacherName) && t.TeacherName.ToLowerInvariant().Contains(q)) ||
                (!string.IsNullOrEmpty(t.EmployeeCode) && t.EmployeeCode.ToLowerInvariant().Contains(q)) ||
                (!string.IsNullOrEmpty(t.Qualification) && t.Qualification.ToLowerInvariant().Contains(q)) ||
                (!string.IsNullOrEmpty(t.Specialization) && t.Specialization.ToLowerInvariant().Contains(q)) ||
                t.AssignedBatches.Any(b =>
                    (!string.IsNullOrEmpty(b.BatchName) && b.BatchName.ToLowerInvariant().Contains(q)) ||
                    (!string.IsNullOrEmpty(b.Subject) && b.Subject.ToLowerInvariant().Contains(q))
                )
            );
        }

        // 2. Server-side Load Category Filtering
        if (!string.IsNullOrWhiteSpace(loadCategory) && !string.Equals(loadCategory, "all", StringComparison.OrdinalIgnoreCase))
        {
            switch (loadCategory.Trim().ToLowerInvariant())
            {
                case "no_load":
                    filteredList = filteredList.Where(t => t.WeeklyHours == 0);
                    break;
                case "light":
                    filteredList = filteredList.Where(t => t.WeeklyHours < 10);
                    break;
                case "optimal":
                    filteredList = filteredList.Where(t => t.WeeklyHours >= 10 && t.WeeklyHours <= 25);
                    break;
                case "heavy":
                    filteredList = filteredList.Where(t => t.WeeklyHours > 25);
                    break;
            }
        }

        // 3. Server-side Sorting
        bool isDesc = string.Equals(sortDirection, "desc", StringComparison.OrdinalIgnoreCase);
        filteredList = (sortBy?.ToLowerInvariant()) switch
        {
            "code" => isDesc ? filteredList.OrderByDescending(t => t.EmployeeCode) : filteredList.OrderBy(t => t.EmployeeCode),
            "qualification" => isDesc ? filteredList.OrderByDescending(t => t.Qualification ?? "") : filteredList.OrderBy(t => t.Qualification ?? ""),
            "batches" => isDesc ? filteredList.OrderByDescending(t => t.AssignedBatchCount) : filteredList.OrderBy(t => t.AssignedBatchCount),
            "classes" => isDesc ? filteredList.OrderByDescending(t => t.WeeklyClassesCount) : filteredList.OrderBy(t => t.WeeklyClassesCount),
            "hours" => isDesc ? filteredList.OrderByDescending(t => t.WeeklyHours) : filteredList.OrderBy(t => t.WeeklyHours),
            "reach" => isDesc ? filteredList.OrderByDescending(t => t.TotalStudentReach) : filteredList.OrderBy(t => t.TotalStudentReach),
            "status" => isDesc ? filteredList.OrderByDescending(t => t.WeeklyHours) : filteredList.OrderBy(t => t.WeeklyHours),
            _ => isDesc ? filteredList.OrderByDescending(t => t.TeacherName) : filteredList.OrderBy(t => t.TeacherName),
        };

        var allFiltered = filteredList.ToList();
        int totalFilteredCount = allFiltered.Count;

        // 4. Server-side Pagination
        if (pageSize <= 0) pageSize = 10;
        if (page < 1) page = 1;

        var pagedTeachers = allFiltered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return Ok(new TeacherWorkloadReportDto(
            totalTeachers,
            totalAssignedBatches,
            totalWeeklyClasses,
            totalWeeklyHours,
            totalStudentsReached,
            pagedTeachers,
            totalFilteredCount,
            page,
            pageSize
        ));
    }

    [HttpGet("reports/master-timetable")]
    public async Task<ActionResult> GetMasterTimetable(
        [FromQuery] string? search = null,
        [FromQuery] string? day = null,
        [FromQuery] string? sortBy = "teacher",
        [FromQuery] string? sortDir = "asc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] bool paged = false)
    {
        var rawQuery = _db.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Batch).ThenInclude(b => b.Room)
            .Include(a => a.Class)
            .Include(a => a.Section).ThenInclude(s => s.Room)
            .Where(a => a.IsActive && a.Teacher != null && a.Teacher.IsActive && a.Teacher.StaffType == StaffType.Teaching);

        var rawList = await rawQuery.ToListAsync();

        var list = rawList.Select(a =>
        {
            string targetName = a.Batch != null
                ? a.Batch.Name
                : (a.Class != null
                    ? (a.Section != null ? $"{a.Class.Name} - {a.Section.Name}" : a.Class.Name)
                    : "Teaching Unit");

            string? roomNo = a.Batch?.Room?.RoomNumber ?? a.Section?.Room?.RoomNumber;

            return new TeacherBatchAssignmentDto(
                a.Id, a.TeacherId, a.Teacher!.FullName, a.BatchId,
                targetName, a.Subject, a.DaysOfWeek, a.TimeSlot, a.IsActive, a.AssignedAt,
                a.ClassId, a.Class?.Name, a.SectionId, a.Section?.Name,
                a.Teacher.EmployeeCode, a.Teacher.PhotoUrl, roomNo);
        }).ToList();

        var totalTeachers = list.Select(x => x.TeacherId).Distinct().Count();
        var totalBatches = list.Select(x => x.BatchName).Distinct().Count();
        var totalSubjects = list.Select(x => x.Subject).Distinct().Count();

        var query = list.AsEnumerable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            query = query.Where(m =>
                (m.TeacherName != null && m.TeacherName.ToLowerInvariant().Contains(q)) ||
                (m.EmployeeCode != null && m.EmployeeCode.ToLowerInvariant().Contains(q)) ||
                (m.BatchName != null && m.BatchName.ToLowerInvariant().Contains(q)) ||
                (m.ClassName != null && m.ClassName.ToLowerInvariant().Contains(q)) ||
                (m.Subject != null && m.Subject.ToLowerInvariant().Contains(q)) ||
                (m.RoomNumber != null && m.RoomNumber.ToLowerInvariant().Contains(q)));
        }

        if (!string.IsNullOrWhiteSpace(day) && !day.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(m => m.DaysOfWeek != null && m.DaysOfWeek.Contains(day, StringComparison.OrdinalIgnoreCase));
        }

        bool isDesc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        query = (sortBy?.ToLowerInvariant()) switch
        {
            "batch" => isDesc ? query.OrderByDescending(x => x.BatchName) : query.OrderBy(x => x.BatchName),
            "subject" => isDesc ? query.OrderByDescending(x => x.Subject) : query.OrderBy(x => x.Subject),
            "slot" => isDesc ? query.OrderByDescending(x => x.TimeSlot) : query.OrderBy(x => x.TimeSlot),
            "day" => isDesc ? query.OrderByDescending(x => x.DaysOfWeek) : query.OrderBy(x => x.DaysOfWeek),
            "room" => isDesc ? query.OrderByDescending(x => x.RoomNumber) : query.OrderBy(x => x.RoomNumber),
            _ => isDesc ? query.OrderByDescending(x => x.TeacherName) : query.OrderBy(x => x.TeacherName)
        };

        var filtered = query.ToList();
        var totalCount = filtered.Count;

        if (paged)
        {
            var pagedItems = filtered.Skip((page - 1) * pageSize).Take(pageSize).ToList();
            return Ok(new MasterTimetableReportDto(
                pagedItems,
                totalCount,
                page,
                pageSize,
                totalTeachers,
                totalBatches,
                totalSubjects
            ));
        }

        return Ok(filtered);
    }

    [HttpGet("reports/batch-coverage")]
    public async Task<ActionResult<TeacherBatchCoverageReportDto>> GetBatchCoverageReport()
    {
        var batches = await _db.Batches.AsNoTracking()
            .OrderBy(b => b.Name)
            .Select(b => new
            {
                b.Id,
                b.Name,
                b.Subject,
                b.AcademicYear,
                b.StandardMonthlyFee,
                StudentCount = b.Students.Count(s => s.IsActive),
                b.BranchId,
                BranchName = b.Branch != null ? b.Branch.Name : null,
                b.RoomId,
                RoomNumber = b.Room != null ? b.Room.RoomNumber : null
            })
            .ToListAsync();

        var schoolClasses = await _db.SchoolClasses.AsNoTracking()
            .Include(c => c.Sections)
                .ThenInclude(s => s.Room)
            .AsSplitQuery()
            .Where(c => c.IsActive)
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.Name)
            .ToListAsync();

        var assignments = await _db.TeacherBatchAssignments.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Batch)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .AsSplitQuery()
            .Where(a => a.IsActive && a.Teacher != null && a.Teacher.IsActive)
            .ToListAsync();

        var studentCountsBySection = await _db.Students.AsNoTracking()
            .Where(s => s.IsActive && s.SectionId.HasValue)
            .GroupBy(s => s.SectionId!.Value)
            .Select(g => new { SectionId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.SectionId, x => x.Count);

        var studentCountsByClass = await _db.Students.AsNoTracking()
            .Where(s => s.IsActive && s.ClassId.HasValue)
            .GroupBy(s => s.ClassId!.Value)
            .Select(g => new { ClassId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ClassId, x => x.Count);

        var assignedBatchIds = assignments.Where(a => a.BatchId.HasValue).Select(a => a.BatchId!.Value).ToHashSet();
        var assignedSectionIds = assignments.Where(a => a.SectionId.HasValue).Select(a => a.SectionId!.Value).ToHashSet();
        var assignedClassIds = assignments.Where(a => a.ClassId.HasValue && !a.SectionId.HasValue).Select(a => a.ClassId!.Value).ToHashSet();

        var unassignedUnits = new List<BatchDto>();

        // 1. Coaching Batches
        foreach (var b in batches.Where(b => !assignedBatchIds.Contains(b.Id)))
        {
            unassignedUnits.Add(new BatchDto(
                b.Id,
                b.Name,
                b.Subject,
                b.AcademicYear,
                b.StandardMonthlyFee,
                b.StudentCount,
                b.BranchId,
                b.BranchName,
                b.RoomId,
                b.RoomNumber,
                "Coaching",
                null,
                null,
                null
            ));
        }

        // 2. School Classes & Sections
        foreach (var cls in schoolClasses)
        {
            if (cls.Sections != null && cls.Sections.Count > 0)
            {
                foreach (var sec in cls.Sections.Where(s => s.IsActive))
                {
                    if (!assignedSectionIds.Contains(sec.Id))
                    {
                        var studentCount = studentCountsBySection.GetValueOrDefault(sec.Id, 0);
                        unassignedUnits.Add(new BatchDto(
                            sec.Id,
                            $"{cls.Name} - {sec.Name}",
                            "School Curriculum",
                            "Current",
                            0,
                            studentCount,
                            sec.BranchId ?? cls.BranchId,
                            null,
                            sec.RoomId,
                            sec.Room != null ? sec.Room.RoomNumber : null,
                            "School",
                            cls.Id,
                            sec.Id,
                            sec.Name
                        ));
                    }
                }
            }
            else
            {
                if (!assignedClassIds.Contains(cls.Id))
                {
                    var studentCount = studentCountsByClass.GetValueOrDefault(cls.Id, 0);
                    unassignedUnits.Add(new BatchDto(
                        cls.Id,
                        cls.Name,
                        "School Curriculum",
                        "Current",
                        0,
                        studentCount,
                        cls.BranchId,
                        null,
                        null,
                        null,
                        "School",
                        cls.Id,
                        null,
                        null
                    ));
                }
            }
        }

        // Total assignable teaching units = coaching batches + school class sections
        int totalSchoolUnits = schoolClasses.Sum(c => c.Sections != null && c.Sections.Count > 0 ? c.Sections.Count(s => s.IsActive) : 1);
        int totalUnits = batches.Count + totalSchoolUnits;
        int unassignedCount = unassignedUnits.Count;
        int assignedCount = totalUnits > unassignedCount ? totalUnits - unassignedCount : 0;
        var coveragePct = totalUnits == 0 ? 0m : Math.Round(((decimal)assignedCount / totalUnits) * 100m, 1);

        var allAssignmentsDto = assignments.Select(a => new TeacherBatchAssignmentDto(
            a.Id, a.TeacherId, a.Teacher?.FullName ?? "Unknown", a.BatchId,
            a.Batch != null ? a.Batch.Name : (a.Class != null ? (a.Section != null ? $"{a.Class.Name} - {a.Section.Name}" : a.Class.Name) : "Unknown"),
            a.Subject, a.DaysOfWeek, a.TimeSlot, a.IsActive, a.AssignedAt,
            a.ClassId, a.Class?.Name, a.SectionId, a.Section?.Name
        )).ToList();

        return Ok(new TeacherBatchCoverageReportDto(
            totalUnits,
            assignedCount,
            unassignedCount,
            coveragePct,
            unassignedUnits,
            allAssignmentsDto
        ));
    }

    [HttpGet("reports/payroll")]
    public async Task<ActionResult<TeacherMonthlyPayrollReportDto>> GetMonthlyPayrollReport(
        [FromQuery] int month = 0,
        [FromQuery] int year = 0,
        [FromQuery] string? search = null,
        [FromQuery] string? paymentMode = null,
        [FromQuery] string? sortBy = "name",
        [FromQuery] string? sortDir = "asc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var monthName = new DateTime(year, month, 1).ToString("MMMM yyyy");

        var activeTeachers = await _db.Teachers.AsNoTracking()
            .Where(t => t.IsActive)
            .ToListAsync();

        var paymentEntities = await _db.TeacherSalaryPayments.AsNoTracking()
            .Include(p => p.Teacher)
            .Where(p => p.PaymentMonth == month && p.PaymentYear == year && p.Teacher != null && p.Teacher.IsActive)
            .ToListAsync();

        // 1. KPI Summary totals across ALL payments for this month/year
        var totalGross = paymentEntities.Sum(p => p.GrossAmount);
        var totalDeductions = paymentEntities.Sum(p => p.Deductions);
        var totalAdvances = paymentEntities.Sum(p => p.AdvanceAdjusted);
        var totalNetPaid = paymentEntities.Sum(p => p.NetPaid);
        var paidCount = paymentEntities.Count;
        var totalTeachers = activeTeachers.Count;
        var pendingCount = Math.Max(0, totalTeachers - paidCount);

        // Map to DTOs with Teacher PhotoUrl
        var allPayments = paymentEntities
            .Select(p => MapSalaryPaymentDto(p, p.Teacher?.FullName ?? "Teacher", p.Teacher?.EmployeeCode ?? "", p.Teacher?.PhotoUrl))
            .AsEnumerable();

        // 2. Server-side Search Filter (teacher name, employee code, receipt number, transaction ref)
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            allPayments = allPayments.Where(p =>
                (p.TeacherName != null && p.TeacherName.ToLowerInvariant().Contains(q)) ||
                (p.EmployeeCode != null && p.EmployeeCode.ToLowerInvariant().Contains(q)) ||
                (p.ReceiptNumber != null && p.ReceiptNumber.ToLowerInvariant().Contains(q)) ||
                (p.TransactionRef != null && p.TransactionRef.ToLowerInvariant().Contains(q))
            );
        }

        // 3. Server-side Payment Mode Filter
        if (!string.IsNullOrWhiteSpace(paymentMode) && !paymentMode.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            allPayments = allPayments.Where(p => p.PaymentMode.Equals(paymentMode, StringComparison.OrdinalIgnoreCase));
        }

        // 4. Server-side Header Sorting
        bool isDesc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        allPayments = (sortBy?.ToLowerInvariant()) switch
        {
            "receipt" => isDesc ? allPayments.OrderByDescending(p => p.ReceiptNumber) : allPayments.OrderBy(p => p.ReceiptNumber),
            "date" => isDesc ? allPayments.OrderByDescending(p => p.PaymentDate) : allPayments.OrderBy(p => p.PaymentDate),
            "gross" => isDesc ? allPayments.OrderByDescending(p => p.GrossAmount) : allPayments.OrderBy(p => p.GrossAmount),
            "deductions" => isDesc ? allPayments.OrderByDescending(p => p.Deductions) : allPayments.OrderBy(p => p.Deductions),
            "advance" => isDesc ? allPayments.OrderByDescending(p => p.AdvanceAdjusted) : allPayments.OrderBy(p => p.AdvanceAdjusted),
            "net" => isDesc ? allPayments.OrderByDescending(p => p.NetPaid) : allPayments.OrderBy(p => p.NetPaid),
            "mode" => isDesc ? allPayments.OrderByDescending(p => p.PaymentMode) : allPayments.OrderBy(p => p.PaymentMode),
            _ => isDesc ? allPayments.OrderByDescending(p => p.TeacherName) : allPayments.OrderBy(p => p.TeacherName),
        };

        var filteredList = allPayments.ToList();
        int totalFilteredCount = filteredList.Count;

        // 5. Server-side Pagination
        if (pageSize <= 0) pageSize = 10;
        if (page < 1) page = 1;

        var pagedPayments = filteredList
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return Ok(new TeacherMonthlyPayrollReportDto(
            month,
            year,
            monthName,
            totalTeachers,
            paidCount,
            pendingCount,
            totalGross,
            totalDeductions,
            totalAdvances,
            totalNetPaid,
            pagedPayments,
            totalFilteredCount,
            page,
            pageSize
        ));
    }

    private static decimal CalculateWeeklyHours(string? daysOfWeek, string? timeSlot)
    {
        if (string.IsNullOrWhiteSpace(daysOfWeek)) return 0m;
        var dayCount = daysOfWeek.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Length;
        if (dayCount == 0) return 0m;

        decimal hoursPerClass = 1.5m;
        if (!string.IsNullOrWhiteSpace(timeSlot))
        {
            var parts = timeSlot.Split('-', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (parts.Length == 2 && DateTime.TryParse(parts[0], out var start) && DateTime.TryParse(parts[1], out var end))
            {
                var diff = (decimal)(end - start).TotalHours;
                if (diff > 0 && diff < 8) hoursPerClass = Math.Round(diff, 2);
            }
        }

        return Math.Round(dayCount * hoursPerClass, 1);
    }

    // ─── Attendance ───────────────────────────────────────────


    [HttpGet("attendance/ph-sun-edit-permission")]
    public async Task<ActionResult<object>> GetPublicHolidaySundayEditPermission()
    {
        return Ok(new { canEdit = await CanEditPublicHolidayOrSundayAsync() });
    }

    [HttpGet("attendance/report")]
    public async Task<ActionResult<AttendanceReportDto>> GetAttendanceReport(
        [FromQuery] int month = 0, 
        [FromQuery] int year = 0,
        [FromQuery] string? search = null,
        [FromQuery] string? statusFilter = null,
        [FromQuery] string? sortBy = "name",
        [FromQuery] string? sortDir = "asc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        var isStudentOrParent = string.Equals(_currentUser.UserRole, "Student", StringComparison.OrdinalIgnoreCase) ||
                                string.Equals(_currentUser.UserRole, "Parent", StringComparison.OrdinalIgnoreCase);
        if (isStudentOrParent)
        {
            return Forbid();
        }

        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var monthStart = new DateTime(year, month, 1);
        var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
        var offDates = await GetAttendanceOffDates(monthStart, monthEnd);
        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        var teachers = await _db.Teachers.AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.FullName)
            .Select(t => new
            {
                t.Id,
                t.FullName,
                t.EmployeeCode,
                t.JoiningDate,
                t.PhotoUrl,
                t.BiometricUserId,
                t.UserId,
                t.Email
            })
            .ToListAsync();
        var canManage = await CanManageStaffAsync();
        if (!canManage)
        {
            var curUser = await _db.Users.IgnoreQueryFilters().AsNoTracking()
                .Where(u => u.Id == _currentUser.UserId)
                .Select(u => new { u.Id, u.Email, u.FullName })
                .FirstOrDefaultAsync();
            var selfTeacher = teachers.FirstOrDefault(t =>
                (t.UserId.HasValue && t.UserId.Value == _currentUser.UserId) ||
                (curUser != null && !string.IsNullOrEmpty(curUser.Email) && t.Email == curUser.Email) ||
                (curUser != null && !string.IsNullOrEmpty(curUser.FullName) && t.FullName == curUser.FullName));

            teachers = selfTeacher != null ? new() { selfTeacher } : new();
        }

        var teacherIdSet = teachers.Select(t => t.Id).ToHashSet();
        var recordsByTeacher = new Dictionary<Guid, Dictionary<DateTime, TeacherAttendanceStatus>>(teachers.Count);

        if (teachers.Count > 0)
        {
            var attQuery = _db.TeacherAttendances.AsNoTracking()
                .Where(a => a.AttendanceDate >= monthStart && a.AttendanceDate <= monthEnd);

            if (teachers.Count <= 100)
            {
                var teacherIds = teachers.Select(t => t.Id).ToList();
                attQuery = attQuery.Where(a => teacherIds.Contains(a.TeacherId));
            }

            var rawRecords = await attQuery
                .Select(a => new
                {
                    a.TeacherId,
                    Date = a.AttendanceDate.Date,
                    a.Status,
                    a.CheckInTime,
                    a.CheckOutTime,
                    a.Stream
                })
                .ToListAsync();

            foreach (var r in rawRecords)
            {
                if (!teacherIdSet.Contains(r.TeacherId)) continue;
                var evaluated = EvaluateSmartAttendanceStatus(r.Status, r.CheckInTime, r.CheckOutTime, attSettings, r.Stream);

                if (!recordsByTeacher.TryGetValue(r.TeacherId, out var dayDict))
                {
                    dayDict = new Dictionary<DateTime, TeacherAttendanceStatus>();
                    recordsByTeacher[r.TeacherId] = dayDict;
                }

                if (!dayDict.TryGetValue(r.Date, out var curBest))
                {
                    dayDict[r.Date] = evaluated;
                }
                else
                {
                    // Preserve exact priority: Present > Late > HalfDay > Leave > First
                    int Priority(TeacherAttendanceStatus s) => s switch
                    {
                        TeacherAttendanceStatus.Present => 5,
                        TeacherAttendanceStatus.Late => 4,
                        TeacherAttendanceStatus.HalfDay => 3,
                        TeacherAttendanceStatus.Leave => 2,
                        _ => 1
                    };
                    if (Priority(evaluated) > Priority(curBest))
                    {
                        dayDict[r.Date] = evaluated;
                    }
                }
            }
        }

        var totalDaysInMonth = DateTime.DaysInMonth(year, month);
        var totalWorkingDays = Math.Max(0, totalDaysInMonth - offDates.Count);
        var todayDate = GetIstToday();

        var dayDates = new DateTime[totalDaysInMonth];
        var dayIsOff = new bool[totalDaysInMonth];
        var dayBeforeToday = new bool[totalDaysInMonth];
        var dayLeqToday = new bool[totalDaysInMonth];
        int monthElapsedWorkingDays = 0;
        for (int i = 0; i < totalDaysInMonth; i++)
        {
            var d = new DateTime(year, month, i + 1);
            dayDates[i] = d;
            dayIsOff[i] = offDates.Contains(d);
            dayBeforeToday[i] = d < todayDate;
            dayLeqToday[i] = d <= todayDate;
            if (dayLeqToday[i] && !dayIsOff[i]) monthElapsedWorkingDays++;
        }

        var rows = new List<AttendanceReportRowDto>(teachers.Count);
        foreach (var teacher in teachers)
        {
            recordsByTeacher.TryGetValue(teacher.Id, out var dailyGroups);

            int present = 0, recordedAbsent = 0, late = 0, half = 0;
            if (dailyGroups != null)
            {
                foreach (var st in dailyGroups.Values)
                {
                    switch (st)
                    {
                        case TeacherAttendanceStatus.Present: present++; break;
                        case TeacherAttendanceStatus.Absent: recordedAbsent++; break;
                        case TeacherAttendanceStatus.Late: late++; break;
                        case TeacherAttendanceStatus.HalfDay: half++; break;
                    }
                }
            }

            var hasJoin = teacher.JoiningDate != default;
            var joinDateOnly = teacher.JoiningDate.Date;
            var pastUnmarkedWorkingDays = 0;
            var elapsedWorkingDays = 0;
            var dailyMap = new List<string>(totalDaysInMonth);
            for (int i = 0; i < totalDaysInMonth; i++)
            {
                int day = i + 1;
                var curDate = dayDates[i];
                bool afterJoin = !hasJoin || curDate >= joinDateOnly;

                if (afterJoin && !dayIsOff[i] && dayLeqToday[i]) elapsedWorkingDays++;

                if (dayIsOff[i])
                {
                    dailyMap.Add($"{day}:OFF");
                }
                else if (dailyGroups != null && dailyGroups.TryGetValue(curDate, out var st))
                {
                    var code = st switch
                    {
                        TeacherAttendanceStatus.Present => "P",
                        TeacherAttendanceStatus.Absent => "A",
                        TeacherAttendanceStatus.Leave => "L",
                        TeacherAttendanceStatus.Late => "LT",
                        TeacherAttendanceStatus.HalfDay => "HD",
                        _ => "P"
                    };
                    dailyMap.Add($"{day}:{code}");
                }
                else if (!afterJoin)
                {
                    dailyMap.Add($"{day}:-");
                }
                else
                {
                    if (dayBeforeToday[i]) pastUnmarkedWorkingDays++;
                    dailyMap.Add($"{day}:-");
                }
            }

            var teacherWorkingDays = totalWorkingDays;
            if (hasJoin && teacher.JoiningDate.Year == year && teacher.JoiningDate.Month == month)
            {
                int priorDays = 0;
                for (int i = 0; i < totalDaysInMonth && dayDates[i] < joinDateOnly; i++)
                {
                    if (!dayIsOff[i]) priorDays++;
                }
                teacherWorkingDays = Math.Max(0, totalWorkingDays - priorDays);
            }

            var absent = recordedAbsent;
            var attendedWeighted = present + late + (half * 0.5m);
            var markedWorkingDays = present + recordedAbsent + late + half;
            var attendancePercentage = markedWorkingDays > 0
                ? Math.Min(100m, Math.Round((attendedWeighted / (decimal)markedWorkingDays) * 100m, 1))
                : 0m;

            rows.Add(new AttendanceReportRowDto(
                teacher.Id,
                teacher.FullName,
                teacher.EmployeeCode,
                "Faculty",
                present,
                absent,
                late,
                half,
                offDates.Count,
                teacherWorkingDays,
                attendancePercentage,
                string.Join(",", dailyMap),
                null,
                null,
                null,
                null,
                false,
                false,
                elapsedWorkingDays,
                hasJoin ? teacher.JoiningDate.ToString("yyyy-MM-dd") : null,
                teacher.PhotoUrl,
                pastUnmarkedWorkingDays,
                teacher.BiometricUserId
            ));
        }

        var totalPresentAll = rows.Sum(row => row.PresentDays);
        var totalAbsentAll = rows.Sum(row => row.AbsentDays);
        var totalLateAll = rows.Sum(row => row.LateDays);
        var totalHalfAll = rows.Sum(row => row.HalfDays);
        var totalHolidayAll = rows.Sum(row => row.HolidayDays);

        var queryRows = rows.AsEnumerable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            queryRows = queryRows.Where(r =>
                (r.PersonName != null && r.PersonName.ToLowerInvariant().Contains(q)) ||
                (r.Code != null && r.Code.ToLowerInvariant().Contains(q)));
        }

        if (!string.IsNullOrWhiteSpace(statusFilter) && !statusFilter.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            queryRows = statusFilter.ToLowerInvariant() switch
            {
                "flawless" => queryRows.Where(r => r.AttendancePercentage >= 90m && r.LateDays == 0),
                "good" => queryRows.Where(r => r.AttendancePercentage >= 75m),
                "low" => queryRows.Where(r => r.AttendancePercentage < 50m),
                "late" => queryRows.Where(r => r.LateDays > 0),
                _ => queryRows
            };
        }

        bool isDesc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
        queryRows = (sortBy?.ToLowerInvariant()) switch
        {
            "code" => isDesc ? queryRows.OrderByDescending(r => r.Code) : queryRows.OrderBy(r => r.Code),
            "present" => isDesc ? queryRows.OrderByDescending(r => r.PresentDays) : queryRows.OrderBy(r => r.PresentDays),
            "absent" => isDesc ? queryRows.OrderByDescending(r => r.AbsentDays) : queryRows.OrderBy(r => r.AbsentDays),
            "late" => isDesc ? queryRows.OrderByDescending(r => r.LateDays) : queryRows.OrderBy(r => r.LateDays),
            "half" => isDesc ? queryRows.OrderByDescending(r => r.HalfDays) : queryRows.OrderBy(r => r.HalfDays),
            "percentage" => isDesc ? queryRows.OrderByDescending(r => r.AttendancePercentage) : queryRows.OrderBy(r => r.AttendancePercentage),
            _ => isDesc ? queryRows.OrderByDescending(r => r.PersonName) : queryRows.OrderBy(r => r.PersonName)
        };

        var filteredList = queryRows.ToList();
        var totalCount = filteredList.Count;
        var pagedRows = filteredList.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return Ok(new AttendanceReportDto(
            "Teacher", 
            month, 
            year, 
            totalCount, 
            totalPresentAll, 
            totalAbsentAll, 
            totalLateAll, 
            totalHalfAll, 
            totalHolidayAll, 
            pagedRows,
            false,
            null,
            totalWorkingDays,
            monthElapsedWorkingDays,
            totalCount,
            page,
            pageSize,
            rows.Sum(row => row.UnmarkedDays)
        ));
    }


    private async Task<HashSet<DateTime>> GetAttendanceOffDates(DateTime monthStart, DateTime monthEnd)
    {
        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync();
        var offDates = new HashSet<DateTime>();
        for (var date = monthStart; date <= monthEnd; date = date.AddDays(1))
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) offDates.Add(date.Date);

        var holidays = await _db.Holidays.AsNoTracking()
            .Where(holiday => holiday.IsActive && holiday.StartDate.Date <= monthEnd && holiday.EndDate.Date >= monthStart)
            .ToListAsync();
        foreach (var holiday in holidays)
        {
            var start = holiday.StartDate.Date < monthStart ? monthStart : holiday.StartDate.Date;
            var end = holiday.EndDate.Date > monthEnd ? monthEnd : holiday.EndDate.Date;
            for (var date = start; date <= end; date = date.AddDays(1)) offDates.Add(date.Date);
        }
        return offDates;
    }

    [HttpGet("{id}/attendance")]
    public async Task<ActionResult<IEnumerable<TeacherAttendanceDto>>> GetAttendance(
        Guid id,
        [FromQuery] int month = 0,
        [FromQuery] int year = 0)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound();

        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageAttendanceRecordsAsync(user);
        if (!isAdminOrHR && user != null)
        {
            var isSelf = teacher.UserId == user.Id ||
                         (user.Email != null && string.Equals(teacher.Email, user.Email, StringComparison.OrdinalIgnoreCase)) ||
                         (user.FullName != null && string.Equals(teacher.FullName?.Trim(), user.FullName.Trim(), StringComparison.OrdinalIgnoreCase));
            if (!isSelf)
            {
                return Forbid();
            }
        }

        var rawList = await _db.TeacherAttendances.AsNoTracking()
            .Where(a => a.TeacherId == id && a.AttendanceDate.Month == month && a.AttendanceDate.Year == year)
            .OrderBy(a => a.AttendanceDate)
            .ToListAsync();

        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);
        var list = rawList.Select(a => new TeacherAttendanceDto(
            a.Id, a.TeacherId, teacher.FullName, teacher.EmployeeCode,
            a.AttendanceDate, EvaluateSmartAttendanceStatus(a.Status, a.CheckInTime, a.CheckOutTime, attSettings, a.Stream).ToString(),
            a.CheckInTime, a.CheckOutTime, a.Remarks, a.CaptureSource, a.CapturedAt, a.Stream)).ToList();

        return Ok(list);
    }

    [HttpGet("{id}/attendance/summary")]
    public async Task<ActionResult<TeacherAttendanceSummaryDto>> GetAttendanceSummary(
        Guid id, [FromQuery] int month = 0, [FromQuery] int year = 0)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var records = await _db.TeacherAttendances.AsNoTracking()
            .Where(a => a.TeacherId == id && a.AttendanceDate.Month == month && a.AttendanceDate.Year == year)
            .ToListAsync();

        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);

        int present = 0, absent = 0, late = 0, half = 0;
        // Group by date — a teacher may have both School and Coaching records on same day.
        // Pick the best status per day: Present > Late > HalfDay > Absent
        var dailyGroups = records
            .GroupBy(r => r.AttendanceDate.Date)
            .ToDictionary(g => g.Key, g =>
            {
                var evaluated = g.Select(rec => EvaluateSmartAttendanceStatus(rec.Status, rec.CheckInTime, rec.CheckOutTime, attSettings, rec.Stream)).ToList();
                if (evaluated.Contains(TeacherAttendanceStatus.Present)) return TeacherAttendanceStatus.Present;
                if (evaluated.Contains(TeacherAttendanceStatus.Late)) return TeacherAttendanceStatus.Late;
                if (evaluated.Contains(TeacherAttendanceStatus.HalfDay)) return TeacherAttendanceStatus.HalfDay;
                if (evaluated.Contains(TeacherAttendanceStatus.Leave)) return TeacherAttendanceStatus.Leave;
                return evaluated.First();
            });
        foreach (var kv in dailyGroups)
        {
            if (kv.Value == TeacherAttendanceStatus.Present) present++;
            else if (kv.Value == TeacherAttendanceStatus.Absent) absent++;
            else if (kv.Value == TeacherAttendanceStatus.Late) late++;
            else if (kv.Value == TeacherAttendanceStatus.HalfDay) half++;
        }

        // Fetch declared holidays from Holidays table
        var monthStart = new DateTime(year, month, 1);
        var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
        var declaredHolidays = await _db.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        // Calculate all Weekly Off dates in the month using tenant AttendanceSettings
        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync();
        int daysInMonth = DateTime.DaysInMonth(year, month);
        var offDates = new HashSet<DateTime>();
        for (int d = 1; d <= daysInMonth; d++)
        {
            var date = new DateTime(year, month, d);
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern))
            {
                offDates.Add(date.Date);
            }
        }

        // Merge declared holidays without double counting Sundays
        foreach (var h in declaredHolidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > monthEnd ? monthEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1))
            {
                offDates.Add(dt);
            }
        }

        // Also merge any attendance rows explicitly marked as Holiday or WeekOff
        foreach (var r in records.Where(a => a.Status == TeacherAttendanceStatus.Holiday || a.Status == TeacherAttendanceStatus.WeekOff))
        {
            offDates.Add(r.AttendanceDate.Date);
        }

        int holiday = offDates.Count;
        int totalWorkingDays = Math.Max(0, daysInMonth - holiday);

        var today = GetIstToday();
        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
        if (teacher != null && teacher.JoiningDate != default && teacher.JoiningDate.Year == year && teacher.JoiningDate.Month == month)
        {
            int workingDaysPriorToJoining = 0;
            for (var d = monthStart; d < teacher.JoiningDate.Date; d = d.AddDays(1))
            {
                if (!offDates.Contains(d)) workingDaysPriorToJoining++;
            }
            totalWorkingDays = Math.Max(0, totalWorkingDays - workingDaysPriorToJoining);
        }

        for (int d = 1; d <= daysInMonth; d++)
        {
            var curDate = new DateTime(year, month, d);
            if (teacher != null && teacher.JoiningDate != default && curDate < teacher.JoiningDate.Date) continue;

            if (curDate < today && !offDates.Contains(curDate.Date))
            {
                if (!records.Any(r => r.AttendanceDate.Date == curDate.Date))
                {
                    absent++;
                }
            }
        }

        int evaluatedDays = present + absent + late + half;
        decimal pct = 0;
        int denominator = evaluatedDays > 0 ? evaluatedDays : totalWorkingDays;
        if (denominator > 0)
        {
            decimal attendedEffective = present + late + (half * 0.5m);
            pct = Math.Min(100m, Math.Round((attendedEffective / (decimal)denominator) * 100, 1));
        }

        var sumPolicy = await _db.LeaveAndAttendancePolicies.AsNoTracking().FirstOrDefaultAsync(p => p.TenantId == teacher.TenantId);
        int allowedLateDays = sumPolicy?.LatePenaltyThresholdDays ?? attSettings?.TeacherAllowedLateDaysPerMonth ?? 3;
        decimal sumLateFactor = sumPolicy?.LatePenaltyDeductionFactor ?? 0.5m;
        int excessLateDays = Math.Max(0, late - allowedLateDays);
        decimal latePenaltyDays = Math.Floor(excessLateDays / 3.0m) * sumLateFactor;
        decimal payableDays = Math.Max(0, present + (half * 0.5m) + holiday - latePenaltyDays);

        return Ok(new TeacherAttendanceSummaryDto(
            present, absent, late, half, holiday, totalWorkingDays, pct,
            allowedLateDays, excessLateDays, latePenaltyDays, payableDays));
    }

    [HttpPost("attendance/bulk")]
    public async Task<IActionResult> BulkMarkAttendance([FromBody] BulkMarkAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual staff/faculty attendance is disabled. Current mode is Biometric." });

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(dto.AttendanceDate))
            return Forbid();

        var markedBy = _currentUser.UserId.ToString();
        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == _currentUser.TenantId);
        foreach (var entry in dto.Entries)
        {
            if (!Enum.TryParse<TeacherAttendanceStatus>(entry.Status, true, out var status))
                continue;

            var existing = await _db.TeacherAttendances
                .FirstOrDefaultAsync(a => a.TeacherId == entry.TeacherId && a.AttendanceDate.Date == dto.AttendanceDate.Date && a.Stream == "School");

            // Skip overwriting teachers who are currently on sanctioned approved leave
            if (existing != null && (existing.CaptureSource == "LeaveApplication" || existing.Status == TeacherAttendanceStatus.Leave))
                continue;

            if (existing != null && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
                return Forbid();

            var smartStatus = EvaluateSmartAttendanceStatus(status, entry.CheckInTime, entry.CheckOutTime, attSettings, "School");
            if (existing != null)
            {
                existing.Status = smartStatus;
                existing.CheckInTime = entry.CheckInTime;
                existing.CheckOutTime = entry.CheckOutTime;
                existing.Remarks = entry.Remarks;
                existing.CaptureSource = "Manual";
                existing.BiometricDeviceId = null;
                existing.BiometricEventId = null;
                existing.CapturedAt = null;
            }
            else
            {
                _db.TeacherAttendances.Add(new TeacherAttendance
                {
                    TenantId = _currentUser.TenantId,
                    TeacherId = entry.TeacherId,
                    AttendanceDate = dto.AttendanceDate.Date,
                    Stream = "School",
                    Status = smartStatus,
                    CheckInTime = entry.CheckInTime,
                    CheckOutTime = entry.CheckOutTime,
                    Remarks = entry.Remarks,
                    CaptureSource = "Manual",
                    MarkedBy = markedBy,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Attendance marked for {dto.Entries.Count} teachers on {dto.AttendanceDate:dd-MMM-yyyy}." });
    }

    [HttpPost("{id}/attendance")]
    public async Task<ActionResult<TeacherAttendanceDto>> MarkAttendance(Guid id, [FromBody] MarkTeacherAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual staff/faculty attendance is disabled. Current mode is Biometric." });

        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        if (!Enum.TryParse<TeacherAttendanceStatus>(dto.Status, true, out var status))
            return BadRequest(new { message = "Invalid attendance status." });

        var resolvedStream = string.Equals(dto.Stream, "Coaching", StringComparison.OrdinalIgnoreCase) ? "Coaching" : "School";
        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);
        var smartStatus = EvaluateSmartAttendanceStatus(status, dto.CheckInTime, dto.CheckOutTime, attSettings, resolvedStream);
        var today = GetIstToday();
        var date = dto.AttendanceDate.Date;

        // 1. Attendance cannot be marked in advance for future dates
        if (date > today)
            return BadRequest(new { message = "Attendance cannot be marked for future dates." });

        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageAttendanceRecordsAsync(user);

        // Non-admin/non-management staff can ONLY mark attendance for themselves
        if (!isAdminOrHR && user != null)
        {
            var isSelf = teacher.UserId == user.Id || 
                         (user.Email != null && string.Equals(teacher.Email, user.Email, StringComparison.OrdinalIgnoreCase)) ||
                         (user.FullName != null && string.Equals(teacher.FullName?.Trim(), user.FullName.Trim(), StringComparison.OrdinalIgnoreCase));
            if (!isSelf)
            {
                return Forbid();
            }
        }

        // Non-admin/non-HR staff cannot directly mark or edit past date attendance (must use Regularization)
        if (!isAdminOrHR && date < today)
            return BadRequest(new { message = "Staff cannot directly log or edit past date attendance. Please submit an Attendance Regularization request." });

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(date))
            return Forbid();

        var existing = await _db.TeacherAttendances
            .FirstOrDefaultAsync(a => a.TeacherId == id && a.AttendanceDate.Date == date && a.Stream == resolvedStream);

        if (existing != null && (existing.CaptureSource == "LeaveApplication" || existing.Status == TeacherAttendanceStatus.Leave))
            return Conflict(new { message = "Cannot overwrite an attendance record originating from an Approved Leave Application. Please cancel or revoke the leave from Leave Management first." });

        if (existing != null && !await HasAttendancePermissionAsync("/attendance/permissions/correction", true))
            return Forbid();

        if (existing != null)
        {
            if (!existing.BranchId.HasValue && teacher.BranchId.HasValue)
            {
                existing.BranchId = teacher.BranchId;
            }
            existing.Status = smartStatus;
            existing.CheckInTime = dto.CheckInTime;
            existing.CheckOutTime = dto.CheckOutTime;
            existing.Remarks = dto.Remarks;
            existing.MarkedBy = _currentUser.UserId.ToString();
            existing.CaptureSource = "Manual";
            existing.BiometricDeviceId = null;
            existing.BiometricEventId = null;
            existing.CapturedAt = null;
        }
        else
        {
            existing = new TeacherAttendance
            {
                TenantId = _currentUser.TenantId,
                BranchId = teacher.BranchId ?? _currentUser.BranchId,
                TeacherId = id,
                AttendanceDate = date,
                Stream = resolvedStream,
                Status = smartStatus,
                CheckInTime = dto.CheckInTime,
                CheckOutTime = dto.CheckOutTime,
                Remarks = dto.Remarks,
                CaptureSource = "Manual",
                MarkedBy = _currentUser.UserId.ToString(),
                CreatedAt = DateTime.UtcNow
            };
            _db.TeacherAttendances.Add(existing);
        }

        // Conflict resolution: Check if teacher had an active leave on this date and is now marked Present/Late/HalfDay
        if (smartStatus != TeacherAttendanceStatus.Leave)
        {
            var overlappingLeave = await _db.TeacherLeaves.FirstOrDefaultAsync(l =>
                l.TenantId == _currentUser.TenantId &&
                l.TeacherId == id &&
                (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.CancellationRequested || l.Status == LeaveStatus.PartiallyCancelled) &&
                l.FromDate.Date <= date &&
                l.ToDate.Date >= date &&
                !(l.IsCancellationApproved == true && l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
                  date >= l.CancellationFromDate.Value.Date && date <= l.CancellationToDate.Value.Date));

            if (overlappingLeave != null)
            {
                if (overlappingLeave.FromDate.Date == overlappingLeave.ToDate.Date)
                {
                    overlappingLeave.Status = LeaveStatus.OverriddenByPunch;
                    overlappingLeave.IsCancellationRequested = false;
                }
                else if (date == overlappingLeave.FromDate.Date)
                {
                    overlappingLeave.FromDate = date.AddDays(1);
                    overlappingLeave.Status = LeaveStatus.PartiallyCancelled;
                    overlappingLeave.IsCancellationRequested = false;
                }
                else if (date == overlappingLeave.ToDate.Date)
                {
                    overlappingLeave.ToDate = date.AddDays(-1);
                    overlappingLeave.Status = LeaveStatus.PartiallyCancelled;
                    overlappingLeave.IsCancellationRequested = false;
                }
                else
                {
                    overlappingLeave.IsCancellationRequested = false;
                }

                if (string.IsNullOrWhiteSpace(existing.Remarks) || existing.Remarks.StartsWith("On-time"))
                {
                    existing.Remarks = $"Manual override to {smartStatus}. Sanctioned {overlappingLeave.LeaveType} adjusted & leave balance quota restored.";
                }
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new TeacherAttendanceDto(
            existing.Id, existing.TeacherId, teacher.FullName, teacher.EmployeeCode,
            existing.AttendanceDate, existing.Status.ToString(),
            existing.CheckInTime, existing.CheckOutTime, existing.Remarks, existing.CaptureSource, existing.CapturedAt, existing.Stream));
    }

    [HttpPost("{id}/attendance/monthly-register")]
    public async Task<IActionResult> SaveMonthlyRegister(Guid id, [FromBody] SaveTeacherMonthlyRegisterDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual staff/faculty attendance is disabled. Current mode is Biometric Only." });

        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        if (dto.Days == null || dto.Days.Count == 0)
            return BadRequest(new { message = "No days provided in monthly register payload." });

        var monthStart = new DateTime(dto.Year, dto.Month, 1);
        var monthEnd = new DateTime(dto.Year, dto.Month, DateTime.DaysInMonth(dto.Year, dto.Month));
        var today = GetIstToday();

        // Fetch declared holidays for the month
        var holidays = await _db.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        var holidayDates = new HashSet<DateTime>();
        foreach (var h in holidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > monthEnd ? monthEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1)) holidayDates.Add(dt);
        }

        // Fetch approved leaves
        var approvedLeaves = await _db.TeacherLeaves.AsNoTracking()
            .Where(l => l.TeacherId == id &&
                        (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) &&
                        l.FromDate.Date <= monthEnd && l.ToDate.Date >= monthStart)
            .ToListAsync();

        var leaveDates = new HashSet<DateTime>();
        foreach (var l in approvedLeaves)
        {
            for (var dt = l.FromDate.Date; dt <= l.ToDate.Date; dt = dt.AddDays(1))
            {
                if (l.IsCancellationApproved == true && l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
                    dt >= l.CancellationFromDate.Value.Date && dt <= l.CancellationToDate.Value.Date)
                    continue;
                leaveDates.Add(dt);
            }
        }

        var existingRecords = await _db.TeacherAttendances
            .Where(a => a.TeacherId == id && a.AttendanceDate >= monthStart && a.AttendanceDate <= monthEnd)
            .ToListAsync();

        var existingMap = existingRecords.ToDictionary(a => a.AttendanceDate.Date);

        var markedBy = _currentUser.UserId.ToString();
        int presentSaved = 0, absentSaved = 0;

        foreach (var day in dto.Days)
        {
            var date = day.Date.Date;
            if (date.Month != dto.Month || date.Year != dto.Year) continue;

            // Never mark future dates
            if (date > today) continue;

            // Never mark before teacher joining date
            if (teacher.JoiningDate != default && date < teacher.JoiningDate.Date) continue;

            var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);
            var weeklyOffPattern = attSettings?.TeacherWeeklyOffPattern ?? "SundayOnly";

            // Weekly Off or declared holiday: skip (protect holiday calendar)
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern) || holidayDates.Contains(date)) continue;

            // Sanctioned approved leave: skip (protect approved leave record)
            if (leaveDates.Contains(date)) continue;

            var status = day.IsPresent ? TeacherAttendanceStatus.Present : TeacherAttendanceStatus.Absent;
            string? inTime = day.IsPresent ? (!string.IsNullOrWhiteSpace(day.CheckInTime) ? day.CheckInTime : (!string.IsNullOrWhiteSpace(dto.DefaultCheckInTime) ? dto.DefaultCheckInTime : "08:30")) : null;
            string? outTime = day.IsPresent ? (!string.IsNullOrWhiteSpace(day.CheckOutTime) ? day.CheckOutTime : (!string.IsNullOrWhiteSpace(dto.DefaultCheckOutTime) ? dto.DefaultCheckOutTime : null)) : null;
            string? remarks = day.Remarks ?? (day.IsPresent ? "Manual Monthly Register (Present)" : "Manual Monthly Register (Absent)");

            if (day.IsPresent)
            {
                status = EvaluateSmartAttendanceStatus(status, inTime, outTime, attSettings);
            }

            if (existingMap.TryGetValue(date, out var existing))
            {
                // If it originated from LeaveApplication or Biometric punch, do not overwrite real records
                if (existing.CaptureSource == "LeaveApplication" || existing.Status == TeacherAttendanceStatus.Leave)
                    continue;
                if (string.Equals(existing.CaptureSource, "Biometric", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(existing.CheckInTime))
                    continue;

                existing.Status = status;
                existing.CheckInTime = inTime;
                existing.CheckOutTime = outTime;
                existing.Remarks = remarks;
                existing.CaptureSource = "Manual";
                existing.MarkedBy = markedBy;
            }
            else
            {
                var newRecord = new TeacherAttendance
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = teacher.BranchId ?? _currentUser.BranchId,
                    TeacherId = id,
                    AttendanceDate = date,
                    Status = status,
                    CheckInTime = inTime,
                    CheckOutTime = outTime,
                    Remarks = remarks,
                    CaptureSource = "Manual",
                    MarkedBy = markedBy,
                    CreatedAt = DateTime.UtcNow
                };
                _db.TeacherAttendances.Add(newRecord);
            }

            if (day.IsPresent) presentSaved++;
            else absentSaved++;
        }

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = $"Monthly register saved for {teacher.FullName}: {presentSaved} Present, {absentSaved} Absent.",
            presentSaved,
            absentSaved
        });
    }

    [HttpPost("{id}/attendance/multi-dates")]
    public async Task<ActionResult> MarkMultiDatesAttendance(
        Guid id, [FromBody] BulkTeacherMultiDatesAttendanceDto dto)
    {
        if (!await HasAttendancePermissionAsync("/attendance/permissions/manual", false))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual staff/faculty attendance is disabled. Current mode is Biometric Only." });

        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        if (!Enum.TryParse<TeacherAttendanceStatus>(dto.Status, true, out var status))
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
            if (date > today) continue;
            if (teacher.JoiningDate != default && date < teacher.JoiningDate.Date) continue;
            if (date < today && !canCorrect) continue;
            if (!canEditHoliday && await IsPublicHolidayOrSundayAsync(date)) continue;
            validDates.Add(date);
        }

        if (validDates.Count == 0)
            return BadRequest(new { message = "No valid dates eligible for marking attendance." });

        var existingRecords = await _db.TeacherAttendances
            .Where(a => a.TeacherId == id && validDates.Contains(a.AttendanceDate))
            .ToListAsync();

        var existingMap = existingRecords.ToDictionary(a => a.AttendanceDate.Date);
        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);

        foreach (var date in validDates)
        {
            var effectiveStatus = EvaluateSmartAttendanceStatus(status, dto.CheckInTime, dto.CheckOutTime, attSettings);

            if (existingMap.TryGetValue(date, out var record))
            {
                if (record.CaptureSource == "LeaveApplication" || record.Status == TeacherAttendanceStatus.Leave)
                    continue;

                if (!canCorrect) continue;
                record.Status = effectiveStatus;
                record.Remarks = dto.Remarks;
                record.CheckInTime = effectiveStatus != TeacherAttendanceStatus.Absent && effectiveStatus != TeacherAttendanceStatus.Holiday ? dto.CheckInTime : null;
                record.CheckOutTime = effectiveStatus != TeacherAttendanceStatus.Absent && effectiveStatus != TeacherAttendanceStatus.Holiday ? dto.CheckOutTime : null;
                record.MarkedBy = _currentUser.UserId.ToString();
                record.CaptureSource = "ManualBulk";
                record.CapturedAt ??= DateTime.UtcNow;
            }
            else
            {
                var newRecord = new TeacherAttendance
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = teacher.BranchId ?? _currentUser.BranchId,
                    TeacherId = id,
                    AttendanceDate = date,
                    Status = effectiveStatus,
                    Remarks = dto.Remarks,
                    CheckInTime = effectiveStatus != TeacherAttendanceStatus.Absent && effectiveStatus != TeacherAttendanceStatus.Holiday ? dto.CheckInTime : null,
                    CheckOutTime = effectiveStatus != TeacherAttendanceStatus.Absent && effectiveStatus != TeacherAttendanceStatus.Holiday ? dto.CheckOutTime : null,
                    MarkedBy = _currentUser.UserId.ToString(),
                    CaptureSource = "ManualBulk",
                    CreatedAt = DateTime.UtcNow,
                    CapturedAt = DateTime.UtcNow
                };
                _db.TeacherAttendances.Add(newRecord);
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Successfully marked attendance for {validDates.Count} date(s).", count = validDates.Count });
    }

    [HttpDelete("attendance/{attendanceId}")]
    public async Task<IActionResult> DeleteAttendance(Guid attendanceId)
    {
        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageAttendanceRecordsAsync(user, requireDelete: true);
        if (!isAdminOrHR)
            return Forbid();

        if (!await HasAttendancePermissionAsync("/attendance/permissions/correction", edit: false, delete: true))
            return Forbid();

        if (!await IsManualAttendanceAllowedAsync())
            return Conflict(new { message = "Manual staff/faculty attendance changes are disabled in Biometric Only mode." });

        var record = await _db.TeacherAttendances.FindAsync(attendanceId);
        if (record == null) return NotFound();

        if (record.CaptureSource == "LeaveApplication" || record.Status == TeacherAttendanceStatus.Leave)
        {
            return Conflict(new { message = "Attendance logs originating from Approved Leave Applications cannot be deleted directly from attendance register. Please cancel or revoke the leave from Leave Management to safely adjust quotas and payroll." });
        }

        if (!await CanEditPublicHolidayOrSundayAsync() && await IsPublicHolidayOrSundayAsync(record.AttendanceDate))
            return Forbid();

        _db.TeacherAttendances.Remove(record);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ─── Salary Structure ─────────────────────────────────────

    [HttpGet("salary-directory")]
    public async Task<ActionResult<StaffSalaryDirectoryResponseDto>> GetSalaryDirectory(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? status = "all",
        [FromQuery] string? department = "all",
        [FromQuery] string? sortBy = "name",
        [FromQuery] bool sortDescending = false)
    {
        if (pageNumber < 1) pageNumber = 1;
        if (pageSize < 1) pageSize = 10;
        if (pageSize > 100) pageSize = 100;

        var settledTeacherIds = _db.TeacherFnFSettlements
            .Where(s => s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed")
            .Select(s => s.TeacherId);

        var baseTeachers = _db.Teachers.AsNoTracking()
            .Where(t => t.IsActive && !settledTeacherIds.Contains(t.Id) && (!t.LeavingDate.HasValue || t.LeavingDate.Value.Date >= DateTime.UtcNow.Date));

        // Global KPIs across all active staff
        var totalActiveStaff = await baseTeachers.CountAsync();
        var configuredStaffQuery = baseTeachers.Where(t => t.Salaries.Any(s => s.IsActive && s.BasicSalary > 0));
        var salaryConfigured = await configuredStaffQuery.CountAsync();
        var missingSalaryStructure = Math.Max(0, totalActiveStaff - salaryConfigured);

        decimal averageMonthlyGross = 0;
        if (salaryConfigured > 0)
        {
            var activeSalariesGrossSum = await _db.TeacherSalaries.AsNoTracking()
                .Where(s => s.IsActive && s.BasicSalary > 0 && baseTeachers.Select(t => t.Id).Contains(s.TeacherId))
                .SumAsync(s => s.BasicSalary + s.HRA + s.OtherAllowances);

            averageMonthlyGross = Math.Round(activeSalariesGrossSum / salaryConfigured);
        }

        var departments = await baseTeachers
            .Where(t => !string.IsNullOrEmpty(t.Department))
            .Select(t => t.Department!.Trim())
            .Distinct()
            .OrderBy(d => d)
            .ToListAsync();

        // Apply filters
        var q = baseTeachers.AsQueryable();

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            q = q.Where(t => t.FullName.ToLower().Contains(term) ||
                             t.EmployeeCode.ToLower().Contains(term) ||
                             (t.Designation != null && t.Designation.ToLower().Contains(term)) ||
                             (t.Department != null && t.Department.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "all", StringComparison.OrdinalIgnoreCase))
        {
            if (string.Equals(status, "configured", StringComparison.OrdinalIgnoreCase))
            {
                q = q.Where(t => t.Salaries.Any(s => s.IsActive && s.BasicSalary > 0));
            }
            else if (string.Equals(status, "missing", StringComparison.OrdinalIgnoreCase))
            {
                q = q.Where(t => !t.Salaries.Any(s => s.IsActive && s.BasicSalary > 0));
            }
        }

        if (!string.IsNullOrWhiteSpace(department) && !string.Equals(department, "all", StringComparison.OrdinalIgnoreCase))
        {
            var dept = department.Trim().ToLower();
            q = q.Where(t => t.Department != null && t.Department.ToLower() == dept);
        }

        var totalCount = await q.CountAsync();

        // Server-side sorting
        var sortKey = (sortBy ?? "name").Trim().ToLowerInvariant();
        if (sortKey == "code" || sortKey == "employeecode")
            q = sortDescending ? q.OrderByDescending(t => t.EmployeeCode) : q.OrderBy(t => t.EmployeeCode);
        else if (sortKey == "designation" || sortKey == "role")
            q = sortDescending ? q.OrderByDescending(t => t.Designation).ThenBy(t => t.FullName) : q.OrderBy(t => t.Designation).ThenBy(t => t.FullName);
        else if (sortKey == "department")
            q = sortDescending ? q.OrderByDescending(t => t.Department).ThenBy(t => t.FullName) : q.OrderBy(t => t.Department).ThenBy(t => t.FullName);
        else if (sortKey == "experience" || sortKey == "experienceyears" || sortKey == "band")
            q = sortDescending ? q.OrderByDescending(t => t.ExperienceYears).ThenBy(t => t.FullName) : q.OrderBy(t => t.ExperienceYears).ThenBy(t => t.FullName);
        else if (sortKey == "status")
            q = sortDescending
                ? q.OrderByDescending(t => t.Salaries.Any(s => s.IsActive && s.BasicSalary > 0)).ThenBy(t => t.FullName)
                : q.OrderBy(t => t.Salaries.Any(s => s.IsActive && s.BasicSalary > 0)).ThenBy(t => t.FullName);
        else if (sortKey == "grosssalary" || sortKey == "salary")
            q = sortDescending
                ? q.OrderByDescending(t => t.Salaries.Where(s => s.IsActive).Select(s => s.BasicSalary + s.HRA + s.OtherAllowances).FirstOrDefault()).ThenBy(t => t.FullName)
                : q.OrderBy(t => t.Salaries.Where(s => s.IsActive).Select(s => s.BasicSalary + s.HRA + s.OtherAllowances).FirstOrDefault()).ThenBy(t => t.FullName);
        else
            q = sortDescending ? q.OrderByDescending(t => t.FullName) : q.OrderBy(t => t.FullName);

        var pagedTeachers = await q
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var pageTeacherIds = pagedTeachers.Select(t => t.Id).ToList();
        var pageSalaries = await _db.TeacherSalaries.AsNoTracking()
            .Where(s => pageTeacherIds.Contains(s.TeacherId) && s.IsActive)
            .ToListAsync();

        var salMap = pageSalaries
            .GroupBy(s => s.TeacherId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(s => s.EffectiveFrom).First());

        var items = pagedTeachers.Select(t =>
        {
            salMap.TryGetValue(t.Id, out var sal);
            TeacherSalaryDto? salDto = sal != null ? new TeacherSalaryDto(
                sal.Id, sal.TeacherId, t.FullName,
                sal.BasicSalary, sal.HRA, sal.OtherAllowances,
                sal.BasicSalary + sal.HRA + sal.OtherAllowances,
                sal.PFDeduction, sal.TDSDeduction, sal.OtherDeductions,
                sal.BasicSalary + sal.HRA + sal.OtherAllowances - sal.PFDeduction - sal.TDSDeduction - sal.OtherDeductions,
                sal.EffectiveFrom, sal.EffectiveTo, sal.IsActive
            ) : null;

            return new StaffSalaryOverviewItemDto(
                MapTeacher(t, 0),
                salDto,
                salDto != null && salDto.BasicSalary > 0 ? "configured" : "missing"
            );
        }).ToList();

        var kpis = new StaffSalaryDirectoryKpisDto(
            totalActiveStaff,
            salaryConfigured,
            missingSalaryStructure,
            averageMonthlyGross
        );

        return Ok(new StaffSalaryDirectoryResponseDto(
            items,
            totalCount,
            pageNumber,
            pageSize,
            kpis,
            departments
        ));
    }

    [HttpGet("{id}/salary")]
    public async Task<ActionResult<TeacherSalaryDto?>> GetSalaryStructure(Guid id)
    {
        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var sal = await _db.TeacherSalaries.AsNoTracking()
            .Where(s => s.TeacherId == id && s.IsActive)
            .OrderByDescending(s => s.EffectiveFrom)
            .FirstOrDefaultAsync();

        if (sal == null) return Ok((TeacherSalaryDto?)null);

        return Ok(new TeacherSalaryDto(
            sal.Id, sal.TeacherId, teacher.FullName,
            sal.BasicSalary, sal.HRA, sal.OtherAllowances,
            sal.BasicSalary + sal.HRA + sal.OtherAllowances,
            sal.PFDeduction, sal.TDSDeduction, sal.OtherDeductions,
            sal.BasicSalary + sal.HRA + sal.OtherAllowances - sal.PFDeduction - sal.TDSDeduction - sal.OtherDeductions,
            sal.EffectiveFrom, sal.EffectiveTo, sal.IsActive));
    }

    [HttpPost("{id}/salary")]
    public async Task<ActionResult<TeacherSalaryDto>> SetSalaryStructure(Guid id, [FromBody] CreateTeacherSalaryDto dto)
    {
        if (dto.BasicSalary <= 0) return BadRequest(new { message = "Basic Salary must be greater than 0." });

        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound();

        // Deactivate existing
        var existing = await _db.TeacherSalaries.Where(s => s.TeacherId == id && s.IsActive).ToListAsync();
        foreach (var e in existing) { e.IsActive = false; e.EffectiveTo = dto.EffectiveFrom.AddDays(-1); }

        // If this is the teacher's first salary record and dto.EffectiveFrom is later than JoiningDate,
        // use JoiningDate so their active salary covers their tenure from start
        var effectiveFrom = (existing.Count == 0 && dto.EffectiveFrom > teacher.JoiningDate)
            ? teacher.JoiningDate
            : dto.EffectiveFrom;

        var sal = new TeacherSalary
        {
            TenantId = _currentUser.TenantId,
            TeacherId = id,
            BasicSalary = dto.BasicSalary,
            HRA = dto.HRA,
            OtherAllowances = dto.OtherAllowances,
            PFDeduction = dto.PFDeduction,
            TDSDeduction = dto.TDSDeduction,
            OtherDeductions = dto.OtherDeductions,
            EffectiveFrom = effectiveFrom,
            EffectiveTo = dto.EffectiveTo,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        _db.TeacherSalaries.Add(sal);
        await _db.SaveChangesAsync();

        return Ok(new TeacherSalaryDto(sal.Id, sal.TeacherId, teacher.FullName,
            sal.BasicSalary, sal.HRA, sal.OtherAllowances,
            sal.BasicSalary + sal.HRA + sal.OtherAllowances,
            sal.PFDeduction, sal.TDSDeduction, sal.OtherDeductions,
            sal.BasicSalary + sal.HRA + sal.OtherAllowances - sal.PFDeduction - sal.TDSDeduction - sal.OtherDeductions,
            sal.EffectiveFrom, sal.EffectiveTo, sal.IsActive));
    }

    // ─── Salary Payments ──────────────────────────────────────

    private async Task<TeacherPayrollPreviewDto> CalculateTeacherPayrollPreviewInternalAsync(
        Teacher teacher, int month, int year, List<Holiday>? preloadedHolidays = null, bool isRecursiveArrearsCheck = false)
    {
        var id = teacher.Id;
        var sal = teacher.Salaries
            .Where(s => s.IsActive && s.EffectiveFrom <= new DateTime(year, month, DateTime.DaysInMonth(year, month)))
            .OrderByDescending(s => s.EffectiveFrom)
            .FirstOrDefault();

        // Fallback: If no salary record was found with EffectiveFrom <= monthEnd,
        // use the teacher's earliest active salary structure.
        // This handles cases where the structure was configured today/recently for existing staff.
        if (sal == null)
        {
            sal = teacher.Salaries
                .Where(s => s.IsActive)
                .OrderBy(s => s.EffectiveFrom)
                .FirstOrDefault();
        }

        decimal basic = sal?.BasicSalary ?? 0m;
        decimal hra = sal?.HRA ?? 0m;
        decimal otherAllowances = sal?.OtherAllowances ?? 0m;
        decimal gross = basic + hra + otherAllowances;
        decimal pf = sal?.PFDeduction ?? 0m;
        decimal tds = sal?.TDSDeduction ?? 0m;
        decimal otherDeductions = sal?.OtherDeductions ?? 0m;

        var monthStart = new DateTime(year, month, 1);
        var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
        var joiningDate = teacher.JoiningDate.Date;

        // If employee joined after this month, they were not employed in this month
        if (joiningDate > monthEnd)
        {
            return new TeacherPayrollPreviewDto(
                teacher.Id, teacher.FullName, teacher.EmployeeCode,
                month, year,
                0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                null, null, 0, 0, 0, 0, 0, 0,
                0, $"Joined on {joiningDate:dd MMM yyyy} (after this month)"
            );
        }

        // Fetch attendance and approved regularizations for the month
        // Payroll / Salary Slip uses only the School punching session (plus Leave/Holiday/WeekOff),
        // grouped 1 record per date so CoachingMorning/CoachingEvening punches never double-count or deduct school salary.
        var allMonthRecords = await _db.TeacherAttendances.AsNoTracking()
            .Where(a => a.TeacherId == id && a.AttendanceDate.Month == month && a.AttendanceDate.Year == year)
            .ToListAsync();

        var records = allMonthRecords
            .Where(a => string.IsNullOrWhiteSpace(a.Stream)
                     || string.Equals(a.Stream, "School", StringComparison.OrdinalIgnoreCase)
                     || a.Status == TeacherAttendanceStatus.Leave
                     || a.Status == TeacherAttendanceStatus.Holiday
                     || a.Status == TeacherAttendanceStatus.WeekOff)
            .GroupBy(a => a.AttendanceDate.Date)
            .Select(g => g
                .OrderByDescending(a => string.Equals(a.Stream, "School", StringComparison.OrdinalIgnoreCase))
                .ThenBy(a => a.Status)
                .First())
            .ToList();

        var approvedRegularizations = await _db.TeacherAttendanceRegularizations.AsNoTracking()
            .Where(r => r.TeacherId == id && r.Status == RegularizationStatus.Approved &&
                        r.AttendanceDate.Month == month && r.AttendanceDate.Year == year)
            .ToListAsync();
        var regularizedDates = new HashSet<DateTime>(approvedRegularizations.Select(r => r.AttendanceDate.Date));

        var approvedLeaves = await _db.TeacherLeaves.AsNoTracking()
            .Where(l => l.TeacherId == id && 
                        (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) &&
                        l.FromDate.Date <= monthEnd && l.ToDate.Date >= monthStart)
            .ToListAsync();

        int present = 0, absent = 0, late = 0, half = 0;
        int unpaidLeaveDays = 0, paidLeaveDays = 0;

        var attSettings = await _db.AttendanceSettings.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == teacher.TenantId);
        var policy = await _db.LeaveAndAttendancePolicies.AsNoTracking().FirstOrDefaultAsync(p => p.TenantId == teacher.TenantId);

        foreach (var r in records)
        {
            if (regularizedDates.Contains(r.AttendanceDate.Date))
            {
                // Approved regularization overrides any absent/late/half-day status to Present
                present++;
                continue;
            }

            var effectiveStatus = EvaluateSmartAttendanceStatus(r.Status, r.CheckInTime, r.CheckOutTime, attSettings, r.Stream);
            if (effectiveStatus == TeacherAttendanceStatus.Present) present++;
            else if (effectiveStatus == TeacherAttendanceStatus.Absent) absent++;
            else if (effectiveStatus == TeacherAttendanceStatus.Late) late++;
            else if (effectiveStatus == TeacherAttendanceStatus.HalfDay) half++;
            else if (effectiveStatus == TeacherAttendanceStatus.Leave)
            {
                bool isUnpaid = false;
                if (!string.IsNullOrEmpty(r.Remarks) && r.Remarks.Contains("UnpaidLeave", StringComparison.OrdinalIgnoreCase))
                {
                    isUnpaid = true;
                }
                else
                {
                    var matchingLeave = approvedLeaves.FirstOrDefault(l => 
                        l.FromDate.Date <= r.AttendanceDate.Date && l.ToDate.Date >= r.AttendanceDate.Date &&
                        !(l.IsCancellationApproved == true && l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
                          r.AttendanceDate.Date >= l.CancellationFromDate.Value.Date && r.AttendanceDate.Date <= l.CancellationToDate.Value.Date));
                    if (matchingLeave != null && matchingLeave.LeaveType == LeaveType.UnpaidLeave)
                    {
                        isUnpaid = true;
                    }
                }

                if (isUnpaid)
                {
                    unpaidLeaveDays++;
                    absent++;
                }
                else
                {
                    paidLeaveDays++;
                }
            }
        }

        var declaredHolidays = preloadedHolidays ?? await _db.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        int daysInMonth = DateTime.DaysInMonth(year, month);
        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync(teacher.TenantId);
        var offDates = new HashSet<DateTime>();
        for (int d = 1; d <= daysInMonth; d++)
        {
            var date = new DateTime(year, month, d);
            if (WeeklyOffHelper.IsWeeklyOff(date, weeklyOffPattern)) offDates.Add(date.Date);
        }
        foreach (var h in declaredHolidays)
        {
            var cur = h.StartDate.Date < monthStart ? monthStart : h.StartDate.Date;
            var end = h.EndDate.Date > monthEnd ? monthEnd : h.EndDate.Date;
            for (var dt = cur; dt <= end; dt = dt.AddDays(1)) offDates.Add(dt);
        }
        foreach (var r in records.Where(a => a.Status == TeacherAttendanceStatus.Holiday || a.Status == TeacherAttendanceStatus.WeekOff))
        {
            offDates.Add(r.AttendanceDate.Date);
        }

        int holiday = offDates.Count;
        int totalWorkingDays = Math.Max(1, daysInMonth - holiday);

        // Pre-joining period calculation (working days before joining date in joining month)
        int preJoiningDays = 0;
        int preJoiningWorkingDays = 0;
        if (joiningDate > monthStart)
        {
            for (var dt = monthStart; dt < joiningDate; dt = dt.AddDays(1))
            {
                preJoiningDays++;
                if (!offDates.Contains(dt)) preJoiningWorkingDays++;
            }
        }

        // ── Match Attendance Report rules ──
        // Every working day (non-Sunday / non-holiday) without an attendance entry:
        //   • before joining date           → Pre-joining (never penalized as absent!)
        //   • covered by an approved leave  → Paid / Unpaid leave
        //   • already elapsed (IST)         → Absent (Loss of Pay)
        //   • not yet elapsed               → Pending (month still in progress)
        var istToday = GetIstToday();
        var markedDates = new HashSet<DateTime>(records.Select(r => r.AttendanceDate.Date));
        int unmarkedDays = 0, pendingFutureDays = 0;
        for (int d = 1; d <= daysInMonth; d++)
        {
            var date = new DateTime(year, month, d);
            if (offDates.Contains(date) || markedDates.Contains(date)) continue;

            // Dates before joining date are not absences
            if (date < joiningDate) continue;

            if (regularizedDates.Contains(date))
            {
                // Approved regularization covers this date as Present
                present++;
                continue;
            }

            var leave = approvedLeaves.FirstOrDefault(l =>
                l.FromDate.Date <= date && l.ToDate.Date >= date &&
                !(l.IsCancellationApproved == true && l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
                  date >= l.CancellationFromDate.Value.Date && date <= l.CancellationToDate.Value.Date));

            if (leave != null)
            {
                if (leave.LeaveType == LeaveType.UnpaidLeave) { unpaidLeaveDays++; absent++; }
                else paidLeaveDays++;
            }
            else if (date < istToday)
            {
                unmarkedDays++;
                absent++;
            }
            else
            {
                pendingFutureDays++;
            }
        }

        int allowedLateDays = policy?.LatePenaltyThresholdDays ?? attSettings?.TeacherAllowedLateDaysPerMonth ?? 3;
        decimal latePenaltyFactor = policy?.LatePenaltyDeductionFactor ?? 0.5m;
        int excessLateDays = Math.Max(0, late - allowedLateDays);
        decimal latePenaltyDays = Math.Floor(excessLateDays / 3.0m) * latePenaltyFactor;

        int divisorDays = totalWorkingDays;
        if (policy != null)
        {
            if (string.Equals(policy.SalaryDivisorMode, "Fixed30Days", StringComparison.OrdinalIgnoreCase))
                divisorDays = 30;
            else if (string.Equals(policy.SalaryDivisorMode, "Standard26Days", StringComparison.OrdinalIgnoreCase))
                divisorDays = 26;
            else if (string.Equals(policy.SalaryDivisorMode, "CalendarDays", StringComparison.OrdinalIgnoreCase))
                divisorDays = daysInMonth;
            else
                divisorDays = Math.Max(1, totalWorkingDays);
        }

        decimal perDayRate = divisorDays > 0 ? Math.Round(gross / divisorDays, 2) : 0m;
        decimal preJoiningDeduction = Math.Round(preJoiningWorkingDays * perDayRate, 2);
        decimal absentDeduction = Math.Round(absent * perDayRate, 2);
        decimal halfDayDeduction = Math.Round((half * 0.5m) * perDayRate, 2);
        decimal latePenaltyDeduction = Math.Round(latePenaltyDays * perDayRate, 2);
        decimal totalAttendanceDeduction = absentDeduction + halfDayDeduction + latePenaltyDeduction;

        // ── Arrears: Automatic carry-forward for late joiners from previous month ──
        decimal arrearsAmount = 0m;
        string? arrearsRemarks = null;

        if (!isRecursiveArrearsCheck)
        {
            var prevMonthStart = monthStart.AddMonths(-1);
            if (joiningDate < monthStart && joiningDate >= prevMonthStart)
            {
                int prevM = prevMonthStart.Month;
                int prevY = prevMonthStart.Year;

                bool prevPaid = await _db.TeacherSalaryPayments.AnyAsync(p =>
                    p.TeacherId == id && p.PaymentMonth == prevM && p.PaymentYear == prevY);

                string prevMonthLabel = new DateTime(prevY, prevM, 1).ToString("MMMM yyyy");
                bool alreadySettled = await _db.TeacherSalaryPayments.AnyAsync(p =>
                    p.TeacherId == id && p.ArrearsRemarks != null && p.ArrearsRemarks.Contains(prevMonthLabel));

                if (!prevPaid && !alreadySettled)
                {
                    var prevPreview = await CalculateTeacherPayrollPreviewInternalAsync(teacher, prevM, prevY, null, isRecursiveArrearsCheck: true);
                    if (prevPreview != null)
                    {
                        // Working days within tenure in joining month (excluding pre-joining days)
                        int tenureWorkingDaysInPrev = Math.Max(0, prevPreview.TotalWorkingDays - prevPreview.PreJoiningDays);
                        // Worked days = tenure days minus any absences in tenure
                        int workedDaysInPrev = Math.Max(0, tenureWorkingDaysInPrev - prevPreview.AbsentDays);

                        if (workedDaysInPrev > 0)
                        {
                            arrearsAmount = Math.Round(workedDaysInPrev * prevPreview.PerDayRate, 2);
                            arrearsRemarks = $"{workedDaysInPrev} day(s) joining arrears from {prevMonthLabel} (joined {joiningDate:dd MMM})";
                        }
                    }
                }
            }
        }

        var approvedAdvances = await _db.TeacherSalaryAdvances.AsNoTracking()
            .Where(a => a.TeacherId == id && a.Status == AdvanceStatus.Approved)
            .ToListAsync();

        decimal pendingAdvance = 0m;
        foreach (var adv in approvedAdvances)
        {
            decimal remaining = Math.Max(0m, adv.Amount - adv.RecoveredAmount);
            if (remaining > 0)
            {
                if (adv.MonthlyInstallment > 0)
                    pendingAdvance += Math.Min(adv.MonthlyInstallment, remaining);
                else
                    pendingAdvance += remaining;
            }
        }

        // Hostel rent deduction
        var hostelAlloc = await _db.HostelAllocations.AsNoTracking()
            .Include(a => a.Bed).ThenInclude(b => b!.Room)
            .FirstOrDefaultAsync(a => a.TeacherId == id && a.Status == "Active");
        decimal hostelRentDeduction = hostelAlloc != null ? hostelAlloc.MonthlyRent + hostelAlloc.MonthlyMessFee : 0m;
        string? hostelRentInfo = hostelAlloc != null
            ? $"Rm {hostelAlloc.Bed?.Room?.RoomNumber} (Bed {hostelAlloc.Bed?.BedCode}) — ₹{hostelAlloc.MonthlyRent:0}/mo rent" +
              (hostelAlloc.MonthlyMessFee > 0 ? $" + ₹{hostelAlloc.MonthlyMessFee:0}/mo mess" : "")
            : null;

        // Transport fare deduction (only if NOT a free perk)
        var transportAlloc = await _db.TransportAllocations.AsNoTracking()
            .Include(a => a.Route)
            .Include(a => a.Stop)
            .FirstOrDefaultAsync(a => a.TeacherId == id && a.Status == "Active");
        decimal transportFareDeduction = (transportAlloc != null && !transportAlloc.IsFreeAllocation) ? transportAlloc.MonthlyFare : 0m;
        string? transportFareInfo = transportAlloc != null
            ? $"{transportAlloc.Route?.RouteName} via {transportAlloc.Stop?.StopName}" +
              (transportAlloc.IsFreeAllocation ? " (Free Perk — ₹0)" : $" — ₹{transportAlloc.MonthlyFare:0}/mo")
            : null;

        decimal earnedGross = Math.Max(0m, gross - preJoiningDeduction);
        decimal recommendedNet = Math.Max(0m, earnedGross + arrearsAmount - (pf + tds + otherDeductions + totalAttendanceDeduction + pendingAdvance + hostelRentDeduction + transportFareDeduction));

        return new TeacherPayrollPreviewDto(
            teacher.Id, teacher.FullName, teacher.EmployeeCode,
            month, year,
            basic, hra, otherAllowances, gross,
            pf, tds, otherDeductions,
            totalWorkingDays, perDayRate,
            present, absent, half, late,
            allowedLateDays, excessLateDays, latePenaltyDays,
            absentDeduction, halfDayDeduction, latePenaltyDeduction,
            totalAttendanceDeduction, pendingAdvance,
            recommendedNet,
            hostelRentDeduction,
            transportFareDeduction,
            hostelRentInfo,
            transportFareInfo,
            unpaidLeaveDays,
            paidLeaveDays,
            unmarkedDays,
            pendingFutureDays,
            absent + (half * 0.5m) + latePenaltyDays,
            Math.Max(0m, totalWorkingDays - (absent + (half * 0.5m) + latePenaltyDays)),
            arrearsAmount,
            arrearsRemarks,
            preJoiningWorkingDays
        );
    }

    private static DateTime GetIstToday()
    {
        TimeZoneInfo? ist = null;
        try { ist = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { try { ist = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); } catch { } }
        return ist != null
            ? TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, ist).Date
            : DateTime.UtcNow.AddHours(5.5).Date;
    }

    /// <summary>Freezes the server-calculated payroll breakdown onto the payment (payslip snapshot).</summary>
    private static void ApplyPayslipSnapshot(TeacherSalaryPayment p, TeacherPayrollPreviewDto pv)
    {
        p.WorkingDays = pv.TotalWorkingDays;
        p.HalfDays = pv.HalfDays;
        p.LateDays = pv.LateDays;
        p.PaidLeaveDays = pv.PaidLeaveDays;
        p.UnpaidLeaveDays = pv.UnpaidLeaveDays;
        p.LopDays = pv.LopDays;
        p.PerDayRate = pv.PerDayRate;
        p.BasicSalary = pv.BasicSalary;
        p.HRA = pv.HRA;
        p.OtherAllowances = pv.OtherAllowances;
        p.AttendanceDeduction = pv.TotalAttendanceDeduction;
        p.PFDeduction = pv.PFDeduction;
        p.TDSDeduction = pv.TDSDeduction;
        p.OtherStatutoryDeduction = pv.OtherDeductions;
        p.HostelDeduction = pv.HostelRentDeduction;
        p.TransportDeduction = pv.TransportFareDeduction;
        p.ArrearsAmount = pv.ArrearsAmount > 0 ? pv.ArrearsAmount : p.ArrearsAmount;
        p.ArrearsRemarks = !string.IsNullOrWhiteSpace(pv.ArrearsRemarks) ? pv.ArrearsRemarks : p.ArrearsRemarks;
    }

    private static TeacherSalaryPaymentDto MapSalaryPaymentDto(TeacherSalaryPayment p, string teacherName, string employeeCode, string? photoUrl = null) =>
        new TeacherSalaryPaymentDto(
            p.Id, p.TeacherId, teacherName, employeeCode,
            p.PaymentMonth, p.PaymentYear,
            new DateTime(p.PaymentYear, p.PaymentMonth, 1).ToString("MMMM yyyy"),
            p.PaymentDate, p.GrossAmount, p.Deductions, p.AdvanceAdjusted, p.NetPaid,
            p.PaymentMode.ToString(), p.TransactionRef, p.ReceiptNumber,
            p.PresentDays, p.AbsentDays, p.Remarks,
            p.WorkingDays, p.HalfDays, p.LateDays, p.PaidLeaveDays, p.UnpaidLeaveDays,
            p.LopDays, p.PerDayRate, p.BasicSalary, p.HRA, p.OtherAllowances,
            p.AttendanceDeduction, p.PFDeduction, p.TDSDeduction, p.OtherStatutoryDeduction,
            p.HostelDeduction, p.TransportDeduction,
            p.ArrearsAmount, p.ArrearsRemarks,
            photoUrl ?? p.Teacher?.PhotoUrl);

    private static string BuildPayrollRemarks(TeacherPayrollPreviewDto pv)
    {
        var parts = new List<string>
        {
            $"Working Days: {pv.TotalWorkingDays}",
            $"Present: {pv.PresentDays}" + (pv.LateDays > 0 ? $" (+{pv.LateDays} Late)" : "") + (pv.HalfDays > 0 ? $", Half Day: {pv.HalfDays}" : ""),
            $"Absent/LOP: {pv.AbsentDays}" + (pv.UnmarkedDays > 0 ? $" (incl. {pv.UnmarkedDays} unmarked)" : "")
        };
        if (pv.PaidLeaveDays > 0) parts.Add($"Paid Leave: {pv.PaidLeaveDays}");
        if (pv.PendingFutureDays > 0) parts.Add($"{pv.PendingFutureDays} day(s) not yet elapsed (paid as presumed present)");
        return string.Join(" | ", parts);
    }

    [HttpGet("{id}/salary-preview")]
    public async Task<ActionResult<TeacherPayrollPreviewDto>> GetSalaryPreview(
        Guid id, [FromQuery] int month = 0, [FromQuery] int year = 0)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var teacher = await _db.Teachers.AsNoTracking()
            .Include(t => t.Salaries)
            .FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var canManage = await CanManageStaffAsync();
        bool isSelf = teacher.UserId.HasValue && teacher.UserId.Value == _currentUser.UserId;
        if (!canManage && !isSelf) return Forbid();

        var preview = await CalculateTeacherPayrollPreviewInternalAsync(teacher, month, year);
        return Ok(preview);
    }

    [HttpGet("monthly-payroll-preview")]
    public async Task<ActionResult<MonthlyPayrollSummaryDto>> GetMonthlyPayrollPreview(
        [FromQuery] int month = 0, [FromQuery] int year = 0)
    {
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var canManage = await CanManageStaffAsync();
        if (!canManage) return Forbid();

        var settledTeacherIds = _db.TeacherFnFSettlements
            .Where(s => s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed")
            .Select(s => s.TeacherId);

        var activeTeachers = await _db.Teachers.AsNoTracking()
            .Where(t => t.IsActive && !settledTeacherIds.Contains(t.Id) && (!t.LeavingDate.HasValue || t.LeavingDate.Value.Date >= DateTime.UtcNow.Date))
            .Include(t => t.Salaries)
            .OrderBy(t => t.FullName)
            .ToListAsync();

        var recordedPayments = await _db.TeacherSalaryPayments.AsNoTracking()
            .Where(p => p.PaymentMonth == month && p.PaymentYear == year)
            .ToListAsync();

        var paymentMap = recordedPayments.ToDictionary(p => p.TeacherId);

        var monthStart = new DateTime(year, month, 1);
        var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
        var declaredHolidays = await _db.Holidays.AsNoTracking()
            .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
            .ToListAsync();

        var items = new List<MonthlyPayrollStaffItemDto>();

        foreach (var t in activeTeachers)
        {
            paymentMap.TryGetValue(t.Id, out var existingPayment);
            var isAlreadyPaid = existingPayment != null;

            var preview = await CalculateTeacherPayrollPreviewInternalAsync(t, month, year, declaredHolidays);

            bool hasStructure = preview != null && preview.GrossSalary > 0;
            var ep = existingPayment;

            // Paid rows → show the frozen voucher values; Pending rows → live calculation
            decimal gross = ep?.GrossAmount ?? preview.GrossSalary;
            decimal attDed = ep != null ? (ep.AttendanceDeduction ?? 0m) : preview.TotalAttendanceDeduction;
            decimal statDed = ep != null
                ? (ep.PFDeduction ?? 0m) + (ep.TDSDeduction ?? 0m) + (ep.OtherStatutoryDeduction ?? 0m)
                : preview.PFDeduction + preview.TDSDeduction + preview.OtherDeductions;
            decimal facilityDed = ep != null
                ? (ep.HostelDeduction ?? 0m) + (ep.TransportDeduction ?? 0m)
                : preview.HostelRentDeduction + preview.TransportFareDeduction;
            decimal advAdj = ep?.AdvanceAdjusted ?? preview.PendingAdvance;
            // Deductions EXCLUDING advance (advance is shown/stored separately)
            decimal totDed = ep?.Deductions ?? (attDed + statDed + facilityDed);
            decimal netPaid = ep?.NetPaid ?? preview.RecommendedNetPaid;

            items.Add(new MonthlyPayrollStaffItemDto(
                t.Id,
                t.FullName,
                t.EmployeeCode,
                t.Designation ?? "Faculty",
                t.Department ?? "General",
                t.StaffType.ToString(),
                hasStructure,
                isAlreadyPaid,
                ep?.Id,
                ep?.ReceiptNumber,
                ep?.PaymentDate,
                gross,
                attDed,
                statDed,
                advAdj,
                totDed,
                netPaid,
                ep?.PresentDays ?? preview.PresentDays,
                ep?.AbsentDays ?? preview.AbsentDays,
                ep?.WorkingDays ?? preview.TotalWorkingDays,
                !isAlreadyPaid && hasStructure,
                facilityDed,
                ep?.HalfDays ?? preview.HalfDays,
                ep?.LateDays ?? preview.LateDays,
                ep?.PaidLeaveDays ?? preview.PaidLeaveDays,
                ep?.UnpaidLeaveDays ?? preview.UnpaidLeaveDays,
                ep != null ? 0 : preview.UnmarkedDays,
                ep != null ? 0 : preview.PendingFutureDays,
                ep?.LopDays ?? preview.LopDays,
                ep?.PerDayRate ?? preview.PerDayRate,
                ep?.ArrearsAmount ?? preview.ArrearsAmount,
                ep?.ArrearsRemarks ?? preview.ArrearsRemarks,
                t.BankName,
                t.BankAccountNumber,
                t.BankIfscCode,
                t.BankAccountHolder,
                t.UpiId
            ));
        }

        int totalStaff = items.Count;
        int alreadyPaidCount = items.Count(i => i.IsAlreadyPaid);
        int pendingCount = items.Count(i => !i.IsAlreadyPaid);
        decimal totalGross = items.Sum(i => i.GrossAmount);
        decimal totalDeductions = items.Sum(i => i.TotalDeductions);
        decimal totalNetPayable = items.Where(i => !i.IsAlreadyPaid).Sum(i => i.NetPaid);

        return Ok(new MonthlyPayrollSummaryDto(
            month,
            year,
            totalStaff,
            alreadyPaidCount,
            pendingCount,
            totalGross,
            totalDeductions,
            totalNetPayable,
            items
        ));
    }

    [HttpPost("bulk-salary-payments")]
    public async Task<ActionResult<object>> RecordBulkSalaryPayments([FromBody] BulkSalaryPaymentRequestDto dto, [FromServices] IWhatsAppService whatsApp)
    {
        var canManage = await CanManageStaffAsync();
        if (!canManage) return Forbid();

        if (dto.Payments == null || dto.Payments.Count == 0)
            return BadRequest(new { message = "No staff salary records provided." });

        // Institutional Payroll Rule: Cannot disburse regular salary for ongoing month before month-end
        var lastDayOfBulkMonth = DateTime.DaysInMonth(dto.PaymentYear, dto.PaymentMonth);
        TimeZoneInfo bulkIstZone;
        try { bulkIstZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { bulkIstZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        var bulkIstToday = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, bulkIstZone).Date;
        var bulkMonthEndDate = new DateTime(dto.PaymentYear, dto.PaymentMonth, lastDayOfBulkMonth);

        if (bulkIstToday < bulkMonthEndDate && !dto.AllowEarlyDisbursal)
        {
            var mName = new DateTime(dto.PaymentYear, dto.PaymentMonth, 1).ToString("MMMM yyyy");
            return BadRequest(new { 
                message = $"Cannot disburse bulk salary: {mName} is currently in progress (Day {bulkIstToday.Day} of {lastDayOfBulkMonth}). Full-month attendance is incomplete. Regular monthly salary can only be processed on or after the last day of the month ({bulkMonthEndDate:dd MMM yyyy})." 
            });
        }

        // Check if payroll month is locked
        var isBulkMonthLocked = await _db.TeacherPayrollMonthLocks.AsNoTracking()
            .AnyAsync(l => l.TenantId == _currentUser.TenantId && l.Month == dto.PaymentMonth && l.Year == dto.PaymentYear && l.IsLocked);
        if (isBulkMonthLocked)
        {
            return BadRequest(new { message = $"Cannot disburse salary: Payroll for {dto.PaymentMonth:D2}/{dto.PaymentYear} is locked. Please unlock the month in Payroll Settings." });
        }

        var payrollPolicy = await _db.LeaveAndAttendancePolicies.AsNoTracking().FirstOrDefaultAsync(p => p.TenantId == _currentUser.TenantId);
        ExpenseCategory? salaryCategory = null;
        if (payrollPolicy == null || payrollPolicy.AutoPostPayrollToDayBook)
        {
            salaryCategory = await _db.ExpenseCategories
                .FirstOrDefaultAsync(c => c.TenantId == _currentUser.TenantId && (c.Code == "SALARY" || c.Name.Contains("Salary")));
            if (salaryCategory == null)
            {
                salaryCategory = new ExpenseCategory
                {
                    TenantId = _currentUser.TenantId,
                    Name = "Staff Salaries",
                    Code = "SALARY",
                    Description = "Automated payroll disbursals linked from HRMS",
                    SortOrder = 1,
                    IsActive = true
                };
                _db.ExpenseCategories.Add(salaryCategory);
                await _db.SaveChangesAsync();
            }
        }

        if (!Enum.TryParse<SalaryPaymentMode>(dto.PaymentMode, true, out var mode))
            mode = SalaryPaymentMode.BankTransfer;

        var now = DateTime.UtcNow;
        int successCount = 0;
        int skippedCount = 0;

        var teacherIds = dto.Payments.Select(p => p.TeacherId).Distinct().ToList();
        var teachers = await _db.Teachers
            .Include(t => t.Salaries)
            .Where(t => teacherIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id);

        var settledTeacherIds = await _db.TeacherFnFSettlements.AsNoTracking()
            .Where(s => teacherIds.Contains(s.TeacherId) && s.Status == "Settled")
            .Select(s => s.TeacherId)
            .ToListAsync();

        var existingPaidTeacherIds = await _db.TeacherSalaryPayments.AsNoTracking()
            .Where(p => teacherIds.Contains(p.TeacherId) && p.PaymentMonth == dto.PaymentMonth && p.PaymentYear == dto.PaymentYear)
            .Select(p => p.TeacherId)
            .ToListAsync();

        string bulkMonthLabel = new DateTime(dto.PaymentYear, dto.PaymentMonth, 1).ToString("MMMM yyyy");
        var createdPayments = new List<(TeacherSalaryPayment Payment, Teacher Teacher)>();

        foreach (var item in dto.Payments)
        {
            if (!teachers.TryGetValue(item.TeacherId, out var teacher))
            {
                skippedCount++;
                continue;
            }

            if (settledTeacherIds.Contains(item.TeacherId) || existingPaidTeacherIds.Contains(item.TeacherId))
            {
                skippedCount++;
                continue;
            }

            // Authoritative server-side calculation (never trust client amounts)
            var pv = await CalculateTeacherPayrollPreviewInternalAsync(teacher, dto.PaymentMonth, dto.PaymentYear);
            if (pv.GrossSalary <= 0)
            {
                skippedCount++;
                continue;
            }

            decimal arrears = item.ArrearsAmount > 0 ? item.ArrearsAmount : pv.ArrearsAmount;
            decimal deductions = pv.TotalAttendanceDeduction + pv.PFDeduction + pv.TDSDeduction + pv.OtherDeductions
                                 + pv.HostelRentDeduction + pv.TransportFareDeduction;
            decimal advance = Math.Min(pv.PendingAdvance, Math.Max(0m, pv.GrossSalary + arrears - deductions));
            decimal net = Math.Max(0m, pv.GrossSalary + arrears - deductions - advance);

            var payment = new TeacherSalaryPayment
            {
                TenantId = _currentUser.TenantId,
                BranchId = teacher.BranchId ?? _currentUser.BranchId,
                TeacherId = item.TeacherId,
                PaymentMonth = dto.PaymentMonth,
                PaymentYear = dto.PaymentYear,
                PaymentDate = dto.PaymentDate,
                GrossAmount = pv.GrossSalary,
                Deductions = deductions,
                AdvanceAdjusted = advance,
                NetPaid = net,
                PaymentMode = mode,
                TransactionRef = item.TransactionRef ?? dto.TransactionRef,
                ReceiptNumber = $"TSAL-{dto.PaymentYear}{dto.PaymentMonth:D2}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}",
                PresentDays = pv.PresentDays,
                AbsentDays = pv.AbsentDays,
                Remarks = item.Remarks ?? dto.Remarks?.Trim() ?? BuildPayrollRemarks(pv),
                ArrearsAmount = arrears > 0 ? arrears : null,
                ArrearsRemarks = !string.IsNullOrWhiteSpace(item.ArrearsRemarks) ? item.ArrearsRemarks : pv.ArrearsRemarks,
                CreatedAt = now
            };
            ApplyPayslipSnapshot(payment, pv);

            _db.TeacherSalaryPayments.Add(payment);
            createdPayments.Add((payment, teacher));

            if (advance > 0)
            {
                decimal remainingToDeduct = advance;
                var advances = await _db.TeacherSalaryAdvances
                    .Where(a => a.TeacherId == item.TeacherId && a.Status == AdvanceStatus.Approved)
                    .OrderBy(a => a.RequestDate)
                    .ToListAsync();
                foreach (var adv in advances)
                {
                    if (remainingToDeduct <= 0) break;
                    decimal unpaid = Math.Max(0m, adv.Amount - adv.RecoveredAmount);
                    decimal rec = Math.Min(unpaid, remainingToDeduct);
                    adv.RecoveredAmount += rec;
                    remainingToDeduct -= rec;
                    if (adv.RecoveredAmount >= adv.Amount)
                    {
                        adv.Status = AdvanceStatus.Adjusted;
                        adv.AdjustedInMonth = dto.PaymentMonth;
                        adv.AdjustedInYear = dto.PaymentYear;
                    }
                }
            }

            // Auto-post Day Book & P&L expense voucher
            if (salaryCategory != null && net > 0)
            {
                var voucher = new ExpenseVoucher
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = teacher.BranchId,
                    ExpenseCategoryId = salaryCategory.Id,
                    Title = $"Salary Disbursal - {teacher.FullName} ({bulkMonthLabel})",
                    Amount = net,
                    PaymentMode = mode switch
                    {
                        SalaryPaymentMode.Cash => ExpensePaymentMode.Cash,
                        SalaryPaymentMode.BankTransfer => ExpensePaymentMode.BankTransfer,
                        SalaryPaymentMode.UPI => ExpensePaymentMode.UPI,
                        SalaryPaymentMode.Cheque => ExpensePaymentMode.Cheque,
                        _ => ExpensePaymentMode.BankTransfer
                    },
                    VendorName = teacher.FullName,
                    BillInvoiceNo = payment.ReceiptNumber,
                    Description = $"Bulk payroll: Gross ₹{payment.GrossAmount}, Deductions ₹{payment.Deductions}, Advance ₹{payment.AdvanceAdjusted}, Net Paid ₹{payment.NetPaid}. TxnRef: {payment.TransactionRef ?? "N/A"}",
                    ExpenseDate = payment.PaymentDate,
                    CreatedByUserId = _currentUser.UserId,
                    CreatedAt = now
                };
                _db.ExpenseVouchers.Add(voucher);
            }

            successCount++;
        }

        await _db.SaveChangesAsync();

        if (payrollPolicy?.AutoSendWhatsAppPayslip == true && createdPayments.Count > 0)
        {
            string slipMonthName = new DateTime(dto.PaymentYear, dto.PaymentMonth, 1).ToString("MMMM");
            foreach (var (p, t) in createdPayments)
            {
                var phone = !string.IsNullOrWhiteSpace(t.WhatsAppPhone) ? t.WhatsAppPhone : t.PhoneNumber;
                if (string.IsNullOrWhiteSpace(phone)) continue;
                try
                {
                    await whatsApp.SendTeacherSalarySlipAsync(_currentUser.TenantId, phone, t.FullName, slipMonthName, dto.PaymentYear, p.NetPaid, p.ReceiptNumber);
                }
                catch { }
            }
        }

        return Ok(new
        {
            successCount,
            skippedCount,
            message = $"Successfully recorded salary payment for {successCount} staff member(s). {skippedCount} skipped."
        });
    }

    [HttpGet("{id}/salary-payments")]
    public async Task<ActionResult<IEnumerable<TeacherSalaryPaymentDto>>> GetSalaryPayments(Guid id)
    {
        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound();

        var canManage = await CanManageStaffAsync();
        bool isSelf = (teacher.UserId.HasValue && teacher.UserId.Value == _currentUser.UserId) ||
                      (teacher.FullName != null && string.Equals(teacher.FullName?.Trim(), _currentUser.Username?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (!canManage && !isSelf) return Forbid();

        var entities = await _db.TeacherSalaryPayments.AsNoTracking()
            .Where(p => p.TeacherId == id)
            .OrderByDescending(p => p.PaymentYear).ThenByDescending(p => p.PaymentMonth)
            .ToListAsync();
        var list = entities.Select(p => MapSalaryPaymentDto(p, teacher.FullName, teacher.EmployeeCode)).ToList();

        return Ok(list);
    }

    [HttpPost("salary-payments")]
    public async Task<ActionResult<TeacherSalaryPaymentDto>> RecordSalaryPayment([FromBody] CreateSalaryPaymentDto dto, [FromServices] IWhatsAppService whatsApp)
    {
        var teacher = await _db.Teachers
            .Include(t => t.Salaries)
            .FirstOrDefaultAsync(t => t.Id == dto.TeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var isFnFSettled = await _db.TeacherFnFSettlements.AsNoTracking()
            .AnyAsync(s => s.TeacherId == dto.TeacherId && s.Status == "Settled");
        if (isFnFSettled)
            return BadRequest(new { message = $"Cannot record salary: {teacher.FullName} has already completed Full & Final Settlement (FNF) and is offboarded." });

        var alreadyPaid = await _db.TeacherSalaryPayments.AnyAsync(p =>
            p.TeacherId == dto.TeacherId && p.PaymentMonth == dto.PaymentMonth && p.PaymentYear == dto.PaymentYear);
        if (alreadyPaid) return BadRequest(new { message = $"Salary for {dto.PaymentMonth}/{dto.PaymentYear} already recorded." });

        // Institutional Payroll Rule: Cannot record regular salary for ongoing month before month-end
        var lastDayOfTargetMonth = DateTime.DaysInMonth(dto.PaymentYear, dto.PaymentMonth);
        TimeZoneInfo istZone;
        try { istZone = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { istZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"); }
        var istToday = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istZone).Date;
        var monthEndDate = new DateTime(dto.PaymentYear, dto.PaymentMonth, lastDayOfTargetMonth);

        if (istToday < monthEndDate && !dto.AllowEarlyDisbursal)
        {
            var mName = new DateTime(dto.PaymentYear, dto.PaymentMonth, 1).ToString("MMMM yyyy");
            return BadRequest(new { 
                message = $"Cannot record salary: {mName} is currently in progress (Day {istToday.Day} of {lastDayOfTargetMonth}). Full-month attendance is incomplete. Regular monthly salary can only be processed on or after the last day of the month ({monthEndDate:dd MMM yyyy})." 
            });
        }

        // Check if payroll month is locked
        var isMonthLocked = await _db.TeacherPayrollMonthLocks.AsNoTracking()
            .AnyAsync(l => l.TenantId == _currentUser.TenantId && l.Month == dto.PaymentMonth && l.Year == dto.PaymentYear && l.IsLocked);
        if (isMonthLocked)
        {
            return BadRequest(new { message = $"Cannot record salary: Payroll for {dto.PaymentMonth:D2}/{dto.PaymentYear} is locked. Please unlock the month in Payroll Settings." });
        }

        if (!Enum.TryParse<SalaryPaymentMode>(dto.PaymentMode, true, out var mode))
            mode = SalaryPaymentMode.Cash;

        var now = DateTime.UtcNow;
        var pv = await CalculateTeacherPayrollPreviewInternalAsync(teacher, dto.PaymentMonth, dto.PaymentYear);

        if (dto.GrossAmount <= 0 && pv.GrossSalary <= 0)
            return BadRequest(new { message = $"Cannot record salary: Salary structure is not configured for {teacher.FullName} (Gross amount is ₹0). Please configure salary structure first." });

        var payment = new TeacherSalaryPayment
        {
            TenantId = _currentUser.TenantId,
            BranchId = teacher.BranchId ?? _currentUser.BranchId,
            TeacherId = dto.TeacherId,
            PaymentMonth = dto.PaymentMonth,
            PaymentYear = dto.PaymentYear,
            PaymentDate = dto.PaymentDate,
            GrossAmount = dto.GrossAmount,
            Deductions = dto.Deductions,
            AdvanceAdjusted = dto.AdvanceAdjusted,
            NetPaid = dto.NetPaid,
            PaymentMode = mode,
            TransactionRef = dto.TransactionRef,
            ReceiptNumber = $"TSAL-{dto.PaymentYear}{dto.PaymentMonth:D2}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}",
            PresentDays = dto.PresentDays,
            AbsentDays = dto.AbsentDays,
            Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? BuildPayrollRemarks(pv) : dto.Remarks,
            ArrearsAmount = dto.ArrearsAmount > 0 ? dto.ArrearsAmount : (pv.ArrearsAmount > 0 ? pv.ArrearsAmount : null),
            ArrearsRemarks = !string.IsNullOrWhiteSpace(dto.ArrearsRemarks) ? dto.ArrearsRemarks.Trim() : pv.ArrearsRemarks,
            CreatedAt = now
        };
        ApplyPayslipSnapshot(payment, pv);

        _db.TeacherSalaryPayments.Add(payment);

        // Incremental advance recovery (handles EMI / partial repayment cleanly)
        if (dto.AdvanceAdjusted > 0)
        {
            decimal remainingToDeduct = dto.AdvanceAdjusted;
            var advances = await _db.TeacherSalaryAdvances
                .Where(a => a.TeacherId == dto.TeacherId && a.Status == AdvanceStatus.Approved)
                .OrderBy(a => a.RequestDate)
                .ToListAsync();

            foreach (var adv in advances)
            {
                if (remainingToDeduct <= 0) break;
                decimal unpaid = Math.Max(0m, adv.Amount - adv.RecoveredAmount);
                decimal rec = Math.Min(unpaid, remainingToDeduct);
                adv.RecoveredAmount += rec;
                remainingToDeduct -= rec;
                if (adv.RecoveredAmount >= adv.Amount)
                {
                    adv.Status = AdvanceStatus.Adjusted;
                    adv.AdjustedInMonth = dto.PaymentMonth;
                    adv.AdjustedInYear = dto.PaymentYear;
                }
            }
        }

        // Auto-post Day Book & Financial expense voucher
        var payrollPolicy = await _db.LeaveAndAttendancePolicies.AsNoTracking().FirstOrDefaultAsync(p => p.TenantId == _currentUser.TenantId);
        if ((payrollPolicy == null || payrollPolicy.AutoPostPayrollToDayBook) && dto.NetPaid > 0)
        {
            var salaryCategory = await _db.ExpenseCategories
                .FirstOrDefaultAsync(c => c.TenantId == _currentUser.TenantId && (c.Code == "SALARY" || c.Name.Contains("Salary")));
            if (salaryCategory == null)
            {
                salaryCategory = new ExpenseCategory
                {
                    TenantId = _currentUser.TenantId,
                    Name = "Staff Salaries",
                    Code = "SALARY",
                    Description = "Automated payroll disbursals linked from HRMS",
                    SortOrder = 1,
                    IsActive = true
                };
                _db.ExpenseCategories.Add(salaryCategory);
                await _db.SaveChangesAsync();
            }

            string monthLabel = new DateTime(dto.PaymentYear, dto.PaymentMonth, 1).ToString("MMMM yyyy");
            var voucher = new ExpenseVoucher
            {
                TenantId = _currentUser.TenantId,
                BranchId = teacher.BranchId,
                ExpenseCategoryId = salaryCategory.Id,
                Title = $"Salary Disbursal - {teacher.FullName} ({monthLabel})",
                Amount = dto.NetPaid,
                PaymentMode = mode switch
                {
                    SalaryPaymentMode.Cash => ExpensePaymentMode.Cash,
                    SalaryPaymentMode.BankTransfer => ExpensePaymentMode.BankTransfer,
                    SalaryPaymentMode.UPI => ExpensePaymentMode.UPI,
                    SalaryPaymentMode.Cheque => ExpensePaymentMode.Cheque,
                    _ => ExpensePaymentMode.BankTransfer
                },
                VendorName = teacher.FullName,
                BillInvoiceNo = payment.ReceiptNumber,
                Description = $"Monthly payroll for {monthLabel}. Gross: ₹{payment.GrossAmount}, Deductions: ₹{payment.Deductions}, Advance: ₹{payment.AdvanceAdjusted}, Net Paid: ₹{payment.NetPaid}. TxnRef: {payment.TransactionRef ?? "N/A"}",
                ExpenseDate = payment.PaymentDate,
                CreatedByUserId = _currentUser.UserId,
                CreatedAt = now
            };
            _db.ExpenseVouchers.Add(voucher);
        }

        await _db.SaveChangesAsync();

        if (payrollPolicy?.AutoSendWhatsAppPayslip == true)
        {
            var phone = !string.IsNullOrWhiteSpace(teacher.WhatsAppPhone) ? teacher.WhatsAppPhone : teacher.PhoneNumber;
            if (!string.IsNullOrWhiteSpace(phone))
            {
                try
                {
                    var slipMonthName = new DateTime(payment.PaymentYear, payment.PaymentMonth, 1).ToString("MMMM");
                    await whatsApp.SendTeacherSalarySlipAsync(_currentUser.TenantId, phone, teacher.FullName, slipMonthName, payment.PaymentYear, payment.NetPaid, payment.ReceiptNumber);
                }
                catch { }
            }
        }

        return Ok(MapSalaryPaymentDto(payment, teacher.FullName, teacher.EmployeeCode));
    }

    [HttpDelete("salary-payments/{paymentId}")]
    public async Task<IActionResult> DeleteSalaryPayment(Guid paymentId)
    {
        var tenantId = _currentUser.TenantId;
        var payment = await _db.TeacherSalaryPayments.FirstOrDefaultAsync(p => p.Id == paymentId && p.TenantId == tenantId);
        if (payment == null) return NotFound(new { message = "Payment not found." });

        // If advances were adjusted in this payment, restore them
        if (payment.AdvanceAdjusted > 0)
        {
            var advances = await _db.TeacherSalaryAdvances
                .Where(a => a.TeacherId == payment.TeacherId)
                .OrderByDescending(a => a.RequestDate)
                .ToListAsync();

            decimal toRollback = payment.AdvanceAdjusted;
            foreach (var adv in advances)
            {
                if (toRollback <= 0) break;
                decimal canRollback = Math.Min(adv.RecoveredAmount, toRollback);
                adv.RecoveredAmount -= canRollback;
                toRollback -= canRollback;
                if (adv.RecoveredAmount < adv.Amount && adv.Status == AdvanceStatus.Adjusted)
                {
                    adv.Status = AdvanceStatus.Approved;
                    adv.AdjustedInMonth = null;
                    adv.AdjustedInYear = null;
                }
            }
        }

        // Remove corresponding Day Book / Financial expense vouchers
        var linkedVouchers = await _db.ExpenseVouchers
            .Where(v => v.TenantId == tenantId && v.BillInvoiceNo == payment.ReceiptNumber)
            .ToListAsync();
        if (linkedVouchers.Count > 0)
        {
            _db.ExpenseVouchers.RemoveRange(linkedVouchers);
        }

        _db.TeacherSalaryPayments.Remove(payment);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Salary payment deleted successfully." });
    }

    /// <summary>
    /// Dispatches Monthly Salary Slip details to Teacher's WhatsApp number.
    /// </summary>
    [HttpPost("salary-payments/{paymentId}/send-whatsapp")]
    public async Task<ActionResult<object>> SendSalarySlipWhatsApp(Guid paymentId, [FromServices] IWhatsAppService whatsApp)
    {
        var payment = await _db.TeacherSalaryPayments
            .Include(p => p.Teacher)
            .FirstOrDefaultAsync(p => p.Id == paymentId);

        if (payment == null) return NotFound(new { message = "Salary payment voucher not found." });

        var phone = !string.IsNullOrWhiteSpace(payment.Teacher?.WhatsAppPhone) 
            ? payment.Teacher.WhatsAppPhone 
            : payment.Teacher?.PhoneNumber;

        if (string.IsNullOrWhiteSpace(phone))
        {
            return BadRequest(new { message = "Teacher has no valid WhatsApp or Mobile phone number recorded." });
        }

        var monthName = new DateTime(payment.PaymentYear, payment.PaymentMonth, 1).ToString("MMMM");
        var success = await whatsApp.SendTeacherSalarySlipAsync(
            _currentUser.TenantId,
            phone,
            payment.Teacher!.FullName,
            monthName,
            payment.PaymentYear,
            payment.NetPaid,
            payment.ReceiptNumber
        );

        return Ok(new { success, message = success ? "Salary slip advice sent to Teacher on WhatsApp!" : "Failed to send WhatsApp message." });
    }

    // ─── Salary Advances ──────────────────────────────────────

    [HttpGet("{id}/advances")]
    public async Task<ActionResult<IEnumerable<TeacherSalaryAdvanceDto>>> GetAdvances(Guid id)
    {
        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound();

        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageSubModuleAsync(user, "/teachers/advances", MenuPermissionOperation.View, MenuPermissionOperation.Create, MenuPermissionOperation.Edit);
        if (!isAdminOrHR && user != null)
        {
            var isSelf = teacher.UserId == user.Id ||
                         (user.Email != null && string.Equals(teacher.Email, user.Email, StringComparison.OrdinalIgnoreCase)) ||
                         (user.FullName != null && string.Equals(teacher.FullName?.Trim(), user.FullName.Trim(), StringComparison.OrdinalIgnoreCase));
            if (!isSelf)
            {
                return Forbid();
            }
        }

        var list = await _db.TeacherSalaryAdvances.AsNoTracking()
            .Include(a => a.Branch)
            .Where(a => a.TeacherId == id)
            .OrderByDescending(a => a.RequestDate)
            .Select(a => new TeacherSalaryAdvanceDto(
                a.Id, a.TeacherId, teacher.FullName, teacher.EmployeeCode,
                a.Amount, a.RequestDate, a.ApprovedDate, a.Reason,
                a.Status.ToString(), a.AdjustedInMonth, a.AdjustedInYear,
                a.MonthlyInstallment, a.RecoveredAmount, a.InstallmentTenureMonths,
                Math.Max(0m, a.Amount - a.RecoveredAmount),
                a.BranchId, a.Branch != null ? a.Branch.Name : null))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("all-advances")]
    public async Task<ActionResult<IEnumerable<TeacherSalaryAdvanceDto>>> GetAllAdvances(
        [FromQuery] string? status = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] int? month = null,
        [FromQuery] int? year = null)
    {
        var tenantId = _currentUser.TenantId;
        var query = _db.TeacherSalaryAdvances.AsNoTracking()
            .Include(a => a.Teacher)
            .Include(a => a.Branch)
            .Where(a => a.TenantId == tenantId);

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<AdvanceStatus>(status, true, out var st))
        {
            query = query.Where(a => a.Status == st);
        }
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(a => a.BranchId == branchId.Value || (a.Teacher != null && a.Teacher.BranchId == branchId.Value));
        }
        if (month.HasValue && month.Value > 0)
        {
            query = query.Where(a => a.RequestDate.Month == month.Value || a.AdjustedInMonth == month.Value);
        }
        if (year.HasValue && year.Value > 0)
        {
            query = query.Where(a => a.RequestDate.Year == year.Value || a.AdjustedInYear == year.Value);
        }

        var list = await query
            .OrderByDescending(a => a.RequestDate)
            .Select(a => new TeacherSalaryAdvanceDto(
                a.Id, a.TeacherId, a.Teacher != null ? a.Teacher.FullName : "Unknown",
                a.Teacher != null ? a.Teacher.EmployeeCode : "—",
                a.Amount, a.RequestDate, a.ApprovedDate, a.Reason,
                a.Status.ToString(), a.AdjustedInMonth, a.AdjustedInYear,
                a.MonthlyInstallment, a.RecoveredAmount, a.InstallmentTenureMonths,
                Math.Max(0m, a.Amount - a.RecoveredAmount),
                a.BranchId, a.Branch != null ? a.Branch.Name : null))
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost("advances")]
    public async Task<ActionResult<TeacherSalaryAdvanceDto>> RequestAdvance([FromBody] CreateAdvanceDto dto)
    {
        var teacher = await _db.Teachers.FindAsync(dto.TeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        decimal monthly = dto.MonthlyInstallment > 0
            ? dto.MonthlyInstallment
            : (dto.InstallmentTenureMonths > 0 ? Math.Round(dto.Amount / dto.InstallmentTenureMonths, 2) : dto.Amount);

        var advance = new TeacherSalaryAdvance
        {
            TenantId = _currentUser.TenantId,
            BranchId = dto.BranchId ?? teacher.BranchId,
            TeacherId = dto.TeacherId,
            Amount = dto.Amount,
            MonthlyInstallment = monthly,
            InstallmentTenureMonths = dto.InstallmentTenureMonths > 0 ? dto.InstallmentTenureMonths : 1,
            RecoveredAmount = 0m,
            Reason = dto.Reason?.Trim(),
            Status = AdvanceStatus.Pending,
            RequestDate = DateTime.UtcNow,
            CreatedAt = DateTime.UtcNow
        };

        _db.TeacherSalaryAdvances.Add(advance);
        await _db.SaveChangesAsync();

        return Ok(new TeacherSalaryAdvanceDto(
            advance.Id, advance.TeacherId, teacher.FullName, teacher.EmployeeCode,
            advance.Amount, advance.RequestDate, advance.ApprovedDate, advance.Reason,
            advance.Status.ToString(), advance.AdjustedInMonth, advance.AdjustedInYear,
            advance.MonthlyInstallment, advance.RecoveredAmount, advance.InstallmentTenureMonths,
            Math.Max(0m, advance.Amount - advance.RecoveredAmount),
            advance.BranchId, null));
    }

    [HttpPut("advances/{advanceId}/approve")]
    public async Task<IActionResult> ApproveAdvance(Guid advanceId, [FromBody] ApproveAdvanceDto dto)
    {
        var advance = await _db.TeacherSalaryAdvances.FindAsync(advanceId);
        if (advance == null) return NotFound();

        advance.Status = dto.Approve ? AdvanceStatus.Approved : AdvanceStatus.Rejected;
        advance.ApprovedDate = dto.Approve ? DateTime.UtcNow : null;
        if (dto.Approve)
        {
            advance.AdjustedInMonth = dto.AdjustedInMonth;
            advance.AdjustedInYear = dto.AdjustedInYear;
            if (dto.MonthlyInstallment.HasValue && dto.MonthlyInstallment.Value > 0)
            {
                advance.MonthlyInstallment = dto.MonthlyInstallment.Value;
            }
            if (dto.InstallmentTenureMonths.HasValue && dto.InstallmentTenureMonths.Value > 0)
            {
                advance.InstallmentTenureMonths = dto.InstallmentTenureMonths.Value;
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = dto.Approve ? "Advance approved." : "Advance rejected.", status = advance.Status.ToString() });
    }

    // ─── Leave Management ─────────────────────────────────────

    [HttpGet("my-profile")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult> GetMyTeacherProfile()
    {
        var tenantId = _currentUser.TenantId;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user == null) return NotFound();

        var teacher = await _db.Teachers.AsNoTracking()
            .FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                t.UserId == user.Id || 
                (user.Email != null && t.Email == user.Email) ||
                (user.FullName != null && t.FullName == user.FullName)));

        if (teacher == null) return Ok(new { isLinked = false });

        return Ok(new
        {
            isLinked = true,
            id = teacher.Id,
            fullName = teacher.FullName,
            employeeCode = teacher.EmployeeCode,
            department = teacher.Department,
            designation = teacher.Designation,
            phoneNumber = teacher.PhoneNumber,
            email = teacher.Email
        });
    }

    [HttpGet("all-leaves")]
    public async Task<ActionResult<IEnumerable<TeacherLeaveDto>>> GetAllLeaves(
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        [FromQuery] Guid? teacherId = null,
        [FromQuery] int? month = null,
        [FromQuery] int? year = null)
    {
        var tenantId = _currentUser.TenantId;
        var user = await GetCurrentUserWithRoleAsync();
        
        var isAdminOrHR = await CanManageSubModuleAsync(user, "/teachers/leaves", MenuPermissionOperation.View, MenuPermissionOperation.Edit, MenuPermissionOperation.Delete);
        Teacher? linkedTeacher = null;
        if (user != null)
        {
            linkedTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                t.UserId == user.Id || 
                (user.Email != null && t.Email == user.Email) ||
                (user.FullName != null && t.FullName == user.FullName)));
        }

        var q = _db.TeacherLeaves.AsNoTracking()
            .Include(l => l.Teacher)
            .Where(l => l.TenantId == tenantId && l.Teacher != null && l.Teacher.IsActive);

        // If user is not SuperAdmin/InstituteAdmin/HR, restrict to their own leaves!
        if (!isAdminOrHR && linkedTeacher != null)
        {
            q = q.Where(l => l.TeacherId == linkedTeacher.Id);
        }
        else if (teacherId.HasValue)
        {
            q = q.Where(l => l.TeacherId == teacherId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status) && status != "All" && Enum.TryParse<LeaveStatus>(status, true, out var leaveStatus))
        {
            q = q.Where(l => l.Status == leaveStatus);
        }

        if (month.HasValue && month.Value >= 1 && month.Value <= 12)
        {
            q = q.Where(l => l.FromDate.Month == month.Value || l.ToDate.Month == month.Value);
        }

        if (year.HasValue && year.Value > 2000)
        {
            q = q.Where(l => l.FromDate.Year == year.Value || l.ToDate.Year == year.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(l => (l.Teacher != null && l.Teacher.FullName.ToLower().Contains(s)) ||
                             (l.Teacher != null && l.Teacher.EmployeeCode.ToLower().Contains(s)) ||
                             (l.Reason != null && l.Reason.ToLower().Contains(s)));
        }

        var list = await q.OrderByDescending(l => l.CreatedAt)
            .Select(l => new TeacherLeaveDto(
                l.Id, l.TeacherId,
                l.Teacher != null ? l.Teacher.FullName : "Unknown",
                l.Teacher != null ? l.Teacher.EmployeeCode : "",
                l.LeaveType.ToString(), l.FromDate, l.ToDate,
                l.DeductibleDays > 0 ? (int)l.DeductibleDays : (int)(l.ToDate - l.FromDate).TotalDays + 1,
                l.Reason, l.Status.ToString(),
                l.ApprovedBy, l.ApprovedAt, l.RejectionReason, l.CreatedAt,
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
                l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)((int)(l.ToDate - l.FromDate).TotalDays + 1)))
            .ToListAsync();

        return Ok(list);
    }

    // Returns the class-teacher section assigned to the currently logged-in teacher
    [HttpGet("my-class-section")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult> GetMyClassSection()
    {
        var tenantId = _currentUser.TenantId;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        if (user == null) return Ok(new { 
            isClassTeacher = false,
            assignedClasses = new List<object>(),
            assignedBatches = new List<object>(),
            assignedSubjects = new List<string>()
        });

        var linkedTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t =>
            t.TenantId == tenantId && (t.UserId == user.Id || (user.Email != null && t.Email == user.Email) || (user.FullName != null && t.FullName == user.FullName)));
        if (linkedTeacher == null) return Ok(new { 
            isClassTeacher = false,
            assignedClasses = new List<object>(),
            assignedBatches = new List<object>(),
            assignedSubjects = new List<string>()
        });

        var section = await _db.SchoolSections
            .AsNoTracking()
            .Include(s => s.Class)
            .Where(s => s.ClassTeacherId == linkedTeacher.Id && s.IsActive && s.TenantId == tenantId)
            .FirstOrDefaultAsync();

        var assignments = await _db.TeacherBatchAssignments
            .AsNoTracking()
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Include(a => a.Batch)
            .Where(a => a.TeacherId == linkedTeacher.Id && a.IsActive && a.TenantId == tenantId)
            .ToListAsync();

        var assignedClasses = assignments
            .Where(a => a.ClassId.HasValue && a.Class != null)
            .Select(a => new
            {
                classId = a.ClassId!.Value,
                className = a.Class!.Name,
                sectionId = a.SectionId,
                sectionName = a.Section != null ? a.Section.Name : ""
            })
            .Distinct()
            .ToList();

        if (section != null && !assignedClasses.Any(c => c.classId == section.ClassId && c.sectionId == section.Id))
        {
            assignedClasses.Insert(0, new
            {
                classId = section.ClassId,
                className = section.Class?.Name ?? "",
                sectionId = (Guid?)section.Id,
                sectionName = section.Name
            });
        }

        var assignedBatches = assignments
            .Where(a => a.BatchId.HasValue && a.Batch != null)
            .Select(a => new
            {
                batchId = a.BatchId!.Value,
                batchName = a.Batch!.Name
            })
            .Distinct()
            .ToList();

        var assignedSubjects = assignments
            .Where(a => !string.IsNullOrWhiteSpace(a.Subject))
            .Select(a => a.Subject.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var rawAssignments = assignments
            .Select(a => new
            {
                classId = a.ClassId,
                className = a.Class != null ? a.Class.Name : null,
                sectionId = a.SectionId,
                sectionName = a.Section != null ? a.Section.Name : null,
                batchId = a.BatchId,
                batchName = a.Batch != null ? a.Batch.Name : null,
                subject = a.Subject
            })
            .ToList();

        return Ok(new
        {
            isClassTeacher = section != null,
            teacherId = linkedTeacher.Id,
            classId = section?.ClassId,
            className = section?.Class?.Name,
            sectionId = section?.Id,
            sectionName = section?.Name,
            assignedClasses,
            assignedBatches,
            assignedSubjects,
            rawAssignments
        });
    }

    [HttpGet("leaves/stats")]
    public async Task<ActionResult> GetLeaveStats()
    {
        var tenantId = _currentUser.TenantId;
        var today = DateTime.Today;
        var startOfMonth = new DateTime(today.Year, today.Month, 1);
        var startOfYear = new DateTime(today.Year, 1, 1);

        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageSubModuleAsync(user, "/teachers/leaves", MenuPermissionOperation.View, MenuPermissionOperation.Edit, MenuPermissionOperation.Delete);
        Teacher? linkedTeacher = null;
        if (user != null)
        {
            linkedTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                t.UserId == user.Id || 
                (user.Email != null && t.Email == user.Email) ||
                (user.FullName != null && t.FullName == user.FullName)));
        }

        var q = _db.TeacherLeaves.AsNoTracking()
            .Include(l => l.Teacher)
            .Where(l => l.TenantId == tenantId && l.Teacher != null && l.Teacher.IsActive);
        if (!isAdminOrHR && linkedTeacher != null)
        {
            q = q.Where(l => l.TeacherId == linkedTeacher.Id);
        }

        var pending = await q.CountAsync(l => l.Status == LeaveStatus.Pending);
        var approvedThisMonth = await q.CountAsync(l => (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) && l.FromDate >= startOfMonth);
        var totalThisYear = await q.CountAsync(l => l.FromDate >= startOfYear);

        var onLeaveToday = await _db.TeacherLeaves.AsNoTracking()
            .Include(l => l.Teacher)
            .Where(l => l.TenantId == tenantId && 
                        l.Teacher != null && l.Teacher.IsActive &&
                        (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) &&
                        l.FromDate.Date <= today && l.ToDate.Date >= today &&
                        !(l.IsCancellationApproved == true && l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
                          today >= l.CancellationFromDate.Value.Date && today <= l.CancellationToDate.Value.Date))
            .CountAsync();

        return Ok(new
        {
            pending,
            approvedThisMonth,
            onLeaveToday,
            totalThisYear,
            isTeacher = linkedTeacher != null,
            teacherName = linkedTeacher?.FullName,
            teacherId = linkedTeacher?.Id,
            employeeCode = linkedTeacher?.EmployeeCode
        });
    }

    [HttpGet("{id}/leaves")]
    public async Task<ActionResult<IEnumerable<TeacherLeaveDto>>> GetLeaves(
        Guid id, [FromQuery] string? status = null)
    {
        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound();

        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageSubModuleAsync(user, "/teachers/leaves", MenuPermissionOperation.View, MenuPermissionOperation.Edit, MenuPermissionOperation.Delete);
        if (!isAdminOrHR && user != null)
        {
            var isSelf = teacher.UserId == user.Id ||
                         (user.Email != null && string.Equals(teacher.Email, user.Email, StringComparison.OrdinalIgnoreCase)) ||
                         (user.FullName != null && string.Equals(teacher.FullName?.Trim(), user.FullName.Trim(), StringComparison.OrdinalIgnoreCase));
            if (!isSelf)
            {
                return Forbid();
            }
        }

        var q = _db.TeacherLeaves.AsNoTracking().Where(l => l.TeacherId == id);

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<LeaveStatus>(status, true, out var leaveStatus))
            q = q.Where(l => l.Status == leaveStatus);

        var list = await q.OrderByDescending(l => l.FromDate)
            .Select(l => new TeacherLeaveDto(
                l.Id, l.TeacherId, teacher.FullName, teacher.EmployeeCode,
                l.LeaveType.ToString(), l.FromDate, l.ToDate,
                l.DeductibleDays > 0 ? (int)l.DeductibleDays : (int)(l.ToDate - l.FromDate).TotalDays + 1,
                l.Reason, l.Status.ToString(),
                l.ApprovedBy, l.ApprovedAt, l.RejectionReason, l.CreatedAt,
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
                l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)((int)(l.ToDate - l.FromDate).TotalDays + 1)))
            .ToListAsync();

        return Ok(list);
    }

    private async Task<(decimal deductibleDays, int calendarDays, int holidayDays, int sundayDays, List<string> holidayNames)> 
        CalculateLeaveDaysAsync(Guid tenantId, DateTime fromDate, DateTime toDate, LeaveAndAttendancePolicySettings policy)
    {
        var from = fromDate.Date;
        var to = toDate.Date;
        int totalDays = (int)(to - from).TotalDays + 1;
        if (totalDays <= 0) return (0, 0, 0, 0, new List<string>());

        var holidays = await _db.Holidays.AsNoTracking()
            .Where(h => h.TenantId == tenantId && h.IsActive && h.StartDate.Date <= to && h.EndDate.Date >= from)
            .ToListAsync();

        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync(tenantId);
        int holidayCount = 0;
        int sundayCount = 0;
        var holidayNames = new List<string>();

        for (var cur = from; cur <= to; cur = cur.AddDays(1))
        {
            bool isWeeklyOff = WeeklyOffHelper.IsWeeklyOff(cur, weeklyOffPattern);
            var matchedHoliday = holidays.FirstOrDefault(h => h.StartDate.Date <= cur && h.EndDate.Date >= cur);

            if (isWeeklyOff && policy.ExcludeSundaysFromLeaveCount)
            {
                sundayCount++;
            }
            else if (matchedHoliday != null && policy.ExcludeHolidaysFromLeaveCount)
            {
                holidayCount++;
                string item = $"{cur:dd-MMM} ({matchedHoliday.Title})";
                if (!holidayNames.Contains(item)) holidayNames.Add(item);
            }
        }

        decimal deductible = totalDays;
        if (policy.ExcludeSundaysFromLeaveCount) deductible -= sundayCount;
        if (policy.ExcludeHolidaysFromLeaveCount) deductible -= holidayCount;
        if (deductible < 0) deductible = 0;

        return (deductible, totalDays, holidayCount, sundayCount, holidayNames);
    }

    [HttpPost("leaves")]
    public async Task<ActionResult<TeacherLeaveDto>> ApplyLeave([FromBody] ApplyLeaveDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        
        Guid targetTeacherId = dto.TeacherId;
        var canApplyForOthers = await _menuPermissions.HasPermissionAsync("/teachers/leaves", MenuPermissionOperation.Edit);
        if (user != null && !canApplyForOthers)
        {
            var linked = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && (t.UserId == user.Id || (user.Email != null && t.Email == user.Email)));
            if (linked != null) targetTeacherId = linked.Id;
        }

        var teacher = await _db.Teachers.FindAsync(targetTeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        if (!Enum.TryParse<LeaveType>(dto.LeaveType, true, out var leaveType))
            return BadRequest(new { message = "Invalid leave type." });

        if (dto.ToDate < dto.FromDate)
            return BadRequest(new { message = "ToDate must be after FromDate." });

        var from = dto.FromDate.Date;
        var to = dto.ToDate.Date;

        // Restriction 1: Cannot apply for leave prior to date of joining
        if (from < teacher.JoiningDate.Date)
        {
            return BadRequest(new { 
                message = $"Cannot apply for leave before Date of Joining ({teacher.JoiningDate:dd-MMM-yyyy}). The selected start date ({from:dd-MMM-yyyy}) is prior to employment." 
            });
        }

        // Restriction 2: Cannot apply for leave in a month where salary has already been paid / disbursed
        var isSalaryDisbursed = await _db.TeacherSalaryPayments.AsNoTracking().AnyAsync(p =>
            p.TeacherId == targetTeacherId &&
            ((p.PaymentMonth == from.Month && p.PaymentYear == from.Year) ||
             (p.PaymentMonth == to.Month && p.PaymentYear == to.Year)));

        if (isSalaryDisbursed)
        {
            return BadRequest(new { 
                message = $"Salary for {from:MMMM yyyy} has already been disbursed/processed. Retroactive leave cannot be applied for a month whose payroll accounts are already settled and closed." 
            });
        }

        // Restriction 3: Cannot apply for leave in a payroll month locked by administration
        var isMonthLocked = await _db.TeacherPayrollMonthLocks.AsNoTracking().AnyAsync(l =>
            l.TenantId == tenantId &&
            l.IsLocked &&
            ((l.Month == from.Month && l.Year == from.Year) ||
             (l.Month == to.Month && l.Year == to.Year)));

        if (isMonthLocked)
        {
            return BadRequest(new { 
                message = $"Payroll month {from:MMMM yyyy} has been locked by administration. Leaves cannot be applied for a locked payroll period." 
            });
        }

        // Restriction 4: Cannot apply for leave in a past elapsed calendar month
        var startOfCurrentMonth = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1);
        if (from < startOfCurrentMonth)
        {
            return BadRequest(new { 
                message = $"Cannot apply for leave in a past elapsed month ({from:MMMM yyyy}). The attendance register and accounts for {from:MMMM yyyy} are closed. For past attendance corrections, please submit an Attendance Regularization (उपस्थिति नियमितीकरण) request." 
            });
        }

        // Policy Settings Check
        var policy = await GetOrCreateLeavePolicyAsync(tenantId);

        // Restriction 5: Regular staff cannot submit arbitrarily old backdated leaves
        if (!canApplyForOthers && from < DateTime.UtcNow.Date.AddDays(-policy.MaxRegularizationDaysBackdated))
        {
            return BadRequest(new { 
                message = $"Leave cannot be applied for past dates older than {policy.MaxRegularizationDaysBackdated} days. For past attendance corrections, please submit an Attendance Regularization (उपस्थिति नियमितीकरण) request." 
            });
        }

        // Smart Holiday & Sunday Aware Duration Calculation
        var (deductibleDays, calendarDays, holidayDays, sundayDays, holidayNames) =
            await CalculateLeaveDaysAsync(tenantId, from, to, policy);

        // 1. Conflict Check: Overlapping leave applications
        var overlappingLeave = await _db.TeacherLeaves.AsNoTracking().FirstOrDefaultAsync(l =>
            l.TenantId == tenantId &&
            l.TeacherId == targetTeacherId &&
            l.Status != LeaveStatus.Rejected &&
            l.Status != LeaveStatus.Cancelled &&
            l.Status != LeaveStatus.OverriddenByPunch &&
            l.FromDate.Date <= to &&
            l.ToDate.Date >= from);

        if (overlappingLeave != null)
        {
            return Conflict(new { 
                message = $"Date Overlap Conflict: Aapki already ek {overlappingLeave.LeaveType} ({overlappingLeave.FromDate:dd-MMM-yyyy} se {overlappingLeave.ToDate:dd-MMM-yyyy}) active/approved hai. Kripya iske baad ki dates chunein ya purani leave ko cancel karein." 
            });
        }

        // 3. Conflict Check: Is teacher already marked 'Present' on any of these dates?
        var existingAttendances = await _db.TeacherAttendances
            .Where(a => a.TeacherId == targetTeacherId && a.AttendanceDate.Date >= from && a.AttendanceDate.Date <= to)
            .ToListAsync();

        var presentAtt = existingAttendances.FirstOrDefault(a => a.Status == TeacherAttendanceStatus.Present || a.Status == TeacherAttendanceStatus.Late);
        if (presentAtt != null && !policy.AllowFullDayLeaveIfMarkedPresent)
        {
            return Conflict(new { 
                message = $"Attendance is already recorded as Present on {presentAtt.AttendanceDate:dd-MMM-yyyy}. You cannot apply for a full-day leave on a day attendance was marked Present. If you left early, please apply for Half-Day Leave, or request Attendance Regularization if this attendance was marked in error." 
            });
        }

        // 4. Leave Balance Quota Check (Calculated on Net Working Days excluding holidays/Sundays)
        if (leaveType != LeaveType.UnpaidLeave)
        {
            var balances = await ComputeTeacherLeaveBalancesAsync(targetTeacherId, policy);
            var balanceItem = balances.Balances.FirstOrDefault(b => b.LeaveType.Equals(leaveType.ToString(), StringComparison.OrdinalIgnoreCase));
            if (balanceItem != null && deductibleDays > balanceItem.AvailableBalance)
            {
                return BadRequest(new { 
                    message = $"Insufficient {leaveType} balance. You currently have {balanceItem.AvailableBalance} days available (requested {deductibleDays} working days, {holidayDays} holiday(s) and {sundayDays} weekly off(s) excluded). Please adjust the dates or apply as Unpaid Leave (LWP)." 
                });
            }
        }

        var leave = new TeacherLeave
        {
            TenantId = tenantId,
            TeacherId = targetTeacherId,
            LeaveType = leaveType,
            FromDate = from,
            ToDate = to,
            DeductibleDays = deductibleDays,
            Reason = dto.Reason?.Trim(),
            Status = LeaveStatus.Pending,
            CreatedAt = DateTime.UtcNow
        };

        _db.TeacherLeaves.Add(leave);
        await _db.SaveChangesAsync();

        return Ok(new TeacherLeaveDto(
            leave.Id, leave.TeacherId, teacher.FullName, teacher.EmployeeCode,
            leave.LeaveType.ToString(), leave.FromDate, leave.ToDate,
            leave.DeductibleDays > 0 ? (int)leave.DeductibleDays : leave.TotalDays,
            leave.Reason, leave.Status.ToString(),
            leave.ApprovedBy, leave.ApprovedAt, leave.RejectionReason, leave.CreatedAt,
            DeductibleDays: leave.DeductibleDays));
    }

    [HttpPut("leaves/{leaveId}/approve")]
    public async Task<IActionResult> ApproveLeave(Guid leaveId, [FromBody] ApproveLeaveDto dto, [FromServices] IWhatsAppService whatsApp)
    {
        var tenantId = _currentUser.TenantId;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);

        if (!await _menuPermissions.HasPermissionAsync("/teachers/leaves", MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        var leave = await _db.TeacherLeaves.FirstOrDefaultAsync(l => l.Id == leaveId && l.TenantId == tenantId);
        if (leave == null) return NotFound();

        // Security Check 2: Self-approval prevention!
        var linkedTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.UserId == _currentUser.UserId && t.TenantId == tenantId);
        if (linkedTeacher != null && linkedTeacher.Id == leave.TeacherId)
        {
            return BadRequest(new { message = "Self-approval is not permitted. Your leave request must be reviewed and approved by the School Administration / Principal / Director." });
        }

        var approverName = user?.FullName ?? user?.Username ?? "Staff";

        leave.Status = dto.Approve ? LeaveStatus.Approved : LeaveStatus.Rejected;
        leave.ApprovedBy = approverName;
        leave.ApprovedAt = DateTime.UtcNow;
        leave.RejectionReason = dto.Approve ? null : (string.IsNullOrWhiteSpace(dto.RejectionReason) ? "Not approved by administration" : dto.RejectionReason.Trim());

        // Attendance Linkage
        if (dto.Approve)
        {
            var from = leave.FromDate.Date;
            var to = leave.ToDate.Date;

            // Fetch declared active holidays in the range
            var holidaysInRange = await _db.Holidays.AsNoTracking()
                .Where(h => h.TenantId == tenantId && h.IsActive && h.StartDate.Date <= to && h.EndDate.Date >= from)
                .ToListAsync();

            var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync(tenantId);
            for (var cur = from; cur <= to; cur = cur.AddDays(1))
            {
                if (WeeklyOffHelper.IsWeeklyOff(cur, weeklyOffPattern)) continue;

                // Check if date is declared holiday - do NOT overwrite Holiday with Leave!
                bool isHoliday = holidaysInRange.Any(h => h.StartDate.Date <= cur && h.EndDate.Date >= cur);
                if (isHoliday) continue;

                var existingAtt = await _db.TeacherAttendances
                    .FirstOrDefaultAsync(a => a.TeacherId == leave.TeacherId && a.AttendanceDate.Date == cur);

                if (existingAtt != null)
                {
                    existingAtt.Status = TeacherAttendanceStatus.Leave;
                    existingAtt.Remarks = $"Sanctioned Leave ({leave.LeaveType}): {leave.Reason}";
                    existingAtt.CaptureSource = "LeaveApplication";
                }
                else
                {
                    var newAtt = new TeacherAttendance
                    {
                        TenantId = leave.TenantId,
                        TeacherId = leave.TeacherId,
                        AttendanceDate = cur,
                        Status = TeacherAttendanceStatus.Leave,
                        Remarks = $"Sanctioned Leave ({leave.LeaveType}): {leave.Reason}",
                        CaptureSource = "LeaveApplication",
                        MarkedBy = approverName,
                        CreatedAt = DateTime.UtcNow
                    };
                    _db.TeacherAttendances.Add(newAtt);
                }
            }
        }
        else
        {
            // Roll back attendance if rejected
            var from = leave.FromDate.Date;
            var to = leave.ToDate.Date;

            var markedAtts = await _db.TeacherAttendances
                .Where(a => a.TeacherId == leave.TeacherId &&
                            a.AttendanceDate.Date >= from && a.AttendanceDate.Date <= to &&
                            a.CaptureSource == "LeaveApplication")
                .ToListAsync();

            if (markedAtts.Count > 0)
            {
                _db.TeacherAttendances.RemoveRange(markedAtts);
            }
        }

        await _db.SaveChangesAsync();

        // Dispatch WhatsApp notification to Faculty / Teacher / HR
        try
        {
            var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == leave.TeacherId);
            var phone = teacher?.WhatsAppPhone ?? teacher?.PhoneNumber;
            if (!string.IsNullOrWhiteSpace(phone))
            {
                await whatsApp.SendTeacherLeaveDecisionAlertAsync(
                    leave.TenantId,
                    phone,
                    teacher?.FullName ?? "Faculty Member",
                    leave.LeaveType.ToString(),
                    leave.Status.ToString(),
                    leave.FromDate,
                    leave.ToDate,
                    leave.RejectionReason,
                    approverName);
            }
        }
        catch
        {
            // WhatsApp dispatch failure should not fail the approval transaction
        }

        return Ok(new { message = dto.Approve ? "Leave approved, attendance register synchronized, and WhatsApp alert sent." : "Leave rejected and WhatsApp alert sent.", status = leave.Status.ToString() });
    }

    [HttpDelete("leaves/{leaveId}")]
    public async Task<IActionResult> DeleteLeave(Guid leaveId)
    {
        var tenantId = _currentUser.TenantId;
        var leave = await _db.TeacherLeaves.AsNoTracking().FirstOrDefaultAsync(l => l.Id == leaveId && l.TenantId == tenantId);
        if (leave == null) return NotFound(new { message = "Leave record not found." });

        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);
        var canManageLeaves = await _menuPermissions.HasPermissionAsync("/teachers/leaves", MenuPermissionOperation.Delete);

        // Regular faculty can only delete their own PENDING requests
        if (!canManageLeaves && leave.Status != LeaveStatus.Pending)
        {
            return BadRequest(new { message = "Only pending leave applications can be cancelled." });
        }

        try
        {
            // If approved leave is deleted, clean up synced attendance directly
            if (leave.Status == LeaveStatus.Approved)
            {
                var from = leave.FromDate.Date;
                var to = leave.ToDate.Date;
                await _db.TeacherAttendances
                    .Where(a => a.TeacherId == leave.TeacherId &&
                                a.AttendanceDate >= from && a.AttendanceDate <= to &&
                                a.CaptureSource == "LeaveApplication")
                    .ExecuteDeleteAsync();
            }

            await _db.TeacherLeaves
                .Where(l => l.Id == leaveId && l.TenantId == tenantId)
                .ExecuteDeleteAsync();

            return Ok(new { message = "Leave application deleted successfully." });
        }
        catch (Exception ex)
        {
            var inner = ex.InnerException?.Message ?? ex.Message;
            return BadRequest(new { message = $"Failed to delete leave record: {inner}" });
        }
    }

    [HttpPost("leaves/{id}/request-cancellation")]
    public async Task<IActionResult> RequestLeaveCancellation(Guid id, [FromBody] RequestLeaveCancellationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var leave = await _db.TeacherLeaves.FirstOrDefaultAsync(l => l.Id == id && l.TenantId == tenantId);
        if (leave == null) return NotFound(new { message = "Leave application not found." });

        if (leave.Status != LeaveStatus.Approved && leave.Status != LeaveStatus.PartiallyCancelled)
        {
            return BadRequest(new { message = "Only approved leave applications can have cancellation requested. If your leave is still pending, you can cancel it directly." });
        }

        if (leave.IsCancellationRequested && leave.Status == LeaveStatus.CancellationRequested)
        {
            return BadRequest(new { message = "A cancellation request is already pending review for this leave application." });
        }

        if (dto.IsPartialCancellation)
        {
            if (!dto.CancelFromDate.HasValue || !dto.CancelToDate.HasValue)
                return BadRequest(new { message = "CancelFromDate and CancelToDate are required for partial cancellation." });

            var cFrom = dto.CancelFromDate.Value.Date;
            var cTo = dto.CancelToDate.Value.Date;
            if (cTo < cFrom)
                return BadRequest(new { message = "CancelToDate must be on or after CancelFromDate." });

            if (cFrom < leave.FromDate.Date || cTo > leave.ToDate.Date)
                return BadRequest(new { message = $"Cancellation dates must fall within the sanctioned leave period ({leave.FromDate:dd-MMM-yyyy} to {leave.ToDate:dd-MMM-yyyy})." });

            leave.IsPartialCancellation = true;
            leave.CancellationFromDate = cFrom;
            leave.CancellationToDate = cTo;
        }
        else
        {
            leave.IsPartialCancellation = false;
            leave.CancellationFromDate = leave.FromDate.Date;
            leave.CancellationToDate = leave.ToDate.Date;
        }

        leave.IsCancellationRequested = true;
        leave.Status = LeaveStatus.CancellationRequested;
        leave.CancellationReason = dto.Reason?.Trim() ?? "Requested by employee";
        leave.CancellationRequestedAt = DateTime.UtcNow;
        leave.IsCancellationApproved = null;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Leave cancellation request submitted successfully. Awaiting administrative review." });
    }

    [HttpPut("leaves/{id}/review-cancellation")]
    public async Task<IActionResult> ReviewLeaveCancellation(Guid id, [FromBody] ReviewLeaveCancellationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);

        if (!await _menuPermissions.HasPermissionAsync("/teachers/leaves", MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        var leave = await _db.TeacherLeaves.FirstOrDefaultAsync(l => l.Id == id && l.TenantId == tenantId);
        if (leave == null) return NotFound(new { message = "Leave application not found." });

        if (leave.Status != LeaveStatus.CancellationRequested && !leave.IsCancellationRequested)
        {
            return BadRequest(new { message = "This leave application does not have a pending cancellation request." });
        }

        // Self-approval prevention
        var linkedTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.UserId == _currentUser.UserId && t.TenantId == tenantId);
        if (linkedTeacher != null && linkedTeacher.Id == leave.TeacherId)
        {
            return BadRequest(new { message = "Self-approval is prohibited. Your leave cancellation request must be sanctioned by School Administration / Principal / Director." });
        }

        var reviewerName = user?.FullName ?? user?.Username ?? "Staff";
        leave.CancellationReviewedBy = reviewerName;
        leave.CancellationReviewedAt = DateTime.UtcNow;
        leave.CancellationReviewRemarks = dto.ReviewRemarks?.Trim();
        leave.IsCancellationApproved = dto.Approve;

        if (dto.Approve)
        {
            var cFrom = (leave.CancellationFromDate ?? leave.FromDate).Date;
            var cTo = (leave.CancellationToDate ?? leave.ToDate).Date;

            // 1. Remove synced attendance for the cancelled dates directly
            await _db.TeacherAttendances
                .Where(a => a.TeacherId == leave.TeacherId &&
                            a.AttendanceDate >= cFrom && a.AttendanceDate <= cTo &&
                            a.Status == TeacherAttendanceStatus.Leave)
                .ExecuteDeleteAsync();

            // 2. Adjust or finalize leave record
            if (!leave.IsPartialCancellation || (cFrom <= leave.FromDate.Date && cTo >= leave.ToDate.Date))
            {
                // Full cancellation
                leave.Status = LeaveStatus.Cancelled;
            }
            else
            {
                // Partial cancellation: adjust boundaries if cancellation occurred at edges
                leave.Status = LeaveStatus.PartiallyCancelled;

                int cancelledDays = (cTo - cFrom).Days + 1;
                decimal currentDeductible = leave.DeductibleDays > 0 ? leave.DeductibleDays : (decimal)leave.TotalDays;
                leave.DeductibleDays = Math.Max(0m, currentDeductible - cancelledDays);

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
            leave.Status = LeaveStatus.Approved;
        }

        leave.IsCancellationRequested = false;
        await _db.SaveChangesAsync();

        return Ok(new { 
            message = dto.Approve 
                ? "Leave cancellation approved. Attendance records and leave balance have been synchronized." 
                : "Leave cancellation rejected. Original sanctioned leave remains active.", 
            status = leave.Status.ToString() 
        });
    }

    // ═════════════════════════════════════════════════════════════════
    // POLICY & LEAVE QUOTA SETTINGS (ZERO HARDCODING)
    // ═════════════════════════════════════════════════════════════════
    private async Task<LeaveAndAttendancePolicySettings> GetOrCreateLeavePolicyAsync(Guid tenantId)
    {
        var policy = await _db.LeaveAndAttendancePolicies.FirstOrDefaultAsync(p => p.TenantId == tenantId);
        if (policy == null)
        {
            policy = new LeaveAndAttendancePolicySettings
            {
                TenantId = tenantId,
                AnnualCasualLeaveQuota = 12.0m,
                AnnualSickLeaveQuota = 10.0m,
                AnnualEarnedLeaveQuota = 15.0m,
                LeaveAccrualFrequency = "Monthly",
                MonthlyCasualLeaveAccrual = 1.0m,
                MaxRegularizationDaysBackdated = 15,
                MaxRegularizationPerMonth = 3,
                AutoCancelLeaveOnBiometricPunch = true,
                AllowFullDayLeaveIfMarkedPresent = false,
                ExcludeHolidaysFromLeaveCount = true,
                ExcludeSundaysFromLeaveCount = true,
                UpdatedAt = DateTime.UtcNow
            };
            _db.LeaveAndAttendancePolicies.Add(policy);
            await _db.SaveChangesAsync();
        }
        return policy;
    }

    private async Task<TeacherLeaveBalancesSummaryDto> ComputeTeacherLeaveBalancesAsync(Guid teacherId, LeaveAndAttendancePolicySettings policy)
    {
        var teacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == teacherId);
        string teacherName = teacher?.FullName ?? "Unknown";
        string empCode = teacher?.EmployeeCode ?? "—";

        var now = DateTime.UtcNow;
        var startOfYear = new DateTime(now.Year, 1, 1);
        var endOfYear = new DateTime(now.Year, 12, 31);
        int monthsElapsed = Math.Max(1, Math.Min(12, now.Month));

        var leavesThisYear = await _db.TeacherLeaves.AsNoTracking()
            .Where(l => l.TeacherId == teacherId && l.FromDate >= startOfYear && l.FromDate <= endOfYear)
            .ToListAsync();

        var accrualLogsThisYear = await _db.TeacherLeaveAccrualLogs.AsNoTracking()
            .Where(l => l.TeacherId == teacherId && l.Year == now.Year)
            .ToListAsync();

        var balances = new List<TeacherLeaveBalanceItemDto>();

        decimal GetEffectiveLeaveDays(TeacherLeave l)
        {
            decimal days = l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)l.TotalDays;
            if (l.Status == LeaveStatus.PartiallyCancelled && l.IsCancellationApproved == true &&
                l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue)
            {
                int fullSpan = (l.ToDate.Date - l.FromDate.Date).Days + 1;
                int cancelSpan = (l.CancellationToDate.Value.Date - l.CancellationFromDate.Value.Date).Days + 1;
                if (days >= fullSpan && fullSpan > cancelSpan)
                {
                    days = Math.Max(0m, days - cancelSpan);
                }
            }
            return days;
        }

        // Casual Leave
        decimal clAllocated = policy.AnnualCasualLeaveQuota;
        decimal clAccrued = accrualLogsThisYear.Count > 0
            ? accrualLogsThisYear.Sum(l => l.CasualLeaveAdded)
            : (policy.LeaveAccrualFrequency.Equals("Monthly", StringComparison.OrdinalIgnoreCase)
                ? Math.Min(clAllocated, policy.MonthlyCasualLeaveAccrual * monthsElapsed)
                : clAllocated);
        decimal clUsed = leavesThisYear.Where(l => l.LeaveType == LeaveType.CasualLeave && (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.CancellationRequested || l.Status == LeaveStatus.PartiallyCancelled))
            .Sum(l => GetEffectiveLeaveDays(l));
        decimal clPending = leavesThisYear.Where(l => l.LeaveType == LeaveType.CasualLeave && l.Status == LeaveStatus.Pending)
            .Sum(l => l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)l.TotalDays);
        decimal clAvailable = Math.Max(0, clAccrued - clUsed - clPending);
        balances.Add(new TeacherLeaveBalanceItemDto("CasualLeave", clAllocated, clAccrued, clUsed, clPending, clAvailable));

        // Sick Leave
        decimal slAllocated = policy.AnnualSickLeaveQuota;
        decimal slAccrued = accrualLogsThisYear.Count > 0
            ? accrualLogsThisYear.Sum(l => l.SickLeaveAdded)
            : (policy.LeaveAccrualFrequency.Equals("Monthly", StringComparison.OrdinalIgnoreCase)
                ? Math.Min(slAllocated, Math.Round((slAllocated / 12.0m) * monthsElapsed, 1))
                : slAllocated);
        decimal slUsed = leavesThisYear.Where(l => l.LeaveType == LeaveType.SickLeave && (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.CancellationRequested || l.Status == LeaveStatus.PartiallyCancelled))
            .Sum(l => GetEffectiveLeaveDays(l));
        decimal slPending = leavesThisYear.Where(l => l.LeaveType == LeaveType.SickLeave && l.Status == LeaveStatus.Pending)
            .Sum(l => l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)l.TotalDays);
        decimal slAvailable = Math.Max(0, slAccrued - slUsed - slPending);
        balances.Add(new TeacherLeaveBalanceItemDto("SickLeave", slAllocated, slAccrued, slUsed, slPending, slAvailable));

        // Earned Leave
        decimal elAllocated = policy.AnnualEarnedLeaveQuota;
        decimal elAccrued = accrualLogsThisYear.Count > 0
            ? accrualLogsThisYear.Sum(l => l.EarnedLeaveAdded)
            : (policy.LeaveAccrualFrequency.Equals("Monthly", StringComparison.OrdinalIgnoreCase)
                ? Math.Min(elAllocated, Math.Round((elAllocated / 12.0m) * monthsElapsed, 1))
                : elAllocated);
        decimal elUsed = leavesThisYear.Where(l => l.LeaveType == LeaveType.EarnedLeave && (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.CancellationRequested || l.Status == LeaveStatus.PartiallyCancelled))
            .Sum(l => GetEffectiveLeaveDays(l));
        decimal elPending = leavesThisYear.Where(l => l.LeaveType == LeaveType.EarnedLeave && l.Status == LeaveStatus.Pending)
            .Sum(l => l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)l.TotalDays);
        decimal elAvailable = Math.Max(0, elAccrued - elUsed - elPending);
        balances.Add(new TeacherLeaveBalanceItemDto("EarnedLeave", elAllocated, elAccrued, elUsed, elPending, elAvailable));

        // Unpaid Leave (LWP)
        decimal lwpUsed = leavesThisYear.Where(l => l.LeaveType == LeaveType.UnpaidLeave && (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.CancellationRequested || l.Status == LeaveStatus.PartiallyCancelled))
            .Sum(l => GetEffectiveLeaveDays(l));
        decimal lwpPending = leavesThisYear.Where(l => l.LeaveType == LeaveType.UnpaidLeave && l.Status == LeaveStatus.Pending)
            .Sum(l => l.DeductibleDays > 0 ? l.DeductibleDays : (decimal)l.TotalDays);
        balances.Add(new TeacherLeaveBalanceItemDto("UnpaidLeave", 999, 999, lwpUsed, lwpPending, 999));

        var startOfMonth = new DateTime(now.Year, now.Month, 1);
        var endOfMonth = new DateTime(now.Year, now.Month, DateTime.DaysInMonth(now.Year, now.Month));
        int regCountThisMonth = await _db.TeacherAttendanceRegularizations.AsNoTracking()
            .CountAsync(r => r.TeacherId == teacherId && r.AttendanceDate >= startOfMonth && r.AttendanceDate <= endOfMonth && r.Status != RegularizationStatus.Rejected);

        return new TeacherLeaveBalancesSummaryDto(teacherId, teacherName, empCode, balances, regCountThisMonth, policy.MaxRegularizationPerMonth);
    }

    [HttpGet("leave-policy-settings")]
    public async Task<ActionResult<LeavePolicySettingsDto>> GetLeavePolicySettings()
    {
        var tenantId = _currentUser.TenantId;
        var policy = await GetOrCreateLeavePolicyAsync(tenantId);
        return Ok(new LeavePolicySettingsDto(
            policy.AnnualCasualLeaveQuota,
            policy.AnnualSickLeaveQuota,
            policy.AnnualEarnedLeaveQuota,
            policy.LeaveAccrualFrequency,
            policy.MonthlyCasualLeaveAccrual,
            policy.MaxRegularizationDaysBackdated,
            policy.MaxRegularizationPerMonth,
            policy.AutoCancelLeaveOnBiometricPunch,
            policy.AllowFullDayLeaveIfMarkedPresent,
            policy.ExcludeHolidaysFromLeaveCount,
            policy.ExcludeSundaysFromLeaveCount,
            policy.SalaryDivisorMode,
            policy.LatePenaltyMode,
            policy.LatePenaltyThresholdDays,
            policy.LatePenaltyDeductionFactor,
            policy.AutoCalculateStatutoryPF,
            policy.AutoCalculateStatutoryESI,
            policy.AutoPostPayrollToDayBook,
            policy.AutoSendWhatsAppPayslip,
            policy.NoticePeriodDays,
            policy.StatutoryPfRatePercent,
            policy.StatutoryPfWageCeiling,
            policy.StandardHraPercentOfBasic
        ));
    }

    [HttpPut("leave-policy-settings")]
    public async Task<ActionResult<LeavePolicySettingsDto>> UpdateLeavePolicySettings([FromBody] LeavePolicySettingsDto dto)
    {
        var tenantId = _currentUser.TenantId;
        if (!await _menuPermissions.HasPermissionAsync("/teachers/leaves", MenuPermissionOperation.Edit) &&
            !await _menuPermissions.HasPermissionAsync("/teachers/salary", MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        var policy = await GetOrCreateLeavePolicyAsync(tenantId);
        policy.AnnualCasualLeaveQuota = dto.AnnualCasualLeaveQuota;
        policy.AnnualSickLeaveQuota = dto.AnnualSickLeaveQuota;
        policy.AnnualEarnedLeaveQuota = dto.AnnualEarnedLeaveQuota;
        policy.LeaveAccrualFrequency = dto.LeaveAccrualFrequency;
        policy.MonthlyCasualLeaveAccrual = dto.MonthlyCasualLeaveAccrual;
        policy.MaxRegularizationDaysBackdated = dto.MaxRegularizationDaysBackdated;
        policy.MaxRegularizationPerMonth = dto.MaxRegularizationPerMonth;
        policy.AutoCancelLeaveOnBiometricPunch = dto.AutoCancelLeaveOnBiometricPunch;
        policy.AllowFullDayLeaveIfMarkedPresent = dto.AllowFullDayLeaveIfMarkedPresent;
        policy.ExcludeHolidaysFromLeaveCount = dto.ExcludeHolidaysFromLeaveCount;
        policy.ExcludeSundaysFromLeaveCount = dto.ExcludeSundaysFromLeaveCount;
        policy.SalaryDivisorMode = !string.IsNullOrWhiteSpace(dto.SalaryDivisorMode) ? dto.SalaryDivisorMode : "WorkingDays";
        policy.LatePenaltyMode = !string.IsNullOrWhiteSpace(dto.LatePenaltyMode) ? dto.LatePenaltyMode : "StandardRule";
        policy.LatePenaltyThresholdDays = dto.LatePenaltyThresholdDays >= 0 ? dto.LatePenaltyThresholdDays : 3;
        policy.LatePenaltyDeductionFactor = dto.LatePenaltyDeductionFactor >= 0 ? dto.LatePenaltyDeductionFactor : 0.5m;
        policy.AutoCalculateStatutoryPF = dto.AutoCalculateStatutoryPF;
        policy.StatutoryPfRatePercent = dto.StatutoryPfRatePercent > 0 ? dto.StatutoryPfRatePercent : 12.0m;
        policy.StatutoryPfWageCeiling = dto.StatutoryPfWageCeiling >= 0 ? dto.StatutoryPfWageCeiling : 25000.0m;
        policy.StandardHraPercentOfBasic = dto.StandardHraPercentOfBasic >= 0 ? dto.StandardHraPercentOfBasic : 0.0m;
        policy.AutoCalculateStatutoryESI = dto.AutoCalculateStatutoryESI;
        policy.AutoPostPayrollToDayBook = dto.AutoPostPayrollToDayBook;
        policy.AutoSendWhatsAppPayslip = dto.AutoSendWhatsAppPayslip;
        policy.NoticePeriodDays = dto.NoticePeriodDays >= 0 ? dto.NoticePeriodDays : 30;
        policy.UpdatedAt = DateTime.UtcNow;

        // Keep AttendanceSettings.TeacherAllowedLateDaysPerMonth in sync with Leave Policy LatePenaltyThresholdDays
        var attSettings = await _db.AttendanceSettings.FirstOrDefaultAsync(s => s.TenantId == tenantId);
        if (attSettings != null)
        {
            attSettings.TeacherAllowedLateDaysPerMonth = policy.LatePenaltyThresholdDays;
            attSettings.UpdatedAt = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync();

        return Ok(new LeavePolicySettingsDto(
            policy.AnnualCasualLeaveQuota,
            policy.AnnualSickLeaveQuota,
            policy.AnnualEarnedLeaveQuota,
            policy.LeaveAccrualFrequency,
            policy.MonthlyCasualLeaveAccrual,
            policy.MaxRegularizationDaysBackdated,
            policy.MaxRegularizationPerMonth,
            policy.AutoCancelLeaveOnBiometricPunch,
            policy.AllowFullDayLeaveIfMarkedPresent,
            policy.ExcludeHolidaysFromLeaveCount,
            policy.ExcludeSundaysFromLeaveCount,
            policy.SalaryDivisorMode,
            policy.LatePenaltyMode,
            policy.LatePenaltyThresholdDays,
            policy.LatePenaltyDeductionFactor,
            policy.AutoCalculateStatutoryPF,
            policy.AutoCalculateStatutoryESI,
            policy.AutoPostPayrollToDayBook,
            policy.AutoSendWhatsAppPayslip,
            policy.NoticePeriodDays,
            policy.StatutoryPfRatePercent,
            policy.StatutoryPfWageCeiling,
            policy.StandardHraPercentOfBasic
        ));
    }

    [HttpGet("{id}/leave-balances")]
    public async Task<ActionResult<TeacherLeaveBalancesSummaryDto>> GetTeacherLeaveBalances(Guid id)
    {
        var tenantId = _currentUser.TenantId;
        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageSubModuleAsync(user, "/teachers/leaves", MenuPermissionOperation.View, MenuPermissionOperation.Edit, MenuPermissionOperation.Delete);
        if (!isAdminOrHR && user != null)
        {
            var targetTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id);
            var isSelf = targetTeacher != null && (
                targetTeacher.UserId == user.Id ||
                (user.Email != null && string.Equals(targetTeacher.Email, user.Email, StringComparison.OrdinalIgnoreCase)) ||
                (user.FullName != null && string.Equals(targetTeacher.FullName?.Trim(), user.FullName.Trim(), StringComparison.OrdinalIgnoreCase))
            );
            if (!isSelf) return Forbid();
        }

        var policy = await GetOrCreateLeavePolicyAsync(tenantId);
        var result = await ComputeTeacherLeaveBalancesAsync(id, policy);
        return Ok(result);
    }

    // ═════════════════════════════════════════════════════════════════
    // ATTENDANCE REGULARIZATION WORKFLOW
    // ═════════════════════════════════════════════════════════════════
    [HttpGet("regularizations")]
    public async Task<ActionResult<IEnumerable<TeacherAttendanceRegularizationDto>>> GetRegularizations(
        [FromQuery] Guid? teacherId = null,
        [FromQuery] string? status = null,
        [FromQuery] int? month = null,
        [FromQuery] int? year = null)
    {
        var tenantId = _currentUser.TenantId;
        var user = await GetCurrentUserWithRoleAsync();

        var query = _db.TeacherAttendanceRegularizations
            .AsNoTracking()
            .Include(r => r.Teacher)
            .Where(r => r.TenantId == tenantId && r.Teacher != null && r.Teacher.IsActive);

        // Security scoping: non-management staff can ONLY view their own regularizations
        var isAdminOrHR = await CanManageAttendanceRecordsAsync(user);
        if (!isAdminOrHR && user != null)
        {
            var linked = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                t.UserId == user.Id || 
                (user.Email != null && t.Email == user.Email) ||
                (user.FullName != null && t.FullName == user.FullName)));
            if (linked != null)
            {
                query = query.Where(r => r.TeacherId == linked.Id);
            }
            else
            {
                return Ok(new List<TeacherAttendanceRegularizationDto>());
            }
        }
        else if (teacherId.HasValue && teacherId.Value != Guid.Empty)
        {
            query = query.Where(r => r.TeacherId == teacherId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<RegularizationStatus>(status, true, out var regStatus))
        {
            query = query.Where(r => r.Status == regStatus);
        }

        if (month.HasValue && month.Value > 0)
        {
            query = query.Where(r => r.AttendanceDate.Month == month.Value);
        }
        if (year.HasValue && year.Value > 0)
        {
            query = query.Where(r => r.AttendanceDate.Year == year.Value);
        }

        var list = await query
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new TeacherAttendanceRegularizationDto(
                r.Id,
                r.TeacherId,
                r.Teacher != null ? r.Teacher.FullName : "Unknown",
                r.Teacher != null ? r.Teacher.EmployeeCode : "—",
                r.AttendanceDate,
                r.RequestedStatus.ToString(),
                r.RequestedCheckIn,
                r.RequestedCheckOut,
                r.Reason,
                r.AttachmentUrl,
                r.Status.ToString(),
                r.ReviewedBy,
                r.ReviewedAt,
                r.ReviewRemarks,
                r.CreatedAt
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost("regularizations")]
    public async Task<ActionResult<TeacherAttendanceRegularizationDto>> ApplyRegularization([FromBody] ApplyRegularizationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var user = await GetCurrentUserWithRoleAsync();

        Guid targetTeacherId = dto.TeacherId;
        var canApplyForOthers = await CanManageAttendanceRecordsAsync(user);
        if (user != null && !canApplyForOthers)
        {
            var linked = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && (t.UserId == user.Id || (user.Email != null && t.Email == user.Email)));
            if (linked != null) targetTeacherId = linked.Id;
        }

        var teacher = await _db.Teachers.FindAsync(targetTeacherId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        if (dto.AttendanceDate.Date > DateTime.UtcNow.Date)
            return BadRequest(new { message = "Cannot regularize attendance for a future date." });

        var weeklyOffPattern = await GetTeacherWeeklyOffPatternAsync(tenantId);
        if (WeeklyOffHelper.IsWeeklyOff(dto.AttendanceDate, weeklyOffPattern))
            return BadRequest(new { message = $"Attendance cannot be regularized on a configured Weekly Off ({dto.AttendanceDate:dddd})." });

        var isHoliday = await _db.Holidays.AsNoTracking().AnyAsync(h =>
            h.TenantId == tenantId && h.IsActive &&
            h.StartDate.Date <= dto.AttendanceDate.Date && h.EndDate.Date >= dto.AttendanceDate.Date);
        if (isHoliday)
            return BadRequest(new { message = "Attendance cannot be regularized on an official school/coaching holiday." });

        var hasApprovedLeave = await _db.TeacherLeaves.AsNoTracking().AnyAsync(l =>
            l.TenantId == tenantId &&
            l.TeacherId == targetTeacherId &&
            (l.Status == LeaveStatus.Approved || l.Status == LeaveStatus.PartiallyCancelled) &&
            l.FromDate.Date <= dto.AttendanceDate.Date &&
            l.ToDate.Date >= dto.AttendanceDate.Date &&
            !(l.IsCancellationApproved == true &&
              l.CancellationFromDate.HasValue && l.CancellationToDate.HasValue &&
              dto.AttendanceDate.Date >= l.CancellationFromDate.Value.Date &&
              dto.AttendanceDate.Date <= l.CancellationToDate.Value.Date));
        if (hasApprovedLeave)
            return BadRequest(new { message = "Cannot regularize attendance on a date that is already marked as Approved Leave. If you attended school on this date, please cancel the approved leave first." });

        var policy = await GetOrCreateLeavePolicyAsync(tenantId);

        // Backdated limit check
        int daysAgo = (int)(DateTime.UtcNow.Date - dto.AttendanceDate.Date).TotalDays;
        if (daysAgo > policy.MaxRegularizationDaysBackdated)
        {
            return BadRequest(new { message = $"Regularization can only be requested within {policy.MaxRegularizationDaysBackdated} days of the occurrence (this request is {daysAgo} days old)." });
        }

        // Monthly count check
        var monthStart = new DateTime(dto.AttendanceDate.Year, dto.AttendanceDate.Month, 1);
        var monthEnd = new DateTime(dto.AttendanceDate.Year, dto.AttendanceDate.Month, DateTime.DaysInMonth(dto.AttendanceDate.Year, dto.AttendanceDate.Month));
        int existingRegCount = await _db.TeacherAttendanceRegularizations.CountAsync(r =>
            r.TenantId == tenantId &&
            r.TeacherId == targetTeacherId &&
            r.AttendanceDate >= monthStart &&
            r.AttendanceDate <= monthEnd &&
            r.Status != RegularizationStatus.Rejected);

        var isStaffManagementRole = await CanManageAttendanceRecordsAsync(user) || canApplyForOthers;

        // Only enforce individual monthly regularization quota on regular teachers self-applying
        if (!isStaffManagementRole && existingRegCount >= policy.MaxRegularizationPerMonth)
        {
            return BadRequest(new { message = $"You have reached the monthly regularization limit of {policy.MaxRegularizationPerMonth} requests for {dto.AttendanceDate:MMMM yyyy}." });
        }

        // Check if regularization is already Approved or Pending for this date
        var existingReg = await _db.TeacherAttendanceRegularizations.AsNoTracking().FirstOrDefaultAsync(r =>
            r.TenantId == tenantId &&
            r.TeacherId == targetTeacherId &&
            r.AttendanceDate.Date == dto.AttendanceDate.Date &&
            (r.Status == RegularizationStatus.Approved || r.Status == RegularizationStatus.Pending));

        if (existingReg != null)
        {
            if (existingReg.Status == RegularizationStatus.Approved)
            {
                return BadRequest(new { message = $"Attendance for {dto.AttendanceDate:dd-MMM-yyyy} is already regularized and Approved. Duplicate request cannot be submitted." });
            }
            return Conflict(new { message = $"A regularization request for {dto.AttendanceDate:dd-MMM-yyyy} is already submitted and pending Admin review." });
        }

        if (!Enum.TryParse<TeacherAttendanceStatus>(dto.RequestedStatus, true, out var reqStatus))
        {
            reqStatus = TeacherAttendanceStatus.Present;
        }

        var reg = new TeacherAttendanceRegularization
        {
            TenantId = tenantId,
            BranchId = teacher.BranchId ?? _currentUser.BranchId,
            TeacherId = targetTeacherId,
            AttendanceDate = dto.AttendanceDate.Date,
            RequestedStatus = reqStatus,
            RequestedCheckIn = dto.RequestedCheckIn,
            RequestedCheckOut = dto.RequestedCheckOut,
            Reason = dto.Reason.Trim(),
            AttachmentUrl = dto.AttachmentUrl?.Trim(),
            Status = RegularizationStatus.Pending,
            CreatedAt = DateTime.UtcNow
        };

        _db.TeacherAttendanceRegularizations.Add(reg);
        await _db.SaveChangesAsync();

        return Ok(new TeacherAttendanceRegularizationDto(
            reg.Id,
            reg.TeacherId,
            teacher.FullName,
            teacher.EmployeeCode,
            reg.AttendanceDate,
            reg.RequestedStatus.ToString(),
            reg.RequestedCheckIn,
            reg.RequestedCheckOut,
            reg.Reason,
            reg.AttachmentUrl,
            reg.Status.ToString(),
            reg.ReviewedBy,
            reg.ReviewedAt,
            reg.ReviewRemarks,
            reg.CreatedAt
        ));
    }

    [HttpPut("regularizations/{id}/review")]
    public async Task<IActionResult> ReviewRegularization(Guid id, [FromBody] ReviewRegularizationDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var user = await _db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == _currentUser.UserId);

        // Security Check 1: Teachers CANNOT approve regularizations!
        if (!await _menuPermissions.HasPermissionAsync("/teachers/attendance", MenuPermissionOperation.Edit))
        {
            return Forbid();
        }

        var reg = await _db.TeacherAttendanceRegularizations
            .Include(r => r.Teacher)
            .FirstOrDefaultAsync(r => r.Id == id && r.TenantId == tenantId);

        if (reg == null) return NotFound(new { message = "Regularization request not found." });

        if (reg.Status != RegularizationStatus.Pending)
        {
            return Conflict(new { message = $"This request is already {reg.Status}." });
        }

        // Security Check 2: Self-approval prevention! HR cannot approve their own regularization request
        var linkedTeacher = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.UserId == _currentUser.UserId && t.TenantId == tenantId);
        if (linkedTeacher != null && linkedTeacher.Id == reg.TeacherId)
        {
            return BadRequest(new { message = "Self-approval is strictly forbidden. Your regularization request must be reviewed and approved by the School Administration / Principal / Director." });
        }

        var approverName = user?.FullName ?? user?.Username ?? _currentUser.UserRole;
        reg.Status = dto.Approve ? RegularizationStatus.Approved : RegularizationStatus.Rejected;
        reg.ReviewedBy = approverName;
        reg.ReviewedAt = DateTime.UtcNow;
        reg.ReviewRemarks = dto.ReviewRemarks?.Trim();

        // If Approved: Update attendance record for that date
        if (dto.Approve)
        {
            var att = await _db.TeacherAttendances
                .FirstOrDefaultAsync(a => a.TeacherId == reg.TeacherId && a.AttendanceDate.Date == reg.AttendanceDate.Date);

            if (att == null)
            {
                att = new TeacherAttendance
                {
                    TenantId = tenantId,
                    BranchId = reg.BranchId ?? _currentUser.BranchId,
                    TeacherId = reg.TeacherId,
                    AttendanceDate = reg.AttendanceDate.Date,
                    Status = reg.RequestedStatus,
                    CheckInTime = reg.RequestedCheckIn ?? "09:00",
                    CheckOutTime = reg.RequestedCheckOut ?? "16:00",
                    CaptureSource = "Regularization",
                    Remarks = $"Regularized by {approverName}: {reg.Reason}",
                    MarkedBy = approverName,
                    CreatedAt = DateTime.UtcNow
                };
                _db.TeacherAttendances.Add(att);
            }
            else
            {
                att.Status = reg.RequestedStatus;
                if (!string.IsNullOrWhiteSpace(reg.RequestedCheckIn)) att.CheckInTime = reg.RequestedCheckIn;
                if (!string.IsNullOrWhiteSpace(reg.RequestedCheckOut)) att.CheckOutTime = reg.RequestedCheckOut;
                att.CaptureSource = "Regularization";
                att.Remarks = $"Regularized by {approverName}: {reg.Reason}";
                att.MarkedBy = approverName;
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new { 
            message = dto.Approve ? "Attendance regularization approved and attendance record updated." : "Attendance regularization rejected.",
            status = reg.Status.ToString()
        });
    }

    public static TeacherAttendanceStatus EvaluateSmartAttendanceStatus(
        TeacherAttendanceStatus declaredStatus, string? inTime, string? outTime, AttendanceSettings? settings = null, string? scopeOrShift = null)
    {
        if (declaredStatus == TeacherAttendanceStatus.Absent || declaredStatus == TeacherAttendanceStatus.Holiday || declaredStatus == TeacherAttendanceStatus.WeekOff || declaredStatus == TeacherAttendanceStatus.Leave)
            return declaredStatus;

        if (string.IsNullOrWhiteSpace(inTime))
            return declaredStatus;

        var inMin = ParseTimeToMinutes(inTime);
        if (inMin == null)
            return declaredStatus;

        var isCoaching = string.Equals(scopeOrShift, "coaching", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "CoachingMorning", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "CoachingEvening", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "coaching_morning", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(scopeOrShift, "coaching_evening", StringComparison.OrdinalIgnoreCase);

        int shiftStartMin;
        int shiftEndMin;
        int graceMinutes;

        if (isCoaching)
        {
            var schoolEndMin = ParseTimeToMinutes(settings?.TeacherShiftEndTime ?? "17:00") ?? 1020;
            var mornEndMin = ParseTimeToMinutes(settings?.CoachingMorningEndTime ?? "10:00") ?? 600;
            var eveStartMin = ParseTimeToMinutes(settings?.CoachingEveningStartTime ?? "16:00") ?? 960;
            var isExplicitMorning = string.Equals(scopeOrShift, "CoachingMorning", StringComparison.OrdinalIgnoreCase) ||
                                    string.Equals(scopeOrShift, "coaching_morning", StringComparison.OrdinalIgnoreCase);
            var isExplicitEvening = string.Equals(scopeOrShift, "CoachingEvening", StringComparison.OrdinalIgnoreCase) ||
                                    string.Equals(scopeOrShift, "coaching_evening", StringComparison.OrdinalIgnoreCase);
            var isEveningCoaching = isExplicitEvening ||
                (!isExplicitMorning &&
                 (inMin.Value >= eveStartMin - 90 || inMin.Value > Math.Max(mornEndMin + 60, schoolEndMin - 15)));

            if (isEveningCoaching)
            {
                // Coaching Evening / Post-School Shift
                shiftStartMin = ParseTimeToMinutes(settings?.CoachingEveningStartTime ?? "16:00") ?? 960;
                shiftEndMin = ParseTimeToMinutes(settings?.CoachingEveningEndTime ?? "19:00") ?? 1140;
                graceMinutes = settings?.CoachingEveningGraceMinutes ?? 15;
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
            // School Faculty / General Shift
            shiftStartMin = ParseTimeToMinutes(settings?.TeacherShiftStartTime ?? "08:00") ?? 480;
            shiftEndMin = ParseTimeToMinutes(settings?.TeacherShiftEndTime ?? "17:00") ?? 1020;
            graceMinutes = settings?.TeacherGracePeriodMinutes ?? 15;
        }

        int lateCutoffMin = shiftStartMin + graceMinutes;

        // Solution B: Dynamic Duration & Ratio-Based Thresholds (Zero hardcoding)
        int shiftDuration = shiftEndMin - shiftStartMin;
        if (shiftDuration <= 0)
        {
            shiftDuration = isCoaching ? 150 : 540;
        }
        int expectedDuration = shiftDuration;

        // Dynamic thresholds:
        // Full Day qualification: >= 70% of expected duration
        // Half Day qualification: 35% to 69% of expected duration
        // Absent (insufficient attendance): < 35% of expected duration
        int fullDayMinThreshold = (int)Math.Round(expectedDuration * 0.70);
        int halfDayMinThreshold = (int)Math.Round(expectedDuration * 0.35);

        // If General/School shift and admin configured a specific TeacherHalfDayThresholdMinutes, respect it
        if (!isCoaching && (settings?.TeacherHalfDayThresholdMinutes ?? 0) > 0)
        {
            fullDayMinThreshold = settings!.TeacherHalfDayThresholdMinutes;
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
                if (diff >= 15)
                {
                    // A physically checked-in staff member with an early checkout should never be downgraded to Absent.
                    // Short duration (< fullDayMinThreshold) is treated as HalfDay; < 15 min is ignored as accidental double-punch.
                    if (diff < fullDayMinThreshold)
                    {
                        return TeacherAttendanceStatus.HalfDay;
                    }
                }
            }
        }

        // Punctuality detection based on check-in arrival time
        if (inMin.Value > lateCutoffMin)
        {
            return TeacherAttendanceStatus.Late;
        }

        return TeacherAttendanceStatus.Present;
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

    // ─── Teacher Exit & Full and Final Settlement (FnF) ────────

    /// <summary>
    /// Computes real-time preview of teacher dues, advances, library fines, and active assignments before FnF.
    /// </summary>
    [HttpGet("{id}/fnf-preview")]
    public async Task<ActionResult<TeacherFnFPreviewDto>> GetFnFPreview(Guid id)
    {
        var teacher = await _db.Teachers
            .Include(t => t.User)
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        // 1. Advance balance (Outstanding remaining balance after prior monthly EMI deductions)
        var advancesList = await _db.TeacherSalaryAdvances
            .Where(a => a.TeacherId == id && (a.Status == AdvanceStatus.Approved || (a.Status == AdvanceStatus.Adjusted && a.RecoveredAmount < a.Amount)))
            .ToListAsync();
        var advances = advancesList.Sum(a => Math.Max(0m, a.Amount - a.RecoveredAmount));

        // 2. Library checkouts and fines
        var circulations = await _db.LibraryCirculations
            .Where(c => c.TeacherId == id && c.ReturnDate == null)
            .ToListAsync();
        var pendingBooksCount = circulations.Count;
        var pendingLibraryFines = circulations.Sum(c => c.FineAmount);

        // 3. Batch assignments
        var assignments = await _db.TeacherBatchAssignments
            .Include(a => a.Batch)
            .Include(a => a.Class)
            .Include(a => a.Section)
            .Where(a => a.TeacherId == id && a.IsActive)
            .ToListAsync();
        var activeBatchesCount = assignments.Count;
        var activeNames = assignments.Select(a => a.Batch != null ? a.Batch.Name : (a.Class != null ? $"{a.Class.Name} - {a.Section?.Name}" : "Assignment")).Distinct().ToList();

        // 4. Class teacher sections
        var sections = await _db.SchoolSections
            .Include(s => s.Class)
            .Where(s => s.ClassTeacherId == id && s.IsActive)
            .ToListAsync();
        var assignedSectionsCount = sections.Count;
        activeNames.AddRange(sections.Select(s => $"Class Teacher: {s.Class?.Name} - {s.Name}"));

        // 5. Salary structure
        var salary = await _db.TeacherSalaries
            .Where(s => s.TeacherId == id && s.IsActive)
            .OrderByDescending(s => s.EffectiveFrom)
            .FirstOrDefaultAsync();
        var basic = salary?.BasicSalary ?? 0;
        var gross = salary?.GrossSalary ?? basic;
        var perDayRate = gross > 0 ? Math.Round(gross / 30m, 2) : 0;

        // 6. Current month attendance & salary payment check (School stream only, distinct dates)
        var now = DateTime.UtcNow;
        var presentDays = await _db.TeacherAttendances
            .Where(a => a.TeacherId == id
                     && a.AttendanceDate.Year == now.Year
                     && a.AttendanceDate.Month == now.Month
                     && (string.IsNullOrWhiteSpace(a.Stream) || a.Stream == "School")
                     && (a.Status == TeacherAttendanceStatus.Present || a.Status == TeacherAttendanceStatus.Late))
            .Select(a => a.AttendanceDate.Date)
            .Distinct()
            .CountAsync();
        var suggestedUnpaid = Math.Round(presentDays * perDayRate, 2);

        // Check if regular salary payment already exists for this final month
        var finalMonthPayment = await _db.TeacherSalaryPayments.AsNoTracking()
            .FirstOrDefaultAsync(p => p.TeacherId == id && p.PaymentMonth == now.Month && p.PaymentYear == now.Year);
        bool isFinalMonthSalaryPaid = finalMonthPayment != null;
        string? finalMonthSalaryReceiptNumber = finalMonthPayment?.ReceiptNumber;
        decimal finalMonthSalaryPaidAmount = finalMonthPayment?.NetPaid ?? 0m;
        DateTime? finalMonthSalaryPaymentDate = finalMonthPayment?.PaymentDate;

        // If salary for the final month was already paid, prevent double payment by setting suggestedUnpaid to 0
        if (isFinalMonthSalaryPaid)
        {
            suggestedUnpaid = 0m;
        }

        // Check if teacher already has an existing settled FNF
        bool isFnFAlreadySettled = await _db.TeacherFnFSettlements.AsNoTracking()
            .AnyAsync(s => s.TeacherId == id && s.Status == "Settled");

        // 7. Transport clearance (live check)
        var transportAlloc = await _db.TransportAllocations
            .AsNoTracking()
            .Include(a => a.Route)
            .Include(a => a.Stop)
            .FirstOrDefaultAsync(a => a.TeacherId == id && a.Status == "Active");
        bool isTransportStaff = transportAlloc != null;

        // 8. Hostel clearance (live check)
        var hostelAlloc = await _db.HostelAllocations
            .AsNoTracking()
            .Include(a => a.Bed).ThenInclude(b => b!.Room).ThenInclude(r => r!.Hostel)
            .FirstOrDefaultAsync(a => a.TeacherId == id && a.Status == "Active");
        bool isHostelResident = hostelAlloc != null;

        // 9. Dynamic Leave Encashment & Notice Period Shortfall
        var policy = await GetOrCreateLeavePolicyAsync(teacher.TenantId);
        var leaveBalances = await ComputeTeacherLeaveBalancesAsync(id, policy);
        var elAvailable = leaveBalances.Balances.FirstOrDefault(b => b.LeaveType == "EarnedLeave")?.AvailableBalance ?? 0m;
        decimal elEncashment = Math.Round(elAvailable * (basic > 0 ? Math.Round(basic / 30m, 2) : perDayRate), 2);

        int noticeRequired = policy.NoticePeriodDays > 0 ? policy.NoticePeriodDays : 30;
        int noticeServed = noticeRequired;
        int shortfallDays = 0;
        decimal shortfallAmount = 0m;

        return Ok(new TeacherFnFPreviewDto(
            teacher.Id,
            teacher.FullName,
            teacher.EmployeeCode,
            teacher.PhoneNumber,
            teacher.Email,
            teacher.Specialization,
            teacher.JoiningDate,
            basic,
            gross,
            perDayRate,
            presentDays,
            suggestedUnpaid,
            advances,
            pendingBooksCount,
            pendingLibraryFines,
            activeBatchesCount,
            assignedSectionsCount,
            activeNames,
            teacher.UserId.HasValue,
            teacher.User?.Username,
            // Transport clearance
            isTransportStaff,
            transportAlloc?.Route?.RouteName,
            transportAlloc?.Stop?.StopName,
            transportAlloc?.Id,
            // Hostel clearance
            isHostelResident,
            hostelAlloc?.Bed?.BedCode,
            hostelAlloc?.Bed?.Room?.RoomNumber,
            hostelAlloc?.Id,
            // Final month salary check & FNF status
            isFinalMonthSalaryPaid,
            finalMonthSalaryReceiptNumber,
            finalMonthSalaryPaidAmount,
            finalMonthSalaryPaymentDate,
            isFnFAlreadySettled,
            // Dynamic Leave Encashment & Notice Shortfall calculation
            elAvailable,
            elEncashment,
            noticeRequired,
            noticeServed,
            shortfallDays,
            shortfallAmount,
            teacher.BranchId,
            teacher.Branch?.Name
        ));
    }

    /// <summary>
    /// Lists all FnF settlements across the institute.
    /// </summary>
    [HttpGet("fnf-settlements")]
    public async Task<ActionResult<IEnumerable<TeacherFnFSettlementDto>>> GetFnFSettlements()
    {
        // Self-heal: ensure any past settled teachers have their allocations vacated / discontinued / returned
        var settledTeacherIds = await _db.TeacherFnFSettlements
            .Where(s => s.Status == "Settled")
            .Select(s => s.TeacherId)
            .Distinct()
            .ToListAsync();

        if (settledTeacherIds.Count > 0)
        {
            bool hadOrphans = false;
            var activeHostel = await _db.HostelAllocations
                .Include(a => a.Bed)
                .Where(a => a.Status == "Active" && a.TeacherId.HasValue && settledTeacherIds.Contains(a.TeacherId.Value))
                .ToListAsync();
            foreach (var ha in activeHostel)
            {
                ha.Status = "Vacated";
                ha.VacatedDate = DateTime.UtcNow;
                ha.Remarks = (ha.Remarks != null ? ha.Remarks + " | " : "") + "Auto-vacated: Teacher settled in F&F";
                if (ha.Bed != null)
                {
                    ha.Bed.Status = "Available";
                    ha.Bed.CurrentStudentId = null;
                }
                hadOrphans = true;
            }

            var activeTransport = await _db.TransportAllocations
                .Where(a => a.Status == "Active" && a.TeacherId.HasValue && settledTeacherIds.Contains(a.TeacherId.Value))
                .ToListAsync();
            foreach (var ta in activeTransport)
            {
                ta.Status = "Discontinued";
                ta.EffectiveTo = DateTime.UtcNow;
                ta.Remarks = (ta.Remarks != null ? ta.Remarks + " | " : "") + "Auto-discontinued: Teacher settled in F&F";
                hadOrphans = true;
            }

            var activeCircs = await _db.LibraryCirculations
                .Include(c => c.BookCopy)
                .Where(c => (c.Status == "Issued" || c.Status == "Overdue") && c.TeacherId.HasValue && settledTeacherIds.Contains(c.TeacherId.Value))
                .ToListAsync();
            foreach (var lc in activeCircs)
            {
                lc.ReturnDate = DateTime.UtcNow;
                lc.Status = "Returned";
                lc.FineStatus = "Paid";
                lc.Remarks = (lc.Remarks != null ? lc.Remarks + " | " : "") + "Auto-returned: Teacher settled in F&F";
                if (lc.BookCopy != null)
                {
                    lc.BookCopy.Status = "Available";
                }
                hadOrphans = true;
            }

            if (hadOrphans)
            {
                var teachersToUpdate = await _db.Teachers
                    .Where(t => settledTeacherIds.Contains(t.Id) && (t.IsHostelResident || t.IsTransportStaff || t.HostelBedId != null || t.TransportAllocationId != null))
                    .ToListAsync();
                foreach (var t in teachersToUpdate)
                {
                    t.IsHostelResident = false;
                    t.HostelBedId = null;
                    t.IsTransportStaff = false;
                    t.TransportAllocationId = null;
                }

                await _db.SaveChangesAsync();
            }

            // Clean up accidental duplicate zero-value FNF records for teachers who already have an earlier real settlement
            var allSettledList = await _db.TeacherFnFSettlements
                .Where(s => s.Status == "Settled")
                .ToListAsync();

            var duplicateSettlementGroups = allSettledList
                .GroupBy(s => s.TeacherId)
                .Where(g => g.Count() > 1)
                .ToList();

            if (duplicateSettlementGroups.Count > 0)
            {
                var duplicatesToRemove = new List<TeacherFnFSettlement>();
                foreach (var grp in duplicateSettlementGroups)
                {
                    var ordered = grp.OrderBy(x => x.CreatedAt).ToList();
                    // Keep the first (original) settlement; remove subsequent accidental zero-amount duplicates
                    var subsequentZeroDupes = ordered.Skip(1).Where(x => x.NetPayableAmount == 0m).ToList();
                    duplicatesToRemove.AddRange(subsequentZeroDupes);
                }
                if (duplicatesToRemove.Count > 0)
                {
                    _db.TeacherFnFSettlements.RemoveRange(duplicatesToRemove);
                    await _db.SaveChangesAsync();
                }
            }
        }

        var rawList = await _db.TeacherFnFSettlements
            .Include(s => s.Teacher)
            .AsNoTracking()
            .Where(s => s.Teacher != null && s.Teacher.EmploymentType != "Deleted")
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync();

        var dtos = rawList.Select(s => new TeacherFnFSettlementDto(
            s.Id, s.TenantId, s.BranchId, s.TeacherId,
            s.Teacher?.FullName ?? "Unknown",
            s.Teacher?.EmployeeCode ?? "N/A",
            s.Teacher?.Specialization,
            s.Teacher?.JoiningDate ?? s.CreatedAt,
            s.ResignationDate, s.LastWorkingDate, s.ReasonForLeaving, s.Remarks,
            s.AcademicClearance, s.LibraryClearance, s.AssetClearance, s.HostelClearance,
            s.AllClearancesApproved, s.ClearanceApprovedBy,
            s.WorkingDaysInFinalMonth, s.PerDaySalaryRate, s.UnpaidSalary,
            s.EarnedLeaveEncashment, s.GratuityOrBonus, s.OtherAdditions, s.TotalEarnings,
            s.PendingAdvanceDeduction, s.NoticeShortfallDeduction, s.LibraryDuesDeduction,
            s.AssetLossDeduction, s.OtherDeductions, s.TotalDeductions, s.NetPayableAmount,
            s.Status, s.SettlementDate, s.PaymentMode, s.PaymentReference, s.SettlementVoucherNo,
            s.RelievingLetterIssued, s.ExperienceCertificateIssued, s.CreatedAt
        )).ToList();

        return Ok(dtos);
    }

    /// <summary>
    /// Retrieves a single settlement with full details for printing statement or relieving certificate.
    /// </summary>
    [HttpGet("fnf-settlements/{settlementId}")]
    public async Task<ActionResult<TeacherFnFSettlementDto>> GetFnFSettlementById(Guid settlementId)
    {
        var s = await _db.TeacherFnFSettlements
            .Include(x => x.Teacher)
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == settlementId);
        if (s == null) return NotFound(new { message = "Settlement record not found." });

        return Ok(new TeacherFnFSettlementDto(
            s.Id, s.TenantId, s.BranchId, s.TeacherId,
            s.Teacher?.FullName ?? "Unknown",
            s.Teacher?.EmployeeCode ?? "N/A",
            s.Teacher?.Specialization,
            s.Teacher?.JoiningDate ?? s.CreatedAt,
            s.ResignationDate, s.LastWorkingDate, s.ReasonForLeaving, s.Remarks,
            s.AcademicClearance, s.LibraryClearance, s.AssetClearance, s.HostelClearance,
            s.AllClearancesApproved, s.ClearanceApprovedBy,
            s.WorkingDaysInFinalMonth, s.PerDaySalaryRate, s.UnpaidSalary,
            s.EarnedLeaveEncashment, s.GratuityOrBonus, s.OtherAdditions, s.TotalEarnings,
            s.PendingAdvanceDeduction, s.NoticeShortfallDeduction, s.LibraryDuesDeduction,
            s.AssetLossDeduction, s.OtherDeductions, s.TotalDeductions, s.NetPayableAmount,
            s.Status, s.SettlementDate, s.PaymentMode, s.PaymentReference, s.SettlementVoucherNo,
            s.RelievingLetterIssued, s.ExperienceCertificateIssued, s.CreatedAt
        ));
    }

    /// <summary>
    /// Creates and processes an FnF settlement, offboarding the teacher, locking login user, releasing batches, and adjusting advances.
    /// </summary>
    [HttpPost("{id}/fnf-settlements")]
    public async Task<ActionResult<TeacherFnFSettlementDto>> CreateFnFSettlement(Guid id, [FromBody] CreateTeacherFnFRequestDto dto)
    {
        var teacher = await _db.Teachers
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.Id == id);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var existingSettled = await _db.TeacherFnFSettlements
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.TeacherId == id && s.Status == "Settled");
        if (existingSettled != null)
        {
            return BadRequest(new { message = $"Full & Final Settlement for {teacher.FullName} has already been finalized under voucher {existingSettled.SettlementVoucherNo}. Duplicate settlement cannot be processed." });
        }

        var totalEarnings = dto.UnpaidSalary + dto.EarnedLeaveEncashment + dto.GratuityOrBonus + dto.OtherAdditions;
        var totalDeductions = dto.PendingAdvanceDeduction + dto.NoticeShortfallDeduction + dto.LibraryDuesDeduction + dto.AssetLossDeduction + dto.OtherDeductions;
        var netPayable = totalEarnings - totalDeductions;

        var allClear = dto.AcademicClearance && dto.LibraryClearance && dto.AssetClearance && dto.HostelClearance;
        var voucherNo = $"FNF-{DateTime.UtcNow:yyyyMM}-{new Random().Next(100, 999)}";

        var settlement = new TeacherFnFSettlement
        {
            TenantId = _currentUser.TenantId,
            BranchId = teacher.BranchId ?? _currentUser.BranchId,
            TeacherId = id,
            ResignationDate = dto.ResignationDate,
            LastWorkingDate = dto.LastWorkingDate,
            ReasonForLeaving = dto.ReasonForLeaving,
            Remarks = dto.Remarks,
            AcademicClearance = dto.AcademicClearance,
            LibraryClearance = dto.LibraryClearance,
            AssetClearance = dto.AssetClearance,
            HostelClearance = dto.HostelClearance,
            AllClearancesApproved = allClear,
            ClearanceApprovedBy = "Principal / Authorized Admin",
            WorkingDaysInFinalMonth = dto.WorkingDaysInFinalMonth,
            PerDaySalaryRate = dto.WorkingDaysInFinalMonth > 0 ? Math.Round(dto.UnpaidSalary / dto.WorkingDaysInFinalMonth, 2) : 0,
            UnpaidSalary = dto.UnpaidSalary,
            EarnedLeaveEncashment = dto.EarnedLeaveEncashment,
            GratuityOrBonus = dto.GratuityOrBonus,
            OtherAdditions = dto.OtherAdditions,
            TotalEarnings = totalEarnings,
            PendingAdvanceDeduction = dto.PendingAdvanceDeduction,
            NoticeShortfallDeduction = dto.NoticeShortfallDeduction,
            LibraryDuesDeduction = dto.LibraryDuesDeduction,
            AssetLossDeduction = dto.AssetLossDeduction,
            OtherDeductions = dto.OtherDeductions,
            TotalDeductions = totalDeductions,
            NetPayableAmount = netPayable,
            Status = dto.FinalizeNow ? "Settled" : "Draft",
            SettlementDate = dto.FinalizeNow ? DateTime.UtcNow : null,
            PaymentMode = dto.PaymentMode ?? "BankTransfer",
            PaymentReference = dto.PaymentReference,
            SettlementVoucherNo = voucherNo,
            RelievingLetterIssued = true,
            ExperienceCertificateIssued = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.TeacherFnFSettlements.Add(settlement);

        if (dto.FinalizeNow)
        {
            // 1. Offboard Teacher
            teacher.IsActive = false;
            teacher.LeavingDate = dto.LastWorkingDate;

            // 2. Lockout ERP Login User Account
            if (teacher.UserId.HasValue)
            {
                var user = await _db.Users.FindAsync(teacher.UserId.Value);
                if (user != null) user.IsActive = false;
            }

            // 3. Release batch assignments
            var assignments = await _db.TeacherBatchAssignments
                .Where(a => a.TeacherId == id && a.IsActive)
                .ToListAsync();
            foreach (var a in assignments) a.IsActive = false;

            // 4. Release School Class Teacher assignments
            var sections = await _db.SchoolSections
                .Where(s => s.ClassTeacherId == id)
                .ToListAsync();
            foreach (var s in sections) s.ClassTeacherId = null;

            // 5. Adjust pending advances
            if (dto.PendingAdvanceDeduction > 0)
            {
                var advances = await _db.TeacherSalaryAdvances
                    .Where(a => a.TeacherId == id && (a.Status == AdvanceStatus.Approved || (a.Status == AdvanceStatus.Adjusted && a.RecoveredAmount < a.Amount)))
                    .ToListAsync();
                foreach (var a in advances)
                {
                    a.RecoveredAmount = a.Amount;
                    a.Status = AdvanceStatus.Adjusted;
                    a.AdjustedInMonth = dto.LastWorkingDate.Month;
                    a.AdjustedInYear = dto.LastWorkingDate.Year;
                }
            }

            // 6. Release Hostel, Transport, and Library allocations upon F&F finalization
            await CleanupRelievedTeacherAllocationsAsync(id, dto.LastWorkingDate);
            teacher.HostelBedId = null;
            teacher.IsHostelResident = false;
            teacher.TransportAllocationId = null;
            teacher.IsTransportStaff = false;

            // 7. Auto-post FNF payout to Day Book & P&L
            if (netPayable > 0)
            {
                var salaryCategory = await _db.ExpenseCategories
                    .FirstOrDefaultAsync(c => c.TenantId == _currentUser.TenantId && (c.Code == "SALARY" || c.Name.Contains("Salary")));
                if (salaryCategory == null)
                {
                    salaryCategory = new ExpenseCategory
                    {
                        TenantId = _currentUser.TenantId,
                        Name = "Staff Salaries",
                        Code = "SALARY",
                        Description = "Automated payroll disbursals linked from HRMS",
                        SortOrder = 1,
                        IsActive = true
                    };
                    _db.ExpenseCategories.Add(salaryCategory);
                    await _db.SaveChangesAsync();
                }

                var voucher = new ExpenseVoucher
                {
                    TenantId = _currentUser.TenantId,
                    BranchId = teacher.BranchId,
                    ExpenseCategoryId = salaryCategory.Id,
                    Title = $"FNF Settlement - {teacher.FullName} ({voucherNo})",
                    Amount = netPayable,
                    PaymentMode = ExpensePaymentMode.BankTransfer,
                    VendorName = teacher.FullName,
                    BillInvoiceNo = voucherNo,
                    Description = $"Full & Final Settlement for {teacher.FullName}. Total Earnings: ₹{totalEarnings}, Total Deductions: ₹{totalDeductions}, Net Paid: ₹{netPayable}. Ref: {dto.PaymentReference ?? "N/A"}",
                    ExpenseDate = dto.LastWorkingDate,
                    CreatedByUserId = _currentUser.UserId,
                    CreatedAt = DateTime.UtcNow
                };
                _db.ExpenseVouchers.Add(voucher);
            }
        }

        await _db.SaveChangesAsync();

        return Ok(new TeacherFnFSettlementDto(
            settlement.Id, settlement.TenantId, settlement.BranchId, settlement.TeacherId,
            teacher.FullName, teacher.EmployeeCode, teacher.Specialization,
            teacher.JoiningDate, settlement.ResignationDate, settlement.LastWorkingDate,
            settlement.ReasonForLeaving, settlement.Remarks,
            settlement.AcademicClearance, settlement.LibraryClearance, settlement.AssetClearance, settlement.HostelClearance,
            settlement.AllClearancesApproved, settlement.ClearanceApprovedBy,
            settlement.WorkingDaysInFinalMonth, settlement.PerDaySalaryRate, settlement.UnpaidSalary,
            settlement.EarnedLeaveEncashment, settlement.GratuityOrBonus, settlement.OtherAdditions, settlement.TotalEarnings,
            settlement.PendingAdvanceDeduction, settlement.NoticeShortfallDeduction, settlement.LibraryDuesDeduction,
            settlement.AssetLossDeduction, settlement.OtherDeductions, settlement.TotalDeductions, settlement.NetPayableAmount,
            settlement.Status, settlement.SettlementDate, settlement.PaymentMode, settlement.PaymentReference, settlement.SettlementVoucherNo,
            settlement.RelievingLetterIssued, settlement.ExperienceCertificateIssued, settlement.CreatedAt
        ));
    }

    private async Task CleanupRelievedTeacherAllocationsAsync(Guid teacherId, DateTime effectiveDate)
    {
        // 1. Release Hostel Allocation & Beds
        var hostelAllocations = await _db.HostelAllocations
            .Include(a => a.Bed)
            .Where(a => a.TeacherId == teacherId && a.Status == "Active")
            .ToListAsync();
        foreach (var ha in hostelAllocations)
        {
            ha.Status = "Vacated";
            ha.VacatedDate = effectiveDate;
            ha.Remarks = (ha.Remarks != null ? ha.Remarks + " | " : "") + "Vacated via F&F Settlement";
            if (ha.Bed != null)
            {
                ha.Bed.Status = "Available";
                ha.Bed.CurrentStudentId = null;
            }
        }

        // 2. Release Transport Allocation
        var transportAllocations = await _db.TransportAllocations
            .Where(a => a.TeacherId == teacherId && a.Status == "Active")
            .ToListAsync();
        foreach (var ta in transportAllocations)
        {
            ta.Status = "Discontinued";
            ta.EffectiveTo = effectiveDate;
            ta.Remarks = (ta.Remarks != null ? ta.Remarks + " | " : "") + "Discontinued via F&F Settlement";
        }

        // 3. Return Library Books & Clear Fines
        var libraryCirculations = await _db.LibraryCirculations
            .Include(c => c.BookCopy)
            .Where(c => c.TeacherId == teacherId && (c.Status == "Issued" || c.Status == "Overdue"))
            .ToListAsync();
        foreach (var lc in libraryCirculations)
        {
            lc.ReturnDate = effectiveDate;
            lc.Status = "Returned";
            lc.FineStatus = "Paid";
            lc.Remarks = (lc.Remarks != null ? lc.Remarks + " | " : "") + "Returned & fine cleared via F&F Settlement";
            if (lc.BookCopy != null)
            {
                lc.BookCopy.Status = "Available";
            }
        }
    }

    // =========================================================================
    // PART 2: TEACHER SUBSTITUTION / PROXY
    // =========================================================================

    [HttpGet("substitutions")]
    public async Task<ActionResult<IEnumerable<TeacherSubstitutionDto>>> GetSubstitutions(
        [FromQuery] DateTime? date,
        [FromQuery] Guid? teacherId,
        [FromQuery] string? status)
    {
        var query = _db.TeacherSubstitutions
            .Include(s => s.OriginalTeacher)
            .Include(s => s.SubstituteTeacher)
            .Include(s => s.Batch)
            .Include(s => s.ClassSection)
                .ThenInclude(cs => cs!.Class)
            .Where(s => s.OriginalTeacher != null && s.OriginalTeacher.IsActive && s.SubstituteTeacher != null && s.SubstituteTeacher.IsActive)
            .AsNoTracking();

        if (date.HasValue)
        {
            var targetDate = date.Value.Date;
            query = query.Where(s => s.SubstitutionDate.Date == targetDate);
        }

        if (teacherId.HasValue)
        {
            query = query.Where(s => s.OriginalTeacherId == teacherId.Value || s.SubstituteTeacherId == teacherId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(s => s.Status == status);
        }

        var list = await query.OrderByDescending(s => s.SubstitutionDate).ThenBy(s => s.TimeSlot).ToListAsync();

        var dtos = list.Select(s => new TeacherSubstitutionDto(
            s.Id,
            s.SubstitutionDate,
            s.OriginalTeacherId,
            s.OriginalTeacher?.FullName ?? "Unknown",
            s.OriginalTeacher?.EmployeeCode ?? "",
            s.SubstituteTeacherId,
            s.SubstituteTeacher?.FullName ?? "Unknown",
            s.SubstituteTeacher?.EmployeeCode ?? "",
            s.BatchId,
            s.Batch?.Name,
            s.ClassSectionId,
            s.ClassSection != null ? $"{s.ClassSection.Class?.Name} - {s.ClassSection.Name}" : null,
            s.SubjectId,
            s.SubjectName,
            s.TimeSlot,
            s.RoomNumber,
            s.TopicToCover,
            s.Reason,
            s.Status,
            s.ProxyAllowance,
            s.Remarks,
            s.AssignedBy,
            s.CreatedAt
        ));

        return Ok(dtos);
    }

    [HttpPost("substitutions")]
    public async Task<ActionResult<TeacherSubstitutionDto>> CreateSubstitution([FromBody] CreateTeacherSubstitutionDto dto)
    {
        if (dto.OriginalTeacherId == dto.SubstituteTeacherId)
            return BadRequest(new { message = "Original teacher and substitute teacher cannot be the same person." });

        var orig = await _db.Teachers.FindAsync(dto.OriginalTeacherId);
        var sub = await _db.Teachers.FindAsync(dto.SubstituteTeacherId);
        if (orig == null || sub == null)
            return BadRequest(new { message = "Selected teacher not found." });

        var record = new TeacherSubstitution
        {
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId,
            SubstitutionDate = dto.SubstitutionDate.Date,
            OriginalTeacherId = dto.OriginalTeacherId,
            SubstituteTeacherId = dto.SubstituteTeacherId,
            BatchId = dto.BatchId,
            ClassSectionId = dto.ClassSectionId,
            SubjectId = dto.SubjectId,
            SubjectName = dto.SubjectName,
            TimeSlot = dto.TimeSlot,
            RoomNumber = dto.RoomNumber,
            TopicToCover = dto.TopicToCover,
            Reason = dto.Reason,
            Status = "Assigned",
            ProxyAllowance = dto.ProxyAllowance,
            Remarks = dto.Remarks,
            AssignedBy = User.Identity?.Name ?? "Admin"
        };

        _db.TeacherSubstitutions.Add(record);
        await _db.SaveChangesAsync();

        var created = await _db.TeacherSubstitutions
            .Include(s => s.OriginalTeacher)
            .Include(s => s.SubstituteTeacher)
            .Include(s => s.Batch)
            .Include(s => s.ClassSection).ThenInclude(cs => cs!.Class)
            .FirstAsync(s => s.Id == record.Id);

        return Ok(new TeacherSubstitutionDto(
            created.Id,
            created.SubstitutionDate,
            created.OriginalTeacherId,
            created.OriginalTeacher?.FullName ?? "",
            created.OriginalTeacher?.EmployeeCode ?? "",
            created.SubstituteTeacherId,
            created.SubstituteTeacher?.FullName ?? "",
            created.SubstituteTeacher?.EmployeeCode ?? "",
            created.BatchId,
            created.Batch?.Name,
            created.ClassSectionId,
            created.ClassSection != null ? $"{created.ClassSection.Class?.Name} - {created.ClassSection.Name}" : null,
            created.SubjectId,
            created.SubjectName,
            created.TimeSlot,
            created.RoomNumber,
            created.TopicToCover,
            created.Reason,
            created.Status,
            created.ProxyAllowance,
            created.Remarks,
            created.AssignedBy,
            created.CreatedAt
        ));
    }

    [HttpPut("substitutions/{id}")]
    public async Task<IActionResult> UpdateSubstitution(Guid id, [FromBody] UpdateTeacherSubstitutionDto dto)
    {
        var record = await _db.TeacherSubstitutions.FindAsync(id);
        if (record == null) return NotFound();

        record.Status = dto.Status;
        if (dto.Remarks != null) record.Remarks = dto.Remarks;
        if (dto.ProxyAllowance.HasValue) record.ProxyAllowance = dto.ProxyAllowance.Value;
        record.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Substitution updated successfully." });
    }

    [HttpDelete("substitutions/{id}")]
    public async Task<IActionResult> DeleteSubstitution(Guid id)
    {
        var record = await _db.TeacherSubstitutions.FindAsync(id);
        if (record == null) return NotFound();

        _db.TeacherSubstitutions.Remove(record);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Substitution deleted successfully." });
    }

    // =========================================================================
    // PART 2: DAILY LESSON PLANS & TEACHER DIARY
    // =========================================================================

    [HttpGet("lesson-plans")]
    public async Task<ActionResult<IEnumerable<TeacherLessonPlanDto>>> GetLessonPlans(
        [FromQuery] Guid? teacherId,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] string? status)
    {
        var query = _db.TeacherLessonPlans
            .Include(p => p.Teacher)
            .Include(p => p.Batch)
            .Include(p => p.ClassSection)
                .ThenInclude(cs => cs!.Class)
            .Where(p => p.Teacher != null && p.Teacher.IsActive)
            .AsNoTracking();

        if (teacherId.HasValue)
        {
            query = query.Where(p => p.TeacherId == teacherId.Value);
        }

        if (fromDate.HasValue)
        {
            query = query.Where(p => p.PlanDate >= fromDate.Value.Date);
        }

        if (toDate.HasValue)
        {
            query = query.Where(p => p.PlanDate <= toDate.Value.Date);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(p => p.Status == status);
        }

        var list = await query.OrderByDescending(p => p.PlanDate).ThenByDescending(p => p.CreatedAt).ToListAsync();

        var dtos = list.Select(p => new TeacherLessonPlanDto(
            p.Id,
            p.TeacherId,
            p.Teacher?.FullName ?? "Unknown",
            p.Teacher?.EmployeeCode ?? "",
            p.PlanDate,
            p.BatchId,
            p.Batch?.Name,
            p.ClassSectionId,
            p.ClassSection != null ? $"{p.ClassSection.Class?.Name} - {p.ClassSection.Name}" : null,
            p.SubjectId,
            p.SubjectName,
            p.ChapterTopic,
            p.LearningObjectives,
            p.TeachingMethodology,
            p.HomeworkAssigned,
            p.Status,
            p.CompletionPercentage,
            p.StudentResponse,
            p.Remarks,
            p.PrincipalFeedback,
            p.CreatedAt
        ));

        return Ok(dtos);
    }

    [HttpPost("lesson-plans")]
    public async Task<ActionResult<TeacherLessonPlanDto>> CreateLessonPlan([FromBody] CreateTeacherLessonPlanDto dto)
    {
        var teacher = await _db.Teachers.FindAsync(dto.TeacherId);
        if (teacher == null) return BadRequest(new { message = "Teacher not found." });

        var plan = new TeacherLessonPlan
        {
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId,
            TeacherId = dto.TeacherId,
            PlanDate = dto.PlanDate.Date,
            BatchId = dto.BatchId,
            ClassSectionId = dto.ClassSectionId,
            SubjectId = dto.SubjectId,
            SubjectName = dto.SubjectName,
            ChapterTopic = dto.ChapterTopic,
            LearningObjectives = dto.LearningObjectives,
            TeachingMethodology = dto.TeachingMethodology,
            HomeworkAssigned = dto.HomeworkAssigned,
            Status = dto.Status ?? "Completed",
            CompletionPercentage = dto.CompletionPercentage ?? "100%",
            StudentResponse = dto.StudentResponse,
            Remarks = dto.Remarks
        };

        _db.TeacherLessonPlans.Add(plan);
        await _db.SaveChangesAsync();

        var created = await _db.TeacherLessonPlans
            .Include(p => p.Teacher)
            .Include(p => p.Batch)
            .Include(p => p.ClassSection).ThenInclude(cs => cs!.Class)
            .FirstAsync(p => p.Id == plan.Id);

        return Ok(new TeacherLessonPlanDto(
            created.Id,
            created.TeacherId,
            created.Teacher?.FullName ?? "",
            created.Teacher?.EmployeeCode ?? "",
            created.PlanDate,
            created.BatchId,
            created.Batch?.Name,
            created.ClassSectionId,
            created.ClassSection != null ? $"{created.ClassSection.Class?.Name} - {created.ClassSection.Name}" : null,
            created.SubjectId,
            created.SubjectName,
            created.ChapterTopic,
            created.LearningObjectives,
            created.TeachingMethodology,
            created.HomeworkAssigned,
            created.Status,
            created.CompletionPercentage,
            created.StudentResponse,
            created.Remarks,
            created.PrincipalFeedback,
            created.CreatedAt
        ));
    }

    [HttpPut("lesson-plans/{id}")]
    public async Task<IActionResult> UpdateLessonPlan(Guid id, [FromBody] UpdateTeacherLessonPlanDto dto)
    {
        var plan = await _db.TeacherLessonPlans.FindAsync(id);
        if (plan == null) return NotFound();

        if (dto.ChapterTopic != null) plan.ChapterTopic = dto.ChapterTopic;
        if (dto.LearningObjectives != null) plan.LearningObjectives = dto.LearningObjectives;
        if (dto.HomeworkAssigned != null) plan.HomeworkAssigned = dto.HomeworkAssigned;
        if (dto.Status != null) plan.Status = dto.Status;
        if (dto.CompletionPercentage != null) plan.CompletionPercentage = dto.CompletionPercentage;
        if (dto.StudentResponse != null) plan.StudentResponse = dto.StudentResponse;
        if (dto.Remarks != null) plan.Remarks = dto.Remarks;
        if (dto.PrincipalFeedback != null) plan.PrincipalFeedback = dto.PrincipalFeedback;
        if (dto.SubjectName != null) plan.SubjectName = dto.SubjectName;
        if (dto.SubjectId.HasValue) plan.SubjectId = dto.SubjectId;
        plan.BatchId = dto.BatchId;
        plan.ClassSectionId = dto.ClassSectionId;
        plan.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Lesson plan updated successfully." });
    }

    [HttpDelete("lesson-plans/{id}")]
    public async Task<IActionResult> DeleteLessonPlan(Guid id)
    {
        var plan = await _db.TeacherLessonPlans.FindAsync(id);
        if (plan == null) return NotFound();

        _db.TeacherLessonPlans.Remove(plan);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Lesson plan deleted successfully." });
    }

    // =========================================================================
    // PART 2: TEACHER COMPLIANCE & KYC DOCUMENTS
    // =========================================================================

    [HttpGet("{id}/documents")]
    public async Task<ActionResult<IEnumerable<TeacherDocumentDto>>> GetTeacherDocuments(Guid id)
    {
        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound();

        var docs = await _db.TeacherDocuments
            .Where(d => d.TeacherId == id)
            .OrderByDescending(d => d.CreatedAt)
            .ToListAsync();

        var dtos = docs.Select(d => new TeacherDocumentDto(
            d.Id,
            d.TeacherId,
            teacher.FullName,
            d.DocumentType,
            d.Title,
            d.DocumentNumber,
            d.FileUrl,
            d.FileName,
            d.VerificationStatus,
            d.VerifiedBy,
            d.VerifiedAt,
            d.ExpiryDate,
            d.Remarks,
            d.CreatedAt
        ));

        return Ok(dtos);
    }

    [HttpPost("{id}/documents")]
    public async Task<ActionResult<TeacherDocumentDto>> AddTeacherDocument(Guid id, [FromBody] CreateTeacherDocumentDto dto)
    {
        var teacher = await _db.Teachers.FindAsync(id);
        if (teacher == null) return NotFound();

        var doc = new TeacherDocument
        {
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId,
            TeacherId = id,
            DocumentType = dto.DocumentType,
            Title = dto.Title,
            DocumentNumber = dto.DocumentNumber,
            FileUrl = dto.FileUrl,
            FileName = dto.FileName,
            VerificationStatus = "Pending",
            ExpiryDate = dto.ExpiryDate,
            Remarks = dto.Remarks
        };

        _db.TeacherDocuments.Add(doc);
        await _db.SaveChangesAsync();

        return Ok(new TeacherDocumentDto(
            doc.Id,
            doc.TeacherId,
            teacher.FullName,
            doc.DocumentType,
            doc.Title,
            doc.DocumentNumber,
            doc.FileUrl,
            doc.FileName,
            doc.VerificationStatus,
            doc.VerifiedBy,
            doc.VerifiedAt,
            doc.ExpiryDate,
            doc.Remarks,
            doc.CreatedAt
        ));
    }

    [HttpPut("{id}/documents/{docId}/verify")]
    public async Task<IActionResult> VerifyTeacherDocument(Guid id, Guid docId, [FromBody] VerifyTeacherDocumentDto dto)
    {
        var doc = await _db.TeacherDocuments.FirstOrDefaultAsync(d => d.Id == docId && d.TeacherId == id);
        if (doc == null) return NotFound();

        doc.VerificationStatus = dto.VerificationStatus;
        doc.Remarks = dto.Remarks ?? doc.Remarks;
        if (dto.VerificationStatus == "Verified")
        {
            doc.VerifiedBy = User.Identity?.Name ?? "Admin";
            doc.VerifiedAt = DateTime.UtcNow;
        }
        else
        {
            doc.VerifiedBy = null;
            doc.VerifiedAt = null;
        }
        doc.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Document marked as {dto.VerificationStatus}." });
    }

    [HttpDelete("{id}/documents/{docId}")]
    public async Task<IActionResult> DeleteTeacherDocument(Guid id, Guid docId)
    {
        var doc = await _db.TeacherDocuments.FirstOrDefaultAsync(d => d.Id == docId && d.TeacherId == id);
        if (doc == null) return NotFound();

        _db.TeacherDocuments.Remove(doc);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Document deleted successfully." });
    }

    // =========================================================================
    // PART 2: STAFF ID CARDS GENERATOR
    // =========================================================================

    [HttpGet("id-cards")]
    public async Task<ActionResult<IEnumerable<TeacherIdCardDto>>> GetIdCards([FromQuery] Guid? teacherId)
    {
        var branch = await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == _currentUser.BranchId);
        var tenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        string institutionName = tenant?.Name ?? "Coaching & School ERP";
        string? branchName = branch?.Name;
        string? instAddress = branch?.Address ?? tenant?.Address;
        string? instPhone = branch?.ContactPhone ?? tenant?.ContactPhone;
        string? affCode = branch?.Code ?? "EMP-STAFF";

        var query = _db.Teachers.AsNoTracking().Where(t => t.IsActive);
        if (teacherId.HasValue)
        {
            query = query.Where(t => t.Id == teacherId.Value);
        }

        var teachers = await query.OrderBy(t => t.FullName).ToListAsync();

        var cards = teachers.Select(t =>
        {
            string qrData = $"ID:{t.EmployeeCode}|NAME:{t.FullName}|DESIG:{t.Specialization ?? "Faculty"}|PHONE:{t.PhoneNumber}|JOIN:{t.JoiningDate:dd-MMM-yyyy}";
            return new TeacherIdCardDto(
                t.Id,
                t.FullName,
                t.EmployeeCode,
                t.Specialization ?? "Faculty / Teacher",
                t.Specialization,
                t.Qualification,
                t.PhoneNumber,
                t.WhatsAppPhone ?? t.PhoneNumber,
                "B+",
                t.Email,
                t.Address,
                t.JoiningDate,
                t.PhotoUrl,
                institutionName,
                branchName,
                instAddress,
                instPhone,
                affCode,
                qrData,
                tenant?.ProfilePhoto
            );
        });

        return Ok(cards);
    }

    // =========================================================================
    // PART 3: ADVANCED HRMS PAYROLL LOCK, BANK EXPORT, ACCRUAL & AUDIT AGENT
    // =========================================================================

    [HttpGet("salary-payments/month-lock")]
    public async Task<ActionResult<TeacherPayrollMonthLockDto?>> GetMonthLock(
        [FromQuery] int month, [FromQuery] int year, [FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var lockRecord = await _db.TeacherPayrollMonthLocks.AsNoTracking()
            .Include(l => l.Branch)
            .FirstOrDefaultAsync(l => l.TenantId == tenantId && l.Month == month && l.Year == year &&
                                      (branchId == null ? l.BranchId == null : l.BranchId == branchId));

        if (lockRecord == null)
        {
            return Ok(new TeacherPayrollMonthLockDto(
                Guid.Empty, tenantId, branchId, null, month, year, false, null, null, null));
        }

        return Ok(new TeacherPayrollMonthLockDto(
            lockRecord.Id, lockRecord.TenantId, lockRecord.BranchId, lockRecord.Branch?.Name,
            lockRecord.Month, lockRecord.Year, lockRecord.IsLocked, lockRecord.LockedAt,
            lockRecord.LockedBy, lockRecord.Remarks));
    }

    [HttpPost("salary-payments/toggle-month-lock")]
    public async Task<ActionResult<TeacherPayrollMonthLockDto>> ToggleMonthLock([FromBody] ToggleMonthLockDto dto)
    {
        var tenantId = _currentUser.TenantId;
        var lockRecord = await _db.TeacherPayrollMonthLocks
            .FirstOrDefaultAsync(l => l.TenantId == tenantId && l.Month == dto.Month && l.Year == dto.Year &&
                                      (dto.BranchId == null ? l.BranchId == null : l.BranchId == dto.BranchId));

        var userName = _currentUser.Username ?? "Administrator";
        if (lockRecord == null)
        {
            lockRecord = new TeacherPayrollMonthLock
            {
                TenantId = tenantId,
                BranchId = dto.BranchId,
                Month = dto.Month,
                Year = dto.Year,
                IsLocked = dto.Lock,
                LockedAt = dto.Lock ? DateTime.UtcNow : null,
                LockedBy = dto.Lock ? userName : null,
                Remarks = dto.Remarks,
                CreatedAt = DateTime.UtcNow
            };
            _db.TeacherPayrollMonthLocks.Add(lockRecord);
        }
        else
        {
            lockRecord.IsLocked = dto.Lock;
            lockRecord.LockedAt = dto.Lock ? DateTime.UtcNow : null;
            lockRecord.LockedBy = dto.Lock ? userName : null;
            lockRecord.Remarks = dto.Remarks;
        }

        await _db.SaveChangesAsync();

        return Ok(new TeacherPayrollMonthLockDto(
            lockRecord.Id, lockRecord.TenantId, lockRecord.BranchId, null,
            lockRecord.Month, lockRecord.Year, lockRecord.IsLocked, lockRecord.LockedAt,
            lockRecord.LockedBy, lockRecord.Remarks));
    }

    [HttpPut("{id}/upi")]
    public async Task<IActionResult> UpdateTeacherUpi(Guid id, [FromBody] UpdateTeacherUpiDto dto)
    {
        if (!await CanManageStaffAsync()) return Forbid();
        var teacher = await _db.Teachers.FirstOrDefaultAsync(t => t.Id == id && t.TenantId == _currentUser.TenantId);
        if (teacher == null) return NotFound(new { message = "Teacher not found." });

        var trimmed = dto.UpiId?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(trimmed) && !System.Text.RegularExpressions.Regex.IsMatch(trimmed, @"^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$"))
        {
            return BadRequest(new { message = "Invalid UPI ID format. Example: name@ybl or 9876543210@sbi" });
        }

        teacher.UpiId = string.IsNullOrEmpty(trimmed) ? null : trimmed;
        await _db.SaveChangesAsync();
        return Ok(new { upiId = teacher.UpiId, message = "UPI ID updated successfully." });
    }

    private sealed record BankNeftExportRow(
        string EmployeeCode,
        string EmployeeName,
        string AccountHolderName,
        string BankAccountNumber,
        string IFSCCode,
        string BankName,
        string Email,
        string PhoneNumber,
        decimal NetSalaryAmount,
        string PaymentDate,
        string PaymentMode,
        string TransactionRef,
        string Narration
    );

    private static string SanitizeBankText(string? raw, int maxLen = 40, bool alphaNumSpaceOnly = false)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var s = raw.Replace(",", " ").Replace("|", " ").Replace("\"", " ").Replace("\r", " ").Replace("\n", " ");
        if (alphaNumSpaceOnly)
        {
            s = new string(s.Select(c => char.IsLetterOrDigit(c) || c == ' ' ? c : ' ').ToArray());
        }
        s = System.Text.RegularExpressions.Regex.Replace(s.Trim(), @"\s+", " ");
        return s.Length > maxLen ? s[..maxLen].Trim() : s;
    }

    private IActionResult BuildBankNeftCsvResult(
        List<BankNeftExportRow> rows,
        string bankFormat,
        string debitAccountNo,
        string debitIfsc,
        string corporateLabel,
        int month,
        int year,
        string monthLabel,
        bool isPending)
    {
        var fmt = (bankFormat ?? "universal").Trim().ToLowerInvariant();
        var monthShort = new DateTime(year, month, 1).ToString("MMMyyyy").ToUpperInvariant();
        var prefixTag = isPending ? "Pending_" : "";
        var sb = new System.Text.StringBuilder();

        if (fmt == "sbi")
        {
            sb.AppendLine($"FILEHDR,{corporateLabel},{year}{month:D2}01,N,SALARY_{monthShort}");
            sb.AppendLine("PaymentType,PayeeIFSC,DebitAccountNo,ReceiverIFSC,BeneficiaryAccountNo,Currency,Amount,Remarks,BeneficiaryName,Email,Mobile");
            foreach (var r in rows)
            {
                string payType = r.IFSCCode.StartsWith("SBIN", StringComparison.OrdinalIgnoreCase) ? "FT" : "NEFT";
                string rem = SanitizeBankText($"SAL {monthShort} {r.EmployeeCode} {r.EmployeeName}", 40, true);
                string benName = SanitizeBankText(r.AccountHolderName, 40, true);
                string email = SanitizeBankText(r.Email, 80);
                string mob = SanitizeBankText(r.PhoneNumber, 20);
                sb.AppendLine($"{payType},{r.IFSCCode},{debitAccountNo},{r.IFSCCode},{r.BankAccountNumber},INR,{r.NetSalaryAmount:F2},{rem},{benName},{email},{mob}");
            }
            var bytes = System.Text.Encoding.UTF8.GetBytes(sb.ToString());
            return File(bytes, "text/csv", $"IMSERP_{prefixTag}SBI_CMP_Salary_{year}_{month:D2}.csv");
        }

        if (fmt == "hdfc")
        {
            decimal totalNet = rows.Sum(r => r.NetSalaryAmount);
            string hdfcDebitIfsc = !string.IsNullOrWhiteSpace(debitIfsc) ? debitIfsc : "HDFC0000001";
            sb.AppendLine($"FILEHDR|{corporateLabel}|{year}{month:D2}01");
            sb.AppendLine($"{hdfcDebitIfsc}|{debitAccountNo}|INR|DR|{totalNet:F2}|SALARY {monthShort}");
            foreach (var r in rows)
            {
                string part = SanitizeBankText($"SAL {monthShort} {r.EmployeeCode} {r.AccountHolderName}", 30, true);
                sb.AppendLine($"{r.IFSCCode}|{r.BankAccountNumber}|INR|CR|{r.NetSalaryAmount:F2}|{part}");
            }
            var bytes = System.Text.Encoding.UTF8.GetBytes(sb.ToString());
            return File(bytes, "text/plain", $"IMSERP_{prefixTag}HDFC_ENet_Salary_{year}_{month:D2}.txt");
        }

        if (fmt == "icici")
        {
            sb.AppendLine("TransactionType,DebitAccountNo,BeneficiaryName,BeneficiaryAccountNo,IFSCCode,Amount,EmailOrMobile,Remarks");
            foreach (var r in rows)
            {
                string netType = r.IFSCCode.StartsWith("ICIC", StringComparison.OrdinalIgnoreCase) ? "WIB" : "NFT";
                string benName = SanitizeBankText(r.AccountHolderName, 32, true);
                string contact = !string.IsNullOrWhiteSpace(r.Email) ? SanitizeBankText(r.Email, 60) : SanitizeBankText(r.PhoneNumber, 20);
                string rem = SanitizeBankText($"SAL {monthShort} {r.EmployeeCode}", 30, true);
                sb.AppendLine($"{netType},{debitAccountNo},{benName},{r.BankAccountNumber},{r.IFSCCode},{r.NetSalaryAmount:F2},{contact},{rem}");
            }
            var bytes = System.Text.Encoding.UTF8.GetBytes(sb.ToString());
            return File(bytes, "text/csv", $"IMSERP_{prefixTag}ICICI_CIB_Salary_{year}_{month:D2}.csv");
        }

        if (isPending)
        {
            sb.AppendLine("SrNo,EmployeeCode,EmployeeName,AccountHolderName,BankAccountNumber,IFSCCode,BankName,NetSalaryAmount,PaymentMonthYear,Status,Narration");
            int sr = 1;
            foreach (var r in rows)
            {
                sb.AppendLine($"{sr},{r.EmployeeCode},{r.EmployeeName},{r.AccountHolderName},{r.BankAccountNumber},{r.IFSCCode},{r.BankName},{r.NetSalaryAmount:F2},{monthLabel},Pending_For_NEFT,{r.Narration}");
                sr++;
            }
            var bytes = System.Text.Encoding.UTF8.GetBytes(sb.ToString());
            return File(bytes, "text/csv", $"IMSERP_Pending_Salary_NEFT_{year}_{month:D2}.csv");
        }

        sb.AppendLine("SrNo,EmployeeCode,EmployeeName,BankAccountNumber,IFSCCode,BankName,NetSalaryAmount,PaymentMonthYear,PaymentDate,PaymentMode,TransactionRef,Narration");
        int srNo = 1;
        foreach (var r in rows)
        {
            sb.AppendLine($"{srNo},{r.EmployeeCode},{r.EmployeeName},{r.BankAccountNumber},{r.IFSCCode},{r.BankName},{r.NetSalaryAmount:F2},{monthLabel},{r.PaymentDate},{r.PaymentMode},{r.TransactionRef},{r.Narration}");
            srNo++;
        }
        var paidBytes = System.Text.Encoding.UTF8.GetBytes(sb.ToString());
        return File(paidBytes, "text/csv", $"IMSERP_Salary_NEFT_{year}_{month:D2}.csv");
    }

    [HttpGet("salary-payments/bank-export")]
    public async Task<IActionResult> ExportBankNeftAdvice(
        [FromQuery] int month,
        [FromQuery] int year,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string mode = "paid",
        [FromQuery] string? teacherIds = null,
        [FromQuery] string bankFormat = "universal")
    {
        var tenantId = _currentUser.TenantId;
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var exportMode = (mode ?? "paid").Trim().ToLowerInvariant();
        string monthLabel = new DateTime(year, month, 1).ToString("MMMM yyyy");

        var effectiveBranchId = (branchId.HasValue && branchId.Value != Guid.Empty) ? branchId : _currentUser.BranchId;
        var activeBranch = effectiveBranchId.HasValue
            ? await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == effectiveBranchId.Value && b.TenantId == tenantId)
            : null;
        var activeTenant = await _db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == tenantId);

        string debitAccountNo = !string.IsNullOrWhiteSpace(activeBranch?.BankAccountNumber)
            ? activeBranch.BankAccountNumber.Trim()
            : (!string.IsNullOrWhiteSpace(activeTenant?.BankAccountNumber) ? activeTenant.BankAccountNumber.Trim() : "SCHOOL_DEBIT_AC_MISSING");
        string debitIfsc = !string.IsNullOrWhiteSpace(activeBranch?.BankIfscCode)
            ? activeBranch.BankIfscCode.Trim().ToUpperInvariant()
            : (!string.IsNullOrWhiteSpace(activeTenant?.BankIfscCode) ? activeTenant.BankIfscCode.Trim().ToUpperInvariant() : "");
        string corporateLabel = SanitizeBankText(!string.IsNullOrWhiteSpace(activeTenant?.Code) ? activeTenant.Code : (activeTenant?.Name ?? "SCHOOL"), 20, true);

        if (exportMode == "pending")
        {
            if (!await CanManageStaffAsync()) return Forbid();

            HashSet<Guid>? selectedIdSet = null;
            if (!string.IsNullOrWhiteSpace(teacherIds))
            {
                selectedIdSet = new HashSet<Guid>();
                foreach (var part in teacherIds.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                {
                    if (Guid.TryParse(part, out var parsedId)) selectedIdSet.Add(parsedId);
                }
                if (selectedIdSet.Count == 0) selectedIdSet = null;
            }

            var settledTeacherIds = _db.TeacherFnFSettlements
                .Where(s => s.Status == "Settled" || s.Status == "Approved" || s.Status == "Completed")
                .Select(s => s.TeacherId);

            var teachersQuery = _db.Teachers
                .AsNoTracking()
                .Include(t => t.Salaries)
                .Where(t => t.TenantId == tenantId &&
                            t.IsActive &&
                            t.EmploymentType != "Deleted" &&
                            !settledTeacherIds.Contains(t.Id) &&
                            (!t.LeavingDate.HasValue || t.LeavingDate.Value.Date >= DateTime.UtcNow.Date));

            if (branchId.HasValue && branchId.Value != Guid.Empty)
            {
                teachersQuery = teachersQuery.Where(t => t.BranchId == branchId.Value);
            }
            if (selectedIdSet != null)
            {
                teachersQuery = teachersQuery.Where(t => selectedIdSet.Contains(t.Id));
            }

            var activeTeachers = await teachersQuery.OrderBy(t => t.FullName).ToListAsync();
            var paidTeacherIds = (await _db.TeacherSalaryPayments
                .AsNoTracking()
                .Where(p => p.TenantId == tenantId && p.PaymentMonth == month && p.PaymentYear == year)
                .Select(p => p.TeacherId)
                .ToListAsync()).ToHashSet();

            var monthStart = new DateTime(year, month, 1);
            var monthEnd = new DateTime(year, month, DateTime.DaysInMonth(year, month));
            var declaredHolidays = await _db.Holidays.AsNoTracking()
                .Where(h => h.IsActive && h.StartDate.Date <= monthEnd && h.EndDate.Date >= monthStart)
                .ToListAsync();

            var pendingRows = new List<BankNeftExportRow>();
            foreach (var t in activeTeachers)
            {
                if (paidTeacherIds.Contains(t.Id)) continue;
                var preview = await CalculateTeacherPayrollPreviewInternalAsync(t, month, year, declaredHolidays);
                if (preview == null || preview.GrossSalary <= 0 || preview.RecommendedNetPaid <= 0) continue;

                string empCode = t.EmployeeCode ?? "—";
                string empName = SanitizeBankText(t.FullName ?? "Unknown", 60);
                string holderName = SanitizeBankText(!string.IsNullOrWhiteSpace(t.BankAccountHolder) ? t.BankAccountHolder : (t.FullName ?? "Unknown"), 60);
                string bankAcc = !string.IsNullOrWhiteSpace(t.BankAccountNumber) ? t.BankAccountNumber.Trim() : "NOT_CONFIGURED";
                string ifsc = !string.IsNullOrWhiteSpace(t.BankIfscCode) ? t.BankIfscCode.Trim().ToUpperInvariant() : "NOT_CONFIGURED";
                string bankName = SanitizeBankText(!string.IsNullOrWhiteSpace(t.BankName) ? t.BankName : "NOT_CONFIGURED", 50);
                string narration = SanitizeBankText($"Salary {monthLabel} - {empCode} {empName}", 80);

                pendingRows.Add(new BankNeftExportRow(
                    empCode, empName, holderName, bankAcc, ifsc, bankName,
                    t.Email ?? "", t.PhoneNumber ?? "", preview.RecommendedNetPaid,
                    "", "Pending_For_NEFT", "", narration));
            }

            return BuildBankNeftCsvResult(pendingRows, bankFormat, debitAccountNo, debitIfsc, corporateLabel, month, year, monthLabel, true);
        }

        var paymentsQuery = _db.TeacherSalaryPayments
            .AsNoTracking()
            .Include(p => p.Teacher)
            .Where(p => p.TenantId == tenantId && p.PaymentMonth == month && p.PaymentYear == year);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            paymentsQuery = paymentsQuery.Where(p => p.BranchId == branchId.Value || (p.Teacher != null && p.Teacher.BranchId == branchId.Value));
        }

        var payments = await paymentsQuery.OrderBy(p => p.Teacher != null ? p.Teacher.FullName : "").ToListAsync();

        var paidRows = new List<BankNeftExportRow>();
        foreach (var p in payments)
        {
            var t = p.Teacher;
            string empCode = t?.EmployeeCode ?? "—";
            string empName = SanitizeBankText(t?.FullName ?? "Unknown", 60);
            string holderName = SanitizeBankText(!string.IsNullOrWhiteSpace(t?.BankAccountHolder) ? t!.BankAccountHolder : (t?.FullName ?? "Unknown"), 60);
            string bankAcc = !string.IsNullOrWhiteSpace(t?.BankAccountNumber) ? t!.BankAccountNumber.Trim() : "NOT_CONFIGURED";
            string ifsc = !string.IsNullOrWhiteSpace(t?.BankIfscCode) ? t!.BankIfscCode.Trim().ToUpperInvariant() : "NOT_CONFIGURED";
            string bankName = SanitizeBankText(!string.IsNullOrWhiteSpace(t?.BankName) ? t!.BankName : "NOT_CONFIGURED", 50);
            string payDate = p.PaymentDate.ToString("yyyy-MM-dd");
            string payMode = p.PaymentMode.ToString();
            string txnRef = SanitizeBankText(p.TransactionRef ?? p.ReceiptNumber, 50);
            string narration = SanitizeBankText($"Salary for {monthLabel} - {empName}", 80);

            paidRows.Add(new BankNeftExportRow(
                empCode, empName, holderName, bankAcc, ifsc, bankName,
                t?.Email ?? "", t?.PhoneNumber ?? "", p.NetPaid,
                payDate, payMode, txnRef, narration));
        }

        return BuildBankNeftCsvResult(paidRows, bankFormat, debitAccountNo, debitIfsc, corporateLabel, month, year, monthLabel, false);
    }

    [HttpPost("leaves/accrue-monthly")]
    public async Task<ActionResult<TriggerLeaveAccrualResultDto>> AccrueMonthlyLeaves([FromBody] TriggerLeaveAccrualRequestDto dto)
    {
        var tenantId = _currentUser.TenantId;
        int targetMonth = dto.Month ?? DateTime.UtcNow.Month;
        int targetYear = dto.Year ?? DateTime.UtcNow.Year;

        var policy = await GetOrCreateLeavePolicyAsync(tenantId);
        decimal clPerMonth = policy.MonthlyCasualLeaveAccrual > 0 ? policy.MonthlyCasualLeaveAccrual : 1.0m;
        decimal slPerMonth = policy.AnnualSickLeaveQuota > 0 ? Math.Round(policy.AnnualSickLeaveQuota / 12.0m, 2) : 0.83m;
        decimal elPerMonth = policy.AnnualEarnedLeaveQuota > 0 ? Math.Round(policy.AnnualEarnedLeaveQuota / 12.0m, 2) : 1.25m;

        var teachersQuery = _db.Teachers.Where(t => t.TenantId == tenantId && t.IsActive && t.EmploymentType != "Deleted");
        if (dto.BranchId.HasValue && dto.BranchId.Value != Guid.Empty)
        {
            teachersQuery = teachersQuery.Where(t => t.BranchId == dto.BranchId.Value);
        }

        var teachers = await teachersQuery.ToListAsync();

        var existingLogs = await _db.TeacherLeaveAccrualLogs
            .Where(l => l.TenantId == tenantId && l.Month == targetMonth && l.Year == targetYear)
            .ToDictionaryAsync(l => l.TeacherId);

        int processedCount = 0;
        decimal totalCl = 0m, totalSl = 0m, totalEl = 0m;
        var now = DateTime.UtcNow;

        foreach (var t in teachers)
        {
            decimal staffCl = clPerMonth;
            decimal staffSl = slPerMonth;
            decimal staffEl = elPerMonth;

            if (t.JoiningDate.Year == targetYear && t.JoiningDate.Month == targetMonth)
            {
                int daysInM = DateTime.DaysInMonth(targetYear, targetMonth);
                int remainingDays = Math.Max(1, daysInM - t.JoiningDate.Day + 1);
                decimal ratio = (decimal)remainingDays / daysInM;
                staffCl = Math.Round(clPerMonth * ratio, 2);
                staffSl = Math.Round(slPerMonth * ratio, 2);
                staffEl = Math.Round(elPerMonth * ratio, 2);
            }
            else if (t.JoiningDate > new DateTime(targetYear, targetMonth, DateTime.DaysInMonth(targetYear, targetMonth)))
            {
                continue;
            }

            if (existingLogs.TryGetValue(t.Id, out var existingLog))
            {
                existingLog.CasualLeaveAdded = staffCl;
                existingLog.SickLeaveAdded = staffSl;
                existingLog.EarnedLeaveAdded = staffEl;
                existingLog.AccruedAt = now;
                existingLog.Remarks = $"Monthly auto-accrual re-synced ({staffCl} CL, {staffSl} SL, {staffEl} EL)";
            }
            else
            {
                var log = new TeacherLeaveAccrualLog
                {
                    TenantId = tenantId,
                    TeacherId = t.Id,
                    Month = targetMonth,
                    Year = targetYear,
                    CasualLeaveAdded = staffCl,
                    SickLeaveAdded = staffSl,
                    EarnedLeaveAdded = staffEl,
                    Remarks = $"Monthly auto-accrual ({staffCl} CL, {staffSl} SL, {staffEl} EL)",
                    AccruedAt = now
                };
                _db.TeacherLeaveAccrualLogs.Add(log);
            }

            totalCl += staffCl;
            totalSl += staffSl;
            totalEl += staffEl;
            processedCount++;
        }

        await _db.SaveChangesAsync();

        string monthName = new DateTime(targetYear, targetMonth, 1).ToString("MMMM yyyy");
        return Ok(new TriggerLeaveAccrualResultDto(
            targetMonth, targetYear, processedCount, totalCl, totalSl, totalEl,
            $"Successfully accrued monthly leaves for {processedCount} staff member(s) for {monthName} (+{totalCl:F1} CL, +{totalSl:F1} SL, +{totalEl:F1} EL)."));
    }

    [HttpGet("leaves/accrual-logs")]
    public async Task<ActionResult<List<TeacherLeaveAccrualLogDto>>> GetLeaveAccrualLogs(
        [FromQuery] int? month = null, [FromQuery] int? year = null, [FromQuery] Guid? teacherId = null)
    {
        var tenantId = _currentUser.TenantId;
        var query = _db.TeacherLeaveAccrualLogs
            .AsNoTracking()
            .Include(l => l.Teacher)
            .Where(l => l.TenantId == tenantId);

        if (month.HasValue && month.Value > 0) query = query.Where(l => l.Month == month.Value);
        if (year.HasValue && year.Value > 0) query = query.Where(l => l.Year == year.Value);

        var user = await GetCurrentUserWithRoleAsync();
        var isAdminOrHR = await CanManageSubModuleAsync(user, "/teachers/leaves", MenuPermissionOperation.View, MenuPermissionOperation.Edit, MenuPermissionOperation.Delete);
        if (!isAdminOrHR && user != null)
        {
            var linked = await _db.Teachers.AsNoTracking().FirstOrDefaultAsync(t => t.TenantId == tenantId && (
                t.UserId == user.Id || 
                (user.Email != null && t.Email == user.Email) ||
                (user.FullName != null && t.FullName == user.FullName)));
            if (linked != null)
            {
                query = query.Where(l => l.TeacherId == linked.Id);
            }
            else
            {
                return Ok(new List<TeacherLeaveAccrualLogDto>());
            }
        }
        else if (teacherId.HasValue && teacherId.Value != Guid.Empty)
        {
            query = query.Where(l => l.TeacherId == teacherId.Value);
        }

        var list = await query
            .OrderByDescending(l => l.Year).ThenByDescending(l => l.Month)
            .Select(l => new TeacherLeaveAccrualLogDto(
                l.Id, l.TeacherId, l.Teacher != null ? l.Teacher.FullName : "Unknown",
                l.Teacher != null ? l.Teacher.EmployeeCode : "—",
                l.Month, l.Year, l.CasualLeaveAdded, l.SickLeaveAdded, l.EarnedLeaveAdded,
                l.Remarks, l.AccruedAt
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("payroll/audit")]
    public async Task<ActionResult<PayrollAuditSummaryDto>> RunPayrollAudit(
        [FromQuery] int month = 0, [FromQuery] int year = 0, [FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;
        if (month == 0) month = DateTime.UtcNow.Month;
        if (year == 0) year = DateTime.UtcNow.Year;

        var teachersQuery = _db.Teachers
            .AsNoTracking()
            .Include(t => t.Salaries)
            .Where(t => t.TenantId == tenantId && t.IsActive && t.EmploymentType != "Deleted");

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            teachersQuery = teachersQuery.Where(t => t.BranchId == branchId.Value);
        }

        var teachers = await teachersQuery.ToListAsync();
        var existingPayments = await _db.TeacherSalaryPayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.PaymentMonth == month && p.PaymentYear == year)
            .ToDictionaryAsync(p => p.TeacherId);

        var issues = new List<PayrollAuditIssueDto>();
        int readyCount = 0;

        int totalStaffScore = 0;

        foreach (var t in teachers)
        {
            int staffScore = 100;
            bool staffHasCritical = false;
            var activeSalary = t.Salaries.FirstOrDefault(s => s.IsActive);

            // 1. Unconfigured salary structure
            if (activeSalary == null || activeSalary.GrossSalary <= 0)
            {
                issues.Add(new PayrollAuditIssueDto(
                    "Critical", "SalaryStructure", t.Id, t.FullName, t.EmployeeCode,
                    $"Salary structure not configured or gross is ₹0.",
                    "Configure basic salary and allowances in Salary Structure before running disbursal."
                ));
                staffHasCritical = true;
                staffScore -= 50;
            }

            // 2. Missing Bank Details (Direct NEFT transfer blocker)
            if (string.IsNullOrWhiteSpace(t.BankAccountNumber) || string.IsNullOrWhiteSpace(t.BankIfscCode))
            {
                issues.Add(new PayrollAuditIssueDto(
                    "Warning", "Banking", t.Id, t.FullName, t.EmployeeCode,
                    $"Missing bank account number or IFSC code.",
                    "Update staff bank details in Staff Directory to allow automated bank advice export."
                ));
                staffScore -= 15;
            }

            // 3. Missing Statutory Identifiers (PAN/Aadhaar in KYC Documents)
            bool hasKyc = await _db.TeacherDocuments.AsNoTracking()
                .AnyAsync(d => d.TeacherId == t.Id && (d.DocumentType == "PAN" || d.DocumentType == "Aadhaar"));
            if (!hasKyc)
            {
                issues.Add(new PayrollAuditIssueDto(
                    "Warning", "Compliance", t.Id, t.FullName, t.EmployeeCode,
                    $"Neither PAN nor Aadhaar KYC document has been uploaded.",
                    "Upload government tax/identity KYC documents in Teacher Documents for statutory compliance."
                ));
                staffScore -= 10;
            }

            // 4. Duplicate payment check
            if (existingPayments.ContainsKey(t.Id))
            {
                issues.Add(new PayrollAuditIssueDto(
                    "Info", "PaymentStatus", t.Id, t.FullName, t.EmployeeCode,
                    $"Salary already disbursed for this month ({existingPayments[t.Id].ReceiptNumber}).",
                    "No action required; payment record is frozen."
                ));
            }
            else if (!staffHasCritical)
            {
                readyCount++;
            }

            totalStaffScore += Math.Max(0, staffScore);
        }

        int criticalCount = issues.Count(i => i.Severity == "Critical");
        int warningCount = issues.Count(i => i.Severity == "Warning");
        int totalStaff = teachers.Count;

        int healthScore = totalStaff > 0
            ? (int)Math.Round((double)totalStaffScore / totalStaff)
            : 100;

        return Ok(new PayrollAuditSummaryDto(
            month, year, healthScore, totalStaff, readyCount, criticalCount, warningCount, issues
        ));
    }

    // =========================================================================
    // 🏢 STAFF DEPARTMENT MASTER CRUD (100% MULTI-TENANT & BRANCH-ISOLATED)
    // =========================================================================

    [HttpGet("departments")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<StaffDepartmentDto>>> GetDepartments(
        [FromQuery] bool includeInactive = false,
        [FromQuery] Guid? branchId = null)
    {
        var query = _db.StaffDepartments
            .AsNoTracking()
            .Include(d => d.Branch)
            .AsQueryable();

        if (!includeInactive)
        {
            query = query.Where(d => d.IsActive);
        }

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(d => d.BranchId == null || d.BranchId == branchId.Value);
        }

        var departments = await query
            .OrderBy(d => d.Name)
            .ToListAsync();

        var staffCountsRaw = await _db.Teachers
            .AsNoTracking()
            .Where(t => !string.IsNullOrWhiteSpace(t.Department))
            .GroupBy(t => t.Department!.Trim().ToLower())
            .Select(g => new { DeptKey = g.Key, Count = g.Count() })
            .ToListAsync();

        var countMap = staffCountsRaw.ToDictionary(x => x.DeptKey, x => x.Count);

        var result = departments.Select(d => new StaffDepartmentDto(
            d.Id,
            d.TenantId,
            d.BranchId,
            d.Branch?.Name,
            d.Name,
            d.Code,
            d.Description,
            d.IsActive,
            countMap.TryGetValue(d.Name.Trim().ToLower(), out var cnt) ? cnt : 0,
            d.CreatedAt,
            d.UpdatedAt
        )).ToList();

        return Ok(result);
    }

    [HttpPost("departments")]
    public async Task<ActionResult<StaffDepartmentDto>> CreateDepartment([FromBody] SaveStaffDepartmentDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Create))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Department name is required." });

        var normalizedName = dto.Name.Trim();
        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;

        var exists = await _db.StaffDepartments.AnyAsync(d =>
            d.Name.ToLower() == normalizedName.ToLower() &&
            (d.BranchId == targetBranchId || d.BranchId == null || targetBranchId == null));

        if (exists)
            return Conflict(new { message = $"Department '{normalizedName}' already exists." });

        var entity = new StaffDepartment
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            Name = normalizedName,
            Code = string.IsNullOrWhiteSpace(dto.Code) ? null : dto.Code.Trim().ToUpperInvariant(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.StaffDepartments.Add(entity);
        await _db.SaveChangesAsync();

        var branchName = entity.BranchId.HasValue
            ? (await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == entity.BranchId.Value))?.Name
            : null;

        return Ok(new StaffDepartmentDto(
            entity.Id,
            entity.TenantId,
            entity.BranchId,
            branchName,
            entity.Name,
            entity.Code,
            entity.Description,
            entity.IsActive,
            0,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }

    [HttpPut("departments/{id:guid}")]
    public async Task<ActionResult<StaffDepartmentDto>> UpdateDepartment(Guid id, [FromBody] SaveStaffDepartmentDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Edit))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Department name is required." });

        var entity = await _db.StaffDepartments
            .Include(d => d.Branch)
            .FirstOrDefaultAsync(d => d.Id == id);
        if (entity == null) return NotFound(new { message = "Department not found." });

        var oldName = entity.Name.Trim();
        var newName = dto.Name.Trim();

        var duplicate = await _db.StaffDepartments.AnyAsync(d =>
            d.Id != id &&
            d.Name.ToLower() == newName.ToLower() &&
            (d.BranchId == entity.BranchId || d.BranchId == null || entity.BranchId == null));

        if (duplicate)
            return Conflict(new { message = $"Another department named '{newName}' already exists." });

        entity.Name = newName;
        entity.Code = string.IsNullOrWhiteSpace(dto.Code) ? null : dto.Code.Trim().ToUpperInvariant();
        entity.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        entity.IsActive = dto.IsActive;
        if (dto.BranchId.HasValue || dto.BranchId == null)
        {
            entity.BranchId = dto.BranchId ?? entity.BranchId;
        }
        entity.UpdatedAt = DateTime.UtcNow;

        if (!string.Equals(oldName, newName, StringComparison.OrdinalIgnoreCase))
        {
            var affectedTeachers = await _db.Teachers
                .Where(t => !string.IsNullOrWhiteSpace(t.Department) && t.Department!.ToLower() == oldName.ToLower())
                .ToListAsync();
            foreach (var teacher in affectedTeachers)
            {
                teacher.Department = newName;
            }
        }

        await _db.SaveChangesAsync();

        var staffCount = await _db.Teachers
            .AsNoTracking()
            .CountAsync(t => !string.IsNullOrWhiteSpace(t.Department) && t.Department!.ToLower() == newName.ToLower());

        return Ok(new StaffDepartmentDto(
            entity.Id,
            entity.TenantId,
            entity.BranchId,
            entity.Branch?.Name,
            entity.Name,
            entity.Code,
            entity.Description,
            entity.IsActive,
            staffCount,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }

    [HttpDelete("departments/{id:guid}")]
    public async Task<ActionResult> DeleteDepartment(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Delete))
            return Forbid();

        var entity = await _db.StaffDepartments.FirstOrDefaultAsync(d => d.Id == id);
        if (entity == null) return NotFound(new { message = "Department not found." });

        var activeStaffCount = await _db.Teachers
            .AsNoTracking()
            .CountAsync(t => t.IsActive && !string.IsNullOrWhiteSpace(t.Department) && t.Department!.ToLower() == entity.Name.Trim().ToLower());

        if (activeStaffCount > 0)
        {
            return BadRequest(new
            {
                message = $"Cannot delete department '{entity.Name}' because {activeStaffCount} active staff member(s) are assigned to it. Deactivate it or reassign staff first."
            });
        }

        _db.StaffDepartments.Remove(entity);
        await _db.SaveChangesAsync();

        return Ok(new { message = $"Department '{entity.Name}' deleted successfully." });
    }

    // =========================================================================
    // 🏷️ STAFF CLASSIFICATION MASTER CRUD (100% MULTI-TENANT & BRANCH-ISOLATED)
    // =========================================================================

    [HttpGet("classifications")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<StaffClassificationDto>>> GetClassifications(
        [FromQuery] bool includeInactive = false,
        [FromQuery] Guid? branchId = null)
    {
        var query = _db.StaffClassifications
            .AsNoTracking()
            .Include(c => c.Branch)
            .AsQueryable();

        if (!includeInactive)
        {
            query = query.Where(c => c.IsActive);
        }

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(c => c.BranchId == null || c.BranchId == branchId.Value);
        }

        var classifications = await query
            .OrderBy(c => c.BaseStaffType)
            .ThenBy(c => c.Name)
            .ToListAsync();

        var staffCountsByCls = await _db.Teachers
            .AsNoTracking()
            .Where(t => t.ClassificationId.HasValue)
            .GroupBy(t => t.ClassificationId!.Value)
            .Select(g => new { ClassificationId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ClassificationId, x => x.Count);

        var result = classifications
            .GroupBy(c => c.Name.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .Select(c => new StaffClassificationDto(
            c.Id,
            c.TenantId,
            c.BranchId,
            c.Branch?.Name,
            c.Name,
            c.CodePrefix,
            c.BaseStaffType.ToString(),
            c.Description,
            c.IsActive,
            staffCountsByCls.TryGetValue(c.Id, out var cnt) ? cnt : 0,
            c.CreatedAt,
            c.UpdatedAt
        )).ToList();

        return Ok(result);
    }

    [HttpPost("classifications")]
    public async Task<ActionResult<StaffClassificationDto>> CreateClassification([FromBody] SaveStaffClassificationDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Create))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Classification name is required." });

        var normalizedName = dto.Name.Trim();
        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;

        var exists = await _db.StaffClassifications.AnyAsync(c =>
            c.Name.ToLower() == normalizedName.ToLower() &&
            (c.BranchId == targetBranchId || c.BranchId == null || targetBranchId == null));

        if (exists)
            return Conflict(new { message = $"Classification '{normalizedName}' already exists." });

        var baseType = Enum.TryParse<StaffType>(dto.BaseStaffType, true, out var parsed)
            ? parsed
            : StaffType.Teaching;

        var entity = new StaffClassification
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            Name = normalizedName,
            CodePrefix = string.IsNullOrWhiteSpace(dto.CodePrefix)
                ? (baseType == StaffType.Teaching ? "TCH" : "ADM")
                : dto.CodePrefix.Trim().ToUpperInvariant(),
            BaseStaffType = baseType,
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.StaffClassifications.Add(entity);
        await _db.SaveChangesAsync();

        var branchName = entity.BranchId.HasValue
            ? (await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == entity.BranchId.Value))?.Name
            : null;

        return Ok(new StaffClassificationDto(
            entity.Id,
            entity.TenantId,
            entity.BranchId,
            branchName,
            entity.Name,
            entity.CodePrefix,
            entity.BaseStaffType.ToString(),
            entity.Description,
            entity.IsActive,
            0,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }

    [HttpPut("classifications/{id:guid}")]
    public async Task<ActionResult<StaffClassificationDto>> UpdateClassification(Guid id, [FromBody] SaveStaffClassificationDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Edit))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Classification name is required." });

        var entity = await _db.StaffClassifications
            .Include(c => c.Branch)
            .FirstOrDefaultAsync(c => c.Id == id);
        if (entity == null) return NotFound(new { message = "Classification not found." });

        var newName = dto.Name.Trim();
        var duplicate = await _db.StaffClassifications.AnyAsync(c =>
            c.Id != id &&
            c.Name.ToLower() == newName.ToLower() &&
            (c.BranchId == entity.BranchId || c.BranchId == null || entity.BranchId == null));

        if (duplicate)
            return Conflict(new { message = $"Another classification named '{newName}' already exists." });

        var baseType = Enum.TryParse<StaffType>(dto.BaseStaffType, true, out var parsed)
            ? parsed
            : entity.BaseStaffType;

        entity.Name = newName;
        entity.CodePrefix = string.IsNullOrWhiteSpace(dto.CodePrefix)
            ? (baseType == StaffType.Teaching ? "TCH" : "ADM")
            : dto.CodePrefix.Trim().ToUpperInvariant();
        entity.BaseStaffType = baseType;
        entity.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        entity.IsActive = dto.IsActive;
        if (dto.BranchId.HasValue || dto.BranchId == null)
        {
            entity.BranchId = dto.BranchId ?? entity.BranchId;
        }
        entity.UpdatedAt = DateTime.UtcNow;

        // Keep linked staff StaffType synchronized with classification's BaseStaffType
        var linkedStaff = await _db.Teachers.Where(t => t.ClassificationId == id).ToListAsync();
        foreach (var t in linkedStaff)
        {
            t.StaffType = baseType;
        }

        await _db.SaveChangesAsync();

        var staffCount = await _db.Teachers.AsNoTracking().CountAsync(t => t.ClassificationId == id);
        return Ok(new StaffClassificationDto(
            entity.Id,
            entity.TenantId,
            entity.BranchId,
            entity.Branch?.Name,
            entity.Name,
            entity.CodePrefix,
            entity.BaseStaffType.ToString(),
            entity.Description,
            entity.IsActive,
            staffCount,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }

    [HttpDelete("classifications/{id:guid}")]
    public async Task<ActionResult> DeleteClassification(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Delete))
            return Forbid();

        var entity = await _db.StaffClassifications.FirstOrDefaultAsync(c => c.Id == id);
        if (entity == null) return NotFound(new { message = "Classification not found." });

        var activeStaffCount = await _db.Teachers
            .AsNoTracking()
            .CountAsync(t => t.IsActive && t.ClassificationId == id);

        if (activeStaffCount > 0)
        {
            return BadRequest(new
            {
                message = $"Cannot delete classification '{entity.Name}' because {activeStaffCount} active staff member(s) are assigned to it. Reassign staff first."
            });
        }

        _db.StaffClassifications.Remove(entity);
        await _db.SaveChangesAsync();

        return Ok(new { message = $"Classification '{entity.Name}' deleted successfully." });
    }

    // =========================================================================
    // 💼 STAFF DESIGNATION MASTER CRUD (100% MULTI-TENANT & BRANCH-ISOLATED)
    // =========================================================================

    [HttpGet("designations")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<StaffDesignationDto>>> GetDesignations(
        [FromQuery] bool includeInactive = false,
        [FromQuery] Guid? branchId = null)
    {
        var query = _db.StaffDesignations
            .AsNoTracking()
            .Include(d => d.Branch)
            .AsQueryable();

        if (!includeInactive)
        {
            query = query.Where(d => d.IsActive);
        }

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(d => d.BranchId == null || d.BranchId == branchId.Value);
        }

        var designations = await query
            .OrderBy(d => d.Name)
            .ToListAsync();

        var staffCountsRaw = await _db.Teachers
            .AsNoTracking()
            .Where(t => !string.IsNullOrWhiteSpace(t.Designation))
            .GroupBy(t => t.Designation!.Trim().ToLower())
            .Select(g => new { DesigKey = g.Key, Count = g.Count() })
            .ToListAsync();

        var countMap = staffCountsRaw.ToDictionary(x => x.DesigKey, x => x.Count);

        var result = designations
            .GroupBy(d => d.Name.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .Select(d => new StaffDesignationDto(
            d.Id,
            d.TenantId,
            d.BranchId,
            d.Branch?.Name,
            d.Name,
            d.Code,
            d.Description,
            d.IsActive,
            countMap.TryGetValue(d.Name.Trim().ToLower(), out var cnt) ? cnt : 0,
            d.CreatedAt,
            d.UpdatedAt
        )).ToList();

        return Ok(result);
    }

    [HttpPost("designations")]
    public async Task<ActionResult<StaffDesignationDto>> CreateDesignation([FromBody] SaveStaffDesignationDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Create))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Designation name is required." });

        var normalizedName = dto.Name.Trim();
        var targetBranchId = dto.BranchId ?? _currentUser.BranchId;

        var exists = await _db.StaffDesignations.AnyAsync(d =>
            d.Name.ToLower() == normalizedName.ToLower() &&
            (d.BranchId == targetBranchId || d.BranchId == null || targetBranchId == null));

        if (exists)
            return Conflict(new { message = $"Designation '{normalizedName}' already exists." });

        var entity = new StaffDesignation
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = targetBranchId,
            Name = normalizedName,
            Code = string.IsNullOrWhiteSpace(dto.Code) ? null : dto.Code.Trim().ToUpperInvariant(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.StaffDesignations.Add(entity);
        await _db.SaveChangesAsync();

        var branchName = entity.BranchId.HasValue
            ? (await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == entity.BranchId.Value))?.Name
            : null;

        return Ok(new StaffDesignationDto(
            entity.Id,
            entity.TenantId,
            entity.BranchId,
            branchName,
            entity.Name,
            entity.Code,
            entity.Description,
            entity.IsActive,
            0,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }

    [HttpPut("designations/{id:guid}")]
    public async Task<ActionResult<StaffDesignationDto>> UpdateDesignation(Guid id, [FromBody] SaveStaffDesignationDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Edit))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Designation name is required." });

        var entity = await _db.StaffDesignations
            .Include(d => d.Branch)
            .FirstOrDefaultAsync(d => d.Id == id);
        if (entity == null) return NotFound(new { message = "Designation not found." });

        var oldName = entity.Name.Trim();
        var newName = dto.Name.Trim();

        var duplicate = await _db.StaffDesignations.AnyAsync(d =>
            d.Id != id &&
            d.Name.ToLower() == newName.ToLower() &&
            (d.BranchId == entity.BranchId || d.BranchId == null || entity.BranchId == null));

        if (duplicate)
            return Conflict(new { message = $"Another designation named '{newName}' already exists." });

        entity.Name = newName;
        entity.Code = string.IsNullOrWhiteSpace(dto.Code) ? null : dto.Code.Trim().ToUpperInvariant();
        entity.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        entity.IsActive = dto.IsActive;
        if (dto.BranchId.HasValue || dto.BranchId == null)
        {
            entity.BranchId = dto.BranchId ?? entity.BranchId;
        }
        entity.UpdatedAt = DateTime.UtcNow;

        if (!string.Equals(oldName, newName, StringComparison.OrdinalIgnoreCase))
        {
            var affectedTeachers = await _db.Teachers
                .Where(t => !string.IsNullOrWhiteSpace(t.Designation) && t.Designation!.ToLower() == oldName.ToLower())
                .ToListAsync();
            foreach (var teacher in affectedTeachers)
            {
                teacher.Designation = newName;
            }
        }

        await _db.SaveChangesAsync();

        var staffCount = await _db.Teachers
            .AsNoTracking()
            .CountAsync(t => !string.IsNullOrWhiteSpace(t.Designation) && t.Designation!.ToLower() == newName.ToLower());

        return Ok(new StaffDesignationDto(
            entity.Id,
            entity.TenantId,
            entity.BranchId,
            entity.Branch?.Name,
            entity.Name,
            entity.Code,
            entity.Description,
            entity.IsActive,
            staffCount,
            entity.CreatedAt,
            entity.UpdatedAt
        ));
    }

    [HttpDelete("designations/{id:guid}")]
    public async Task<ActionResult> DeleteDesignation(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/teachers", MenuPermissionOperation.Delete))
            return Forbid();

        var entity = await _db.StaffDesignations.FirstOrDefaultAsync(d => d.Id == id);
        if (entity == null) return NotFound(new { message = "Designation not found." });

        var activeStaffCount = await _db.Teachers
            .AsNoTracking()
            .CountAsync(t => t.IsActive && !string.IsNullOrWhiteSpace(t.Designation) && t.Designation!.ToLower() == entity.Name.Trim().ToLower());

        if (activeStaffCount > 0)
        {
            return BadRequest(new
            {
                message = $"Cannot delete designation '{entity.Name}' because {activeStaffCount} active staff member(s) are assigned to it. Reassign or update staff first."
            });
        }

        _db.StaffDesignations.Remove(entity);
        await _db.SaveChangesAsync();

        return Ok(new { message = $"Designation '{entity.Name}' deleted successfully." });
    }
}
