using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-parties")]
public class OrnamentsPartiesController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public OrnamentsPartiesController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet]
    public async Task<ActionResult<List<OrnamentPartyDto>>> GetParties(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? partyType = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentParties.AsNoTracking().Include(p => p.Branch).AsQueryable();

        if (effBranch.HasValue)
            query = query.Where(p => p.BranchId == null || p.BranchId == effBranch.Value);

        if (!string.IsNullOrWhiteSpace(partyType) && partyType != "All")
        {
            var pt = partyType.Trim();
            query = query.Where(p => p.PartyType == pt || p.PartyType == "Both");
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p =>
                p.FullName.ToLower().Contains(term) ||
                (p.CompanyName != null && p.CompanyName.ToLower().Contains(term)) ||
                p.Mobile.ToLower().Contains(term) ||
                (p.PartyCode != null && p.PartyCode.ToLower().Contains(term)) ||
                (p.City != null && p.City.ToLower().Contains(term)) ||
                (p.CityOrVillage != null && p.CityOrVillage.ToLower().Contains(term)) ||
                (p.Block != null && p.Block.ToLower().Contains(term)) ||
                (p.District != null && p.District.ToLower().Contains(term)) ||
                (p.PinCode != null && p.PinCode.ToLower().Contains(term)));
        }

        var list = await query
            .OrderByDescending(p => p.CreatedAt)
            .Select(p => new OrnamentPartyDto(
                p.Id, p.BranchId, p.Branch != null ? p.Branch.Name : null,
                p.PartyType, p.PartyCode, p.FullName, p.CompanyName, p.Mobile, p.WhatsAppPhone,
                p.Email, p.Address, p.City, p.State, p.Gstin, p.PanNumber,
                p.CreditLimit, p.OpeningBalance, p.OpeningBalanceType, p.CurrentBalance,
                p.Notes, p.IsActive, p.CreatedAt,
                p.PinCode, p.Country, p.District, p.Block, p.Panchayat, p.CityOrVillage, p.HouseStreet))
            .ToListAsync(ct);

        return Ok(list);
    }

    [HttpGet("paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentPartyDto>>> GetPartiesPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? partyType = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "createdAt",
        [FromQuery] bool sortDescending = true,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 200);

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentParties.AsNoTracking().Include(p => p.Branch).AsQueryable();

        if (effBranch.HasValue)
            query = query.Where(p => p.BranchId == null || p.BranchId == effBranch.Value);

        if (!string.IsNullOrWhiteSpace(partyType) && partyType != "All")
        {
            var pt = partyType.Trim();
            query = query.Where(p => p.PartyType == pt || p.PartyType == "Both");
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p =>
                p.FullName.ToLower().Contains(term) ||
                (p.CompanyName != null && p.CompanyName.ToLower().Contains(term)) ||
                p.Mobile.ToLower().Contains(term) ||
                (p.PartyCode != null && p.PartyCode.ToLower().Contains(term)) ||
                (p.City != null && p.City.ToLower().Contains(term)) ||
                (p.CityOrVillage != null && p.CityOrVillage.ToLower().Contains(term)) ||
                (p.Block != null && p.Block.ToLower().Contains(term)) ||
                (p.District != null && p.District.ToLower().Contains(term)) ||
                (p.PinCode != null && p.PinCode.ToLower().Contains(term)) ||
                (p.Gstin != null && p.Gstin.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "fullname" or "name" => sortDescending ? query.OrderByDescending(p => p.FullName) : query.OrderBy(p => p.FullName),
            "partytype" or "type" => sortDescending ? query.OrderByDescending(p => p.PartyType) : query.OrderBy(p => p.PartyType),
            "mobile" => sortDescending ? query.OrderByDescending(p => p.Mobile) : query.OrderBy(p => p.Mobile),
            "city" => sortDescending ? query.OrderByDescending(p => p.CityOrVillage ?? p.City) : query.OrderBy(p => p.CityOrVillage ?? p.City),
            "currentbalance" or "balance" => sortDescending ? query.OrderByDescending(p => p.CurrentBalance) : query.OrderBy(p => p.CurrentBalance),
            _ => sortDescending ? query.OrderByDescending(p => p.CreatedAt) : query.OrderBy(p => p.CreatedAt)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new OrnamentPartyDto(
                p.Id, p.BranchId, p.Branch != null ? p.Branch.Name : null,
                p.PartyType, p.PartyCode, p.FullName, p.CompanyName, p.Mobile, p.WhatsAppPhone,
                p.Email, p.Address, p.City, p.State, p.Gstin, p.PanNumber,
                p.CreditLimit, p.OpeningBalance, p.OpeningBalanceType, p.CurrentBalance,
                p.Notes, p.IsActive, p.CreatedAt,
                p.PinCode, p.Country, p.District, p.Block, p.Panchayat, p.CityOrVillage, p.HouseStreet))
            .ToListAsync(ct);

        return Ok(new PagedResultDto<OrnamentPartyDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpGet("check-phone")]
    public async Task<ActionResult<OrnamentPhoneCheckDto>> CheckPartyPhone(
        [FromQuery] string? mobile = null,
        [FromQuery] string? whatsapp = null,
        [FromQuery] Guid? excludeId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var check = await CheckDuplicatePhonesAsync(mobile, whatsapp, excludeId, ct);
        return Ok(check);
    }

    private static string NormalizePhoneDigits(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var digits = new string(raw.Where(char.IsDigit).ToArray());
        if (digits.Length > 10)
            return digits[^10..];
        return digits;
    }

    private async Task<OrnamentPhoneCheckDto> CheckDuplicatePhonesAsync(
        string? mobile,
        string? whatsapp,
        Guid? excludeId,
        CancellationToken ct)
    {
        var mobileNorm = NormalizePhoneDigits(mobile);
        var whatsappNorm = NormalizePhoneDigits(whatsapp);
        if (string.IsNullOrEmpty(mobileNorm) && string.IsNullOrEmpty(whatsappNorm))
            return new OrnamentPhoneCheckDto(false, null, false, null);

        var existing = await _db.OrnamentParties
            .AsNoTracking()
            .Where(p => !excludeId.HasValue || p.Id != excludeId.Value)
            .Select(p => new { p.FullName, p.PartyType, p.PartyCode, p.Mobile, p.WhatsAppPhone })
            .ToListAsync(ct);

        bool mobileTaken = false;
        string? mobileTakenBy = null;
        bool whatsappTaken = false;
        string? whatsappTakenBy = null;

        foreach (var p in existing)
        {
            var pMob = NormalizePhoneDigits(p.Mobile);
            var pWa = NormalizePhoneDigits(p.WhatsAppPhone);
            var label = string.IsNullOrWhiteSpace(p.PartyCode)
                ? $"{p.FullName} ({p.PartyType})"
                : $"{p.FullName} • {p.PartyType} ({p.PartyCode})";

            if (!mobileTaken && !string.IsNullOrEmpty(mobileNorm) && (mobileNorm == pMob || (!string.IsNullOrEmpty(pWa) && mobileNorm == pWa)))
            {
                mobileTaken = true;
                mobileTakenBy = label;
            }

            if (!whatsappTaken && !string.IsNullOrEmpty(whatsappNorm) && (whatsappNorm == pMob || (!string.IsNullOrEmpty(pWa) && whatsappNorm == pWa)))
            {
                whatsappTaken = true;
                whatsappTakenBy = label;
            }

            if (mobileTaken && whatsappTaken) break;
        }

        return new OrnamentPhoneCheckDto(mobileTaken, mobileTakenBy, whatsappTaken, whatsappTakenBy);
    }

    [HttpPost]
    public async Task<ActionResult<OrnamentPartyDto>> CreateParty(
        [FromBody] SaveOrnamentPartyDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(dto.FullName) || string.IsNullOrWhiteSpace(dto.Mobile))
            return BadRequest(new { message = "Full name and mobile number are required." });

        var effectiveWa = string.IsNullOrWhiteSpace(dto.WhatsAppPhone) ? dto.Mobile.Trim() : dto.WhatsAppPhone.Trim();
        var dupCheck = await CheckDuplicatePhonesAsync(dto.Mobile, effectiveWa, null, ct);
        if (dupCheck.MobileTaken)
            return BadRequest(new { message = $"Mobile number is already taken by {dupCheck.MobileTakenBy}." });
        if (dupCheck.WhatsappTaken)
            return BadRequest(new { message = $"WhatsApp number is already taken by {dupCheck.WhatsappTakenBy}." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var pType = string.IsNullOrWhiteSpace(dto.PartyType) ? "Customer" : dto.PartyType.Trim();
        var prefix = pType == "Supplier" ? "SUP" : "CUS";
        var code = string.IsNullOrWhiteSpace(dto.PartyCode)
            ? await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, prefix, ct)
            : dto.PartyCode.Trim().ToUpperInvariant();

        var obType = string.Equals(dto.OpeningBalanceType, "Cr", StringComparison.OrdinalIgnoreCase) ? "Cr" : "Dr";
        var openAmt = Math.Round(Math.Max(0m, dto.OpeningBalance), 2);

        var resolvedCity = !string.IsNullOrWhiteSpace(dto.CityOrVillage)
            ? dto.CityOrVillage.Trim()
            : (!string.IsNullOrWhiteSpace(dto.City) ? dto.City.Trim() : dto.District?.Trim());

        var party = new OrnamentParty
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            PartyType = pType,
            PartyCode = code,
            FullName = dto.FullName.Trim(),
            CompanyName = dto.CompanyName?.Trim(),
            Mobile = dto.Mobile.Trim(),
            WhatsAppPhone = string.IsNullOrWhiteSpace(dto.WhatsAppPhone) ? dto.Mobile.Trim() : dto.WhatsAppPhone.Trim(),
            Email = dto.Email?.Trim(),
            Address = dto.Address?.Trim(),
            PinCode = dto.PinCode?.Trim(),
            Country = string.IsNullOrWhiteSpace(dto.Country) ? "INDIA" : dto.Country.Trim().ToUpperInvariant(),
            City = resolvedCity,
            State = dto.State?.Trim().ToUpperInvariant(),
            District = dto.District?.Trim().ToUpperInvariant(),
            Block = dto.Block?.Trim().ToUpperInvariant(),
            Panchayat = dto.Panchayat?.Trim().ToUpperInvariant(),
            CityOrVillage = dto.CityOrVillage?.Trim().ToUpperInvariant() ?? resolvedCity?.ToUpperInvariant(),
            HouseStreet = dto.HouseStreet?.Trim().ToUpperInvariant(),
            Gstin = dto.Gstin?.Trim().ToUpperInvariant(),
            PanNumber = dto.PanNumber?.Trim().ToUpperInvariant(),
            CreditLimit = Math.Round(Math.Max(0m, dto.CreditLimit), 2),
            OpeningBalance = openAmt,
            OpeningBalanceType = obType,
            CurrentBalance = 0m,
            Notes = dto.Notes?.Trim(),
            IsActive = dto.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        _db.OrnamentParties.Add(party);

        if (openAmt > 0)
        {
            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, effBranch, party,
                "OPENING", code, party.Id,
                obType == "Dr" ? openAmt : 0m,
                obType == "Cr" ? openAmt : 0m,
                "Opening", null, $"Opening Balance ({obType})", _currentUser.Username);
        }

        await _db.SaveChangesAsync(ct);

        await LocationController.LearnAddressHierarchyAsync(
            _db, dto.Country, dto.State, dto.District, dto.Block, dto.Panchayat, resolvedCity, dto.PinCode, "USER", ct);

        return Ok(new OrnamentPartyDto(
            party.Id, party.BranchId, null, party.PartyType, party.PartyCode, party.FullName,
            party.CompanyName, party.Mobile, party.WhatsAppPhone, party.Email, party.Address,
            party.City, party.State, party.Gstin, party.PanNumber, party.CreditLimit,
            party.OpeningBalance, party.OpeningBalanceType, party.CurrentBalance,
            party.Notes, party.IsActive, party.CreatedAt,
            party.PinCode, party.Country, party.District, party.Block, party.Panchayat, party.CityOrVillage, party.HouseStreet));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<OrnamentPartyDto>> UpdateParty(
        Guid id,
        [FromBody] SaveOrnamentPartyDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var party = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (party == null) return NotFound(new { message = "Party not found." });

        if (string.IsNullOrWhiteSpace(dto.FullName) || string.IsNullOrWhiteSpace(dto.Mobile))
            return BadRequest(new { message = "Full name and mobile number are required." });

        var effectiveWa = string.IsNullOrWhiteSpace(dto.WhatsAppPhone) ? dto.Mobile.Trim() : dto.WhatsAppPhone.Trim();
        var dupCheck = await CheckDuplicatePhonesAsync(dto.Mobile, effectiveWa, id, ct);
        if (dupCheck.MobileTaken)
            return BadRequest(new { message = $"Mobile number is already taken by {dupCheck.MobileTakenBy}." });
        if (dupCheck.WhatsappTaken)
            return BadRequest(new { message = $"WhatsApp number is already taken by {dupCheck.WhatsappTakenBy}." });

        party.PartyType = string.IsNullOrWhiteSpace(dto.PartyType) ? party.PartyType : dto.PartyType.Trim();
        if (!string.IsNullOrWhiteSpace(dto.PartyCode)) party.PartyCode = dto.PartyCode.Trim().ToUpperInvariant();
        party.FullName = dto.FullName.Trim();
        party.CompanyName = dto.CompanyName?.Trim();
        party.Mobile = dto.Mobile.Trim();
        party.WhatsAppPhone = string.IsNullOrWhiteSpace(dto.WhatsAppPhone) ? dto.Mobile.Trim() : dto.WhatsAppPhone.Trim();
        var resolvedCity = !string.IsNullOrWhiteSpace(dto.CityOrVillage)
            ? dto.CityOrVillage.Trim()
            : (!string.IsNullOrWhiteSpace(dto.City) ? dto.City.Trim() : dto.District?.Trim());

        party.Email = dto.Email?.Trim();
        party.Address = dto.Address?.Trim();
        party.PinCode = dto.PinCode?.Trim();
        party.Country = string.IsNullOrWhiteSpace(dto.Country) ? "INDIA" : dto.Country.Trim().ToUpperInvariant();
        party.City = resolvedCity;
        party.State = dto.State?.Trim().ToUpperInvariant();
        party.District = dto.District?.Trim().ToUpperInvariant();
        party.Block = dto.Block?.Trim().ToUpperInvariant();
        party.Panchayat = dto.Panchayat?.Trim().ToUpperInvariant();
        party.CityOrVillage = dto.CityOrVillage?.Trim().ToUpperInvariant() ?? resolvedCity?.ToUpperInvariant();
        party.HouseStreet = dto.HouseStreet?.Trim().ToUpperInvariant();
        party.Gstin = dto.Gstin?.Trim().ToUpperInvariant();
        party.PanNumber = dto.PanNumber?.Trim().ToUpperInvariant();
        party.CreditLimit = Math.Round(Math.Max(0m, dto.CreditLimit), 2);
        party.Notes = dto.Notes?.Trim();
        party.IsActive = dto.IsActive;
        party.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);

        await LocationController.LearnAddressHierarchyAsync(
            _db, dto.Country, dto.State, dto.District, dto.Block, dto.Panchayat, resolvedCity, dto.PinCode, "USER", ct);

        return Ok(new OrnamentPartyDto(
            party.Id, party.BranchId, null, party.PartyType, party.PartyCode, party.FullName,
            party.CompanyName, party.Mobile, party.WhatsAppPhone, party.Email, party.Address,
            party.City, party.State, party.Gstin, party.PanNumber, party.CreditLimit,
            party.OpeningBalance, party.OpeningBalanceType, party.CurrentBalance,
            party.Notes, party.IsActive, party.CreatedAt,
            party.PinCode, party.Country, party.District, party.Block, party.Panchayat, party.CityOrVillage, party.HouseStreet));
    }

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult> DeleteParty(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var party = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (party == null) return NotFound(new { message = "Party not found." });

        bool hasHistory = await _db.OrnamentPartyLedgers.AnyAsync(l => l.PartyId == id && l.EntryType != "OPENING", ct);
        if (hasHistory)
        {
            party.IsActive = false;
            party.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
            return Ok(new { message = "Party has ledger transactions and was deactivated." });
        }

        var openings = await _db.OrnamentPartyLedgers.Where(l => l.PartyId == id).ToListAsync(ct);
        if (openings.Count > 0) _db.OrnamentPartyLedgers.RemoveRange(openings);
        _db.OrnamentParties.Remove(party);
        await _db.SaveChangesAsync(ct);
        return Ok(new { message = "Party deleted." });
    }
}
