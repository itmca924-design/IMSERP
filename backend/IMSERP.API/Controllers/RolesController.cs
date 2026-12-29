using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using IMSERP.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class RolesController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;
    private readonly ILogger<RolesController> _logger;
    private readonly IMenuPermissionService _menuPermissions;

    public RolesController(
        IIMSERPDbContext dbContext,
        ICurrentUserService currentUser,
        ILogger<RolesController> logger,
        IMenuPermissionService menuPermissions)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
        _logger = logger;
        _menuPermissions = menuPermissions;
    }

    [HttpGet]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<RoleDto>>> GetRoles([FromQuery] Guid? tenantId = null)
    {
        try
        {
            var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

            IQueryable<RoleEntity> rolesQuery = _dbContext.Roles;
            if (isSuperAdmin && tenantId.HasValue && tenantId.Value != Guid.Empty)
            {
                rolesQuery = _dbContext.Roles.IgnoreQueryFilters().Where(r => r.TenantId == tenantId.Value);
            }

            await MenuController.EnsureCoachingMenuItemsSeededAsync(_dbContext);
            await MenuController.EnsureAcademicRoutineMenuItemsSeededAsync(_dbContext);
            await MenuController.EnsureOnlineClassesMenuSeededAsync(_dbContext);
            await MenuController.EnsureQuickSettingsMenuItemsSeededAsync(_dbContext);
            await MenuController.EnsureCoCurricularMenuItemSeededAsync(_dbContext);

            var roles = await rolesQuery
                .AsNoTracking()
                .Include(r => r.RolePermissions)
                .ThenInclude(rp => rp.MenuItem)
                .OrderByDescending(r => r.Name == "Super Admin")
                .ThenBy(r => r.Name)
                .ToListAsync();

            var usersQuery = isSuperAdmin && tenantId.HasValue && tenantId.Value != Guid.Empty
                ? _dbContext.Users.IgnoreQueryFilters().Where(u => u.TenantId == tenantId.Value)
                : _dbContext.Users;

            var userCounts = await usersQuery
                .AsNoTracking()
                .Where(u => u.RoleId != null)
                .GroupBy(u => u.RoleId!.Value)
                .Select(g => new { RoleId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.RoleId, x => x.Count);

            var targetTenantId = (isSuperAdmin && tenantId.HasValue && tenantId.Value != Guid.Empty)
                ? tenantId.Value
                : _currentUser.TenantId;
            var tenantFilter = await GetTenantMenuVisibilityFilterAsync(targetTenantId);

            var result = roles.Select(r => new RoleDto(
                r.Id,
                r.Name,
                r.Description,
                r.IsActive,
                userCounts.TryGetValue(r.Id, out var count) ? count : 0,
                r.RolePermissions
                    .Where(rp => rp.MenuItem == null || IsMenuItemVisibleForTenant(rp.MenuItem, tenantFilter))
                    .Select(rp => new RolePermissionDto(
                    rp.Id,
                    rp.RoleId,
                    rp.MenuItemId,
                    rp.MenuItem?.Title ?? "",
                    rp.MenuItem?.RouteUrl,
                    rp.MenuItem?.Icon,
                    rp.MenuItem?.Module ?? "Master",
                    rp.CanView,
                    rp.CanCreate,
                    rp.CanEdit,
                    rp.CanDelete
                )).ToList()
            ));

            return Ok(result);
        }
        catch (SqlException sqlEx)
        {
            _logger.LogError(sqlEx, "SQL Server timeout or connectivity error in GetRoles");
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Database server is currently busy or the query timed out. Please retry." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in GetRoles");
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to load roles. Please try again." });
        }
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<RoleDto>> GetRoleById(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/roles", MenuPermissionOperation.View))
            return Forbid();

        try
        {
            var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

            var rolesQuery = isSuperAdmin ? _dbContext.Roles.IgnoreQueryFilters() : _dbContext.Roles;
            var rolePermissionsQuery = isSuperAdmin ? _dbContext.RolePermissions.IgnoreQueryFilters() : _dbContext.RolePermissions;
            var usersQuery = isSuperAdmin ? _dbContext.Users.IgnoreQueryFilters() : _dbContext.Users;

            var role = await rolesQuery
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.Id == id);

            if (role == null) return NotFound(new { message = $"Role with ID '{id}' was not found." });

            var userCount = await usersQuery
                .AsNoTracking()
                .CountAsync(u => u.RoleId == id);

            await MenuController.EnsureCoachingMenuItemsSeededAsync(_dbContext);
            await MenuController.EnsureAcademicRoutineMenuItemsSeededAsync(_dbContext);
            await MenuController.EnsureOnlineClassesMenuSeededAsync(_dbContext);
            await MenuController.EnsureQuickSettingsMenuItemsSeededAsync(_dbContext);
            await MenuController.EnsureCoCurricularMenuItemSeededAsync(_dbContext);

            var tenantFilter = await GetTenantMenuVisibilityFilterAsync(role.TenantId);
            var activeMenuItems = await _dbContext.MenuItems
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(m => m.IsActive && (!m.TenantId.HasValue || m.TenantId == role.TenantId))
                .OrderBy(m => m.SortOrder)
                .ThenBy(m => m.Title)
                .ToListAsync();

            var disabledParentIds = activeMenuItems
                .Where(m => m.ParentId == null && !string.IsNullOrEmpty(m.Module) && tenantFilter.DisabledModules.Contains(m.Module))
                .Select(m => m.Id)
                .ToHashSet();

            var allMenuItems = activeMenuItems
                .Where(m => IsMenuItemVisibleForTenant(m, tenantFilter) &&
                            (!m.ParentId.HasValue || !disabledParentIds.Contains(m.ParentId.Value)))
                .ToList();

            var rolePermissions = await rolePermissionsQuery
                .AsNoTracking()
                .Where(rp => rp.RoleId == id && rp.MenuItemId != Guid.Empty)
                .ToListAsync();

            var permissionsMap = rolePermissions
                .GroupBy(rp => rp.MenuItemId)
                .ToDictionary(g => g.Key, g => g.First());

            var permissionDtos = allMenuItems.Select(m => {
                if (permissionsMap.TryGetValue(m.Id, out var existing))
                {
                    return new RolePermissionDto(
                        existing.Id,
                        role.Id,
                        m.Id,
                        m.Title,
                        m.RouteUrl,
                        m.Icon,
                        m.Module,
                        existing.CanView,
                        existing.CanCreate,
                        existing.CanEdit,
                        existing.CanDelete
                    );
                }
                return new RolePermissionDto(
                    Guid.Empty,
                    role.Id,
                    m.Id,
                    m.Title,
                    m.RouteUrl,
                    m.Icon,
                    m.Module,
                    false, false, false, false
                );
            }).ToList();

            return Ok(new RoleDto(
                role.Id,
                role.Name,
                role.Description,
                role.IsActive,
                userCount,
                permissionDtos
            ));
        }
        catch (SqlException sqlEx)
        {
            _logger.LogError(sqlEx, "SQL Server timeout or connectivity error in GetRoleById for RoleId: {RoleId}", id);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Database server is currently busy or the query timed out. Please retry." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in GetRoleById for RoleId: {RoleId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to load role details. Please try again." });
        }
    }

    [HttpPost]
    public async Task<ActionResult<RoleDto>> CreateRole([FromBody] CreateRoleDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/roles", MenuPermissionOperation.Create))
            return Forbid();
        if (NormalizeRoleName(dto.Name) == nameof(UserRole.SuperAdmin) &&
            !await _menuPermissions.IsPlatformAdministratorAsync())
            return Forbid();

        try
        {
            var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
            var targetTenantId = (isSuperAdmin && dto.TenantId.HasValue && dto.TenantId.Value != Guid.Empty)
                ? dto.TenantId.Value
                : _currentUser.TenantId;

            var role = new RoleEntity
            {
                TenantId = targetTenantId,
                Name = dto.Name,
                Description = dto.Description,
                IsActive = dto.IsActive
            };

            _dbContext.Roles.Add(role);

            var allMenuItems = await _dbContext.MenuItems.AsNoTracking().Where(m => m.IsActive).ToListAsync();
            var menuItemsMap = allMenuItems.ToDictionary(m => m.Id);

            bool hasAttendanceCreate = dto.Permissions != null && dto.Permissions.Any(p =>
                (p.CanCreate || p.CanEdit) &&
                menuItemsMap.TryGetValue(p.MenuItemId, out var m) &&
                (m.RouteUrl == "/teachers/attendance" || m.RouteUrl == "/students/attendance"));

            bool hasAttendanceEdit = dto.Permissions != null && dto.Permissions.Any(p =>
                p.CanEdit &&
                menuItemsMap.TryGetValue(p.MenuItemId, out var m) &&
                (m.RouteUrl == "/teachers/attendance" || m.RouteUrl == "/students/attendance"));

            foreach (var menu in allMenuItems)
            {
                var pDto = dto.Permissions?.FirstOrDefault(p => p.MenuItemId == menu.Id);
                var isAttendancePermission = menu.RouteUrl?.StartsWith("/attendance/permissions/", StringComparison.OrdinalIgnoreCase) == true;
                var isRestrictedQuickSetting = menu.RouteUrl == "/settings/quick/modules" || menu.RouteUrl == "/settings/quick/automation";
                var isRestrictedActivityModule = string.Equals(menu.Module, "Activities", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(menu.Module, "Ornaments", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(menu.RouteUrl, "/activities", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(menu.RouteUrl, "/coaching/activities", StringComparison.OrdinalIgnoreCase);
                var isDefaultHidden = isAttendancePermission || isRestrictedQuickSetting || isRestrictedActivityModule;
                var isManual = menu.RouteUrl == "/attendance/permissions/manual";
                var isCorrection = menu.RouteUrl == "/attendance/permissions/correction";

                role.RolePermissions.Add(new RolePermission
                {
                    RoleId = role.Id,
                    MenuItemId = menu.Id,
                    CanView = pDto?.CanView ?? ((isManual && hasAttendanceCreate) || (isCorrection && hasAttendanceEdit) || !isDefaultHidden),
                    CanCreate = pDto?.CanCreate ?? ((isManual && hasAttendanceCreate) || !isDefaultHidden),
                    CanEdit = pDto?.CanEdit ?? ((isCorrection && hasAttendanceEdit) || !isDefaultHidden),
                    CanDelete = pDto?.CanDelete ?? !isDefaultHidden
                });
            }

            await _dbContext.SaveChangesAsync();

            return Ok(new RoleDto(
                role.Id,
                role.Name,
                role.Description,
                role.IsActive,
                0,
                role.RolePermissions.Select(rp => new RolePermissionDto(
                    rp.Id, rp.RoleId, rp.MenuItemId, "", null, null, "Master", rp.CanView, rp.CanCreate, rp.CanEdit, rp.CanDelete
                )).ToList()
            ));
        }
        catch (SqlException sqlEx)
        {
            _logger.LogError(sqlEx, "SQL Server timeout or connectivity error in CreateRole");
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Database server is currently busy. Please retry." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in CreateRole");
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to create role. Please try again." });
        }
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<RoleDto>> UpdateRole(Guid id, [FromBody] CreateRoleDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/roles", MenuPermissionOperation.Edit))
            return Forbid();
        if (NormalizeRoleName(dto.Name) == nameof(UserRole.SuperAdmin) &&
            !await _menuPermissions.IsPlatformAdministratorAsync())
            return Forbid();

        try
        {
            var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
            var rolesQuery = isSuperAdmin ? _dbContext.Roles.IgnoreQueryFilters() : _dbContext.Roles;
            var role = await rolesQuery.FirstOrDefaultAsync(r => r.Id == id);
            if (role == null) return NotFound(new { message = $"Role with ID '{id}' was not found." });

            role.Name = dto.Name;
            role.Description = dto.Description;
            role.IsActive = dto.IsActive;

            // Cleanly replace submitted permissions while preserving any existing hidden/unsubscribed-module permissions
            var permsQuery = isSuperAdmin ? _dbContext.RolePermissions.IgnoreQueryFilters() : _dbContext.RolePermissions;
            var existingPerms = await permsQuery.Where(rp => rp.RoleId == id).ToListAsync();
            var submittedMenuIds = dto.Permissions?.Select(p => p.MenuItemId).ToHashSet() ?? new HashSet<Guid>();
            var permsToReplace = existingPerms.Where(ep => submittedMenuIds.Contains(ep.MenuItemId)).ToList();
            if (permsToReplace.Count > 0)
            {
                _dbContext.RolePermissions.RemoveRange(permsToReplace);
            }

            if (dto.Permissions != null && dto.Permissions.Count > 0)
            {
                var menuItemsMap = await _dbContext.MenuItems.AsNoTracking().ToDictionaryAsync(m => m.Id);
                bool hasAttendanceCreate = dto.Permissions.Any(p =>
                    (p.CanCreate || p.CanEdit) &&
                    menuItemsMap.TryGetValue(p.MenuItemId, out var m) &&
                    (m.RouteUrl == "/teachers/attendance" || m.RouteUrl == "/students/attendance"));

                bool hasAttendanceEdit = dto.Permissions.Any(p =>
                    p.CanEdit &&
                    menuItemsMap.TryGetValue(p.MenuItemId, out var m) &&
                    (m.RouteUrl == "/teachers/attendance" || m.RouteUrl == "/students/attendance"));

                foreach (var permDto in dto.Permissions)
                {
                    var isManual = menuItemsMap.TryGetValue(permDto.MenuItemId, out var m) && m.RouteUrl == "/attendance/permissions/manual";
                    var isCorrection = menuItemsMap.TryGetValue(permDto.MenuItemId, out var mc) && mc.RouteUrl == "/attendance/permissions/correction";

                    _dbContext.RolePermissions.Add(new RolePermission
                    {
                        RoleId = role.Id,
                        MenuItemId = permDto.MenuItemId,
                        CanView = permDto.CanView || (isManual && hasAttendanceCreate) || (isCorrection && hasAttendanceEdit),
                        CanCreate = permDto.CanCreate || (isManual && hasAttendanceCreate),
                        CanEdit = permDto.CanEdit || (isCorrection && hasAttendanceEdit),
                        CanDelete = permDto.CanDelete
                    });
                }
            }

            await _dbContext.SaveChangesAsync();

            return Ok(new RoleDto(role.Id, role.Name, role.Description, role.IsActive, 0, new List<RolePermissionDto>()));
        }
        catch (SqlException sqlEx)
        {
            _logger.LogError(sqlEx, "SQL Server timeout or connectivity error in UpdateRole for RoleId: {RoleId}", id);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Database server is currently busy. Please retry." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in UpdateRole for RoleId: {RoleId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to update role. Please try again." });
        }
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteRole(Guid id)
    {
        if (!await _menuPermissions.HasPermissionAsync("/roles", MenuPermissionOperation.Delete))
            return Forbid();

        try
        {
            var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
            var rolesQuery = isSuperAdmin ? _dbContext.Roles.IgnoreQueryFilters() : _dbContext.Roles;
            var role = await rolesQuery.FirstOrDefaultAsync(r => r.Id == id);
            if (role == null) return NotFound(new { message = $"Role with ID '{id}' was not found." });

            if (NormalizeRoleName(role.Name) == nameof(UserRole.SuperAdmin))
            {
                return BadRequest(new { message = "Cannot delete core Super Admin role." });
            }

            var usersQuery = isSuperAdmin ? _dbContext.Users.IgnoreQueryFilters() : _dbContext.Users;
            var isAssigned = await usersQuery.AsNoTracking().AnyAsync(u => u.RoleId == id);
            if (isAssigned)
            {
                return BadRequest(new { message = "Cannot delete role assigned to active users." });
            }

            _dbContext.Roles.Remove(role);
            await _dbContext.SaveChangesAsync();

            return NoContent();
        }
        catch (SqlException sqlEx)
        {
            _logger.LogError(sqlEx, "SQL Server timeout or connectivity error in DeleteRole for RoleId: {RoleId}", id);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Database server is currently busy. Please retry." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in DeleteRole for RoleId: {RoleId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to delete role. Please try again." });
        }
    }

    [HttpGet("my-permissions")]
    [SkipMenuPermission]
    public async Task<ActionResult<Dictionary<string, UserPermissionSummaryDto>>> GetMyPermissions()
    {
        try
        {
            await MenuController.EnsureQuickSettingsMenuItemsSeededAsync(_dbContext);
            var user = await _dbContext.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId && u.TenantId == _currentUser.TenantId);

            if (user == null)
            {
                return Ok(new Dictionary<string, UserPermissionSummaryDto>(StringComparer.OrdinalIgnoreCase));
            }

            if (user.Role == UserRole.SuperAdmin)
            {
                if (user.RoleId.HasValue)
                {
                    var dbPermissions = await _dbContext.RolePermissions
                        .AsNoTracking()
                        .Include(rp => rp.MenuItem)
                        .Where(rp => rp.RoleId == user.RoleId &&
                                     rp.MenuItem != null &&
                                     rp.MenuItem.IsActive &&
                                     !string.IsNullOrEmpty(rp.MenuItem.RouteUrl))
                        .ToListAsync();

                    if (dbPermissions.Any())
                    {
                        return Ok(dbPermissions
                            .GroupBy(p => p.MenuItem!.RouteUrl!, StringComparer.OrdinalIgnoreCase)
                            .ToDictionary(
                                g => g.Key,
                                g => new UserPermissionSummaryDto(
                                    g.Any(p => p.CanView),
                                    g.Any(p => p.CanCreate),
                                    g.Any(p => p.CanEdit),
                                    g.Any(p => p.CanDelete)
                                ),
                                StringComparer.OrdinalIgnoreCase
                            ));
                    }
                }

                var allItems = await _dbContext.MenuItems.AsNoTracking()
                    .Where(menu => menu.IsActive && !string.IsNullOrEmpty(menu.RouteUrl))
                    .ToListAsync();
                return Ok(allItems
                    .GroupBy(menu => menu.RouteUrl!, StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(
                        group => group.Key,
                        _ => new UserPermissionSummaryDto(true, true, true, true),
                        StringComparer.OrdinalIgnoreCase));
            }

            if (!user.RoleId.HasValue)
            {
                return Ok(new Dictionary<string, UserPermissionSummaryDto>(StringComparer.OrdinalIgnoreCase));
            }

            var permissions = await _dbContext.RolePermissions
                .AsNoTracking()
                .Include(rp => rp.MenuItem)
                .Where(rp => rp.RoleId == user.RoleId &&
                             rp.MenuItem != null &&
                             rp.MenuItem.IsActive &&
                             !string.IsNullOrEmpty(rp.MenuItem.RouteUrl) &&
                             (!rp.MenuItem.TenantId.HasValue || rp.MenuItem.TenantId == user.TenantId) &&
                             (!rp.MenuItem.BranchId.HasValue ||
                              !_currentUser.BranchId.HasValue ||
                              rp.MenuItem.BranchId == _currentUser.BranchId))
                .ToListAsync();

            var dict = permissions
                .GroupBy(p => p.MenuItem!.RouteUrl!)
                .ToDictionary(
                    g => g.Key,
                    g => new UserPermissionSummaryDto(
                        g.Any(p => p.CanView),
                        g.Any(p => p.CanCreate),
                        g.Any(p => p.CanEdit),
                        g.Any(p => p.CanDelete)
                    ),
                    StringComparer.OrdinalIgnoreCase
                );

            return Ok(dict);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error fetching user permissions");
            return StatusCode(500, new { message = "Failed to load permissions" });
        }
    }

    private sealed record TenantMenuVisibilityFilter(
        HashSet<string> DisabledModules,
        HashSet<string> DisabledRoutes);

    private async Task<TenantMenuVisibilityFilter> GetTenantMenuVisibilityFilterAsync(Guid tenantId)
    {
        var disabledModules = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var disabledRoutes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        var tenant = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => t.Id == tenantId)
            .Select(t => new
            {
                t.Code,
                t.HasSchoolModule,
                t.HasCoachingModule,
                t.HasHostelModule,
                t.HasLibraryModule,
                t.HasTransportModule,
                t.HasOrnamentsModule,
                t.LicensedModules
            })
            .FirstOrDefaultAsync();

        if (!string.Equals(tenant?.Code, "SYSTEM", StringComparison.OrdinalIgnoreCase))
        {
            disabledRoutes.Add("/subscription");
            disabledRoutes.Add("/admin/menu-management");
        }

        if (tenant == null)
            return new TenantMenuVisibilityFilter(disabledModules, disabledRoutes);

        var entitlements = MenuController.ResolveTenantModuleEntitlements(
            tenant.HasSchoolModule,
            tenant.HasCoachingModule,
            tenant.HasHostelModule,
            tenant.HasLibraryModule,
            tenant.HasTransportModule,
            tenant.LicensedModules,
            tenant.HasOrnamentsModule);

        MenuController.ApplyDisabledModuleFilters(entitlements, disabledModules, disabledRoutes);
        return new TenantMenuVisibilityFilter(disabledModules, disabledRoutes);
    }

    private static bool IsMenuItemVisibleForTenant(MenuItem item, TenantMenuVisibilityFilter filter)
    {
        if (!string.IsNullOrEmpty(item.Module) && filter.DisabledModules.Contains(item.Module))
            return false;
        if (!string.IsNullOrEmpty(item.RouteUrl) && filter.DisabledRoutes.Contains(item.RouteUrl))
            return false;
        return true;
    }

    private static string NormalizeRoleName(string? roleName) =>
        string.Concat((roleName ?? string.Empty).Where(char.IsLetterOrDigit));
}
