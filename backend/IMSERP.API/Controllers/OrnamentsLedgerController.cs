using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-ledger")]
public class OrnamentsLedgerController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public OrnamentsLedgerController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    private static readonly string[] ReversibleEntryTypes =
    [
        "RECEIPT", "ADVANCE_RECEIPT", "PAYMENT", "ADVANCE_PAYMENT", "ADJUSTMENT"
    ];

    [HttpGet("upi-settings")]
    public async Task<ActionResult<OrnamentUpiSettingsDto>> GetUpiSettings(
        [FromQuery] Guid? branchId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var tenant = await _db.Tenants
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == _currentUser.TenantId, ct);
        if (tenant == null) return NotFound(new { message = "Tenant profile not found." });

        var effBranchId = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var branch = effBranchId.HasValue
            ? await _db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == effBranchId.Value && b.TenantId == tenant.Id, ct)
            : null;

        string? upiId = !string.IsNullOrWhiteSpace(branch?.UpiId)
            ? branch.UpiId.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.UpiId) ? tenant.UpiId.Trim() : null);

        string merchantName = !string.IsNullOrWhiteSpace(branch?.UpiMerchantName)
            ? branch.UpiMerchantName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.UpiMerchantName) ? tenant.UpiMerchantName.Trim() : tenant.Name);

        string? merchantCode = !string.IsNullOrWhiteSpace(tenant.UpiMerchantCode)
            ? tenant.UpiMerchantCode.Trim()
            : null;

        string? bankName = !string.IsNullOrWhiteSpace(branch?.BankName)
            ? branch.BankName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankName) ? tenant.BankName.Trim() : null);

        string? accountNumber = !string.IsNullOrWhiteSpace(branch?.BankAccountNumber)
            ? branch.BankAccountNumber.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankAccountNumber) ? tenant.BankAccountNumber.Trim() : null);

        string? ifsc = !string.IsNullOrWhiteSpace(branch?.BankIfscCode)
            ? branch.BankIfscCode.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankIfscCode) ? tenant.BankIfscCode.Trim() : null);

        string? holder = !string.IsNullOrWhiteSpace(branch?.BankAccountHolderName)
            ? branch.BankAccountHolderName.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankAccountHolderName) ? tenant.BankAccountHolderName.Trim() : merchantName);

        string? accType = !string.IsNullOrWhiteSpace(branch?.BankAccountType)
            ? branch.BankAccountType.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankAccountType) ? tenant.BankAccountType.Trim() : null);

        string? bankBranch = !string.IsNullOrWhiteSpace(branch?.BankBranch)
            ? branch.BankBranch.Trim()
            : (!string.IsNullOrWhiteSpace(tenant.BankBranch) ? tenant.BankBranch.Trim() : null);

        return Ok(new OrnamentUpiSettingsDto(
            upiId,
            merchantName,
            merchantCode,
            tenant.UpiQrEnabled,
            bankName,
            accountNumber,
            ifsc,
            holder,
            accType,
            bankBranch,
            branch?.Name
        ));
    }

    [HttpGet("entries")]
    public async Task<ActionResult<List<OrnamentPartyLedgerEntryDto>>> GetLedgerEntries(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? partyId = null,
        [FromQuery] string? partyType = null,
        [FromQuery] string? entryType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Include(l => l.Party)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(l => l.BranchId == effBranch.Value);
        if (partyId.HasValue) query = query.Where(l => l.PartyId == partyId.Value);
        if (!string.IsNullOrWhiteSpace(partyType) && partyType != "All")
            query = query.Where(l => l.Party != null && (l.Party.PartyType == partyType || l.Party.PartyType == "Both"));
        if (!string.IsNullOrWhiteSpace(entryType) && entryType != "All")
            query = query.Where(l => l.EntryType == entryType);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(l => l.EntryDate >= startUtc && l.EntryDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(l =>
                l.VoucherNumber.ToLower().Contains(term) ||
                (l.Narration != null && l.Narration.ToLower().Contains(term)) ||
                (l.Party != null && (l.Party.FullName.ToLower().Contains(term) || l.Party.Mobile.ToLower().Contains(term))));
        }

        var rows = await query
            .OrderByDescending(l => l.EntryDate)
            .ThenByDescending(l => l.Id)
            .Take(300)
            .Select(l => new OrnamentPartyLedgerEntryDto(
                l.Id, l.BranchId, l.PartyId,
                l.Party != null ? l.Party.FullName : "Party",
                l.Party != null ? l.Party.PartyType : "",
                l.Party != null ? l.Party.Mobile : null,
                l.EntryType, l.VoucherNumber, l.ReferenceId,
                l.DebitAmount, l.CreditAmount, l.RunningBalance,
                l.PaymentMode, l.TransactionRef, l.Narration, l.EntryDate, l.CreatedByName))
            .ToListAsync(ct);

        return Ok(rows);
    }

    [HttpGet("entries/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentPartyLedgerEntryDto>>> GetLedgerEntriesPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? partyId = null,
        [FromQuery] string? partyType = null,
        [FromQuery] string? entryType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "entryDate",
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
        var query = _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Include(l => l.Party)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(l => l.BranchId == effBranch.Value);
        if (partyId.HasValue) query = query.Where(l => l.PartyId == partyId.Value);
        if (!string.IsNullOrWhiteSpace(partyType) && partyType != "All")
            query = query.Where(l => l.Party != null && (l.Party.PartyType == partyType || l.Party.PartyType == "Both"));
        if (!string.IsNullOrWhiteSpace(entryType) && entryType != "All")
            query = query.Where(l => l.EntryType == entryType);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(l => l.EntryDate >= startUtc && l.EntryDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(l =>
                l.VoucherNumber.ToLower().Contains(term) ||
                (l.Narration != null && l.Narration.ToLower().Contains(term)) ||
                (l.Party != null && (l.Party.FullName.ToLower().Contains(term) || l.Party.Mobile.ToLower().Contains(term))));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "partyname" => sortDescending
                ? query.OrderByDescending(l => l.Party != null ? l.Party.FullName : "")
                : query.OrderBy(l => l.Party != null ? l.Party.FullName : ""),
            "vouchernumber" => sortDescending ? query.OrderByDescending(l => l.VoucherNumber) : query.OrderBy(l => l.VoucherNumber),
            "entrytype" => sortDescending ? query.OrderByDescending(l => l.EntryType) : query.OrderBy(l => l.EntryType),
            "debitamount" => sortDescending ? query.OrderByDescending(l => l.DebitAmount) : query.OrderBy(l => l.DebitAmount),
            "creditamount" => sortDescending ? query.OrderByDescending(l => l.CreditAmount) : query.OrderBy(l => l.CreditAmount),
            "runningbalance" => sortDescending ? query.OrderByDescending(l => l.RunningBalance) : query.OrderBy(l => l.RunningBalance),
            _ => sortDescending
                ? query.OrderByDescending(l => l.EntryDate).ThenByDescending(l => l.Id)
                : query.OrderBy(l => l.EntryDate).ThenBy(l => l.Id)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new OrnamentPartyLedgerEntryDto(
                l.Id, l.BranchId, l.PartyId,
                l.Party != null ? l.Party.FullName : "Party",
                l.Party != null ? l.Party.PartyType : "",
                l.Party != null ? l.Party.Mobile : null,
                l.EntryType, l.VoucherNumber, l.ReferenceId,
                l.DebitAmount, l.CreditAmount, l.RunningBalance,
                l.PaymentMode, l.TransactionRef, l.Narration, l.EntryDate, l.CreatedByName))
            .ToListAsync(ct);

        var enriched = await OrnamentsControllerSupport.AttachLedgerItemSummariesAsync(_db, items, ct);
        return Ok(new PagedResultDto<OrnamentPartyLedgerEntryDto>(enriched, totalCount, pageNumber, pageSize));
    }

    [HttpGet("payment-history")]
    public async Task<ActionResult<List<OrnamentPaymentHistoryRowDto>>> GetPaymentHistory(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? partyId = null,
        [FromQuery] string? partyType = null,
        [FromQuery] string? entryType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var paymentTypes = new[] { "RECEIPT", "ADVANCE_RECEIPT", "PAYMENT", "ADVANCE_PAYMENT", "ADJUSTMENT", "REVERSAL" };

        var query = _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Include(l => l.Party)
            .Where(l => paymentTypes.Contains(l.EntryType))
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(l => l.BranchId == effBranch.Value);
        if (partyId.HasValue) query = query.Where(l => l.PartyId == partyId.Value);
        if (!string.IsNullOrWhiteSpace(partyType) && partyType != "All")
            query = query.Where(l => l.Party != null && (l.Party.PartyType == partyType || l.Party.PartyType == "Both"));
        if (!string.IsNullOrWhiteSpace(entryType) && entryType != "All")
            query = query.Where(l => l.EntryType == entryType);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(l => l.EntryDate >= startUtc && l.EntryDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(l =>
                l.VoucherNumber.ToLower().Contains(term) ||
                (l.TransactionRef != null && l.TransactionRef.ToLower().Contains(term)) ||
                (l.Narration != null && l.Narration.ToLower().Contains(term)) ||
                (l.Party != null && (l.Party.FullName.ToLower().Contains(term) || l.Party.Mobile.ToLower().Contains(term))));
        }

        var rows = await query
            .OrderByDescending(l => l.EntryDate)
            .ThenByDescending(l => l.Id)
            .Take(400)
            .ToListAsync(ct);

        var rowIds = rows.Select(r => r.Id).ToList();
        var reversals = await _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Where(r => r.EntryType == "REVERSAL" && r.ReferenceId.HasValue && rowIds.Contains(r.ReferenceId.Value))
            .Select(r => new { r.ReferenceId, r.VoucherNumber })
            .ToListAsync(ct);

        var revMap = reversals
            .Where(r => r.ReferenceId.HasValue)
            .GroupBy(r => r.ReferenceId!.Value)
            .ToDictionary(g => g.Key, g => g.First().VoucherNumber);

        var result = rows.Select(l =>
        {
            bool isReversed = revMap.TryGetValue(l.Id, out var revVoucher);
            bool canReverse = !isReversed && ReversibleEntryTypes.Contains(l.EntryType);
            return new OrnamentPaymentHistoryRowDto(
                l.Id, l.BranchId, l.PartyId,
                l.Party?.FullName ?? "Party",
                l.Party?.PartyType ?? string.Empty,
                l.Party?.Mobile,
                l.EntryType, l.VoucherNumber, l.ReferenceId,
                l.DebitAmount, l.CreditAmount, l.RunningBalance,
                l.PaymentMode, l.TransactionRef, l.Narration, l.EntryDate, l.CreatedByName,
                isReversed, revVoucher, canReverse);
        }).ToList();

        return Ok(result);
    }

    [HttpGet("payment-history/paged")]
    public async Task<ActionResult<OrnamentPaymentHistoryPagedDto>> GetPaymentHistoryPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? partyId = null,
        [FromQuery] string? partyType = null,
        [FromQuery] string? entryType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "entryDate",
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
        var paymentTypes = new[] { "RECEIPT", "ADVANCE_RECEIPT", "PAYMENT", "ADVANCE_PAYMENT", "ADJUSTMENT", "REVERSAL" };

        var query = _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Include(l => l.Party)
            .Where(l => paymentTypes.Contains(l.EntryType))
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(l => l.BranchId == effBranch.Value);
        if (partyId.HasValue) query = query.Where(l => l.PartyId == partyId.Value);
        if (!string.IsNullOrWhiteSpace(partyType) && partyType != "All")
            query = query.Where(l => l.Party != null && (l.Party.PartyType == partyType || l.Party.PartyType == "Both"));
        if (!string.IsNullOrWhiteSpace(entryType) && entryType != "All")
            query = query.Where(l => l.EntryType == entryType);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(l => l.EntryDate >= startUtc && l.EntryDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(l =>
                l.VoucherNumber.ToLower().Contains(term) ||
                (l.TransactionRef != null && l.TransactionRef.ToLower().Contains(term)) ||
                (l.Narration != null && l.Narration.ToLower().Contains(term)) ||
                (l.Party != null && (l.Party.FullName.ToLower().Contains(term) || l.Party.Mobile.ToLower().Contains(term))));
        }

        // Compute summary totals across full filtered query (excluding reversed originals)
        var allFilteredMeta = await query
            .Select(l => new { l.Id, l.EntryType, l.ReferenceId, l.DebitAmount, l.CreditAmount })
            .ToListAsync(ct);

        var allReversedOrigIds = allFilteredMeta
            .Where(m => m.EntryType == "REVERSAL" && m.ReferenceId.HasValue)
            .Select(m => m.ReferenceId!.Value)
            .ToHashSet();

        if (allReversedOrigIds.Count == 0 && allFilteredMeta.Count > 0)
        {
            var metaIds = allFilteredMeta.Select(m => m.Id).ToList();
            var dbRevs = await _db.OrnamentPartyLedgers
                .AsNoTracking()
                .Where(r => r.EntryType == "REVERSAL" && r.ReferenceId.HasValue && metaIds.Contains(r.ReferenceId.Value))
                .Select(r => r.ReferenceId!.Value)
                .ToListAsync(ct);
            foreach (var rid in dbRevs) allReversedOrigIds.Add(rid);
        }

        decimal totalCustomerIn = 0m;
        int customerInCount = 0;
        decimal totalSupplierOut = 0m;
        int supplierOutCount = 0;
        decimal totalAdjustments = 0m;
        int reversedCount = 0;

        foreach (var m in allFilteredMeta)
        {
            if (allReversedOrigIds.Contains(m.Id))
            {
                reversedCount++;
                continue;
            }
            if (m.EntryType is "RECEIPT" or "ADVANCE_RECEIPT")
            {
                totalCustomerIn += m.CreditAmount;
                customerInCount++;
            }
            else if (m.EntryType is "PAYMENT" or "ADVANCE_PAYMENT")
            {
                totalSupplierOut += m.DebitAmount;
                supplierOutCount++;
            }
            else if (m.EntryType == "ADJUSTMENT")
            {
                totalAdjustments += Math.Max(m.DebitAmount, m.CreditAmount);
            }
        }

        var totalCount = allFilteredMeta.Count;

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "partyname" => sortDescending
                ? query.OrderByDescending(l => l.Party != null ? l.Party.FullName : "")
                : query.OrderBy(l => l.Party != null ? l.Party.FullName : ""),
            "vouchernumber" => sortDescending ? query.OrderByDescending(l => l.VoucherNumber) : query.OrderBy(l => l.VoucherNumber),
            "entrytype" => sortDescending ? query.OrderByDescending(l => l.EntryType) : query.OrderBy(l => l.EntryType),
            "debitamount" => sortDescending ? query.OrderByDescending(l => l.DebitAmount) : query.OrderBy(l => l.DebitAmount),
            "creditamount" => sortDescending ? query.OrderByDescending(l => l.CreditAmount) : query.OrderBy(l => l.CreditAmount),
            "runningbalance" => sortDescending ? query.OrderByDescending(l => l.RunningBalance) : query.OrderBy(l => l.RunningBalance),
            _ => sortDescending
                ? query.OrderByDescending(l => l.EntryDate).ThenByDescending(l => l.Id)
                : query.OrderBy(l => l.EntryDate).ThenBy(l => l.Id)
        };

        var rows = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var rowIds = rows.Select(r => r.Id).ToList();
        var reversals = await _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Where(r => r.EntryType == "REVERSAL" && r.ReferenceId.HasValue && rowIds.Contains(r.ReferenceId.Value))
            .Select(r => new { r.ReferenceId, r.VoucherNumber })
            .ToListAsync(ct);

        var revMap = reversals
            .Where(r => r.ReferenceId.HasValue)
            .GroupBy(r => r.ReferenceId!.Value)
            .ToDictionary(g => g.Key, g => g.First().VoucherNumber);

        var result = rows.Select(l =>
        {
            bool isReversed = revMap.TryGetValue(l.Id, out var revVoucher);
            bool canReverse = !isReversed && ReversibleEntryTypes.Contains(l.EntryType);
            return new OrnamentPaymentHistoryRowDto(
                l.Id, l.BranchId, l.PartyId,
                l.Party?.FullName ?? "Party",
                l.Party?.PartyType ?? string.Empty,
                l.Party?.Mobile,
                l.EntryType, l.VoucherNumber, l.ReferenceId,
                l.DebitAmount, l.CreditAmount, l.RunningBalance,
                l.PaymentMode, l.TransactionRef, l.Narration, l.EntryDate, l.CreatedByName,
                isReversed, revVoucher, canReverse);
        }).ToList();

        return Ok(new OrnamentPaymentHistoryPagedDto(
            result, totalCount, pageNumber, pageSize,
            totalCustomerIn, customerInCount,
            totalSupplierOut, supplierOutCount,
            totalAdjustments, reversedCount));
    }

    [HttpGet("party-summary")]
    public async Task<ActionResult<OrnamentPartyStatementSummaryDto>> GetPartySummary(
        [FromQuery] Guid partyId,
        [FromQuery] Guid? branchId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var party = await _db.OrnamentParties
            .AsNoTracking()
            .Include(p => p.Branch)
            .FirstOrDefaultAsync(p => p.Id == partyId, ct);

        if (party == null) return NotFound(new { message = "Party not found." });

        var ledgerQuery = _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Where(l => l.PartyId == partyId);
        if (effBranch.HasValue) ledgerQuery = ledgerQuery.Where(l => l.BranchId == effBranch.Value);

        var entries = await ledgerQuery
            .OrderByDescending(l => l.EntryDate)
            .ThenByDescending(l => l.Id)
            .Take(300)
            .Select(l => new OrnamentPartyLedgerEntryDto(
                l.Id, l.BranchId, l.PartyId,
                party.FullName, party.PartyType, party.Mobile,
                l.EntryType, l.VoucherNumber, l.ReferenceId,
                l.DebitAmount, l.CreditAmount, l.RunningBalance,
                l.PaymentMode, l.TransactionRef, l.Narration, l.EntryDate, l.CreatedByName))
            .ToListAsync(ct);

        var salesQuery = _db.OrnamentSalesOrders
            .AsNoTracking()
            .Where(s => s.CustomerId == partyId && s.OrderType != "Estimate" && s.Status != "Cancelled");
        if (effBranch.HasValue) salesQuery = salesQuery.Where(s => s.BranchId == effBranch.Value);

        var salesBills = await salesQuery
            .OrderBy(s => s.OrderDate)
            .ThenBy(s => s.CreatedAt)
            .Select(s => new OrnamentPartyBillStatusDto(
                s.Id,
                "SO",
                s.InvoiceNumber,
                s.OrderDate,
                s.GrandTotal,
                s.PaidAmount,
                s.BalanceAmount,
                s.BalanceAmount <= 0m ? "Settled" : (s.PaidAmount > 0m ? "Partial" : "Unpaid"),
                s.TotalQty,
                s.TotalNetWeight))
            .ToListAsync(ct);

        var poQuery = _db.OrnamentPurchaseOrders
            .AsNoTracking()
            .Where(p => p.SupplierId == partyId && p.Status != "Cancelled");
        if (effBranch.HasValue) poQuery = poQuery.Where(p => p.BranchId == effBranch.Value);

        var poBills = await poQuery
            .OrderBy(p => p.PoDate)
            .ThenBy(p => p.CreatedAt)
            .Select(p => new OrnamentPartyBillStatusDto(
                p.Id,
                "PO",
                p.PoNumber,
                p.PoDate,
                p.GrandTotal,
                p.PaidAmount,
                p.BalanceAmount,
                p.BalanceAmount <= 0m ? "Settled" : (p.PaidAmount > 0m ? "Partial" : "Unpaid"),
                p.TotalQty,
                p.TotalNetWeight))
            .ToListAsync(ct);

        var soSum = await OrnamentsControllerSupport.LoadSalesOrderItemSummariesAsync(_db, salesBills.Select(b => b.Id), ct);
        var poSum = await OrnamentsControllerSupport.LoadPurchaseOrderItemSummariesAsync(_db, poBills.Select(b => b.Id), ct);

        var combinedBills = salesBills
            .Select(b => soSum.TryGetValue(b.Id, out var m) ? b with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip } : b)
            .Concat(poBills.Select(b => poSum.TryGetValue(b.Id, out var m) ? b with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip } : b))
            .OrderBy(b => b.BillDate)
            .ThenBy(b => b.BillNumber)
            .ToList();

        var enrichedEntries = await OrnamentsControllerSupport.AttachLedgerItemSummariesAsync(_db, entries, ct);

        var reversals = entries.Where(e => e.EntryType == "REVERSAL").ToList();
        var byId = entries.ToDictionary(e => e.Id);

        decimal netCashPaidOrRecv = 0m;
        decimal netAdjustments = 0m;
        foreach (var e in entries)
        {
            if (e.EntryType is "RECEIPT" or "ADVANCE_RECEIPT")
                netCashPaidOrRecv += e.CreditAmount;
            else if (e.EntryType is "PAYMENT" or "ADVANCE_PAYMENT")
                netCashPaidOrRecv += e.DebitAmount;
            else if (e.EntryType == "ADJUSTMENT")
                netAdjustments += e.CreditAmount > 0 ? e.CreditAmount : e.DebitAmount;
            else if (e.EntryType == "REVERSAL" && e.ReferenceId.HasValue && byId.TryGetValue(e.ReferenceId.Value, out var orig))
            {
                if (orig.EntryType == "ADJUSTMENT")
                    netAdjustments -= orig.CreditAmount > 0 ? orig.CreditAmount : orig.DebitAmount;
                else
                    netCashPaidOrRecv -= orig.CreditAmount > 0 ? orig.CreditAmount : orig.DebitAmount;
            }
        }

        var totalSales = salesBills.Sum(b => b.GrandTotal);
        var totalPurchase = poBills.Sum(b => b.GrandTotal);

        var partyDto = new OrnamentPartyDto(
            party.Id, party.BranchId, party.Branch?.Name, party.PartyType, party.PartyCode,
            party.FullName, party.CompanyName, party.Mobile, party.WhatsAppPhone, party.Email,
            party.Address, party.City, party.State, party.Gstin, party.PanNumber,
            party.CreditLimit, party.OpeningBalance, party.OpeningBalanceType,
            party.CurrentBalance, party.Notes, party.IsActive, party.CreatedAt);

        return Ok(new OrnamentPartyStatementSummaryDto(
            partyDto, totalSales, totalPurchase,
            Math.Max(0m, Math.Round(netCashPaidOrRecv, 2)),
            Math.Max(0m, Math.Round(netAdjustments, 2)),
            party.CurrentBalance, combinedBills, enrichedEntries));
    }

    [HttpPost("voucher")]
    public async Task<ActionResult<OrnamentPartyLedgerEntryDto>> RecordVoucher(
        [FromBody] CreateOrnamentPartyVoucherDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var paidAmount = Math.Round(Math.Max(0m, dto.Amount), 2);
        var adjAmount = Math.Round(Math.Max(0m, dto.AdjustmentAmount), 2);
        if (paidAmount + adjAmount <= 0m)
            return BadRequest(new { message = "Enter a valid payment amount or discount adjustment." });

        var party = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == dto.PartyId, ct);
        if (party == null) return NotFound(new { message = "Selected party not found." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId) ?? party.BranchId;
        var entryDate = dto.EntryDate ?? DateTime.UtcNow;

        bool isAdvanceReceipt = string.Equals(dto.VoucherType, "ADVANCE_RECEIPT", StringComparison.OrdinalIgnoreCase);
        bool isAdvancePayment = string.Equals(dto.VoucherType, "ADVANCE_PAYMENT", StringComparison.OrdinalIgnoreCase);

        bool isCustomerSettlement = isAdvanceReceipt
            || string.Equals(dto.VoucherType, "RECEIPT", StringComparison.OrdinalIgnoreCase)
            || (string.Equals(dto.VoucherType, "ADJUSTMENT", StringComparison.OrdinalIgnoreCase)
                && (!string.Equals(party.PartyType, "Supplier", StringComparison.OrdinalIgnoreCase) && party.CurrentBalance >= 0m
                    || string.Equals(party.PartyType, "Customer", StringComparison.OrdinalIgnoreCase)));

        if (string.Equals(dto.VoucherType, "ADJUSTMENT", StringComparison.OrdinalIgnoreCase) && adjAmount == 0m && paidAmount > 0m)
        {
            adjAmount = paidAmount;
            paidAmount = 0m;
        }

        decimal totalSettled = paidAmount + adjAmount;
        List<(string BillNumber, decimal SettledAmount)> fifoAllocations = isCustomerSettlement
            ? await OrnamentsControllerSupport.ApplyCustomerReceiptFifoAsync(_db, party, totalSettled, ct)
            : await OrnamentsControllerSupport.ApplySupplierPaymentFifoAsync(_db, party, totalSettled, ct);

        decimal allocatedToOpenBills = fifoAllocations.Sum(a => a.SettledAmount);
        decimal excessAdvance = Math.Max(0m, Math.Round(totalSettled - allocatedToOpenBills, 2));

        string fifoSummary = fifoAllocations.Count > 0
            ? " [FIFO: " + string.Join(", ", fifoAllocations.Select(a => $"{a.BillNumber} ₹{a.SettledAmount:N0}"))
              + (excessAdvance > 0m ? $" + Advance ₹{excessAdvance:N0}" : "") + "]"
            : (excessAdvance > 0m ? $" [Advance Credit FIFO: ₹{excessAdvance:N0}]" : string.Empty);

        string lastVoucherNo = string.Empty;

        if (paidAmount > 0m)
        {
            string entryType = isAdvanceReceipt
                ? "ADVANCE_RECEIPT"
                : isAdvancePayment
                    ? "ADVANCE_PAYMENT"
                    : (isCustomerSettlement ? "RECEIPT" : "PAYMENT");

            string prefix = (isAdvanceReceipt || isAdvancePayment) ? "ADV" : (isCustomerSettlement ? "RCP" : "PAY");
            var voucherNo = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, prefix, ct);
            lastVoucherNo = voucherNo;

            var narration = string.IsNullOrWhiteSpace(dto.Narration)
                ? (isCustomerSettlement
                    ? (isAdvanceReceipt ? $"Advance received from {party.FullName}" : $"Payment received from {party.FullName}")
                    : (isAdvancePayment ? $"Advance paid to {party.FullName}" : $"Payment paid to {party.FullName}"))
                : dto.Narration.Trim();

            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, effBranch, party,
                entryType, voucherNo, party.Id,
                isCustomerSettlement ? 0m : paidAmount,
                isCustomerSettlement ? paidAmount : 0m,
                dto.PaymentMode, dto.TransactionRef,
                narration + fifoSummary,
                _currentUser.Username, entryDate);
        }

        if (adjAmount > 0m)
        {
            var adjVoucherNo = await OrnamentsControllerSupport.NextVoucherNumberAsync(
                _db, _currentUser.TenantId, effBranch, "ADJ", ct);
            lastVoucherNo = adjVoucherNo;

            var adjNarration = string.IsNullOrWhiteSpace(dto.Narration)
                ? (isCustomerSettlement
                    ? $"Dues discount / settlement adjustment for {party.FullName}"
                    : $"Purchase rebate / extra adjustment with {party.FullName}")
                : $"Adjustment: {dto.Narration.Trim()}";

            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, effBranch, party,
                "ADJUSTMENT", adjVoucherNo, party.Id,
                isCustomerSettlement ? 0m : adjAmount,
                isCustomerSettlement ? adjAmount : 0m,
                "Adjustment", dto.TransactionRef,
                adjNarration + (paidAmount <= 0m ? fifoSummary : string.Empty),
                _currentUser.Username, paidAmount > 0m ? entryDate.AddMilliseconds(5) : entryDate);
        }

        await _db.SaveChangesAsync(ct);

        await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, party, ct);
        await _db.SaveChangesAsync(ct);

        var latest = await _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Where(l => l.VoucherNumber == lastVoucherNo && l.PartyId == party.Id)
            .OrderByDescending(l => l.EntryDate)
            .ThenByDescending(l => l.Id)
            .FirstAsync(ct);

        return Ok(new OrnamentPartyLedgerEntryDto(
            latest.Id, latest.BranchId, party.Id, party.FullName, party.PartyType, party.Mobile,
            latest.EntryType, latest.VoucherNumber, latest.ReferenceId,
            latest.DebitAmount, latest.CreditAmount, latest.RunningBalance,
            latest.PaymentMode, latest.TransactionRef, latest.Narration, latest.EntryDate, latest.CreatedByName));
    }

    [HttpPost("reverse")]
    public async Task<ActionResult<OrnamentPartyLedgerEntryDto>> ReverseVoucher(
        [FromBody] ReverseOrnamentVoucherDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var orig = await _db.OrnamentPartyLedgers
            .Include(l => l.Party)
            .FirstOrDefaultAsync(l => l.Id == dto.VoucherLedgerId, ct);

        if (orig == null)
            return NotFound(new { message = "Voucher ledger entry not found." });

        if (!ReversibleEntryTypes.Contains(orig.EntryType))
            return BadRequest(new { message = $"Entries of type '{orig.EntryType}' cannot be reversed directly." });

        bool alreadyReversed = await _db.OrnamentPartyLedgers
            .AsNoTracking()
            .AnyAsync(l => l.EntryType == "REVERSAL" && l.ReferenceId == orig.Id, ct);

        if (alreadyReversed)
            return BadRequest(new { message = $"Voucher {orig.VoucherNumber} has already been reversed." });

        var party = orig.Party ?? await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == orig.PartyId, ct);
        if (party == null) return NotFound(new { message = "Party not found." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId) ?? orig.BranchId ?? party.BranchId;
        var revVoucherNo = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "REV", ct);
        var reasonText = string.IsNullOrWhiteSpace(dto.Reason) ? "Incorrect payment entry reversed" : dto.Reason.Trim();

        OrnamentsControllerSupport.PostPartyLedgerEntry(
            _db, _currentUser.TenantId, effBranch, party,
            "REVERSAL", revVoucherNo, orig.Id,
            orig.CreditAmount,
            orig.DebitAmount,
            "Reversal", orig.VoucherNumber,
            $"REVERSAL of {orig.VoucherNumber} ({orig.EntryType} ₹{Math.Max(orig.CreditAmount, orig.DebitAmount):N2}): {reasonText}",
            _currentUser.Username, DateTime.UtcNow);

        await _db.SaveChangesAsync(ct);

        await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, party, ct);
        await _db.SaveChangesAsync(ct);

        var latest = await _db.OrnamentPartyLedgers
            .AsNoTracking()
            .Where(l => l.VoucherNumber == revVoucherNo && l.PartyId == party.Id)
            .OrderByDescending(l => l.EntryDate)
            .ThenByDescending(l => l.Id)
            .FirstAsync(ct);

        return Ok(new OrnamentPartyLedgerEntryDto(
            latest.Id, latest.BranchId, party.Id, party.FullName, party.PartyType, party.Mobile,
            latest.EntryType, latest.VoucherNumber, latest.ReferenceId,
            latest.DebitAmount, latest.CreditAmount, latest.RunningBalance,
            latest.PaymentMode, latest.TransactionRef, latest.Narration, latest.EntryDate, latest.CreatedByName));
    }
}
