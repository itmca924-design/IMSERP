using System.Text;
using System.Text.Json;
using IMSERP.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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

    public LocationController(IHttpClientFactory httpClientFactory, IMemoryCache cache)
    {
        _httpClientFactory = httpClientFactory;
        _cache = cache;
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

    [HttpGet("pincode/{pinCode}")]
    public async Task<ActionResult<PinCodeLookupDto>> LookupPinCode(string pinCode)
    {
        var cleanPin = new string((pinCode ?? "").Where(char.IsDigit).ToArray());
        if (cleanPin.Length != 6)
        {
            return BadRequest(new { message = "Please enter a valid 6-digit PIN code." });
        }

        var result = await FetchPinCodeLookupAsync(cleanPin);
        return Ok(result);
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
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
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
                var name = po.TryGetProperty("Name", out var n) ? n.GetString()?.Trim().ToUpperInvariant() : null;
                if (string.IsNullOrWhiteSpace(name)) continue;

                var branchType = po.TryGetProperty("BranchType", out var bt) ? bt.GetString()?.Trim() : null;
                var deliveryStatus = po.TryGetProperty("DeliveryStatus", out var ds) ? ds.GetString()?.Trim() : null;
                var poBlock = po.TryGetProperty("Block", out var bl) ? bl.GetString()?.Trim().ToUpperInvariant() : null;
                var poDist = po.TryGetProperty("District", out var dt) ? dt.GetString()?.Trim().ToUpperInvariant() : null;
                var poState = po.TryGetProperty("State", out var st) ? st.GetString()?.Trim().ToUpperInvariant() : null;
                var poCountry = po.TryGetProperty("Country", out var cn) ? cn.GetString()?.Trim().ToUpperInvariant() : null;

                if (poBlock == "NA" || poBlock == "N/A") poBlock = null;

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
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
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
                        var n = nameProp.GetString()?.Trim().ToUpperInvariant();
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

    [HttpGet("states")]
    public async Task<ActionResult<List<string>>> GetStates([FromQuery] string country = "INDIA")
    {
        var cleanCountry = (country ?? "INDIA").Trim();
        if (string.IsNullOrWhiteSpace(cleanCountry)) cleanCountry = "INDIA";

        if (string.Equals(cleanCountry, "INDIA", StringComparison.OrdinalIgnoreCase))
        {
            return Ok(IndiaGeoData.StatesAndUts.ToList());
        }

        var cacheKey = $"loc_states_{cleanCountry.ToUpperInvariant()}";
        if (_cache.TryGetValue(cacheKey, out List<string>? cached) && cached != null)
        {
            return Ok(cached);
        }

        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
            var payload = JsonSerializer.Serialize(new { country = cleanCountry });
            var response = await client.PostAsync(
                "https://countriesnow.space/api/v0.1/countries/states",
                new StringContent(payload, Encoding.UTF8, "application/json"));

            if (!response.IsSuccessStatusCode)
            {
                return Ok(new List<string>());
            }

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
                        var n = nameProp.GetString()?.Trim().ToUpperInvariant();
                        if (!string.IsNullOrWhiteSpace(n)) list.Add(n);
                    }
                }
            }

            list = list.Distinct().OrderBy(x => x).ToList();
            if (list.Count > 0)
            {
                _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
            }
            return Ok(list);
        }
        catch
        {
            return Ok(new List<string>());
        }
    }

    [HttpGet("cities")]
    public async Task<ActionResult<List<string>>> GetCities([FromQuery] string country = "INDIA", [FromQuery] string state = "")
    {
        var cleanCountry = (country ?? "INDIA").Trim();
        var cleanState = (state ?? "").Trim();
        if (string.IsNullOrWhiteSpace(cleanState))
        {
            return Ok(new List<string>());
        }

        if (string.Equals(cleanCountry, "INDIA", StringComparison.OrdinalIgnoreCase))
        {
            var localDistricts = IndiaGeoData.GetDistrictsForState(cleanState);
            if (localDistricts.Count > 0)
            {
                return Ok(localDistricts);
            }
        }

        var cacheKey = $"loc_cities_{cleanCountry.ToUpperInvariant()}_{cleanState.ToUpperInvariant()}";
        if (_cache.TryGetValue(cacheKey, out List<string>? cached) && cached != null)
        {
            return Ok(cached);
        }

        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
            var payload = JsonSerializer.Serialize(new { country = cleanCountry, state = cleanState });
            var response = await client.PostAsync(
                "https://countriesnow.space/api/v0.1/countries/state/cities",
                new StringContent(payload, Encoding.UTF8, "application/json"));

            if (!response.IsSuccessStatusCode)
            {
                return Ok(new List<string>());
            }

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            var list = new List<string>();
            if (doc.RootElement.TryGetProperty("data", out var dataArr) && dataArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in dataArr.EnumerateArray())
                {
                    var n = item.GetString()?.Trim().ToUpperInvariant();
                    if (!string.IsNullOrWhiteSpace(n)) list.Add(n);
                }
            }

            list = list.Distinct().OrderBy(x => x).ToList();
            if (list.Count > 0)
            {
                _cache.Set(cacheKey, list, TimeSpan.FromDays(7));
            }
            return Ok(list);
        }
        catch
        {
            return Ok(new List<string>());
        }
    }

    [HttpGet("blocks")]
    public async Task<ActionResult<List<BlockOptionDto>>> GetBlocks(
        [FromQuery] string district = "",
        [FromQuery] string state = "")
    {
        var cleanDist = (district ?? "").Trim();
        if (string.IsNullOrWhiteSpace(cleanDist))
        {
            return Ok(new List<BlockOptionDto>());
        }

        var offices = await FetchOfficesByDistrictAsync(cleanDist, state);
        var blockMap = offices
            .Where(o => !string.IsNullOrWhiteSpace(o.Block))
            .GroupBy(o => o.Block!.Trim().ToUpperInvariant())
            .ToDictionary(
                g => g.Key,
                g =>
                {
                    var primaryPin = g
                        .Where(x => !string.IsNullOrWhiteSpace(x.PinCode))
                        .GroupBy(x => x.PinCode!)
                        .OrderByDescending(pg => pg.Count())
                        .Select(pg => pg.Key)
                        .FirstOrDefault();
                    return new BlockOptionDto(g.Key, primaryPin, g.Count());
                },
                StringComparer.OrdinalIgnoreCase);

        foreach (var known in IndiaGeoData.GetBlocksForDistrict(cleanDist))
        {
            if (!blockMap.ContainsKey(known.Name))
            {
                blockMap[known.Name] = new BlockOptionDto(known.Name, known.PrimaryPin, 0);
            }
        }

        var blocks = blockMap.Values
            .OrderBy(b => b.Name)
            .ToList();

        return Ok(blocks);
    }

    [HttpGet("block-offices")]
    public async Task<ActionResult<List<PostOfficeItemDto>>> GetBlockOffices(
        [FromQuery] string district = "",
        [FromQuery] string block = "",
        [FromQuery] string state = "")
    {
        var cleanDist = (district ?? "").Trim();
        var cleanBlock = (block ?? "").Trim();
        if (string.IsNullOrWhiteSpace(cleanDist))
        {
            return Ok(new List<PostOfficeItemDto>());
        }

        var offices = await FetchOfficesByDistrictAsync(cleanDist, state);
        if (!string.IsNullOrWhiteSpace(cleanBlock))
        {
            // Query India Post by block name AND known block PINs for comprehensive village coverage
            var blockOfficesTask = FetchOfficesBySearchAsync(cleanBlock, cleanDist, state);
            var knownPins = IndiaGeoData.GetPinsForBlock(cleanDist, cleanBlock);
            var pinTasks = knownPins.Select(pin => FetchPinCodeLookupAsync(pin)).ToList();

            await Task.WhenAll(pinTasks.Cast<Task>().Append(blockOfficesTask));

            var pinOffices = pinTasks
                .SelectMany(t => t.Result.PostOffices ?? new List<PostOfficeItemDto>())
                .Where(o => string.IsNullOrWhiteSpace(o.Block) || string.Equals(o.Block, cleanBlock, StringComparison.OrdinalIgnoreCase))
                .ToList();

            var merged = offices
                .Where(o => string.Equals(o.Block, cleanBlock, StringComparison.OrdinalIgnoreCase))
                .Concat(blockOfficesTask.Result)
                .Concat(pinOffices)
                .ToList();

            var panchayats = IndiaGeoData.GetPanchayatsForBlock(cleanDist, cleanBlock);
            foreach (var pName in panchayats)
            {
                if (!merged.Any(o => string.Equals(o.Name, pName, StringComparison.OrdinalIgnoreCase)))
                {
                    merged.Add(new PostOfficeItemDto(
                        pName,
                        "Village / Panchayat",
                        null,
                        cleanBlock.ToUpperInvariant(),
                        cleanDist.ToUpperInvariant(),
                        string.IsNullOrWhiteSpace(state) ? null : state.Trim().ToUpperInvariant(),
                        knownPins.FirstOrDefault()
                    ));
                }
            }

            var deduped = merged
                .GroupBy(o => o.Name.Trim().ToUpperInvariant())
                .Select(g => g.OrderByDescending(x => !string.IsNullOrWhiteSpace(x.PinCode)).First())
                .OrderBy(o => o.Name)
                .ToList();

            if (deduped.Count > 0)
            {
                return Ok(deduped);
            }
        }

        return Ok(offices.OrderBy(o => o.Name).ToList());
    }

    [HttpGet("panchayats")]
    public ActionResult<List<string>> GetPanchayats(
        [FromQuery] string district = "",
        [FromQuery] string block = "")
    {
        if (string.IsNullOrWhiteSpace(district) || string.IsNullOrWhiteSpace(block))
        {
            return Ok(new List<string>());
        }
        return Ok(IndiaGeoData.GetPanchayatsForBlock(district, block));
    }

    private async Task<List<PostOfficeItemDto>> FetchOfficesBySearchAsync(string query, string district, string? state)
    {
        var cleanQuery = query.Trim().ToUpperInvariant();
        var cleanDist = district.Trim().ToUpperInvariant();
        var cleanState = (state ?? "").Trim().ToUpperInvariant();
        var cacheKey = $"loc_search_offices_{cleanState}_{cleanDist}_{cleanQuery}";
        if (_cache.TryGetValue(cacheKey, out List<PostOfficeItemDto>? cached) && cached != null)
        {
            return cached;
        }

        var offices = new List<PostOfficeItemDto>();
        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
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
                var name = po.TryGetProperty("Name", out var n) ? n.GetString()?.Trim().ToUpperInvariant() : null;
                if (string.IsNullOrWhiteSpace(name)) continue;

                var poDist = po.TryGetProperty("District", out var dt) ? dt.GetString()?.Trim().ToUpperInvariant() : null;
                var poState = po.TryGetProperty("State", out var st) ? st.GetString()?.Trim().ToUpperInvariant() : null;
                var poBlock = po.TryGetProperty("Block", out var bl) ? bl.GetString()?.Trim().ToUpperInvariant() : null;
                var poPin = po.TryGetProperty("Pincode", out var pc) ? pc.GetString()?.Trim() : null;
                var branchType = po.TryGetProperty("BranchType", out var bt) ? bt.GetString()?.Trim() : null;
                var deliveryStatus = po.TryGetProperty("DeliveryStatus", out var ds) ? ds.GetString()?.Trim() : null;

                if (poBlock == "NA" || poBlock == "N/A") poBlock = null;
                if (!string.IsNullOrWhiteSpace(poBlock) && !string.Equals(poBlock, cleanQuery, StringComparison.OrdinalIgnoreCase))
                    continue;
                if (!string.IsNullOrWhiteSpace(poDist) && !poDist.Contains(cleanDist, StringComparison.OrdinalIgnoreCase) && !cleanDist.Contains(poDist, StringComparison.OrdinalIgnoreCase))
                    continue;
                if (!string.IsNullOrWhiteSpace(cleanState) && !string.IsNullOrWhiteSpace(poState) && !string.Equals(poState, cleanState, StringComparison.OrdinalIgnoreCase))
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
        var cleanDist = district.Trim().ToUpperInvariant();
        var cleanState = (state ?? "").Trim().ToUpperInvariant();
        var cacheKey = $"loc_dist_offices_{cleanState}_{cleanDist}";
        if (_cache.TryGetValue(cacheKey, out List<PostOfficeItemDto>? cached) && cached != null)
        {
            return cached;
        }

        var offices = new List<PostOfficeItemDto>();
        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(12);
            var response = await client.GetAsync($"https://api.postalpincode.in/postoffice/{Uri.EscapeDataString(district.Trim())}");
            if (!response.IsSuccessStatusCode)
            {
                return offices;
            }

            var json = await response.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0)
            {
                return offices;
            }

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
                var name = po.TryGetProperty("Name", out var n) ? n.GetString()?.Trim().ToUpperInvariant() : null;
                if (string.IsNullOrWhiteSpace(name)) continue;

                var poDist = po.TryGetProperty("District", out var dt) ? dt.GetString()?.Trim().ToUpperInvariant() : null;
                var poState = po.TryGetProperty("State", out var st) ? st.GetString()?.Trim().ToUpperInvariant() : null;
                var poBlock = po.TryGetProperty("Block", out var bl) ? bl.GetString()?.Trim().ToUpperInvariant() : null;
                var poPin = po.TryGetProperty("Pincode", out var pc) ? pc.GetString()?.Trim() : null;
                var branchType = po.TryGetProperty("BranchType", out var bt) ? bt.GetString()?.Trim() : null;
                var deliveryStatus = po.TryGetProperty("DeliveryStatus", out var ds) ? ds.GetString()?.Trim() : null;

                if (poBlock == "NA" || poBlock == "N/A") poBlock = null;

                if (!string.IsNullOrWhiteSpace(poDist) &&
                    !poDist.Contains(cleanDist, StringComparison.OrdinalIgnoreCase) &&
                    !cleanDist.Contains(poDist, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                if (!string.IsNullOrWhiteSpace(cleanState) &&
                    !string.IsNullOrWhiteSpace(poState) &&
                    !string.Equals(poState, cleanState, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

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
        catch
        {
            // Return empty list gracefully on external API failure
        }

        return offices;
    }
}
