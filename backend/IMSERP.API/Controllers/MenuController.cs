using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MenuController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    public MenuController(IIMSERPDbContext dbContext, ICurrentUserService currentUser)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    [HttpGet("my-menu")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<MenuItemDto>>> GetMyMenu()
    {
        await EnsureCoachingMenuItemsSeededAsync(_dbContext);
        await EnsureAcademicRoutineMenuItemsSeededAsync(_dbContext);
        await EnsureOnlineClassesMenuSeededAsync(_dbContext);
        await EnsureCoCurricularMenuItemSeededAsync(_dbContext);

        var userId = _currentUser.UserId;
        var tenantId = _currentUser.TenantId;

        // 1. Lightweight projection: fetch only RoleId & RoleName (index seek on Users PK)
        var userRoleInfo = await _dbContext.Users
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new 
            { 
                u.RoleId, 
                RoleName = u.AssignedRole != null ? u.AssignedRole.Name : null,
                u.Role
            })
            .FirstOrDefaultAsync();

        // 2. Lightweight projection: fetch only module flags, licensed modules CSV, and tenant code
        var tenantModules = await _dbContext.Tenants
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

        var permissionOnlyRoutes = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "/teachers/attendance/ph-sun-edit",
            "/attendance/permissions/mode-settings",
            "/attendance/permissions/manual",
            "/attendance/permissions/biometric",
            "/attendance/permissions/biometric-mapping",
            "/attendance/permissions/correction",
            "/settings/quick/general",
            "/settings/quick/modules",
            "/settings/quick/automation",
            "/settings/quick/appearance",
            "/settings/quick/shortcuts"
        };

        var disabledRoutes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var disabledModules = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // Platform-only routes: Subscription & Plan (/subscription) and Menu Management (/admin/menu-management) are strictly for Superadmin / SYSTEM tenant
        var isSuperAdmin = await IsSuperAdminAsync();
        var isSystemTenant = string.Equals(tenantModules?.Code, "SYSTEM", StringComparison.OrdinalIgnoreCase);
        if (!isSystemTenant)
        {
            disabledRoutes.Add("/subscription");
            disabledRoutes.Add("/admin/menu-management");
        }
        else if (!isSuperAdmin)
        {
            disabledRoutes.Add("/admin/menu-management");
        }

        if (tenantModules != null)
        {
            var entitlements = ResolveTenantModuleEntitlements(
                tenantModules.HasSchoolModule,
                tenantModules.HasCoachingModule,
                tenantModules.HasHostelModule,
                tenantModules.HasLibraryModule,
                tenantModules.HasTransportModule,
                tenantModules.LicensedModules,
                tenantModules.HasOrnamentsModule);
            ApplyDisabledModuleFilters(entitlements, disabledModules, disabledRoutes);
        }

        // 3. Fast index scan on MenuItems using IX_MenuItems_IsActive_SortOrder
        var allActiveMenuItems = await GetVisibleMenuItems(isSuperAdmin)
            .Where(m => m.IsActive)
            .OrderBy(m => m.SortOrder)
            .ToListAsync();

        // Exclude any parent folder belonging to a disabled module so all its descendants are also excluded dynamically
        var disabledModuleParentIds = allActiveMenuItems
            .Where(m => m.ParentId == null && !string.IsNullOrEmpty(m.Module) && disabledModules.Contains(m.Module))
            .Select(m => m.Id)
            .ToHashSet();

        // Filter out permission-only routes, module-disabled routes, and disabled tenant modules in memory
        var allMenuItems = allActiveMenuItems
            .Where(m => (string.IsNullOrEmpty(m.Module) || !disabledModules.Contains(m.Module)) &&
                        (!m.ParentId.HasValue || !disabledModuleParentIds.Contains(m.ParentId.Value)) &&
                        (m.RouteUrl == null || (!permissionOnlyRoutes.Contains(m.RouteUrl) && !disabledRoutes.Contains(m.RouteUrl))))
            .ToList();
        HashSet<Guid> allowedMenuIds;
        var permissionMap = new Dictionary<Guid, MenuPermissionSnapshot>();
        var isFullAdmin = userRoleInfo != null &&
            (userRoleInfo.Role == UserRole.SuperAdmin || userRoleInfo.Role == UserRole.InstituteAdmin);

        if (userRoleInfo?.RoleId != null)
        {
            // 4. Index-backed seek on RolePermissions (IX_RolePermissions_RoleId_CanView)
            var permissions = await _dbContext.RolePermissions
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(rp => rp.RoleId == userRoleInfo.RoleId.Value &&
                             (rp.CanView || rp.CanCreate || rp.CanEdit || rp.CanDelete))
                .Select(rp => new { rp.MenuItemId, rp.CanView, rp.CanCreate, rp.CanEdit, rp.CanDelete })
                .ToListAsync();

            allowedMenuIds = new HashSet<Guid>(permissions.Where(p => p.CanView).Select(p => p.MenuItemId));
            foreach (var p in permissions)
            {
                permissionMap[p.MenuItemId] = isFullAdmin
                    ? new MenuPermissionSnapshot(true, true, true, true)
                    : new MenuPermissionSnapshot(p.CanView, p.CanCreate, p.CanEdit, p.CanDelete);
            }
            // Note: Menu access is 100% driven by RolePermissions in DB.
            // No hardcoded role-name checks here — grant/revoke routes via the Roles & Permissions UI instead.
        }
        else if (isFullAdmin)
        {
            allowedMenuIds = new HashSet<Guid>(allMenuItems.Select(m => m.Id));
            foreach (var m in allMenuItems)
            {
                permissionMap[m.Id] = new MenuPermissionSnapshot(true, true, true, true);
            }
        }
        else
        {
            allowedMenuIds = new HashSet<Guid>();
        }

        var allowedItems = allMenuItems
            .Where(m => allowedMenuIds.Contains(m.Id) || m.ParentId == null && allMenuItems.Any(child => child.ParentId == m.Id && allowedMenuIds.Contains(child.Id)))
            .ToList();

        var topLevelNodes = allowedItems.Where(m => m.ParentId == null).OrderBy(m => m.SortOrder).ToList();

        var result = topLevelNodes
            .Select(parent => MapMenuItemToDto(parent, allowedItems, permissionMap, isFullAdmin))
            .Where(dto => !string.IsNullOrEmpty(dto.RouteUrl) || dto.Children.Count > 0)
            .ToList();

        return Ok(result);
    }

    [HttpGet("my-permissions")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<RoutePermissionDto>>> GetMyPermissions()
    {
        var user = await _dbContext.Users
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(u => u.Id == _currentUser.UserId && u.IsActive)
            .Select(u => new { u.Role, u.RoleId, u.TenantId })
            .FirstOrDefaultAsync();

        if (user == null)
        {
            return Ok(Array.Empty<RoutePermissionDto>());
        }

        if (user.Role == UserRole.SuperAdmin || user.Role == UserRole.InstituteAdmin)
        {
            var isSuper = user.Role == UserRole.SuperAdmin;
            var allRoutes = await GetVisibleMenuItems(isSuper)
                .Where(m => m.IsActive && m.RouteUrl != null && m.RouteUrl != "")
                .Select(m => m.RouteUrl!)
                .Distinct()
                .ToListAsync();

            return Ok(allRoutes.Select(r => new RoutePermissionDto(r, true, true, true, true)).ToList());
        }

        if (!user.RoleId.HasValue)
        {
            return Ok(Array.Empty<RoutePermissionDto>());
        }

        var perms = await _dbContext.RolePermissions
            .AsNoTracking()
            .Where(rp =>
                rp.RoleId == user.RoleId.Value &&
                rp.Role != null &&
                rp.Role.IsActive &&
                rp.Role.TenantId == _currentUser.TenantId &&
                rp.MenuItem != null &&
                rp.MenuItem.IsActive &&
                rp.MenuItem.RouteUrl != null &&
                rp.MenuItem.RouteUrl != "" &&
                (!rp.MenuItem.TenantId.HasValue || rp.MenuItem.TenantId == _currentUser.TenantId) &&
                (!rp.MenuItem.BranchId.HasValue || !_currentUser.BranchId.HasValue || rp.MenuItem.BranchId == _currentUser.BranchId))
            .Select(rp => new { Route = rp.MenuItem!.RouteUrl!, rp.CanView, rp.CanCreate, rp.CanEdit, rp.CanDelete })
            .ToListAsync();

        var grouped = perms
            .GroupBy(p => p.Route.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => new RoutePermissionDto(
                g.Key,
                g.Any(x => x.CanView),
                g.Any(x => x.CanCreate),
                g.Any(x => x.CanEdit),
                g.Any(x => x.CanDelete)))
            .ToList();

        return Ok(grouped);
    }

    [HttpGet("all")]
    public async Task<ActionResult<IEnumerable<MenuItemDto>>> GetAllMenuItems()
    {
        var isSuperAdmin = await IsSuperAdminAsync();
        var allMenuItems = await GetVisibleMenuItems(isSuperAdmin)
            .Where(m => m.IsActive)
            .OrderBy(m => m.SortOrder)
            .ToListAsync();

        var topLevelNodes = allMenuItems.Where(m => m.ParentId == null).OrderBy(m => m.SortOrder).ToList();
        var result = topLevelNodes.Select(parent => MapMenuItemToDto(parent, allMenuItems)).ToList();

        return Ok(result);
    }

    [HttpGet("manage")]
    public async Task<ActionResult<PagedResultDto<ManagedMenuItemDto>>> GetManagedMenuItems(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? module = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] Guid? parentId = null,
        [FromQuery] string? sortBy = "sortOrder",
        [FromQuery] bool sortDescending = false)
    {
        if (!await HasManagementPermissionAsync(MenuPermission.View))
        {
            return Forbid();
        }
        var isSuperAdmin = await IsSuperAdminAsync();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 100);

        var scopedMenuQuery = GetVisibleMenuItems(isSuperAdmin);
        var query = scopedMenuQuery;
        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim();
            query = query.Where(item =>
                item.Title.Contains(term) ||
                (item.RouteUrl != null && item.RouteUrl.Contains(term)) ||
                item.Module.Contains(term) ||
                (item.Icon != null && item.Icon.Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(module))
        {
            query = query.Where(item => item.Module == module);
        }

        if (isActive.HasValue)
        {
            query = query.Where(item => item.IsActive == isActive.Value);
        }

        if (parentId.HasValue)
        {
            query = parentId.Value == Guid.Empty
                ? query.Where(item => item.ParentId == null)
                : query.Where(item => item.ParentId == parentId.Value);
        }

        query = (sortBy?.Trim().ToLowerInvariant(), sortDescending) switch
        {
            ("title", false) => query.OrderBy(item => item.Title).ThenBy(item => item.SortOrder),
            ("title", true) => query.OrderByDescending(item => item.Title).ThenBy(item => item.SortOrder),
            ("routeurl", false) => query.OrderBy(item => item.RouteUrl).ThenBy(item => item.SortOrder),
            ("routeurl", true) => query.OrderByDescending(item => item.RouteUrl).ThenBy(item => item.SortOrder),
            ("module", false) => query.OrderBy(item => item.Module).ThenBy(item => item.SortOrder),
            ("module", true) => query.OrderByDescending(item => item.Module).ThenBy(item => item.SortOrder),
            ("isactive", false) => query.OrderBy(item => item.IsActive).ThenBy(item => item.SortOrder),
            ("isactive", true) => query.OrderByDescending(item => item.IsActive).ThenBy(item => item.SortOrder),
            ("parent", false) => query.OrderBy(item => item.Parent!.Title).ThenBy(item => item.SortOrder),
            ("parent", true) => query.OrderByDescending(item => item.Parent!.Title).ThenBy(item => item.SortOrder),
            ("sortorder", true) => query.OrderByDescending(item => item.SortOrder).ThenBy(item => item.Title),
            _ => query.OrderBy(item => item.SortOrder).ThenBy(item => item.Title)
        };

        var totalCount = await query.CountAsync();
        var pageItems = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(item => new
            {
                item.Id,
                item.Title,
                item.RouteUrl,
                item.Icon,
                item.ParentId,
                ParentTitle = item.Parent != null ? item.Parent.Title : null,
                item.SortOrder,
                item.Module,
                item.IsActive,
                item.TenantId,
                item.BranchId
            })
            .ToListAsync();

        var hierarchy = await scopedMenuQuery
            .Select(item => new { item.Id, item.ParentId })
            .ToDictionaryAsync(item => item.Id, item => item.ParentId);

        var permissions = await GetMenuPermissionsAsync(pageItems.Select(item => item.Id));
        var items = pageItems.Select(item =>
        {
            permissions.TryGetValue(item.Id, out var itemPermission);
            return new ManagedMenuItemDto(
            item.Id,
            item.Title,
            item.RouteUrl,
            item.Icon,
            item.ParentId,
            item.ParentTitle,
            GetMenuLevel(item.ParentId, hierarchy),
            item.SortOrder,
            item.Module,
            item.IsActive,
            item.TenantId,
            item.BranchId,
            IsWithinManageScope(new MenuItem { TenantId = item.TenantId, BranchId = item.BranchId }, isSuperAdmin) &&
                itemPermission?.CanEdit == true,
            IsWithinManageScope(new MenuItem { TenantId = item.TenantId, BranchId = item.BranchId }, isSuperAdmin) &&
                itemPermission?.CanDelete == true);
        }).ToList();

        return Ok(new PagedResultDto<ManagedMenuItemDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpGet("manage/permissions")]
    public async Task<ActionResult<MenuManagementPermissionsDto>> GetMenuManagementPermissions()
    {
        return Ok(new MenuManagementPermissionsDto(
            await HasManagementPermissionAsync(MenuPermission.Create),
            await HasManagementPermissionAsync(MenuPermission.Edit),
            await HasManagementPermissionAsync(MenuPermission.Delete)));
    }

    [HttpGet("manage/{id:guid}")]
    public async Task<ActionResult<ManagedMenuItemDto>> GetManagedMenuItem(Guid id, CancellationToken cancellationToken)
    {
        if (!await HasManagementPermissionAsync(MenuPermission.Edit))
        {
            return Forbid();
        }

        var isSuperAdmin = await IsSuperAdminAsync();
        var item = await GetVisibleMenuItems(isSuperAdmin)
            .FirstOrDefaultAsync(menu => menu.Id == id, cancellationToken);
        if (item == null)
        {
            return NotFound(new { message = "Menu item was not found." });
        }
        if (!await HasMenuPermissionAsync(id, MenuPermission.Edit))
        {
            return Forbid();
        }

        var managedItem = await MapManagedMenuItemAsync(id, cancellationToken);
        return managedItem == null ? NotFound(new { message = "Menu item was not found." }) : Ok(managedItem);
    }

    [HttpGet("manage/options")]
    public async Task<ActionResult<IEnumerable<ManagedMenuOptionDto>>> GetMenuOptions()
    {
        if (!await HasManagementPermissionAsync(MenuPermission.View))
        {
            return Forbid();
        }
        var isSuperAdmin = await IsSuperAdminAsync();

        var items = await GetVisibleMenuItems(isSuperAdmin)
            .OrderBy(item => item.SortOrder)
            .ThenBy(item => item.Title)
            .Select(item => new ManagedMenuOptionDto(item.Id, item.Title, item.ParentId, item.Module, item.IsActive,
                isSuperAdmin || !item.TenantId.HasValue || item.TenantId == _currentUser.TenantId))
            .ToListAsync();

        return Ok(items);
    }

    [HttpPost("manage")]
    public async Task<ActionResult<ManagedMenuItemDto>> CreateMenuItem([FromBody] SaveMenuItemRequest request)
    {
        if (!await HasManagementPermissionAsync(MenuPermission.Create))
        {
            return Forbid();
        }

        var isSuperAdmin = await IsSuperAdminAsync();
        var validation = await ValidateMenuRequestAsync(request, isSuperAdmin: isSuperAdmin);
        if (validation != null)
        {
            return BadRequest(new { message = validation });
        }

        var item = new MenuItem
        {
            Title = request.Title.Trim(),
            RouteUrl = NormalizeOptional(request.RouteUrl),
            Icon = NormalizeOptional(request.Icon),
            ParentId = request.ParentId,
            SortOrder = request.SortOrder,
            Module = request.Module.Trim(),
            IsActive = request.IsActive,
            TenantId = isSuperAdmin ? null : _currentUser.TenantId,
            BranchId = isSuperAdmin ? null : _currentUser.BranchId
        };

        _dbContext.MenuItems.Add(item);
        await _dbContext.SaveChangesAsync();
        await GrantCreatorMenuPermissionAsync(item.Id);
        return CreatedAtAction(nameof(GetManagedMenuItems), new { }, await MapManagedMenuItemAsync(item.Id));
    }

    [HttpPut("manage/{id:guid}")]
    public async Task<ActionResult<ManagedMenuItemDto>> UpdateMenuItem(Guid id, [FromBody] SaveMenuItemRequest request)
    {
        if (!await HasManagementPermissionAsync(MenuPermission.Edit))
        {
            return Forbid();
        }

        var isSuperAdmin = await IsSuperAdminAsync();
        var item = await _dbContext.MenuItems.FirstOrDefaultAsync(menu => menu.Id == id);
        if (item == null)
        {
            return NotFound(new { message = "Menu item was not found." });
        }
        if (!IsWithinManageScope(item, isSuperAdmin) ||
            !await HasMenuPermissionAsync(item.Id, MenuPermission.Edit))
        {
            return Forbid();
        }

        var validation = await ValidateMenuRequestAsync(request, id, isSuperAdmin);
        if (validation != null)
        {
            return BadRequest(new { message = validation });
        }

        item.Title = request.Title.Trim();
        item.RouteUrl = NormalizeOptional(request.RouteUrl);
        item.Icon = NormalizeOptional(request.Icon);
        item.ParentId = request.ParentId;
        item.SortOrder = request.SortOrder;
        item.Module = request.Module.Trim();
        item.IsActive = request.IsActive;

        await _dbContext.SaveChangesAsync();
        return Ok(await MapManagedMenuItemAsync(item.Id));
    }

    [HttpDelete("manage/{id:guid}")]
    public async Task<IActionResult> DeactivateMenuItem(Guid id)
    {
        if (!await HasManagementPermissionAsync(MenuPermission.Delete))
        {
            return Forbid();
        }

        var isSuperAdmin = await IsSuperAdminAsync();
        var item = await _dbContext.MenuItems.FirstOrDefaultAsync(menu => menu.Id == id);
        if (item == null)
        {
            return NotFound(new { message = "Menu item was not found." });
        }
        if (!IsWithinManageScope(item, isSuperAdmin) ||
            !await HasMenuPermissionAsync(item.Id, MenuPermission.Delete))
        {
            return Forbid();
        }

        if (await HasActiveDescendantsAsync(id))
        {
            return BadRequest(new { message = "Move or deactivate active descendant menu items before deactivating this parent." });
        }

        item.IsActive = false;
        await _dbContext.SaveChangesAsync();
        return NoContent();
    }

    private async Task<string?> ValidateMenuRequestAsync(
        SaveMenuItemRequest request,
        Guid? itemId = null,
        bool isSuperAdmin = false)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 120)
        {
            return "Title is required and must be 120 characters or fewer.";
        }

        if (request.RouteUrl?.Trim().Length > 300)
        {
            return "Route URL must be 300 characters or fewer.";
        }

        if (request.Icon?.Trim().Length > 60)
        {
            return "Icon must be 60 characters or fewer.";
        }

        if (string.IsNullOrWhiteSpace(request.Module) || request.Module.Trim().Length > 80)
        {
            return "Module is required and must be 80 characters or fewer.";
        }

        if (!request.ParentId.HasValue)
        {
            return null;
        }

        var parent = await _dbContext.MenuItems.AsNoTracking()
            .FirstOrDefaultAsync(menu => menu.Id == request.ParentId.Value);
        if (parent == null)
        {
            return "Selected parent menu item does not exist.";
        }
        var targetBranchId = itemId.HasValue
            ? await _dbContext.MenuItems.AsNoTracking()
                .Where(menu => menu.Id == itemId.Value)
                .Select(menu => menu.BranchId)
                .FirstOrDefaultAsync()
            : _currentUser.BranchId;
        if (!isSuperAdmin &&
            (parent.TenantId.HasValue && parent.TenantId.Value != _currentUser.TenantId ||
             parent.BranchId.HasValue && parent.BranchId != targetBranchId))
        {
            return "The selected parent menu is outside your tenant or branch scope.";
        }

        if (!parent.IsActive && request.IsActive)
        {
            return "An active menu item must have an active parent.";
        }

        if (!itemId.HasValue)
        {
            return null;
        }

        if (itemId.Value == request.ParentId.Value)
        {
            return "A menu item cannot be its own parent.";
        }

        var descendants = new HashSet<Guid> { itemId.Value };
        var frontier = new List<Guid> { itemId.Value };
        while (frontier.Count > 0)
        {
            var children = await _dbContext.MenuItems.AsNoTracking()
                .Where(menu => menu.ParentId.HasValue && frontier.Contains(menu.ParentId.Value))
                .Select(menu => menu.Id)
                .ToListAsync();
            frontier = children.Where(descendants.Add).ToList();
        }

        return descendants.Contains(request.ParentId.Value)
            ? "A menu item cannot be moved under one of its descendants."
            : null;
    }

    private async Task GrantCreatorMenuPermissionAsync(Guid menuItemId)
    {
        var roleId = await GetCurrentRoleIdAsync();
        if (!roleId.HasValue)
        {
            return;
        }

        var permission = await _dbContext.RolePermissions
            .FirstOrDefaultAsync(entry => entry.RoleId == roleId.Value && entry.MenuItemId == menuItemId);
        if (permission == null)
        {
            _dbContext.RolePermissions.Add(new RolePermission
            {
                RoleId = roleId.Value,
                MenuItemId = menuItemId,
                CanView = true,
                CanCreate = true,
                CanEdit = true,
                CanDelete = true
            });
        }
        else
        {
            permission.CanView = true;
            permission.CanCreate = true;
            permission.CanEdit = true;
            permission.CanDelete = true;
        }
        await _dbContext.SaveChangesAsync();
    }

    private async Task<bool> HasActiveDescendantsAsync(Guid parentId)
    {
        var frontier = new List<Guid> { parentId };
        var visited = new HashSet<Guid> { parentId };
        while (frontier.Count > 0)
        {
            var children = await _dbContext.MenuItems.AsNoTracking()
                .Where(menu => menu.ParentId.HasValue && frontier.Contains(menu.ParentId.Value))
                .Select(menu => new { menu.Id, menu.IsActive })
                .ToListAsync();
            if (children.Any(child => child.IsActive))
            {
                return true;
            }

            frontier = children.Select(child => child.Id).Where(visited.Add).ToList();
        }

        return false;
    }

    private async Task<ManagedMenuItemDto?> MapManagedMenuItemAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var item = await _dbContext.MenuItems.AsNoTracking()
            .Where(menu => menu.Id == id)
            .Select(menu => new
            {
                menu.Id,
                menu.Title,
                menu.RouteUrl,
                menu.Icon,
                menu.ParentId,
                ParentTitle = menu.Parent != null ? menu.Parent.Title : null,
                menu.SortOrder,
                menu.Module,
                menu.IsActive,
                menu.TenantId,
                menu.BranchId
            })
            .FirstOrDefaultAsync(cancellationToken);
        if (item == null)
        {
            return null;
        }

        var level = 0;
        var parentId = item.ParentId;
        var visited = new HashSet<Guid>();
        while (parentId.HasValue && visited.Add(parentId.Value))
        {
            level++;
            parentId = await _dbContext.MenuItems.AsNoTracking()
                .Where(menu => menu.Id == parentId.Value)
                .Select(menu => menu.ParentId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        var permissions = await GetMenuPermissionsAsync([item.Id]);
        permissions.TryGetValue(item.Id, out var itemPermission);
        var canManageScope = IsWithinManageScope(
            new MenuItem { TenantId = item.TenantId, BranchId = item.BranchId },
            await IsSuperAdminAsync());

        return new ManagedMenuItemDto(
            item.Id, item.Title, item.RouteUrl, item.Icon, item.ParentId,
            item.ParentTitle, level, item.SortOrder, item.Module, item.IsActive,
            item.TenantId, item.BranchId,
            canManageScope && itemPermission?.CanEdit == true,
            canManageScope && itemPermission?.CanDelete == true);
    }

    private IQueryable<MenuItem> GetVisibleMenuItems(bool isSuperAdmin)
    {
        var query = _dbContext.MenuItems.IgnoreQueryFilters().AsNoTracking();
        if (isSuperAdmin)
        {
            return query;
        }

        var tenantId = _currentUser.TenantId;
        var branchId = _currentUser.BranchId;
        return query.Where(item =>
            (!item.TenantId.HasValue || item.TenantId == tenantId) &&
            (!item.BranchId.HasValue || !branchId.HasValue || item.BranchId == branchId));
    }

    private bool IsWithinManageScope(MenuItem item, bool isSuperAdmin) =>
        isSuperAdmin ||
        (!item.TenantId.HasValue || item.TenantId == _currentUser.TenantId) &&
        (!item.BranchId.HasValue || !_currentUser.BranchId.HasValue || item.BranchId == _currentUser.BranchId);

    private async Task<bool> HasManagementPermissionAsync(MenuPermission permission)
    {
        var isSuperAdmin = await IsSuperAdminAsync();
        if (!isSuperAdmin)
        {
            return false;
        }

        var roleId = await GetCurrentRoleIdAsync();
        if (!roleId.HasValue)
        {
            return false;
        }

        var managementMenuIds = await GetVisibleMenuItems(isSuperAdmin)
            .Where(item => item.RouteUrl == "/admin/menu-management")
            .Select(item => item.Id)
            .ToListAsync();
        if (managementMenuIds.Count == 0)
        {
            return false;
        }

        var grants = await _dbContext.RolePermissions.AsNoTracking()
            .Where(entry => entry.RoleId == roleId.Value && managementMenuIds.Contains(entry.MenuItemId))
            .Select(entry => new { entry.CanView, entry.CanCreate, entry.CanEdit, entry.CanDelete })
            .ToListAsync();

        return grants.Any(grant => permission switch
        {
            MenuPermission.View => grant.CanView,
            MenuPermission.Create => grant.CanCreate,
            MenuPermission.Edit => grant.CanEdit,
            MenuPermission.Delete => grant.CanDelete,
            _ => false
        });
    }

    private async Task<bool> HasMenuPermissionAsync(Guid menuItemId, MenuPermission permission)
    {
        var roleId = await GetCurrentRoleIdAsync();
        if (!roleId.HasValue)
        {
            return false;
        }

        var granted = await _dbContext.RolePermissions.AsNoTracking()
            .Where(entry => entry.RoleId == roleId.Value && entry.MenuItemId == menuItemId)
            .Select(entry => new { entry.CanView, entry.CanCreate, entry.CanEdit, entry.CanDelete })
            .FirstOrDefaultAsync();
        return granted != null && (permission switch
        {
            MenuPermission.View => granted.CanView,
            MenuPermission.Create => granted.CanCreate,
            MenuPermission.Edit => granted.CanEdit,
            MenuPermission.Delete => granted.CanDelete,
            _ => false
        });
    }

    private async Task<Guid?> GetCurrentRoleIdAsync() =>
        await _dbContext.Users
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(user => user.Id == _currentUser.UserId)
            .Select(user => user.RoleId)
            .FirstOrDefaultAsync();

    private async Task<Dictionary<Guid, MenuPermissionSnapshot>> GetMenuPermissionsAsync(IEnumerable<Guid> menuIds)
    {
        var roleId = await GetCurrentRoleIdAsync();
        if (!roleId.HasValue)
        {
            return new Dictionary<Guid, MenuPermissionSnapshot>();
        }

        var ids = menuIds.ToArray();
        return await _dbContext.RolePermissions
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(entry => entry.RoleId == roleId.Value && ids.Contains(entry.MenuItemId))
            .ToDictionaryAsync(entry => entry.MenuItemId, entry => new MenuPermissionSnapshot(
                entry.CanView, entry.CanCreate, entry.CanEdit, entry.CanDelete));
    }

    private async Task<bool> IsSuperAdminAsync()
    {
        var role = await _dbContext.Users
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(user => user.Id == _currentUser.UserId)
            .Select(user => user.Role)
            .FirstOrDefaultAsync();
        return role == UserRole.SuperAdmin ||
               string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
    }

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static int GetMenuLevel(Guid? parentId, IReadOnlyDictionary<Guid, Guid?> hierarchy)
    {
        var level = 0;
        var visited = new HashSet<Guid>();
        while (parentId.HasValue && visited.Add(parentId.Value) &&
               hierarchy.TryGetValue(parentId.Value, out var nextParentId))
        {
            level++;
            parentId = nextParentId;
        }

        return level;
    }

    /// <summary>
    /// Resolves effective tenant module entitlements by combining boolean flags with the LicensedModules CSV string.
    /// </summary>
    public static (bool HasSchool, bool HasCoaching, bool HasHostel, bool HasLibrary, bool HasTransport, bool HasOrnaments) ResolveTenantModuleEntitlements(
        bool hasSchoolFlag,
        bool hasCoachingFlag,
        bool hasHostelFlag,
        bool hasLibraryFlag,
        bool hasTransportFlag,
        string? licensedModules,
        bool hasOrnamentsFlag = false)
    {
        if (!string.IsNullOrWhiteSpace(licensedModules))
        {
            var parts = licensedModules
                .Split(',', StringSplitOptions.RemoveEmptyEntries)
                .Select(p => p.Trim().ToLowerInvariant())
                .Where(p => p.Length > 0)
                .ToHashSet();

            if (parts.Count > 0)
            {
                return (
                    hasSchoolFlag && parts.Contains("school"),
                    hasCoachingFlag && parts.Contains("coaching"),
                    hasHostelFlag && parts.Contains("hostel"),
                    hasLibraryFlag && parts.Contains("library"),
                    hasTransportFlag && parts.Contains("transport"),
                    hasOrnamentsFlag && parts.Contains("ornaments")
                );
            }
        }

        return (hasSchoolFlag, hasCoachingFlag, hasHostelFlag, hasLibraryFlag, hasTransportFlag, hasOrnamentsFlag);
    }

    /// <summary>
    /// Populates disabled module names and routes based on resolved tenant entitlements.
    /// </summary>
    public static void ApplyDisabledModuleFilters(
        (bool HasSchool, bool HasCoaching, bool HasHostel, bool HasLibrary, bool HasTransport, bool HasOrnaments) entitlements,
        ISet<string> disabledModules,
        ISet<string> disabledRoutes)
    {
        if (!entitlements.HasSchool)
        {
            disabledModules.Add("School");
            disabledRoutes.Add("/school/classes");
            disabledRoutes.Add("/school/exams");
            disabledRoutes.Add("/tests");
            disabledRoutes.Add("/students/promotion");
            disabledRoutes.Add("/fee-heads");
            disabledRoutes.Add("/activities");
        }
        if (!entitlements.HasCoaching)
        {
            disabledModules.Add("Coaching");
            disabledRoutes.Add("/batches");
            disabledRoutes.Add("/coaching/batch-allocation");
            disabledRoutes.Add("/coaching/attendance");
            disabledRoutes.Add("/coaching/tests");
            disabledRoutes.Add("/coaching/timetable");
            disabledRoutes.Add("/coaching/id-cards");
            disabledRoutes.Add("/coaching/fee-vouchers");
            disabledRoutes.Add("/coaching/all-invoices");
            disabledRoutes.Add("/coaching/analytics");
            disabledRoutes.Add("/coaching/activities");
            disabledRoutes.Add("/study-materials");
        }
        if (!entitlements.HasHostel)
        {
            disabledModules.Add("Hostel");
            disabledRoutes.Add("/hostel");
        }
        if (!entitlements.HasLibrary)
        {
            disabledModules.Add("Library");
            disabledRoutes.Add("/library/books");
            disabledRoutes.Add("/library/circulation");
            disabledRoutes.Add("/library/plans");
        }
        if (!entitlements.HasTransport)
        {
            disabledModules.Add("Transport");
            disabledRoutes.Add("/transport");
        }
        if (!entitlements.HasOrnaments)
        {
            disabledModules.Add("Ornaments");
            disabledRoutes.Add("/ornaments/dashboard");
            disabledRoutes.Add("/ornaments/masters");
            disabledRoutes.Add("/ornaments/parties");
            disabledRoutes.Add("/ornaments/purchase");
            disabledRoutes.Add("/ornaments/sales");
            disabledRoutes.Add("/ornaments/stock");
            disabledRoutes.Add("/ornaments/ledger");
        }
        if (entitlements.HasOrnaments && !entitlements.HasSchool && !entitlements.HasCoaching)
        {
            // Pure Ornaments tenant: keep academic/school shared modules hidden cleanly
            disabledModules.Add("Academic");
            disabledModules.Add("Faculty");
            disabledModules.Add("Fees");
            disabledModules.Add("Activities");
            disabledRoutes.Add("/students");
            disabledRoutes.Add("/teachers");
            disabledRoutes.Add("/fees");
            disabledRoutes.Add("/rooms");
            disabledRoutes.Add("/subjects");
            disabledRoutes.Add("/events");
        }
    }

    private MenuItemDto MapMenuItemToDto(
        MenuItem item,
        List<MenuItem> allList,
        IReadOnlyDictionary<Guid, MenuPermissionSnapshot>? permissionMap = null,
        bool defaultFull = false)
    {
        var isHrms = item.Title != null && (
            item.Title.Contains("HRMS", StringComparison.OrdinalIgnoreCase) || 
            item.Title.Contains("Staff", StringComparison.OrdinalIgnoreCase));

        var children = allList
            .Where(c => c.ParentId == item.Id)
            .Where(c => !isHrms || !string.Equals(c.RouteUrl, "/tests", StringComparison.OrdinalIgnoreCase))
            .OrderBy(c => c.SortOrder)
            .Select(c => MapMenuItemToDto(c, allList, permissionMap, defaultFull))
            .ToList();

        MenuPermissionSnapshot? snap = null;
        if (permissionMap != null)
        {
            permissionMap.TryGetValue(item.Id, out snap);
        }

        return new MenuItemDto(
            item.Id,
            item.Title,
            item.RouteUrl,
            item.Icon,
            item.ParentId,
            item.SortOrder,
            item.Module,
            item.IsActive,
            children,
            snap?.CanView ?? true,
            snap?.CanCreate ?? defaultFull,
            snap?.CanEdit ?? defaultFull,
            snap?.CanDelete ?? defaultFull
        );
    }

    private static bool _coachingMenuSeeded = false;

    public static async Task EnsureCoachingMenuItemsSeededAsync(IIMSERPDbContext dbContext)
    {
        if (_coachingMenuSeeded) return;

        try
        {
            var parent = await dbContext.MenuItems.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.Module == "Coaching" && m.ParentId == null);

            if (parent == null)
            {
                parent = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    Title = "Coaching Operations",
                    RouteUrl = null,
                    Icon = "model_training",
                    SortOrder = 2,
                    Module = "Coaching",
                    IsActive = true
                };
                dbContext.MenuItems.Add(parent);
                await dbContext.SaveChangesAsync();
            }

            var subItems = new (string Title, string Route, string Icon, int SortOrder)[]
            {
                ("Batches & Courses", "/batches", "category", 1),
                ("Student Batch Allocation", "/coaching/batch-allocation", "group_add", 2),
                ("Batch Daily Attendance", "/coaching/attendance", "fact_check", 3),
                ("Tests & Test Series", "/coaching/tests", "quiz", 4),
                ("DPP & Study Material", "/study-materials", "auto_stories", 5),
                ("Batch Timetable & Routine", "/coaching/timetable", "calendar_view_week", 6),
                ("Coaching Student ID Cards", "/coaching/id-cards", "badge", 7),
                ("Batch Fee Vouchers & Dues", "/coaching/fee-vouchers", "receipt_long", 8),
                ("Coaching Analytics & Reports", "/coaching/analytics", "insights", 9),
                ("Batch Activities & Clubs", "/coaching/activities", "sports_kabaddi", 10)
            };

            var allRoles = await dbContext.Roles.IgnoreQueryFilters().ToListAsync();

            foreach (var item in subItems)
            {
                var existing = await dbContext.MenuItems.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(m => m.RouteUrl == item.Route);

                if (existing == null)
                {
                    existing = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.NewGuid(),
                        ParentId = parent.Id,
                        Title = item.Title,
                        RouteUrl = item.Route,
                        Icon = item.Icon,
                        SortOrder = item.SortOrder,
                        Module = "Coaching",
                        IsActive = true
                    };
                    dbContext.MenuItems.Add(existing);
                    await dbContext.SaveChangesAsync();
                }
                else
                {
                    existing.ParentId = parent.Id;
                    existing.Module = "Coaching";
                    existing.SortOrder = item.SortOrder;
                    existing.IsActive = true;
                    await dbContext.SaveChangesAsync();
                }

                foreach (var role in allRoles)
                {
                    var hasPerm = await dbContext.RolePermissions.IgnoreQueryFilters()
                        .AnyAsync(rp => rp.RoleId == role.Id && rp.MenuItemId == existing.Id);

                    if (!hasPerm)
                    {
                        var normRole = string.Concat((role.Name ?? string.Empty).Where(char.IsLetterOrDigit)).ToLowerInvariant();
                        bool isSuperAdminRole = normRole == nameof(UserRole.SuperAdmin).ToLowerInvariant();

                        bool canView;
                        bool canCreate;
                        bool canEdit;
                        bool canDelete;

                        if (string.Equals(item.Route, "/coaching/activities", StringComparison.OrdinalIgnoreCase))
                        {
                            // Zero hardcoded role grants: controlled 100% dynamically via Roles & Permissions
                            canView = isSuperAdminRole;
                            canCreate = isSuperAdminRole;
                            canEdit = isSuperAdminRole;
                            canDelete = isSuperAdminRole;
                        }
                        else
                        {
                            var rName = (role.Name ?? "").ToLower();
                            bool isAdmin = rName.Contains("admin") || rName.Contains("principal") || rName.Contains("director") || rName.Contains("owner") || rName.Contains("manager");
                            bool isTeacher = rName.Contains("teacher") || rName.Contains("faculty");
                            bool isAccountant = rName.Contains("account") || rName.Contains("cashier");

                            canView = isAdmin || isTeacher || (isAccountant && (item.Route == "/batches" || item.Route == "/coaching/fee-vouchers" || item.Route == "/coaching/analytics"));
                            canCreate = isAdmin || isTeacher || (isAccountant && item.Route == "/coaching/fee-vouchers");
                            canEdit = isAdmin || isTeacher || (isAccountant && item.Route == "/coaching/fee-vouchers");
                            canDelete = isAdmin;
                        }

                        dbContext.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = role.Id,
                            MenuItemId = existing.Id,
                            CanView = canView,
                            CanCreate = canCreate,
                            CanEdit = canEdit,
                            CanDelete = canDelete
                        });
                    }
                }
                await dbContext.SaveChangesAsync();
            }

            _coachingMenuSeeded = true;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Menu Warning] Coaching auto-seed notice: {ex.Message}");
        }
    }

    private static bool _academicRoutineMenuSeeded = false;

    public static async Task EnsureAcademicRoutineMenuItemsSeededAsync(IIMSERPDbContext dbContext)
    {
        if (_academicRoutineMenuSeeded) return;

        try
        {
            var academicParentId = Guid.Parse("00000000-0000-0000-0000-000000000004");
            var academicParent = await dbContext.MenuItems.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.Id == academicParentId);

            if (academicParent == null)
            {
                academicParent = await dbContext.MenuItems.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(m => m.Title == "Academic Operations" && m.ParentId == null);
            }

            if (academicParent == null) return;

            var routineItems = new (string Title, string Route, string Icon, int SortOrder)[]
            {
                ("Class Timetable & Routine", "/students/timetable", "calendar_view_week", 3),
                ("Teacher & Subject Allocation", "/teachers/assignments", "assignment_ind", 4)
            };

            var allRoles = await dbContext.Roles.IgnoreQueryFilters().ToListAsync();

            foreach (var item in routineItems)
            {
                var existing = await dbContext.MenuItems.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(m => m.RouteUrl == item.Route);

                if (existing == null)
                {
                    existing = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.NewGuid(),
                        ParentId = academicParent.Id,
                        Title = item.Title,
                        RouteUrl = item.Route,
                        Icon = item.Icon,
                        SortOrder = item.SortOrder,
                        Module = "Academic",
                        IsActive = true
                    };
                    dbContext.MenuItems.Add(existing);
                    await dbContext.SaveChangesAsync();
                }
                else
                {
                    bool changed = false;
                    if (existing.ParentId != academicParent.Id)
                    {
                        existing.ParentId = academicParent.Id;
                        changed = true;
                    }
                    if (existing.Module != "Academic")
                    {
                        existing.Module = "Academic";
                        changed = true;
                    }
                    if (existing.Title != item.Title)
                    {
                        existing.Title = item.Title;
                        changed = true;
                    }
                    if (!existing.IsActive)
                    {
                        existing.IsActive = true;
                        changed = true;
                    }
                    if (changed)
                    {
                        await dbContext.SaveChangesAsync();
                    }
                }

                foreach (var role in allRoles)
                {
                    var hasPerm = await dbContext.RolePermissions.IgnoreQueryFilters()
                        .AnyAsync(rp => rp.RoleId == role.Id && rp.MenuItemId == existing.Id);

                    if (!hasPerm)
                    {
                        var rName = (role.Name ?? "").ToLower();
                        bool isAdmin = rName.Contains("admin") || rName.Contains("principal") || rName.Contains("director") || rName.Contains("owner") || rName.Contains("manager");
                        bool isTeacher = rName.Contains("teacher") || rName.Contains("faculty");

                        bool canView = isAdmin || isTeacher;
                        bool canCreate = isAdmin || isTeacher;
                        bool canEdit = isAdmin || isTeacher;
                        bool canDelete = isAdmin;

                        dbContext.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = role.Id,
                            MenuItemId = existing.Id,
                            CanView = canView,
                            CanCreate = canCreate,
                            CanEdit = canEdit,
                            CanDelete = canDelete
                        });
                    }
                }
                await dbContext.SaveChangesAsync();
            }

            _academicRoutineMenuSeeded = true;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Menu Warning] Academic routine auto-seed notice: {ex.Message}");
        }
    }

    private static bool _onlineClassesMenuSeeded = false;
    private static readonly SemaphoreSlim _onlineClassesSeedLock = new(1, 1);

    public static async Task EnsureOnlineClassesMenuSeededAsync(IIMSERPDbContext dbContext)
    {
        if (_onlineClassesMenuSeeded) return;

        await _onlineClassesSeedLock.WaitAsync();
        try
        {
            if (_onlineClassesMenuSeeded) return;

            var academicParentId = Guid.Parse("00000000-0000-0000-0000-000000000004");
            var academicParent = await dbContext.MenuItems.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.Id == academicParentId);

            if (academicParent == null)
            {
                academicParent = await dbContext.MenuItems.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(m => m.Title == "Academic Operations" && m.ParentId == null);
            }

            if (academicParent == null) return;

            var candidates = await dbContext.MenuItems.IgnoreQueryFilters()
                .Where(m => m.RouteUrl == "/online-classes" || m.RouteUrl == "/live-classes")
                .OrderBy(m => m.TenantId == null ? 0 : 1)
                .ThenBy(m => m.SortOrder)
                .ToListAsync();

            var existing = candidates.FirstOrDefault();

            if (existing == null)
            {
                existing = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    ParentId = academicParent.Id,
                    Title = "Online Live Classes",
                    RouteUrl = "/online-classes",
                    Icon = "ondemand_video",
                    SortOrder = 2,
                    Module = "Academic",
                    IsActive = true,
                    TenantId = null,
                    BranchId = null
                };
                dbContext.MenuItems.Add(existing);
                await dbContext.SaveChangesAsync();
            }
            else
            {
                bool changed = false;
                if (existing.ParentId != academicParent.Id)
                {
                    existing.ParentId = academicParent.Id;
                    changed = true;
                }
                if (!string.Equals(existing.Module, "Academic", StringComparison.Ordinal))
                {
                    existing.Module = "Academic";
                    changed = true;
                }
                if (existing.Title != "Online Live Classes")
                {
                    existing.Title = "Online Live Classes";
                    changed = true;
                }
                if (existing.RouteUrl != "/online-classes")
                {
                    existing.RouteUrl = "/online-classes";
                    changed = true;
                }
                if (existing.Icon != "ondemand_video")
                {
                    existing.Icon = "ondemand_video";
                    changed = true;
                }
                if (existing.SortOrder != 2)
                {
                    existing.SortOrder = 2;
                    changed = true;
                }
                if (existing.TenantId != null || existing.BranchId != null)
                {
                    existing.TenantId = null;
                    existing.BranchId = null;
                    changed = true;
                }
                if (!existing.IsActive)
                {
                    existing.IsActive = true;
                    changed = true;
                }
                if (changed)
                {
                    await dbContext.SaveChangesAsync();
                }

                if (candidates.Count > 1)
                {
                    var dupIds = candidates.Skip(1).Select(c => c.Id).ToList();
                    var dupPerms = await dbContext.RolePermissions.IgnoreQueryFilters()
                        .Where(rp => dupIds.Contains(rp.MenuItemId))
                        .ToListAsync();
                    if (dupPerms.Count > 0)
                    {
                        dbContext.RolePermissions.RemoveRange(dupPerms);
                    }
                    dbContext.MenuItems.RemoveRange(candidates.Skip(1));
                    await dbContext.SaveChangesAsync();
                }
            }

            var allRoles = await dbContext.Roles.IgnoreQueryFilters().ToListAsync();
            foreach (var role in allRoles)
            {
                var hasPerm = await dbContext.RolePermissions.IgnoreQueryFilters()
                    .AnyAsync(rp => rp.RoleId == role.Id && rp.MenuItemId == existing.Id);

                if (!hasPerm)
                {
                    var rName = (role.Name ?? "").ToLower();
                    bool isAdmin = rName.Contains("admin") || rName.Contains("principal") || rName.Contains("director") || rName.Contains("owner") || rName.Contains("manager");
                    bool isTeacher = rName.Contains("teacher") || rName.Contains("faculty");

                    dbContext.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                    {
                        Id = Guid.NewGuid(),
                        RoleId = role.Id,
                        MenuItemId = existing.Id,
                        CanView = true,
                        CanCreate = isAdmin || isTeacher,
                        CanEdit = isAdmin || isTeacher,
                        CanDelete = isAdmin || isTeacher
                    });
                }
            }
            await dbContext.SaveChangesAsync();
            _onlineClassesMenuSeeded = true;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Menu Warning] Online classes menu auto-seed notice: {ex.Message}");
        }
        finally
        {
            _onlineClassesSeedLock.Release();
        }
    }

    private static bool _quickSettingsMenuSeeded = false;

    public static async Task EnsureQuickSettingsMenuItemsSeededAsync(IIMSERPDbContext dbContext)
    {
        if (_quickSettingsMenuSeeded) return;

        try
        {
            var quickItems = new (string Title, string Route, string Icon, int SortOrder, bool RestrictedByDefault)[]
            {
                ("Quick Settings: General", "/settings/quick/general", "school", 901, false),
                ("Quick Settings: Modules (SaaS)", "/settings/quick/modules", "hub", 902, true),
                ("Quick Settings: Automation Triggers", "/settings/quick/automation", "bolt", 903, true),
                ("Quick Settings: Theme & Layout", "/settings/quick/appearance", "palette", 904, false),
                ("Quick Settings: Diagnostics & Shortcuts", "/settings/quick/shortcuts", "grid_view", 905, false)
            };

            var allRoles = await dbContext.Roles.IgnoreQueryFilters().ToListAsync();

            foreach (var item in quickItems)
            {
                var existing = await dbContext.MenuItems.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(m => m.RouteUrl == item.Route);

                if (existing == null)
                {
                    existing = new IMSERP.Domain.Entities.MenuItem
                    {
                        Id = Guid.NewGuid(),
                        ParentId = null,
                        Title = item.Title,
                        RouteUrl = item.Route,
                        Icon = item.Icon,
                        SortOrder = item.SortOrder,
                        Module = "Settings",
                        IsActive = true
                    };
                    dbContext.MenuItems.Add(existing);
                    await dbContext.SaveChangesAsync();
                }

                foreach (var role in allRoles)
                {
                    var hasPerm = await dbContext.RolePermissions.IgnoreQueryFilters()
                        .AnyAsync(rp => rp.RoleId == role.Id && rp.MenuItemId == existing.Id);

                    if (!hasPerm)
                    {
                        var normRole = string.Concat((role.Name ?? string.Empty).Where(char.IsLetterOrDigit)).ToLowerInvariant();
                        bool isSuperAdminRole = normRole == "superadmin";
                        bool allow = item.RestrictedByDefault ? isSuperAdminRole : true;

                        dbContext.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = role.Id,
                            MenuItemId = existing.Id,
                            CanView = allow,
                            CanCreate = allow,
                            CanEdit = allow,
                            CanDelete = isSuperAdminRole
                        });
                    }
                }
                await dbContext.SaveChangesAsync();
            }

            _quickSettingsMenuSeeded = true;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Menu Warning] Quick settings permission auto-seed notice: {ex.Message}");
        }
    }

    private static bool _coCurricularMenuSeeded = false;
    private static readonly SemaphoreSlim _coCurricularSeedLock = new(1, 1);

    public static async Task EnsureCoCurricularMenuItemSeededAsync(IIMSERPDbContext dbContext)
    {
        if (_coCurricularMenuSeeded) return;

        await _coCurricularSeedLock.WaitAsync();
        try
        {
            if (_coCurricularMenuSeeded) return;

            var parentCandidates = await dbContext.MenuItems.IgnoreQueryFilters()
                .Where(m => m.ParentId == null && (m.Module == "Activities" || m.Title == "Activities"))
                .OrderBy(m => m.TenantId == null ? 0 : 1)
                .ThenBy(m => m.SortOrder)
                .ToListAsync();

            var activitiesParent = parentCandidates.FirstOrDefault();
            bool isMigratingModule = activitiesParent == null || parentCandidates.Count > 1;

            if (activitiesParent == null)
            {
                activitiesParent = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    ParentId = null,
                    Title = "Activities",
                    RouteUrl = null,
                    Icon = "sports_kabaddi",
                    SortOrder = 6,
                    Module = "Activities",
                    IsActive = true,
                    TenantId = null,
                    BranchId = null
                };
                dbContext.MenuItems.Add(activitiesParent);
                await dbContext.SaveChangesAsync();
            }
            else
            {
                bool parentChanged = false;
                if (activitiesParent.Module != "Activities")
                {
                    activitiesParent.Module = "Activities";
                    isMigratingModule = true;
                    parentChanged = true;
                }
                if (activitiesParent.Title != "Activities")
                {
                    activitiesParent.Title = "Activities";
                    parentChanged = true;
                }
                if (activitiesParent.TenantId != null || activitiesParent.BranchId != null)
                {
                    activitiesParent.TenantId = null;
                    activitiesParent.BranchId = null;
                    isMigratingModule = true;
                    parentChanged = true;
                }
                if (!activitiesParent.IsActive)
                {
                    activitiesParent.IsActive = true;
                    parentChanged = true;
                }
                if (parentChanged)
                {
                    await dbContext.SaveChangesAsync();
                }

                if (parentCandidates.Count > 1)
                {
                    var duplicateParentIds = parentCandidates.Skip(1).Select(p => p.Id).ToList();
                    var orphanChildren = await dbContext.MenuItems.IgnoreQueryFilters()
                        .Where(m => m.ParentId.HasValue && duplicateParentIds.Contains(m.ParentId.Value))
                        .ToListAsync();
                    foreach (var child in orphanChildren)
                    {
                        child.ParentId = activitiesParent.Id;
                    }

                    var dupParentPerms = await dbContext.RolePermissions.IgnoreQueryFilters()
                        .Where(rp => duplicateParentIds.Contains(rp.MenuItemId))
                        .ToListAsync();
                    if (dupParentPerms.Count > 0)
                    {
                        dbContext.RolePermissions.RemoveRange(dupParentPerms);
                    }
                    dbContext.MenuItems.RemoveRange(parentCandidates.Skip(1));
                    await dbContext.SaveChangesAsync();
                }
            }

            var childCandidates = await dbContext.MenuItems.IgnoreQueryFilters()
                .Where(m => m.RouteUrl == "/activities")
                .OrderBy(m => m.TenantId == null ? 0 : 1)
                .ThenBy(m => m.SortOrder)
                .ToListAsync();

            var existing = childCandidates.FirstOrDefault();

            if (existing == null)
            {
                isMigratingModule = true;
                existing = new IMSERP.Domain.Entities.MenuItem
                {
                    Id = Guid.NewGuid(),
                    ParentId = activitiesParent.Id,
                    Title = "Clubs, Houses & Activities",
                    RouteUrl = "/activities",
                    Icon = "sports_kabaddi",
                    SortOrder = 1,
                    Module = "Activities",
                    IsActive = true,
                    TenantId = null,
                    BranchId = null
                };
                dbContext.MenuItems.Add(existing);
                await dbContext.SaveChangesAsync();
            }
            else
            {
                bool childChanged = false;
                if (existing.ParentId != activitiesParent.Id)
                {
                    existing.ParentId = activitiesParent.Id;
                    childChanged = true;
                }
                if (!string.Equals(existing.Module, "Activities", StringComparison.OrdinalIgnoreCase))
                {
                    existing.Module = "Activities";
                    isMigratingModule = true;
                    childChanged = true;
                }
                if (existing.TenantId != null || existing.BranchId != null)
                {
                    existing.TenantId = null;
                    existing.BranchId = null;
                    isMigratingModule = true;
                    childChanged = true;
                }
                if (existing.Title != "Clubs, Houses & Activities")
                {
                    existing.Title = "Clubs, Houses & Activities";
                    childChanged = true;
                }
                if (existing.SortOrder != 1)
                {
                    existing.SortOrder = 1;
                    childChanged = true;
                }
                if (!existing.IsActive)
                {
                    existing.IsActive = true;
                    childChanged = true;
                }
                if (childChanged)
                {
                    await dbContext.SaveChangesAsync();
                }

                if (childCandidates.Count > 1)
                {
                    isMigratingModule = true;
                    var dupChildIds = childCandidates.Skip(1).Select(c => c.Id).ToList();
                    var dupChildPerms = await dbContext.RolePermissions.IgnoreQueryFilters()
                        .Where(rp => dupChildIds.Contains(rp.MenuItemId))
                        .ToListAsync();
                    if (dupChildPerms.Count > 0)
                    {
                        dbContext.RolePermissions.RemoveRange(dupChildPerms);
                    }
                    dbContext.MenuItems.RemoveRange(childCandidates.Skip(1));
                    await dbContext.SaveChangesAsync();
                }
            }

            var trackedMenuIds = new[] { activitiesParent.Id, existing.Id };
            var existingPermissions = await dbContext.RolePermissions.IgnoreQueryFilters()
                .Where(rp => trackedMenuIds.Contains(rp.MenuItemId))
                .ToListAsync();

            var allRoles = await dbContext.Roles.IgnoreQueryFilters().ToListAsync();
            foreach (var role in allRoles)
            {
                var normRole = string.Concat((role.Name ?? string.Empty).Where(char.IsLetterOrDigit)).ToLowerInvariant();
                bool isSuperAdminRole = normRole == nameof(UserRole.SuperAdmin).ToLowerInvariant();

                foreach (var menuId in trackedMenuIds)
                {
                    var perm = existingPermissions.FirstOrDefault(rp => rp.RoleId == role.Id && rp.MenuItemId == menuId);
                    if (perm == null)
                    {
                        dbContext.RolePermissions.Add(new IMSERP.Domain.Entities.RolePermission
                        {
                            Id = Guid.NewGuid(),
                            RoleId = role.Id,
                            MenuItemId = menuId,
                            CanView = isSuperAdminRole,
                            CanCreate = isSuperAdminRole,
                            CanEdit = isSuperAdminRole,
                            CanDelete = isSuperAdminRole
                        });
                    }
                    else if (isMigratingModule)
                    {
                        perm.CanView = isSuperAdminRole;
                        perm.CanCreate = isSuperAdminRole;
                        perm.CanEdit = isSuperAdminRole;
                        perm.CanDelete = isSuperAdminRole;
                    }
                }
            }
            await dbContext.SaveChangesAsync();
            _coCurricularMenuSeeded = true;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Menu Warning] Co-curricular menu auto-seed notice: {ex.Message}");
        }
        finally
        {
            _coCurricularSeedLock.Release();
        }
    }
}

public sealed record SaveMenuItemRequest(
    string Title,
    string? RouteUrl,
    string? Icon,
    Guid? ParentId,
    int SortOrder,
    string Module,
    bool IsActive);

public sealed record ManagedMenuItemDto(
    Guid Id,
    string Title,
    string? RouteUrl,
    string? Icon,
    Guid? ParentId,
    string? ParentTitle,
    int Level,
    int SortOrder,
    string Module,
    bool IsActive,
    Guid? TenantId,
    Guid? BranchId,
    bool CanEdit,
    bool CanDelete);

public sealed record MenuManagementPermissionsDto(bool CanCreate, bool CanEdit, bool CanDelete);

public sealed record ManagedMenuOptionDto(
    Guid Id,
    string Title,
    Guid? ParentId,
    string Module,
    bool IsActive,
    bool CanManage);

internal enum MenuPermission
{
    View,
    Create,
    Edit,
    Delete
}

internal sealed record MenuPermissionSnapshot(bool CanView, bool CanCreate, bool CanEdit, bool CanDelete);
