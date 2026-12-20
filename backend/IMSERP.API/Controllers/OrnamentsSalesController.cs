using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-sales")]
public class OrnamentsSalesController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public OrnamentsSalesController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet("orders")]
    public async Task<ActionResult<List<OrnamentSalesOrderDto>>> GetSalesOrders(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? customerId = null,
        [FromQuery] string? orderType = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentSalesOrders
            .AsNoTracking()
            .Include(s => s.Branch)
            .Include(s => s.Customer)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(s => s.BranchId == effBranch.Value);
        if (customerId.HasValue) query = query.Where(s => s.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(orderType) && orderType != "All") query = query.Where(s => s.OrderType == orderType);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(s => s.OrderDate >= startUtc && s.OrderDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(s =>
                s.InvoiceNumber.ToLower().Contains(term) ||
                s.SoNumber.ToLower().Contains(term) ||
                s.Items.Any(i => i.ItemName.ToLower().Contains(term)) ||
                (s.Customer != null && (s.Customer.FullName.ToLower().Contains(term) || s.Customer.Mobile.ToLower().Contains(term))));
        }

        var rows = await query
            .OrderByDescending(s => s.OrderDate)
            .ThenByDescending(s => s.CreatedAt)
            .Select(s => new OrnamentSalesOrderDto(
                s.Id, s.BranchId, s.Branch != null ? s.Branch.Name : null,
                s.CustomerId, s.Customer != null ? s.Customer.FullName : "Customer",
                s.Customer != null ? s.Customer.Mobile : null,
                s.Customer != null ? s.Customer.Address : null,
                s.Customer != null ? s.Customer.Gstin : null,
                s.SoNumber, s.InvoiceNumber, s.OrderDate, s.OrderType, s.Status,
                s.TotalQty, s.TotalGrossWeight, s.TotalStoneWeight, s.TotalNetWeight,
                s.SubTotalAmount, s.MakingAmount, s.DiscountAmount,
                s.OldGoldExchangeWeight, s.OldGoldExchangeAmount,
                s.GstAmount, s.GrandTotal, s.PaidAmount, s.BalanceAmount,
                s.PaymentMode, s.TransactionRef, s.SalesPersonName, s.Remarks, s.CreatedAt, null))
            .ToListAsync(ct);

        return Ok(rows);
    }

    [HttpGet("orders/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentSalesOrderDto>>> GetSalesOrdersPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? customerId = null,
        [FromQuery] string? orderType = null,
        [FromQuery] string? paymentStatus = null,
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
            .Include(s => s.Branch)
            .Include(s => s.Customer)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(s => s.BranchId == effBranch.Value);
        if (customerId.HasValue) query = query.Where(s => s.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(orderType) && orderType != "All") query = query.Where(s => s.OrderType == orderType);
        if (string.Equals(paymentStatus, "Due", StringComparison.OrdinalIgnoreCase))
            query = query.Where(s => s.Status != "Cancelled" && s.OrderType != "Estimate" && s.BalanceAmount > 0);
        else if (string.Equals(paymentStatus, "Settled", StringComparison.OrdinalIgnoreCase))
            query = query.Where(s => s.Status != "Cancelled" && (s.BalanceAmount <= 0 || s.OrderType == "Estimate"));
        else if (string.Equals(paymentStatus, "Cancelled", StringComparison.OrdinalIgnoreCase))
            query = query.Where(s => s.Status == "Cancelled");
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(s => s.OrderDate >= startUtc && s.OrderDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(s =>
                s.InvoiceNumber.ToLower().Contains(term) ||
                s.SoNumber.ToLower().Contains(term) ||
                s.Items.Any(i => i.ItemName.ToLower().Contains(term)) ||
                (s.Customer != null && (s.Customer.FullName.ToLower().Contains(term) || s.Customer.Mobile.ToLower().Contains(term))));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "invoicenumber" => sortDescending ? query.OrderByDescending(s => s.InvoiceNumber) : query.OrderBy(s => s.InvoiceNumber),
            "customername" => sortDescending
                ? query.OrderByDescending(s => s.Customer != null ? s.Customer.FullName : "")
                : query.OrderBy(s => s.Customer != null ? s.Customer.FullName : ""),
            "totalnetweight" => sortDescending ? query.OrderByDescending(s => s.TotalNetWeight) : query.OrderBy(s => s.TotalNetWeight),
            "grandtotal" => sortDescending ? query.OrderByDescending(s => s.GrandTotal) : query.OrderBy(s => s.GrandTotal),
            "balanceamount" => sortDescending ? query.OrderByDescending(s => s.BalanceAmount) : query.OrderBy(s => s.BalanceAmount),
            "paymentmode" => sortDescending ? query.OrderByDescending(s => s.PaymentMode) : query.OrderBy(s => s.PaymentMode),
            _ => sortDescending
                ? query.OrderByDescending(s => s.OrderDate).ThenByDescending(s => s.CreatedAt)
                : query.OrderBy(s => s.OrderDate).ThenBy(s => s.CreatedAt)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new OrnamentSalesOrderDto(
                s.Id, s.BranchId, s.Branch != null ? s.Branch.Name : null,
                s.CustomerId, s.Customer != null ? s.Customer.FullName : "Customer",
                s.Customer != null ? s.Customer.Mobile : null,
                s.Customer != null ? s.Customer.Address : null,
                s.Customer != null ? s.Customer.Gstin : null,
                s.SoNumber, s.InvoiceNumber, s.OrderDate, s.OrderType, s.Status,
                s.TotalQty, s.TotalGrossWeight, s.TotalStoneWeight, s.TotalNetWeight,
                s.SubTotalAmount, s.MakingAmount, s.DiscountAmount,
                s.OldGoldExchangeWeight, s.OldGoldExchangeAmount,
                s.GstAmount, s.GrandTotal, s.PaidAmount, s.BalanceAmount,
                s.PaymentMode, s.TransactionRef, s.SalesPersonName, s.Remarks, s.CreatedAt, null))
            .ToListAsync(ct);

        var sumMap = await OrnamentsControllerSupport.LoadSalesOrderItemSummariesAsync(_db, items.Select(x => x.Id), ct);
        var enriched = items.Select(x => sumMap.TryGetValue(x.Id, out var m)
            ? x with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip }
            : x).ToList();

        return Ok(new PagedResultDto<OrnamentSalesOrderDto>(enriched, totalCount, pageNumber, pageSize));
    }

    [HttpGet("orders/{id:guid}")]
    public async Task<ActionResult<OrnamentSalesOrderDto>> GetSalesOrderById(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var s = await _db.OrnamentSalesOrders
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Customer)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (s == null) return NotFound(new { message = "Sales Order / Invoice not found." });

        var soItemIds = s.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemVaultMap = soItemIds.Count > 0
            ? await _db.OrnamentItems.AsNoTracking().Where(i => soItemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, i => i.LocationVault, ct)
            : new Dictionary<Guid, string?>();

        return Ok(new OrnamentSalesOrderDto(
            s.Id, s.BranchId, s.Branch?.Name,
            s.CustomerId, s.Customer?.FullName ?? "Customer", s.Customer?.Mobile,
            s.Customer?.Address, s.Customer?.Gstin,
            s.SoNumber, s.InvoiceNumber, s.OrderDate, s.OrderType, s.Status,
            s.TotalQty, s.TotalGrossWeight, s.TotalStoneWeight, s.TotalNetWeight,
            s.SubTotalAmount, s.MakingAmount, s.DiscountAmount,
            s.OldGoldExchangeWeight, s.OldGoldExchangeAmount,
            s.GstAmount, s.GrandTotal, s.PaidAmount, s.BalanceAmount,
            s.PaymentMode, s.TransactionRef, s.SalesPersonName, s.Remarks, s.CreatedAt,
            s.Items.Select(i => new OrnamentSalesOrderItemViewDto(
                i.Id, i.OrnamentItemId, i.ItemName, i.HuidCode, i.MetalType, i.Purity, i.Qty,
                i.GrossWeight, i.StoneWeight, i.NetWeight, i.RatePerGram, i.MakingCharges,
                i.StoneCharges, i.DiscountAmount, i.TaxableAmount, i.GstPercent, i.GstAmount, i.LineTotal,
                itemVaultMap.GetValueOrDefault(i.OrnamentItemId))).ToList()));
    }

    [HttpPost("orders")]
    public async Task<ActionResult<OrnamentSalesOrderDto>> CreateSalesOrder(
        [FromBody] CreateOrnamentSalesOrderDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "Add at least one ornament item to bill." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var customer = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == dto.CustomerId, ct);
        if (customer == null) return BadRequest(new { message = "Selected customer not found." });

        var itemIds = dto.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

        if (OrnamentsControllerSupport.ValidateNoDuplicateItems(dto.Items.Select(x => x.OrnamentItemId), itemMap) is string dupErr)
            return BadRequest(new { message = dupErr });

        bool isEstimate = string.Equals(dto.OrderType, "Estimate", StringComparison.OrdinalIgnoreCase);
        var soNumber = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, isEstimate ? "EST" : "SO", ct);
        var invNumber = isEstimate
            ? soNumber
            : await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "INV", ct);

        var orderDate = dto.OrderDate ?? DateTime.UtcNow;

        var so = new OrnamentSalesOrder
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            CustomerId = customer.Id,
            SoNumber = soNumber,
            InvoiceNumber = invNumber,
            OrderDate = orderDate,
            OrderType = isEstimate ? "Estimate" : "TaxInvoice",
            Status = isEstimate ? "Pending" : "Completed",
            DiscountAmount = Math.Round(Math.Max(0m, dto.DiscountAmount), 2),
            OldGoldExchangeWeight = Math.Round(Math.Max(0m, dto.OldGoldExchangeWeight), 3),
            OldGoldExchangeAmount = Math.Round(Math.Max(0m, dto.OldGoldExchangeAmount), 2),
            PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : dto.PaymentMode.Trim(),
            TransactionRef = dto.TransactionRef?.Trim(),
            SalesPersonName = string.IsNullOrWhiteSpace(dto.SalesPersonName) ? _currentUser.Username : dto.SalesPersonName.Trim(),
            Remarks = dto.Remarks?.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        decimal metalSubTotal = 0m, makingTotal = 0m, gstTotal = 0m;
        decimal grossTotal = 0m, stoneTotal = 0m, netTotal = 0m;
        int qtyTotal = 0;

        if (!isEstimate)
        {
            var groupedReq = dto.Items.GroupBy(x => x.OrnamentItemId);
            foreach (var grp in groupedReq)
            {
                if (!itemMap.TryGetValue(grp.Key, out var m)) continue;
                int reqQty = grp.Sum(x => Math.Max(1, x.Qty));
                decimal reqNet = grp.Sum(x => x.NetWeight > 0 ? x.NetWeight : Math.Max(0m, x.GrossWeight - x.StoneWeight));
                if (m.CurrentQty < reqQty)
                    return BadRequest(new { message = $"Insufficient stock for {m.ItemName} (Available: {m.CurrentQty} pcs, Requested: {reqQty} pcs)." });
                if (reqNet > 0m && m.CurrentNetWeight + 0.001m < reqNet)
                    return BadRequest(new { message = $"Insufficient net weight for {m.ItemName} (Available: {m.CurrentNetWeight:F3}g, Requested: {reqNet:F3}g)." });
            }
        }

        foreach (var line in dto.Items)
        {
            if (!itemMap.TryGetValue(line.OrnamentItemId, out var master))
                return BadRequest(new { message = $"Item {line.ItemName} not found." });

            var qty = Math.Max(1, line.Qty);
            var netWt = line.NetWeight > 0 ? line.NetWeight : Math.Max(0m, line.GrossWeight - line.StoneWeight);
            if (netWt <= 0m)
                return BadRequest(new { message = $"Enter valid Gross/Net weight for {master.ItemName}." });
            if (!isEstimate && netWt <= 0m)
                return BadRequest(new { message = $"Enter valid Gross/Net weight for {master.ItemName}." });

            var metalVal = Math.Round(netWt * line.RatePerGram, 2);
            var taxable = Math.Round(Math.Max(0m, metalVal + line.MakingCharges + line.StoneCharges - line.DiscountAmount), 2);
            var gstAmt = isEstimate ? 0m : Math.Round(taxable * (line.GstPercent / 100m), 2);
            var lineTotal = Math.Round(taxable + gstAmt, 2);

            so.Items.Add(new OrnamentSalesOrderItem
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = effBranch,
                SalesOrderId = so.Id,
                OrnamentItemId = master.Id,
                ItemName = string.IsNullOrWhiteSpace(line.ItemName) ? master.ItemName : line.ItemName.Trim(),
                HuidCode = string.IsNullOrWhiteSpace(line.HuidCode) ? master.HuidCode : line.HuidCode.Trim(),
                MetalType = master.MetalType,
                Purity = string.IsNullOrWhiteSpace(line.Purity) ? master.Purity : line.Purity.Trim(),
                Qty = qty,
                GrossWeight = Math.Round(line.GrossWeight, 3),
                StoneWeight = Math.Round(line.StoneWeight, 3),
                NetWeight = Math.Round(netWt, 3),
                RatePerGram = Math.Round(line.RatePerGram, 2),
                MakingCharges = Math.Round(line.MakingCharges, 2),
                StoneCharges = Math.Round(line.StoneCharges, 2),
                DiscountAmount = Math.Round(line.DiscountAmount, 2),
                TaxableAmount = taxable,
                GstPercent = line.GstPercent,
                GstAmount = gstAmt,
                LineTotal = lineTotal
            });

            if (!isEstimate)
            {
                OrnamentsControllerSupport.ApplyStockChange(
                    _db, _currentUser.TenantId, effBranch, master,
                    "SO_OUT", "SalesOrder", so.Id, invNumber,
                    -qty, -line.GrossWeight, -line.StoneWeight, -netWt,
                    line.RatePerGram, $"Sold to {customer.FullName}", _currentUser.Username, orderDate);
            }

            qtyTotal += qty;
            grossTotal += line.GrossWeight;
            stoneTotal += line.StoneWeight;
            netTotal += netWt;
            metalSubTotal += metalVal;
            makingTotal += line.MakingCharges + line.StoneCharges;
            gstTotal += gstAmt;
        }

        so.TotalQty = qtyTotal;
        so.TotalGrossWeight = Math.Round(grossTotal, 3);
        so.TotalStoneWeight = Math.Round(stoneTotal, 3);
        so.TotalNetWeight = Math.Round(netTotal, 3);
        so.SubTotalAmount = Math.Round(metalSubTotal, 2);
        so.MakingAmount = Math.Round(makingTotal, 2);
        so.GstAmount = Math.Round(gstTotal, 2);
        var grossBill = Math.Max(0m, so.Items.Sum(x => x.LineTotal) - so.DiscountAmount - so.OldGoldExchangeAmount);
        so.GrandTotal = Math.Round(grossBill, 2);
        so.PaidAmount = isEstimate ? 0m : Math.Round(Math.Min(so.GrandTotal, Math.Max(0m, dto.PaidAmount)), 2);
        so.BalanceAmount = Math.Round(Math.Max(0m, so.GrandTotal - so.PaidAmount), 2);

        _db.OrnamentSalesOrders.Add(so);

        if (!isEstimate)
        {
            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, effBranch, customer,
                "SO_INVOICE", invNumber, so.Id,
                so.GrandTotal, 0m, so.PaymentMode, so.TransactionRef,
                $"Sales Invoice {invNumber} ({so.TotalNetWeight:F3}g)", so.SalesPersonName, orderDate);

            if (so.PaidAmount > 0)
            {
                OrnamentsControllerSupport.PostPartyLedgerEntry(
                    _db, _currentUser.TenantId, effBranch, customer,
                    "RECEIPT", invNumber, so.Id,
                    0m, so.PaidAmount, so.PaymentMode, so.TransactionRef,
                    $"Payment received against {invNumber}", so.SalesPersonName, orderDate.AddMilliseconds(5));
            }
        }

        if (!isEstimate && dto.SourceEstimateId.HasValue)
        {
            var srcEst = await _db.OrnamentSalesOrders
                .FirstOrDefaultAsync(x => x.Id == dto.SourceEstimateId.Value && x.OrderType == "Estimate", ct);
            if (srcEst != null && srcEst.Status != "Cancelled")
            {
                srcEst.Status = "Converted";
                var tag = $"Converted to {invNumber}";
                srcEst.Remarks = string.IsNullOrWhiteSpace(srcEst.Remarks) ? tag : $"{srcEst.Remarks} | {tag}";
            }
        }

        await _db.SaveChangesAsync(ct);

        if (!isEstimate)
        {
            await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, customer, ct);
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new OrnamentSalesOrderDto(
            so.Id, so.BranchId, null, customer.Id, customer.FullName, customer.Mobile,
            customer.Address, customer.Gstin,
            so.SoNumber, so.InvoiceNumber, so.OrderDate, so.OrderType, so.Status,
            so.TotalQty, so.TotalGrossWeight, so.TotalStoneWeight, so.TotalNetWeight,
            so.SubTotalAmount, so.MakingAmount, so.DiscountAmount,
            so.OldGoldExchangeWeight, so.OldGoldExchangeAmount,
            so.GstAmount, so.GrandTotal, so.PaidAmount, so.BalanceAmount,
            so.PaymentMode, so.TransactionRef, so.SalesPersonName, so.Remarks, so.CreatedAt, null));
    }

    [HttpPost("orders/{id:guid}/cancel")]
    public async Task<ActionResult> CancelSalesOrder(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var so = await _db.OrnamentSalesOrders
            .Include(x => x.Customer)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (so == null) return NotFound(new { message = "Sales invoice not found." });
        if (so.Status == "Cancelled") return BadRequest(new { message = "Invoice is already cancelled." });

        bool isEstimate = string.Equals(so.OrderType, "Estimate", StringComparison.OrdinalIgnoreCase);
        if (!isEstimate && so.PaidAmount > 0m)
        {
            return BadRequest(new
            {
                message = $"Cannot cancel {so.InvoiceNumber} because ₹{so.PaidAmount:N2} is already settled against it. Reverse the payment first or record a Sale Return."
            });
        }

        if (!isEstimate && so.Customer != null)
        {
            var itemIds = so.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
            var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

            foreach (var line in so.Items)
            {
                if (!itemMap.TryGetValue(line.OrnamentItemId, out var master)) continue;
                OrnamentsControllerSupport.ApplyStockChange(
                    _db, _currentUser.TenantId, so.BranchId, master,
                    "CANCEL_IN", "SalesOrder", so.Id, so.InvoiceNumber,
                    line.Qty, line.GrossWeight, line.StoneWeight, line.NetWeight,
                    line.RatePerGram, $"Cancelled Sales Invoice {so.InvoiceNumber}", _currentUser.Username, DateTime.UtcNow);
            }

            if (so.GrandTotal > 0m)
            {
                OrnamentsControllerSupport.PostPartyLedgerEntry(
                    _db, _currentUser.TenantId, so.BranchId, so.Customer,
                    "SO_CANCEL", so.InvoiceNumber, so.Id,
                    0m, so.GrandTotal, "Cancellation", null,
                    $"Cancelled Sales Invoice {so.InvoiceNumber} ({so.TotalNetWeight:F3}g)", _currentUser.Username, DateTime.UtcNow);
            }
        }

        so.Status = "Cancelled";
        so.BalanceAmount = 0m;
        await _db.SaveChangesAsync(ct);

        if (!isEstimate && so.Customer != null)
        {
            await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, so.Customer, ct);
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new { message = $"{so.InvoiceNumber} cancelled cleanly. Stock & customer ledger restored." });
    }

    [HttpGet("customers/{customerId:guid}/returnable-invoices")]
    public async Task<ActionResult<List<OrnamentReturnableBillOptionDto>>> GetCustomerReturnableInvoices(
        Guid customerId,
        [FromQuery] Guid? branchId = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var invQuery = _db.OrnamentSalesOrders
            .AsNoTracking()
            .Where(s => s.CustomerId == customerId && s.OrderType != "Estimate" && s.Status != "Cancelled");
        if (effBranch.HasValue) invQuery = invQuery.Where(s => s.BranchId == effBranch.Value);

        var invoices = await invQuery
            .OrderByDescending(s => s.OrderDate)
            .ThenByDescending(s => s.CreatedAt)
            .Take(100)
            .Select(s => new
            {
                s.Id,
                s.InvoiceNumber,
                s.SoNumber,
                s.OrderDate,
                s.TotalQty,
                s.TotalNetWeight,
                s.GrandTotal
            })
            .ToListAsync(ct);

        var invIds = invoices.Select(x => x.Id).ToList();
        var priorReturns = invIds.Count == 0
            ? new List<(Guid SalesOrderId, int TotalQty, decimal TotalNetWeight)>()
            : (await _db.OrnamentSaleReturns
                .AsNoTracking()
                .Where(r => r.SalesOrderId.HasValue && invIds.Contains(r.SalesOrderId.Value) && r.Status != "Cancelled")
                .Select(r => new { SalesOrderId = r.SalesOrderId!.Value, r.TotalQty, r.TotalNetWeight })
                .ToListAsync(ct))
                .Select(x => (x.SalesOrderId, x.TotalQty, x.TotalNetWeight))
                .ToList();

        var retMap = priorReturns
            .GroupBy(x => x.SalesOrderId)
            .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.TotalQty), Wt: g.Sum(z => z.TotalNetWeight)));

        var options = invoices.Select(inv =>
        {
            var ret = retMap.GetValueOrDefault(inv.Id);
            int remQty = Math.Max(0, inv.TotalQty - ret.Qty);
            decimal remWt = Math.Round(Math.Max(0m, inv.TotalNetWeight - ret.Wt), 3);
            bool fully = remQty <= 0 && remWt <= 0.001m;
            return new OrnamentReturnableBillOptionDto(
                inv.Id, inv.InvoiceNumber, inv.SoNumber, inv.OrderDate,
                inv.TotalQty, inv.TotalNetWeight, ret.Qty, Math.Round(ret.Wt, 3),
                remQty, remWt, inv.GrandTotal, fully);
        }).ToList();

        return Ok(options);
    }

    [HttpGet("orders/{id:guid}/returnable-items")]
    public async Task<ActionResult<List<OrnamentReturnableLineDto>>> GetSalesOrderReturnableItems(
        Guid id,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var so = await _db.OrnamentSalesOrders
            .AsNoTracking()
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (so == null) return NotFound(new { message = "Sales invoice not found." });
        if (so.Status == "Cancelled" || string.Equals(so.OrderType, "Estimate", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "Cancelled orders or Estimates cannot be returned." });

        var priorItems = await _db.OrnamentSaleReturnItems
            .AsNoTracking()
            .Where(ri => ri.SaleReturn != null && ri.SaleReturn.SalesOrderId == so.Id && ri.SaleReturn.Status != "Cancelled")
            .Select(ri => new { ri.OrnamentItemId, ri.Qty, ri.NetWeight })
            .ToListAsync(ct);

        var priorMap = priorItems
            .GroupBy(x => x.OrnamentItemId)
            .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.Qty), Wt: g.Sum(z => z.NetWeight)));

        var itemIds = so.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var vaultMap = await _db.OrnamentItems
            .AsNoTracking()
            .Where(i => itemIds.Contains(i.Id))
            .ToDictionaryAsync(i => i.Id, ct);

        var result = so.Items.Select(line =>
        {
            var prev = priorMap.GetValueOrDefault(line.OrnamentItemId);
            int remQty = Math.Max(0, line.Qty - prev.Qty);
            decimal remNet = Math.Round(Math.Max(0m, line.NetWeight - prev.Wt), 3);
            var vault = vaultMap.GetValueOrDefault(line.OrnamentItemId);
            return new OrnamentReturnableLineDto(
                line.OrnamentItemId, line.ItemName, line.MetalType, line.Purity,
                line.Qty, prev.Qty, remQty, remQty,
                line.GrossWeight, line.StoneWeight, line.NetWeight,
                remNet, remNet, line.RatePerGram, line.MakingCharges, line.GstPercent,
                vault?.CurrentQty ?? 0, vault?.CurrentNetWeight ?? 0m);
        }).ToList();

        return Ok(result);
    }

    // ── Sale Returns (SR) ─────────────────────────────────────────────────────

    [HttpGet("returns")]
    public async Task<ActionResult<List<OrnamentSaleReturnDto>>> GetSaleReturns(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? customerId = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var query = _db.OrnamentSaleReturns
            .AsNoTracking()
            .Include(r => r.Branch)
            .Include(r => r.Customer)
            .Include(r => r.SalesOrder)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(r => r.BranchId == effBranch.Value);
        if (customerId.HasValue) query = query.Where(r => r.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.SrNumber.ToLower().Contains(term) ||
                (r.Customer != null && r.Customer.FullName.ToLower().Contains(term)));
        }

        var rows = await query
            .OrderByDescending(r => r.ReturnDate)
            .Select(r => new OrnamentSaleReturnDto(
                r.Id, r.BranchId, r.Branch != null ? r.Branch.Name : null,
                r.CustomerId, r.Customer != null ? r.Customer.FullName : "Customer",
                r.SalesOrderId, r.SalesOrder != null ? r.SalesOrder.InvoiceNumber : null,
                r.SrNumber, r.ReturnDate, r.Reason, r.Status,
                r.TotalQty, r.TotalGrossWeight, r.TotalNetWeight,
                r.SubTotalAmount, r.GstAmount, r.GrandTotal, r.RefundAmount, r.RefundMode,
                r.Remarks, r.CreatedByName, r.CreatedAt, null))
            .ToListAsync(ct);

        return Ok(rows);
    }

    [HttpGet("returns/paged")]
    public async Task<ActionResult<PagedResultDto<OrnamentSaleReturnDto>>> GetSaleReturnsPaged(
        [FromQuery] Guid? branchId = null,
        [FromQuery] Guid? customerId = null,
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
        var query = _db.OrnamentSaleReturns
            .AsNoTracking()
            .Include(r => r.Branch)
            .Include(r => r.Customer)
            .Include(r => r.SalesOrder)
            .AsQueryable();

        if (effBranch.HasValue) query = query.Where(r => r.BranchId == effBranch.Value);
        if (customerId.HasValue) query = query.Where(r => r.CustomerId == customerId.Value);
        if (fromDate.HasValue || toDate.HasValue)
        {
            var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, 365);
            query = query.Where(r => r.ReturnDate >= startUtc && r.ReturnDate < endUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(r =>
                r.SrNumber.ToLower().Contains(term) ||
                (r.Reason != null && r.Reason.ToLower().Contains(term)) ||
                r.Items.Any(i => i.ItemName.ToLower().Contains(term)) ||
                (r.Customer != null && r.Customer.FullName.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(ct);

        query = (sortBy ?? "").ToLowerInvariant() switch
        {
            "srnumber" => sortDescending ? query.OrderByDescending(r => r.SrNumber) : query.OrderBy(r => r.SrNumber),
            "customername" => sortDescending
                ? query.OrderByDescending(r => r.Customer != null ? r.Customer.FullName : "")
                : query.OrderBy(r => r.Customer != null ? r.Customer.FullName : ""),
            "totalnetweight" => sortDescending ? query.OrderByDescending(r => r.TotalNetWeight) : query.OrderBy(r => r.TotalNetWeight),
            "refundamount" or "grandtotal" => sortDescending ? query.OrderByDescending(r => r.RefundAmount) : query.OrderBy(r => r.RefundAmount),
            _ => sortDescending ? query.OrderByDescending(r => r.ReturnDate) : query.OrderBy(r => r.ReturnDate)
        };

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new OrnamentSaleReturnDto(
                r.Id, r.BranchId, r.Branch != null ? r.Branch.Name : null,
                r.CustomerId, r.Customer != null ? r.Customer.FullName : "Customer",
                r.SalesOrderId, r.SalesOrder != null ? r.SalesOrder.InvoiceNumber : null,
                r.SrNumber, r.ReturnDate, r.Reason, r.Status,
                r.TotalQty, r.TotalGrossWeight, r.TotalNetWeight,
                r.SubTotalAmount, r.GstAmount, r.GrandTotal, r.RefundAmount, r.RefundMode,
                r.Remarks, r.CreatedByName, r.CreatedAt, null))
            .ToListAsync(ct);

        var sumMap = await OrnamentsControllerSupport.LoadSaleReturnItemSummariesAsync(_db, items.Select(x => x.Id), ct);
        var enriched = items.Select(x => sumMap.TryGetValue(x.Id, out var m)
            ? x with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip }
            : x).ToList();

        return Ok(new PagedResultDto<OrnamentSaleReturnDto>(enriched, totalCount, pageNumber, pageSize));
    }

    [HttpGet("returns/{id:guid}")]
    public async Task<ActionResult<OrnamentSaleReturnDto>> GetSaleReturnById(Guid id, CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var r = await _db.OrnamentSaleReturns
            .AsNoTracking()
            .Include(x => x.Branch)
            .Include(x => x.Customer)
            .Include(x => x.SalesOrder)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == id, ct);

        if (r == null) return NotFound();

        var srItemIds = r.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var srVaultMap = srItemIds.Count > 0
            ? await _db.OrnamentItems.AsNoTracking().Where(i => srItemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, i => i.LocationVault, ct)
            : new Dictionary<Guid, string?>();

        return Ok(new OrnamentSaleReturnDto(
            r.Id, r.BranchId, r.Branch?.Name,
            r.CustomerId, r.Customer?.FullName ?? "Customer",
            r.SalesOrderId, r.SalesOrder?.InvoiceNumber,
            r.SrNumber, r.ReturnDate, r.Reason, r.Status,
            r.TotalQty, r.TotalGrossWeight, r.TotalNetWeight,
            r.SubTotalAmount, r.GstAmount, r.GrandTotal, r.RefundAmount, r.RefundMode,
            r.Remarks, r.CreatedByName, r.CreatedAt,
            r.Items.Select(i => new OrnamentSalesOrderItemViewDto(
                i.Id, i.OrnamentItemId, i.ItemName, null, "Gold", i.Purity, i.Qty,
                i.GrossWeight, 0m, i.NetWeight, i.RatePerGram, i.MakingCharges, 0m, 0m,
                Math.Round(i.NetWeight * i.RatePerGram + i.MakingCharges, 2),
                i.GstPercent, i.GstAmount, i.LineTotal,
                srVaultMap.GetValueOrDefault(i.OrnamentItemId))).ToList()));
    }

    [HttpPost("returns")]
    public async Task<ActionResult<OrnamentSaleReturnDto>> CreateSaleReturn(
        [FromBody] CreateOrnamentSaleReturnDto dto,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        if (dto.Items == null || dto.Items.Count == 0)
            return BadRequest(new { message = "Add at least one ornament item for sale return." });

        if (string.IsNullOrWhiteSpace(dto.Reason))
            return BadRequest(new { message = "Return reason is mandatory." });

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, dto.BranchId);
        var customer = await _db.OrnamentParties.FirstOrDefaultAsync(p => p.Id == dto.CustomerId, ct);
        if (customer == null) return BadRequest(new { message = "Customer not found." });

        var itemIds = dto.Items.Select(x => x.OrnamentItemId).Distinct().ToList();
        var itemMap = await _db.OrnamentItems.Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);

        if (OrnamentsControllerSupport.ValidateNoDuplicateItems(dto.Items.Select(x => x.OrnamentItemId), itemMap) is string dupErr)
            return BadRequest(new { message = dupErr });

        if (dto.SalesOrderId.HasValue)
        {
            var origSo = await _db.OrnamentSalesOrders
                .AsNoTracking()
                .Include(x => x.Items)
                .FirstOrDefaultAsync(x => x.Id == dto.SalesOrderId.Value, ct);
            if (origSo == null)
                return BadRequest(new { message = "Selected original invoice not found." });
            if (origSo.CustomerId != customer.Id)
                return BadRequest(new { message = "Selected invoice does not belong to this customer." });
            if (origSo.Status == "Cancelled" || string.Equals(origSo.OrderType, "Estimate", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "Cannot return items against a cancelled invoice or estimate." });

            var priorRet = await _db.OrnamentSaleReturnItems
                .AsNoTracking()
                .Where(ri => ri.SaleReturn != null && ri.SaleReturn.SalesOrderId == origSo.Id && ri.SaleReturn.Status != "Cancelled")
                .Select(ri => new { ri.OrnamentItemId, ri.Qty, ri.NetWeight })
                .ToListAsync(ct);
            var priorMap = priorRet.GroupBy(x => x.OrnamentItemId)
                .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.Qty), Wt: g.Sum(z => z.NetWeight)));
            var soldMap = origSo.Items.GroupBy(x => x.OrnamentItemId)
                .ToDictionary(g => g.Key, g => (Qty: g.Sum(z => z.Qty), Wt: g.Sum(z => z.NetWeight), Name: g.First().ItemName));

            foreach (var line in dto.Items)
            {
                if (!soldMap.TryGetValue(line.OrnamentItemId, out var sold))
                    return BadRequest(new { message = $"Item {line.ItemName} was not billed on invoice {origSo.InvoiceNumber}." });

                var prev = priorMap.GetValueOrDefault(line.OrnamentItemId);
                int remQty = Math.Max(0, sold.Qty - prev.Qty);
                decimal remWt = Math.Round(Math.Max(0m, sold.Wt - prev.Wt), 3);
                int reqQty = Math.Max(1, line.Qty);
                decimal reqNet = line.NetWeight > 0 ? line.NetWeight : Math.Max(0m, line.GrossWeight - line.StoneWeight);

                if (reqQty > remQty)
                    return BadRequest(new { message = $"Return qty exceeds remaining qty for {sold.Name} on {origSo.InvoiceNumber} (Returnable: {remQty} pcs, Requested: {reqQty} pcs)." });
                if (reqNet > remWt + 0.001m)
                    return BadRequest(new { message = $"Return net weight exceeds remaining weight for {sold.Name} on {origSo.InvoiceNumber} (Returnable: {remWt:F3}g, Requested: {reqNet:F3}g)." });
            }
        }

        var srNumber = await OrnamentsControllerSupport.NextVoucherNumberAsync(_db, _currentUser.TenantId, effBranch, "SR", ct);
        var retDate = dto.ReturnDate ?? DateTime.UtcNow;

        var sr = new OrnamentSaleReturn
        {
            Id = Guid.NewGuid(),
            TenantId = _currentUser.TenantId,
            BranchId = effBranch,
            CustomerId = customer.Id,
            SalesOrderId = dto.SalesOrderId,
            SrNumber = srNumber,
            ReturnDate = retDate,
            Reason = dto.Reason?.Trim(),
            Status = "Confirmed",
            RefundMode = string.IsNullOrWhiteSpace(dto.RefundMode) ? "LedgerAdjust" : dto.RefundMode.Trim(),
            Remarks = dto.Remarks?.Trim(),
            CreatedByName = _currentUser.Username,
            CreatedAt = DateTime.UtcNow
        };

        decimal subTotal = 0m, gstTotal = 0m, grossTotal = 0m, netTotal = 0m;
        int qtyTotal = 0;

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

            sr.Items.Add(new OrnamentSaleReturnItem
            {
                Id = Guid.NewGuid(),
                TenantId = _currentUser.TenantId,
                BranchId = effBranch,
                SaleReturnId = sr.Id,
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
                "SR_IN", "SaleReturn", sr.Id, srNumber,
                qty, line.GrossWeight, line.StoneWeight, netWt,
                line.RatePerGram, $"Returned by {customer.FullName}: {dto.Reason}", _currentUser.Username, retDate);

            qtyTotal += qty;
            grossTotal += line.GrossWeight;
            netTotal += netWt;
            subTotal += taxable;
            gstTotal += gstAmt;
        }

        sr.TotalQty = qtyTotal;
        sr.TotalGrossWeight = Math.Round(grossTotal, 3);
        sr.TotalNetWeight = Math.Round(netTotal, 3);
        sr.SubTotalAmount = Math.Round(subTotal, 2);
        sr.GstAmount = Math.Round(gstTotal, 2);
        sr.GrandTotal = Math.Round(subTotal + gstTotal, 2);
        sr.RefundAmount = Math.Round(Math.Min(sr.GrandTotal, Math.Max(0m, dto.RefundAmount)), 2);

        _db.OrnamentSaleReturns.Add(sr);

        // Credit note reduces customer receivable (-Cr)
        OrnamentsControllerSupport.PostPartyLedgerEntry(
            _db, _currentUser.TenantId, effBranch, customer,
            "SR_CREDIT_NOTE", srNumber, sr.Id,
            0m, sr.GrandTotal, sr.RefundMode, null,
            $"Sale Return {srNumber} ({sr.TotalNetWeight:F3}g)", _currentUser.Username, retDate);

        if (sr.RefundAmount > 0 && sr.RefundMode != "LedgerAdjust")
        {
            OrnamentsControllerSupport.PostPartyLedgerEntry(
                _db, _currentUser.TenantId, effBranch, customer,
                "PAYMENT", srNumber, sr.Id,
                sr.RefundAmount, 0m, sr.RefundMode, null,
                $"Refund paid against Sale Return {srNumber}", _currentUser.Username, retDate.AddMilliseconds(5));
        }

        await _db.SaveChangesAsync(ct);

        await OrnamentsControllerSupport.RecalculatePartyFifoLedgerAsync(_db, customer, ct);
        await _db.SaveChangesAsync(ct);

        return Ok(new OrnamentSaleReturnDto(
            sr.Id, sr.BranchId, null, customer.Id, customer.FullName, sr.SalesOrderId, null,
            sr.SrNumber, sr.ReturnDate, sr.Reason, sr.Status, sr.TotalQty, sr.TotalGrossWeight,
            sr.TotalNetWeight, sr.SubTotalAmount, sr.GstAmount, sr.GrandTotal, sr.RefundAmount,
            sr.RefundMode, sr.Remarks, sr.CreatedByName, sr.CreatedAt, null));
    }
}
