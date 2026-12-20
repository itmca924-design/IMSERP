using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-purchase")]
public class OrnamentsPurchaseController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public OrnamentsPurchaseController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet("orders")]
    public async Task<ActionResult<List<OrnamentPurchaseOrderDto>>> GetPurchaseOrders(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? supplierId = null,
        [FromQuery] string? status = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentPurchaseOrders
            .AsNoTracking()
            .Include(p => p.Branch)
            .Include(p => p.Supplier)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(p => p.BranchId == effBranch.Value);
        if (supplierId.HasValue) query = query.Where(p => p.SupplierId == supplierId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(p => p.Status == status);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(p => p.PoDate >= startUtc && p.PoDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p =>
                p.PoNumber.ToLower().Contains(term) ||
                (p.SupplierInvoiceNo != null && p.SupplierInvoiceNo.ToLower().Contains(term)) ||
                (p.Supplier != null && p.Supplier.FullName.ToLower().Contains(term)));
        }

        var rows = await query
            .OrderByDescending(p => p.PoDate)
            .ThenByDescending(p => p.CreatedAt)
            .Select(p => new OrnamentPurchaseOrderDto(
                p.Id, p.BranchId, p.Branch != null ? p.Branch.Name : null,
                p.SupplierId, p.Supplier != null ? p.Supplier.FullName : "Supplier",
                p.Supplier != null ? p.Supplier.Mobile : null,
                p.PoNumber, p.PoDate, p.SupplierInvoiceNo, p.Status,
                p.TotalQty, p.TotalGrossWeight, p.TotalStoneWeight, p.TotalNetWeight,
                p.SubTotalAmount, p.MakingAmount, p.DiscountAmount, p.GstAmount, p.GrandTotal,
                p.PaidAmount, p.BalanceAmount, p.PaymentMode, p.Remarks, p.CreatedByName, p.CreatedAt, null))
            .ToListAsync(ct);

        return Ok(rows);
    }

    [HttpGet("orders/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentPurchaseOrderDto>>> GetPurchaseOrdersPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? supplierId = null,
        [FromQuery] string? status = null,
        [FromQuery] string? paymentStatus = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "poDate",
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
        var query = _db.OrnamentPurchaseOrders
            .AsNoTracking()
            .Include(p => p.Branch)
            .Include(p => p.Supplier)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(p => p.BranchId == effBranch.Value);
        if (supplierId.HasValue) query = query.Where(p => p.SupplierId == supplierId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(p => p.Status == status);
        if (string.Equals(paymentStatus, "Due", StringComparison.OrdinalIgnoreCase))
            query = query.Where(p => p.Status != "Cancelled" && p.BalanceAmount > 0);
        else if (string.Equals(paymentStatus, "Settled", StringComparison.OrdinalIgnoreCase))
            query = query.Where(p => p.Status != "Cancelled" && p.BalanceAmount <= 0);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(p => p.PoDate >= startUtc && p.PoDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p =>
                p.PoNumber.ToLower().Contains(term) ||
                (p.SupplierInvoiceNo != null && p.SupplierInvoiceNo.ToLower().Contains(term)) ||
                p.Items.Any(i => i.ItemName.ToLower().Contains(term)) ||
                (p.Supplier != null && (p.Supplier.FullName.ToLower().Contains(term) || p.Supplier.Mobile.ToLower().Contains(term))));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "ponumber" => sortDescending ? query.OrderByDescending(p => p.PoNumber) : query.OrderBy(p => p.PoNumber),
            "suppliername" => sortDescending
                ? query.OrderByDescending(p => p.Supplier != null ? p.Supplier.FullName : "")
                : query.OrderBy(p => p.Supplier != null ? p.Supplier.FullName : ""),
            "status" => sortDescending ? query.OrderByDescending(p => p.Status) : query.OrderBy(p => p.Status),
            "totalnetweight" => sortDescending ? query.OrderByDescending(p => p.TotalNetWeight) : query.OrderBy(p => p.TotalNetWeight),
            "grandtotal" => sortDescending ? query.OrderByDescending(p => p.GrandTotal) : query.OrderBy(p => p.GrandTotal),
            "balanceamount" => sortDescending ? query.OrderByDescending(p => p.BalanceAmount) : query.OrderBy(p => p.BalanceAmount),
            _ => sortDescending
                ? query.OrderByDescending(p => p.PoDate).ThenByDescending(p => p.CreatedAt)
                : query.OrderBy(p => p.PoDate).ThenBy(p => p.CreatedAt)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new OrnamentPurchaseOrderDto(
                p.Id, p.BranchId, p.Branch != null ? p.Branch.Name : null,
                p.SupplierId, p.Supplier != null ? p.Supplier.FullName : "Supplier",
                p.Supplier != null ? p.Supplier.Mobile : null,
                p.PoNumber, p.PoDate, p.SupplierInvoiceNo, p.Status,
                p.TotalQty, p.TotalGrossWeight, p.TotalStoneWeight, p.TotalNetWeight,
                p.SubTotalAmount, p.MakingAmount, p.DiscountAmount, p.GstAmount, p.GrandTotal,
                p.PaidAmount, p.BalanceAmount, p.PaymentMode, p.Remarks, p.CreatedByName, p.CreatedAt, null))
            .ToListAsync(ct);

        var sumMap = await OrnamentsControllerSupport.LoadPurchaseOrderItemSummariesAsync(_db, items.Select(x => x.Id), ct);
        var enriched = items.Select(x => sumMap.TryGetValue(x.Id, out var m)
            ? x with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip }
            : x).ToList();

        return Ok(new PagedResultDto<OrnamentPurchaseOrderDto>(enriched, totalCount, pageNumber, pageSize));
    }

    [HttpGet("orders/{id:guid}")]
    public async Task<ActionResult<OrnamentPurchaseOrderDto>> GetPurchaseOrderById(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var p = await _db.OrnamentPurchaseOrders
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Supplier)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (p == null) return NotFound(new { message = "Purchase Order not found." });

        var poItemIds = p.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemVaultMap = poItemIds.Count > 0
            ? await _db.OrnamentItems.AsNoTracking().Where(i => poItemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, i => i.LocationVault, ct)
            : new Dictionary<Guid, string?>();

        return Ok(new OrnamentPurchaseOrderDto(
            p.Id, p.BranchId, p.Branch?.Name,
            p.SupplierId, p.Supplier?.FullName ?? "Supplier", p.Supplier?.Mobile,
            p.PoNumber, p.PoDate, p.SupplierInvoiceNo, p.Status,
            p.TotalQty, p.TotalGrossWeight, p.TotalStoneWeight, p.TotalNetWeight,
            p.SubTotalAmount, p.MakingAmount, p.DiscountAmount, p.GstAmount, p.GrandTotal,
            p.PaidAmount, p.BalanceAmount, p.PaymentMode, p.Remarks, p.CreatedByName, p.CreatedAt,
            p.Items.Select(i => new OrnamentPurchaseOrderItemViewDto(
                i.Id, i.OrnamentItemId, i.ItemName, i.MetalType, i.Purity, i.Qty,
                i.GrossWeight, i.StoneWeight, i.NetWeight, i.RatePerGram, i.MakingCharges,
                i.StoneCharges, i.TaxableAmount, i.GstPercent, i.GstAmount, i.LineTotal,
                itemVaultMap.GetValueOrDefault(i.OrnamentItemId))).ToList()));
    }

    [HttpPost("orders")]
    public async Task<ActionResult<OrnamentPurchaseOrderDto>> CreatePurchaseOrder(
        [FromBody] CreateOrnamentPurchaseOrderDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "Add at least one ornament item to the purchase order." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var supplier = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == dto.SupplierId, ct);
        if (supplier == null) return BadRequest(new { message = "Selected supplier not found." });

        var itemIds = dto.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

        if (OrnamentsControllerSupport.ValidateNoDuplicateItems(dto.Items.Select(x => x.OrnamentItemId), itemMap) is string dupErr)
            return BadRequest(new { message = dupErr });

        var poNumber = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "PO", ct);
        var poDate = dto.PoDate ?? DateTime.UtcNow;
        var status = string.Equals(dto.Status, "Ordered", StringComparison.OrdinalIgnoreCase) ? "Ordered" : "Received";

        var po = new OrnamentPurchaseOrder
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            SupplierId = supplier.Id,
            PoNumber = poNumber,
            PoDate = poDate,
            SupplierInvoiceNo = dto.SupplierInvoiceNo?.Trim(),
            Status = status,
            DiscountAmount = Math.Round(Math.Max(0m, dto.DiscountAmount), 2),
            PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Credit" : dto.PaymentMode.Trim(),
            Remarks = dto.Remarks?.Trim(),
            CreatedByName = _currentUser.Username,
            CreatedAt = DateTime.UtcNow
        };

        decimal metalSubTotal = 0m, makingTotal = 0m, gstTotal = 0m;
        decimal totalGross = 0m, totalStone = 0m, totalNet = 0m;
        int totalQty = 0;

        var requestedRackIds = dto.Items.Where(x => x.RackId.HasValue).Select(x => x.RackId!.Value).Distinct().ToList();
        var rackMap = requestedRackIds.Count > 0
            ? await _db.OrnamentRacks.AsNoTracking().Where(r => requestedRackIds.Contains(r.Id)).ToDictionaryAsync(r => r.Id, ct)
            : new Dictionary<Guid, OrnamentRack>();

        foreach (var line in dto.Items)
        {
            if (!itemMap.TryGetValue(line.OrnamentItemId, out var master))
                return BadRequest(new { message = $"Item {line.ItemName} does not exist." });

            if (line.RackId.HasValue && rackMap.TryGetValue(line.RackId.Value, out var chosenRack))
            {
                master.RackId = chosenRack.Id;
                master.LocationVault = string.IsNullOrWhiteSpace(chosenRack.RackCode)
                    ? chosenRack.Name.Trim()
                    : $"{chosenRack.RackCode.Trim()} • {chosenRack.Name.Trim()}";
                master.UpdatedAt = DateTime.UtcNow;
            }

            var netWt = line.NetWeight > 0 ? line.NetWeight : Math.Max(0m, line.GrossWeight - line.StoneWeight);
            var metalVal = Math.Round(netWt * line.RatePerGram, 2);
            var taxable = Math.Round(Math.Max(0m, metalVal + line.MakingCharges + line.StoneCharges - line.DiscountAmount), 2);
            var gstAmt = Math.Round(taxable * (line.GstPercent / 100m), 2);
            var lineTotal = Math.Round(taxable + gstAmt, 2);

            po.Items.Add(new OrnamentPurchaseOrderItem
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = effBranch,
                PurchaseOrderId = po.Id,
                OrnamentItemId = master.Id,
                ItemName = string.IsNullOrWhiteSpace(line.ItemName) ? master.ItemName : line.ItemName.Trim(),
                MetalType = string.IsNullOrWhiteSpace(line.MetalType) ? master.MetalType : line.MetalType.Trim(),
                Purity = string.IsNullOrWhiteSpace(line.Purity) ? master.Purity : line.Purity.Trim(),
                Qty = Math.Max(1, line.Qty),
                GrossWeight = Math.Round(line.GrossWeight, 3),
                StoneWeight = Math.Round(line.StoneWeight, 3),
                NetWeight = Math.Round(netWt, 3),
                RatePerGram = Math.Round(line.RatePerGram, 2),
                MakingCharges = Math.Round(line.MakingCharges, 2),
                StoneCharges = Math.Round(line.StoneCharges, 2),
                TaxableAmount = taxable,
                GstPercent = line.GstPercent,
                GstAmount = gstAmt,
                LineTotal = lineTotal
            });

            totalQty += Math.Max(1, line.Qty);
            totalGross += line.GrossWeight;
            totalStone += line.StoneWeight;
            totalNet += netWt;
            metalSubTotal += metalVal;
            makingTotal += line.MakingCharges + line.StoneCharges;
            gstTotal += gstAmt;
        }

        po.TotalQty = totalQty;
        po.TotalGrossWeight = Math.Round(totalGross, 3);
        po.TotalStoneWeight = Math.Round(totalStone, 3);
        po.TotalNetWeight = Math.Round(totalNet, 3);
        po.SubTotalAmount = Math.Round(metalSubTotal, 2);
        po.MakingAmount = Math.Round(makingTotal, 2);
        po.GstAmount = Math.Round(gstTotal, 2);
        po.GrandTotal = Math.Round(Math.Max(0m, po.Items.Sum(x => x.LineTotal) - po.DiscountAmount), 2);
        po.PaidAmount = Math.Round(Math.Min(po.GrandTotal, Math.Max(0m, dto.PaidAmount)), 2);
        po.BalanceAmount = Math.Round(Math.Max(0m, po.GrandTotal - po.PaidAmount), 2);

        _db.OrnamentPurchaseOrders.Add(po);

        if (status == "Received")
        {
            ApplyPoStockAndLedger(po, supplier, itemMap);
        }

        await _db.SaveChangesAsync(ct);

        if (status == "Received")
        {
            await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, supplier, ct);
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new OrnamentPurchaseOrderDto(
            po.Id, po.BranchId, null, supplier.Id, supplier.FullName, supplier.Mobile,
            po.PoNumber, po.PoDate, po.SupplierInvoiceNo, po.Status,
            po.TotalQty, po.TotalGrossWeight, po.TotalStoneWeight, po.TotalNetWeight,
            po.SubTotalAmount, po.MakingAmount, po.DiscountAmount, po.GstAmount, po.GrandTotal,
            po.PaidAmount, po.BalanceAmount, po.PaymentMode, po.Remarks, po.CreatedByName, po.CreatedAt, null));
    }

    [HttpPost("orders/{id:guid}/receive")]
    public async Task<ActionResult> ReceivePurchaseOrder(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var po = await _db.OrnamentPurchaseOrders
            .Include(x => x.Supplier)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (po == null) return NotFound(new { message = "Purchase Order not found." });
        if (po.Status == "Received") return BadRequest(new { message = "Purchase Order is already received." });
        if (po.Supplier == null) return BadRequest(new { message = "Supplier missing." });

        var itemIds = po.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

        po.Status = "Received";
        ApplyPoStockAndLedger(po, po.Supplier, itemMap);
        await _db.SaveChangesAsync(ct);

        await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, po.Supplier, ct);
        await _db.SaveChangesAsync(ct);

        return Ok(new { message = $"Purchase Order {po.PoNumber} received into stock & supplier ledger updated." });
    }

    [HttpPost("orders/{id:guid}/cancel")]
    public async Task<ActionResult> CancelPurchaseOrder(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var po = await _db.OrnamentPurchaseOrders
            .Include(x => x.Supplier)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (po == null) return NotFound(new { message = "Purchase Order not found." });
        if (po.Status == "Cancelled") return BadRequest(new { message = "Purchase Order is already cancelled." });
        if (po.PaidAmount > 0m)
        {
            return BadRequest(new
            {
                message = $"Cannot cancel {po.PoNumber} because ₹{po.PaidAmount:N2} is already settled against it. Reverse the payment first."
            });
        }

        bool wasReceived = string.Equals(po.Status, "Received", StringComparison.OrdinalIgnoreCase);
        if (wasReceived && po.Supplier != null)
        {
            var itemIds = po.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
            var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

            foreach (var grp in po.Items.GroupBy(x => x.OrnamentItemId))
            {
                if (!itemMap.TryGetValue(grp.Key, out var master)) continue;
                int reqQty = grp.Sum(x => Math.Max(1, x.Qty));
                decimal reqNet = grp.Sum(x => x.NetWeight);
                if (master.CurrentQty < reqQty || master.CurrentNetWeight + 0.001m < reqNet)
                {
                    return BadRequest(new
                    {
                        message = $"Cannot cancel received PO {po.PoNumber} because stock of {master.ItemName} has already been used (Available: {master.CurrentQty} pcs / {master.CurrentNetWeight:F3}g). Record a Purchase Return instead."
                    });
                }
            }

            foreach (var line in po.Items)
            {
                if (!itemMap.TryGetValue(line.OrnamentItemId, out var master)) continue;
                OrnamentsControllerSupport.ApplyStockChange(
                    _db, _currentUser.TenantId, po.BranchId, master,
                    "CANCEL_OUT", "PurchaseOrder", po.Id, po.PoNumber,
                    -line.Qty, -line.GrossWeight, -line.StoneWeight, -line.NetWeight,
                    line.RatePerGram, $"Cancelled Purchase Order {po.PoNumber}", _currentUser.Username, DateTime.UtcNow);
            }

            if (po.GrandTotal > 0m)
            {
                OrnamentsControllerSupport.PostPartyLedgerEntry(
                    _db, _currentUser.TenantId, po.BranchId, po.Supplier,
                    "PO_CANCEL", po.PoNumber, po.Id,
                    po.GrandTotal, 0m, "Cancellation", null,
                    $"Cancelled Purchase Order {po.PoNumber} ({po.TotalNetWeight:F3}g)", _currentUser.Username, DateTime.UtcNow);
            }
        }

        po.Status = "Cancelled";
        po.BalanceAmount = 0m;
        await _db.SaveChangesAsync(ct);

        if (wasReceived && po.Supplier != null)
        {
            await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, po.Supplier, ct);
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new { message = $"{po.PoNumber} cancelled cleanly. Stock & supplier ledger updated." });
    }

    [HttpGet("suppliers/{supplierId:guid}/returnable-pos")]
    public async Task<ActionResult<List<OrnamentReturnableBillOptionDto>>> GetSupplierReturnablePos(
        Guid supplierId,
        [FromQuery] Guid? branchId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var poQuery = _db.OrnamentPurchaseOrders
            .AsNoTracking()
            .Where(p => p.SupplierId == supplierId && p.Status == "Received");
        if (effBranch.HasValue) poQuery = poQuery.Where(p => p.BranchId == effBranch.Value);

        var pos = await poQuery
            .OrderByDescending(p => p.PoDate)
            .ThenByDescending(p => p.CreatedAt)
            .Take(100)
            .Select(p => new
            {
                p.Id,
                p.PoNumber,
                p.SupplierInvoiceNo,
                p.PoDate,
                p.TotalQty,
                p.TotalNetWeight,
                p.GrandTotal
            })
            .ToListAsync(ct);

        var poIds = pos.Select(x => x.Id).ToList();
        var priorReturns = poIds.Count == 0
            ? new List<(Guid PurchaseOrderId, int TotalQty, decimal TotalNetWeight)>()
            : (await _db.OrnamentPurchaseReturns
                .AsNoTracking()
                .Where(r => r.PurchaseOrderId.HasValue && poIds.Contains(r.PurchaseOrderId.Value) && r.Status != "Cancelled")
                .Select(r => new { PurchaseOrderId = r.PurchaseOrderId!.Value, r.TotalQty, r.TotalNetWeight })
                .ToListAsync(ct))
                .Select(x => (x.PurchaseOrderId, x.TotalQty, x.TotalNetWeight))
                .ToList();

        var retMap = priorReturns
            .GroupBy(x => x.PurchaseOrderId)
            .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.TotalQty), Wt: g.Sum(z => z.TotalNetWeight)));

        var options = pos.Select(po =>
        {
            var ret = retMap.GetValueOrDefault(po.Id);
            int remQty = Math.Max(0, po.TotalQty - ret.Qty);
            decimal remWt = Math.Round(Math.Max(0m, po.TotalNetWeight - ret.Wt), 3);
            bool fully = remQty <= 0 && remWt <= 0.001m;
            return new OrnamentReturnableBillOptionDto(
                po.Id, po.PoNumber, po.SupplierInvoiceNo, po.PoDate,
                po.TotalQty, po.TotalNetWeight, ret.Qty, Math.Round(ret.Wt, 3),
                remQty, remWt, po.GrandTotal, fully);
        }).ToList();

        return Ok(options);
    }

    [HttpGet("orders/{id:guid}/returnable-items")]
    public async Task<ActionResult<List<OrnamentReturnableLineDto>>> GetPurchaseOrderReturnableItems(
        Guid id,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var po = await _db.OrnamentPurchaseOrders
            .AsNoTracking()
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (po == null) return NotFound(new { message = "Purchase order not found." });
        if (po.Status != "Received")
            return BadRequest(new { message = "Only Received Purchase Orders can be returned." });

        var priorItems = await _db.OrnamentPurchaseReturnItems
            .AsNoTracking()
            .Where(ri => ri.PurchaseReturn != null && ri.PurchaseReturn.PurchaseOrderId == po.Id && ri.PurchaseReturn.Status != "Cancelled")
            .Select(ri => new { ri.OrnamentItemId, ri.Qty, ri.NetWeight })
            .ToListAsync(ct);

        var priorMap = priorItems
            .GroupBy(x => x.OrnamentItemId)
            .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.Qty), Wt: g.Sum(z => z.NetWeight)));

        var itemIds = po.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var vaultMap = await _db.OrnamentItems
            .AsNoTracking()
            .Where(i => itemIds.Contains(i.Id))
            .ToDictionaryAsync(i => i.Id, ct);

        var result = po.Items.Select(line =>
        {
            var prev = priorMap.GetValueOrDefault(line.OrnamentItemId);
            int remQty = Math.Max(0, line.Qty - prev.Qty);
            decimal remNet = Math.Round(Math.Max(0m, line.NetWeight - prev.Wt), 3);
            var vault = vaultMap.GetValueOrDefault(line.OrnamentItemId);
            int vaultQty = Math.Max(0, vault?.CurrentQty ?? 0);
            decimal vaultNet = Math.Max(0m, vault?.CurrentNetWeight ?? 0m);
            int maxAllowedQty = Math.Min(remQty, vaultQty);
            decimal maxAllowedNet = Math.Round(Math.Min(remNet, vaultNet), 3);

            return new OrnamentReturnableLineDto(
                line.OrnamentItemId, line.ItemName, line.MetalType, line.Purity,
                line.Qty, prev.Qty, remQty, maxAllowedQty,
                line.GrossWeight, line.StoneWeight, line.NetWeight,
                remNet, maxAllowedNet, line.RatePerGram, line.MakingCharges, line.GstPercent,
                vaultQty, vaultNet);
        }).ToList();

        return Ok(result);
    }

    private void ApplyPoStockAndLedger(
        OrnamentPurchaseOrder po,
        OrnamentParty supplier,
        Dictionary<Guid, OrnamentItem> itemMap)
    {
        foreach (var line in po.Items)
        {
            if (!itemMap.TryGetValue(line.OrnamentItemId, out var master)) continue;
            if (line.RatePerGram > 0) master.DefaultRatePerGram = line.RatePerGram;
            OrnamentsControllerSupport.ApplyStockChange(
                _db, _currentUser.TenantId, po.BranchId, master,
                "PO_IN", "PurchaseOrder", po.Id, po.PoNumber,
                line.Qty, line.GrossWeight, line.StoneWeight, line.NetWeight,
                line.RatePerGram, $"Purchase from {supplier.FullName}", _currentUser.Username, po.PoDate);
        }

        // Purchase credits Supplier (-GrandTotal means we owe supplier)
        OrnamentsControllerSupport.PostPartyLedgerEntry(
            _db, _currentUser.TenantId, po.BranchId, supplier,
            "PO_BILL", po.PoNumber, po.Id,
            0m, po.GrandTotal, po.PaymentMode, po.SupplierInvoiceNo,
            $"Purchase Bill {po.PoNumber} ({po.TotalNetWeight:F3}g)", _currentUser.Username, po.PoDate);

        if (po.PaidAmount > 0)
        {
            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, po.BranchId, supplier,
                "PAYMENT", po.PoNumber, po.Id,
                po.PaidAmount, 0m, po.PaymentMode, po.SupplierInvoiceNo,
                $"Payment paid against {po.PoNumber}", _currentUser.Username, po.PoDate.AddMilliseconds(5));
        }
    }

    // ── Purchase Returns (PR) ─────────────────────────────────────────────────

    [HttpGet("returns")]
    public async Task<ActionResult<List<OrnamentPurchaseReturnDto>>> GetPurchaseReturns(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? supplierId = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentPurchaseReturns
            .AsNoTracking()
            .Include(r => r.Branch)
            .Include(r => r.Supplier)
            .Include(r => r.PurchaseOrder)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(r => r.BranchId == effBranch.Value);
        if (supplierId.HasValue) query = query.Where(r => r.SupplierId == supplierId.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.PrNumber.ToLower().Contains(term) ||
                (r.Supplier != null && r.Supplier.FullName.ToLower().Contains(term)));
        }

        var rows = await query
            .OrderByDescending(r => r.ReturnDate)
            .Select(r => new OrnamentPurchaseReturnDto(
                r.Id, r.BranchId, r.Branch != null ? r.Branch.Name : null,
                r.SupplierId, r.Supplier != null ? r.Supplier.FullName : "Supplier",
                r.PurchaseOrderId, r.PurchaseOrder != null ? r.PurchaseOrder.PoNumber : null,
                r.PrNumber, r.ReturnDate, r.Reason, r.Status,
                r.TotalQty, r.TotalGrossWeight, r.TotalNetWeight,
                r.SubTotalAmount, r.GstAmount, r.GrandTotal, r.SettlementMode, r.Remarks,
                r.CreatedByName, r.CreatedAt, null))
            .ToListAsync(ct);

        return Ok(rows);
    }

    [HttpGet("returns/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentPurchaseReturnDto>>> GetPurchaseReturnsPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? supplierId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        [FromQuery] string? sortBy = "returnDate",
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
        var query = _db.OrnamentPurchaseReturns
            .AsNoTracking()
            .Include(r => r.Branch)
            .Include(r => r.Supplier)
            .Include(r => r.PurchaseOrder)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(r => r.BranchId == effBranch.Value);
        if (supplierId.HasValue) query = query.Where(r => r.SupplierId == supplierId.Value);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(r => r.ReturnDate >= startUtc && r.ReturnDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.PrNumber.ToLower().Contains(term) ||
                (r.Reason != null && r.Reason.ToLower().Contains(term)) ||
                r.Items.Any(i => i.ItemName.ToLower().Contains(term)) ||
                (r.Supplier != null && r.Supplier.FullName.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "prnumber" => sortDescending ? query.OrderByDescending(r => r.PrNumber) : query.OrderBy(r => r.PrNumber),
            "suppliername" => sortDescending
                ? query.OrderByDescending(r => r.Supplier != null ? r.Supplier.FullName : "")
                : query.OrderBy(r => r.Supplier != null ? r.Supplier.FullName : ""),
            "totalnetweight" => sortDescending ? query.OrderByDescending(r => r.TotalNetWeight) : query.OrderBy(r => r.TotalNetWeight),
            "grandtotal" => sortDescending ? query.OrderByDescending(r => r.GrandTotal) : query.OrderBy(r => r.GrandTotal),
            _ => sortDescending ? query.OrderByDescending(r => r.ReturnDate) : query.OrderBy(r => r.ReturnDate)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new OrnamentPurchaseReturnDto(
                r.Id, r.BranchId, r.Branch != null ? r.Branch.Name : null,
                r.SupplierId, r.Supplier != null ? r.Supplier.FullName : "Supplier",
                r.PurchaseOrderId, r.PurchaseOrder != null ? r.PurchaseOrder.PoNumber : null,
                r.PrNumber, r.ReturnDate, r.Reason, r.Status,
                r.TotalQty, r.TotalGrossWeight, r.TotalNetWeight,
                r.SubTotalAmount, r.GstAmount, r.GrandTotal, r.SettlementMode, r.Remarks,
                r.CreatedByName, r.CreatedAt, null))
            .ToListAsync(ct);

        var sumMap = await OrnamentsControllerSupport.LoadPurchaseReturnItemSummariesAsync(_db, items.Select(x => x.Id), ct);
        var enriched = items.Select(x => sumMap.TryGetValue(x.Id, out var m)
            ? x with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip }
            : x).ToList();

        return Ok(new PagedResultDto<OrnamentPurchaseReturnDto>(enriched, totalCount, pageNumber, pageSize));
    }

    [HttpGet("returns/{id:guid}")]
    public async Task<ActionResult<OrnamentPurchaseReturnDto>> GetPurchaseReturnById(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var r = await _db.OrnamentPurchaseReturns
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Supplier)
            .Include(x => x.PurchaseOrder)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (r == null) return NotFound();

        var prItemIds = r.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var prVaultMap = prItemIds.Count > 0
            ? await _db.OrnamentItems.AsNoTracking().Where(i => prItemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, i => i.LocationVault, ct)
            : new Dictionary<Guid, string?>();

        return Ok(new OrnamentPurchaseReturnDto(
            r.Id, r.BranchId, r.Branch?.Name,
            r.SupplierId, r.Supplier?.FullName ?? "Supplier",
            r.PurchaseOrderId, r.PurchaseOrder?.PoNumber,
            r.PrNumber, r.ReturnDate, r.Reason, r.Status,
            r.TotalQty, r.TotalGrossWeight, r.TotalNetWeight,
            r.SubTotalAmount, r.GstAmount, r.GrandTotal, r.SettlementMode, r.Remarks,
            r.CreatedByName, r.CreatedAt,
            r.Items.Select(i => new OrnamentPurchaseOrderItemViewDto(
                i.Id, i.OrnamentItemId, i.ItemName, "Gold", i.Purity, i.Qty,
                i.GrossWeight, 0m, i.NetWeight, i.RatePerGram, i.MakingCharges, 0m,
                Math.Round(i.NetWeight * i.RatePerGram + i.MakingCharges, 2),
                i.GstPercent, i.GstAmount, i.LineTotal,
                prVaultMap.GetValueOrDefault(i.OrnamentItemId))).ToList()));
    }

    [HttpPost("returns")]
    public async Task<ActionResult<OrnamentPurchaseReturnDto>> CreatePurchaseReturn(
        [FromBody] CreateOrnamentPurchaseReturnDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "Add at least one item for purchase return." });

        if (string.IsNullOrWhiteSpace(dto.Reason))
            return BadRequest(new { message = "Return reason is mandatory." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var supplier = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == dto.SupplierId, ct);
        if (supplier == null) return BadRequest(new { message = "Supplier not found." });

        var itemIds = dto.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

        if (OrnamentsControllerSupport.ValidateNoDuplicateItems(dto.Items.Select(x => x.OrnamentItemId), itemMap) is string dupErr)
            return BadRequest(new { message = dupErr });

        if (dto.PurchaseOrderId.HasValue)
        {
            var origPo = await _db.OrnamentPurchaseOrders
                .AsNoTracking()
                .Include(x => x.Items)
                .FirstOrDefaultAsync(x => x.Id == dto.PurchaseOrderId.Value, ct);
            if (origPo == null)
                return BadRequest(new { message = "Selected original purchase order not found." });
            if (origPo.SupplierId != supplier.Id)
                return BadRequest(new { message = "Selected PO does not belong to this supplier." });
            if (origPo.Status != "Received")
                return BadRequest(new { message = "Only Received purchase orders can be returned." });

            var priorRet = await _db.OrnamentPurchaseReturnItems
                .AsNoTracking()
                .Where(ri => ri.PurchaseReturn != null && ri.PurchaseReturn.PurchaseOrderId == origPo.Id && ri.PurchaseReturn.Status != "Cancelled")
                .Select(ri => new { ri.OrnamentItemId, ri.Qty, ri.NetWeight })
                .ToListAsync(ct);
            var priorMap = priorRet.GroupBy(x => x.OrnamentItemId)
                .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.Qty), Wt: g.Sum(z => z.NetWeight)));
            var poMap = origPo.Items.GroupBy(x => x.OrnamentItemId)
                .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.Qty), Wt: g.Sum(z => z.NetWeight), Name: g.First().ItemName));

            foreach (var line in dto.Items)
            {
                if (!poMap.TryGetValue(line.OrnamentItemId, out var bought))
                    return BadRequest(new { message = $"Item {line.ItemName} was not purchased in {origPo.PoNumber}." });

                var prev = priorMap.GetValueOrDefault(line.OrnamentItemId);
                int remQty = Math.Max(0, bought.Qty - prev.Qty);
                decimal remWt = Math.Round(Math.Max(0m, bought.Wt - prev.Wt), 3);
                int reqQty = Math.Max(1, line.Qty);
                decimal reqNet = line.NetWeight > 0 ? line.NetWeight : Math.Max(0m, line.GrossWeight - line.StoneWeight);

                if (reqQty > remQty)
                    return BadRequest(new { message = $"Return qty exceeds PO remaining qty for {bought.Name} on {origPo.PoNumber} (Returnable: {remQty} pcs, Requested: {reqQty} pcs)." });
                if (reqNet > remWt + 0.001m)
                    return BadRequest(new { message = $"Return net weight exceeds PO remaining weight for {bought.Name} on {origPo.PoNumber} (Returnable: {remWt:F3}g, Requested: {reqNet:F3}g)." });
            }
        }

        var prNumber = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "PR", ct);
        var retDate = dto.ReturnDate ?? DateTime.UtcNow;

        var pr = new OrnamentPurchaseReturn
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            SupplierId = supplier.Id,
            PurchaseOrderId = dto.PurchaseOrderId,
            PrNumber = prNumber,
            ReturnDate = retDate,
            Reason = dto.Reason?.Trim(),
            Status = "Confirmed",
            SettlementMode = string.IsNullOrWhiteSpace(dto.SettlementMode) ? "LedgerCredit" : dto.SettlementMode.Trim(),
            Remarks = dto.Remarks?.Trim(),
            CreatedByName = _currentUser.Username,
            CreatedAt = DateTime.UtcNow
        };

        decimal subTotal = 0m, gstTotal = 0m, grossTotal = 0m, netTotal = 0m;
        int qtyTotal = 0;

        foreach (var grp in dto.Items.GroupBy(x => x.OrnamentItemId))
        {
            if (!itemMap.TryGetValue(grp.Key, out var m)) continue;
            int reqQty = grp.Sum(x => Math.Max(1, x.Qty));
            decimal reqNet = grp.Sum(x => x.NetWeight > 0 ? x.NetWeight : Math.Max(0m, x.GrossWeight - x.StoneWeight));
            if (m.CurrentQty < reqQty)
                return BadRequest(new { message = $"Insufficient stock for {m.ItemName} (Available: {m.CurrentQty} pcs, Requested: {reqQty} pcs)." });
            if (reqNet > 0m && m.CurrentNetWeight + 0.001m < reqNet)
                return BadRequest(new { message = $"Insufficient net weight for {m.ItemName} (Available: {m.CurrentNetWeight:F3}g, Requested: {reqNet:F3}g)." });
        }

        foreach (var line in dto.Items)
        {
            if (!itemMap.TryGetValue(line.OrnamentItemId, out var master))
                return BadRequest(new { message = $"Item {line.ItemName} not found." });

            var qty = Math.Max(1, line.Qty);
            var netWt = line.NetWeight > 0 ? line.NetWeight : Math.Max(0m, line.GrossWeight - line.StoneWeight);
            if (netWt <= 0m)
                return BadRequest(new { message = $"Enter valid Gross/Net weight for {master.ItemName}." });

            var taxable = Math.Round(netWt * line.RatePerGram + line.MakingCharges, 2);
            var gstAmt = Math.Round(taxable * (line.GstPercent / 100m), 2);
            var lineTotal = Math.Round(taxable + gstAmt, 2);

            pr.Items.Add(new OrnamentPurchaseReturnItem
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = effBranch,
                PurchaseReturnId = pr.Id,
                OrnamentItemId = master.Id,
                ItemName = master.ItemName,
                Purity = master.Purity,
                Qty = qty,
                GrossWeight = Math.Round(line.GrossWeight, 3),
                NetWeight = Math.Round(netWt, 3),
                RatePerGram = Math.Round(line.RatePerGram, 2),
                MakingCharges = Math.Round(line.MakingCharges, 2),
                GstPercent = line.GstPercent,
                GstAmount = gstAmt,
                LineTotal = lineTotal
            });

            OrnamentsControllerSupport.ApplyStockChange(
                _db, _currentUser.TenantId, effBranch, master,
                "PR_OUT", "PurchaseReturn", pr.Id, prNumber,
                -qty, -line.GrossWeight, -line.StoneWeight, -netWt,
                line.RatePerGram, $"Returned to {supplier.FullName}: {dto.Reason}", _currentUser.Username, retDate);

            qtyTotal += qty;
            grossTotal += line.GrossWeight;
            netTotal += netWt;
            subTotal += taxable;
            gstTotal += gstAmt;
        }

        pr.TotalQty = qtyTotal;
        pr.TotalGrossWeight = Math.Round(grossTotal, 3);
        pr.TotalNetWeight = Math.Round(netTotal, 3);
        pr.SubTotalAmount = Math.Round(subTotal, 2);
        pr.GstAmount = Math.Round(gstTotal, 2);
        pr.GrandTotal = Math.Round(subTotal + gstTotal, 2);

        _db.OrnamentPurchaseReturns.Add(pr);

        // Debit note reduces supplier payable (+Dr)
        OrnamentsControllerSupport.PostPartyLedgerEntry(
            _db, _currentUser.TenantId, effBranch, supplier,
            "PR_DEBIT_NOTE", prNumber, pr.Id,
            pr.GrandTotal, 0m, pr.SettlementMode, null,
            $"Purchase Return {prNumber} ({pr.TotalNetWeight:F3}g)", _currentUser.Username, retDate);

        if (pr.GrandTotal > 0 && !string.Equals(pr.SettlementMode, "LedgerCredit", StringComparison.OrdinalIgnoreCase))
        {
            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, effBranch, supplier,
                "RECEIPT", prNumber, pr.Id,
                0m, pr.GrandTotal, pr.SettlementMode, null,
                $"Refund received from supplier against {prNumber}", _currentUser.Username, retDate.AddMilliseconds(5));
        }

        await _db.SaveChangesAsync(ct);
        await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, supplier, ct);
        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentPurchaseReturnDto(
            pr.Id, pr.BranchId, null, supplier.Id, supplier.FullName, pr.PurchaseOrderId, null,
            pr.PrNumber, pr.ReturnDate, pr.Reason, pr.Status, pr.TotalQty, pr.TotalGrossWeight,
            pr.TotalNetWeight, pr.SubTotalAmount, pr.GstAmount, pr.GrandTotal, pr.SettlementMode,
            pr.Remarks, pr.CreatedByName, pr.CreatedAt, null));
    }
}
