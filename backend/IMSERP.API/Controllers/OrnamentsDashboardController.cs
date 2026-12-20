using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IMSERP.API.Controllers;

[Authorize]
[ApiController]
[Route("api/ornaments-dashboard")]
public class OrnamentsDashboardController : ControllerBase
{
    private readonly IIMSERPDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public OrnamentsDashboardController(IIMSERPDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet("summary")]
    public async Task<ActionResult<OrnamentDashboardDto>> GetDashboardSummary(
        [FromQuery] Guid? branchId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] int days = 14,
        [FromQuery] int lowStockBelowQty = 5,
        CancellationToken ct = default)
    {
        if (!await OrnamentsControllerSupport.IsOrnamentsEntitledAsync(_db, _currentUser, ct))
            return Forbid();

        var effBranch = OrnamentsControllerSupport.ResolveEffectiveBranchId(_currentUser, branchId);
        var istNow = OrnamentsControllerSupport.GetIstNow();
        var istToday = istNow.Date;
        var todayStartUtc = DateTime.SpecifyKind(istToday, DateTimeKind.Unspecified).AddHours(-5.5);
        var todayEndUtc = todayStartUtc.AddDays(1);

        var rangeDays = Math.Clamp(days, 7, 90);
        var (startUtc, endUtc) = OrnamentsControllerSupport.GetIstDayRangeUtc(fromDate, toDate, rangeDays);

        // 1. Live metal rates + historical rate movement timeline
        var allRateQuery = _db.OrnamentMetalRates.AsNoTracking().AsQueryable();
        if (effBranch.HasValue)
            allRateQuery = allRateQuery.Where(r => r.BranchId == null || r.BranchId == effBranch.Value);

        var allHistoricalRates = await allRateQuery
            .OrderBy(r => r.EffectiveDate)
            .ThenBy(r => r.CreatedAt)
            .ThenBy(r => r.UpdatedAt)
            .ToListAsync(ct);

        var rawRates = allHistoricalRates
            .Where(r => r.IsActive)
            .OrderByDescending(r => r.BranchId.HasValue ? 1 : 0)
            .ThenBy(r => r.MetalType)
            .ThenBy(r => r.Purity)
            .ThenByDescending(r => r.EffectiveDate)
            .ToList();

        var rateHistory = new List<OrnamentRateHistoryPointDto>();
        var lastRateByPurity = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        foreach (var r in allHistoricalRates)
        {
            var rKey = $"{r.MetalType.Trim()}::{r.Purity.Trim()}";
            bool hasPrev = lastRateByPurity.TryGetValue(rKey, out var prevRate);
            decimal changeAmt = hasPrev ? Math.Round(r.RatePerGram - prevRate, 2) : 0m;
            decimal changePct = hasPrev && prevRate > 0 ? Math.Round(changeAmt / prevRate * 100m, 2) : 0m;
            lastRateByPurity[rKey] = r.RatePerGram;

            rateHistory.Add(new OrnamentRateHistoryPointDto(
                r.Id,
                r.MetalType.Trim(),
                r.Purity.Trim(),
                r.RatePerGram,
                hasPrev ? prevRate : r.RatePerGram,
                changeAmt,
                changePct,
                r.EffectiveDate,
                r.UpdatedByName,
                r.IsActive));
        }

        // Keep entries inside selected window or at least recent 12 entries per metal/purity (capped at 250)
        var minWindowUtc = startUtc < DateTime.UtcNow.AddDays(-90) ? startUtc : startUtc;
        var recentByPurityIds = rateHistory
            .GroupBy(h => $"{h.MetalType}::{h.Purity}", StringComparer.OrdinalIgnoreCase)
            .SelectMany(g => g.Where(x => x.EffectiveDate >= minWindowUtc).Count() >= 2
                ? g.Where(x => x.EffectiveDate >= minWindowUtc)
                : g.TakeLast(12))
            .Select(x => x.Id)
            .ToHashSet();

        rateHistory = rateHistory
            .Where(h => recentByPurityIds.Contains(h.Id))
            .OrderBy(h => h.EffectiveDate)
            .TakeLast(250)
            .ToList();

        var seenRateKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var liveRates = new List<OrnamentMetalRateDto>();
        var rateLookup = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        var linkedByPurity = await OrnamentsControllerSupport.GetLinkedItemsByPurityAsync(_db, effBranch, ct);
        foreach (var r in rawRates)
        {
            var key = $"{r.MetalType.Trim()}::{r.Purity.Trim()}";
            if (!seenRateKeys.Add(key)) continue;
            rateLookup[key] = r.RatePerGram;
            if (!rateLookup.ContainsKey(r.MetalType.Trim())) rateLookup[r.MetalType.Trim()] = r.RatePerGram;
            liveRates.Add(OrnamentsControllerSupport.ToMetalRateDto(r, linkedByPurity));
        }

        // 2. Sales Orders
        var soQuery = _db.OrnamentSalesOrders.AsNoTracking().Include(x => x.Customer).Where(x => x.OrderType == "TaxInvoice" && x.Status != "Cancelled");
        if (effBranch.HasValue) soQuery = soQuery.Where(x => x.BranchId == effBranch.Value);

        var periodSales = await soQuery
            .Where(x => x.OrderDate >= startUtc && x.OrderDate < endUtc)
            .ToListAsync(ct);

        var todaySalesAmt = periodSales.Where(x => x.OrderDate >= todayStartUtc && x.OrderDate < todayEndUtc).Sum(x => x.GrandTotal);
        if (startUtc > todayStartUtc)
        {
            todaySalesAmt = await soQuery
                .Where(x => x.OrderDate >= todayStartUtc && x.OrderDate < todayEndUtc)
                .SumAsync(x => (decimal?)x.GrandTotal, ct) ?? 0m;
        }

        // 3. Purchase Orders
        var poQuery = _db.OrnamentPurchaseOrders.AsNoTracking().Include(x => x.Supplier).Where(x => x.Status == "Received");
        if (effBranch.HasValue) poQuery = poQuery.Where(x => x.BranchId == effBranch.Value);

        var periodPurchases = await poQuery
            .Where(x => x.PoDate >= startUtc && x.PoDate < endUtc)
            .ToListAsync(ct);

        var todayPurchaseAmt = periodPurchases.Where(x => x.PoDate >= todayStartUtc && x.PoDate < todayEndUtc).Sum(x => x.GrandTotal);
        if (startUtc > todayStartUtc)
        {
            todayPurchaseAmt = await poQuery
                .Where(x => x.PoDate >= todayStartUtc && x.PoDate < todayEndUtc)
                .SumAsync(x => (decimal?)x.GrandTotal, ct) ?? 0m;
        }

        // 4. Returns
        var srQuery = _db.OrnamentSaleReturns.AsNoTracking().Include(x => x.Customer).Where(x => x.ReturnDate >= startUtc && x.ReturnDate < endUtc);
        var prQuery = _db.OrnamentPurchaseReturns.AsNoTracking().Include(x => x.Supplier).Where(x => x.ReturnDate >= startUtc && x.ReturnDate < endUtc);
        if (effBranch.HasValue)
        {
            srQuery = srQuery.Where(x => x.BranchId == effBranch.Value);
            prQuery = prQuery.Where(x => x.BranchId == effBranch.Value);
        }
        var periodSaleReturns = await srQuery.ToListAsync(ct);
        var periodPurchaseReturns = await prQuery.ToListAsync(ct);

        // 5. Vault Items & Valuation
        var itemsQuery = _db.OrnamentItems.AsNoTracking().Include(i => i.Category).Include(i => i.Branch).Where(i => i.IsActive);
        if (effBranch.HasValue) itemsQuery = itemsQuery.Where(i => i.BranchId == effBranch.Value);
        var items = await itemsQuery.ToListAsync(ct);

        var threshold = Math.Clamp(lowStockBelowQty, 0, 1000);
        var itemDtos = items.Select(i =>
        {
            var key = $"{i.MetalType.Trim()}::{i.Purity.Trim()}";
            var rate = i.DefaultRatePerGram > 0
                ? i.DefaultRatePerGram
                : (rateLookup.TryGetValue(key, out var r1) ? r1 : (rateLookup.TryGetValue(i.MetalType.Trim(), out var r2) ? r2 : 0m));
            var estVal = Math.Round(i.CurrentNetWeight * rate, 2);
            bool isLowStock = (threshold > 0 && i.CurrentQty < threshold) || i.CurrentQty <= i.ReorderLevelQty;
            return new OrnamentItemDto(
                i.Id, i.BranchId, i.Branch?.Name, i.CategoryId, i.Category?.Name,
                i.ItemCode, i.HuidCode, i.Barcode, i.ItemName, i.MetalType, i.Purity, i.Unit, i.HsnCode,
                rate, i.MakingChargeType, i.MakingChargeValue, i.WastagePercent, i.GstPercent,
                i.CurrentQty, i.CurrentGrossWeight, i.CurrentStoneWeight, i.CurrentNetWeight,
                i.ReorderLevelQty, i.LocationVault, estVal, isLowStock, i.IsActive, i.UpdatedAt);
        }).ToList();

        var lowStockItems = itemDtos
            .Where(i => i.IsLowStock)
            .OrderBy(i => i.CurrentQty)
            .ThenBy(i => i.ItemName)
            .Take(20)
            .ToList();

        var metalBreakdown = itemDtos
            .GroupBy(i => $"{i.MetalType} {i.Purity}")
            .Select(g => new OrnamentMetalBreakdownDto(
                g.Key,
                g.Count(),
                g.Sum(x => x.CurrentQty),
                Math.Round(g.Sum(x => x.CurrentNetWeight), 3),
                Math.Round(g.Sum(x => x.EstimatedValuation), 2)))
            .OrderByDescending(x => x.EstimatedValue)
            .ToList();

        // 6. Parties & Ledgers (Receivables & Payables)
        var partiesQuery = _db.OrnamentParties.AsNoTracking().Include(p => p.Branch).Where(p => p.IsActive);
        if (effBranch.HasValue) partiesQuery = partiesQuery.Where(p => p.BranchId == null || p.BranchId == effBranch.Value);
        var parties = await partiesQuery.ToListAsync(ct);

        OrnamentPartyDto MapParty(IMSERP.Domain.Entities.OrnamentParty p) => new(
            p.Id, p.BranchId, p.Branch?.Name, p.PartyType, p.PartyCode, p.FullName, p.CompanyName,
            p.Mobile, p.WhatsAppPhone, p.Email, p.Address, p.City, p.State, p.Gstin, p.PanNumber,
            p.CreditLimit, p.OpeningBalance, p.OpeningBalanceType, p.CurrentBalance, p.Notes, p.IsActive, p.CreatedAt);

        var totalReceivable = Math.Round(
            parties.Where(p => !string.Equals(p.PartyType, "Supplier", StringComparison.OrdinalIgnoreCase) && p.CurrentBalance > 0)
                   .Sum(p => p.CurrentBalance), 2);
        var totalPayable = Math.Round(
            parties.Where(p => string.Equals(p.PartyType, "Supplier", StringComparison.OrdinalIgnoreCase) && p.CurrentBalance < 0)
                   .Sum(p => Math.Abs(p.CurrentBalance)), 2);

        var topReceivables = parties
            .Where(p => !string.Equals(p.PartyType, "Supplier", StringComparison.OrdinalIgnoreCase) && p.CurrentBalance > 0)
            .OrderByDescending(p => p.CurrentBalance)
            .Take(6)
            .Select(MapParty)
            .ToList();

        var topPayables = parties
            .Where(p => string.Equals(p.PartyType, "Supplier", StringComparison.OrdinalIgnoreCase) && p.CurrentBalance < 0)
            .OrderBy(p => p.CurrentBalance)
            .Take(6)
            .Select(MapParty)
            .ToList();

        // 7. IST Daily Trend Series
        var startIstDate = startUtc.AddHours(5.5).Date;
        var endIstDate = endUtc.AddHours(5.5).AddTicks(-1).Date;
        int spanDays = Math.Clamp((endIstDate - startIstDate).Days + 1, 1, 31);
        if ((endIstDate - startIstDate).Days + 1 > 31)
            startIstDate = endIstDate.AddDays(-30);

        var trendSeries = new List<OrnamentTrendPointDto>(spanDays);
        for (var d = startIstDate; d <= endIstDate; d = d.AddDays(1))
        {
            var daySales = periodSales.Where(x => x.OrderDate.AddHours(5.5).Date == d).ToList();
            var dayPurchases = periodPurchases.Where(x => x.PoDate.AddHours(5.5).Date == d).ToList();
            trendSeries.Add(new OrnamentTrendPointDto(
                d.ToString("dd MMM"),
                Math.Round(daySales.Sum(x => x.GrandTotal), 2),
                Math.Round(dayPurchases.Sum(x => x.GrandTotal), 2),
                Math.Round(daySales.Sum(x => x.TotalNetWeight), 3),
                Math.Round(dayPurchases.Sum(x => x.TotalNetWeight), 3)));
        }

        // 8. Recent Unified Activity Feed (SO, SR, PO, PR)
        var recent = new List<OrnamentRecentActivityDto>();
        recent.AddRange(periodSales.OrderByDescending(x => x.OrderDate).Take(6).Select(x => new OrnamentRecentActivityDto(
            x.Id, "SO", x.InvoiceNumber, x.Customer?.FullName ?? "Customer", x.TotalNetWeight, x.GrandTotal, x.Status, x.PaymentMode, x.OrderDate)));
        recent.AddRange(periodPurchases.OrderByDescending(x => x.PoDate).Take(6).Select(x => new OrnamentRecentActivityDto(
            x.Id, "PO", x.PoNumber, x.Supplier?.FullName ?? "Supplier", x.TotalNetWeight, x.GrandTotal, x.Status, x.PaymentMode, x.PoDate)));
        recent.AddRange(periodSaleReturns.OrderByDescending(x => x.ReturnDate).Take(4).Select(x => new OrnamentRecentActivityDto(
            x.Id, "SR", x.SrNumber, x.Customer?.FullName ?? "Customer", x.TotalNetWeight, x.GrandTotal, x.Status, x.RefundMode, x.ReturnDate)));
        recent.AddRange(periodPurchaseReturns.OrderByDescending(x => x.ReturnDate).Take(4).Select(x => new OrnamentRecentActivityDto(
            x.Id, "PR", x.PrNumber, x.Supplier?.FullName ?? "Supplier", x.TotalNetWeight, x.GrandTotal, x.Status, x.SettlementMode, x.ReturnDate)));

        var recentFeed = recent.OrderByDescending(r => r.Timestamp).Take(12).ToList();
        var soSum = await OrnamentsControllerSupport.LoadSalesOrderItemSummariesAsync(
            _db, recentFeed.Where(x => x.VoucherType == "SO").Select(x => x.Id), ct);
        var poSum = await OrnamentsControllerSupport.LoadPurchaseOrderItemSummariesAsync(
            _db, recentFeed.Where(x => x.VoucherType == "PO").Select(x => x.Id), ct);
        var srSum = await OrnamentsControllerSupport.LoadSaleReturnItemSummariesAsync(
            _db, recentFeed.Where(x => x.VoucherType == "SR").Select(x => x.Id), ct);
        var prSum = await OrnamentsControllerSupport.LoadPurchaseReturnItemSummariesAsync(
            _db, recentFeed.Where(x => x.VoucherType == "PR").Select(x => x.Id), ct);

        recentFeed = recentFeed.Select(r =>
        {
            (string? Summary, string? Tooltip) m = r.VoucherType switch
            {
                "SO" => soSum.GetValueOrDefault(r.Id),
                "PO" => poSum.GetValueOrDefault(r.Id),
                "SR" => srSum.GetValueOrDefault(r.Id),
                "PR" => prSum.GetValueOrDefault(r.Id),
                _ => default
            };
            return m.Summary != null ? r with { ItemSummary = m.Summary, ItemsTooltip = m.Tooltip } : r;
        }).ToList();

        return Ok(new OrnamentDashboardDto(
            TodaySalesAmount: Math.Round(todaySalesAmt, 2),
            PeriodSalesAmount: Math.Round(periodSales.Sum(x => x.GrandTotal), 2),
            PeriodSalesCount: periodSales.Count,
            PeriodSalesNetWeightGrams: Math.Round(periodSales.Sum(x => x.TotalNetWeight), 3),
            TodayPurchaseAmount: Math.Round(todayPurchaseAmt, 2),
            PeriodPurchaseAmount: Math.Round(periodPurchases.Sum(x => x.GrandTotal), 2),
            PeriodPurchaseCount: periodPurchases.Count,
            PeriodPurchaseNetWeightGrams: Math.Round(periodPurchases.Sum(x => x.TotalNetWeight), 3),
            PeriodSaleReturnAmount: Math.Round(periodSaleReturns.Sum(x => x.GrandTotal), 2),
            PeriodPurchaseReturnAmount: Math.Round(periodPurchaseReturns.Sum(x => x.GrandTotal), 2),
            TotalVaultValuation: Math.Round(itemDtos.Sum(x => x.EstimatedValuation), 2),
            TotalVaultQty: itemDtos.Sum(x => x.CurrentQty),
            TotalVaultGrossWeightGrams: Math.Round(itemDtos.Sum(x => x.CurrentGrossWeight), 3),
            TotalVaultNetWeightGrams: Math.Round(itemDtos.Sum(x => x.CurrentNetWeight), 3),
            TotalCustomerReceivable: totalReceivable,
            TotalSupplierPayable: totalPayable,
            TotalCustomersCount: parties.Count(p => p.PartyType == "Customer" || p.PartyType == "Both"),
            TotalSuppliersCount: parties.Count(p => p.PartyType == "Supplier" || p.PartyType == "Both"),
            LowStockItemsCount: itemDtos.Count(i => i.IsLowStock),
            LiveMetalRates: liveRates,
            TrendSeries: trendSeries,
            MetalBreakdown: metalBreakdown,
            LowStockItems: lowStockItems,
            TopCustomerReceivables: topReceivables,
            TopSupplierPayables: topPayables,
            RecentTransactions: recentFeed,
            RateHistory: rateHistory));
    }
}
