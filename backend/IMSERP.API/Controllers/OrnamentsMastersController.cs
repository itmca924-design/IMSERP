using System.Text.Json;
using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-masters")]
public class OrnamentsMastersController : ControllerBase
{
    private const decimal GramsPerTroyOunce = 31.1034768m;
    private static readonly object _marketCacheLock = new();
    private static OrnamentMarketReferenceResponseDto? _cachedMarketRef;
    private static DateTime _marketCacheExpiresAtUtc = DateTime.MinValue;

    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IHttpClientFactory _httpClientFactory;

    public OrnamentsMastersController(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        IHttpClientFactory httpClientFactory)
    {
        _db = db;
        _currentUser = currentUser;
        _httpClientFactory = httpClientFactory;
    }

    // ── Live Metal Rates ──────────────────────────────────────────────────────

    [HttpGet("rates")]
    public async Task<ActionResult<List<OrnamentMetalRateDto>>> GetRates(
        [FromQuery] Guid? branchId = null,
        [FromQuery] bool includeHistory = false,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentMetalRates.AsNoTracking();
        if (effBranch.HasValue)
            query = query.Where(r => r.BranchId == null || r.BranchId == effBranch.Value);
        if (!includeHistory)
            query = query.Where(r => r.IsActive);

        var rows = await query
            .OrderBy(r => r.MetalType)
            .ThenBy(r => r.Purity)
            .ThenByDescending(r => r.EffectiveDate)
            .ToListAsync(ct);

        var linkedByPurity = await OrnamentsControllerSupport.GetLinkedItemsByPurityAsync(_db, effBranch, ct);
        return Ok(rows.Select(r => OrnamentsControllerSupport.ToMetalRateDto(r, linkedByPurity)).ToList());
    }

    [HttpGet("rates/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentMetalRateDto>>> GetRatesPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] bool includeHistory = false,
        [FromQuery] string? metalType = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "metalType",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 200);

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var linkedByPurity = await OrnamentsControllerSupport.GetLinkedItemsByPurityAsync(_db, effBranch, ct);

        var query = _db.OrnamentMetalRates.AsNoTracking();
        if (effBranch.HasValue)
            query = query.Where(r => r.BranchId == null || r.BranchId == effBranch.Value);
        if (!includeHistory)
            query = query.Where(r => r.IsActive);
        if (!string.IsNullOrWhiteSpace(metalType) && metalType != "All")
            query = query.Where(r => r.MetalType == metalType);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            var matchingPurities = linkedByPurity
                .Where(kv => kv.Value.Any(name => name.ToLower().Contains(term)))
                .Select(kv => kv.Key.ToLower())
                .ToList();

            query = query.Where(r =>
                r.MetalType.ToLower().Contains(term) ||
                r.Purity.ToLower().Contains(term) ||
                matchingPurities.Contains((r.MetalType.Trim() + "::" + r.Purity.Trim()).ToLower()));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "purity" => sortDescending ? query.OrderByDescending(r => r.Purity) : query.OrderBy(r => r.Purity),
            "ratepergram" => sortDescending ? query.OrderByDescending(r => r.RatePerGram) : query.OrderBy(r => r.RatePerGram),
            "effectivedate" => sortDescending ? query.OrderByDescending(r => r.EffectiveDate) : query.OrderBy(r => r.EffectiveDate),
            "isactive" => sortDescending ? query.OrderByDescending(r => r.IsActive) : query.OrderBy(r => r.IsActive),
            _ => sortDescending
                ? query.OrderByDescending(r => r.MetalType).ThenByDescending(r => r.Purity)
                : query.OrderBy(r => r.MetalType).ThenBy(r => r.Purity).ThenByDescending(r => r.EffectiveDate)
        };

