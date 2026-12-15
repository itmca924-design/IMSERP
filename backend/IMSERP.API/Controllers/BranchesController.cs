using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class BranchesController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    public BranchesController(IIMSERPDbContext dbContext, ICurrentUserService currentUser)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    [HttpGet]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<BranchDto>>> GetAllBranches()
    {
        var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

        List<Branch> branches;
        if (isSuperAdmin)
        {
            branches = await _dbContext.Branches
                .IgnoreQueryFilters()
                .Include(b => b.Tenant)
                .AsNoTracking()
                .Where(b => b.IsActive)
                .OrderBy(b => b.Tenant != null ? b.Tenant.Name : "")
                .ThenByDescending(b => b.IsMainBranch)
                .ThenBy(b => b.Name)
                .ToListAsync();
        }
        else
        {
            branches = await _dbContext.Branches
                .AsNoTracking()
                .OrderByDescending(b => b.IsMainBranch)
                .ThenBy(b => b.Name)
                .ToListAsync();
        }

        var branchIds = branches.Select(b => b.Id).ToList();

        var studentCounts = await _dbContext.Students.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(s => s.BranchId.HasValue && branchIds.Contains(s.BranchId.Value) && !s.IsDeleted)
            .GroupBy(s => s.BranchId!.Value)
            .Select(g => new { BranchId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.BranchId, x => x.Count);

        var batchCounts = await _dbContext.Batches.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(bat => bat.BranchId.HasValue && branchIds.Contains(bat.BranchId.Value) && !bat.IsDeleted)
            .GroupBy(bat => bat.BranchId!.Value)
            .Select(g => new { BranchId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.BranchId, x => x.Count);

        var roomCounts = await _dbContext.Rooms.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(r => branchIds.Contains(r.BranchId))
            .GroupBy(r => r.BranchId)
            .Select(g => new { BranchId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.BranchId, x => x.Count);

        var result = new List<BranchDto>(branches.Count);
        foreach (var b in branches)
        {
            var studentCount = studentCounts.TryGetValue(b.Id, out var sc) ? sc : 0;
            var batchCount = batchCounts.TryGetValue(b.Id, out var bc) ? bc : 0;
            var roomCount = roomCounts.TryGetValue(b.Id, out var rc) ? rc : 0;

            var displayName = isSuperAdmin && b.Tenant != null && !string.IsNullOrWhiteSpace(b.Tenant.Name)
                ? $"{b.Name} [{b.Tenant.Name}]"
                : b.Name;

            result.Add(new BranchDto(
                b.Id,
                b.TenantId,
                displayName,
                b.Code,
                b.Address,
                b.ContactPhone,
                b.IsMainBranch,
                b.IsActive,
                b.CreatedAt,
                studentCount,
                batchCount,
                roomCount,
                b.Email,
                b.City,
                b.State,
                b.Pincode
            ));
        }

        return Ok(result);
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<BranchDto>> GetBranchById(Guid id)
    {
        var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);

        IQueryable<Branch> query = _dbContext.Branches.AsNoTracking();
        if (isSuperAdmin)
        {
            query = _dbContext.Branches.IgnoreQueryFilters().Include(b => b.Tenant).AsNoTracking();
        }

        var b = await query.FirstOrDefaultAsync(x => x.Id == id);

        if (b == null) return NotFound(new { message = "Branch not found." });

        var studentCount = await _dbContext.Students.IgnoreQueryFilters().CountAsync(s => s.TenantId == b.TenantId && s.BranchId == b.Id);
        var batchCount = await _dbContext.Batches.IgnoreQueryFilters().CountAsync(bat => bat.TenantId == b.TenantId && bat.BranchId == b.Id);
        var roomCount = await _dbContext.Rooms.IgnoreQueryFilters().CountAsync(r => r.TenantId == b.TenantId && r.BranchId == b.Id);

        var displayName = isSuperAdmin && b.Tenant != null && !string.IsNullOrWhiteSpace(b.Tenant.Name)
            ? $"{b.Name} [{b.Tenant.Name}]"
            : b.Name;

        return Ok(new BranchDto(
            b.Id,
            b.TenantId,
            displayName,
            b.Code,
            b.Address,
            b.ContactPhone,
            b.IsMainBranch,
            b.IsActive,
            b.CreatedAt,
            studentCount,
            batchCount,
            roomCount,
            b.Email,
            b.City,
            b.State,
            b.Pincode
        ));
    }

    [HttpGet("quota")]
    [IMSERP.API.Services.SkipMenuPermission]
    public async Task<ActionResult> GetBranchQuota()
    {
        var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var tenant = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        var totalBranchesCount = await _dbContext.Branches
            .IgnoreQueryFilters()
            .AsNoTracking()
            .CountAsync(b => b.TenantId == _currentUser.TenantId);

        var activeBranchesCount = await _dbContext.Branches
            .IgnoreQueryFilters()
            .AsNoTracking()
            .CountAsync(b => b.TenantId == _currentUser.TenantId && b.IsActive);

        var maxLimit = Math.Max(1, tenant?.MaxBranchesLimit ?? 1);
        var allowMultiBranch = tenant?.AllowMultiBranch ?? false;
        var canCreateBranch = isSuperAdmin || (allowMultiBranch && totalBranchesCount < maxLimit);

        return Ok(new
        {
            tenantId = _currentUser.TenantId,
            currentBranchesCount = totalBranchesCount,
            activeBranchesCount,
            maxBranchesLimit = maxLimit,
            allowMultiBranch,
            canCreateBranch,
            isSuperAdmin
        });
    }

    [HttpPost]
    public async Task<ActionResult<BranchDto>> CreateBranch([FromBody] CreateBranchDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name) || string.IsNullOrWhiteSpace(dto.Code))
        {
            return BadRequest(new { message = "Branch Name and Branch Code are required." });
        }

        var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        var tenant = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId);

        if (tenant == null)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Invalid institute context." });
        }

        var existingBranchCount = await _dbContext.Branches
            .IgnoreQueryFilters()
            .CountAsync(b => b.TenantId == _currentUser.TenantId);

        // Enforce strict Platform Admin licensing lock so customers cannot create extra branches without authorization
        if (!isSuperAdmin)
        {
            if (existingBranchCount >= 1 && !tenant.AllowMultiBranch)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    code = "MULTI_BRANCH_LOCKED",
                    message = "Multi-branch creation is locked by the Platform Administrator. Please contact Platform Support to unlock additional branches for your account."
                });
            }

            var effectiveLimit = Math.Max(1, tenant.MaxBranchesLimit);
            if (existingBranchCount >= effectiveLimit)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    code = "BRANCH_QUOTA_EXCEEDED",
                    message = $"Branch quota reached ({existingBranchCount}/{effectiveLimit} branches used). Please contact the Platform Administrator to increase your branch limit."
                });
            }
        }
        else if (existingBranchCount + 1 > tenant.MaxBranchesLimit)
        {
            // Platform SuperAdmin intentionally creating extra branch: keep quota & flag synchronized
            tenant.MaxBranchesLimit = existingBranchCount + 1;
            if (existingBranchCount + 1 > 1) tenant.AllowMultiBranch = true;
        }

        var normalizedCode = dto.Code.Trim().ToUpperInvariant();
        var codeExists = await _dbContext.Branches
            .AnyAsync(b => b.Code.ToUpper() == normalizedCode);

        if (codeExists)
        {
            return Conflict(new { message = $"Branch code '{normalizedCode}' is already registered in your institute." });
        }

        var branch = new Branch
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            Name = dto.Name.Trim(),
            Code = normalizedCode,
            Address = dto.Address?.Trim(),
            ContactPhone = dto.ContactPhone?.Trim(),
            Email = dto.Email?.Trim(),
            City = dto.City?.Trim(),
            State = dto.State?.Trim(),
            Pincode = dto.Pincode?.Trim(),
            IsMainBranch = dto.IsMainBranch,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.Branches.Add(branch);

        // Auto-create a default Room for this new branch
        var defaultRoom = new Room
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = branch.Id,
            RoomNumber = "Room 101",
            Capacity = 40,
            Floor = "Ground Floor",
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };
        _dbContext.Rooms.Add(defaultRoom);

        await _dbContext.SaveChangesAsync();

        return CreatedAtAction(nameof(GetBranchById), new { id = branch.Id }, new BranchDto(
            branch.Id,
            branch.TenantId,
            branch.Name,
            branch.Code,
            branch.Address,
            branch.ContactPhone,
            branch.IsMainBranch,
            branch.IsActive,
            branch.CreatedAt,
            0,
            0,
            1,
            branch.Email,
            branch.City,
            branch.State,
            branch.Pincode
        ));
    }

    [HttpPut("{id}")]
    public async Task<ActionResult> UpdateBranch(Guid id, [FromBody] UpdateBranchDto dto)
    {
        var branch = await _dbContext.Branches.FirstOrDefaultAsync(b => b.Id == id);
        if (branch == null) return NotFound(new { message = "Branch not found." });

        var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        if (!isSuperAdmin && !branch.IsActive && dto.IsActive)
        {
            var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == branch.TenantId);
            var activeCount = await _dbContext.Branches.CountAsync(b => b.TenantId == branch.TenantId && b.IsActive && b.Id != branch.Id);
            var effectiveLimit = Math.Max(1, tenant?.MaxBranchesLimit ?? 1);
            if ((activeCount >= 1 && !(tenant?.AllowMultiBranch ?? false)) || activeCount >= effectiveLimit)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    message = $"Cannot activate branch. Your active campus limit ({effectiveLimit}) or multi-branch access is controlled by the Platform Administrator."
                });
            }
        }

        branch.Name = dto.Name.Trim();
        branch.Address = dto.Address?.Trim();
        branch.ContactPhone = dto.ContactPhone?.Trim();
        if (dto.Email != null) branch.Email = string.IsNullOrWhiteSpace(dto.Email) ? null : dto.Email.Trim();
        if (dto.City != null) branch.City = string.IsNullOrWhiteSpace(dto.City) ? null : dto.City.Trim();
        if (dto.State != null) branch.State = string.IsNullOrWhiteSpace(dto.State) ? null : dto.State.Trim();
        if (dto.Pincode != null) branch.Pincode = string.IsNullOrWhiteSpace(dto.Pincode) ? null : dto.Pincode.Trim();
        branch.IsActive = dto.IsActive;

        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Branch details updated successfully." });
    }

    [HttpPatch("{id}/toggle-status")]
    public async Task<ActionResult> ToggleBranchStatus(Guid id)
    {
        var branch = await _dbContext.Branches.FirstOrDefaultAsync(b => b.Id == id);
        if (branch == null) return NotFound(new { message = "Branch not found." });

        var isSuperAdmin = string.Equals(_currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase);
        if (!isSuperAdmin && !branch.IsActive)
        {
            var tenant = await _dbContext.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == branch.TenantId);
            var activeCount = await _dbContext.Branches.CountAsync(b => b.TenantId == branch.TenantId && b.IsActive && b.Id != branch.Id);
            var effectiveLimit = Math.Max(1, tenant?.MaxBranchesLimit ?? 1);
            if ((activeCount >= 1 && !(tenant?.AllowMultiBranch ?? false)) || activeCount >= effectiveLimit)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    message = $"Branch activation blocked. Your campus limit ({effectiveLimit}) or multi-branch permission requires Platform Administrator approval."
                });
            }
        }

        if (branch.IsMainBranch && branch.IsActive)
        {
            return BadRequest(new { message = "The Main Branch cannot be deactivated." });
        }

        branch.IsActive = !branch.IsActive;
        await _dbContext.SaveChangesAsync();

        return Ok(new { message = $"Branch {(branch.IsActive ? "activated" : "deactivated")} successfully.", isActive = branch.IsActive });
    }
}
