using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

internal static class OrnamentsControllerSupport
{
    public static async Task<bool> IsOrnamentsEntitledAsync(
        IIMSERPDbContext db,
        ICurrentUserService currentUser,
        CancellationToken ct = default)
    {
        if (string.Equals(currentUser.UserRole, "SuperAdmin", StringComparison.OrdinalIgnoreCase))
            return true;

        var tenant = await db.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => t.Id == currentUser.TenantId)
            .Select(t => new { t.HasOrnamentsModule, t.LicensedModules })
            .FirstOrDefaultAsync(ct);

        if (tenant == null) return false;
        if (!string.IsNullOrWhiteSpace(tenant.LicensedModules))
        {
            var hasInCsv = tenant.LicensedModules
                .Split(',', StringSplitOptions.RemoveEmptyEntries)
                .Any(m => string.Equals(m.Trim(), "Ornaments", StringComparison.OrdinalIgnoreCase));
            if (!hasInCsv) return false;
        }
        return tenant.HasOrnamentsModule;
    }

    public static Guid? ResolveEffectiveBranchId(ICurrentUserService currentUser, Guid? requestedBranchId)
        => currentUser.BranchId ?? requestedBranchId;

    public static string? ValidateNoDuplicateItems(
        IEnumerable<Guid> itemIds,
        IReadOnlyDictionary<Guid, OrnamentItem> itemMap)
    {
        var dupId = itemIds
            .GroupBy(id => id)
            .FirstOrDefault(g => g.Count() > 1)?.Key;

        if (!dupId.HasValue) return null;
        var name = itemMap.TryGetValue(dupId.Value, out var item) ? item.ItemName : "Selected ornament";
        return $"Duplicate item '{name}' is not allowed in the same transaction. Combine quantity and weight on a single row.";
    }

    public static string GetFiscalYearLabel(DateTime istNow)
    {
        int fyStart = istNow.Month >= 4 ? istNow.Year : istNow.Year - 1;
        return $"{fyStart % 100:D2}{(fyStart + 1) % 100:D2}";
    }

    public static DateTime GetIstNow()
        => DateTime.UtcNow.AddHours(5.5);

    public static (DateTime StartUtc, DateTime EndUtc) GetIstDayRangeUtc(DateTime? fromDate, DateTime? toDate, int defaultDaysBack = 30)
    {
        var istToday = GetIstNow().Date;
        var fromIst = (fromDate?.Date ?? istToday.AddDays(-defaultDaysBack + 1));
        var toIst = (toDate?.Date ?? istToday);
        var startUtc = DateTime.SpecifyKind(fromIst, DateTimeKind.Unspecified).AddHours(-5.5);
        var endUtc = DateTime.SpecifyKind(toIst.AddDays(1), DateTimeKind.Unspecified).AddHours(-5.5);
        return (startUtc, endUtc);
    }

    public static async Task<string> NextVoucherNumberAsync(
        IIMSERPDbContext db,
        Guid tenantId,
        Guid? branchId,
        string prefix,
        CancellationToken ct = default)
    {
        var fy = GetFiscalYearLabel(GetIstNow());
        var seq = await db.OrnamentBillSequences
            .FirstOrDefaultAsync(s =>
                s.TenantId == tenantId &&
                s.BranchId == branchId &&
                s.Prefix == prefix &&
                s.FiscalYear == fy, ct);

        if (seq == null)
        {
            seq = new OrnamentBillSequence
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                BranchId = branchId,
                Prefix = prefix,
                FiscalYear = fy,
                LastNumber = 1
            };
            db.OrnamentBillSequences.Add(seq);
        }
        else
        {
            seq.LastNumber += 1;
        }

        return $"{prefix}-{fy}-{seq.LastNumber:D4}";
    }

    public static void ApplyStockChange(
        IIMSERPDbContext db,
        Guid tenantId,
        Guid? branchId,
        OrnamentItem item,
        string movementType,
        string referenceType,
        Guid? referenceId,
        string referenceNumber,
        int qtyDelta,
        decimal grossWeightDelta,
        decimal stoneWeightDelta,
        decimal netWeightDelta,
        decimal ratePerGram,
        string? notes,
        string? createdByName,
        DateTime? movementDate = null)
    {
        item.CurrentQty = Math.Max(0, item.CurrentQty + qtyDelta);
        item.CurrentGrossWeight = Math.Max(0m, Math.Round(item.CurrentGrossWeight + grossWeightDelta, 3));
        item.CurrentStoneWeight = Math.Max(0m, Math.Round(item.CurrentStoneWeight + stoneWeightDelta, 3));
        item.CurrentNetWeight = Math.Max(0m, Math.Round(item.CurrentNetWeight + netWeightDelta, 3));
        item.UpdatedAt = DateTime.UtcNow;

        db.OrnamentStockMovements.Add(new OrnamentStockMovement
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            BranchId = branchId ?? item.BranchId,
            OrnamentItemId = item.Id,
            MovementType = movementType,
            ReferenceType = referenceType,
            ReferenceId = referenceId,
            ReferenceNumber = referenceNumber,
            QtyChange = qtyDelta,
            GrossWeightChange = Math.Round(grossWeightDelta, 3),
            NetWeightChange = Math.Round(netWeightDelta, 3),
            BalanceQty = item.CurrentQty,
            BalanceNetWeight = item.CurrentNetWeight,
            RatePerGram = ratePerGram,
            Notes = notes,
            CreatedByName = createdByName,
            MovementDate = movementDate ?? DateTime.UtcNow
        });
    }

    /// <summary>
    /// Signed balance convention: positive (+) = Receivable (Dr), negative (-) = Payable (Cr).
    /// Debit increases balance (+debit); Credit decreases balance (-credit).
    /// </summary>
    public static void PostPartyLedgerEntry(
        IIMSERPDbContext db,
        Guid tenantId,
        Guid? branchId,
        OrnamentParty party,
        string entryType,
        string voucherNumber,
        Guid? referenceId,
        decimal debitAmount,
        decimal creditAmount,
        string paymentMode,
        string? transactionRef,
        string? narration,
        string? createdByName,
        DateTime? entryDate = null)
    {
        var dr = Math.Round(Math.Max(0m, debitAmount), 2);
        var cr = Math.Round(Math.Max(0m, creditAmount), 2);
        party.CurrentBalance = Math.Round(party.CurrentBalance + dr - cr, 2);
        party.UpdatedAt = DateTime.UtcNow;

        db.OrnamentPartyLedgers.Add(new OrnamentPartyLedger
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            BranchId = branchId ?? party.BranchId,
            PartyId = party.Id,
            EntryType = entryType,
            VoucherNumber = voucherNumber,
            ReferenceId = referenceId,
            DebitAmount = dr,
            CreditAmount = cr,
            RunningBalance = party.CurrentBalance,
            PaymentMode = string.IsNullOrWhiteSpace(paymentMode) ? "Ledger" : paymentMode.Trim(),
            TransactionRef = transactionRef,
            Narration = narration,
            EntryDate = entryDate ?? DateTime.UtcNow,
            CreatedByName = createdByName
        });
    }

    public static async Task<List<(string BillNumber, decimal SettledAmount)>> ApplyCustomerReceiptFifoAsync(
        IIMSERPDbContext db,
        OrnamentParty party,
        decimal totalSettlementAmount,
        CancellationToken ct = default)
    {
        if (totalSettlementAmount <= 0m) return new();

        var openBills = await db.OrnamentSalesOrders
            .Where(s => s.CustomerId == party.Id && s.OrderType != "Estimate" && s.Status != "Cancelled" && s.BalanceAmount > 0m)
            .OrderBy(s => s.OrderDate)
            .ThenBy(s => s.CreatedAt)
            .ToListAsync(ct);

        decimal openSum = openBills.Sum(b => b.BalanceAmount);
        decimal unbilledOpening = Math.Max(0m, Math.Round(party.CurrentBalance - openSum, 2));
        decimal remainingForBills = Math.Max(0m, Math.Round(totalSettlementAmount - unbilledOpening, 2));

        var allocations = new List<(string BillNumber, decimal SettledAmount)>();
        foreach (var bill in openBills)
        {
            if (remainingForBills <= 0m) break;
            var alloc = Math.Min(bill.BalanceAmount, remainingForBills);
            bill.PaidAmount = Math.Round(bill.PaidAmount + alloc, 2);
            bill.BalanceAmount = Math.Round(bill.BalanceAmount - alloc, 2);
            remainingForBills = Math.Round(remainingForBills - alloc, 2);
            allocations.Add((bill.InvoiceNumber, alloc));
        }
        return allocations;
    }

    public static async Task<List<(string BillNumber, decimal SettledAmount)>> ApplySupplierPaymentFifoAsync(
        IIMSERPDbContext db,
        OrnamentParty party,
        decimal totalSettlementAmount,
        CancellationToken ct = default)
    {
        if (totalSettlementAmount <= 0m) return new();

        var openBills = await db.OrnamentPurchaseOrders
            .Where(p => p.SupplierId == party.Id && p.Status != "Cancelled" && p.BalanceAmount > 0m)
            .OrderBy(p => p.PoDate)
            .ThenBy(p => p.CreatedAt)
            .ToListAsync(ct);

        decimal openSum = openBills.Sum(b => b.BalanceAmount);
        decimal supplierPayableBalance = Math.Max(0m, -party.CurrentBalance);
        decimal unbilledOpening = Math.Max(0m, Math.Round(supplierPayableBalance - openSum, 2));
        decimal remainingForBills = Math.Max(0m, Math.Round(totalSettlementAmount - unbilledOpening, 2));

        var allocations = new List<(string BillNumber, decimal SettledAmount)>();
        foreach (var bill in openBills)
        {
            if (remainingForBills <= 0m) break;
            var alloc = Math.Min(bill.BalanceAmount, remainingForBills);
            bill.PaidAmount = Math.Round(bill.PaidAmount + alloc, 2);
            bill.BalanceAmount = Math.Round(bill.BalanceAmount - alloc, 2);
            remainingForBills = Math.Round(remainingForBills - alloc, 2);
            allocations.Add((bill.PoNumber, alloc));
        }
        return allocations;
    }

    /// <summary>
    /// Deterministically rebuilds RunningBalance, CurrentBalance, and strict FIFO bill settlements
    /// across all Customer TaxInvoices and Supplier Received POs from immutable ledger history.
    /// Automatically handles Payment Reversals, Discount Adjustments, and Customer/Supplier Advances.
    /// </summary>
    public static async Task RecalculatePartyFifoLedgerAsync(
        IIMSERPDbContext db,
        OrnamentParty party,
        CancellationToken ct = default)
    {
        var ledgers = await db.OrnamentPartyLedgers
            .Where(l => l.PartyId == party.Id)
            .OrderBy(l => l.EntryDate)
            .ThenBy(l => l.Id)
            .ToListAsync(ct);

        decimal running = 0m;
        foreach (var l in ledgers)
        {
            running = Math.Round(running + l.DebitAmount - l.CreditAmount, 2);
            l.RunningBalance = running;
        }
        party.CurrentBalance = running;
        party.UpdatedAt = DateTime.UtcNow;

        var byId = ledgers.ToDictionary(l => l.Id);
        decimal openingDr = ledgers.Where(l => l.EntryType == "OPENING").Sum(l => l.DebitAmount);
        decimal openingCr = ledgers.Where(l => l.EntryType == "OPENING").Sum(l => l.CreditAmount);

        bool isSupplierOnly = string.Equals(party.PartyType, "Supplier", StringComparison.OrdinalIgnoreCase);

        decimal customerCredits = 0m;
        decimal supplierDebits = 0m;

        if (isSupplierOnly)
        {
            supplierDebits += openingDr - openingCr;
        }
        else
        {
            customerCredits += openingCr - openingDr;
        }

        foreach (var l in ledgers)
        {
            switch (l.EntryType)
            {
                case "RECEIPT":
                    if (l.VoucherNumber.StartsWith("PR-", StringComparison.OrdinalIgnoreCase))
                        supplierDebits -= l.CreditAmount;
                    else
                        customerCredits += l.CreditAmount - l.DebitAmount;
                    break;

                case "ADVANCE_RECEIPT":
                case "SR_CREDIT_NOTE":
                    customerCredits += l.CreditAmount - l.DebitAmount;
                    break;

                case "PAYMENT":
                case "ADVANCE_PAYMENT":
                case "PR_DEBIT_NOTE":
                    if (l.EntryType == "PAYMENT" && l.VoucherNumber.StartsWith("SR-", StringComparison.OrdinalIgnoreCase))
                        customerCredits -= l.DebitAmount;
                    else
                        supplierDebits += l.DebitAmount - l.CreditAmount;
                    break;

                case "ADJUSTMENT":
                    if (l.CreditAmount > 0m) customerCredits += l.CreditAmount;
                    if (l.DebitAmount > 0m) supplierDebits += l.DebitAmount;
                    break;

                case "REVERSAL":
                    if (l.ReferenceId.HasValue && byId.TryGetValue(l.ReferenceId.Value, out var orig))
                    {
                        bool origWasCustomer = (orig.EntryType is "RECEIPT" or "ADVANCE_RECEIPT" && !orig.VoucherNumber.StartsWith("PR-", StringComparison.OrdinalIgnoreCase))
                            || (orig.EntryType == "PAYMENT" && orig.VoucherNumber.StartsWith("SR-", StringComparison.OrdinalIgnoreCase))
                            || (orig.EntryType == "ADJUSTMENT" && orig.CreditAmount > 0m);
                        if (origWasCustomer)
                            customerCredits -= l.DebitAmount - l.CreditAmount;
                        else
                            supplierDebits -= l.CreditAmount - l.DebitAmount;
                    }
                    else
                    {
                        if (l.DebitAmount > 0m) customerCredits -= l.DebitAmount;
                        if (l.CreditAmount > 0m) supplierDebits -= l.CreditAmount;
                    }
                    break;
            }
        }

        var salesOrders = await db.OrnamentSalesOrders
            .Where(s => s.CustomerId == party.Id && s.OrderType != "Estimate" && s.Status != "Cancelled")
            .OrderBy(s => s.OrderDate)
            .ThenBy(s => s.CreatedAt)
            .ToListAsync(ct);

        decimal remainingCustCredit = Math.Max(0m, Math.Round(customerCredits, 2));
        foreach (var so in salesOrders)
        {
            var paid = Math.Min(so.GrandTotal, remainingCustCredit);
            so.PaidAmount = Math.Round(paid, 2);
            so.BalanceAmount = Math.Round(Math.Max(0m, so.GrandTotal - paid), 2);
            remainingCustCredit = Math.Round(remainingCustCredit - paid, 2);
        }

        var purchaseOrders = await db.OrnamentPurchaseOrders
            .Where(p => p.SupplierId == party.Id && p.Status == "Received")
            .OrderBy(p => p.PoDate)
            .ThenBy(p => p.CreatedAt)
            .ToListAsync(ct);

        decimal remainingSuppDebit = Math.Max(0m, Math.Round(supplierDebits, 2));
        foreach (var po in purchaseOrders)
        {
            var paid = Math.Min(po.GrandTotal, remainingSuppDebit);
            po.PaidAmount = Math.Round(paid, 2);
            po.BalanceAmount = Math.Round(Math.Max(0m, po.GrandTotal - paid), 2);
            remainingSuppDebit = Math.Round(remainingSuppDebit - paid, 2);
        }
    }

    public static async Task<Dictionary<string, decimal>> GetLatestRateLookupAsync(
        IIMSERPDbContext db,
        Guid? branchId,
        CancellationToken ct = default)
    {
        var rates = await db.OrnamentMetalRates
            .AsNoTracking()
            .Where(r => r.IsActive && (!branchId.HasValue || r.BranchId == null || r.BranchId == branchId))
            .OrderByDescending(r => r.BranchId.HasValue ? 1 : 0)
            .ThenByDescending(r => r.EffectiveDate)
            .ThenByDescending(r => r.UpdatedAt)
            .ToListAsync(ct);

        var dict = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        foreach (var r in rates)
        {
            var key = $"{r.MetalType.Trim()}::{r.Purity.Trim()}";
            if (!dict.ContainsKey(key)) dict[key] = r.RatePerGram;
            var metalOnly = r.MetalType.Trim();
            if (!dict.ContainsKey(metalOnly)) dict[metalOnly] = r.RatePerGram;
        }
        return dict;
    }

    public static (string? Summary, string? Tooltip) FormatItemsSummary(
        IReadOnlyList<(string ItemName, string Purity, int Qty, decimal NetWeight)> lines)
    {
        if (lines.Count == 0) return (null, null);
        var first = lines[0];
        var summary = lines.Count == 1
            ? first.ItemName
            : $"{first.ItemName} (+{lines.Count - 1} more)";
        var tooltip = string.Join("\n", lines.Select((l, idx) =>
            $"{idx + 1}. {l.ItemName} ({l.Purity} • {l.Qty} pc{(l.Qty == 1 ? "" : "s")} • {l.NetWeight:F3}g)"));
        return (summary, tooltip);
    }

    public static async Task<Dictionary<Guid, (string? Summary, string? Tooltip)>> LoadSalesOrderItemSummariesAsync(
        IIMSERPDbContext db,
        IEnumerable<Guid> orderIds,
        CancellationToken ct = default)
    {
        var ids = orderIds.Distinct().ToList();
        if (ids.Count == 0) return new();
        var rows = await db.OrnamentSalesOrderItems
            .AsNoTracking()
            .Where(i => ids.Contains(i.SalesOrderId))
            .Select(i => new { i.SalesOrderId, i.ItemName, i.Purity, i.Qty, i.NetWeight })
            .ToListAsync(ct);

        return rows
            .GroupBy(r => r.SalesOrderId)
            .ToDictionary(
                g => g.Key,
                g => FormatItemsSummary(g.Select(x => (x.ItemName, x.Purity, x.Qty, x.NetWeight)).ToList()));
    }

    public static async Task<Dictionary<Guid, (string? Summary, string? Tooltip)>> LoadSaleReturnItemSummariesAsync(
        IIMSERPDbContext db,
        IEnumerable<Guid> returnIds,
        CancellationToken ct = default)
    {
        var ids = returnIds.Distinct().ToList();
        if (ids.Count == 0) return new();
        var rows = await db.OrnamentSaleReturnItems
            .AsNoTracking()
            .Where(i => ids.Contains(i.SaleReturnId))
            .Select(i => new { i.SaleReturnId, i.ItemName, i.Purity, i.Qty, i.NetWeight })
            .ToListAsync(ct);

        return rows
            .GroupBy(r => r.SaleReturnId)
            .ToDictionary(
                g => g.Key,
                g => FormatItemsSummary(g.Select(x => (x.ItemName, x.Purity, x.Qty, x.NetWeight)).ToList()));
    }

    public static async Task<Dictionary<Guid, (string? Summary, string? Tooltip)>> LoadPurchaseOrderItemSummariesAsync(
        IIMSERPDbContext db,
        IEnumerable<Guid> orderIds,
        CancellationToken ct = default)
    {
        var ids = orderIds.Distinct().ToList();
        if (ids.Count == 0) return new();
        var rows = await db.OrnamentPurchaseOrderItems
            .AsNoTracking()
            .Where(i => ids.Contains(i.PurchaseOrderId))
            .Select(i => new { i.PurchaseOrderId, i.ItemName, i.Purity, i.Qty, i.NetWeight })
            .ToListAsync(ct);

        return rows
            .GroupBy(r => r.PurchaseOrderId)
            .ToDictionary(
                g => g.Key,
                g => FormatItemsSummary(g.Select(x => (x.ItemName, x.Purity, x.Qty, x.NetWeight)).ToList()));
    }

    public static async Task<Dictionary<Guid, (string? Summary, string? Tooltip)>> LoadPurchaseReturnItemSummariesAsync(
        IIMSERPDbContext db,
        IEnumerable<Guid> returnIds,
        CancellationToken ct = default)
    {
        var ids = returnIds.Distinct().ToList();
        if (ids.Count == 0) return new();
        var rows = await db.OrnamentPurchaseReturnItems
            .AsNoTracking()
            .Where(i => ids.Contains(i.PurchaseReturnId))
            .Select(i => new { i.PurchaseReturnId, i.ItemName, i.Purity, i.Qty, i.NetWeight })
            .ToListAsync(ct);

        return rows
            .GroupBy(r => r.PurchaseReturnId)
            .ToDictionary(
                g => g.Key,
                g => FormatItemsSummary(g.Select(x => (x.ItemName, x.Purity, x.Qty, x.NetWeight)).ToList()));
    }

    public static async Task<List<OrnamentPartyLedgerEntryDto>> AttachLedgerItemSummariesAsync(
        IIMSERPDbContext db,
        List<OrnamentPartyLedgerEntryDto> entries,
        CancellationToken ct = default)
    {
        if (entries.Count == 0) return entries;

        var soIds = entries.Where(e => e.ReferenceId.HasValue && e.EntryType is "SO_INVOICE" or "SO_CANCEL").Select(e => e.ReferenceId!.Value).Distinct().ToList();
        var poIds = entries.Where(e => e.ReferenceId.HasValue && e.EntryType is "PO_BILL" or "PO_CANCEL").Select(e => e.ReferenceId!.Value).Distinct().ToList();
        var srIds = entries.Where(e => e.ReferenceId.HasValue && e.EntryType == "SR_CREDIT_NOTE").Select(e => e.ReferenceId!.Value).Distinct().ToList();
        var prIds = entries.Where(e => e.ReferenceId.HasValue && e.EntryType == "PR_DEBIT_NOTE").Select(e => e.ReferenceId!.Value).Distinct().ToList();

        var soMap = await LoadSalesOrderItemSummariesAsync(db, soIds, ct);
        var poMap = await LoadPurchaseOrderItemSummariesAsync(db, poIds, ct);
        var srMap = await LoadSaleReturnItemSummariesAsync(db, srIds, ct);
        var prMap = await LoadPurchaseReturnItemSummariesAsync(db, prIds, ct);

        return entries.Select(e =>
        {
            if (!e.ReferenceId.HasValue) return e;
            (string? Summary, string? Tooltip) found = e.EntryType switch
            {
                "SO_INVOICE" or "SO_CANCEL" => soMap.GetValueOrDefault(e.ReferenceId.Value),
                "PO_BILL" or "PO_CANCEL" => poMap.GetValueOrDefault(e.ReferenceId.Value),
                "SR_CREDIT_NOTE" => srMap.GetValueOrDefault(e.ReferenceId.Value),
                "PR_DEBIT_NOTE" => prMap.GetValueOrDefault(e.ReferenceId.Value),
                _ => default
            };
            return found.Summary != null ? e with { ItemSummary = found.Summary, ItemsTooltip = found.Tooltip } : e;
        }).ToList();
    }

    public static async Task<Dictionary<string, List<string>>> GetLinkedItemsByPurityAsync(
        IIMSERPDbContext db,
        Guid? effBranch,
        CancellationToken ct = default)
    {
        var query = db.OrnamentItems
            .AsNoTracking()
            .Where(i => i.IsActive);

        if (effBranch.HasValue)
            query = query.Where(i => i.BranchId == null || i.BranchId == effBranch.Value);

        var items = await query
            .Select(i => new { i.MetalType, i.Purity, i.ItemName })
            .ToListAsync(ct);

        return items
            .Where(i => !string.IsNullOrWhiteSpace(i.MetalType) && !string.IsNullOrWhiteSpace(i.Purity) && !string.IsNullOrWhiteSpace(i.ItemName))
            .GroupBy(i => $"{i.MetalType.Trim()}::{i.Purity.Trim()}", StringComparer.OrdinalIgnoreCase)
            .ToDictionary(
                g => g.Key,
                g => g.Select(x => x.ItemName.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(n => n).ToList(),
                StringComparer.OrdinalIgnoreCase);
    }

    public static OrnamentMetalRateDto ToMetalRateDto(
        OrnamentMetalRate r,
        IReadOnlyDictionary<string, List<string>> linkedByPurity)
    {
        var key = $"{r.MetalType.Trim()}::{r.Purity.Trim()}";
        linkedByPurity.TryGetValue(key, out var names);
        return new OrnamentMetalRateDto(
            r.Id, r.BranchId, r.MetalType, r.Purity, r.RatePerGram,
            r.EffectiveDate, r.UpdatedByName, r.IsActive, r.UpdatedAt,
            names?.Count ?? 0, names);
    }
}