        var rateRows = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rateRows.Select(r => OrnamentsControllerSupport.ToMetalRateDto(r, linkedByPurity)).ToList();
        return Ok(new PagedResultDto<OrnamentMetalRateDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpPost("rates")]
    public async Task<ActionResult<OrnamentMetalRateDto>> UpsertRate(
        [FromBody] SaveOrnamentMetalRateDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.MetalType) || string.IsNullOrWhiteSpace(dto.Purity) || dto.RatePerGram <= 0)
            return BadRequest(new { message = "Metal type, purity and valid rate per gram are required." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var metal = dto.MetalType.Trim();
        var purity = dto.Purity.Trim();

        var existingActive = await _db.OrnamentMetalRates
            .Where(r => r.IsActive && r.BranchId == effBranch &&
                        r.MetalType.ToLower() == metal.ToLower() &&
                        r.Purity.ToLower() == purity.ToLower())
            .ToListAsync(ct);

        foreach (var old in existingActive)
        {
            old.IsActive = false;
            old.UpdatedAt = DateTime.UtcNow;
        }

        var entity = new OrnamentMetalRate
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            MetalType = metal,
            Purity = purity,
            RatePerGram = Math.Round(dto.RatePerGram, 2),
            EffectiveDate = dto.EffectiveDate ?? DateTime.UtcNow,
            UpdatedByName = _currentUser.Username,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        _db.OrnamentMetalRates.Add(entity);
        await _db.SaveChangesAsync(ct);

        var linkedByPurity = await OrnamentsControllerSupport.GetLinkedItemsByPurityAsync(_db, effBranch, ct);
        return Ok(OrnamentsControllerSupport.ToMetalRateDto(entity, linkedByPurity));
    }

    [HttpGet("market-reference")]
    public async Task<ActionResult<OrnamentMarketReferenceResponseDto>> GetMarketReference(
        [FromQuery] bool forceRefresh = false,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (!forceRefresh)
        {
            lock (_marketCacheLock)
            {
                if (_cachedMarketRef is not null && _cachedMarketRef.Available && DateTime.UtcNow < _marketCacheExpiresAtUtc)
                {
                    return Ok(_cachedMarketRef);
                }
            }
        }

        var client = _httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(6);
        client.DefaultRequestHeaders.UserAgent.ParseAdd("IMSERP-Ornaments/1.0");

        decimal xauInrPerOz = 0m;
        decimal xagInrPerOz = 0m;
        string source = "International Bullion Spot Feed";

        try
        {
            using var gpResp = await client.GetAsync("https://data-asg.goldprice.org/dbXRates/INR", ct);
            if (gpResp.IsSuccessStatusCode)
            {
                await using var stream = await gpResp.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                if (doc.RootElement.TryGetProperty("items", out var itemsEl) &&
                    itemsEl.ValueKind == JsonValueKind.Array &&
                    itemsEl.GetArrayLength() > 0)
                {
                    var first = itemsEl[0];
                    if (first.TryGetProperty("xauPrice", out var xauEl)) xauInrPerOz = xauEl.GetDecimal();
                    if (first.TryGetProperty("xagPrice", out var xagEl)) xagInrPerOz = xagEl.GetDecimal();
                    source = "GoldPrice.org Spot INR Feed";
                }
            }
        }
        catch
        {
            // Fall through to secondary public spot feed
        }

        if (xauInrPerOz <= 0m || xagInrPerOz <= 0m)
        {
            try
            {
                var xauTask = client.GetStringAsync("https://api.gold-api.com/price/XAU", ct);
                var xagTask = client.GetStringAsync("https://api.gold-api.com/price/XAG", ct);
                var fxTask = client.GetStringAsync("https://open.er-api.com/v6/latest/USD", ct);
                await Task.WhenAll(xauTask, xagTask, fxTask);

                using var xauDoc = JsonDocument.Parse(xauTask.Result);
                using var xagDoc = JsonDocument.Parse(xagTask.Result);
                using var fxDoc = JsonDocument.Parse(fxTask.Result);

                var xauUsd = xauDoc.RootElement.TryGetProperty("price", out var xp) ? xp.GetDecimal() : 0m;
                var xagUsd = xagDoc.RootElement.TryGetProperty("price", out var sp) ? sp.GetDecimal() : 0m;
                var usdToInr = fxDoc.RootElement.TryGetProperty("rates", out var rates) &&
                               rates.TryGetProperty("INR", out var inrEl) ? inrEl.GetDecimal() : 0m;

                if (xauUsd > 0m && usdToInr > 0m)
                {
                    xauInrPerOz = xauUsd * usdToInr;
                    xagInrPerOz = xagUsd * usdToInr;
                    source = "Gold-API + Open-ER USD/INR Spot";
                }
            }
            catch
            {
                // External network unreachable or throttled
            }
        }

        if (xauInrPerOz <= 0m)
        {
            return Ok(new OrnamentMarketReferenceResponseDto(
                Available: false,
                Source: "Unavailable",
                Disclaimer: "Live international spot feed could not be reached right now. Please enter your showroom board rate manually.",
                FetchedAtUtc: DateTime.UtcNow,
                Quotes: new List<OrnamentMarketReferenceQuoteDto>(),
                ErrorMessage: "Unable to connect to live spot feed."));
        }

        var gold24 = Math.Round(xauInrPerOz / GramsPerTroyOunce, 2);
        var gold22 = Math.Round(gold24 * 0.916m, 2);
        var gold18 = Math.Round(gold24 * 0.750m, 2);
        var gold14 = Math.Round(gold24 * 0.585m, 2);
        var silver999 = xagInrPerOz > 0m ? Math.Round(xagInrPerOz / GramsPerTroyOunce, 2) : 0m;
        var silver925 = silver999 > 0m ? Math.Round(silver999 * 0.925m, 2) : 0m;

        static OrnamentMarketReferenceQuoteDto BuildQuote(string metal, string purity, decimal perGram) =>
            new(metal, purity, perGram, Math.Round(perGram * 10m, 2), Math.Round(perGram * 1000m, 2));

        var quotes = new List<OrnamentMarketReferenceQuoteDto>
        {
            BuildQuote("Gold", "24K (999)", gold24),
            BuildQuote("Gold", "22K (916)", gold22),
            BuildQuote("Gold", "18K (750)", gold18),
            BuildQuote("Gold", "14K (585)", gold14)
        };
        if (silver999 > 0m)
        {
            quotes.Add(BuildQuote("Silver", "999 Fine Silver", silver999));
            quotes.Add(BuildQuote("Silver", "925 Sterling", silver925));
        }

        var response = new OrnamentMarketReferenceResponseDto(
            Available: true,
            Source: source,
            Disclaimer: "International spot reference (excl. Indian import duty, GST & local Sarafa margin). Review before applying to showroom billing.",
            FetchedAtUtc: DateTime.UtcNow,
            Quotes: quotes);

        lock (_marketCacheLock)
        {
            _cachedMarketRef = response;
            _marketCacheExpiresAtUtc = DateTime.UtcNow.AddMinutes(5);
        }

        return Ok(response);
    }

    [HttpDelete("rates/{id:guid}")]
    public async Task<IActionResult> DeleteRate(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var entity = await _db.OrnamentMetalRates.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (entity == null) return NotFound();

        _db.OrnamentMetalRates.Remove(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(new { deleted = true });
    }

    // ── Categories ────────────────────────────────────────────────────────────

    [HttpGet("categories")]
    public async Task<ActionResult<List<OrnamentCategoryDto>>> GetCategories(
        [FromQuery] Guid? branchId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentCategories.AsNoTracking();
        if (effBranch.HasValue)
            query = query.Where(c => c.BranchId == null || c.BranchId == effBranch.Value);

        var list = await query
            .OrderBy(c => c.Name)
            .Select(c => new OrnamentCategoryDto(
                c.Id, c.BranchId, c.Name, c.Code, c.MetalType, c.DefaultPurity,
                c.DefaultHsnCode, c.DefaultGstPercent, c.Description, c.IsActive, c.Items.Count))
            .ToListAsync(ct);

        return Ok(list);
    }

    [HttpPost("categories")]
    public async Task<ActionResult<OrnamentCategoryDto>> CreateCategory(
        [FromBody] SaveOrnamentCategoryDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Category name is required." });

        var entity = new OrnamentCategory
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId),
            Name = dto.Name.Trim(),
            Code = dto.Code?.Trim().ToUpperInvariant(),
            MetalType = string.IsNullOrWhiteSpace(dto.MetalType) ? "Gold" : dto.MetalType.Trim(),
            DefaultPurity = string.IsNullOrWhiteSpace(dto.DefaultPurity) ? "22K (916)" : dto.DefaultPurity.Trim(),
            DefaultHsnCode = string.IsNullOrWhiteSpace(dto.DefaultHsnCode) ? "7113" : dto.DefaultHsnCode.Trim(),
            DefaultGstPercent = dto.DefaultGstPercent,
            Description = dto.Description?.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow
        };
        _db.OrnamentCategories.Add(entity);
        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentCategoryDto(
            entity.Id, entity.BranchId, entity.Name, entity.Code, entity.MetalType, entity.DefaultPurity,
            entity.DefaultHsnCode, entity.DefaultGstPercent, entity.Description, entity.IsActive, 0));
    }

    [HttpPut("categories/{id:guid}")]
    public async Task<ActionResult<OrnamentCategoryDto>> UpdateCategory(
        Guid id,
        [FromBody] SaveOrnamentCategoryDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var entity = await _db.OrnamentCategories.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (entity == null) return NotFound(new { message = "Category not found." });

        entity.Name = dto.Name.Trim();
        entity.Code = dto.Code?.Trim().ToUpperInvariant();
        entity.MetalType = string.IsNullOrWhiteSpace(dto.MetalType) ? "Gold" : dto.MetalType.Trim();
        entity.DefaultPurity = string.IsNullOrWhiteSpace(dto.DefaultPurity) ? "22K (916)" : dto.DefaultPurity.Trim();
        entity.DefaultHsnCode = string.IsNullOrWhiteSpace(dto.DefaultHsnCode) ? "7113" : dto.DefaultHsnCode.Trim();
        entity.DefaultGstPercent = dto.DefaultGstPercent;
        entity.Description = dto.Description?.Trim();
        entity.IsActive = dto.IsActive;
        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentCategoryDto(
            entity.Id, entity.BranchId, entity.Name, entity.Code, entity.MetalType, entity.DefaultPurity,
            entity.DefaultHsnCode, entity.DefaultGstPercent, entity.Description, entity.IsActive, 0));
    }

    [HttpDelete("categories/{id:guid}")]
    public async Task<ActionResult> DeleteCategory(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var entity = await _db.OrnamentCategories.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (entity == null) return NotFound(new { message = "Category not found." });

        _db.OrnamentCategories.Remove(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(new { message = "Category removed." });
    }

    // ── Rack / Vault / Counter Master ────────────────────────────────────────

    private static string FormatRackLabel(OrnamentRack r) =>
        string.IsNullOrWhiteSpace(r.RackCode) ? r.Name.Trim() : $"{r.RackCode.Trim()} • {r.Name.Trim()}";

    [HttpGet("racks")]
    public async Task<ActionResult<List<OrnamentRackDto>>> GetRacks(
        [FromQuery] Guid? branchId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentRacks.AsNoTracking().Include(r => r.Branch).AsQueryable();
        if (effBranch.HasValue)
            query = query.Where(r => r.BranchId == null || r.BranchId == effBranch.Value);

        var racks = await query.OrderBy(r => r.RackCode).ThenBy(r => r.Name).ToListAsync(ct);
        var rackIds = racks.Select(r => r.Id).ToList();

        var itemsQuery = _db.OrnamentItems.AsNoTracking().Where(i => i.RackId.HasValue && rackIds.Contains(i.RackId.Value));
        if (effBranch.HasValue)
            itemsQuery = itemsQuery.Where(i => i.BranchId == effBranch.Value);

        var stats = await itemsQuery
            .GroupBy(i => i.RackId!.Value)
            .Select(g => new
            {
                RackId = g.Key,
                ItemsCount = g.Count(),
                TotalQty = g.Sum(x => x.CurrentQty),
                TotalNetWeightGrams = g.Sum(x => x.CurrentNetWeight)
            })
            .ToDictionaryAsync(x => x.RackId, ct);

        return Ok(racks.Select(r =>
        {
            stats.TryGetValue(r.Id, out var st);
            return new OrnamentRackDto(
                r.Id, r.BranchId, r.Branch?.Name, r.RackCode, r.Name, r.RackType, r.Description, r.IsActive,
                st?.ItemsCount ?? 0, st?.TotalQty ?? 0, Math.Round(st?.TotalNetWeightGrams ?? 0m, 3));
        }).ToList());
    }

    [HttpPost("racks")]
    public async Task<ActionResult<OrnamentRackDto>> CreateRack(
        [FromBody] SaveOrnamentRackDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Rack / Counter name is required." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var normName = dto.Name.Trim().ToLower();
        bool dupName = await _db.OrnamentRacks.AnyAsync(r =>
            r.BranchId == effBranch && r.Name.ToLower() == normName, ct);
        if (dupName)
            return BadRequest(new { message = $"Rack '{dto.Name.Trim()}' already exists in this branch." });

        var entity = new OrnamentRack
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            RackCode = string.IsNullOrWhiteSpace(dto.RackCode) ? null : dto.RackCode.Trim().ToUpperInvariant(),
            Name = dto.Name.Trim(),
            RackType = string.IsNullOrWhiteSpace(dto.RackType) ? "Display Counter" : dto.RackType.Trim(),
            Description = dto.Description?.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        _db.OrnamentRacks.Add(entity);
        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentRackDto(
            entity.Id, entity.BranchId, null, entity.RackCode, entity.Name, entity.RackType,
            entity.Description, entity.IsActive, 0, 0, 0m));
    }

    [HttpPut("racks/{id:guid}")]
    public async Task<ActionResult<OrnamentRackDto>> UpdateRack(
        Guid id,
        [FromBody] SaveOrnamentRackDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Rack / Counter name is required." });

        var entity = await _db.OrnamentRacks.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (entity == null) return NotFound(new { message = "Rack not found." });

        var normName = dto.Name.Trim().ToLower();
        bool dupName = await _db.OrnamentRacks.AnyAsync(r =>
            r.Id != id && r.BranchId == entity.BranchId && r.Name.ToLower() == normName, ct);
        if (dupName)
            return BadRequest(new { message = $"Another rack named '{dto.Name.Trim()}' already exists." });

        entity.RackCode = string.IsNullOrWhiteSpace(dto.RackCode) ? null : dto.RackCode.Trim().ToUpperInvariant();
        entity.Name = dto.Name.Trim();
        entity.RackType = string.IsNullOrWhiteSpace(dto.RackType) ? "Display Counter" : dto.RackType.Trim();
        entity.Description = dto.Description?.Trim();
        entity.IsActive = dto.IsActive;
        entity.UpdatedAt = DateTime.UtcNow;

        var newLabel = FormatRackLabel(entity);
        var linkedItems = await _db.OrnamentItems.Where(i => i.RackId == id).ToListAsync(ct);
        foreach (var it in linkedItems)
        {
            it.LocationVault = newLabel;
            it.UpdatedAt = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentRackDto(
            entity.Id, entity.BranchId, null, entity.RackCode, entity.Name, entity.RackType,
            entity.Description, entity.IsActive,
            linkedItems.Count, linkedItems.Sum(x => x.CurrentQty), Math.Round(linkedItems.Sum(x => x.CurrentNetWeight), 3)));
    }

    [HttpDelete("racks/{id:guid}")]
    public async Task<ActionResult> DeleteRack(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var entity = await _db.OrnamentRacks.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (entity == null) return NotFound(new { message = "Rack not found." });

        var linkedItems = await _db.OrnamentItems.Where(i => i.RackId == id).ToListAsync(ct);
        foreach (var it in linkedItems)
        {
            it.RackId = null;
        }

        _db.OrnamentRacks.Remove(entity);
        await _db.SaveChangesAsync(ct);
        return Ok(new { message = "Rack removed cleanly." });
    }

    // ── Ornaments Catalog & Tag Items ─────────────────────────────────────────

    [HttpGet("items")]
    public async Task<ActionResult<List<OrnamentItemDto>>> GetItems(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? categoryId = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? search = null,
        [FromQuery] bool lowStockOnly = false,
        [FromQuery] int lowStockBelowQty = 5,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var threshold = Math.Clamp(lowStockBelowQty, 0, 1000);
        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var rateLookup = await OrnamentsControllerSupport.GetLatestRateLookupAsync(_db, effBranch, ct);

        var query = _db.OrnamentItems
            .AsNoTracking()
            .Include(i => i.Branch)
            .Include(i => i.Category)
            .Include(i => i.Rack)
            .AsQueryable();

        if (effBranch.HasValue)
            query = query.Where(i => i.BranchId == effBranch.Value);
        if (categoryId.HasValue)
            query = query.Where(i => i.CategoryId == categoryId.Value);
        if (!string.IsNullOrWhiteSpace(metalType) && metalType != "All")
            query = query.Where(i => i.MetalType == metalType);
        if (lowStockOnly)
            query = query.Where(i => i.IsActive && ((threshold > 0 && i.CurrentQty < threshold) || i.CurrentQty <= i.ReorderLevelQty));
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(i =>
                i.ItemName.ToLower().Contains(term) ||
                i.ItemCode.ToLower().Contains(term) ||
                (i.HuidCode != null && i.HuidCode.ToLower().Contains(term)) ||
                (i.Barcode != null && i.Barcode.ToLower().Contains(term)) ||
                (i.LocationVault != null && i.LocationVault.ToLower().Contains(term)));
        }

        var items = await query.OrderBy(i => i.ItemName).ToListAsync(ct);

        var result = items.Select(i =>
        {
            var key = $"{i.MetalType.Trim()}::{i.Purity.Trim()}";
            var rate = i.DefaultRatePerGram > 0
                ? i.DefaultRatePerGram
                : (rateLookup.TryGetValue(key, out var r1) ? r1 : (rateLookup.TryGetValue(i.MetalType.Trim(), out var r2) ? r2 : 0m));
            var estVal = Math.Round(i.CurrentNetWeight * rate, 2);
            return new OrnamentItemDto(
                i.Id, i.BranchId, i.Branch?.Name, i.CategoryId, i.Category?.Name,
                i.ItemCode, i.HuidCode, i.Barcode, i.ItemName, i.MetalType, i.Purity, i.Unit, i.HsnCode,
                rate, i.MakingChargeType, i.MakingChargeValue, i.WastagePercent, i.GstPercent,
                i.CurrentQty, i.CurrentGrossWeight, i.CurrentStoneWeight, i.CurrentNetWeight,
                i.ReorderLevelQty, i.LocationVault, estVal,
                i.IsActive && ((threshold > 0 && i.CurrentQty < threshold) || i.CurrentQty <= i.ReorderLevelQty),
                i.IsActive, i.UpdatedAt, i.RackId, i.Rack != null ? FormatRackLabel(i.Rack) : null);
        }).ToList();

        return Ok(result);
    }

    [HttpGet("items/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentItemDto>>> GetItemsPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? categoryId = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? search = null,
        [FromQuery] bool lowStockOnly = false,
        [FromQuery] int lowStockBelowQty = 5,
        [FromQuery] string? sortBy = "itemName",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 200);
        var threshold = Math.Clamp(lowStockBelowQty, 0, 1000);

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var rateLookup = await OrnamentsControllerSupport.GetLatestRateLookupAsync(_db, effBranch, ct);

        var query = _db.OrnamentItems
            .AsNoTracking()
            .Include(i => i.Branch)
            .Include(i => i.Category)
            .Include(i => i.Rack)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(i => i.BranchId == effBranch.Value);
        if (categoryId.HasValue) query = query.Where(i => i.CategoryId == categoryId.Value);
        if (!string.IsNullOrWhiteSpace(metalType) && metalType != "All") query = query.Where(i => i.MetalType == metalType);
        if (lowStockOnly) query = query.Where(i => i.IsActive && ((threshold > 0 && i.CurrentQty < threshold) || i.CurrentQty <= i.ReorderLevelQty));
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(i =>
                i.ItemName.ToLower().Contains(term) ||
                i.ItemCode.ToLower().Contains(term) ||
                (i.HuidCode != null && i.HuidCode.ToLower().Contains(term)) ||
                (i.Barcode != null && i.Barcode.ToLower().Contains(term)) ||
                (i.LocationVault != null && i.LocationVault.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "itemcode" => sortDescending ? query.OrderByDescending(i => i.ItemCode) : query.OrderBy(i => i.ItemCode),
            "metaltype" => sortDescending ? query.OrderByDescending(i => i.MetalType) : query.OrderBy(i => i.MetalType),
            "purity" => sortDescending ? query.OrderByDescending(i => i.Purity) : query.OrderBy(i => i.Purity),
            "currentqty" => sortDescending ? query.OrderByDescending(i => i.CurrentQty) : query.OrderBy(i => i.CurrentQty),
            "currentnetweight" => sortDescending ? query.OrderByDescending(i => i.CurrentNetWeight) : query.OrderBy(i => i.CurrentNetWeight),
            "defaultratepergram" => sortDescending ? query.OrderByDescending(i => i.DefaultRatePerGram) : query.OrderBy(i => i.DefaultRatePerGram),
            _ => sortDescending ? query.OrderByDescending(i => i.ItemName) : query.OrderBy(i => i.ItemName)
        };

        var items = await query.Skip((pageNumber - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var mapped = items.Select(i =>
        {
            var key = $"{i.MetalType.Trim()}::{i.Purity.Trim()}";
            var rate = i.DefaultRatePerGram > 0
                ? i.DefaultRatePerGram
                : (rateLookup.TryGetValue(key, out var r1) ? r1 : (rateLookup.TryGetValue(i.MetalType.Trim(), out var r2) ? r2 : 0m));
            var estVal = Math.Round(i.CurrentNetWeight * rate, 2);
            return new OrnamentItemDto(
                i.Id, i.BranchId, i.Branch?.Name, i.CategoryId, i.Category?.Name,
                i.ItemCode, i.HuidCode, i.Barcode, i.ItemName, i.MetalType, i.Purity, i.Unit, i.HsnCode,
                rate, i.MakingChargeType, i.MakingChargeValue, i.WastagePercent, i.GstPercent,
                i.CurrentQty, i.CurrentGrossWeight, i.CurrentStoneWeight, i.CurrentNetWeight,
                i.ReorderLevelQty, i.LocationVault, estVal,
                i.IsActive && ((threshold > 0 && i.CurrentQty < threshold) || i.CurrentQty <= i.ReorderLevelQty),
                i.IsActive, i.UpdatedAt, i.RackId, i.Rack != null ? FormatRackLabel(i.Rack) : null);
        }).ToList();

        return Ok(new PagedResultDto<OrnamentItemDto>(mapped, totalCount, pageNumber, pageSize));
    }

    [HttpGet("items/check-duplicate")]
    public async Task<ActionResult<OrnamentItemDuplicateCheckDto>> CheckItemDuplicate(
        [FromQuery] string? itemName = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? purity = null,
        [FromQuery] string? itemCode = null,
        [FromQuery] string? huidCode = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? excludeId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var check = await CheckDuplicateItemAsync(effBranch, itemName, metalType, purity, itemCode, huidCode, excludeId, ct);
        return Ok(check);
    }

    private async Task<OrnamentItemDuplicateCheckDto> CheckDuplicateItemAsync(
        Guid? effBranch,
        string? itemName,
        string? metalType,
        string? purity,
        string? itemCode,
        string? huidCode,
        Guid? excludeId,
        CancellationToken ct)
    {
        var nameNorm = (itemName ?? string.Empty).Trim();
        var metalNorm = (metalType ?? string.Empty).Trim();
        var purityNorm = (purity ?? string.Empty).Trim();
        var codeNorm = (itemCode ?? string.Empty).Trim().ToUpperInvariant();
        var huidNorm = (huidCode ?? string.Empty).Trim().ToUpperInvariant();

        if (string.IsNullOrEmpty(nameNorm) && string.IsNullOrEmpty(codeNorm) && string.IsNullOrEmpty(huidNorm))
            return new OrnamentItemDuplicateCheckDto(false, null, false, null, false, null, false, null);

        var q = _db.OrnamentItems.AsNoTracking();
        if (effBranch.HasValue)
            q = q.Where(i => i.BranchId == null || i.BranchId == effBranch.Value);
        if (excludeId.HasValue)
            q = q.Where(i => i.Id != excludeId.Value);

        var candidates = await q
            .Select(i => new
            {
                i.ItemName,
                i.ItemCode,
                i.HuidCode,
                i.MetalType,
                i.Purity,
                i.CurrentQty,
                i.CurrentNetWeight,
                i.IsActive
            })
            .ToListAsync(ct);

        bool nameExists = false;
        string? nameInfo = null;
        bool diffPurityExists = false;
        string? diffPurityInfo = null;
        bool codeExists = false;
        string? codeInfo = null;
        bool huidExists = false;
        string? huidInfo = null;

        foreach (var c in candidates)
        {
            var cName = System.Text.RegularExpressions.Regex.Replace((c.ItemName ?? string.Empty).Trim(), @"\s+", " ");
            var cCode = (c.ItemCode ?? string.Empty).Trim().ToUpperInvariant();
            var cHuid = (c.HuidCode ?? string.Empty).Trim().ToUpperInvariant();
            var cMetal = (c.MetalType ?? string.Empty).Trim();
            var cPurity = (c.Purity ?? string.Empty).Trim();
            var normalizedInputName = System.Text.RegularExpressions.Regex.Replace(nameNorm, @"\s+", " ");

            if (!codeExists && !string.IsNullOrEmpty(codeNorm) && cCode == codeNorm)
            {
                codeExists = true;
                var archivedTag = c.IsActive ? string.Empty : " • Archived";
                codeInfo = $"{cName} ({cMetal} {cPurity} • Stock: {c.CurrentQty} pcs{archivedTag})";
            }

            if (!huidExists && !string.IsNullOrEmpty(huidNorm) && !string.IsNullOrEmpty(cHuid) && cHuid == huidNorm)
            {
                huidExists = true;
                huidInfo = $"{cName} ({cCode})";
            }

            if (!string.IsNullOrEmpty(normalizedInputName) && c.IsActive &&
                string.Equals(cName, normalizedInputName, StringComparison.OrdinalIgnoreCase))
            {
                bool samePurity = string.Equals(cMetal, metalNorm, StringComparison.OrdinalIgnoreCase) &&
                                  string.Equals(cPurity, purityNorm, StringComparison.OrdinalIgnoreCase);
                if (samePurity && !nameExists)
                {
                    nameExists = true;
                    nameInfo = $"{cMetal} {cPurity} • {cCode} • Stock: {c.CurrentQty} pcs ({c.CurrentNetWeight:0.###}g)";
                }
                else if (!samePurity && !diffPurityExists)
                {
                    diffPurityExists = true;
                    diffPurityInfo = $"{cMetal} {cPurity} ({cCode} • Stock: {c.CurrentQty} pcs)";
                }
            }
        }

        return new OrnamentItemDuplicateCheckDto(
            nameExists, nameInfo,
            !nameExists && diffPurityExists, !nameExists ? diffPurityInfo : null,
            codeExists, codeInfo,
            huidExists, huidInfo);
    }

    [HttpPost("items")]
    public async Task<ActionResult<OrnamentItemDto>> CreateItem(
        [FromBody] SaveOrnamentItemDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.ItemName))
            return BadRequest(new { message = "Ornament item name is required." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var metalType = string.IsNullOrWhiteSpace(dto.MetalType) ? "Gold" : dto.MetalType.Trim();
        var purity = string.IsNullOrWhiteSpace(dto.Purity) ? "22K (916)" : dto.Purity.Trim();
        var itemCode = string.IsNullOrWhiteSpace(dto.ItemCode)
            ? await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "ORN", ct)
            : dto.ItemCode.Trim().ToUpperInvariant();

        var dup = await CheckDuplicateItemAsync(effBranch, dto.ItemName, metalType, purity, itemCode, dto.HuidCode, null, ct);
        if (dup.NameExists)
            return BadRequest(new { message = $"Duplicate item not allowed: '{dto.ItemName.Trim()}' ({metalType} {purity}) already exists [{dup.NameConflictInfo}]. Edit the existing item or record stock via Purchase Order." });
        if (dup.CodeExists)
            return BadRequest(new { message = $"SKU / Item Code '{itemCode}' is already assigned to {dup.CodeConflictInfo}." });
        if (dup.HuidExists)
            return BadRequest(new { message = $"HUID Code '{dto.HuidCode?.Trim().ToUpperInvariant()}' is already assigned to {dup.HuidConflictInfo}." });

        var rack = dto.RackId.HasValue
            ? await _db.OrnamentRacks.FirstOrDefaultAsync(r => r.Id == dto.RackId.Value, ct)
            : null;
        var resolvedLocation = rack != null ? FormatRackLabel(rack) : dto.LocationVault?.Trim();

        var item = new OrnamentItem
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            CategoryId = dto.CategoryId,
            RackId = rack?.Id,
            ItemCode = itemCode,
            HuidCode = dto.HuidCode?.Trim().ToUpperInvariant(),
            Barcode = string.IsNullOrWhiteSpace(dto.Barcode) ? itemCode : dto.Barcode.Trim().ToUpperInvariant(),
            ItemName = dto.ItemName.Trim(),
            MetalType = metalType,
            Purity = purity,
            Unit = string.IsNullOrWhiteSpace(dto.Unit) ? "Pcs" : dto.Unit.Trim(),
            HsnCode = string.IsNullOrWhiteSpace(dto.HsnCode) ? "7113" : dto.HsnCode.Trim(),
            DefaultRatePerGram = Math.Round(dto.DefaultRatePerGram, 2),
            MakingChargeType = string.IsNullOrWhiteSpace(dto.MakingChargeType) ? "PerGram" : dto.MakingChargeType.Trim(),
            MakingChargeValue = Math.Round(dto.MakingChargeValue, 2),
            WastagePercent = Math.Round(dto.WastagePercent, 2),
            GstPercent = dto.GstPercent,
            ReorderLevelQty = Math.Max(0, dto.ReorderLevelQty),
            LocationVault = resolvedLocation,
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        _db.OrnamentItems.Add(item);

        if (dto.OpeningQty > 0 || dto.OpeningNetWeight > 0 || dto.OpeningGrossWeight > 0)
        {
            var netWt = dto.OpeningNetWeight > 0
                ? dto.OpeningNetWeight
                : Math.Max(0m, dto.OpeningGrossWeight - dto.OpeningStoneWeight);
            OrnamentsControllerSupport.ApplyStockChange(
                _db, _currentUser.TenantId, effBranch, item,
                "OPENING", "ItemMaster", item.Id, item.ItemCode,
                dto.OpeningQty, dto.OpeningGrossWeight, dto.OpeningStoneWeight, netWt,
                item.DefaultRatePerGram, "Opening Stock", _currentUser.Username);
        }

        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentItemDto(
            item.Id, item.BranchId, null, item.CategoryId, null,
            item.ItemCode, item.HuidCode, item.Barcode, item.ItemName, item.MetalType, item.Purity, item.Unit, item.HsnCode,
            item.DefaultRatePerGram, item.MakingChargeType, item.MakingChargeValue, item.WastagePercent, item.GstPercent,
            item.CurrentQty, item.CurrentGrossWeight, item.CurrentStoneWeight, item.CurrentNetWeight,
            item.ReorderLevelQty, item.LocationVault,
            Math.Round(item.CurrentNetWeight * item.DefaultRatePerGram, 2),
            item.CurrentQty <= item.ReorderLevelQty, item.IsActive, item.UpdatedAt,
            item.RackId, rack != null ? FormatRackLabel(rack) : null));
    }

    [HttpPut("items/{id:guid}")]
    public async Task<ActionResult<OrnamentItemDto>> UpdateItem(
        Guid id,
        [FromBody] SaveOrnamentItemDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.ItemName))
            return BadRequest(new { message = "Ornament item name is required." });

        var item = await _db.OrnamentItems.FirstOrDefaultAsync(i => i.Id == id, ct);
        if (item == null) return NotFound(new { message = "Ornament item not found." });

        var nextMetal = string.IsNullOrWhiteSpace(dto.MetalType) ? item.MetalType : dto.MetalType.Trim();
        var nextPurity = string.IsNullOrWhiteSpace(dto.Purity) ? item.Purity : dto.Purity.Trim();
        var nextCode = !string.IsNullOrWhiteSpace(dto.ItemCode) ? dto.ItemCode.Trim().ToUpperInvariant() : item.ItemCode;

        var dup = await CheckDuplicateItemAsync(item.BranchId, dto.ItemName, nextMetal, nextPurity, nextCode, dto.HuidCode, id, ct);
        if (dup.NameExists)
            return BadRequest(new { message = $"Duplicate item not allowed: '{dto.ItemName.Trim()}' ({nextMetal} {nextPurity}) already exists [{dup.NameConflictInfo}]." });
        if (dup.CodeExists)
            return BadRequest(new { message = $"SKU / Item Code '{nextCode}' is already assigned to {dup.CodeConflictInfo}." });
        if (dup.HuidExists)
            return BadRequest(new { message = $"HUID Code '{dto.HuidCode?.Trim().ToUpperInvariant()}' is already assigned to {dup.HuidConflictInfo}." });

        var rack = dto.RackId.HasValue
            ? await _db.OrnamentRacks.FirstOrDefaultAsync(r => r.Id == dto.RackId.Value, ct)
            : null;

        item.CategoryId = dto.CategoryId;
        item.RackId = rack?.Id;
        item.ItemCode = nextCode;
        item.HuidCode = dto.HuidCode?.Trim().ToUpperInvariant();
        item.Barcode = string.IsNullOrWhiteSpace(dto.Barcode) ? item.ItemCode : dto.Barcode.Trim().ToUpperInvariant();
        item.ItemName = dto.ItemName.Trim();
        item.MetalType = nextMetal;
        item.Purity = nextPurity;
        item.Unit = string.IsNullOrWhiteSpace(dto.Unit) ? item.Unit : dto.Unit.Trim();
        item.HsnCode = string.IsNullOrWhiteSpace(dto.HsnCode) ? item.HsnCode : dto.HsnCode.Trim();
        item.DefaultRatePerGram = Math.Round(dto.DefaultRatePerGram, 2);
        item.MakingChargeType = string.IsNullOrWhiteSpace(dto.MakingChargeType) ? item.MakingChargeType : dto.MakingChargeType.Trim();
        item.MakingChargeValue = Math.Round(dto.MakingChargeValue, 2);
        item.WastagePercent = Math.Round(dto.WastagePercent, 2);
        item.GstPercent = dto.GstPercent;
        item.ReorderLevelQty = Math.Max(0, dto.ReorderLevelQty);
        item.LocationVault = rack != null ? FormatRackLabel(rack) : dto.LocationVault?.Trim();
        item.IsActive = dto.IsActive;
        item.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentItemDto(
            item.Id, item.BranchId, null, item.CategoryId, null,
            item.ItemCode, item.HuidCode, item.Barcode, item.ItemName, item.MetalType, item.Purity, item.Unit, item.HsnCode,
            item.DefaultRatePerGram, item.MakingChargeType, item.MakingChargeValue, item.WastagePercent, item.GstPercent,
            item.CurrentQty, item.CurrentGrossWeight, item.CurrentStoneWeight, item.CurrentNetWeight,
            item.ReorderLevelQty, item.LocationVault,
            Math.Round(item.CurrentNetWeight * item.DefaultRatePerGram, 2),
            item.CurrentQty <= item.ReorderLevelQty, item.IsActive, item.UpdatedAt,
            item.RackId, rack != null ? FormatRackLabel(rack) : null));
    }

    [HttpDelete("items/{id:guid}")]
    public async Task<ActionResult> DeleteItem(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var item = await _db.OrnamentItems.FirstOrDefaultAsync(i => i.Id == id, ct);
        if (item == null) return NotFound(new { message = "Ornament item not found." });

        bool hasMovements = await _db.OrnamentStockMovements.AnyAsync(m => m.OrnamentItemId == id && m.MovementType != "OPENING", ct);
        if (hasMovements)
        {
            item.IsActive = false;
            item.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
            return Ok(new { message = "Item has transaction history so it was archived (deactivated)." });
        }

        var openings = await _db.OrnamentStockMovements.Where(m => m.OrnamentItemId == id).ToListAsync(ct);
        if (openings.Count > 0) _db.OrnamentStockMovements.RemoveRange(openings);
        _db.OrnamentItems.Remove(item);
        await _db.SaveChangesAsync(ct);
        return Ok(new { message = "Ornament item deleted." });
    }
}
