using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using IMSERP.API.Services;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/locations")]
[Authorize]
[SkipMenuPermission]
public class LocationController : ControllerBase
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IMemoryCache _cache;
    private readonly IIMSERPDbContext _db;

    public LocationController(IHttpClientFactory httpClientFactory, IMemoryCache cache, IIMSERPDbContext db)
    {
        _httpClientFactory = httpClientFactory;
        _cache = cache;
        _db = db;
    }

    public record PostOfficeItemDto(
        string Name,
        string? BranchType,
        string? DeliveryStatus,
        string? Block,
        string? District,
        string? State,
        string? PinCode = null
    );

    public record BlockOptionDto(
        string Name,
        string? PinCode,
        int OfficeCount
    );

    public record PinCodeLookupDto(
        bool Found,
        string PinCode,
        string? Country,
        string? State,
        string? District,
        string? Block,
        List<PostOfficeItemDto> PostOffices
    );

    public record LearnLocationDto(
        string? Country,
        string? State,
        string? District,
        string? Block,
        string? Panchayat,
        string? CityOrVillage,
        string? PinCode
    );

    private HttpClient CreateGeoClient(int timeoutSeconds = 8)
    {
        var client = _httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
        client.DefaultRequestHeaders.UserAgent.TryParseAdd("IMSERP-GeoClient/1.0 (+https://imserp.in)");
        return client;
    }

    private static string Norm(string? s) =>
        string.Join(' ', (s ?? "").Trim().ToUpperInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries));

    private static string BuildBlockParentKey(string? state, string district) =>
        $"INDIA|{(string.IsNullOrWhiteSpace(state) ? "ANY" : Norm(state))}|{Norm(district)}";

    private static string BuildPanchayatParentKey(string? state, string district, string block) =>
        $"{BuildBlockParentKey(state, district)}|{Norm(block)}";

    // ── 1. PIN Code Lookup (Live India Post + VillageFinder fallback) ──────────

    [HttpGet("pincode/{pinCode}")]
    public async Task<ActionResult<PinCodeLookupDto>> LookupPinCode(string pinCode, CancellationToken ct = default)
    {
        var cleanPin = new string((pinCode ?? "").Where(char.IsDigit).ToArray());
        if (cleanPin.Length != 6)
        {
            return BadRequest(new { message = "Please enter a valid 6-digit PIN code." });
        }

        var result = await FetchPinCodeLookupAsync(cleanPin);
        if (result.Found)
        {
            await LearnAddressHierarchyAsync(_db, "INDIA", result.State, result.District, result.Block, null, null, cleanPin, "INDIA_POST", ct);
        }
        return Ok(result);
    }

    // ── 2. Countries (Live CountriesNow) ───────────────────────────────────────

    [HttpGet("countries")]
    public async Task<ActionResult<List<string>>> GetCountries()
    {
        const string cacheKey = "loc_countries_all";
        if (_cache.TryGetValue(cacheKey, out List<string>? cached) && cached != null)
        {
            return Ok(cached);
        }

        try
        {
            var client = CreateGeoClient(10);
            var response = await client.GetAsync("https://countriesnow.space/api/v0.1/countries/iso");
            if (!response.IsSuccessStatusCode)
            {
                return Ok(new List<string> { "INDIA" });
            }

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            var list = new List<string>();
            if (doc.RootElement.TryGetProperty("data", out var dataArr) && dataArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in dataArr.EnumerateArray())
                {
                    if (item.TryGetProperty("name", out var nameProp))
                    {
                        var n = Norm(nameProp.GetString());
                        if (!string.IsNullOrWhiteSpace(n)) list.Add(n);
                    }
                }
            }

            list = list.Distinct().OrderBy(x => x == "INDIA" ? "" : x).ToList();
            if (list.Count == 0) list.Add("INDIA");
            _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
            return Ok(list);
        }
        catch
        {
            return Ok(new List<string> { "INDIA" });
        }
    }

    // ── 3. States (Live LGD + VillageFinder + DB Cache) ────────────────────────

    [HttpGet("states")]
    public async Task<ActionResult<List<string>>> GetStates([FromQuery] string country = "INDIA", CancellationToken ct = default)
    {
        var cleanCountry = Norm(string.IsNullOrWhiteSpace(country) ? "INDIA" : country);

        if (cleanCountry == "INDIA")
        {
            var dbStates = await _db.GeoDirectoryEntries
                .AsNoTracking()
                .Where(g => g.Level == "STATE" && g.ParentKey == "INDIA")
                .OrderBy(g => g.Name)
                .Select(g => g.Name)
                .ToListAsync(ct);

            if (dbStates.Count > 0)
            {
                return Ok(dbStates);
            }

            var live = await FetchLgdStatesAsync();
            if (live.Count > 0)
            {
                await PersistGeoEntriesAsync(_db,
                    live.Select(s => ("STATE", "INDIA", s.Name, (string?)null, s.Code, "LGD_API")),
                    ct);
                return Ok(live.Select(s => s.Name).Distinct().OrderBy(x => x).ToList());
            }

            return Ok(IndiaGeoData.StatesAndUts.ToList());
        }

        var cacheKey = $"loc_states_{cleanCountry}";
        if (_cache.TryGetValue(cacheKey, out List<string>? cached) && cached != null)
        {
            return Ok(cached);
        }

        try
        {
            var client = CreateGeoClient(10);
            var payload = JsonSerializer.Serialize(new { country = cleanCountry });
            var response = await client.PostAsync(
                "https://countriesnow.space/api/v0.1/countries/states",
                new StringContent(payload, Encoding.UTF8, "application/json"));

            if (!response.IsSuccessStatusCode) return Ok(new List<string>());

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            var list = new List<string>();
            if (doc.RootElement.TryGetProperty("data", out var dataObj) &&
                dataObj.TryGetProperty("states", out var statesArr) &&
                statesArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in statesArr.EnumerateArray())
                {
                    if (item.TryGetProperty("name", out var nameProp))
                    {
                        var n = Norm(nameProp.GetString());
                        if (!string.IsNullOrWhiteSpace(n)) list.Add(n);
                    }
                }
            }

            list = list.Distinct().OrderBy(x => x).ToList();
            if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
            return Ok(list);
        }
        catch
        {
            return Ok(new List<string>());
        }
    }

    // ── 4. Districts / Cities (Live LGD + VillageFinder + DB Cache) ────────────

    [HttpGet("cities")]
    public async Task<ActionResult<List<string>>> GetCities(
        [FromQuery] string country = "INDIA",
        [FromQuery] string state = "",
        CancellationToken ct = default)
    {
        var cleanCountry = Norm(string.IsNullOrWhiteSpace(country) ? "INDIA" : country);
        var cleanState = Norm(state);
        if (string.IsNullOrWhiteSpace(cleanState))
        {
            return Ok(new List<string>());
        }

        if (cleanCountry == "INDIA")
        {
            var parentKey = $"INDIA|{cleanState}";
            var dbDists = await _db.GeoDirectoryEntries
                .AsNoTracking()
                .Where(g => g.Level == "DISTRICT" && g.ParentKey == parentKey)
                .OrderBy(g => g.Name)
                .Select(g => g.Name)
                .ToListAsync(ct);

            if (dbDists.Count >= 5 || _cache.TryGetValue($"loc_dist_synced_{cleanState}", out bool _))
            {
                return Ok(dbDists);
            }

            var lgdTask = FetchLgdDistrictsAsync(cleanState);
            var vfTask = FetchVillageFinderDistrictsAsync(cleanState);
            await Task.WhenAll(lgdTask, vfTask);

            var merged = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
            foreach (var d in lgdTask.Result)
            {
                if (!merged.ContainsKey(d.Name)) merged[d.Name] = d.Code;
            }
            foreach (var d in vfTask.Result)
            {
                if (!merged.ContainsKey(d.Name)) merged[d.Name] = d.Code;
            }

            if (merged.Count > 0)
            {
                await PersistGeoEntriesAsync(_db,
                    merged.Select(kv => ("DISTRICT", parentKey, kv.Key, (string?)null, kv.Value, "LGD_API")),
                    ct);
                _cache.Set($"loc_dist_synced_{cleanState}", true, TimeSpan.FromDays(7));
                return Ok(merged.Keys.Concat(dbDists).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x).ToList());
            }

            var offlineFallback = IndiaGeoData.GetDistrictsForState(cleanState);
            return Ok(dbDists.Concat(offlineFallback).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x).ToList());
        }

        var cacheKey = $"loc_cities_{cleanCountry}_{cleanState}";
        if (_cache.TryGetValue(cacheKey, out List<string>? cached) && cached != null)
        {
            return Ok(cached);
        }

        try
        {
            var client = CreateGeoClient(10);
            var payload = JsonSerializer.Serialize(new { country = cleanCountry, state = cleanState });
            var response = await client.PostAsync(
                "https://countriesnow.space/api/v0.1/countries/state/cities",
                new StringContent(payload, Encoding.UTF8, "application/json"));

            if (!response.IsSuccessStatusCode) return Ok(new List<string>());

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            var list = new List<string>();
            if (doc.RootElement.TryGetProperty("data", out var dataArr) && dataArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in dataArr.EnumerateArray())
                {
                    var n = Norm(item.GetString());
                    if (!string.IsNullOrWhiteSpace(n)) list.Add(n);
                }
            }

            list = list.Distinct().OrderBy(x => x).ToList();
            if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
            return Ok(list);
        }
        catch
        {
            return Ok(new List<string>());
        }
    }

    // ── 5. Development Blocks / Prakhand (100% Live LGD + VillageFinder + India Post + DB) ──

    [HttpGet("blocks")]
    public async Task<ActionResult<List<BlockOptionDto>>> GetBlocks(
        [FromQuery] string district = "",
        [FromQuery] string state = "",
        CancellationToken ct = default)
    {
        var cleanDist = Norm(district);
        var cleanState = Norm(state);
        if (string.IsNullOrWhiteSpace(cleanDist))
        {
            return Ok(new List<BlockOptionDto>());
        }

        var exactParentKey = BuildBlockParentKey(cleanState, cleanDist);
        var anyParentKey = BuildBlockParentKey(null, cleanDist);
        var syncKey = $"loc_blocks_synced_{cleanState}_{cleanDist}";

        var dbBlocks = await _db.GeoDirectoryEntries
            .AsNoTracking()
            .Where(g => g.Level == "BLOCK" && (g.ParentKey == exactParentKey || g.ParentKey == anyParentKey ||
                (string.IsNullOrWhiteSpace(cleanState) && g.ParentKey.EndsWith("|" + cleanDist))))
            .ToListAsync(ct);

        if ((dbBlocks.Count >= 3 && _cache.TryGetValue(syncKey, out bool _)) || dbBlocks.Count >= 5)
        {
            var cachedOut = dbBlocks
                .GroupBy(b => b.Name, StringComparer.OrdinalIgnoreCase)
                .Select(g => new BlockOptionDto(
                    g.Key,
                    g.Select(x => x.PinCode).FirstOrDefault(p => !string.IsNullOrWhiteSpace(p)),
                    0))
                .OrderBy(b => b.Name)
                .ToList();
            return Ok(cachedOut);
        }

        // Run all live block sources in parallel
        var officesTask = FetchOfficesByDistrictAsync(cleanDist, cleanState);
        var lgdBlocksTask = FetchLgdBlocksByDistrictAsync(cleanDist, cleanState);
        var vfBlocksTask = FetchVillageFinderSubdistrictsAsync(cleanDist, cleanState);
        await Task.WhenAll(officesTask, lgdBlocksTask, vfBlocksTask);

        var blockMap = new Dictionary<string, (string? PinCode, string? LgdCode, int OfficeCount, string Source)>(StringComparer.OrdinalIgnoreCase);

        foreach (var g in officesTask.Result.Where(o => !string.IsNullOrWhiteSpace(o.Block)).GroupBy(o => Norm(o.Block)))
        {
            var primaryPin = g
                .Where(x => !string.IsNullOrWhiteSpace(x.PinCode))
                .GroupBy(x => x.PinCode!)
                .OrderByDescending(pg => pg.Count())
                .Select(pg => pg.Key)
                .FirstOrDefault();
            blockMap[g.Key] = (primaryPin, null, g.Count(), "INDIA_POST");
        }

        foreach (var b in lgdBlocksTask.Result)
        {
            if (blockMap.TryGetValue(b.Name, out var cur))
                blockMap[b.Name] = (cur.PinCode, cur.LgdCode ?? b.Code, cur.OfficeCount, cur.Source);
            else
                blockMap[b.Name] = (null, b.Code, 0, "LGD_API");
        }

        foreach (var b in vfBlocksTask.Result)
        {
            if (blockMap.TryGetValue(b.Name, out var cur))
                blockMap[b.Name] = (cur.PinCode, cur.LgdCode ?? b.Code, cur.OfficeCount, cur.Source);
            else
                blockMap[b.Name] = (null, b.Code, 0, "VILLAGE_FINDER");
        }

        foreach (var dbRow in dbBlocks)
        {
            if (!blockMap.TryGetValue(dbRow.Name, out var cur))
                blockMap[dbRow.Name] = (dbRow.PinCode, dbRow.LgdCode, 0, dbRow.Source ?? "DB");
            else if (string.IsNullOrWhiteSpace(cur.PinCode) && !string.IsNullOrWhiteSpace(dbRow.PinCode))
                blockMap[dbRow.Name] = (dbRow.PinCode, cur.LgdCode ?? dbRow.LgdCode, cur.OfficeCount, cur.Source);
        }

        if (blockMap.Count > 0)
        {
            await PersistGeoEntriesAsync(_db,
                blockMap.Select(kv => ("BLOCK", exactParentKey, kv.Key, kv.Value.PinCode, kv.Value.LgdCode, kv.Value.Source)),
                ct);
            _cache.Set(syncKey, true, TimeSpan.FromDays(7));
        }

        var result = blockMap
            .Select(kv => new BlockOptionDto(kv.Key, kv.Value.PinCode, kv.Value.OfficeCount))
            .OrderBy(b => b.Name)
            .ToList();

        return Ok(result);
    }

    // ── 6. Gram Panchayats (100% Live AllMap + OSM Overpass + IndiaPost Fallback + DB) ──

    [HttpGet("panchayats")]
    public async Task<ActionResult<List<string>>> GetPanchayats(
        [FromQuery] string district = "",
        [FromQuery] string block = "",
        [FromQuery] string state = "",
        CancellationToken ct = default)
    {
        var cleanDist = Norm(district);
        var cleanBlock = Norm(block);
        var cleanState = Norm(state);
        if (string.IsNullOrWhiteSpace(cleanDist) || string.IsNullOrWhiteSpace(cleanBlock))
        {
            return Ok(new List<string>());
        }

        var exactParentKey = BuildPanchayatParentKey(cleanState, cleanDist, cleanBlock);
        var anyParentKey = BuildPanchayatParentKey(null, cleanDist, cleanBlock);
        var suffixKey = $"|{cleanDist}|{cleanBlock}";
        var syncKey = $"loc_gp_synced_{cleanState}_{cleanDist}_{cleanBlock}";

        var dbPanchayats = await _db.GeoDirectoryEntries
            .AsNoTracking()
            .Where(g => g.Level == "PANCHAYAT" && (g.ParentKey == exactParentKey || g.ParentKey == anyParentKey || g.ParentKey.EndsWith(suffixKey)))
            .ToListAsync(ct);

        if ((dbPanchayats.Count >= 3 && _cache.TryGetValue(syncKey, out bool _)) || dbPanchayats.Count >= 6)
        {
            return Ok(dbPanchayats.Select(p => p.Name).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x).ToList());
        }

        // Fetch dynamically from AllMap LGD Panchayat table & OpenStreetMap Overpass in parallel
        var allMapTask = FetchAllMapBlockDataAsync(cleanBlock, cleanDist, cleanState);
        var osmGpTask = FetchOverpassPlacesAsync(cleanDist, cleanBlock, isPanchayatQuery: true);
        await Task.WhenAll(allMapTask, osmGpTask);

        var gpMap = new Dictionary<string, (string? LgdCode, string Source)>(StringComparer.OrdinalIgnoreCase);

        foreach (var gp in allMapTask.Result.Panchayats)
        {
            if (!gpMap.ContainsKey(gp.Name)) gpMap[gp.Name] = (gp.LgdCode, "ALLMAP");
        }
        foreach (var gp in osmGpTask.Result)
        {
            if (!gpMap.ContainsKey(gp)) gpMap[gp] = (null, "OVERPASS");
        }

        // Also cache any villages scraped from AllMap right away so Village dropdown is instant too!
        if (allMapTask.Result.Villages.Count > 0)
        {
            await PersistGeoEntriesAsync(_db,
                allMapTask.Result.Villages.Select(v => ("VILLAGE", exactParentKey, v.Name, (string?)null, v.LgdCode, "ALLMAP")),
                ct);
        }

        // Fallback if LGD GP portals had no rows (e.g. urban block / town): fetch India Post + VillageFinder subdistrict localities
        if (gpMap.Count == 0 && dbPanchayats.Count == 0)
        {
            var vfTask = FetchVillageFinderVillagesAsync(cleanDist, cleanBlock, cleanState);
            var poTask = FetchOfficesBySearchAsync(cleanBlock, cleanDist, cleanState);
            await Task.WhenAll(vfTask, poTask);

            foreach (var o in poTask.Result)
            {
                if (!string.IsNullOrWhiteSpace(o.Name)) gpMap[o.Name] = (null, "INDIA_POST");
            }
            if (gpMap.Count == 0)
            {
                foreach (var v in vfTask.Result)
                {
                    if (!gpMap.ContainsKey(v.Name)) gpMap[v.Name] = (v.LgdCode, "VILLAGE_FINDER");
                }
            }
        }

        foreach (var dbRow in dbPanchayats)
        {
            if (!gpMap.ContainsKey(dbRow.Name)) gpMap[dbRow.Name] = (dbRow.LgdCode, dbRow.Source ?? "DB");
        }

        if (gpMap.Count > 0)
        {
            await PersistGeoEntriesAsync(_db,
                gpMap.Select(kv => ("PANCHAYAT", exactParentKey, kv.Key, (string?)null, kv.Value.LgdCode, kv.Value.Source)),
                ct);
            _cache.Set(syncKey, true, TimeSpan.FromDays(7));
        }

        return Ok(gpMap.Keys.OrderBy(x => x).ToList());
    }

    // ── 7. Villages / Post Offices (100% Live VillageFinder + AllMap + OSM + Multi-PIN IndiaPost + DB) ──

    [HttpGet("block-offices")]
    public async Task<ActionResult<List<PostOfficeItemDto>>> GetBlockOffices(
        [FromQuery] string district = "",
        [FromQuery] string block = "",
        [FromQuery] string state = "",
        [FromQuery] string panchayat = "",
        CancellationToken ct = default)
    {
        var cleanDist = Norm(district);
        var cleanBlock = Norm(block);
        var cleanState = Norm(state);
        var cleanPanchayat = Norm(panchayat);

        if (string.IsNullOrWhiteSpace(cleanDist))
        {
            return Ok(new List<PostOfficeItemDto>());
        }

        if (string.IsNullOrWhiteSpace(cleanBlock))
        {
            var distOffices = await FetchOfficesByDistrictAsync(cleanDist, cleanState);
            return Ok(distOffices.OrderBy(o => o.Name).ToList());
        }

        var blockParentKey = BuildPanchayatParentKey(cleanState, cleanDist, cleanBlock);
        var anyBlockParentKey = BuildPanchayatParentKey(null, cleanDist, cleanBlock);
        var suffixKey = $"|{cleanDist}|{cleanBlock}";
        var syncKey = $"loc_vil_synced_{cleanState}_{cleanDist}_{cleanBlock}";

        var dbVillages = await _db.GeoDirectoryEntries
            .AsNoTracking()
            .Where(g => g.Level == "VILLAGE" &&
                (g.ParentKey == blockParentKey || g.ParentKey == anyBlockParentKey || g.ParentKey.EndsWith(suffixKey)))
            .ToListAsync(ct);

        var pinFromDb = await _db.GeoDirectoryEntries
            .AsNoTracking()
            .Where(g => g.Level == "BLOCK" && g.Name == cleanBlock && g.PinCode != null &&
                (g.ParentKey == BuildBlockParentKey(cleanState, cleanDist) || g.ParentKey.EndsWith("|" + cleanDist)))
            .Select(g => g.PinCode!)
            .Distinct()
            .ToListAsync(ct);

        var merged = new Dictionary<string, PostOfficeItemDto>(StringComparer.OrdinalIgnoreCase);

        if (_cache.TryGetValue(syncKey, out bool _) && dbVillages.Count >= 5)
        {
            foreach (var v in dbVillages)
            {
                merged[v.Name] = new PostOfficeItemDto(v.Name, v.Source == "USER" ? "Added" : "Village", null, cleanBlock, cleanDist, cleanState, v.PinCode ?? pinFromDb.FirstOrDefault());
            }
            return Ok(merged.Values.OrderBy(o => o.Name).ToList());
        }

        // Fetch dynamically across all live sources in parallel
        var vfTask = FetchVillageFinderVillagesAsync(cleanDist, cleanBlock, cleanState);
        var allMapTask = FetchAllMapBlockDataAsync(cleanBlock, cleanDist, cleanState);
        var osmTask = FetchOverpassPlacesAsync(cleanDist, cleanBlock, isPanchayatQuery: false);
        var poSearchTask = FetchOfficesBySearchAsync(cleanBlock, cleanDist, cleanState);
        var distOfficesTask = FetchOfficesByDistrictAsync(cleanDist, cleanState);

        await Task.WhenAll(vfTask, allMapTask, osmTask, poSearchTask, distOfficesTask);

        // Collect all discovered PIN codes for this block to query India Post branch offices thoroughly
        var discoveredPins = new HashSet<string>(pinFromDb, StringComparer.OrdinalIgnoreCase);
        foreach (var v in vfTask.Result)
        {
            if (!string.IsNullOrWhiteSpace(v.PinCode) && v.PinCode.Length == 6) discoveredPins.Add(v.PinCode);
        }
        foreach (var po in poSearchTask.Result)
        {
            if (!string.IsNullOrWhiteSpace(po.PinCode) && po.PinCode.Length == 6) discoveredPins.Add(po.PinCode);
        }
        foreach (var po in distOfficesTask.Result.Where(o => string.Equals(o.Block, cleanBlock, StringComparison.OrdinalIgnoreCase)))
        {
            if (!string.IsNullOrWhiteSpace(po.PinCode) && po.PinCode.Length == 6) discoveredPins.Add(po.PinCode);
        }

        var pinLookupTasks = discoveredPins.Take(5).Select(p => FetchPinCodeLookupAsync(p)).ToList();
        if (pinLookupTasks.Count > 0) await Task.WhenAll(pinLookupTasks);

        var primaryPin = discoveredPins.FirstOrDefault();

        // Merge: India Post offices first (best PinCode accuracy), then VillageFinder LGD villages, AllMap villages, OSM villages, DB
        foreach (var po in distOfficesTask.Result.Where(o => string.Equals(o.Block, cleanBlock, StringComparison.OrdinalIgnoreCase))
            .Concat(poSearchTask.Result)
            .Concat(pinLookupTasks.SelectMany(t => t.Result.PostOffices ?? new List<PostOfficeItemDto>())
                .Where(o => string.IsNullOrWhiteSpace(o.Block) || string.Equals(o.Block, cleanBlock, StringComparison.OrdinalIgnoreCase))))
        {
            if (!string.IsNullOrWhiteSpace(po.Name) && !merged.ContainsKey(po.Name))
                merged[po.Name] = po;
        }

        var toPersist = new List<(string Level, string ParentKey, string Name, string? PinCode, string? LgdCode, string Source)>();

        foreach (var v in vfTask.Result)
        {
            if (!merged.ContainsKey(v.Name))
                merged[v.Name] = new PostOfficeItemDto(v.Name, "LGD Village", null, cleanBlock, cleanDist, cleanState, v.PinCode ?? primaryPin);
            toPersist.Add(("VILLAGE", blockParentKey, v.Name, v.PinCode ?? primaryPin, v.LgdCode, "VILLAGE_FINDER"));
        }

        foreach (var v in allMapTask.Result.Villages)
        {
            if (!merged.ContainsKey(v.Name))
                merged[v.Name] = new PostOfficeItemDto(v.Name, "Village", null, cleanBlock, cleanDist, cleanState, primaryPin);
            toPersist.Add(("VILLAGE", blockParentKey, v.Name, primaryPin, v.LgdCode, "ALLMAP"));
        }

        foreach (var vName in osmTask.Result)
        {
            if (!merged.ContainsKey(vName))
                merged[vName] = new PostOfficeItemDto(vName, "Village", null, cleanBlock, cleanDist, cleanState, primaryPin);
            toPersist.Add(("VILLAGE", blockParentKey, vName, primaryPin, null, "OVERPASS"));
        }

        foreach (var kv in merged.Values)
        {
            toPersist.Add(("VILLAGE", blockParentKey, kv.Name, kv.PinCode ?? primaryPin, null, "INDIA_POST"));
        }

        // Include Gram Panchayats (either from DB or AllMap) so every Panchayat HQ village is also selectable
        var gpNames = allMapTask.Result.Panchayats.Select(p => p.Name).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        foreach (var pName in gpNames)
        {
            if (!merged.ContainsKey(pName))
                merged[pName] = new PostOfficeItemDto(pName, "Village / Panchayat", null, cleanBlock, cleanDist, cleanState, primaryPin);
        }

        foreach (var dbV in dbVillages)
        {
            if (!merged.ContainsKey(dbV.Name))
                merged[dbV.Name] = new PostOfficeItemDto(dbV.Name, "Village", null, cleanBlock, cleanDist, cleanState, dbV.PinCode ?? primaryPin);
        }

        if (toPersist.Count > 0)
        {
            await PersistGeoEntriesAsync(_db, toPersist, ct);
            _cache.Set(syncKey, true, TimeSpan.FromDays(7));
        }

        var list = merged.Values.OrderBy(o => o.Name).ToList();
        if (!string.IsNullOrWhiteSpace(cleanPanchayat))
        {
            // Keep selected Panchayat village name at top for fast selection without hiding other block villages
            list = list
                .OrderByDescending(o => string.Equals(o.Name, cleanPanchayat, StringComparison.OrdinalIgnoreCase))
                .ThenBy(o => o.Name)
                .ToList();
        }

        return Ok(list);
    }

    // ── 8. Self-Learning Endpoint (+ Internal Persistence Helper) ──────────────

    [HttpPost("learn")]
    public async Task<ActionResult> LearnLocation([FromBody] LearnLocationDto dto, CancellationToken ct = default)
    {
        await LearnAddressHierarchyAsync(
            _db,
            dto.Country,
            dto.State,
            dto.District,
            dto.Block,
            dto.Panchayat,
            dto.CityOrVillage,
            dto.PinCode,
            "USER",
            ct);
        return Ok(new { saved = true });
    }

    public static async Task LearnAddressHierarchyAsync(
        IIMSERPDbContext db,
        string? country,
        string? state,
        string? district,
        string? block,
        string? panchayat,
        string? cityOrVillage,
        string? pinCode,
        string source = "USER",
        CancellationToken ct = default)
    {
        var c = Norm(string.IsNullOrWhiteSpace(country) ? "INDIA" : country);
        if (c != "INDIA") return;

        var st = Norm(state);
        var dist = Norm(district);
        var blk = Norm(block);
        var pan = Norm(panchayat);
        var vil = Norm(cityOrVillage);
        var pin = string.IsNullOrWhiteSpace(pinCode) ? null : new string(pinCode.Where(char.IsDigit).ToArray());
        if (pin?.Length != 6) pin = null;

        var entries = new List<(string Level, string ParentKey, string Name, string? PinCode, string? LgdCode, string Source)>();
        if (!string.IsNullOrWhiteSpace(st))
            entries.Add(("STATE", "INDIA", st, null, null, source));
        if (!string.IsNullOrWhiteSpace(st) && !string.IsNullOrWhiteSpace(dist))
            entries.Add(("DISTRICT", $"INDIA|{st}", dist, null, null, source));
        if (!string.IsNullOrWhiteSpace(dist) && !string.IsNullOrWhiteSpace(blk))
            entries.Add(("BLOCK", BuildBlockParentKey(st, dist), blk, pin, null, source));
        if (!string.IsNullOrWhiteSpace(dist) && !string.IsNullOrWhiteSpace(blk) && !string.IsNullOrWhiteSpace(pan))
            entries.Add(("PANCHAYAT", BuildPanchayatParentKey(st, dist, blk), pan, null, null, source));
        if (!string.IsNullOrWhiteSpace(dist) && !string.IsNullOrWhiteSpace(blk) && !string.IsNullOrWhiteSpace(vil))
            entries.Add(("VILLAGE", BuildPanchayatParentKey(st, dist, blk), vil, pin, null, source));

        if (entries.Count > 0)
        {
            await PersistGeoEntriesAsync(db, entries, ct);
        }
    }

    private static async Task PersistGeoEntriesAsync(
        IIMSERPDbContext db,
        IEnumerable<(string Level, string ParentKey, string Name, string? PinCode, string? LgdCode, string Source)> items,
        CancellationToken ct)
    {
        var distinct = items
            .Where(i => !string.IsNullOrWhiteSpace(i.Name) && !string.IsNullOrWhiteSpace(i.ParentKey))
            .Select(i => (
                i.Level,
                ParentKey: i.ParentKey.Length > 300 ? i.ParentKey[..300] : i.ParentKey,
                Name: Norm(i.Name).Length > 200 ? Norm(i.Name)[..200] : Norm(i.Name),
                i.PinCode,
                i.LgdCode,
                i.Source))
            .GroupBy(i => $"{i.Level}||{i.ParentKey}||{i.Name}", StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .ToList();

        if (distinct.Count == 0) return;

        try
        {
            var levels = distinct.Select(d => d.Level).Distinct().ToList();
            var parents = distinct.Select(d => d.ParentKey).Distinct().ToList();

            var existingRows = await db.GeoDirectoryEntries
                .Where(g => levels.Contains(g.Level) && parents.Contains(g.ParentKey))
                .ToListAsync(ct);

            var existingMap = existingRows.ToDictionary(
                g => $"{g.Level}||{g.ParentKey}||{g.Name}",
                StringComparer.OrdinalIgnoreCase);

            bool changed = false;
            foreach (var item in distinct)
            {
                var key = $"{item.Level}||{item.ParentKey}||{item.Name}";
                if (existingMap.TryGetValue(key, out var existing))
                {
                    if (string.IsNullOrWhiteSpace(existing.PinCode) && !string.IsNullOrWhiteSpace(item.PinCode))
                    {
                        existing.PinCode = item.PinCode;
                        changed = true;
                    }
                    if (string.IsNullOrWhiteSpace(existing.LgdCode) && !string.IsNullOrWhiteSpace(item.LgdCode))
                    {
                        existing.LgdCode = item.LgdCode;
                        changed = true;
                    }
                }
                else
                {
                    db.GeoDirectoryEntries.Add(new GeoDirectoryEntry
                    {
                        Id = Guid.NewGuid(),
                        Level = item.Level,
                        ParentKey = item.ParentKey,
                        Name = item.Name,
                        PinCode = item.PinCode,
                        LgdCode = item.LgdCode,
                        Source = item.Source,
                        CreatedAt = DateTime.UtcNow
                    });
                    changed = true;
                }
            }

            if (changed)
            {
                await db.SaveChangesAsync(ct);
            }
        }
        catch
        {
            // Ignore transient race conditions on unique index across concurrent requests
        }
    }

    // ── Live External Geo Fetchers ───────────────────────────────────────────

    private async Task<List<(string Name, string Code)>> FetchLgdStatesAsync()
    {
        const string cacheKey = "loc_lgd_states_v1";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string Code)>? cached) && cached != null)
            return cached;

        var list = new List<(string Name, string Code)>();
        try
        {
            var client = CreateGeoClient(8);
            var resp = await client.GetAsync("https://india-lgd-index-api.vercel.app/v1/states");
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);
                if (TryExtractDataArray(doc.RootElement, out var arr))
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var name = Norm(TryGetStringProp(el, "stateName", "state_name", "name"));
                        var code = TryGetCodeProp(el, "stateCode", "state_code", "code") ?? "";
                        if (!string.IsNullOrWhiteSpace(name))
                            list.Add((name, code));
                    }
                }
            }
        }
        catch { }

        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(14));
        return list;
    }

    private async Task<List<(string Name, string Code)>> FetchLgdDistrictsAsync(string stateName)
    {
        var cleanState = Norm(stateName);
        var cacheKey = $"loc_lgd_dists_{cleanState}";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string Code)>? cached) && cached != null)
            return cached;

        var list = new List<(string Name, string Code)>();
        try
        {
            var states = await FetchLgdStatesAsync();
            var matchedState = states.FirstOrDefault(s => NameMatches(s.Name, cleanState));
            var url = !string.IsNullOrWhiteSpace(matchedState.Code)
                ? $"https://india-lgd-index-api.vercel.app/v1/districts?state={Uri.EscapeDataString(matchedState.Code)}"
                : "https://india-lgd-index-api.vercel.app/v1/districts";

            var client = CreateGeoClient(8);
            var resp = await client.GetAsync(url);
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);
                if (TryExtractDataArray(doc.RootElement, out var arr))
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var name = StripBracketAlias(TryGetStringProp(el, "districtName", "district_name", "name"));
                        var code = TryGetCodeProp(el, "districtCode", "district_code", "code") ?? "";
                        if (!string.IsNullOrWhiteSpace(name))
                            list.Add((name, code));
                    }
                }
            }
        }
        catch { }

        list = list.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList();
        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(14));
        return list;
    }

    private async Task<List<(string Name, string Code)>> FetchLgdBlocksByDistrictAsync(string district, string? state)
    {
        var cleanDist = Norm(district);
        var cleanState = Norm(state);
        var cacheKey = $"loc_lgd_blocks_{cleanState}_{cleanDist}";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string Code)>? cached) && cached != null)
            return cached;

        var result = new List<(string Name, string Code)>();
        try
        {
            var districts = !string.IsNullOrWhiteSpace(cleanState)
                ? await FetchLgdDistrictsAsync(cleanState)
                : new List<(string Name, string Code)>();

            if (districts.Count == 0)
            {
                districts = await FetchAllLgdDistrictsAsync();
            }

            var matched = districts.FirstOrDefault(d => NameMatches(d.Name, cleanDist));
            if (!string.IsNullOrWhiteSpace(matched.Code))
            {
                var client = CreateGeoClient(8);
                var bResp = await client.GetAsync($"https://india-lgd-index-api.vercel.app/v1/blocks?district={Uri.EscapeDataString(matched.Code)}");
                if (bResp.IsSuccessStatusCode)
                {
                    var bJson = await bResp.Content.ReadAsStringAsync();
                    using var bDoc = JsonDocument.Parse(bJson);
                    if (TryExtractDataArray(bDoc.RootElement, out var bArr))
                    {
                        foreach (var el in bArr.EnumerateArray())
                        {
                            var name = StripBracketAlias(TryGetStringProp(el, "blockName", "block_name", "name"));
                            var code = TryGetCodeProp(el, "blockCode", "block_code", "code") ?? "";
                            if (!string.IsNullOrWhiteSpace(name))
                                result.Add((name, code));
                        }
                    }
                }
            }
        }
        catch { }

        result = result.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList();
        if (result.Count > 0) _cache.Set(cacheKey, result, TimeSpan.FromDays(7));
        return result;
    }

    private async Task<List<(string Name, string Code)>> FetchAllLgdDistrictsAsync()
    {
        const string cacheKey = "loc_lgd_all_districts_list";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string Code)>? cached) && cached != null)
            return cached;

        var list = new List<(string Name, string Code)>();
        try
        {
            var client = CreateGeoClient(8);
            var dResp = await client.GetAsync("https://india-lgd-index-api.vercel.app/v1/districts");
            if (dResp.IsSuccessStatusCode)
            {
                var dJson = await dResp.Content.ReadAsStringAsync();
                using var dDoc = JsonDocument.Parse(dJson);
                if (TryExtractDataArray(dDoc.RootElement, out var arr))
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var name = StripBracketAlias(TryGetStringProp(el, "districtName", "district_name", "name"));
                        var code = TryGetCodeProp(el, "districtCode", "district_code", "code") ?? "";
                        if (!string.IsNullOrWhiteSpace(name))
                            list.Add((name, code));
                    }
                }
            }
        }
        catch { }

        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(14));
        return list;
    }

    private async Task<Dictionary<string, string>> FetchVillageFinderStateSlugsAsync()
    {
        const string cacheKey = "loc_vf_index";
        if (_cache.TryGetValue(cacheKey, out Dictionary<string, string>? cached) && cached != null)
            return cached;

        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            var client = CreateGeoClient(8);
            var resp = await client.GetAsync("https://mchittineni.github.io/india-village-finder/api/v1/index.json");
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);
                JsonElement arr = default;
                if (doc.RootElement.TryGetProperty("states", out var stProp) && stProp.ValueKind == JsonValueKind.Array)
                    arr = stProp;
                else if (TryExtractDataArray(doc.RootElement, out var dArr))
                    arr = dArr;

                if (arr.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var name = Norm(TryGetStringProp(el, "state_name", "stateName", "name"));
                        var slug = TryGetStringProp(el, "slug", "file", "id");
                        if (!string.IsNullOrWhiteSpace(name) && !string.IsNullOrWhiteSpace(slug))
                            map[name] = slug.Replace(".json", "", StringComparison.OrdinalIgnoreCase);
                    }
                }
            }
        }
        catch { }

        if (map.Count > 0) _cache.Set(cacheKey, map, TimeSpan.FromDays(14));
        return map;
    }

    private async Task<List<(string Name, string Code)>> FetchVillageFinderDistrictsAsync(string stateName)
    {
        var cleanState = Norm(stateName);
        if (string.IsNullOrWhiteSpace(cleanState)) return new List<(string, string)>();
        var cacheKey = $"loc_vf_dists_{cleanState}";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string Code)>? cached) && cached != null)
            return cached;

        var list = new List<(string Name, string Code)>();
        try
        {
            var slugs = await FetchVillageFinderStateSlugsAsync();
            var slug = slugs.FirstOrDefault(kv => NameMatches(kv.Key, cleanState)).Value
                ?? Regex.Replace(cleanState.ToLowerInvariant(), @"[^a-z0-9]+", "_").Trim('_');

            var client = CreateGeoClient(8);
            var resp = await client.GetAsync($"https://mchittineni.github.io/india-village-finder/api/v1/states/{Uri.EscapeDataString(slug)}.json");
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);
                if (TryExtractArrayProp(doc.RootElement, out var arr, "districts", "data"))
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var name = StripBracketAlias(TryGetStringProp(el, "district_name", "districtName", "name"));
                        var code = TryGetCodeProp(el, "district_code", "districtCode", "code") ?? "";
                        if (!string.IsNullOrWhiteSpace(name)) list.Add((name, code));
                    }
                }
            }
        }
        catch { }

        list = list.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList();
        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(14));
        return list;
    }

    private async Task<List<(string Name, string Code)>> FetchVillageFinderSubdistrictsAsync(string district, string state)
    {
        var cleanDist = Norm(district);
        var cleanState = Norm(state);
        if (string.IsNullOrWhiteSpace(cleanDist) || string.IsNullOrWhiteSpace(cleanState))
            return new List<(string, string)>();

        var cacheKey = $"loc_vf_subdists_{cleanState}_{cleanDist}";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string Code)>? cached) && cached != null)
            return cached;

        var list = new List<(string Name, string Code)>();
        try
        {
            var dists = await FetchVillageFinderDistrictsAsync(cleanState);
            var matched = dists.FirstOrDefault(d => NameMatches(d.Name, cleanDist));
            if (!string.IsNullOrWhiteSpace(matched.Code))
            {
                var client = CreateGeoClient(8);
                var resp = await client.GetAsync($"https://mchittineni.github.io/india-village-finder/api/v1/districts/{Uri.EscapeDataString(matched.Code)}.json");
                if (resp.IsSuccessStatusCode)
                {
                    var json = await resp.Content.ReadAsStringAsync();
                    using var doc = JsonDocument.Parse(json);
                    if (TryExtractArrayProp(doc.RootElement, out var arr, "subdistricts", "sub_districts", "blocks", "data"))
                    {
                        foreach (var el in arr.EnumerateArray())
                        {
                            var name = StripBracketAlias(TryGetStringProp(el, "subdistrict_name", "subdistrictName", "block_name", "name"));
                            var code = TryGetCodeProp(el, "subdistrict_code", "subdistrictCode", "code") ?? "";
                            if (!string.IsNullOrWhiteSpace(name)) list.Add((name, code));
                        }
                    }
                }
            }
        }
        catch { }

        list = list.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList();
        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(14));
        return list;
    }

    private async Task<List<(string Name, string? PinCode, string? LgdCode)>> FetchVillageFinderVillagesAsync(
        string district, string block, string state)
    {
        var cleanDist = Norm(district);
        var cleanBlock = Norm(block);
        var cleanState = Norm(state);
        var cacheKey = $"loc_vf_villages_{cleanState}_{cleanDist}_{cleanBlock}";
        if (_cache.TryGetValue(cacheKey, out List<(string Name, string? PinCode, string? LgdCode)>? cached) && cached != null)
            return cached;

        var list = new List<(string Name, string? PinCode, string? LgdCode)>();
        try
        {
            var subdistricts = await FetchVillageFinderSubdistrictsAsync(cleanDist, cleanState);
            var matched = subdistricts.FirstOrDefault(sd => NameMatches(sd.Name, cleanBlock));
            if (!string.IsNullOrWhiteSpace(matched.Code))
            {
                var client = CreateGeoClient(10);
                var resp = await client.GetAsync($"https://mchittineni.github.io/india-village-finder/api/v1/subdistricts/{Uri.EscapeDataString(matched.Code)}.json");
                if (resp.IsSuccessStatusCode)
                {
                    var json = await resp.Content.ReadAsStringAsync();
                    using var doc = JsonDocument.Parse(json);
                    if (TryExtractArrayProp(doc.RootElement, out var arr, "villages", "data"))
                    {
                        foreach (var el in arr.EnumerateArray())
                        {
                            var name = StripBracketAlias(TryGetStringProp(el, "village_name", "villageName", "name"));
                            var pin = TryGetCodeProp(el, "pincode", "pin_code", "pinCode");
                            var lgd = TryGetCodeProp(el, "village_code", "lgd_code", "code");
                            if (pin != null)
                            {
                                pin = new string(pin.Where(char.IsDigit).ToArray());
                                if (pin.Length != 6) pin = null;
                            }
                            if (!string.IsNullOrWhiteSpace(name))
                                list.Add((name, pin, lgd));
                        }
                    }
                }
            }
        }
        catch { }

        list = list.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList();
        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
        return list;
    }

    private sealed record AllMapResult(
        List<(string Name, string? LgdCode)> Panchayats,
        List<(string Name, string? LgdCode)> Villages);

    private async Task<AllMapResult> FetchAllMapBlockDataAsync(string block, string district, string state)
    {
        var cleanBlock = Norm(block);
        var cleanDist = Norm(district);
        var cleanState = Norm(state);
        var cacheKey = $"loc_allmap_{cleanState}_{cleanDist}_{cleanBlock}";
        if (_cache.TryGetValue(cacheKey, out AllMapResult? cached) && cached != null)
            return cached;

        var empty = new AllMapResult(new(), new());
        try
        {
            var blockSlug = Regex.Replace(cleanBlock.ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
            var distSlug = Regex.Replace(cleanDist.ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
            if (string.IsNullOrWhiteSpace(blockSlug)) return empty;

            var candidateUrls = new[]
            {
                $"https://allmap.in/{blockSlug}-block-panchayats-and-villages-list/",
                $"https://allmap.in/{blockSlug}-{distSlug}-block-panchayats-and-villages-list/"
            };

            var client = CreateGeoClient(8);
            string? matchedHtml = null;
            foreach (var url in candidateUrls)
            {
                try
                {
                    var resp = await client.GetAsync(url);
                    if (!resp.IsSuccessStatusCode) continue;
                    var html = await resp.Content.ReadAsStringAsync();
                    var plainText = Regex.Replace(WebUtility.HtmlDecode(html), @"<[^>]+>", " ");
                    bool distMatch = plainText.Contains(cleanDist, StringComparison.OrdinalIgnoreCase)
                        || (cleanDist == "SARAN" && plainText.Contains("CHHAPRA", StringComparison.OrdinalIgnoreCase))
                        || (cleanDist == "EAST CHAMPARAN" && plainText.Contains("MOTIHARI", StringComparison.OrdinalIgnoreCase))
                        || (cleanDist == "WEST CHAMPARAN" && plainText.Contains("BETTIAH", StringComparison.OrdinalIgnoreCase));
                    if (distMatch)
                    {
                        matchedHtml = html;
                        break;
                    }
                }
                catch { }
            }

            if (string.IsNullOrWhiteSpace(matchedHtml))
            {
                _cache.Set(cacheKey, empty, TimeSpan.FromHours(12));
                return empty;
            }

            var panchayats = new List<(string Name, string? LgdCode)>();
            var villages = new List<(string Name, string? LgdCode)>();

            var tableMatches = Regex.Matches(matchedHtml, @"<table\b[^>]*>(.*?)</table>", RegexOptions.IgnoreCase | RegexOptions.Singleline);
            foreach (Match tm in tableMatches)
            {
                var tableHtml = tm.Value;
                var tableText = Regex.Replace(WebUtility.HtmlDecode(tableHtml), @"<[^>]+>", " ");
                bool isPanchayatTable = tableText.Contains("LGD CODE", StringComparison.OrdinalIgnoreCase)
                    || tableText.Contains("पंचायत", StringComparison.OrdinalIgnoreCase)
                    || tableText.Contains("Panchayat", StringComparison.OrdinalIgnoreCase);
                bool isVillageTable = !isPanchayatTable && (
                    tableText.Contains("Village", StringComparison.OrdinalIgnoreCase)
                    || tableText.Contains("गांव", StringComparison.OrdinalIgnoreCase)
                    || tableText.Contains("गाँव", StringComparison.OrdinalIgnoreCase));

                if (!isPanchayatTable && !isVillageTable) continue;

                var rowMatches = Regex.Matches(tableHtml, @"<tr\b[^>]*>(.*?)</tr>", RegexOptions.IgnoreCase | RegexOptions.Singleline);
                foreach (Match rm in rowMatches)
                {
                    var cellMatches = Regex.Matches(rm.Value, @"<td\b[^>]*>(.*?)</td>", RegexOptions.IgnoreCase | RegexOptions.Singleline);
                    if (cellMatches.Count < 2) continue;

                    var rawName = Regex.Replace(WebUtility.HtmlDecode(cellMatches[1].Groups[1].Value), @"<[^>]+>", " ").Trim();
                    var cleanName = CleanAllMapEntityName(rawName);
                    if (string.IsNullOrWhiteSpace(cleanName)) continue;

                    string? lgd = null;
                    var lastCellText = Regex.Replace(WebUtility.HtmlDecode(cellMatches[^1].Groups[1].Value), @"<[^>]+>", " ").Trim();
                    if (Regex.IsMatch(lastCellText, @"^\d{4,8}$"))
                        lgd = lastCellText;

                    if (isPanchayatTable)
                        panchayats.Add((cleanName, lgd));
                    else
                        villages.Add((cleanName, lgd));
                }
            }

            var res = new AllMapResult(
                panchayats.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList(),
                villages.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).OrderBy(x => x.Name).ToList());

            if (res.Panchayats.Count > 0 || res.Villages.Count > 0)
            {
                _cache.Set(cacheKey, res, TimeSpan.FromDays(7));
            }
            return res;
        }
        catch
        {
            return empty;
        }
    }

    private static string? CleanAllMapEntityName(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var stripped = Regex.Replace(raw, @"\([^)]*\)", " ");
        stripped = Norm(stripped);
        if (string.IsNullOrWhiteSpace(stripped) || stripped.Length < 2) return null;
        if (stripped is "PANCHAYAT NAME" or "VILLAGE NAME" or "NAME" or "LGD CODE" or "SR NO") return null;
        return Regex.IsMatch(stripped, @"[A-Z]") ? stripped : null;
    }

    private async Task<List<string>> FetchOverpassPlacesAsync(string district, string block, bool isPanchayatQuery)
    {
        var cleanDist = Norm(district);
        var cleanBlock = Norm(block);
        var cacheKey = $"loc_osm_{(isPanchayatQuery ? "gp" : "vil")}_{cleanDist}_{cleanBlock}";
        if (_cache.TryGetValue(cacheKey, out List<string>? cached) && cached != null)
            return cached;

        var list = new List<string>();
        try
        {
            var escBlock = EscapeOverpassRegex(block.Trim());
            var escDist = EscapeOverpassRegex(district.Trim());
            var query = isPanchayatQuery
                ? $@"[out:json][timeout:6];
area[""name""~""^{escDist}"",i][""admin_level""=""5""]->.dist;
area(area.dist)[""name""~""^{escBlock}"",i][""admin_level""~""6|7|8""]->.blk;
(
  nwr(area.blk)[""boundary""=""administrative""][""admin_level""=""9""];
  nwr(area.blk)[""designation""~""panchayat"",i];
);
out tags;"
                : $@"[out:json][timeout:6];
area[""name""~""^{escDist}"",i][""admin_level""=""5""]->.dist;
area(area.dist)[""name""~""^{escBlock}"",i][""admin_level""~""6|7|8""]->.blk;
node(area.blk)[""place""~""^(village|hamlet|town)$""];
out tags;";

            var client = CreateGeoClient(7);
            var content = new FormUrlEncodedContent(new[] { new KeyValuePair<string, string>("data", query) });
            var resp = await client.PostAsync("https://overpass-api.de/api/interpreter", content);
            if (resp.IsSuccessStatusCode)
            {
                var json = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);
                if (doc.RootElement.TryGetProperty("elements", out var elems) && elems.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in elems.EnumerateArray())
                    {
                        if (el.TryGetProperty("tags", out var tags) && tags.TryGetProperty("name", out var nProp))
                        {
                            var name = Norm(nProp.GetString());
                            if (!string.IsNullOrWhiteSpace(name) && !string.Equals(name, cleanBlock, StringComparison.OrdinalIgnoreCase))
                                list.Add(name);
                        }
                    }
                }
            }
        }
        catch { }

        list = list.Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x).ToList();
        if (list.Count > 0) _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
        return list;
    }

    private async Task<PinCodeLookupDto> FetchPinCodeLookupAsync(string cleanPin)
    {
        var cacheKey = $"loc_pin_{cleanPin}";
        if (_cache.TryGetValue(cacheKey, out PinCodeLookupDto? cached) && cached != null)
        {
            return cached;
        }

        try
        {
            var client = CreateGeoClient(10);
            var response = await client.GetAsync($"https://api.postalpincode.in/pincode/{cleanPin}");
            if (!response.IsSuccessStatusCode)
            {
                return new PinCodeLookupDto(false, cleanPin, null, null, null, null, new List<PostOfficeItemDto>());
            }

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0)
            {
                return new PinCodeLookupDto(false, cleanPin, null, null, null, null, new List<PostOfficeItemDto>());
            }

            var first = doc.RootElement[0];
            var status = first.TryGetProperty("Status", out var stProp) ? stProp.GetString() : null;
            if (!string.Equals(status, "Success", StringComparison.OrdinalIgnoreCase) ||
                !first.TryGetProperty("PostOffice", out var poArr) ||
                poArr.ValueKind != JsonValueKind.Array ||
                poArr.GetArrayLength() == 0)
            {
                return new PinCodeLookupDto(false, cleanPin, null, null, null, null, new List<PostOfficeItemDto>());
            }

            var offices = new List<PostOfficeItemDto>();
            string? country = null;
            string? state = null;
            string? district = null;
            string? block = null;

            foreach (var po in poArr.EnumerateArray())
            {
                var name = po.TryGetProperty("Name", out var n) ? Norm(n.GetString()) : null;
                if (string.IsNullOrWhiteSpace(name)) continue;

                var branchType = po.TryGetProperty("BranchType", out var bt) ? bt.GetString()?.Trim() : null;
                var deliveryStatus = po.TryGetProperty("DeliveryStatus", out var ds) ? ds.GetString()?.Trim() : null;
                var poBlock = po.TryGetProperty("Block", out var bl) ? Norm(bl.GetString()) : null;
                var poDist = po.TryGetProperty("District", out var dt) ? Norm(dt.GetString()) : null;
                var poState = po.TryGetProperty("State", out var st) ? Norm(st.GetString()) : null;
                var poCountry = po.TryGetProperty("Country", out var cn) ? Norm(cn.GetString()) : null;

                if (poBlock is "NA" or "N/A" or "") poBlock = null;

                country ??= poCountry;
                state ??= poState;
                district ??= poDist;
                block ??= poBlock;

                offices.Add(new PostOfficeItemDto(name, branchType, deliveryStatus, poBlock, poDist, poState, cleanPin));
            }

            var result = new PinCodeLookupDto(
                offices.Count > 0,
                cleanPin,
                country ?? "INDIA",
                state,
                district,
                block,
                offices
            );

            if (result.Found)
            {
                _cache.Set(cacheKey, result, TimeSpan.FromHours(24));
            }

            return result;
        }
        catch
        {
            return new PinCodeLookupDto(false, cleanPin, null, null, null, null, new List<PostOfficeItemDto>());
        }
    }

    private async Task<List<PostOfficeItemDto>> FetchOfficesBySearchAsync(string query, string district, string? state)
    {
        var cleanQuery = Norm(query);
        var cleanDist = Norm(district);
        var cleanState = Norm(state);
        var cacheKey = $"loc_search_offices_{cleanState}_{cleanDist}_{cleanQuery}";
        if (_cache.TryGetValue(cacheKey, out List<PostOfficeItemDto>? cached) && cached != null)
        {
            return cached;
        }

        var offices = new List<PostOfficeItemDto>();
        try
        {
            var client = CreateGeoClient(10);
            var response = await client.GetAsync($"https://api.postalpincode.in/postoffice/{Uri.EscapeDataString(query.Trim())}");
            if (!response.IsSuccessStatusCode) return offices;

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0) return offices;

            var first = doc.RootElement[0];
            var status = first.TryGetProperty("Status", out var stProp) ? stProp.GetString() : null;
            if (!string.Equals(status, "Success", StringComparison.OrdinalIgnoreCase) ||
                !first.TryGetProperty("PostOffice", out var poArr) ||
                poArr.ValueKind != JsonValueKind.Array) return offices;

            foreach (var po in poArr.EnumerateArray())
            {
                var name = po.TryGetProperty("Name", out var n) ? Norm(n.GetString()) : null;
                if (string.IsNullOrWhiteSpace(name)) continue;

                var poDist = po.TryGetProperty("District", out var dt) ? Norm(dt.GetString()) : null;
                var poState = po.TryGetProperty("State", out var st) ? Norm(st.GetString()) : null;
                var poBlock = po.TryGetProperty("Block", out var bl) ? Norm(bl.GetString()) : null;
                var poPin = po.TryGetProperty("Pincode", out var pc) ? pc.GetString()?.Trim() : null;
                var branchType = po.TryGetProperty("BranchType", out var bt) ? bt.GetString()?.Trim() : null;
                var deliveryStatus = po.TryGetProperty("DeliveryStatus", out var ds) ? ds.GetString()?.Trim() : null;

                if (poBlock is "NA" or "N/A" or "") poBlock = null;
                if (!string.IsNullOrWhiteSpace(poBlock) && !string.Equals(poBlock, cleanQuery, StringComparison.OrdinalIgnoreCase))
                    continue;
                if (!string.IsNullOrWhiteSpace(poDist) && !NameMatches(poDist, cleanDist))
                    continue;
                if (!string.IsNullOrWhiteSpace(cleanState) && !string.IsNullOrWhiteSpace(poState) && !NameMatches(poState, cleanState))
                    continue;

                offices.Add(new PostOfficeItemDto(name, branchType, deliveryStatus, poBlock ?? cleanQuery, poDist, poState, poPin));
            }

            if (offices.Count > 0) _cache.Set(cacheKey, offices, TimeSpan.FromDays(7));
        }
        catch { }

        return offices;
    }

    private async Task<List<PostOfficeItemDto>> FetchOfficesByDistrictAsync(string district, string? state)
    {
        var cleanDist = Norm(district);
        var cleanState = Norm(state);
        var cacheKey = $"loc_dist_offices_{cleanState}_{cleanDist}";
        if (_cache.TryGetValue(cacheKey, out List<PostOfficeItemDto>? cached) && cached != null)
        {
            return cached;
        }

        var offices = new List<PostOfficeItemDto>();
        try
        {
            var client = CreateGeoClient(12);
            var response = await client.GetAsync($"https://api.postalpincode.in/postoffice/{Uri.EscapeDataString(district.Trim())}");
            if (!response.IsSuccessStatusCode) return offices;

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0) return offices;

            var first = doc.RootElement[0];
            var status = first.TryGetProperty("Status", out var stProp) ? stProp.GetString() : null;
            if (!string.Equals(status, "Success", StringComparison.OrdinalIgnoreCase) ||
                !first.TryGetProperty("PostOffice", out var poArr) ||
                poArr.ValueKind != JsonValueKind.Array)
            {
                return offices;
            }

            foreach (var po in poArr.EnumerateArray())
            {
                var name = po.TryGetProperty("Name", out var n) ? Norm(n.GetString()) : null;
                if (string.IsNullOrWhiteSpace(name)) continue;

                var poDist = po.TryGetProperty("District", out var dt) ? Norm(dt.GetString()) : null;
                var poState = po.TryGetProperty("State", out var st) ? Norm(st.GetString()) : null;
                var poBlock = po.TryGetProperty("Block", out var bl) ? Norm(bl.GetString()) : null;
                var poPin = po.TryGetProperty("Pincode", out var pc) ? pc.GetString()?.Trim() : null;
                var branchType = po.TryGetProperty("BranchType", out var bt) ? bt.GetString()?.Trim() : null;
                var deliveryStatus = po.TryGetProperty("DeliveryStatus", out var ds) ? ds.GetString()?.Trim() : null;

                if (poBlock is "NA" or "N/A" or "") poBlock = null;
                if (!string.IsNullOrWhiteSpace(poDist) && !NameMatches(poDist, cleanDist))
                    continue;
                if (!string.IsNullOrWhiteSpace(cleanState) && !string.IsNullOrWhiteSpace(poState) && !NameMatches(poState, cleanState))
                    continue;

                offices.Add(new PostOfficeItemDto(name, branchType, deliveryStatus, poBlock ?? cleanDist, poDist, poState, poPin));
            }

            offices = offices
                .GroupBy(o => $"{o.Name}|{o.Block}|{o.PinCode}")
                .Select(g => g.First())
                .ToList();

            if (offices.Count > 0)
            {
                _cache.Set(cacheKey, offices, TimeSpan.FromDays(7));
            }
        }
        catch { }

        return offices;
    }

    // ── Name Normalization & JSON Helpers ────────────────────────────────────

    private static string StripBracketAlias(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        return Norm(Regex.Replace(raw, @"\([^)]*\)", " "));
    }

    private static bool NameMatches(string a, string b)
    {
        var na = StripBracketAlias(a);
        var nb = StripBracketAlias(b);
        if (string.IsNullOrEmpty(na) || string.IsNullOrEmpty(nb)) return false;
        if (string.Equals(na, nb, StringComparison.OrdinalIgnoreCase)) return true;

        var cleanA = Regex.Replace(na, @"\b(DISTRICT|BLOCK|TEHSIL|TALUKA|MANDAL|SUB-DISTRICT|SADAR)\b", "").Trim();
        var cleanB = Regex.Replace(nb, @"\b(DISTRICT|BLOCK|TEHSIL|TALUKA|MANDAL|SUB-DISTRICT|SADAR)\b", "").Trim();
        if (string.Equals(cleanA, cleanB, StringComparison.OrdinalIgnoreCase)) return true;

        // Handle East/West Hindi-English district equivalents
        if ((cleanA == "PURBI CHAMPARAN" && cleanB == "EAST CHAMPARAN") || (cleanB == "PURBI CHAMPARAN" && cleanA == "EAST CHAMPARAN"))
            return true;
        if ((cleanA == "PASHCHIM CHAMPARAN" && cleanB == "WEST CHAMPARAN") || (cleanB == "PASHCHIM CHAMPARAN" && cleanA == "WEST CHAMPARAN"))
            return true;

        return false;
    }

    private static string EscapeOverpassRegex(string input)
        => string.Concat(input.Select(c => char.IsLetterOrDigit(c) || c == ' ' ? c.ToString() : "\\" + c));

    private static bool TryExtractDataArray(JsonElement root, out JsonElement array)
        => TryExtractArrayProp(root, out array, "data", "states", "districts", "blocks");

    private static bool TryExtractArrayProp(JsonElement root, out JsonElement array, params string[] keys)
    {
        if (root.ValueKind == JsonValueKind.Array) { array = root; return true; }
        if (root.ValueKind == JsonValueKind.Object)
        {
            foreach (var k in keys)
            {
                if (root.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.Array)
                {
                    array = p;
                    return true;
                }
            }
            if (root.TryGetProperty("data", out var dataObj) && dataObj.ValueKind == JsonValueKind.Object)
            {
                foreach (var k in keys)
                {
                    if (dataObj.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.Array)
                    {
                        array = p;
                        return true;
                    }
                }
            }
        }
        array = default;
        return false;
    }

    private static string? TryGetStringProp(JsonElement el, params string[] keys)
    {
        foreach (var k in keys)
        {
            if (el.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.String)
                return p.GetString();
        }
        return null;
    }

    private static string? TryGetCodeProp(JsonElement el, params string[] keys)
    {
        foreach (var k in keys)
        {
            if (el.TryGetProperty(k, out var p))
            {
                if (p.ValueKind == JsonValueKind.String) return p.GetString();
                if (p.ValueKind == JsonValueKind.Number) return p.GetRawText();
            }
        }
        return null;
    }
}
