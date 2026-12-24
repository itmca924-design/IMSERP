using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.API.Services;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class HolidaysController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public HolidaysController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<HolidayDto>>> GetHolidays(
        [FromQuery] int year = 0,
        [FromQuery] int month = 0,
        [FromQuery] bool activeOnly = true)
    {
        var query = _db.Holidays.AsNoTracking();

        if (activeOnly)
        {
            query = query.Where(h => h.IsActive);
        }

        if (year > 0)
        {
            query = query.Where(h => h.StartDate.Year == year || h.EndDate.Year == year);
        }

        if (month > 0)
        {
            query = query.Where(h => h.StartDate.Month == month || h.EndDate.Month == month);
        }

        var list = await query
            .OrderBy(h => h.StartDate)
            .Select(h => new HolidayDto(
                h.Id,
                h.Title,
                h.StartDate,
                h.EndDate,
                h.HolidayType,
                h.Description,
                h.IsActive,
                h.CreatedAt))
            .ToListAsync();

        return Ok(list);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResult<HolidayDto>>> GetHolidaysPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? searchTerm = null,
        [FromQuery] int year = 0,
        [FromQuery] int month = 0,
        [FromQuery] string? category = null,
        [FromQuery] string? sortBy = "StartDate",
        [FromQuery] bool sortDescending = false,
        [FromQuery] bool? isActive = null)
    {
        var query = _db.Holidays.AsNoTracking();

        if (isActive.HasValue)
        {
            query = query.Where(h => h.IsActive == isActive.Value);
        }

        if (year > 0)
        {
            query = query.Where(h => h.StartDate.Year == year || h.EndDate.Year == year);
        }

        if (month > 0)
        {
            query = query.Where(h => h.StartDate.Month == month || h.EndDate.Month == month);
        }

        if (!string.IsNullOrWhiteSpace(category))
        {
            var cat = category.Trim().ToLower();
            query = query.Where(h => h.HolidayType.ToLower() == cat);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            var term = searchTerm.Trim().ToLower();
            query = query.Where(h => h.Title.ToLower().Contains(term) ||
                                     (h.Description != null && h.Description.ToLower().Contains(term)));
        }

        query = (sortBy?.ToLower()) switch
        {
            "title" => sortDescending ? query.OrderByDescending(h => h.Title) : query.OrderBy(h => h.Title),
            "category" or "holidaytype" => sortDescending ? query.OrderByDescending(h => h.HolidayType) : query.OrderBy(h => h.HolidayType),
            "description" => sortDescending ? query.OrderByDescending(h => h.Description) : query.OrderBy(h => h.Description),
            "status" or "isactive" => sortDescending ? query.OrderByDescending(h => h.IsActive) : query.OrderBy(h => h.IsActive),
            "duration" => sortDescending ? query.OrderByDescending(h => EF.Functions.DateDiffDay(h.StartDate, h.EndDate)) : query.OrderBy(h => EF.Functions.DateDiffDay(h.StartDate, h.EndDate)),
            _ => sortDescending ? query.OrderByDescending(h => h.StartDate) : query.OrderBy(h => h.StartDate)
        };

        var totalCount = await query.CountAsync();
        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(h => new HolidayDto(
                h.Id,
                h.Title,
                h.StartDate,
                h.EndDate,
                h.HolidayType,
                h.Description,
                h.IsActive,
                h.CreatedAt))
            .ToListAsync();

        return Ok(new PagedResult<HolidayDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpGet("summary")]
    public async Task<ActionResult<object>> GetHolidaysSummary(
        [FromQuery] int year = 0,
        [FromQuery] int month = 0)
    {
        var query = _db.Holidays.AsNoTracking();

        if (year > 0)
        {
            query = query.Where(h => h.StartDate.Year == year || h.EndDate.Year == year);
        }

        if (month > 0)
        {
            query = query.Where(h => h.StartDate.Month == month || h.EndDate.Month == month);
        }

        var total = await query.CountAsync();
        var national = await query.CountAsync(h => h.HolidayType.ToLower().Contains("national"));
        var festival = await query.CountAsync(h => h.HolidayType.ToLower().Contains("festival"));
        var academic = await query.CountAsync(h =>
            h.HolidayType.ToLower().Contains("academic") ||
            h.HolidayType.ToLower().Contains("institutional") ||
            h.HolidayType.ToLower().Contains("recess") ||
            h.HolidayType.ToLower().Contains("vacation"));

        return Ok(new
        {
            TotalDeclared = total,
            NationalHolidays = national,
            Festivals = festival,
            AcademicRecess = academic
        });
    }

    // ─── Dynamic Holiday Categories CRUD ──────────────────────────────────────

    [HttpGet("categories")]
    [SkipMenuPermission]
    public async Task<ActionResult<IEnumerable<HolidayCategoryDto>>> GetHolidayCategories()
    {
        var tenantId = _currentUser.TenantId;
        var categories = await _db.HolidayCategories
            .Where(c => c.TenantId == tenantId)
            .OrderBy(c => c.Name)
            .ToListAsync();

        var existingHolidayTypes = await _db.Holidays
            .AsNoTracking()
            .Where(h => h.TenantId == tenantId && h.HolidayType != "")
            .Select(h => h.HolidayType)
            .ToListAsync();

        // Sync any distinct legacy HolidayType strings already used in DB into HolidayCategories
        var existingCatKeys = categories
            .Select(c => NormalizeHolidayTitle(c.Name).ToLowerInvariant())
            .ToHashSet();

        var addedMissing = false;
        foreach (var rawType in existingHolidayTypes)
        {
            var clean = NormalizeHolidayTitle(rawType);
            if (string.IsNullOrWhiteSpace(clean)) continue;
            var key = clean.ToLowerInvariant();
            if (existingCatKeys.Add(key))
            {
                var cat = new HolidayCategory
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    BranchId = _currentUser.BranchId,
                    Name = clean,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };
                _db.HolidayCategories.Add(cat);
                categories.Add(cat);
                addedMissing = true;
            }
        }

        if (addedMissing)
        {
            await _db.SaveChangesAsync();
            categories = categories.OrderBy(c => c.Name).ToList();
        }

        var usageMap = existingHolidayTypes
            .Select(t => NormalizeHolidayTitle(t).ToLowerInvariant())
            .Where(t => !string.IsNullOrEmpty(t))
            .GroupBy(t => t)
            .ToDictionary(g => g.Key, g => g.Count());

        var result = categories.Select(c =>
        {
            var key = NormalizeHolidayTitle(c.Name).ToLowerInvariant();
            var count = usageMap.TryGetValue(key, out var cnt) ? cnt : 0;
            return new HolidayCategoryDto(c.Id, c.Name, c.IsActive, count, c.CreatedAt);
        }).ToList();

        return Ok(result);
    }

    [HttpPost("categories")]
    public async Task<ActionResult<HolidayCategoryDto>> CreateHolidayCategory([FromBody] SaveHolidayCategoryDto dto)
    {
        var cleanName = NormalizeHolidayTitle(dto.Name);
        if (string.IsNullOrWhiteSpace(cleanName))
        {
            return BadRequest(new { message = "Category name is required." });
        }

        var existing = await _db.HolidayCategories
            .AsNoTracking()
            .Where(c => c.TenantId == _currentUser.TenantId)
            .ToListAsync();

        if (existing.Any(c => string.Equals(NormalizeHolidayTitle(c.Name), cleanName, StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { message = $"Duplicate category: \"{cleanName}\" already exists." });
        }

        var cat = new HolidayCategory
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = _currentUser.BranchId,
            Name = cleanName,
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        _db.HolidayCategories.Add(cat);
        await _db.SaveChangesAsync();

        return Ok(new HolidayCategoryDto(cat.Id, cat.Name, cat.IsActive, 0, cat.CreatedAt));
    }

    [HttpPut("categories/{id}")]
    public async Task<ActionResult<HolidayCategoryDto>> UpdateHolidayCategory(Guid id, [FromBody] SaveHolidayCategoryDto dto)
    {
        var cat = await _db.HolidayCategories.FirstOrDefaultAsync(c => c.Id == id && c.TenantId == _currentUser.TenantId);
        if (cat == null) return NotFound(new { message = "Category not found." });

        var cleanName = NormalizeHolidayTitle(dto.Name);
        if (string.IsNullOrWhiteSpace(cleanName))
        {
            return BadRequest(new { message = "Category name is required." });
        }

        var others = await _db.HolidayCategories
            .AsNoTracking()
            .Where(c => c.TenantId == _currentUser.TenantId && c.Id != id)
            .ToListAsync();

        if (others.Any(c => string.Equals(NormalizeHolidayTitle(c.Name), cleanName, StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { message = $"Duplicate category: \"{cleanName}\" already exists." });
        }

        var oldName = NormalizeHolidayTitle(cat.Name);
        cat.Name = cleanName;
        cat.IsActive = dto.IsActive;

        // Synchronize renamed category label onto existing holidays in this tenant
        if (!string.Equals(oldName, cleanName, StringComparison.Ordinal))
        {
            var tenantHolidays = await _db.Holidays
                .Where(h => h.TenantId == _currentUser.TenantId)
                .ToListAsync();

            foreach (var h in tenantHolidays)
            {
                if (string.Equals(NormalizeHolidayTitle(h.HolidayType), oldName, StringComparison.OrdinalIgnoreCase))
                {
                    h.HolidayType = cleanName;
                }
            }
        }

        await _db.SaveChangesAsync();

        var usageCount = await _db.Holidays.CountAsync(h => h.TenantId == _currentUser.TenantId && h.HolidayType.ToLower() == cleanName.ToLower());
        return Ok(new HolidayCategoryDto(cat.Id, cat.Name, cat.IsActive, usageCount, cat.CreatedAt));
    }

    [HttpDelete("categories/{id}")]
    public async Task<IActionResult> DeleteHolidayCategory(Guid id)
    {
        var cat = await _db.HolidayCategories.FirstOrDefaultAsync(c => c.Id == id && c.TenantId == _currentUser.TenantId);
        if (cat == null) return NotFound(new { message = "Category not found." });

        var cleanName = NormalizeHolidayTitle(cat.Name);
        var holidaysInTenant = await _db.Holidays
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId)
            .Select(h => h.HolidayType)
            .ToListAsync();

        var inUseCount = holidaysInTenant.Count(t => string.Equals(NormalizeHolidayTitle(t), cleanName, StringComparison.OrdinalIgnoreCase));
        if (inUseCount > 0)
        {
            return BadRequest(new
            {
                message = $"Cannot delete \"{cat.Name}\" because {inUseCount} holiday record(s) use this category. Edit/reassign those holidays first."
            });
        }

        _db.HolidayCategories.Remove(cat);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<HolidayDto>> GetHoliday(Guid id)
    {
        var h = await _db.Holidays.FindAsync(id);
        if (h == null) return NotFound();

        return Ok(new HolidayDto(
            h.Id, h.Title, h.StartDate, h.EndDate,
            h.HolidayType, h.Description, h.IsActive, h.CreatedAt));
    }

    [HttpPost]
    public async Task<ActionResult<HolidayDto>> CreateHoliday([FromBody] CreateHolidayDto dto)
    {
        var cleanTitle = NormalizeHolidayTitle(dto.Title);
        if (string.IsNullOrWhiteSpace(cleanTitle))
        {
            return BadRequest(new { message = "Holiday title is required." });
        }

        var startDate = dto.StartDate.Date;
        var endDate = dto.EndDate.Date;
        if (endDate < startDate)
        {
            return BadRequest(new { message = "End Date cannot be earlier than Start Date." });
        }

        var cleanCategory = NormalizeHolidayTitle(dto.HolidayType);
        if (string.IsNullOrWhiteSpace(cleanCategory))
        {
            return BadRequest(new { message = "Holiday category is required." });
        }

        var dup = await FindDuplicateHolidayAsync(cleanTitle, startDate.Year, endDate.Year, excludeId: null);
        if (dup != null)
        {
            return BadRequest(new { message = $"Duplicate holiday name: \"{cleanTitle}\" already exists in {dup.StartDate.Year}." });
        }

        var holiday = new Holiday
        {
            TenantId = _currentUser.TenantId,
            Title = cleanTitle,
            StartDate = startDate,
            EndDate = endDate,
            HolidayType = cleanCategory,
            Description = dto.Description?.Trim(),
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        _db.Holidays.Add(holiday);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetHoliday), new { id = holiday.Id }, new HolidayDto(
            holiday.Id, holiday.Title, holiday.StartDate, holiday.EndDate,
            holiday.HolidayType, holiday.Description, holiday.IsActive, holiday.CreatedAt));
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateHoliday(Guid id, [FromBody] UpdateHolidayDto dto)
    {
        var holiday = await _db.Holidays.FindAsync(id);
        if (holiday == null) return NotFound();

        var cleanTitle = NormalizeHolidayTitle(dto.Title);
        if (string.IsNullOrWhiteSpace(cleanTitle))
        {
            return BadRequest(new { message = "Holiday title is required." });
        }

        var startDate = dto.StartDate.Date;
        var endDate = dto.EndDate.Date;
        if (endDate < startDate)
        {
            return BadRequest(new { message = "End Date cannot be earlier than Start Date." });
        }

        var cleanCategory = NormalizeHolidayTitle(dto.HolidayType);
        if (string.IsNullOrWhiteSpace(cleanCategory))
        {
            return BadRequest(new { message = "Holiday category is required." });
        }

        var dup = await FindDuplicateHolidayAsync(cleanTitle, startDate.Year, endDate.Year, excludeId: id);
        if (dup != null)
        {
            return BadRequest(new { message = $"Duplicate holiday name: \"{cleanTitle}\" already exists in {dup.StartDate.Year}." });
        }

        holiday.Title = cleanTitle;
        holiday.StartDate = startDate;
        holiday.EndDate = endDate;
        holiday.HolidayType = cleanCategory;
        holiday.Description = dto.Description?.Trim();
        holiday.IsActive = dto.IsActive;

        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("bulk-save")]
    public async Task<IActionResult> BulkSaveHolidays([FromBody] BulkSaveHolidaysDto dto)
    {
        var items = dto.Items ?? new List<BulkHolidayRowDto>();
        var deletedIds = (dto.DeletedIds ?? new List<Guid>())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToHashSet();

        if (items.Count == 0 && deletedIds.Count == 0)
        {
            return BadRequest(new { message = "Add at least one holiday row or select rows to update/delete." });
        }

        // Load all tenant holidays once for fast duplicate check & updates
        var existingHolidays = await _db.Holidays
            .Where(h => h.TenantId == _currentUser.TenantId)
            .ToListAsync();
        var existingById = existingHolidays.ToDictionary(h => h.Id);

        var updatingIds = items
            .Where(r => r.Id.HasValue && r.Id.Value != Guid.Empty)
            .Select(r => r.Id!.Value)
            .ToHashSet();

        // 1. Validate rows & in-batch duplicate holiday names
        var seenBatchKeys = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var normalizedRows = new List<(BulkHolidayRowDto Raw, string CleanTitle, DateTime StartDate, DateTime EndDate, string Type)>();

        for (int i = 0; i < items.Count; i++)
        {
            var row = items[i];
            var rowNum = i + 1;
            var cleanTitle = NormalizeHolidayTitle(row.Title);
            if (string.IsNullOrWhiteSpace(cleanTitle))
            {
                return BadRequest(new { message = $"Row #{rowNum}: Holiday Title is required." });
            }

            if (!row.StartDate.HasValue || !row.EndDate.HasValue)
            {
                return BadRequest(new { message = $"Row #{rowNum} (\"{cleanTitle}\"): Start Date and End Date are required." });
            }

            var start = row.StartDate.Value.Date;
            var end = row.EndDate.Value.Date;
            if (end < start)
            {
                return BadRequest(new { message = $"Row #{rowNum} (\"{cleanTitle}\"): End Date cannot be earlier than Start Date." });
            }

            var type = NormalizeHolidayTitle(row.HolidayType);
            if (string.IsNullOrWhiteSpace(type))
            {
                return BadRequest(new { message = $"Row #{rowNum} (\"{cleanTitle}\"): Holiday Category is required." });
            }

            var batchKeys = start.Year == end.Year
                ? new[] { $"{cleanTitle.ToLowerInvariant()}|{start.Year}" }
                : new[] { $"{cleanTitle.ToLowerInvariant()}|{start.Year}", $"{cleanTitle.ToLowerInvariant()}|{end.Year}" };

            foreach (var k in batchKeys)
            {
                if (seenBatchKeys.TryGetValue(k, out var firstRow))
                {
                    return BadRequest(new
                    {
                        message = $"Duplicate holiday name: \"{cleanTitle}\" appears in both Row #{firstRow} and Row #{rowNum} ({start.Year})."
                    });
                }
                seenBatchKeys[k] = rowNum;
            }

            // Validate against remaining existing DB rows (excluding rows being updated or deleted in this batch)
            var conflict = existingHolidays.FirstOrDefault(h =>
                !updatingIds.Contains(h.Id) &&
                !deletedIds.Contains(h.Id) &&
                string.Equals(NormalizeHolidayTitle(h.Title), cleanTitle, StringComparison.OrdinalIgnoreCase) &&
                (h.StartDate.Year == start.Year || h.EndDate.Year == start.Year || h.StartDate.Year == end.Year || h.EndDate.Year == end.Year));

            if (conflict != null)
            {
                return BadRequest(new
                {
                    message = $"Row #{rowNum}: Duplicate holiday name \"{cleanTitle}\" already exists in {conflict.StartDate.Year}."
                });
            }

            normalizedRows.Add((row, cleanTitle, start, end, type));
        }

        // 2. Apply Deletes
        int deletedCount = 0;
        if (deletedIds.Count > 0)
        {
            var toDelete = existingHolidays.Where(h => deletedIds.Contains(h.Id) && !updatingIds.Contains(h.Id)).ToList();
            if (toDelete.Count > 0)
            {
                _db.Holidays.RemoveRange(toDelete);
                deletedCount = toDelete.Count;
            }
        }

        // 3. Apply Updates & Creates
        int createdCount = 0;
        int updatedCount = 0;
        var savedHolidays = new List<Holiday>();

        foreach (var entry in normalizedRows)
        {
            if (entry.Raw.Id.HasValue && entry.Raw.Id.Value != Guid.Empty && existingById.TryGetValue(entry.Raw.Id.Value, out var existing))
            {
                existing.Title = entry.CleanTitle;
                existing.StartDate = entry.StartDate;
                existing.EndDate = entry.EndDate;
                existing.HolidayType = entry.Type;
                existing.Description = entry.Raw.Description?.Trim();
                existing.IsActive = entry.Raw.IsActive;
                updatedCount++;
                savedHolidays.Add(existing);
            }
            else
            {
                var created = new Holiday
                {
                    Id = Guid.NewGuid(),
                    TenantId = _currentUser.TenantId,
                    Title = entry.CleanTitle,
                    StartDate = entry.StartDate,
                    EndDate = entry.EndDate,
                    HolidayType = entry.Type,
                    Description = entry.Raw.Description?.Trim(),
                    IsActive = entry.Raw.IsActive,
                    CreatedAt = DateTime.UtcNow
                };
                _db.Holidays.Add(created);
                createdCount++;
                savedHolidays.Add(created);
            }
        }

        await _db.SaveChangesAsync();

        var summaryParts = new List<string>();
        if (createdCount > 0) summaryParts.Add($"{createdCount} added");
        if (updatedCount > 0) summaryParts.Add($"{updatedCount} updated");
        if (deletedCount > 0) summaryParts.Add($"{deletedCount} deleted");

        return Ok(new
        {
            createdCount,
            updatedCount,
            deletedCount,
            message = summaryParts.Count > 0
                ? $"Holiday calendar saved ({string.Join(", ", summaryParts)})."
                : "No changes were applied.",
            items = savedHolidays.Select(h => new HolidayDto(
                h.Id, h.Title, h.StartDate, h.EndDate, h.HolidayType, h.Description, h.IsActive, h.CreatedAt)).ToList()
        });
    }

    [HttpPost("bulk-delete")]
    public async Task<IActionResult> BulkDeleteHolidays([FromBody] BulkDeleteHolidaysDto dto)
    {
        var ids = (dto.Ids ?? new List<Guid>()).Where(id => id != Guid.Empty).Distinct().ToList();
        if (ids.Count == 0)
            return BadRequest(new { message = "Select at least one holiday to delete." });

        var records = await _db.Holidays
            .Where(h => h.TenantId == _currentUser.TenantId && ids.Contains(h.Id))
            .ToListAsync();

        if (records.Count == 0)
            return NotFound(new { message = "No matching holidays found to delete." });

        _db.Holidays.RemoveRange(records);
        await _db.SaveChangesAsync();

        return Ok(new
        {
            deletedCount = records.Count,
            message = $"Deleted {records.Count} holiday(s) from the calendar."
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteHoliday(Guid id)
    {
        var holiday = await _db.Holidays.FindAsync(id);
        if (holiday == null) return NotFound();

        _db.Holidays.Remove(holiday);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static string NormalizeHolidayTitle(string? title)
    {
        if (string.IsNullOrWhiteSpace(title)) return string.Empty;
        return Regex.Replace(title.Trim(), @"\s+", " ");
    }

    private async Task<Holiday?> FindDuplicateHolidayAsync(string cleanTitle, int startYear, int endYear, Guid? excludeId)
    {
        var existing = await _db.Holidays
            .AsNoTracking()
            .Where(h => h.TenantId == _currentUser.TenantId &&
                        (!excludeId.HasValue || h.Id != excludeId.Value) &&
                        (h.StartDate.Year == startYear || h.EndDate.Year == startYear || h.StartDate.Year == endYear || h.EndDate.Year == endYear))
            .ToListAsync();

        return existing.FirstOrDefault(h =>
            string.Equals(NormalizeHolidayTitle(h.Title), cleanTitle, StringComparison.OrdinalIgnoreCase));
    }
}
