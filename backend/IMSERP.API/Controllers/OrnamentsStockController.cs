using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-stock")]
public class OrnamentsStockController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public OrnamentsStockController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet("movements")]
    public async Task<ActionResult<List<OrnamentStockMovementDto>>> GetMovements(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? itemId = null,
        [FromQuery] string? movementType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentStockMovements
            .AsNoTracking()
            .Include(m => m.OrnamentItem)
            .AsQueryable();

        query = ApplyMovementItemFilters(query, effBranch, itemId, metalType: null, categoryName: null, purity: null, vaultLocation: null, missingHuidOnly: null);
        var (movStartUtc, movEndUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        if (movStartUtc.HasValue) query = query.Where(m => m.MovementDate >= movStartUtc.Value);
        if (movEndUtc.HasValue) query = query.Where(m => m.MovementDate < movEndUtc.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(m =>
                m.ReferenceNumber.ToLower().Contains(term) ||
                (m.OrnamentItem != null && (m.OrnamentItem.ItemName.ToLower().Contains(term) || m.OrnamentItem.ItemCode.ToLower().Contains(term))));
        }

        var rows = await query
            .OrderByDescending(m => m.MovementDate)
            .Take(250)
            .Select(m => new OrnamentStockMovementDto(
                m.Id, m.BranchId, m.OrnamentItemId,
                m.OrnamentItem != null ? m.OrnamentItem.ItemName : "Item",
                m.OrnamentItem != null ? m.OrnamentItem.ItemCode : "",
                m.OrnamentItem != null ? m.OrnamentItem.MetalType : "",
                m.OrnamentItem != null ? m.OrnamentItem.Purity : "",
                m.MovementType, m.ReferenceType, m.ReferenceNumber,
                m.QtyChange, m.GrossWeightChange, m.NetWeightChange,
                m.BalanceQty, m.BalanceNetWeight, m.RatePerGram, m.Notes, m.CreatedByName, m.MovementDate, m.ReferenceId,
                null, null, 0m, m.OrnamentItem != null ? m.OrnamentItem.LocationVault : null))
            .ToListAsync(ct);

        rows = await AttachMovementPartyContextAsync(rows, ct);
        return Ok(rows);
    }

    [HttpGet("movements/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentStockMovementDto>>> GetMovementsPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? itemId = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? categoryName = null,
        [FromQuery] string? purity = null,
        [FromQuery] string? vaultLocation = null,
        [FromQuery] bool? missingHuidOnly = null,
        [FromQuery] string? movementType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? trailSearch = null,
        [FromQuery] string? sortBy = "movementDate",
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
        var query = _db.OrnamentStockMovements
            .AsNoTracking()
            .Include(m => m.OrnamentItem)
                .ThenInclude(i => i!.Category)
            .AsQueryable();

        query = ApplyMovementItemFilters(query, effBranch, itemId, metalType, categoryName, purity, vaultLocation, missingHuidOnly);
        if (!string.IsNullOrWhiteSpace(movementType) && movementType != "All")
            query = query.Where(m => m.MovementType == movementType);
        var (pagedStartUtc, pagedEndUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        if (pagedStartUtc.HasValue) query = query.Where(m => m.MovementDate >= pagedStartUtc.Value);
        if (pagedEndUtc.HasValue) query = query.Where(m => m.MovementDate < pagedEndUtc.Value);
        foreach (var rawSearch in new[] { search, trailSearch })
        {
            if (string.IsNullOrWhiteSpace(rawSearch)) continue;
            var term = rawSearch.Trim().ToLower();
            query = query.Where(m =>
                m.ReferenceNumber.ToLower().Contains(term) ||
                m.MovementType.ToLower().Contains(term) ||
                m.ReferenceType.ToLower().Contains(term) ||
                (m.Notes != null && m.Notes.ToLower().Contains(term)) ||
                (m.CreatedByName != null && m.CreatedByName.ToLower().Contains(term)) ||
                (m.OrnamentItem != null && (
                    m.OrnamentItem.ItemName.ToLower().Contains(term) ||
                    m.OrnamentItem.ItemCode.ToLower().Contains(term) ||
                    m.OrnamentItem.MetalType.ToLower().Contains(term) ||
                    m.OrnamentItem.Purity.ToLower().Contains(term) ||
                    (m.OrnamentItem.HuidCode != null && m.OrnamentItem.HuidCode.ToLower().Contains(term)) ||
                    (m.OrnamentItem.Barcode != null && m.OrnamentItem.Barcode.ToLower().Contains(term)) ||
                    (m.OrnamentItem.LocationVault != null && m.OrnamentItem.LocationVault.ToLower().Contains(term)))));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "itemname" => sortDescending
                ? query.OrderByDescending(m => m.OrnamentItem != null ? m.OrnamentItem.ItemName : "")
                : query.OrderBy(m => m.OrnamentItem != null ? m.OrnamentItem.ItemName : ""),
            "movementtype" => sortDescending ? query.OrderByDescending(m => m.MovementType) : query.OrderBy(m => m.MovementType),
            "referencenumber" => sortDescending ? query.OrderByDescending(m => m.ReferenceNumber) : query.OrderBy(m => m.ReferenceNumber),
            "qtychange" => sortDescending ? query.OrderByDescending(m => m.QtyChange) : query.OrderBy(m => m.QtyChange),
            "netweightchange" => sortDescending ? query.OrderByDescending(m => m.NetWeightChange) : query.OrderBy(m => m.NetWeightChange),
            "balancenetweight" => sortDescending ? query.OrderByDescending(m => m.BalanceNetWeight) : query.OrderBy(m => m.BalanceNetWeight),
            _ => sortDescending ? query.OrderByDescending(m => m.MovementDate).ThenByDescending(m => m.Id) : query.OrderBy(m => m.MovementDate).ThenBy(m => m.Id)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new OrnamentStockMovementDto(
                m.Id, m.BranchId, m.OrnamentItemId,
                m.OrnamentItem != null ? m.OrnamentItem.ItemName : "Item",
                m.OrnamentItem != null ? m.OrnamentItem.ItemCode : "",
                m.OrnamentItem != null ? m.OrnamentItem.MetalType : "",
                m.OrnamentItem != null ? m.OrnamentItem.Purity : "",
                m.MovementType, m.ReferenceType, m.ReferenceNumber,
                m.QtyChange, m.GrossWeightChange, m.NetWeightChange,
                m.BalanceQty, m.BalanceNetWeight, m.RatePerGram, m.Notes, m.CreatedByName, m.MovementDate, m.ReferenceId,
                null, null, 0m, m.OrnamentItem != null ? m.OrnamentItem.LocationVault : null))
            .ToListAsync(ct);

        items = await AttachMovementPartyContextAsync(items, ct);
        return Ok(new PagedResultDto<OrnamentStockMovementDto>(items, totalCount, pageNumber, pageSize));
    }

    [HttpPost("adjust")]
    public async Task<ActionResult> AdjustStock(
        [FromBody] OrnamentStockAdjustmentDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var item = await _db.OrnamentItems.FirstOrDefaultAsync(i => i.Id == dto.OrnamentItemId, ct);
        if (item == null) return NotFound(new { message = "Ornament item not found." });

        if (item.CurrentQty + dto.QtyChange < 0)
            return BadRequest(new { message = $"Qty adjustment cannot reduce stock below 0 (Available: {item.CurrentQty} pcs)." });
        if (item.CurrentNetWeight + dto.NetWeightChange < -0.001m)
            return BadRequest(new { message = $"Net weight cannot go below 0 (Available: {item.CurrentNetWeight:F3}g)." });
        if (item.CurrentGrossWeight + dto.GrossWeightChange < -0.001m)
            return BadRequest(new { message = $"Gross weight cannot go below 0 (Available: {item.CurrentGrossWeight:F3}g)." });
        if (item.CurrentStoneWeight + dto.StoneWeightChange < -0.001m)
            return BadRequest(new { message = $"Stone weight cannot go below 0 (Available: {item.CurrentStoneWeight:F3}g)." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId) ?? item.BranchId;
        var adjNo = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "ADJ", ct);

        OrnamentsControllerSupport.ApplyStockChange(
            _db, _currentUser.TenantId, effBranch, item,
            "ADJUSTMENT", "ManualAudit", item.Id, adjNo,
            dto.QtyChange, dto.GrossWeightChange, dto.StoneWeightChange, dto.NetWeightChange,
            item.DefaultRatePerGram, string.IsNullOrWhiteSpace(dto.Notes) ? "Vault audit adjustment" : dto.Notes.Trim(),
            _currentUser.Username);

        await _db.SaveChangesAsync(ct);
        return Ok(new { message = $"Stock adjusted ({adjNo}). New Balance: {item.CurrentQty} pcs / {item.CurrentNetWeight:F3}g." });
    }

    [HttpPost("bulk-adjust")]
    public async Task<ActionResult> BulkAdjustStock(
        [FromBody] BulkOrnamentStockAdjustmentDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var activeLines = (dto.Entries ?? [])
            .Where(e => e.QtyChange != 0 || Math.Abs(e.NetWeightChange) > 0.0005m || Math.Abs(e.GrossWeightChange) > 0.0005m)
            .ToList();

        if (activeLines.Count == 0)
            return BadRequest(new { message = "No physical stock variances detected to apply." });

        var itemIds = activeLines.Select(e => e.OrnamentItemId).Distinct().ToList();
        var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

        foreach (var line in activeLines)
        {
            if (!itemMap.TryGetValue(line.OrnamentItemId, out var it))
                return BadRequest(new { message = "One or more selected ornament items were not found." });
            if (it.CurrentQty + line.QtyChange < 0)
                return BadRequest(new { message = $"Physical qty cannot reduce {it.ItemName} below 0." });
            if (it.CurrentNetWeight + line.NetWeightChange < -0.001m)
                return BadRequest(new { message = $"Physical net weight cannot reduce {it.ItemName} below 0." });
            if (it.CurrentGrossWeight + line.GrossWeightChange < -0.001m)
                return BadRequest(new { message = $"Physical gross weight cannot reduce {it.ItemName} below 0." });
        }

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId)
            ?? itemMap.Values.Select(x => x.BranchId).FirstOrDefault();
        var batchAdjNo = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "ADJ", ct);
        var defaultBatchNote = string.IsNullOrWhiteSpace(dto.BatchNotes)
            ? "Counter Physical Stock Tally Audit"
            : dto.BatchNotes.Trim();

        foreach (var line in activeLines)
        {
            var item = itemMap[line.OrnamentItemId];
            var noteText = string.IsNullOrWhiteSpace(line.Notes)
                ? defaultBatchNote
                : $"{defaultBatchNote}: {line.Notes.Trim()}";

            OrnamentsControllerSupport.ApplyStockChange(
                _db, _currentUser.TenantId, item.BranchId ?? effBranch, item,
                "ADJUSTMENT", "PhysicalTally", item.Id, batchAdjNo,
                line.QtyChange, line.GrossWeightChange, line.StoneWeightChange, line.NetWeightChange,
                item.DefaultRatePerGram, noteText, _currentUser.Username);
        }

        await _db.SaveChangesAsync(ct);
        return Ok(new
        {
            voucherNumber = batchAdjNo,
            adjustedCount = activeLines.Count,
            message = $"Physical tally audit ({batchAdjNo}) applied cleanly across {activeLines.Count} ornament(s)."
        });
    }

    [HttpGet("old-gold/paged")]
    public async Task<ActionResult<OrnamentOldGoldSummaryPagedDto>> GetOldGoldExchangePaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "orderDate",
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
        var query = _db.OrnamentSalesOrders
            .AsNoTracking()
            .Include(s => s.Customer)
            .Where(s => s.Status != "Cancelled" && (s.OldGoldExchangeWeight > 0m || s.OldGoldExchangeAmount > 0m));

        if (effBranch.HasValue) query = query.Where(s => s.BranchId == effBranch.Value);
        var (startUtc, endUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        if (startUtc.HasValue) query = query.Where(s => s.OrderDate >= startUtc.Value);
        if (endUtc.HasValue) query = query.Where(s => s.OrderDate < endUtc.Value);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(s =>
                s.InvoiceNumber.ToLower().Contains(term) ||
                s.SoNumber.ToLower().Contains(term) ||
                (s.Remarks != null && s.Remarks.ToLower().Contains(term)) ||
                (s.Customer != null && (s.Customer.FullName.ToLower().Contains(term) || s.Customer.Mobile.ToLower().Contains(term))));
        }

        var totalCount = await query.CountAsync(ct);
        var totalWeight = totalCount > 0 ? await query.SumAsync(s => s.OldGoldExchangeWeight, ct) : 0m;
        var totalAmount = totalCount > 0 ? await query.SumAsync(s => s.OldGoldExchangeAmount, ct) : 0m;

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "invoicenumber" => sortDescending ? query.OrderByDescending(s => s.InvoiceNumber) : query.OrderBy(s => s.InvoiceNumber),
            "customername" => sortDescending
                ? query.OrderByDescending(s => s.Customer != null ? s.Customer.FullName : "")
                : query.OrderBy(s => s.Customer != null ? s.Customer.FullName : ""),
            "oldgoldweightgrams" => sortDescending ? query.OrderByDescending(s => s.OldGoldExchangeWeight) : query.OrderBy(s => s.OldGoldExchangeWeight),
            "oldgoldamount" => sortDescending ? query.OrderByDescending(s => s.OldGoldExchangeAmount) : query.OrderBy(s => s.OldGoldExchangeAmount),
            _ => sortDescending ? query.OrderByDescending(s => s.OrderDate) : query.OrderBy(s => s.OrderDate)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new OrnamentOldGoldExchangeRowDto(
                s.Id,
                s.InvoiceNumber,
                s.SoNumber,
                s.OrderDate,
                s.CustomerId,
                s.Customer != null ? s.Customer.FullName : "Customer",
                s.Customer != null ? s.Customer.Mobile : null,
                s.OldGoldExchangeWeight,
                s.OldGoldExchangeAmount,
                s.GrandTotal,
                s.SalesPersonName,
                s.Remarks))
            .ToListAsync(ct);

        return Ok(new OrnamentOldGoldSummaryPagedDto(
            items, totalCount, pageNumber, pageSize,
            Math.Round(totalWeight, 3), Math.Round(totalAmount, 2)));
    }

    [HttpGet("analytics/paged")]
    public async Task<ActionResult<OrnamentStockRegisterPagedDto>> GetStockAnalyticsPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? categoryName = null,
        [FromQuery] string? purity = null,
        [FromQuery] string? vaultLocation = null,
        [FromQuery] string? stockStatus = null,
        [FromQuery] bool? missingHuidOnly = null,
        [FromQuery] int? minUnsoldDays = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] int lowStockBelowQty = 5,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "currentQty",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        pageNumber = Math.Max(1, pageNumber);
        pageSize = Math.Clamp(pageSize, 5, 200);
        int threshold = Math.Clamp(lowStockBelowQty, 0, 1000);
        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var rateLookup = await OrnamentsControllerSupport.GetLatestRateLookupAsync(_db, effBranch, ct);

        var branchItemsQuery = _db.OrnamentItems
            .AsNoTracking()
            .Include(i => i.Branch)
            .Include(i => i.Category)
            .Where(i => i.IsActive)
            .AsQueryable();

        if (effBranch.HasValue) branchItemsQuery = branchItemsQuery.Where(i => i.BranchId == effBranch.Value);

        var allBranchOptionData = await branchItemsQuery
            .Select(i => new
            {
                CategoryName = i.Category != null ? i.Category.Name : null,
                i.Purity,
                i.LocationVault
            })
            .ToListAsync(ct);

        var availableCategories = allBranchOptionData
            .Select(x => x.CategoryName?.Trim())
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(x => x)
            .ToList();

        var availablePurities = allBranchOptionData
            .Select(x => x.Purity?.Trim())
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(x => x)
            .ToList();

        var registeredRacks = await _db.OrnamentRacks.AsNoTracking()
            .Where(r => r.IsActive && (!effBranch.HasValue || r.BranchId == null || r.BranchId == effBranch.Value))
            .Select(r => string.IsNullOrWhiteSpace(r.RackCode) ? r.Name.Trim() : (r.RackCode.Trim() + " • " + r.Name.Trim()))
            .ToListAsync(ct);

        var availableVaults = allBranchOptionData
            .Select(x => x.LocationVault?.Trim())
            .Concat(registeredRacks)
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(x => x)
            .ToList();

        var itemsQuery = branchItemsQuery;
        if (!string.IsNullOrWhiteSpace(metalType) && metalType != "All")
            itemsQuery = itemsQuery.Where(i => i.MetalType == metalType);
        if (!string.IsNullOrWhiteSpace(categoryName) && categoryName != "All")
            itemsQuery = itemsQuery.Where(i => i.Category != null && i.Category.Name == categoryName);
        if (!string.IsNullOrWhiteSpace(purity) && purity != "All")
            itemsQuery = itemsQuery.Where(i => i.Purity == purity);
        if (!string.IsNullOrWhiteSpace(vaultLocation) && vaultLocation != "All")
            itemsQuery = itemsQuery.Where(i => i.LocationVault == vaultLocation);
        if (missingHuidOnly == true)
            itemsQuery = itemsQuery.Where(i => string.IsNullOrWhiteSpace(i.HuidCode));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            itemsQuery = itemsQuery.Where(i =>
                i.ItemName.ToLower().Contains(term) ||
                i.ItemCode.ToLower().Contains(term) ||
                i.MetalType.ToLower().Contains(term) ||
                i.Purity.ToLower().Contains(term) ||
                (i.HuidCode != null && i.HuidCode.ToLower().Contains(term)) ||
                (i.Barcode != null && i.Barcode.ToLower().Contains(term)) ||
                (i.LocationVault != null && i.LocationVault.ToLower().Contains(term)) ||
                (i.Category != null && i.Category.Name.ToLower().Contains(term)) ||
                _db.OrnamentStockMovements.Any(m =>
                    m.OrnamentItemId == i.Id &&
                    (!effBranch.HasValue || m.BranchId == effBranch.Value) &&
                    m.ReferenceNumber.ToLower().Contains(term)));
        }

        var items = await itemsQuery.ToListAsync(ct);
        var itemIds = items.Select(i => i.Id).ToList();

        var (periodStartUtc, periodEndUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        bool hasPeriodRange = periodStartUtc.HasValue || periodEndUtc.HasValue;

        var movQuery = _db.OrnamentStockMovements
            .AsNoTracking()
            .Where(m => itemIds.Contains(m.OrnamentItemId));

        if (effBranch.HasValue) movQuery = movQuery.Where(m => m.BranchId == effBranch.Value);

        var movements = await movQuery
            .Select(m => new
            {
                m.OrnamentItemId,
                m.MovementType,
                m.ReferenceNumber,
                m.QtyChange,
                m.NetWeightChange,
                m.MovementDate
            })
            .ToListAsync(ct);

        var movMap = movements
            .GroupBy(m => m.OrnamentItemId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var utcNow = DateTime.UtcNow;

        var rows = items.Select(i =>
        {
            var key = $"{i.MetalType.Trim()}::{i.Purity.Trim()}";
            var rate = i.DefaultRatePerGram > 0
                ? i.DefaultRatePerGram
                : (rateLookup.TryGetValue(key, out var r1) ? r1 : (rateLookup.TryGetValue(i.MetalType.Trim(), out var r2) ? r2 : 0m));
            var estVal = Math.Round(i.CurrentNetWeight * rate, 2);

            string status = i.CurrentQty <= 0
                ? "OutOfStock"
                : ((threshold > 0 && i.CurrentQty < threshold) || i.CurrentQty <= i.ReorderLevelQty ? "LowStock" : "Healthy");

            var allList = movMap.GetValueOrDefault(i.Id);
            int allQtyDelta = allList?.Sum(x => x.QtyChange) ?? 0;
            decimal allWtDelta = allList?.Sum(x => x.NetWeightChange) ?? 0m;
            int residualQty = i.CurrentQty - allQtyDelta;
            decimal residualWt = i.CurrentNetWeight - allWtDelta;

            var periodList = allList?.Where(x =>
                (!periodStartUtc.HasValue || x.MovementDate >= periodStartUtc.Value) &&
                (!periodEndUtc.HasValue || x.MovementDate < periodEndUtc.Value)).ToList();

            int openingQty;
            decimal openingWt;
            int periodClosingQty;
            decimal periodClosingWt;

            if (periodStartUtc.HasValue)
            {
                int beforeQty = allList?.Where(x => x.MovementDate < periodStartUtc.Value).Sum(x => x.QtyChange) ?? 0;
                decimal beforeWt = allList?.Where(x => x.MovementDate < periodStartUtc.Value).Sum(x => x.NetWeightChange) ?? 0m;
                openingQty = residualQty + beforeQty;
                openingWt = Math.Round(residualWt + beforeWt, 3);
                periodClosingQty = openingQty + (periodList?.Sum(x => x.QtyChange) ?? 0);
                periodClosingWt = Math.Round(openingWt + (periodList?.Sum(x => x.NetWeightChange) ?? 0m), 3);
            }
            else
            {
                int openingMovQty = periodList?.Where(x => x.MovementType == "OPENING").Sum(x => x.QtyChange) ?? 0;
                decimal openingMovWt = periodList?.Where(x => x.MovementType == "OPENING").Sum(x => x.NetWeightChange) ?? 0m;
                openingQty = residualQty + openingMovQty;
                openingWt = Math.Round(residualWt + openingMovWt, 3);
                periodClosingQty = openingQty + (periodList?.Where(x => x.MovementType != "OPENING").Sum(x => x.QtyChange) ?? 0);
                periodClosingWt = Math.Round(openingWt + (periodList?.Where(x => x.MovementType != "OPENING").Sum(x => x.NetWeightChange) ?? 0m), 3);
            }

            int rawPoQty = periodList?.Where(x => x.MovementType == "PO_IN").Sum(x => Math.Max(0, x.QtyChange)) ?? 0;
            decimal rawPoWt = periodList?.Where(x => x.MovementType == "PO_IN").Sum(x => Math.Max(0m, x.NetWeightChange)) ?? 0m;
            int cancelOutQty = periodList?.Where(x => x.MovementType == "CANCEL_OUT").Sum(x => Math.Max(0, -x.QtyChange)) ?? 0;
            decimal cancelOutWt = periodList?.Where(x => x.MovementType == "CANCEL_OUT").Sum(x => Math.Max(0m, -x.NetWeightChange)) ?? 0m;

            int rawSoQty = periodList?.Where(x => x.MovementType == "SO_OUT").Sum(x => Math.Max(0, -x.QtyChange)) ?? 0;
            decimal rawSoWt = periodList?.Where(x => x.MovementType == "SO_OUT").Sum(x => Math.Max(0m, -x.NetWeightChange)) ?? 0m;
            int cancelInQty = periodList?.Where(x => x.MovementType == "CANCEL_IN").Sum(x => Math.Max(0, x.QtyChange)) ?? 0;
            decimal cancelInWt = periodList?.Where(x => x.MovementType == "CANCEL_IN").Sum(x => Math.Max(0m, x.NetWeightChange)) ?? 0m;

            int prQty = periodList?.Where(x => x.MovementType == "PR_OUT").Sum(x => Math.Max(0, -x.QtyChange)) ?? 0;
            decimal prWt = periodList?.Where(x => x.MovementType == "PR_OUT").Sum(x => Math.Max(0m, -x.NetWeightChange)) ?? 0m;
            int srQty = periodList?.Where(x => x.MovementType == "SR_IN").Sum(x => Math.Max(0, x.QtyChange)) ?? 0;
            decimal srWt = periodList?.Where(x => x.MovementType == "SR_IN").Sum(x => Math.Max(0m, x.NetWeightChange)) ?? 0m;

            int adjQty = periodList?.Where(x => x.MovementType == "ADJUSTMENT").Sum(x => x.QtyChange) ?? 0;
            decimal adjWt = Math.Round(periodList?.Where(x => x.MovementType == "ADJUSTMENT").Sum(x => x.NetWeightChange) ?? 0m, 3);

            var last = (periodList ?? allList)?.OrderByDescending(x => x.MovementDate).FirstOrDefault();
            var lastSoldDate = allList?
                .Where(x => x.MovementType == "SO_OUT")
                .OrderByDescending(x => x.MovementDate)
                .Select(x => (DateTime?)x.MovementDate)
                .FirstOrDefault();
            var lastInDate = allList?
                .Where(x => x.MovementType == "PO_IN" || x.MovementType == "OPENING" || x.MovementType == "SR_IN")
                .OrderByDescending(x => x.MovementDate)
                .Select(x => (DateTime?)x.MovementDate)
                .FirstOrDefault();

            int? unsoldDays = i.CurrentQty > 0
                ? Math.Max(0, (int)(utcNow - (lastSoldDate ?? lastInDate ?? i.CreatedAt)).TotalDays)
                : null;
            bool isMissingHuid = string.IsNullOrWhiteSpace(i.HuidCode);

            return new OrnamentStockAnalyticsItemDto(
                i.Id, i.BranchId, i.Branch?.Name, i.Category?.Name,
                i.ItemCode, i.HuidCode, i.Barcode, i.ItemName, i.MetalType, i.Purity, i.Unit, i.HsnCode,
                rate, i.MakingChargeType, i.MakingChargeValue, i.GstPercent, i.LocationVault,
                i.CurrentQty, i.CurrentGrossWeight, i.CurrentStoneWeight, i.CurrentNetWeight,
                i.ReorderLevelQty, estVal, status,
                Math.Max(0, rawPoQty - cancelOutQty),
                Math.Round(Math.Max(0m, rawPoWt - cancelOutWt), 3),
                Math.Max(0, rawSoQty - cancelInQty),
                Math.Round(Math.Max(0m, rawSoWt - cancelInWt), 3),
                prQty, Math.Round(prWt, 3),
                srQty, Math.Round(srWt, 3),
                last?.MovementType, last?.ReferenceNumber, last?.MovementDate,
                openingQty, openingWt,
                periodClosingQty, periodClosingWt,
                adjQty, adjWt,
                lastSoldDate, unsoldDays, isMissingHuid);
        }).ToList();

        var purityBreakdown = rows
            .GroupBy(r => new { r.MetalType, r.Purity })
            .Select(g => new OrnamentPurityWeightSummaryDto(
                g.Key.MetalType,
                g.Key.Purity,
                g.Count(),
                g.Sum(x => x.CurrentQty),
                Math.Round(g.Sum(x => x.CurrentNetWeight), 3),
                Math.Round(g.Sum(x => x.EstimatedValuation), 2)))
            .OrderByDescending(p => p.TotalNetWeightGrams)
            .ToList();

        var rackBreakdown = rows
            .GroupBy(r => string.IsNullOrWhiteSpace(r.LocationVault) ? "Unassigned Rack" : r.LocationVault!.Trim())
            .Select(g => new OrnamentRackStockSummaryDto(
                g.Key,
                g.Count(),
                g.Sum(x => x.CurrentQty),
                Math.Round(g.Sum(x => x.CurrentNetWeight), 3),
                Math.Round(g.Sum(x => x.EstimatedValuation), 2)))
            .OrderByDescending(r => r.TotalNetWeightGrams)
            .ToList();

        int outCount = rows.Count(r => r.StockStatus == "OutOfStock");
        int lowCount = rows.Count(r => r.StockStatus == "LowStock");
        int healthyCount = rows.Count(r => r.StockStatus == "Healthy");
        int slowMovingCount = rows.Count(r => r.CurrentQty > 0 && r.UnsoldDays.HasValue && r.UnsoldDays.Value >= 30);
        int missingHuidCount = rows.Count(r => r.IsMissingHuid);

        int totalInStock = rows.Sum(r => r.CurrentQty);
        decimal totalNetWt = Math.Round(rows.Sum(r => r.CurrentNetWeight), 3);
        decimal totalVal = Math.Round(rows.Sum(r => r.EstimatedValuation), 2);
        int totPoQty = rows.Sum(r => r.PurchasedQty);
        decimal totPoWt = Math.Round(rows.Sum(r => r.PurchasedNetWeight), 3);
        int totSoQty = rows.Sum(r => r.SoldOutQty);
        decimal totSoWt = Math.Round(rows.Sum(r => r.SoldOutNetWeight), 3);
        int totPrQty = rows.Sum(r => r.PurchaseReturnedQty);
        int totSrQty = rows.Sum(r => r.SaleReturnedQty);

        if (!string.IsNullOrWhiteSpace(stockStatus) && stockStatus != "All")
        {
            if (string.Equals(stockStatus, "SlowMoving", StringComparison.OrdinalIgnoreCase))
                rows = rows.Where(r => r.CurrentQty > 0 && r.UnsoldDays.HasValue && r.UnsoldDays.Value >= 30).ToList();
            else if (string.Equals(stockStatus, "MissingHuid", StringComparison.OrdinalIgnoreCase))
                rows = rows.Where(r => r.IsMissingHuid).ToList();
            else
                rows = rows.Where(r => string.Equals(r.StockStatus, stockStatus, StringComparison.OrdinalIgnoreCase)).ToList();
        }
        if (minUnsoldDays.HasValue && minUnsoldDays.Value > 0)
        {
            rows = rows.Where(r => r.CurrentQty > 0 && r.UnsoldDays.HasValue && r.UnsoldDays.Value >= minUnsoldDays.Value).ToList();
        }

        IEnumerable<OrnamentStockAnalyticsItemDto> ordered = (sortBy ?? "").ToLowerInvariant() switch
        {
            "itemname" => sortDescending ? rows.OrderByDescending(r => r.ItemName) : rows.OrderBy(r => r.ItemName),
            "purity" => sortDescending ? rows.OrderByDescending(r => r.Purity) : rows.OrderBy(r => r.Purity),
            "currentnetweight" => sortDescending ? rows.OrderByDescending(r => r.CurrentNetWeight) : rows.OrderBy(r => r.CurrentNetWeight),
            "estimatedvaluation" => sortDescending ? rows.OrderByDescending(r => r.EstimatedValuation) : rows.OrderBy(r => r.EstimatedValuation),
            "purchasedqty" => sortDescending ? rows.OrderByDescending(r => r.PurchasedQty) : rows.OrderBy(r => r.PurchasedQty),
            "soldoutqty" => sortDescending ? rows.OrderByDescending(r => r.SoldOutQty) : rows.OrderBy(r => r.SoldOutQty),
            "openingqty" => sortDescending ? rows.OrderByDescending(r => r.OpeningQty) : rows.OrderBy(r => r.OpeningQty),
            "periodclosingqty" => sortDescending ? rows.OrderByDescending(r => r.PeriodClosingQty) : rows.OrderBy(r => r.PeriodClosingQty),
            "unsolddays" => sortDescending ? rows.OrderByDescending(r => r.UnsoldDays ?? -1) : rows.OrderBy(r => r.UnsoldDays ?? int.MaxValue),
            "lastmovementdate" => sortDescending ? rows.OrderByDescending(r => r.LastMovementDate) : rows.OrderBy(r => r.LastMovementDate),
            _ => sortDescending
                ? rows.OrderByDescending(r => r.CurrentQty).ThenBy(r => r.ItemName)
                : rows.OrderBy(r => r.CurrentQty).ThenBy(r => r.ItemName)
        };

        int totalCount = rows.Count;
        var pageItems = ordered.Skip((pageNumber - 1) * pageSize).Take(pageSize).ToList();

        return Ok(new OrnamentStockRegisterPagedDto(
            pageItems, totalCount, pageNumber, pageSize,
            items.Count, totalInStock, totalNetWt, totalVal,
            outCount, lowCount, healthyCount,
            totPoQty, totPoWt, totSoQty, totSoWt, totPrQty, totSrQty,
            slowMovingCount, missingHuidCount, hasPeriodRange,
            purityBreakdown, availableCategories, availablePurities, availableVaults, rackBreakdown));
    }

    [HttpGet("daily-summary/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentDailyStockSummaryDto>>> GetDailySummaryPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? itemId = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? categoryName = null,
        [FromQuery] string? purity = null,
        [FromQuery] string? vaultLocation = null,
        [FromQuery] bool? missingHuidOnly = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "dateIst",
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

        var query = _db.OrnamentStockMovements
            .AsNoTracking()
            .Include(m => m.OrnamentItem)
                .ThenInclude(i => i!.Category)
            .AsQueryable();

        query = ApplyMovementItemFilters(query, effBranch, itemId, metalType, categoryName, purity, vaultLocation, missingHuidOnly);
        var (dailyStartUtc, dailyEndUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        if (dailyStartUtc.HasValue) query = query.Where(m => m.MovementDate >= dailyStartUtc.Value);
        if (dailyEndUtc.HasValue) query = query.Where(m => m.MovementDate < dailyEndUtc.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(m =>
                m.ReferenceNumber.ToLower().Contains(term) ||
                (m.OrnamentItem != null && (m.OrnamentItem.ItemName.ToLower().Contains(term) || m.OrnamentItem.ItemCode.ToLower().Contains(term))));
        }

        var movements = await query
            .Select(m => new
            {
                m.MovementDate,
                m.MovementType,
                m.ReferenceNumber,
                m.QtyChange,
                m.NetWeightChange,
                ItemName = m.OrnamentItem != null ? m.OrnamentItem.ItemName : "Ornament",
                Purity = m.OrnamentItem != null ? m.OrnamentItem.Purity : ""
            })
            .ToListAsync(ct);

        var grouped = movements
            .GroupBy(m => m.MovementDate.AddHours(5.5).Date)
            .Select(g =>
            {
                var poMoves = g.Where(x => x.MovementType == "PO_IN").ToList();
                var soMoves = g.Where(x => x.MovementType == "SO_OUT").ToList();
                var prMoves = g.Where(x => x.MovementType == "PR_OUT").ToList();
                var srMoves = g.Where(x => x.MovementType == "SR_IN").ToList();

                var itemLines = g
                    .GroupBy(x => new { x.ItemName, x.Purity })
                    .Select(ig => (
                        ig.Key.ItemName,
                        ig.Key.Purity,
                        ig.Sum(z => Math.Abs(z.QtyChange)),
                        Math.Round(ig.Sum(z => Math.Abs(z.NetWeightChange)), 3)))
                    .OrderByDescending(x => x.Item4)
                    .ToList();

                var (summary, tooltip) = OrnamentsControllerSupport.FormatItemsSummary(itemLines);

                return new OrnamentDailyStockSummaryDto(
                    DateIst: g.Key,
                    DateLabel: g.Key.ToString("dd MMM yyyy"),
                    PoBillsCount: poMoves.Select(x => x.ReferenceNumber).Distinct().Count(),
                    PoQty: poMoves.Sum(x => Math.Max(0, x.QtyChange)),
                    PoNetWeight: Math.Round(poMoves.Sum(x => Math.Max(0m, x.NetWeightChange)), 3),
                    SoBillsCount: soMoves.Select(x => x.ReferenceNumber).Distinct().Count(),
                    SoQty: soMoves.Sum(x => Math.Max(0, -x.QtyChange)),
                    SoNetWeight: Math.Round(soMoves.Sum(x => Math.Max(0m, -x.NetWeightChange)), 3),
                    PrCount: prMoves.Select(x => x.ReferenceNumber).Distinct().Count(),
                    PrQty: prMoves.Sum(x => Math.Max(0, -x.QtyChange)),
                    PrNetWeight: Math.Round(prMoves.Sum(x => Math.Max(0m, -x.NetWeightChange)), 3),
                    SrCount: srMoves.Select(x => x.ReferenceNumber).Distinct().Count(),
                    SrQty: srMoves.Sum(x => Math.Max(0, x.QtyChange)),
                    SrNetWeight: Math.Round(srMoves.Sum(x => Math.Max(0m, x.NetWeightChange)), 3),
                    NetQtyDelta: g.Sum(x => x.QtyChange),
                    NetWeightDelta: Math.Round(g.Sum(x => x.NetWeightChange), 3),
                    ItemsSummary: summary,
                    ItemsTooltip: tooltip);
            })
            .ToList();

        IEnumerable<OrnamentDailyStockSummaryDto> ordered = (sortBy ?? "").ToLowerInvariant() switch
        {
            "poqty" => sortDescending ? grouped.OrderByDescending(d => d.PoQty) : grouped.OrderBy(d => d.PoQty),
            "soqty" => sortDescending ? grouped.OrderByDescending(d => d.SoQty) : grouped.OrderBy(d => d.SoQty),
            "prqty" => sortDescending ? grouped.OrderByDescending(d => d.PrQty) : grouped.OrderBy(d => d.PrQty),
            "srqty" => sortDescending ? grouped.OrderByDescending(d => d.SrQty) : grouped.OrderBy(d => d.SrQty),
            "netqtydelta" => sortDescending ? grouped.OrderByDescending(d => d.NetQtyDelta) : grouped.OrderBy(d => d.NetQtyDelta),
            _ => sortDescending ? grouped.OrderByDescending(d => d.DateIst) : grouped.OrderBy(d => d.DateIst)
        };

        int totalCount = grouped.Count;
        var pageItems = ordered.Skip((pageNumber - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new PagedResultDto<OrnamentDailyStockSummaryDto>(pageItems, totalCount, pageNumber, pageSize));
    }

    private static IQueryable<Domain.Entities.OrnamentStockMovement> ApplyMovementItemFilters(
        IQueryable<Domain.Entities.OrnamentStockMovement> query,
        Guid? effBranch,
        Guid? itemId,
        string? metalType,
        string? categoryName,
        string? purity,
        string? vaultLocation,
        bool? missingHuidOnly)
    {
        if (effBranch.HasValue) query = query.Where(m => m.BranchId == effBranch.Value);
        if (itemId.HasValue) query = query.Where(m => m.OrnamentItemId == itemId.Value);
        if (!string.IsNullOrWhiteSpace(metalType) && metalType != "All")
            query = query.Where(m => m.OrnamentItem != null && m.OrnamentItem.MetalType == metalType);
        if (!string.IsNullOrWhiteSpace(categoryName) && categoryName != "All")
            query = query.Where(m => m.OrnamentItem != null && m.OrnamentItem.Category != null && m.OrnamentItem.Category.Name == categoryName);
        if (!string.IsNullOrWhiteSpace(purity) && purity != "All")
            query = query.Where(m => m.OrnamentItem != null && m.OrnamentItem.Purity == purity);
        if (!string.IsNullOrWhiteSpace(vaultLocation) && vaultLocation != "All")
            query = query.Where(m => m.OrnamentItem != null && m.OrnamentItem.LocationVault == vaultLocation);
        if (missingHuidOnly == true)
            query = query.Where(m => m.OrnamentItem != null && string.IsNullOrWhiteSpace(m.OrnamentItem.HuidCode));
        return query;
    }

    private static (DateTime? StartUtc, DateTime? EndUtc) BuildOptionalIstUtcRange(DateTime? fromDate, DateTime? toDate)
    {
        DateTime? startUtc = fromDate.HasValue
            ? DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Unspecified).AddHours(-5.5)
            : null;
        DateTime? endUtc = toDate.HasValue
            ? DateTime.SpecifyKind(toDate.Value.Date.AddDays(1), DateTimeKind.Unspecified).AddHours(-5.5)
            : null;
        return (startUtc, endUtc);
    }

    [HttpGet("vouchers/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentStockVoucherSummaryDto>>> GetStockVouchersPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? itemId = null,
        [FromQuery] string? metalType = null,
        [FromQuery] string? categoryName = null,
        [FromQuery] string? purity = null,
        [FromQuery] string? vaultLocation = null,
        [FromQuery] bool? missingHuidOnly = null,
        [FromQuery] string? movementType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? trailSearch = null,
        [FromQuery] string? sortBy = "movementDate",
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
        var query = _db.OrnamentStockMovements
            .AsNoTracking()
            .Include(m => m.OrnamentItem)
                .ThenInclude(i => i!.Category)
            .AsQueryable();

        query = ApplyMovementItemFilters(query, effBranch, itemId, metalType, categoryName, purity, vaultLocation, missingHuidOnly);
        if (!string.IsNullOrWhiteSpace(movementType) && movementType != "All")
            query = query.Where(m => m.MovementType == movementType);
        var (startUtc, endUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        if (startUtc.HasValue) query = query.Where(m => m.MovementDate >= startUtc.Value);
        if (endUtc.HasValue) query = query.Where(m => m.MovementDate < endUtc.Value);

        var rawMoves = await query
            .OrderByDescending(m => m.MovementDate)
            .ThenByDescending(m => m.Id)
            .Select(m => new OrnamentStockMovementDto(
                m.Id, m.BranchId, m.OrnamentItemId,
                m.OrnamentItem != null ? m.OrnamentItem.ItemName : "Item",
                m.OrnamentItem != null ? m.OrnamentItem.ItemCode : "",
                m.OrnamentItem != null ? m.OrnamentItem.MetalType : "",
                m.OrnamentItem != null ? m.OrnamentItem.Purity : "",
                m.MovementType, m.ReferenceType, m.ReferenceNumber,
                m.QtyChange, m.GrossWeightChange, m.NetWeightChange,
                m.BalanceQty, m.BalanceNetWeight, m.RatePerGram, m.Notes, m.CreatedByName, m.MovementDate, m.ReferenceId,
                null, null, 0m, m.OrnamentItem != null ? m.OrnamentItem.LocationVault : null))
            .ToListAsync(ct);

        rawMoves = await AttachMovementPartyContextAsync(rawMoves, ct);

        foreach (var rawSearch in new[] { search, trailSearch })
        {
            if (string.IsNullOrWhiteSpace(rawSearch)) continue;
            var term = rawSearch.Trim().ToLowerInvariant();
            var matchingVoucherKeys = rawMoves
                .Where(m =>
                    m.ReferenceNumber.ToLowerInvariant().Contains(term) ||
                    m.MovementType.ToLowerInvariant().Contains(term) ||
                    m.ReferenceType.ToLowerInvariant().Contains(term) ||
                    (m.PartyName != null && m.PartyName.ToLowerInvariant().Contains(term)) ||
                    (m.LinkedReferenceNumber != null && m.LinkedReferenceNumber.ToLowerInvariant().Contains(term)) ||
                    (m.Notes != null && m.Notes.ToLowerInvariant().Contains(term)) ||
                    (m.CreatedByName != null && m.CreatedByName.ToLowerInvariant().Contains(term)) ||
                    m.ItemName.ToLowerInvariant().Contains(term) ||
                    m.ItemCode.ToLowerInvariant().Contains(term) ||
                    m.MetalType.ToLowerInvariant().Contains(term) ||
                    m.Purity.ToLowerInvariant().Contains(term))
                .Select(BuildVoucherGroupKey)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            rawMoves = rawMoves.Where(m => matchingVoucherKeys.Contains(BuildVoucherGroupKey(m))).ToList();
        }

        // Load exact header bill totals for PO / SO / SR / PR so voucher summary shows true GrandTotal
        var poIds = rawMoves.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "PurchaseOrder").Select(m => m.ReferenceId!.Value).Distinct().ToList();
        var soIds = rawMoves.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "SalesOrder").Select(m => m.ReferenceId!.Value).Distinct().ToList();
        var srIds = rawMoves.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "SaleReturn").Select(m => m.ReferenceId!.Value).Distinct().ToList();
        var prIds = rawMoves.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "PurchaseReturn").Select(m => m.ReferenceId!.Value).Distinct().ToList();

        var poTotalMap = poIds.Count > 0
            ? await _db.OrnamentPurchaseOrders.AsNoTracking().Where(p => poIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.GrandTotal, ct)
            : new Dictionary<Guid, decimal>();
        var soTotalMap = soIds.Count > 0
            ? await _db.OrnamentSalesOrders.AsNoTracking().Where(s => soIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, s => s.GrandTotal, ct)
            : new Dictionary<Guid, decimal>();
        var srTotalMap = srIds.Count > 0
            ? await _db.OrnamentSaleReturns.AsNoTracking().Where(s => srIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, s => s.GrandTotal, ct)
            : new Dictionary<Guid, decimal>();
        var prTotalMap = prIds.Count > 0
            ? await _db.OrnamentPurchaseReturns.AsNoTracking().Where(p => prIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.GrandTotal, ct)
            : new Dictionary<Guid, decimal>();

        var grouped = rawMoves
            .GroupBy(BuildVoucherGroupKey, StringComparer.OrdinalIgnoreCase)
            .Select(g =>
            {
                var first = g.OrderByDescending(x => x.MovementDate).First();
                int qtyDelta = g.Sum(x => x.QtyChange);
                decimal grossDelta = Math.Round(g.Sum(x => x.GrossWeightChange), 3);
                decimal netDelta = Math.Round(g.Sum(x => x.NetWeightChange), 3);
                string direction = qtyDelta > 0 || (qtyDelta == 0 && netDelta > 0) ? "IN" : "OUT";

                decimal billTotal = 0m;
                if (first.ReferenceId.HasValue)
                {
                    billTotal = first.ReferenceType switch
                    {
                        "PurchaseOrder" => poTotalMap.GetValueOrDefault(first.ReferenceId.Value),
                        "SalesOrder" => soTotalMap.GetValueOrDefault(first.ReferenceId.Value),
                        "SaleReturn" => srTotalMap.GetValueOrDefault(first.ReferenceId.Value),
                        "PurchaseReturn" => prTotalMap.GetValueOrDefault(first.ReferenceId.Value),
                        _ => Math.Round(g.Sum(x => x.LineTotalAmount), 2)
                    };
                }
                if (billTotal <= 0m) billTotal = Math.Round(g.Sum(x => x.LineTotalAmount), 2);

                var lines = g
                    .OrderBy(x => x.ItemName)
                    .Select(x => new OrnamentStockVoucherLineDto(
                        x.Id, x.OrnamentItemId, x.ItemName, x.ItemCode, x.MetalType, x.Purity,
                        x.QtyChange, x.GrossWeightChange, x.NetWeightChange, x.RatePerGram, x.LineTotalAmount,
                        x.BalanceQty, x.BalanceNetWeight, x.Notes, x.LocationVault))
                    .ToList();

                var distinctNames = lines.Select(l => l.ItemName).Where(n => !string.IsNullOrWhiteSpace(n)).Distinct().ToList();
                string preview = distinctNames.Count switch
                {
                    0 => "-",
                    1 => distinctNames[0],
                    2 => $"{distinctNames[0]}, {distinctNames[1]}",
                    _ => $"{distinctNames[0]}, {distinctNames[1]} (+{distinctNames.Count - 2} more)"
                };

                return new OrnamentStockVoucherSummaryDto(
                    g.Key,
                    direction,
                    first.MovementType,
                    first.ReferenceType,
                    first.ReferenceId,
                    string.IsNullOrWhiteSpace(first.ReferenceNumber) ? "-" : first.ReferenceNumber,
                    first.LinkedReferenceNumber,
                    first.PartyName,
                    first.MovementDate,
                    lines.Count,
                    qtyDelta,
                    grossDelta,
                    netDelta,
                    Math.Round(billTotal, 2),
                    first.CreatedByName,
                    preview,
                    lines);
            })
            .ToList();

        IEnumerable<OrnamentStockVoucherSummaryDto> ordered = (sortBy ?? "").ToLowerInvariant() switch
        {
            "referencenumber" => sortDescending ? grouped.OrderByDescending(v => v.ReferenceNumber) : grouped.OrderBy(v => v.ReferenceNumber),
            "partyname" => sortDescending ? grouped.OrderByDescending(v => v.PartyName ?? "") : grouped.OrderBy(v => v.PartyName ?? ""),
            "itemscount" => sortDescending ? grouped.OrderByDescending(v => v.ItemsCount) : grouped.OrderBy(v => v.ItemsCount),
            "totalqtydelta" => sortDescending ? grouped.OrderByDescending(v => v.TotalQtyDelta) : grouped.OrderBy(v => v.TotalQtyDelta),
            "totalnetweightdelta" => sortDescending ? grouped.OrderByDescending(v => v.TotalNetWeightDelta) : grouped.OrderBy(v => v.TotalNetWeightDelta),
            "totalbillamount" => sortDescending ? grouped.OrderByDescending(v => v.TotalBillAmount) : grouped.OrderBy(v => v.TotalBillAmount),
            _ => sortDescending ? grouped.OrderByDescending(v => v.MovementDate) : grouped.OrderBy(v => v.MovementDate)
        };

        int totalCount = grouped.Count;
        var pageItems = ordered.Skip((pageNumber - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new PagedResultDto<OrnamentStockVoucherSummaryDto>(pageItems, totalCount, pageNumber, pageSize));
    }

    [HttpGet("item-trace/{itemId:guid}")]
    public async Task<ActionResult<OrnamentItemStockTraceDto>> GetItemStockTrace(
        Guid itemId,
        [FromQuery] Guid? branchId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var item = await _db.OrnamentItems.AsNoTracking().FirstOrDefaultAsync(i => i.Id == itemId, ct);
        if (item == null) return NotFound(new { message = "Ornament item not found." });

        var query = _db.OrnamentStockMovements
            .AsNoTracking()
            .Where(m => m.OrnamentItemId == itemId);

        if (effBranch.HasValue) query = query.Where(m => m.BranchId == effBranch.Value);
        var (startUtc, endUtc) = BuildOptionalIstUtcRange(fromDate, toDate);
        if (startUtc.HasValue) query = query.Where(m => m.MovementDate >= startUtc.Value);
        if (endUtc.HasValue) query = query.Where(m => m.MovementDate < endUtc.Value);

        var rawList = await query
            .OrderByDescending(m => m.MovementDate)
            .ThenByDescending(m => m.Id)
            .Select(m => new OrnamentStockMovementDto(
                m.Id, m.BranchId, m.OrnamentItemId,
                item.ItemName, item.ItemCode, item.MetalType, item.Purity,
                m.MovementType, m.ReferenceType, m.ReferenceNumber,
                m.QtyChange, m.GrossWeightChange, m.NetWeightChange,
                m.BalanceQty, m.BalanceNetWeight, m.RatePerGram, m.Notes, m.CreatedByName, m.MovementDate, m.ReferenceId))
            .ToListAsync(ct);

        var enriched = await AttachMovementPartyContextAsync(rawList, ct);
        var inMovements = enriched.Where(m => m.QtyChange > 0 || (m.QtyChange == 0 && m.NetWeightChange > 0)).ToList();
        var outMovements = enriched.Where(m => m.QtyChange < 0 || (m.QtyChange == 0 && m.NetWeightChange < 0)).ToList();

        return Ok(new OrnamentItemStockTraceDto(
            item.Id,
            item.ItemName,
            item.ItemCode,
            item.MetalType,
            item.Purity,
            item.Unit,
            item.CurrentQty,
            item.CurrentNetWeight,
            inMovements.Sum(m => Math.Max(0, m.QtyChange)),
            Math.Round(inMovements.Sum(m => Math.Max(0m, m.NetWeightChange)), 3),
            outMovements.Sum(m => Math.Max(0, -m.QtyChange)),
            Math.Round(outMovements.Sum(m => Math.Max(0m, -m.NetWeightChange)), 3),
            inMovements,
            outMovements,
            enriched));
    }

    private static string BuildVoucherGroupKey(OrnamentStockMovementDto m)
    {
        if (m.ReferenceId.HasValue)
            return $"{m.ReferenceType}::{m.ReferenceId.Value}";
        if (!string.IsNullOrWhiteSpace(m.ReferenceNumber))
            return $"{m.ReferenceType}::{m.ReferenceNumber.Trim()}";
        return $"SINGLE::{m.Id}";
    }

    private async Task<List<OrnamentStockMovementDto>> AttachMovementPartyContextAsync(
        List<OrnamentStockMovementDto> movements,
        CancellationToken ct)
    {
        if (movements.Count == 0) return movements;

        var poIds = movements.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "PurchaseOrder").Select(m => m.ReferenceId!.Value).Distinct().ToList();
        var soIds = movements.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "SalesOrder").Select(m => m.ReferenceId!.Value).Distinct().ToList();
        var srIds = movements.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "SaleReturn").Select(m => m.ReferenceId!.Value).Distinct().ToList();
        var prIds = movements.Where(m => m.ReferenceId.HasValue && m.ReferenceType == "PurchaseReturn").Select(m => m.ReferenceId!.Value).Distinct().ToList();

        var poHeaders = poIds.Count > 0
            ? await _db.OrnamentPurchaseOrders.AsNoTracking()
                .Include(p => p.Supplier)
                .Where(p => poIds.Contains(p.Id))
                .Select(p => new { p.Id, Party = p.Supplier != null ? p.Supplier.FullName : null, LinkedRef = p.SupplierInvoiceNo })
                .ToDictionaryAsync(x => x.Id, x => (x.Party, x.LinkedRef), ct)
            : new Dictionary<Guid, (string? Party, string? LinkedRef)>();

        var poLines = poIds.Count > 0
            ? await _db.OrnamentPurchaseOrderItems.AsNoTracking()
                .Where(l => poIds.Contains(l.PurchaseOrderId))
                .Select(l => new { l.PurchaseOrderId, l.OrnamentItemId, l.RatePerGram, l.LineTotal })
                .ToListAsync(ct)
            : new();
        var poLineMap = poLines
            .GroupBy(l => (l.PurchaseOrderId, l.OrnamentItemId))
            .ToDictionary(g => g.Key, g => (Rate: g.First().RatePerGram, Total: g.Sum(x => x.LineTotal)));

        var soHeaders = soIds.Count > 0
            ? await _db.OrnamentSalesOrders.AsNoTracking()
                .Include(s => s.Customer)
                .Where(s => soIds.Contains(s.Id))
                .Select(s => new { s.Id, Party = s.Customer != null ? s.Customer.FullName : null })
                .ToDictionaryAsync(x => x.Id, x => x.Party, ct)
            : new Dictionary<Guid, string?>();

        var soLines = soIds.Count > 0
            ? await _db.OrnamentSalesOrderItems.AsNoTracking()
                .Where(l => soIds.Contains(l.SalesOrderId))
                .Select(l => new { l.SalesOrderId, l.OrnamentItemId, l.RatePerGram, l.LineTotal })
                .ToListAsync(ct)
            : new();
        var soLineMap = soLines
            .GroupBy(l => (l.SalesOrderId, l.OrnamentItemId))
            .ToDictionary(g => g.Key, g => (Rate: g.First().RatePerGram, Total: g.Sum(x => x.LineTotal)));

        var srHeaders = srIds.Count > 0
            ? await _db.OrnamentSaleReturns.AsNoTracking()
                .Include(s => s.Customer)
                .Include(s => s.SalesOrder)
                .Where(s => srIds.Contains(s.Id))
                .Select(s => new
                {
                    s.Id,
                    Party = s.Customer != null ? s.Customer.FullName : null,
                    LinkedRef = s.SalesOrder != null ? s.SalesOrder.InvoiceNumber : null
                })
                .ToDictionaryAsync(x => x.Id, x => (x.Party, x.LinkedRef), ct)
            : new Dictionary<Guid, (string? Party, string? LinkedRef)>();

        var srLines = srIds.Count > 0
            ? await _db.OrnamentSaleReturnItems.AsNoTracking()
                .Where(l => srIds.Contains(l.SaleReturnId))
                .Select(l => new { l.SaleReturnId, l.OrnamentItemId, l.RatePerGram, l.LineTotal })
                .ToListAsync(ct)
            : new();
        var srLineMap = srLines
            .GroupBy(l => (l.SaleReturnId, l.OrnamentItemId))
            .ToDictionary(g => g.Key, g => (Rate: g.First().RatePerGram, Total: g.Sum(x => x.LineTotal)));

        var prHeaders = prIds.Count > 0
            ? await _db.OrnamentPurchaseReturns.AsNoTracking()
                .Include(p => p.Supplier)
                .Include(p => p.PurchaseOrder)
                .Where(p => prIds.Contains(p.Id))
                .Select(p => new
                {
                    p.Id,
                    Party = p.Supplier != null ? p.Supplier.FullName : null,
                    LinkedRef = p.PurchaseOrder != null ? p.PurchaseOrder.PoNumber : null
                })
                .ToDictionaryAsync(x => x.Id, x => (x.Party, x.LinkedRef), ct)
            : new Dictionary<Guid, (string? Party, string? LinkedRef)>();

        var prLines = prIds.Count > 0
            ? await _db.OrnamentPurchaseReturnItems.AsNoTracking()
                .Where(l => prIds.Contains(l.PurchaseReturnId))
                .Select(l => new { l.PurchaseReturnId, l.OrnamentItemId, l.RatePerGram, l.LineTotal })
                .ToListAsync(ct)
            : new();
        var prLineMap = prLines
            .GroupBy(l => (l.PurchaseReturnId, l.OrnamentItemId))
            .ToDictionary(g => g.Key, g => (Rate: g.First().RatePerGram, Total: g.Sum(x => x.LineTotal)));

        return movements.Select(m =>
        {
            string? party = null;
            string? linked = null;
            decimal rate = m.RatePerGram;
            decimal lineAmt = Math.Round(Math.Abs(m.NetWeightChange) * m.RatePerGram, 2);

            if (m.ReferenceId.HasValue)
            {
                var rid = m.ReferenceId.Value;
                switch (m.ReferenceType)
                {
                    case "PurchaseOrder":
                        if (poHeaders.TryGetValue(rid, out var poH))
                        {
                            party = poH.Party;
                            if (!string.IsNullOrWhiteSpace(poH.LinkedRef)) linked = $"Inv: {poH.LinkedRef}";
                        }
                        if (poLineMap.TryGetValue((rid, m.OrnamentItemId), out var poL))
                        {
                            if (poL.Rate > 0) rate = poL.Rate;
                            if (poL.Total > 0) lineAmt = poL.Total;
                        }
                        break;

                    case "SalesOrder":
                        if (soHeaders.TryGetValue(rid, out var soParty)) party = soParty;
                        if (soLineMap.TryGetValue((rid, m.OrnamentItemId), out var soL))
                        {
                            if (soL.Rate > 0) rate = soL.Rate;
                            if (soL.Total > 0) lineAmt = soL.Total;
                        }
                        break;

                    case "SaleReturn":
                        if (srHeaders.TryGetValue(rid, out var srH))
                        {
                            party = srH.Party;
                            if (!string.IsNullOrWhiteSpace(srH.LinkedRef)) linked = $"Against {srH.LinkedRef}";
                        }
                        if (srLineMap.TryGetValue((rid, m.OrnamentItemId), out var srL))
                        {
                            if (srL.Rate > 0) rate = srL.Rate;
                            if (srL.Total > 0) lineAmt = srL.Total;
                        }
                        break;

                    case "PurchaseReturn":
                        if (prHeaders.TryGetValue(rid, out var prH))
                        {
                            party = prH.Party;
                            if (!string.IsNullOrWhiteSpace(prH.LinkedRef)) linked = $"Against {prH.LinkedRef}";
                        }
                        if (prLineMap.TryGetValue((rid, m.OrnamentItemId), out var prL))
                        {
                            if (prL.Rate > 0) rate = prL.Rate;
                            if (prL.Total > 0) lineAmt = prL.Total;
                        }
                        break;
                }
            }
            else if (m.ReferenceType == "ItemMaster")
            {
                party = "Opening Balance";
            }
            else if (m.ReferenceType == "ManualAudit")
            {
                party = "Vault Audit Adjustment";
            }

            return m with
            {
                RatePerGram = rate,
                PartyName = party,
                LinkedReferenceNumber = linked,
                LineTotalAmount = Math.Round(lineAmt, 2)
            };
        }).ToList();
    }
}
