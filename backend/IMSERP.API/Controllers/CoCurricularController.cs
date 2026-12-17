using System.Text.RegularExpressions;
using IMSERP.API.Services;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/co-curricular")]
[Authorize]
public class CoCurricularController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IMenuPermissionService _menuPermissions;

    public CoCurricularController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IMenuPermissionService menuPermissions)
    {
        _db = db;
        _currentUser = currentUser;
        _menuPermissions = menuPermissions;
    }

    private Guid? ResolveBranchFilter(Guid? branchId) =>
        branchId.HasValue && branchId.Value != Guid.Empty ? branchId : _currentUser.BranchId;

    private static string ResolveDivisionScope(string? divisionScope) =>
        string.Equals(divisionScope, "Coaching", StringComparison.OrdinalIgnoreCase) ? "Coaching" : "School";

    private static string ResolveDivisionRoute(string? divisionScope) =>
        ResolveDivisionScope(divisionScope) == "Coaching" ? "/coaching/activities" : "/activities";

    private static string? ResolveStudentRoll(Student s, string division) =>
        division == "Coaching"
            ? (!string.IsNullOrEmpty(s.CoachingRollNumber) ? s.CoachingRollNumber : s.RollNumber)
            : (!string.IsNullOrEmpty(s.SchoolRollNumber) ? s.SchoolRollNumber : s.RollNumber);

    // ── Summary KPIs ──────────────────────────────────────────────────────────
    [HttpGet("summary")]
    public async Task<ActionResult<CoCurricularSummaryDto>> GetSummary(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? divisionScope = "School")
    {
        var division = ResolveDivisionScope(divisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = ResolveBranchFilter(branchId);

        var housesQuery = _db.SchoolHouses.AsNoTracking().Where(h => h.IsActive && h.DivisionScope == division);
        var activitiesQuery = _db.CoCurricularActivities.AsNoTracking().Where(a => a.IsActive && a.DivisionScope == division);
        var enrollQuery = _db.StudentActivityEnrollments.AsNoTracking()
            .Where(e => e.Status == "Active" && e.Activity != null && e.Activity.DivisionScope == division);
        var attQuery = _db.StudentActivityAttendances.AsNoTracking()
            .Where(a => a.Activity != null && a.Activity.DivisionScope == division);
        var coScholasticQuery = _db.StudentCoScholasticGrades.AsNoTracking();

        if (effectiveBranchId.HasValue)
        {
            housesQuery = housesQuery.Where(h => h.BranchId == null || h.BranchId == effectiveBranchId.Value);
            activitiesQuery = activitiesQuery.Where(a => a.BranchId == null || a.BranchId == effectiveBranchId.Value);
            enrollQuery = enrollQuery.Where(e => e.BranchId == null || e.BranchId == effectiveBranchId.Value);
            attQuery = attQuery.Where(a => a.BranchId == null || a.BranchId == effectiveBranchId.Value);
            coScholasticQuery = coScholasticQuery.Where(c => c.BranchId == null || c.BranchId == effectiveBranchId.Value);
        }

        var totalHouses = await housesQuery.CountAsync();
        var activeActivities = await activitiesQuery.CountAsync();
        var linkedEventsCount = await activitiesQuery.CountAsync(a => a.SchoolEventId != null);
        var totalEnrollments = await enrollQuery.CountAsync();
        var totalAtt = await attQuery.CountAsync();
        var presentAtt = totalAtt > 0 ? await attQuery.CountAsync(a => a.Status == "Present") : 0;
        var attendancePct = totalAtt > 0 ? Math.Round((decimal)presentAtt * 100m / totalAtt, 1) : 0m;
        var coScholasticCount = division == "School"
            ? await coScholasticQuery.Select(g => g.StudentId).Distinct().CountAsync()
            : 0;

        return Ok(new CoCurricularSummaryDto(
            totalHouses,
            activeActivities,
            totalEnrollments,
            linkedEventsCount,
            attendancePct,
            coScholasticCount
        ));
    }

    // ── School / Coaching Houses & Teams CRUD & Allocation ────────────────────
    [HttpGet("houses")]
    public async Task<ActionResult<IEnumerable<SchoolHouseDto>>> GetHouses(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? divisionScope = "School")
    {
        var division = ResolveDivisionScope(divisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = ResolveBranchFilter(branchId);
        var query = _db.SchoolHouses.AsNoTracking()
            .Include(h => h.Branch)
            .Where(h => h.DivisionScope == division);
        if (effectiveBranchId.HasValue)
            query = query.Where(h => h.BranchId == null || h.BranchId == effectiveBranchId.Value);

        var houses = await query.OrderBy(h => h.Name).ToListAsync();
        var houseIds = houses.Select(h => h.Id).ToList();

        var memberCounts = await _db.Students.AsNoTracking()
            .Where(s => s.IsActive &&
                        (division == "Coaching" ? s.IsCoachingStudent : s.IsSchoolStudent) &&
                        s.HouseId != null &&
                        houseIds.Contains(s.HouseId.Value))
            .GroupBy(s => s.HouseId!.Value)
            .Select(g => new { HouseId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.HouseId, x => x.Count);

        var earnedPoints = await _db.StudentActivityEnrollments.AsNoTracking()
            .Where(e => e.Activity != null &&
                        e.Activity.DivisionScope == division &&
                        e.Student != null &&
                        (division == "Coaching" ? e.Student.IsCoachingStudent : e.Student.IsSchoolStudent) &&
                        e.Student.HouseId != null &&
                        houseIds.Contains(e.Student.HouseId.Value))
            .GroupBy(e => e.Student!.HouseId!.Value)
            .Select(g => new { HouseId = g.Key, Points = g.Sum(x => x.HousePointsEarned) })
            .ToDictionaryAsync(x => x.HouseId, x => x.Points);

        var result = houses.Select(h =>
        {
            memberCounts.TryGetValue(h.Id, out var members);
            earnedPoints.TryGetValue(h.Id, out var earned);
            return new SchoolHouseDto(
                h.Id,
                h.TenantId,
                h.BranchId,
                h.Branch?.Name,
                h.Name,
                h.ColorHex,
                h.Motto,
                h.CoordinatorTeacherId,
                h.CoordinatorName,
                h.BonusPoints,
                earned,
                h.BonusPoints + earned,
                members,
                h.IsActive,
                h.CreatedAt,
                h.DivisionScope
            );
        }).OrderByDescending(h => h.TotalPoints).ThenBy(h => h.Name).ToList();

        return Ok(result);
    }

    [HttpPost("houses")]
    public async Task<ActionResult<SchoolHouseDto>> CreateHouse([FromBody] SaveSchoolHouseDto dto)
    {
        var division = ResolveDivisionScope(dto.DivisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.Create))
            return Forbid();
        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "House / Team name is required." });

        var effectiveBranchId = ResolveBranchFilter(dto.BranchId);
        var duplicate = await _db.SchoolHouses.AnyAsync(h =>
            h.DivisionScope == division &&
            h.Name.ToLower() == dto.Name.Trim().ToLower() &&
            h.BranchId == effectiveBranchId);
        if (duplicate)
            return BadRequest(new { message = "A house / team with this name already exists." });

        string? coordinatorName = dto.CoordinatorName?.Trim();
        if (dto.CoordinatorTeacherId.HasValue && string.IsNullOrWhiteSpace(coordinatorName))
        {
            coordinatorName = await _db.Teachers.AsNoTracking()
                .Where(t => t.Id == dto.CoordinatorTeacherId.Value)
                .Select(t => t.FullName)
                .FirstOrDefaultAsync();
        }

        var house = new SchoolHouse
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effectiveBranchId,
            DivisionScope = division,
            Name = dto.Name.Trim(),
            ColorHex = string.IsNullOrWhiteSpace(dto.ColorHex) ? "#2563eb" : dto.ColorHex.Trim(),
            Motto = string.IsNullOrWhiteSpace(dto.Motto) ? null : dto.Motto.Trim(),
            CoordinatorTeacherId = dto.CoordinatorTeacherId,
            CoordinatorName = coordinatorName,
            BonusPoints = dto.BonusPoints,
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        _db.SchoolHouses.Add(house);
        await _db.SaveChangesAsync();

        return Ok(new SchoolHouseDto(
            house.Id, house.TenantId, house.BranchId, null,
            house.Name, house.ColorHex, house.Motto,
            house.CoordinatorTeacherId, house.CoordinatorName,
            house.BonusPoints, 0, house.BonusPoints, 0,
            house.IsActive, house.CreatedAt, house.DivisionScope));
    }

    [HttpPut("houses/{id}")]
    public async Task<ActionResult<SchoolHouseDto>> UpdateHouse(Guid id, [FromBody] SaveSchoolHouseDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "House / Team name is required." });

        var house = await _db.SchoolHouses.FirstOrDefaultAsync(h => h.Id == id);
        if (house == null) return NotFound(new { message = "House not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(house.DivisionScope), MenuPermissionOperation.Edit))
            return Forbid();

        string? coordinatorName = dto.CoordinatorName?.Trim();
        if (dto.CoordinatorTeacherId.HasValue && string.IsNullOrWhiteSpace(coordinatorName))
        {
            coordinatorName = await _db.Teachers.AsNoTracking()
                .Where(t => t.Id == dto.CoordinatorTeacherId.Value)
                .Select(t => t.FullName)
                .FirstOrDefaultAsync();
        }

        house.Name = dto.Name.Trim();
        house.ColorHex = string.IsNullOrWhiteSpace(dto.ColorHex) ? house.ColorHex : dto.ColorHex.Trim();
        house.Motto = string.IsNullOrWhiteSpace(dto.Motto) ? null : dto.Motto.Trim();
        house.CoordinatorTeacherId = dto.CoordinatorTeacherId;
        house.CoordinatorName = coordinatorName;
        house.BonusPoints = dto.BonusPoints;
        house.IsActive = dto.IsActive;
        if (dto.BranchId.HasValue) house.BranchId = dto.BranchId;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Updated successfully." });
    }

    [HttpDelete("houses/{id}")]
    public async Task<ActionResult> DeleteHouse(Guid id)
    {
        var house = await _db.SchoolHouses.FirstOrDefaultAsync(h => h.Id == id);
        if (house == null) return NotFound(new { message = "House not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(house.DivisionScope), MenuPermissionOperation.Delete))
            return Forbid();

        var assignedStudents = await _db.Students.Where(s => s.HouseId == id).ToListAsync();
        foreach (var s in assignedStudents)
        {
            s.HouseId = null;
        }

        _db.SchoolHouses.Remove(house);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Deleted successfully." });
    }

    [HttpGet("house-students")]
    public async Task<ActionResult<PagedResultDto<HouseStudentRowDto>>> GetHouseStudents(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? divisionScope = "School",
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] Guid? houseId = null,
        [FromQuery] string? houseStatus = "all",
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "studentName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10)
    {
        var division = ResolveDivisionScope(divisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 1000);

        var effectiveBranchId = ResolveBranchFilter(branchId);
        var query = _db.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch).ThenInclude(b => b!.Class)
            .Include(s => s.House)
            .Where(s => s.IsActive && (division == "Coaching" ? s.IsCoachingStudent : s.IsSchoolStudent));

        if (effectiveBranchId.HasValue)
            query = query.Where(s => s.BranchId == effectiveBranchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = division == "Coaching"
                ? query.Where(s => (s.Batch != null && s.Batch.ClassId == classId.Value) || s.ClassId == classId.Value)
                : query.Where(s => s.ClassId == classId.Value);
        }
        if (division == "School" && sectionId.HasValue && sectionId.Value != Guid.Empty)
            query = query.Where(s => s.SectionId == sectionId.Value);
        if (division == "Coaching" && batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(s => s.BatchId == batchId.Value);

        if (houseId.HasValue && houseId.Value != Guid.Empty)
            query = query.Where(s => s.HouseId == houseId.Value && s.House != null && s.House.DivisionScope == division);
        else if (string.Equals(houseStatus, "assigned", StringComparison.OrdinalIgnoreCase))
            query = query.Where(s => s.HouseId != null && s.House != null && s.House.DivisionScope == division);
        else if (string.Equals(houseStatus, "unassigned", StringComparison.OrdinalIgnoreCase))
            query = query.Where(s => s.HouseId == null || s.House == null || s.House.DivisionScope != division);

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                (s.ParentName != null && s.ParentName.ToLower().Contains(term)) ||
                (s.ParentWhatsAppPhone != null && s.ParentWhatsAppPhone.ToLower().Contains(term)) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.RollNumber != null && s.RollNumber.ToLower().Contains(term)) ||
                (s.SchoolRollNumber != null && s.SchoolRollNumber.ToLower().Contains(term)) ||
                (s.CoachingRollNumber != null && s.CoachingRollNumber.ToLower().Contains(term)) ||
                (s.House != null && s.House.DivisionScope == division && s.House.Name.ToLower().Contains(term)));
        }

        query = (sortBy?.Trim().ToLowerInvariant(), sortDescending) switch
        {
            ("studentname", true) => query.OrderByDescending(s => s.StudentName),
            ("rollnumber", false) => query.OrderBy(s => division == "Coaching" ? (s.CoachingRollNumber ?? s.RollNumber) : (s.SchoolRollNumber ?? s.RollNumber)).ThenBy(s => s.StudentName),
            ("rollnumber", true) => query.OrderByDescending(s => division == "Coaching" ? (s.CoachingRollNumber ?? s.RollNumber) : (s.SchoolRollNumber ?? s.RollNumber)).ThenBy(s => s.StudentName),
            ("classname", false) => query.OrderBy(s => s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : "")).ThenBy(s => s.StudentName),
            ("classname", true) => query.OrderByDescending(s => s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : "")).ThenBy(s => s.StudentName),
            ("housename", false) => query.OrderBy(s => s.House != null && s.House.DivisionScope == division ? s.House.Name : "zzzz").ThenBy(s => s.StudentName),
            ("housename", true) => query.OrderByDescending(s => s.House != null && s.House.DivisionScope == division ? s.House.Name : "").ThenBy(s => s.StudentName),
            _ => query.OrderBy(s => s.StudentName)
        };

        var totalCount = await query.CountAsync();
        var list = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new HouseStudentRowDto(
                s.Id,
                s.StudentName,
                ResolveStudentRoll(s, division),
                s.AdmissionNumber,
                division == "Coaching" ? (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : s.Class != null ? s.Class.Name : null) : (s.Class != null ? s.Class.Name : null),
                division == "School" ? (s.Section != null ? s.Section.Name : null) : null,
                division == "Coaching" ? (s.Batch != null ? s.Batch.Name : null) : null,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.House != null && s.House.DivisionScope == division ? s.HouseId : null,
                s.House != null && s.House.DivisionScope == division ? s.House.Name : null,
                s.House != null && s.House.DivisionScope == division ? s.House.ColorHex : null,
                s.ProfilePhoto,
                s.ParentName,
                s.ParentWhatsAppPhone
            ))
            .ToListAsync();

        return Ok(new PagedResultDto<HouseStudentRowDto>(list, totalCount, pageNumber, pageSize));
    }

    [HttpPost("house-students/assign")]
    public async Task<ActionResult> AssignStudentsToHouse(
        [FromBody] BulkAssignHouseDto dto,
        [FromQuery] string? divisionScope = "School")
    {
        var division = ResolveDivisionScope(divisionScope);
        SchoolHouse? targetHouse = null;
        if (dto.HouseId.HasValue && dto.HouseId.Value != Guid.Empty)
        {
            targetHouse = await _db.SchoolHouses.FirstOrDefaultAsync(h => h.Id == dto.HouseId.Value);
            if (targetHouse == null) return NotFound(new { message = "Target house / team not found." });
            division = ResolveDivisionScope(targetHouse.DivisionScope);
        }

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.Edit))
            return Forbid();
        if (dto.StudentIds == null || dto.StudentIds.Count == 0)
            return BadRequest(new { message = "Please select at least one student." });

        var students = await _db.Students
            .Where(s => dto.StudentIds.Contains(s.Id) && (division == "Coaching" ? s.IsCoachingStudent : s.IsSchoolStudent))
            .ToListAsync();

        foreach (var s in students)
        {
            s.HouseId = dto.HouseId.HasValue && dto.HouseId.Value != Guid.Empty ? dto.HouseId.Value : null;
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Updated assignment for {students.Count} student(s).", updatedCount = students.Count });
    }

    // ── Dynamic Activity Categories (SchoolActivityTypes + Activities FeeHeads) ─
    [HttpGet("activity-categories")]
    public async Task<ActionResult<IEnumerable<string>>> GetActivityCategories(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? divisionScope = "School")
    {
        var division = ResolveDivisionScope(divisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = ResolveBranchFilter(branchId);

        var typesQuery = _db.SchoolActivityTypes.AsNoTracking().Where(t => t.IsActive);
        if (effectiveBranchId.HasValue)
            typesQuery = typesQuery.Where(t => t.BranchId == null || t.BranchId == effectiveBranchId.Value);

        var dbTypes = await typesQuery
            .OrderBy(t => t.DisplayOrder)
            .ThenBy(t => t.Name)
            .Select(t => t.Name)
            .ToListAsync();

        var feeHeadsQuery = _db.FeeHeads.AsNoTracking().Where(f => f.IsActive && f.Category == "Activities");
        if (effectiveBranchId.HasValue)
            feeHeadsQuery = feeHeadsQuery.Where(f => f.BranchId == null || f.BranchId == effectiveBranchId.Value);

        var activityFeeHeads = await feeHeadsQuery
            .OrderBy(f => f.SortOrder)
            .ThenBy(f => f.Name)
            .Select(f => f.Name)
            .ToListAsync();

        var usedCategoriesQuery = _db.CoCurricularActivities.AsNoTracking()
            .Where(a => a.IsActive && a.DivisionScope == division && a.Category != "");
        if (effectiveBranchId.HasValue)
            usedCategoriesQuery = usedCategoriesQuery.Where(a => a.BranchId == null || a.BranchId == effectiveBranchId.Value);

        var usedCategories = await usedCategoriesQuery
            .Select(a => a.Category)
            .Distinct()
            .ToListAsync();

        var merged = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        void AddUnique(IEnumerable<string> items)
        {
            foreach (var item in items)
            {
                var clean = (item ?? "").Trim();
                if (clean.Length > 0 && seen.Add(clean))
                    merged.Add(clean);
            }
        }

        AddUnique(usedCategories);
        AddUnique(dbTypes);
        AddUnique(activityFeeHeads);

        if (merged.Count == 0)
        {
            AddUnique(division == "Coaching"
                ? new[] { "Workshop", "Test Series", "Olympiad", "Doubt Camp", "Seminar", "Other" }
                : new[] { "Sports", "Cultural", "Arts", "Club", "Literary", "STEM", "NCC / Scouts", "Other" });
        }
        else if (!seen.Contains("Other"))
        {
            merged.Add("Other");
        }

        return Ok(merged);
    }

    [HttpPost("activity-categories")]
    public async Task<ActionResult<object>> CreateActivityCategory(
        [FromBody] CreateSchoolActivityTypeDto dto,
        [FromQuery] string? divisionScope = "School")
    {
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(divisionScope), MenuPermissionOperation.Create))
            return Forbid();

        var cleanName = (dto.Name ?? "").Trim();
        if (string.IsNullOrWhiteSpace(cleanName))
            return BadRequest(new { message = "Category name is required." });

        var existing = await _db.SchoolActivityTypes
            .FirstOrDefaultAsync(a => a.TenantId == _currentUser.TenantId && a.Name.ToLower() == cleanName.ToLower());
        if (existing != null)
        {
            if (!existing.IsActive)
            {
                existing.IsActive = true;
                await _db.SaveChangesAsync();
            }
            return Ok(new { name = existing.Name });
        }

        var maxOrder = await _db.SchoolActivityTypes
            .Where(a => a.TenantId == _currentUser.TenantId)
            .MaxAsync(a => (int?)a.DisplayOrder) ?? 0;

        var entity = new SchoolActivityType
        {
            TenantId = _currentUser.TenantId,
            BranchId = dto.BranchId ?? _currentUser.BranchId,
            Name = cleanName,
            DisplayNameHi = !string.IsNullOrWhiteSpace(dto.DisplayNameHi) ? dto.DisplayNameHi.Trim() : cleanName,
            Icon = !string.IsNullOrWhiteSpace(dto.Icon) ? dto.Icon.Trim() : "sports_kabaddi",
            ColorHex = !string.IsNullOrWhiteSpace(dto.ColorHex) ? dto.ColorHex.Trim() : "#2563eb",
            DisplayOrder = dto.DisplayOrder > 0 ? dto.DisplayOrder : maxOrder + 1,
            IsActive = true
        };

        _db.SchoolActivityTypes.Add(entity);
        await _db.SaveChangesAsync();

        return Ok(new { name = entity.Name });
    }

    // ── Co-Curricular Activities & Clubs CRUD ─────────────────────────────────
    [HttpGet("event-options")]
    public async Task<ActionResult<IEnumerable<object>>> GetEventOptions(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? divisionScope = "School")
    {
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(divisionScope), MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = ResolveBranchFilter(branchId);
        var query = _db.SchoolEvents.AsNoTracking().Where(e => e.IsActive);
        if (effectiveBranchId.HasValue)
            query = query.Where(e => e.BranchId == null || e.BranchId == effectiveBranchId.Value);

        var events = await query
            .OrderByDescending(e => e.StartDate)
            .Take(100)
            .Select(e => new { e.Id, e.Title, e.Category, e.StartDate, e.Venue })
            .ToListAsync();

        return Ok(events);
    }

    [HttpGet("activities")]
    public async Task<ActionResult<IEnumerable<CoCurricularActivityDto>>> GetActivities(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? divisionScope = "School",
        [FromQuery] string? category = null,
        [FromQuery] string? searchTerm = null)
    {
        var division = ResolveDivisionScope(divisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = ResolveBranchFilter(branchId);
        var query = _db.CoCurricularActivities
            .AsNoTracking()
            .Include(a => a.Branch)
            .Include(a => a.SchoolEvent)
            .Where(a => a.DivisionScope == division);

        if (effectiveBranchId.HasValue)
            query = query.Where(a => a.BranchId == null || a.BranchId == effectiveBranchId.Value);

        if (!string.IsNullOrWhiteSpace(category) && !string.Equals(category, "All", StringComparison.OrdinalIgnoreCase))
            query = query.Where(a => a.Category == category);

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(a =>
                a.Title.ToLower().Contains(term) ||
                (a.CoachName != null && a.CoachName.ToLower().Contains(term)) ||
                (a.Venue != null && a.Venue.ToLower().Contains(term)));
        }

        var activities = await query.OrderByDescending(a => a.CreatedAt).ToListAsync();
        var ids = activities.Select(a => a.Id).ToList();

        var participantCounts = await _db.StudentActivityEnrollments.AsNoTracking()
            .Where(e => ids.Contains(e.ActivityId) &&
                        e.Status != "Withdrawn" &&
                        e.Student != null &&
                        (division == "Coaching" ? e.Student.IsCoachingStudent : e.Student.IsSchoolStudent))
            .GroupBy(e => e.ActivityId)
            .Select(g => new { ActivityId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ActivityId, x => x.Count);

        var sessionCounts = await _db.StudentActivityAttendances.AsNoTracking()
            .Where(a => ids.Contains(a.ActivityId))
            .GroupBy(a => a.ActivityId)
            .Select(g => new { ActivityId = g.Key, Dates = g.Select(x => x.SessionDate.Date).Distinct().Count() })
            .ToDictionaryAsync(x => x.ActivityId, x => x.Dates);

        var dtos = activities.Select(a =>
        {
            participantCounts.TryGetValue(a.Id, out var pCount);
            sessionCounts.TryGetValue(a.Id, out var sCount);
            return new CoCurricularActivityDto(
                a.Id,
                a.TenantId,
                a.BranchId,
                a.Branch?.Name,
                a.Title,
                a.Category,
                a.ActivityType,
                a.SchoolEventId,
                a.SchoolEvent?.Title,
                a.CoachTeacherId,
                a.CoachName,
                a.ScheduleText,
                a.Venue,
                a.MaxCapacity,
                a.AcademicSession,
                a.Description,
                pCount,
                sCount,
                a.IsActive,
                a.CreatedAt,
                a.DivisionScope
            );
        }).ToList();

        return Ok(dtos);
    }

    [HttpPost("activities")]
    public async Task<ActionResult<CoCurricularActivityDto>> CreateActivity([FromBody] SaveCoCurricularActivityDto dto)
    {
        var division = ResolveDivisionScope(dto.DivisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.Create))
            return Forbid();
        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest(new { message = "Activity / Club title is required." });

        var effectiveBranchId = ResolveBranchFilter(dto.BranchId);
        string? coachName = dto.CoachName?.Trim();
        if (dto.CoachTeacherId.HasValue && string.IsNullOrWhiteSpace(coachName))
        {
            coachName = await _db.Teachers.AsNoTracking()
                .Where(t => t.Id == dto.CoachTeacherId.Value)
                .Select(t => t.FullName)
                .FirstOrDefaultAsync();
        }

        var activity = new CoCurricularActivity
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effectiveBranchId,
            DivisionScope = division,
            Title = dto.Title.Trim(),
            Category = string.IsNullOrWhiteSpace(dto.Category) ? "Sports" : dto.Category.Trim(),
            ActivityType = string.IsNullOrWhiteSpace(dto.ActivityType) ? "Club" : dto.ActivityType.Trim(),
            SchoolEventId = dto.SchoolEventId.HasValue && dto.SchoolEventId.Value != Guid.Empty ? dto.SchoolEventId : null,
            CoachTeacherId = dto.CoachTeacherId,
            CoachName = coachName,
            ScheduleText = string.IsNullOrWhiteSpace(dto.ScheduleText) ? null : dto.ScheduleText.Trim(),
            Venue = string.IsNullOrWhiteSpace(dto.Venue) ? null : dto.Venue.Trim(),
            MaxCapacity = dto.MaxCapacity,
            AcademicSession = string.IsNullOrWhiteSpace(dto.AcademicSession) ? null : dto.AcademicSession.Trim(),
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        _db.CoCurricularActivities.Add(activity);
        await _db.SaveChangesAsync();

        return Ok(new CoCurricularActivityDto(
            activity.Id, activity.TenantId, activity.BranchId, null,
            activity.Title, activity.Category, activity.ActivityType,
            activity.SchoolEventId, null, activity.CoachTeacherId, activity.CoachName,
            activity.ScheduleText, activity.Venue, activity.MaxCapacity,
            activity.AcademicSession, activity.Description, 0, 0,
            activity.IsActive, activity.CreatedAt, activity.DivisionScope));
    }

    [HttpPut("activities/{id}")]
    public async Task<ActionResult> UpdateActivity(Guid id, [FromBody] SaveCoCurricularActivityDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Title))
            return BadRequest(new { message = "Activity / Club title is required." });

        var activity = await _db.CoCurricularActivities.FirstOrDefaultAsync(a => a.Id == id);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(activity.DivisionScope), MenuPermissionOperation.Edit))
            return Forbid();

        string? coachName = dto.CoachName?.Trim();
        if (dto.CoachTeacherId.HasValue && string.IsNullOrWhiteSpace(coachName))
        {
            coachName = await _db.Teachers.AsNoTracking()
                .Where(t => t.Id == dto.CoachTeacherId.Value)
                .Select(t => t.FullName)
                .FirstOrDefaultAsync();
        }

        activity.Title = dto.Title.Trim();
        activity.Category = string.IsNullOrWhiteSpace(dto.Category) ? activity.Category : dto.Category.Trim();
        activity.ActivityType = string.IsNullOrWhiteSpace(dto.ActivityType) ? activity.ActivityType : dto.ActivityType.Trim();
        activity.SchoolEventId = dto.SchoolEventId.HasValue && dto.SchoolEventId.Value != Guid.Empty ? dto.SchoolEventId : null;
        activity.CoachTeacherId = dto.CoachTeacherId;
        activity.CoachName = coachName;
        activity.ScheduleText = string.IsNullOrWhiteSpace(dto.ScheduleText) ? null : dto.ScheduleText.Trim();
        activity.Venue = string.IsNullOrWhiteSpace(dto.Venue) ? null : dto.Venue.Trim();
        activity.MaxCapacity = dto.MaxCapacity;
        activity.AcademicSession = string.IsNullOrWhiteSpace(dto.AcademicSession) ? null : dto.AcademicSession.Trim();
        activity.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();
        activity.IsActive = dto.IsActive;
        if (dto.BranchId.HasValue) activity.BranchId = dto.BranchId;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Activity updated successfully." });
    }

    [HttpDelete("activities/{id}")]
    public async Task<ActionResult> DeleteActivity(Guid id)
    {
        var activity = await _db.CoCurricularActivities.FirstOrDefaultAsync(a => a.Id == id);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(activity.DivisionScope), MenuPermissionOperation.Delete))
            return Forbid();

        _db.CoCurricularActivities.Remove(activity);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Activity deleted successfully." });
    }

    // ── Participant Roster (Enrollment) ───────────────────────────────────────
    [HttpGet("activities/{activityId}/participants")]
    public async Task<ActionResult<PagedResultDto<ActivityParticipantDto>>> GetParticipants(
        Guid activityId,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? roleFilter = "All",
        [FromQuery] string? statusFilter = "All",
        [FromQuery] string? sortBy = "studentName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10)
    {
        var activity = await _db.CoCurricularActivities.AsNoTracking().FirstOrDefaultAsync(a => a.Id == activityId);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        var division = ResolveDivisionScope(activity.DivisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 1000);

        var query = _db.StudentActivityEnrollments
            .AsNoTracking()
            .Include(e => e.Student).ThenInclude(s => s!.Class)
            .Include(e => e.Student).ThenInclude(s => s!.Section)
            .Include(e => e.Student).ThenInclude(s => s!.Batch).ThenInclude(b => b!.Class)
            .Include(e => e.Student).ThenInclude(s => s!.House)
            .Where(e => e.ActivityId == activityId &&
                        e.Student != null &&
                        (division == "Coaching" ? e.Student.IsCoachingStudent : e.Student.IsSchoolStudent));

        if (!string.IsNullOrWhiteSpace(roleFilter) && !string.Equals(roleFilter, "All", StringComparison.OrdinalIgnoreCase))
            query = query.Where(e => e.RoleTitle == roleFilter);
        if (!string.IsNullOrWhiteSpace(statusFilter) && !string.Equals(statusFilter, "All", StringComparison.OrdinalIgnoreCase))
            query = query.Where(e => e.Status == statusFilter);

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(e =>
                e.Student!.StudentName.ToLower().Contains(term) ||
                (e.Student.ParentName != null && e.Student.ParentName.ToLower().Contains(term)) ||
                (e.Student.ParentWhatsAppPhone != null && e.Student.ParentWhatsAppPhone.ToLower().Contains(term)) ||
                (e.Student.RollNumber != null && e.Student.RollNumber.ToLower().Contains(term)) ||
                (e.Student.SchoolRollNumber != null && e.Student.SchoolRollNumber.ToLower().Contains(term)) ||
                (e.Student.CoachingRollNumber != null && e.Student.CoachingRollNumber.ToLower().Contains(term)) ||
                (e.Student.AdmissionNumber != null && e.Student.AdmissionNumber.ToLower().Contains(term)) ||
                e.RoleTitle.ToLower().Contains(term));
        }

        query = (sortBy?.Trim().ToLowerInvariant(), sortDescending) switch
        {
            ("studentname", true) => query.OrderByDescending(e => e.Student!.StudentName),
            ("classname", false) => query.OrderBy(e => e.Student!.Class != null ? e.Student.Class.Name : (e.Student!.Batch != null && e.Student.Batch.Class != null ? e.Student.Batch.Class.Name : "")).ThenBy(e => e.Student!.StudentName),
            ("classname", true) => query.OrderByDescending(e => e.Student!.Class != null ? e.Student.Class.Name : (e.Student!.Batch != null && e.Student.Batch.Class != null ? e.Student.Batch.Class.Name : "")).ThenBy(e => e.Student!.StudentName),
            ("housename", false) => query.OrderBy(e => e.Student!.House != null && e.Student.House.DivisionScope == division ? e.Student.House.Name : "zzzz").ThenBy(e => e.Student!.StudentName),
            ("housename", true) => query.OrderByDescending(e => e.Student!.House != null && e.Student.House.DivisionScope == division ? e.Student.House.Name : "").ThenBy(e => e.Student!.StudentName),
            ("roletitle", false) => query.OrderBy(e => e.RoleTitle).ThenBy(e => e.Student!.StudentName),
            ("roletitle", true) => query.OrderByDescending(e => e.RoleTitle).ThenBy(e => e.Student!.StudentName),
            ("performancegrade", false) => query.OrderBy(e => e.PerformanceGrade ?? "zzzz").ThenBy(e => e.Student!.StudentName),
            ("performancegrade", true) => query.OrderByDescending(e => e.PerformanceGrade ?? "").ThenBy(e => e.Student!.StudentName),
            ("housepointsearned", false) => query.OrderBy(e => e.HousePointsEarned).ThenBy(e => e.Student!.StudentName),
            ("housepointsearned", true) => query.OrderByDescending(e => e.HousePointsEarned).ThenBy(e => e.Student!.StudentName),
            ("enrolledat", false) => query.OrderBy(e => e.EnrolledAt),
            ("enrolledat", true) => query.OrderByDescending(e => e.EnrolledAt),
            _ => query.OrderBy(e => e.Student!.StudentName)
        };

        var totalCount = await query.CountAsync();
        var enrollments = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var studentIds = enrollments.Select(e => e.StudentId).ToList();
        var attStats = await _db.StudentActivityAttendances.AsNoTracking()
            .Where(a => a.ActivityId == activityId && studentIds.Contains(a.StudentId))
            .GroupBy(a => a.StudentId)
            .Select(g => new
            {
                StudentId = g.Key,
                Present = g.Count(x => x.Status == "Present"),
                Total = g.Count()
            })
            .ToDictionaryAsync(x => x.StudentId);

        var result = enrollments.Select(e =>
        {
            var s = e.Student!;
            attStats.TryGetValue(s.Id, out var stat);
            return new ActivityParticipantDto(
                e.Id,
                e.ActivityId,
                s.Id,
                s.StudentName,
                ResolveStudentRoll(s, division),
                s.AdmissionNumber,
                division == "Coaching" ? (s.Batch?.Class?.Name ?? s.Class?.Name) : s.Class?.Name,
                division == "School" ? s.Section?.Name : null,
                division == "Coaching" ? s.Batch?.Name : null,
                s.House != null && s.House.DivisionScope == division ? s.House.Name : null,
                s.House != null && s.House.DivisionScope == division ? s.House.ColorHex : null,
                e.RoleTitle,
                e.Status,
                e.PerformanceGrade,
                e.HousePointsEarned,
                e.Remarks,
                e.EnrolledAt,
                stat?.Present ?? 0,
                stat?.Total ?? 0,
                s.ParentName,
                s.ParentWhatsAppPhone
            );
        }).ToList();

        return Ok(new PagedResultDto<ActivityParticipantDto>(result, totalCount, pageNumber, pageSize));
    }

    [HttpGet("activities/{activityId}/eligible-students")]
    public async Task<ActionResult<PagedResultDto<HouseStudentRowDto>>> GetEligibleStudents(
        Guid activityId,
        [FromQuery] string? divisionScope = null,
        [FromQuery] Guid? classId = null,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? batchId = null,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "studentName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10)
    {
        var activity = await _db.CoCurricularActivities.AsNoTracking().FirstOrDefaultAsync(a => a.Id == activityId);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        var division = ResolveDivisionScope(divisionScope ?? activity.DivisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 1000);

        var alreadyEnrolledIds = await _db.StudentActivityEnrollments.AsNoTracking()
            .Where(e => e.ActivityId == activityId)
            .Select(e => e.StudentId)
            .ToListAsync();

        var query = _db.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.Batch).ThenInclude(b => b!.Class)
            .Include(s => s.House)
            .Where(s => s.IsActive &&
                        !alreadyEnrolledIds.Contains(s.Id) &&
                        (division == "Coaching" ? s.IsCoachingStudent : s.IsSchoolStudent));

        if (classId.HasValue && classId.Value != Guid.Empty)
        {
            query = division == "Coaching"
                ? query.Where(s => (s.Batch != null && s.Batch.ClassId == classId.Value) || s.ClassId == classId.Value)
                : query.Where(s => s.ClassId == classId.Value);
        }
        if (division == "School" && sectionId.HasValue && sectionId.Value != Guid.Empty)
            query = query.Where(s => s.SectionId == sectionId.Value);
        if (division == "Coaching" && batchId.HasValue && batchId.Value != Guid.Empty)
            query = query.Where(s => s.BatchId == batchId.Value);

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(s =>
                s.StudentName.ToLower().Contains(term) ||
                (s.ParentName != null && s.ParentName.ToLower().Contains(term)) ||
                (s.ParentWhatsAppPhone != null && s.ParentWhatsAppPhone.ToLower().Contains(term)) ||
                (s.AdmissionNumber != null && s.AdmissionNumber.ToLower().Contains(term)) ||
                (s.RollNumber != null && s.RollNumber.ToLower().Contains(term)));
        }

        query = (sortBy?.Trim().ToLowerInvariant(), sortDescending) switch
        {
            ("studentname", true) => query.OrderByDescending(s => s.StudentName),
            ("classname", false) => query.OrderBy(s => s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : "")).ThenBy(s => s.StudentName),
            ("classname", true) => query.OrderByDescending(s => s.Class != null ? s.Class.Name : (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : "")).ThenBy(s => s.StudentName),
            ("housename", false) => query.OrderBy(s => s.House != null && s.House.DivisionScope == division ? s.House.Name : "zzzz").ThenBy(s => s.StudentName),
            ("housename", true) => query.OrderByDescending(s => s.House != null && s.House.DivisionScope == division ? s.House.Name : "").ThenBy(s => s.StudentName),
            _ => query.OrderBy(s => s.StudentName)
        };

        var totalCount = await query.CountAsync();
        var students = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new HouseStudentRowDto(
                s.Id,
                s.StudentName,
                ResolveStudentRoll(s, division),
                s.AdmissionNumber,
                division == "Coaching" ? (s.Batch != null && s.Batch.Class != null ? s.Batch.Class.Name : s.Class != null ? s.Class.Name : null) : (s.Class != null ? s.Class.Name : null),
                division == "School" ? (s.Section != null ? s.Section.Name : null) : null,
                division == "Coaching" ? (s.Batch != null ? s.Batch.Name : null) : null,
                s.IsSchoolStudent,
                s.IsCoachingStudent,
                s.House != null && s.House.DivisionScope == division ? s.HouseId : null,
                s.House != null && s.House.DivisionScope == division ? s.House.Name : null,
                s.House != null && s.House.DivisionScope == division ? s.House.ColorHex : null,
                s.ProfilePhoto,
                s.ParentName,
                s.ParentWhatsAppPhone
            ))
            .ToListAsync();

        return Ok(new PagedResultDto<HouseStudentRowDto>(students, totalCount, pageNumber, pageSize));
    }

    [HttpPost("activities/{activityId}/participants")]
    public async Task<ActionResult> EnrollStudents(Guid activityId, [FromBody] EnrollActivityStudentsDto dto)
    {
        var activity = await _db.CoCurricularActivities.FirstOrDefaultAsync(a => a.Id == activityId);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        var division = ResolveDivisionScope(activity.DivisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.Create))
            return Forbid();
        if (dto.StudentIds == null || dto.StudentIds.Count == 0)
            return BadRequest(new { message = "Select at least one student to enroll." });

        var existingIds = await _db.StudentActivityEnrollments
            .Where(e => e.ActivityId == activityId && dto.StudentIds.Contains(e.StudentId))
            .Select(e => e.StudentId)
            .ToHashSetAsync();

        var validStudentIds = await _db.Students
            .Where(s => dto.StudentIds.Contains(s.Id) && (division == "Coaching" ? s.IsCoachingStudent : s.IsSchoolStudent))
            .Select(s => s.Id)
            .ToListAsync();

        var currentActive = await _db.StudentActivityEnrollments.CountAsync(e => e.ActivityId == activityId && e.Status != "Withdrawn");
        var toAddIds = validStudentIds.Distinct().Where(id => !existingIds.Contains(id)).ToList();

        if (activity.MaxCapacity.HasValue && activity.MaxCapacity.Value > 0 && currentActive + toAddIds.Count > activity.MaxCapacity.Value)
        {
            return BadRequest(new { message = $"Capacity limit ({activity.MaxCapacity.Value}) exceeded. Remaining seats: {Math.Max(0, activity.MaxCapacity.Value - currentActive)}." });
        }

        var roleTitle = string.IsNullOrWhiteSpace(dto.RoleTitle) ? "Participant" : dto.RoleTitle.Trim();
        var branchId = activity.BranchId ?? _currentUser.BranchId;
        foreach (var sid in toAddIds)
        {
            _db.StudentActivityEnrollments.Add(new StudentActivityEnrollment
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = branchId,
                ActivityId = activityId,
                StudentId = sid,
                RoleTitle = roleTitle,
                Status = "Active",
                EnrolledAt = DateTime.UtcNow
            });
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Enrolled {toAddIds.Count} student(s) into {activity.Title}.", enrolledCount = toAddIds.Count });
    }

    [HttpPut("activities/{activityId}/participants/{enrollmentId}")]
    public async Task<ActionResult> UpdateParticipant(Guid activityId, Guid enrollmentId, [FromBody] UpdateActivityParticipantDto dto)
    {
        var enrollment = await _db.StudentActivityEnrollments
            .Include(e => e.Activity)
            .FirstOrDefaultAsync(e => e.Id == enrollmentId && e.ActivityId == activityId);
        if (enrollment == null) return NotFound(new { message = "Participant record not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(enrollment.Activity?.DivisionScope), MenuPermissionOperation.Edit))
            return Forbid();

        enrollment.RoleTitle = string.IsNullOrWhiteSpace(dto.RoleTitle) ? "Participant" : dto.RoleTitle.Trim();
        enrollment.Status = string.IsNullOrWhiteSpace(dto.Status) ? "Active" : dto.Status.Trim();
        enrollment.PerformanceGrade = string.IsNullOrWhiteSpace(dto.PerformanceGrade) ? null : dto.PerformanceGrade.Trim();
        enrollment.HousePointsEarned = Math.Max(0, dto.HousePointsEarned);
        enrollment.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();

        await _db.SaveChangesAsync();
        return Ok(new { message = "Participant record updated." });
    }

    [HttpDelete("activities/{activityId}/participants/{enrollmentId}")]
    public async Task<ActionResult> RemoveParticipant(Guid activityId, Guid enrollmentId)
    {
        var enrollment = await _db.StudentActivityEnrollments
            .Include(e => e.Activity)
            .FirstOrDefaultAsync(e => e.Id == enrollmentId && e.ActivityId == activityId);
        if (enrollment == null) return NotFound(new { message = "Participant record not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(enrollment.Activity?.DivisionScope), MenuPermissionOperation.Delete))
            return Forbid();

        _db.StudentActivityEnrollments.Remove(enrollment);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Participant removed from activity." });
    }

    // ── Activity Practice Attendance ──────────────────────────────────────────
    [HttpGet("activities/{activityId}/attendance")]
    public async Task<ActionResult<PagedResultDto<ActivityAttendanceRowDto>>> GetActivityAttendance(
        Guid activityId,
        [FromQuery] DateTime? date = null,
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "studentName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 25)
    {
        var activity = await _db.CoCurricularActivities.AsNoTracking().FirstOrDefaultAsync(a => a.Id == activityId);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        var division = ResolveDivisionScope(activity.DivisionScope);
        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(division), MenuPermissionOperation.View))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 1000);
        var sessionDate = (date ?? DateTime.UtcNow).Date;

        var query = _db.StudentActivityEnrollments
            .AsNoTracking()
            .Include(e => e.Student).ThenInclude(s => s!.Class)
            .Include(e => e.Student).ThenInclude(s => s!.Section)
            .Include(e => e.Student).ThenInclude(s => s!.Batch).ThenInclude(b => b!.Class)
            .Include(e => e.Student).ThenInclude(s => s!.House)
            .Where(e => e.ActivityId == activityId &&
                        e.Status != "Withdrawn" &&
                        e.Student != null &&
                        (division == "Coaching" ? e.Student.IsCoachingStudent : e.Student.IsSchoolStudent));

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(e =>
                e.Student!.StudentName.ToLower().Contains(term) ||
                (e.Student.ParentName != null && e.Student.ParentName.ToLower().Contains(term)) ||
                (e.Student.ParentWhatsAppPhone != null && e.Student.ParentWhatsAppPhone.ToLower().Contains(term)) ||
                (e.Student.RollNumber != null && e.Student.RollNumber.ToLower().Contains(term)) ||
                (e.Student.SchoolRollNumber != null && e.Student.SchoolRollNumber.ToLower().Contains(term)) ||
                (e.Student.CoachingRollNumber != null && e.Student.CoachingRollNumber.ToLower().Contains(term)) ||
                e.RoleTitle.ToLower().Contains(term));
        }

        query = (sortBy?.Trim().ToLowerInvariant(), sortDescending) switch
        {
            ("studentname", true) => query.OrderByDescending(e => e.Student!.StudentName),
            ("classname", false) => query.OrderBy(e => e.Student!.Class != null ? e.Student.Class.Name : (e.Student!.Batch != null && e.Student.Batch.Class != null ? e.Student.Batch.Class.Name : "")).ThenBy(e => e.Student!.StudentName),
            ("classname", true) => query.OrderByDescending(e => e.Student!.Class != null ? e.Student.Class.Name : (e.Student!.Batch != null && e.Student.Batch.Class != null ? e.Student.Batch.Class.Name : "")).ThenBy(e => e.Student!.StudentName),
            ("housename", false) => query.OrderBy(e => e.Student!.House != null && e.Student.House.DivisionScope == division ? e.Student.House.Name : "zzzz").ThenBy(e => e.Student!.StudentName),
            ("housename", true) => query.OrderByDescending(e => e.Student!.House != null && e.Student.House.DivisionScope == division ? e.Student.House.Name : "").ThenBy(e => e.Student!.StudentName),
            ("roletitle", false) => query.OrderBy(e => e.RoleTitle).ThenBy(e => e.Student!.StudentName),
            ("roletitle", true) => query.OrderByDescending(e => e.RoleTitle).ThenBy(e => e.Student!.StudentName),
            _ => query.OrderBy(e => e.Student!.StudentName)
        };

        var totalCount = await query.CountAsync();
        var participants = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var studentIds = participants.Select(p => p.StudentId).ToList();
        var nextDay = sessionDate.AddDays(1);

        var dayLogs = await _db.StudentActivityAttendances.AsNoTracking()
            .Where(a => a.ActivityId == activityId && a.SessionDate >= sessionDate && a.SessionDate < nextDay && studentIds.Contains(a.StudentId))
            .GroupBy(a => a.StudentId)
            .Select(g => g.First())
            .ToDictionaryAsync(a => a.StudentId);

        // Pull saved Daily Student Attendance (Biometric punch OR Manual roll call) preferring matching division Stream
        var dailyAttendanceList = await _db.StudentAttendances.AsNoTracking()
            .Where(a => a.AttendanceDate >= sessionDate && a.AttendanceDate < nextDay && studentIds.Contains(a.StudentId))
            .OrderByDescending(a => a.Stream == division ? 1 : 0)
            .ThenByDescending(a => a.CapturedAt ?? a.CreatedAt)
            .ToListAsync();

        var dailyLogs = dailyAttendanceList
            .GroupBy(a => a.StudentId)
            .ToDictionary(g => g.Key, g => g.First());

        var stats = await _db.StudentActivityAttendances.AsNoTracking()
            .Where(a => a.ActivityId == activityId && studentIds.Contains(a.StudentId))
            .GroupBy(a => a.StudentId)
            .Select(g => new { StudentId = g.Key, Present = g.Count(x => x.Status == "Present"), Total = g.Count() })
            .ToDictionaryAsync(x => x.StudentId);

        var rows = participants.Select(p =>
        {
            var s = p.Student!;
            dayLogs.TryGetValue(s.Id, out var log);
            dailyLogs.TryGetValue(s.Id, out var daily);
            stats.TryGetValue(s.Id, out var stat);

            string resolvedStatus;
            string? resolvedRemarks;
            string resolvedSource;

            if (log != null)
            {
                resolvedStatus = log.Status;
                resolvedRemarks = log.Remarks;
                resolvedSource = "Practice";
            }
            else if (daily != null)
            {
                resolvedStatus = daily.Status switch
                {
                    TeacherAttendanceStatus.Present => "Present",
                    TeacherAttendanceStatus.Late => "Late",
                    TeacherAttendanceStatus.HalfDay => "HalfDay",
                    TeacherAttendanceStatus.Absent => "Absent",
                    TeacherAttendanceStatus.Leave => "Leave",
                    TeacherAttendanceStatus.Holiday or TeacherAttendanceStatus.WeekOff => "Excused",
                    _ => "Present"
                };
                resolvedRemarks = daily.Remarks;
                resolvedSource = string.IsNullOrWhiteSpace(daily.CaptureSource) ? "Manual" : daily.CaptureSource;
            }
            else
            {
                resolvedStatus = "Present";
                resolvedRemarks = null;
                resolvedSource = "Not Marked";
            }

            return new ActivityAttendanceRowDto(
                s.Id,
                s.StudentName,
                ResolveStudentRoll(s, division),
                division == "Coaching" ? (s.Batch?.Class?.Name ?? s.Class?.Name) : s.Class?.Name,
                division == "School" ? s.Section?.Name : s.Batch?.Name,
                s.House != null && s.House.DivisionScope == division ? s.House.Name : null,
                s.House != null && s.House.DivisionScope == division ? s.House.ColorHex : null,
                p.RoleTitle,
                resolvedStatus,
                resolvedRemarks,
                stat?.Present ?? 0,
                stat?.Total ?? 0,
                resolvedSource,
                daily?.CheckInTime,
                s.ParentName,
                s.ParentWhatsAppPhone
            );
        }).ToList();

        return Ok(new PagedResultDto<ActivityAttendanceRowDto>(rows, totalCount, pageNumber, pageSize));
    }

    [HttpPost("activities/{activityId}/attendance")]
    public async Task<ActionResult> SaveActivityAttendance(Guid activityId, [FromBody] SaveActivityAttendanceDto dto)
    {
        var activity = await _db.CoCurricularActivities.FirstOrDefaultAsync(a => a.Id == activityId);
        if (activity == null) return NotFound(new { message = "Activity not found." });

        if (!await _menuPermissions.HasPermissionAsync(ResolveDivisionRoute(activity.DivisionScope), MenuPermissionOperation.Create))
            return Forbid();
        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No attendance records provided." });

        var sessionDate = dto.SessionDate.Date;
        var nextDay = sessionDate.AddDays(1);
        var existing = await _db.StudentActivityAttendances
            .Where(a => a.ActivityId == activityId && a.SessionDate >= sessionDate && a.SessionDate < nextDay)
            .ToListAsync();

        var existingMap = existing
            .GroupBy(x => x.StudentId)
            .ToDictionary(g => g.Key, g => g.First());
        var markedBy = _currentUser.UserRole;
        var branchId = activity.BranchId ?? _currentUser.BranchId;

        foreach (var item in dto.Items)
        {
            var cleanStatus = (item.Status ?? "").Trim() switch
            {
                "Late" => "Late",
                "HalfDay" or "Half Day" => "HalfDay",
                "Absent" => "Absent",
                "Leave" => "Leave",
                "Excused" => "Excused",
                _ => "Present"
            };

            if (existingMap.TryGetValue(item.StudentId, out var row))
            {
                row.Status = cleanStatus;
                row.Remarks = string.IsNullOrWhiteSpace(item.Remarks) ? null : item.Remarks.Trim();
                row.MarkedBy = markedBy;
            }
            else
            {
                _db.StudentActivityAttendances.Add(new StudentActivityAttendance
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = branchId,
                    ActivityId = activityId,
                    StudentId = item.StudentId,
                    SessionDate = sessionDate,
                    Status = cleanStatus,
                    Remarks = string.IsNullOrWhiteSpace(item.Remarks) ? null : item.Remarks.Trim(),
                    MarkedBy = markedBy,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Attendance saved for {dto.Items.Count} participant(s)." });
    }

    // ── Report Card Exam/Term Options (Fee Head Matrix -> Scheduled Exams -> Settings fallback) ─
    [HttpGet("co-scholastic/exam-options")]
    public async Task<ActionResult<IEnumerable<object>>> GetCoScholasticExamOptions(
        [FromQuery] Guid? classId = null,
        [FromQuery] string? academicYear = null,
        [FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/activities", MenuPermissionOperation.View))
            return Forbid();

        var effectiveBranchId = ResolveBranchFilter(branchId);
        var options = new List<(string ExamType, int? ApplicableMonth, string MonthLabel, string Source, decimal Amount)>();
        var dedupKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        static int GetAcademicMonthOrder(int? m) => (!m.HasValue || m.Value < 1 || m.Value > 12) ? 99 : (m.Value >= 4 ? m.Value - 3 : m.Value + 9);
        static string GetMonthName(int? m)
        {
            if (!m.HasValue || m.Value < 1 || m.Value > 12) return "";
            return new[]
            {
                "January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"
            }[m.Value - 1];
        }

        // 1. Class Fee Structure Matrix (Exam / Term Fee Heads configured for selected Class or Institute)
        var feeQuery = _db.ClassFeeStructures
            .AsNoTracking()
            .Include(s => s.FeeHead)
            .Where(s => s.IsActive && s.Amount > 0 && s.FeeHead != null && s.FeeHead.IsActive);

        if (effectiveBranchId.HasValue)
            feeQuery = feeQuery.Where(s => s.BranchId == null || s.BranchId == effectiveBranchId.Value);

        if (classId.HasValue && classId.Value != Guid.Empty)
            feeQuery = feeQuery.Where(s => s.ClassId == classId.Value);

        var feeItems = await feeQuery.ToListAsync();
        foreach (var item in feeItems)
        {
            var fh = item.FeeHead!;
            var searchText = $"{fh.Name} {fh.Code} {fh.Category}";
            bool isExamHead = string.Equals(fh.Frequency, "TermWise", StringComparison.OrdinalIgnoreCase) ||
                              Regex.IsMatch(searchText, @"\b(exam|examination|term|unit\s*test|pre\s*-?\s*board|quarterly\s*exam|half\s*-?\s*yearly\s*exam|annual\s*exam|assessment)\b", RegexOptions.IgnoreCase);
            if (!isExamHead) continue;

            var cleanName = (fh.Name ?? "").Trim();
            if (cleanName.Length == 0) continue;

            int? m = (item.ApplicableMonth >= 1 && item.ApplicableMonth <= 12) ? item.ApplicableMonth : null;
            var monthLabel = m.HasValue ? GetMonthName(m) : (fh.Frequency ?? "Session Exam");
            var key = $"{cleanName}__FeeMatrix";
            if (dedupKeys.Add(key))
            {
                options.Add((cleanName, m, monthLabel, "Fee Matrix", item.Amount));
            }
        }

        options = options
            .OrderBy(o => GetAcademicMonthOrder(o.ApplicableMonth))
            .ThenBy(o => o.ExamType)
            .ToList();

        // 2. Existing scheduled School Exams (Tests with ClassId set)
        var examsQuery = _db.Tests
            .AsNoTracking()
            .Where(t => t.ClassId != null && t.ExamType != null && t.ExamType != "");

        if (effectiveBranchId.HasValue)
            examsQuery = examsQuery.Where(t => t.BranchId == null || t.BranchId == effectiveBranchId.Value);
        if (classId.HasValue && classId.Value != Guid.Empty)
            examsQuery = examsQuery.Where(t => t.ClassId == classId.Value);
        if (!string.IsNullOrWhiteSpace(academicYear))
            examsQuery = examsQuery.Where(t => t.AcademicYear == academicYear || t.AcademicYear == null || t.AcademicYear == "");

        var scheduledTypes = await examsQuery
            .Select(t => new { ExamType = t.ExamType!.Trim(), Month = (int?)t.TestDate.Month })
            .ToListAsync();

        var existingExamNames = new HashSet<string>(options.Select(o => o.ExamType), StringComparer.OrdinalIgnoreCase);
        foreach (var st in scheduledTypes)
        {
            if (string.IsNullOrWhiteSpace(st.ExamType) || existingExamNames.Contains(st.ExamType)) continue;
            existingExamNames.Add(st.ExamType);
            options.Add((st.ExamType, st.Month, GetMonthName(st.Month), "Scheduled Exam", 0m));
        }

        // 3. Fallback to ExamSettings only when neither Fee Matrix nor Scheduled Exams exist for this class/tenant
        if (options.Count == 0)
        {
            var setting = await _db.ExamSettings.AsNoTracking().FirstOrDefaultAsync();
            var rawTypes = !string.IsNullOrWhiteSpace(setting?.AvailableExamTypes)
                ? setting.AvailableExamTypes
                : "Unit Test, Half-Yearly, Annual Exam, Final Exam";

            foreach (var t in rawTypes.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (existingExamNames.Add(t))
                    options.Add((t, null, "Exam Workflow", "Workflow Settings", 0m));
            }
        }

        return Ok(options.Select(o => new
        {
            examType = o.ExamType,
            applicableMonth = o.ApplicableMonth,
            monthLabel = o.MonthLabel,
            source = o.Source
        }));
    }

    // ── Report Card Co-Scholastic Assessment Matrix ────────────────────────────
    [HttpGet("co-scholastic/matrix")]
    public async Task<ActionResult<CoScholasticMatrixDto>> GetCoScholasticMatrix(
        [FromQuery] Guid classId,
        [FromQuery] string academicYear,
        [FromQuery] string examType,
        [FromQuery] Guid? sectionId = null,
        [FromQuery] Guid? branchId = null)
    {
        if (!await _menuPermissions.HasPermissionAsync("/activities", MenuPermissionOperation.View))
            return Forbid();

        if (classId == Guid.Empty)
            return BadRequest(new { message = "ClassId is required." });

        var schoolClass = await _db.SchoolClasses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == classId);
        if (schoolClass == null)
            return NotFound(new { message = "Class not found." });

        var effectiveBranchId = ResolveBranchFilter(branchId);

        var studentsQuery = _db.Students
            .AsNoTracking()
            .Include(s => s.Class)
            .Include(s => s.Section)
            .Include(s => s.House)
            .Where(s => s.IsActive && s.IsSchoolStudent && s.ClassId == classId);

        if (effectiveBranchId.HasValue)
            studentsQuery = studentsQuery.Where(s => s.BranchId == effectiveBranchId.Value);
        if (sectionId.HasValue && sectionId.Value != Guid.Empty)
            studentsQuery = studentsQuery.Where(s => s.SectionId == sectionId.Value);

        var students = await studentsQuery
            .OrderBy(s => s.SchoolRollNumber != null && s.SchoolRollNumber != "" ? s.SchoolRollNumber : s.RollNumber)
            .ThenBy(s => s.StudentName)
            .ToListAsync();

        var studentIds = students.Select(s => s.Id).ToList();

        var grades = await _db.StudentCoScholasticGrades.AsNoTracking()
            .Where(g => studentIds.Contains(g.StudentId) && g.AcademicYear == academicYear && g.ExamType == examType)
            .ToListAsync();

        var existingTenantAreasQuery = _db.StudentCoScholasticGrades.AsNoTracking();
        if (effectiveBranchId.HasValue)
            existingTenantAreasQuery = existingTenantAreasQuery.Where(g => g.BranchId == null || g.BranchId == effectiveBranchId.Value);

        var existingTenantAreas = await existingTenantAreasQuery
            .Select(g => g.AreaName)
            .Distinct()
            .ToListAsync();

        var activeActivitiesQuery = _db.CoCurricularActivities.AsNoTracking().Where(a => a.IsActive && a.DivisionScope == "School");
        if (effectiveBranchId.HasValue)
            activeActivitiesQuery = activeActivitiesQuery.Where(a => a.BranchId == null || a.BranchId == effectiveBranchId.Value);
        var activeActivityTitles = await activeActivitiesQuery
            .OrderBy(a => a.Title)
            .Select(a => a.Title)
            .Distinct()
            .ToListAsync();

        var areas = existingTenantAreas.Count > 0
            ? existingTenantAreas.OrderBy(a => a).ToList()
            : new List<string>
            {
                "Work Education",
                "Art & Cultural Craft",
                "Health & Physical Education",
                "Sports & Games",
                "Discipline & Conduct"
            };

        foreach (var title in activeActivityTitles)
        {
            var cleanTitle = (title ?? "").Trim();
            if (cleanTitle.Length > 0 && !areas.Contains(cleanTitle, StringComparer.OrdinalIgnoreCase))
                areas.Add(cleanTitle);
        }

        foreach (var g in grades)
        {
            if (!areas.Contains(g.AreaName, StringComparer.OrdinalIgnoreCase))
                areas.Add(g.AreaName);
        }

        // Pre-fill ungraded cells from Tab 2 (Participant Roster PerformanceGrade) when student is enrolled in a matching Activity
        var rosterGrades = await _db.StudentActivityEnrollments.AsNoTracking()
            .Include(e => e.Activity)
            .Where(e => studentIds.Contains(e.StudentId) &&
                        e.Status == "Active" &&
                        e.Activity != null &&
                        e.Activity.IsActive &&
                        e.PerformanceGrade != null &&
                        e.PerformanceGrade != "")
            .ToListAsync();

        var rosterLookup = rosterGrades.GroupBy(e => e.StudentId).ToDictionary(g => g.Key, g => g.ToList());
        var gradeLookup = grades.GroupBy(g => g.StudentId).ToDictionary(g => g.Key, g => g.ToList());

        var rows = students.Select(s =>
        {
            gradeLookup.TryGetValue(s.Id, out var sGrades);
            rosterLookup.TryGetValue(s.Id, out var sEnrollments);

            var cellList = areas.Select(area =>
            {
                var found = sGrades?.FirstOrDefault(x => string.Equals(x.AreaName, area, StringComparison.OrdinalIgnoreCase));
                if (found != null)
                {
                    return new CoScholasticGradeCellDto(area, found.Grade, found.Remarks);
                }

                var enrolledMatch = sEnrollments?.FirstOrDefault(e =>
                    e.Activity != null &&
                    (string.Equals(e.Activity.Title.Trim(), area, StringComparison.OrdinalIgnoreCase) ||
                     string.Equals(e.Activity.Category.Trim(), area, StringComparison.OrdinalIgnoreCase)));

                return new CoScholasticGradeCellDto(area, enrolledMatch?.PerformanceGrade ?? "", null);
            }).ToList();

            return new StudentCoScholasticRowDto(
                s.Id,
                s.StudentName,
                !string.IsNullOrEmpty(s.SchoolRollNumber) ? s.SchoolRollNumber : s.RollNumber,
                s.AdmissionNumber,
                s.Class?.Name,
                s.Section?.Name,
                s.House?.Name,
                s.House?.ColorHex,
                cellList
            );
        }).ToList();

        return Ok(new CoScholasticMatrixDto(classId, schoolClass.Name, academicYear, examType, areas, rows));
    }

    [HttpPost("co-scholastic/matrix")]
    public async Task<ActionResult> SaveCoScholasticMatrix([FromBody] SaveClassCoScholasticGradesDto dto)
    {
        if (!await _menuPermissions.HasPermissionAsync("/activities", MenuPermissionOperation.Edit))
            return Forbid();

        if (dto.ClassId == Guid.Empty || dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "No co-scholastic grade entries provided." });

        var studentIds = dto.Items.Select(i => i.StudentId).Distinct().ToList();
        var existing = await _db.StudentCoScholasticGrades
            .Where(g => studentIds.Contains(g.StudentId) &&
                        g.AcademicYear == dto.AcademicYear &&
                        g.ExamType == dto.ExamType)
            .ToListAsync();

        var markedBy = _currentUser.UserRole;
        int savedCount = 0;

        foreach (var item in dto.Items)
        {
            if (string.IsNullOrWhiteSpace(item.AreaName)) continue;
            var area = item.AreaName.Trim();
            var match = existing.FirstOrDefault(x =>
                x.StudentId == item.StudentId &&
                string.Equals(x.AreaName, area, StringComparison.OrdinalIgnoreCase));

            if (string.IsNullOrWhiteSpace(item.Grade))
            {
                if (match != null)
                {
                    _db.StudentCoScholasticGrades.Remove(match);
                    savedCount++;
                }
                continue;
            }

            if (match != null)
            {
                match.Grade = item.Grade.Trim().ToUpperInvariant();
                match.Remarks = string.IsNullOrWhiteSpace(item.Remarks) ? null : item.Remarks.Trim();
                match.ClassId = dto.ClassId;
                match.SectionId = dto.SectionId;
                match.UpdatedBy = markedBy;
                match.UpdatedAt = DateTime.UtcNow;
            }
            else
            {
                _db.StudentCoScholasticGrades.Add(new StudentCoScholasticGrade
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    BranchId = _currentUser.BranchId,
                    StudentId = item.StudentId,
                    ClassId = dto.ClassId,
                    SectionId = dto.SectionId,
                    AcademicYear = dto.AcademicYear,
                    ExamType = dto.ExamType,
                    AreaName = area,
                    Grade = item.Grade.Trim().ToUpperInvariant(),
                    Remarks = string.IsNullOrWhiteSpace(item.Remarks) ? null : item.Remarks.Trim(),
                    UpdatedBy = markedBy,
                    UpdatedAt = DateTime.UtcNow
                });
            }
            savedCount++;
        }

        await _db.SaveChangesAsync();
        return Ok(new { message = $"Co-Scholastic grades updated ({savedCount} entries).", savedCount });
    }

    // ── Student 360 & Portal Helper ───────────────────────────────────────────
    [HttpGet("student/{studentId}/overview")]
    [SkipMenuPermission]
    public async Task<ActionResult<object>> GetStudentCoCurricularOverview(Guid studentId)
    {
        var student = await _db.Students.AsNoTracking()
            .Include(s => s.House)
            .FirstOrDefaultAsync(s => s.Id == studentId);
        if (student == null) return NotFound(new { message = "Student not found." });

        var enrollments = await _db.StudentActivityEnrollments.AsNoTracking()
            .Include(e => e.Activity)
            .Where(e => e.StudentId == studentId && e.Activity != null)
            .OrderByDescending(e => e.EnrolledAt)
            .Select(e => new
            {
                e.Id,
                e.ActivityId,
                Title = e.Activity!.Title,
                Category = e.Activity.Category,
                ActivityType = e.Activity.ActivityType,
                ScheduleText = e.Activity.ScheduleText,
                Venue = e.Activity.Venue,
                e.RoleTitle,
                e.Status,
                e.PerformanceGrade,
                e.HousePointsEarned,
                e.EnrolledAt
            })
            .ToListAsync();

        var grades = await _db.StudentCoScholasticGrades.AsNoTracking()
            .Where(g => g.StudentId == studentId)
            .OrderByDescending(g => g.UpdatedAt)
            .Select(g => new { g.AcademicYear, g.ExamType, g.AreaName, g.Grade, g.Remarks })
            .ToListAsync();

        var attCount = await _db.StudentActivityAttendances.AsNoTracking().CountAsync(a => a.StudentId == studentId);
        var presentCount = attCount > 0
            ? await _db.StudentActivityAttendances.AsNoTracking().CountAsync(a => a.StudentId == studentId && a.Status == "Present")
            : 0;

        return Ok(new
        {
            house = student.House == null ? null : new { student.House.Id, student.House.Name, student.House.ColorHex, student.House.Motto },
            enrollments,
            coScholasticGrades = grades,
            attendanceSummary = new { present = presentCount, total = attCount }
        });
    }
}
