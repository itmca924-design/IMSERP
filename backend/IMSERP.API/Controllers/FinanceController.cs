using IMSERP.Application.DTOs;
using IMSERP.Application.Interfaces;
using IMSERP.Domain.Entities;
using IMSERP.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;

namespace IMSERP.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class FinanceController : ControllerBase
{
    private readonly IIMSERPDbContext _dbContext;
    private readonly ICurrentUserService _currentUser;

    public FinanceController(IIMSERPDbContext dbContext, ICurrentUserService currentUser)
    {
        _dbContext = dbContext;
        _currentUser = currentUser;
    }

    // =========================================================================
    // 1. PROFIT & LOSS STATEMENT (INCOME & EXPENDITURE)
    // =========================================================================

    // =========================================================================
    // 1. PROFIT & LOSS STATEMENT (INCOME & EXPENDITURE)
    // =========================================================================

    [HttpGet("profit-loss")]
    public async Task<ActionResult<ProfitLossReportDto>> GetProfitLoss(
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string? financialYear = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? academicScope = "All")
    {
        var tenantId = _currentUser.TenantId;
        DateTime start;
        DateTime end;
        string scope = string.IsNullOrWhiteSpace(academicScope) ? "All" : academicScope.Trim();

        // 1. Determine Date Range
        if (!string.IsNullOrWhiteSpace(financialYear) && financialYear.Contains('-'))
        {
            var parts = financialYear.Split('-');
            if (int.TryParse(parts[0], out int startYear) && int.TryParse(parts[1], out int endYear))
            {
                start = new DateTime(startYear, 4, 1, 0, 0, 0, DateTimeKind.Utc);
                end = new DateTime(endYear, 3, 31, 23, 59, 59, DateTimeKind.Utc);
            }
            else
            {
                var now = DateTime.UtcNow;
                int currentYear = now.Month >= 4 ? now.Year : now.Year - 1;
                start = new DateTime(currentYear, 4, 1, 0, 0, 0, DateTimeKind.Utc);
                end = new DateTime(currentYear + 1, 3, 31, 23, 59, 59, DateTimeKind.Utc);
                financialYear = $"{currentYear}-{currentYear + 1}";
            }
        }
        else if (fromDate.HasValue && toDate.HasValue)
        {
            start = DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Utc);
            end = DateTime.SpecifyKind(toDate.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc);
            financialYear = $"{start.Year}-{end.Year}";
        }
        else
        {
            var now = DateTime.UtcNow;
            int currentYear = now.Month >= 4 ? now.Year : now.Year - 1;
            start = new DateTime(currentYear, 4, 1, 0, 0, 0, DateTimeKind.Utc);
            end = new DateTime(currentYear + 1, 3, 31, 23, 59, 59, DateTimeKind.Utc);
            financialYear = $"{currentYear}-{currentYear + 1}";
        }

        // Branch Details
        string branchName = "All Branches Consolidated";
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            var branch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == branchId.Value);
            if (branch != null) branchName = branch.Name;
        }

        // 2. Query Fee Payments with Scope & Branch Filters (exclude synthetic FIFO advance adjustments so cash is never double-counted)
        var feePaymentsQuery = _dbContext.FeePayments
            .AsNoTracking()
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Items)
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
            .Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= start && p.PaymentDate <= end);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            feePaymentsQuery = feePaymentsQuery.Where(p => p.BranchId == branchId.Value || (p.Invoice != null && p.Invoice.BranchId == branchId.Value));
        }

        if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
        {
            feePaymentsQuery = feePaymentsQuery.Where(p => p.Invoice != null && (
                p.Invoice.InvoiceCategory == "School" ||
                p.Invoice.InvoiceCategory == "Integrated" ||
                (p.Invoice.InvoiceCategory != "Coaching" && (p.Invoice.ClassId != null || (p.Invoice.Student != null && (p.Invoice.Student.IsSchoolStudent || p.Invoice.Student.ClassId != null))))
            ));
        }
        else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
        {
            feePaymentsQuery = feePaymentsQuery.Where(p => p.Invoice != null && (
                p.Invoice.InvoiceCategory == "Coaching" ||
                p.Invoice.InvoiceCategory == "Integrated" ||
                (p.Invoice.InvoiceCategory != "School" && (p.Invoice.Student != null && (p.Invoice.Student.IsCoachingStudent || p.Invoice.Student.BatchId != null)))
            ));
        }

        var feePayments = await feePaymentsQuery.ToListAsync();
        decimal realizedFeeCollections = feePayments.Sum(p => p.AmountPaid);

        // 3. Query Invoices Billed in This Period for Accrual Revenue & Receivables
        var periodInvoicesQuery = _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Include(i => i.Student)
            .Where(i => i.TenantId == tenantId && i.CreatedAt >= start && i.CreatedAt <= end && i.Status != InvoiceStatus.Cancelled);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            periodInvoicesQuery = periodInvoicesQuery.Where(i => i.BranchId == branchId.Value);
        }

        if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
        {
            periodInvoicesQuery = periodInvoicesQuery.Where(i => 
                i.InvoiceCategory == "School" || 
                i.InvoiceCategory == "Integrated" ||
                (i.InvoiceCategory != "Coaching" && (i.ClassId != null || (i.Student != null && (i.Student.IsSchoolStudent || i.Student.ClassId != null))))
            );
        }
        else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
        {
            periodInvoicesQuery = periodInvoicesQuery.Where(i => 
                i.InvoiceCategory == "Coaching" || 
                i.InvoiceCategory == "Integrated" ||
                (i.InvoiceCategory != "School" && (i.Student != null && (i.Student.IsCoachingStudent || i.Student.BatchId != null)))
            );
        }

        var periodInvoices = await periodInvoicesQuery.ToListAsync();
        decimal totalBilledPeriodInvoices = periodInvoices.Sum(i => i.TotalAmount);
        decimal accruedFeeReceivables = Math.Max(0m, periodInvoices.Sum(i => i.TotalAmount - i.PaidAmount));

        // 4. Query Library Fines Collected in Period
        decimal libraryFinesIncome = 0m;
        if (!scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
        {
            var libFinesQuery = _dbContext.LibraryCirculations
                .AsNoTracking()
                .Where(c => c.TenantId == tenantId && c.FineStatus == "Paid" && c.FineAmount > 0 &&
                            ((c.FinePaidAt.HasValue && c.FinePaidAt.Value >= start && c.FinePaidAt.Value <= end) ||
                             (!c.FinePaidAt.HasValue && c.CreatedAt >= start && c.CreatedAt <= end)));

            if (branchId.HasValue && branchId.Value != Guid.Empty)
            {
                libFinesQuery = libFinesQuery.Where(c => c.BranchId == branchId.Value);
            }

            libraryFinesIncome = await libFinesQuery.SumAsync(c => (decimal?)c.FineAmount) ?? 0m;
        }

        // 4.1 Query Inventory Outward Kit & Store Sales (Paid) minus Cash/Bank Sale Return Refunds
        var kitSalesPeriodQuery = _dbContext.InventoryOutwards
            .AsNoTracking()
            .Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && o.IssueDate >= start && o.IssueDate <= end);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            kitSalesPeriodQuery = kitSalesPeriodQuery.Where(o => o.BranchId == branchId.Value);
        }
        var kitSalesPeriodList = await kitSalesPeriodQuery.ToListAsync();

        var saleReturnsPeriodQuery = _dbContext.InventorySaleReturns
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && r.ReturnDate >= start && r.ReturnDate <= end);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            saleReturnsPeriodQuery = saleReturnsPeriodQuery.Where(r => r.BranchId == branchId.Value);
        }
        var saleReturnsPeriodList = await saleReturnsPeriodQuery.ToListAsync();

        decimal kitSalesIncome = Math.Max(0m, kitSalesPeriodList.Sum(o => o.TotalAmount) - saleReturnsPeriodList.Sum(r => r.TotalAmount));

        decimal totalRealizedCollections = realizedFeeCollections + libraryFinesIncome + kitSalesIncome;
        // Total Direct Earned Income (Accrual basis: Total Billed Fees + Library fines collected + Kit sales)
        // If no invoices were generated yet but payments exist, ensure totalDirectIncome >= realizedCollections
        decimal totalDirectIncome = Math.Max(totalRealizedCollections, totalBilledPeriodInvoices + libraryFinesIncome + kitSalesIncome);

        // 5. Intelligent Multi-Division Income Head Categorization
        var incomeMap = new Dictionary<string, (decimal Amount, string Category, string Division)>(StringComparer.OrdinalIgnoreCase);

        // Add Kit Sales Income to breakdown if collected
        if (kitSalesIncome > 0)
        {
            incomeMap["Uniform, Books & Student Kit Sales"] = (
                kitSalesIncome,
                "Store & Auxiliary Revenue",
                "Store & Catalog"
            );
        }

        // Process from period invoices items (or fee payments if no invoice items)
        if (periodInvoices.Count > 0)
        {
            foreach (var inv in periodInvoices)
            {
                string division = (inv.ClassId.HasValue && inv.Student?.BatchId != null) ? "Integrated Division" :
                                  (inv.ClassId.HasValue || (inv.Student?.IsSchoolStudent ?? false) || inv.InvoiceCategory == "School") ? "School Division" :
                                  (inv.Student?.IsCoachingStudent ?? true || inv.InvoiceCategory == "Coaching") ? "Coaching Division" : "Institutional";

                if (inv.Items != null && inv.Items.Count > 0)
                {
                    foreach (var item in inv.Items)
                    {
                        string head = string.IsNullOrWhiteSpace(item.HeadName) ? "Tuition Fee" : item.HeadName.Trim();
                        string category = CategorizeIncomeHead(head, division);

                        if (incomeMap.TryGetValue(head, out var val))
                            incomeMap[head] = (val.Amount + item.Amount, category, division);
                        else
                            incomeMap[head] = (item.Amount, category, division);
                    }
                }
                else
                {
                    string head = !string.IsNullOrWhiteSpace(inv.Title) ? inv.Title : $"{division} Academic Fee";
                    string category = CategorizeIncomeHead(head, division);
                    if (incomeMap.TryGetValue(head, out var val))
                        incomeMap[head] = (val.Amount + inv.TotalAmount, category, division);
                    else
                        incomeMap[head] = (inv.TotalAmount, category, division);
                }
            }
        }
        else
        {
            // Fallback from fee payments
            foreach (var p in feePayments)
            {
                string division = (p.Invoice?.ClassId != null || (p.Invoice?.Student?.IsSchoolStudent ?? false)) ? "School Division" : "Coaching Division";
                if (p.Invoice?.Items != null && p.Invoice.Items.Count > 0)
                {
                    decimal invTotal = p.Invoice.TotalAmount > 0 ? p.Invoice.TotalAmount : 1m;
                    foreach (var it in p.Invoice.Items)
                    {
                        string head = string.IsNullOrWhiteSpace(it.HeadName) ? "Tuition Fee" : it.HeadName.Trim();
                        decimal proportional = Math.Round((it.Amount / invTotal) * p.AmountPaid, 2);
                        string category = CategorizeIncomeHead(head, division);
                        if (incomeMap.TryGetValue(head, out var val))
                            incomeMap[head] = (val.Amount + proportional, category, division);
                        else
                            incomeMap[head] = (proportional, category, division);
                    }
                }
                else
                {
                    string head = p.Invoice?.InvoiceCategory ?? "Academic Fees";
                    string category = CategorizeIncomeHead(head, division);
                    if (incomeMap.TryGetValue(head, out var val))
                        incomeMap[head] = (val.Amount + p.AmountPaid, category, division);
                    else
                        incomeMap[head] = (p.AmountPaid, category, division);
                }
            }
        }

        // Add Library Fines to income breakdown if collected
        if (libraryFinesIncome > 0)
        {
            incomeMap["Library Overdue Fines & Late Return Charges"] = (
                libraryFinesIncome,
                "Library & Resource Center",
                "Learning Resource"
            );
        }

        // If realized fee collections exceed billed invoices in the period due to Advance Fee Deposits collected, include the unadjusted advance inflow in the breakdown
        decimal currentBreakdownSum = incomeMap.Values.Sum(x => x.Amount);
        if (totalDirectIncome > currentBreakdownSum)
        {
            decimal advanceCarryForwardInflow = Math.Round(totalDirectIncome - currentBreakdownSum, 2);
            if (advanceCarryForwardInflow > 0)
            {
                incomeMap["Advance Fee Received (Carry-Forward Credit)"] = (
                    advanceCarryForwardInflow,
                    "Advance & Pre-Paid Fees",
                    "Institutional"
                );
            }
        }

        if (incomeMap.Count == 0 && totalDirectIncome > 0)
        {
            incomeMap["Academic Tuition Fee"] = (totalDirectIncome, "Academic Fees", "General Institutional");
        }

        decimal sumIncomeMap = incomeMap.Values.Sum(x => x.Amount);
        var incomeSummaryList = incomeMap.Select(kv => new IncomeHeadSummaryDto(
            Category: kv.Value.Category,
            HeadName: kv.Key,
            Amount: kv.Value.Amount,
            PercentageOfTotal: sumIncomeMap > 0 ? Math.Round((kv.Value.Amount / sumIncomeMap) * 100m, 1) : 0m,
            Division: kv.Value.Division
        )).OrderByDescending(x => x.Amount).ToList();

        // 6. Query Payroll Expenses from TeacherSalaryPayments
        var salaryPaymentsQuery = _dbContext.TeacherSalaryPayments
            .AsNoTracking()
            .Include(s => s.Teacher)
            .Where(s => s.TenantId == tenantId && s.PaymentDate >= start && s.PaymentDate <= end);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            salaryPaymentsQuery = salaryPaymentsQuery.Where(s => s.Teacher != null && s.Teacher.BranchId == branchId.Value);
        }

        if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
        {
            salaryPaymentsQuery = salaryPaymentsQuery.Where(s => s.Teacher != null && s.Teacher.Department != "Coaching");
        }
        else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
        {
            salaryPaymentsQuery = salaryPaymentsQuery.Where(s => s.Teacher != null && s.Teacher.Department == "Coaching");
        }

        var salaryPayments = await salaryPaymentsQuery.ToListAsync();
        // GrossAmount is the real economic payroll expense incurred by the institution
        decimal totalPayrollExpense = salaryPayments.Sum(s => s.GrossAmount > 0 ? s.GrossAmount : s.NetPaid);

        // 7. Query Operating Expenses from ExpenseVouchers
        var vouchersQuery = _dbContext.ExpenseVouchers
            .AsNoTracking()
            .Include(v => v.Category)
            .Where(v => v.TenantId == tenantId && v.ExpenseDate >= start && v.ExpenseDate <= end);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            vouchersQuery = vouchersQuery.Where(v => v.BranchId == branchId.Value);
        }

        var vouchers = await vouchersQuery.ToListAsync();

        // 7.1 Query Inventory Supplies Procurement Expenses (Net Vendor Payments minus Refunds + Direct Paid Market Purchases)
        var vPayAllPeriodQuery = _dbContext.InventoryVendorPayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.PaymentDate >= start && p.PaymentDate <= end);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            vPayAllPeriodQuery = vPayAllPeriodQuery.Where(p => p.BranchId == branchId.Value);
        }
        var vPayAllPeriodList = await vPayAllPeriodQuery.ToListAsync();
        var vPayPeriodList = vPayAllPeriodList.Where(p => !string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase)).ToList();
        var vPayRefundPeriodList = vPayAllPeriodList.Where(p => string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase)).ToList();

        var directInvPeriodQuery = _dbContext.InventoryInwards
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId && !w.VendorId.HasValue && w.PaymentStatus == "Paid" && w.InwardDate >= start && w.InwardDate <= end);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            directInvPeriodQuery = directInvPeriodQuery.Where(w => w.BranchId == branchId.Value);
        }
        var directInvPeriodList = await directInvPeriodQuery.ToListAsync();

        decimal totalInventoryProcurement = Math.Max(0m,
            vPayPeriodList.Sum(p => p.Amount) - vPayRefundPeriodList.Sum(p => p.Amount) + directInvPeriodList.Sum(w => w.NetAmount));

        decimal totalOperatingExpense = vouchers.Sum(v => v.Amount) + totalInventoryProcurement;
        decimal totalExpense = totalPayrollExpense + totalOperatingExpense;

        // Group Expenses
        var expenseSummaryList = new List<ExpenseHeadSummaryDto>();

        if (totalPayrollExpense > 0)
        {
            expenseSummaryList.Add(new ExpenseHeadSummaryDto(
                Category: "Payroll & Human Resources",
                HeadName: "Faculty & Staff Gross Salaries (incl. statutory withholdings)",
                Amount: totalPayrollExpense,
                PercentageOfTotal: totalExpense > 0 ? Math.Round((totalPayrollExpense / totalExpense) * 100m, 1) : 0m,
                IsPayroll: true
            ));
        }

        if (totalInventoryProcurement > 0)
        {
            expenseSummaryList.Add(new ExpenseHeadSummaryDto(
                Category: "Store & Inventory Procurement",
                HeadName: "Store Stock Supplies & Vendor Payments",
                Amount: totalInventoryProcurement,
                PercentageOfTotal: totalExpense > 0 ? Math.Round((totalInventoryProcurement / totalExpense) * 100m, 1) : 0m,
                IsPayroll: false
            ));
        }

        var groupedVouchers = vouchers
            .GroupBy(v => v.Category != null ? v.Category.Name : "General Operating Expenses")
            .OrderByDescending(g => g.Sum(x => x.Amount));

        foreach (var g in groupedVouchers)
        {
            decimal sum = g.Sum(x => x.Amount);
            expenseSummaryList.Add(new ExpenseHeadSummaryDto(
                Category: "Operational Expenses",
                HeadName: g.Key,
                Amount: sum,
                PercentageOfTotal: totalExpense > 0 ? Math.Round((sum / totalExpense) * 100m, 1) : 0m,
                IsPayroll: false
            ));
        }

        // 8. Monthly Surplus Trend (12 Months)
        var monthlyTrends = new List<MonthlySurplusTrendDto>();
        var curMonth = new DateTime(start.Year, start.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        while (curMonth <= end)
        {
            int yr = curMonth.Year;
            int mo = curMonth.Month;
            string monthLabel = curMonth.ToString("MMM yyyy", CultureInfo.InvariantCulture);

            decimal monthBilled = periodInvoices
                .Where(i => i.CreatedAt.Year == yr && i.CreatedAt.Month == mo)
                .Sum(i => i.TotalAmount);

            decimal monthRealized = feePayments
                .Where(p => p.PaymentDate.Year == yr && p.PaymentDate.Month == mo)
                .Sum(p => p.AmountPaid);

            decimal monthKitSales = kitSalesPeriodList
                .Where(o => o.IssueDate.Year == yr && o.IssueDate.Month == mo)
                .Sum(o => o.TotalAmount)
                - saleReturnsPeriodList
                .Where(r => r.ReturnDate.Year == yr && r.ReturnDate.Month == mo)
                .Sum(r => r.TotalAmount);

            decimal monthIncome = Math.Max(monthRealized, monthBilled) + Math.Max(0m, monthKitSales);

            decimal monthPayroll = salaryPayments
                .Where(s => s.PaymentDate.Year == yr && s.PaymentDate.Month == mo)
                .Sum(s => s.GrossAmount > 0 ? s.GrossAmount : s.NetPaid);

            decimal monthOpex = vouchers
                .Where(v => v.ExpenseDate.Year == yr && v.ExpenseDate.Month == mo)
                .Sum(v => v.Amount);

            decimal monthInventory = Math.Max(0m,
                vPayPeriodList
                    .Where(p => p.PaymentDate.Year == yr && p.PaymentDate.Month == mo)
                    .Sum(p => p.Amount)
                - vPayRefundPeriodList
                    .Where(p => p.PaymentDate.Year == yr && p.PaymentDate.Month == mo)
                    .Sum(p => p.Amount)
                + directInvPeriodList
                    .Where(w => w.InwardDate.Year == yr && w.InwardDate.Month == mo)
                    .Sum(w => w.NetAmount));

            decimal monthExpense = monthPayroll + monthOpex + monthInventory;
            decimal monthSurplus = monthIncome - monthExpense;

            monthlyTrends.Add(new MonthlySurplusTrendDto(
                MonthName: monthLabel,
                Month: mo,
                Year: yr,
                TotalIncome: monthIncome,
                TotalExpense: monthExpense,
                NetSurplus: monthSurplus,
                RealizedCollections: monthRealized
            ));

            curMonth = curMonth.AddMonths(1);
        }

        // 9. Net Profit / Loss Calculation
        decimal netProfitOrLoss = totalDirectIncome - totalExpense;
        decimal profitMargin = totalDirectIncome > 0 ? Math.Round((netProfitOrLoss / totalDirectIncome) * 100m, 1) : 0m;
        bool isSurplus = netProfitOrLoss >= 0;

        var report = new ProfitLossReportDto(
            FromDate: start,
            ToDate: end,
            FinancialYear: financialYear,
            BranchId: branchId,
            BranchName: branchName,
            TotalDirectIncome: totalDirectIncome,
            TotalPayrollExpense: totalPayrollExpense,
            TotalOperatingExpense: totalOperatingExpense,
            TotalExpense: totalExpense,
            NetProfitOrLoss: netProfitOrLoss,
            ProfitMarginPercentage: profitMargin,
            IsSurplus: isSurplus,
            Incomes: incomeSummaryList,
            Expenses: expenseSummaryList,
            MonthlyTrends: monthlyTrends,
            AcademicScope: scope,
            RealizedCashCollections: totalRealizedCollections,
            AccruedFeeReceivables: accruedFeeReceivables,
            LibraryFinesIncome: libraryFinesIncome
        );

        return Ok(report);
    }

    // =========================================================================
    // 2. BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)
    // =========================================================================

    [HttpGet("balance-sheet")]
    public async Task<ActionResult<BalanceSheetReportDto>> GetBalanceSheet(
        [FromQuery] DateTime? asOfDate = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? academicScope = "All")
    {
        var tenantId = _currentUser.TenantId;
        DateTime cutoff = asOfDate.HasValue 
            ? DateTime.SpecifyKind(asOfDate.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc)
            : DateTime.UtcNow;
        string scope = string.IsNullOrWhiteSpace(academicScope) ? "All" : academicScope.Trim();

        string branchName = "All Branches Consolidated";
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            var branch = await _dbContext.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == branchId.Value);
            if (branch != null) branchName = branch.Name;
        }

        // ─── A. CURRENT ASSETS ──────────────────────────────────────────
        // 1. Fee Payments Received up to cutoff (exclude synthetic FIFO advance adjustments so cash/bank is never double-counted)
        var feePaymentsBase = _dbContext.FeePayments
            .AsNoTracking()
            .Include(p => p.Invoice)
                .ThenInclude(i => i!.Student)
            .Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate <= cutoff);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            feePaymentsBase = feePaymentsBase.Where(p => p.BranchId == branchId.Value || (p.Invoice != null && p.Invoice.BranchId == branchId.Value));
        }

        if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
        {
            feePaymentsBase = feePaymentsBase.Where(p => p.Invoice != null && (
                p.Invoice.InvoiceCategory == "School" ||
                p.Invoice.InvoiceCategory == "Integrated" ||
                (p.Invoice.InvoiceCategory != "Coaching" && (p.Invoice.ClassId != null || (p.Invoice.Student != null && (p.Invoice.Student.IsSchoolStudent || p.Invoice.Student.ClassId != null))))
            ));
        }
        else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
        {
            feePaymentsBase = feePaymentsBase.Where(p => p.Invoice != null && (
                p.Invoice.InvoiceCategory == "Coaching" ||
                p.Invoice.InvoiceCategory == "Integrated" ||
                (p.Invoice.InvoiceCategory != "School" && (p.Invoice.Student != null && (p.Invoice.Student.IsCoachingStudent || p.Invoice.Student.BatchId != null)))
            ));
        }

        var feePaymentsCutoff = await feePaymentsBase.ToListAsync();
        decimal cashFeeCollected = feePaymentsCutoff.Where(p => p.Mode == PaymentMode.Cash).Sum(p => p.AmountPaid);
        decimal bankFeeCollected = feePaymentsCutoff.Where(p => p.Mode != PaymentMode.Cash).Sum(p => p.AmountPaid);

        // 2. Library Fines Received up to cutoff
        var libFinesCutoff = await _dbContext.LibraryCirculations
            .AsNoTracking()
            .Where(c => c.TenantId == tenantId && c.FineStatus == "Paid" && c.FineAmount > 0 &&
                        ((c.FinePaidAt.HasValue && c.FinePaidAt.Value <= cutoff) || (!c.FinePaidAt.HasValue && c.CreatedAt <= cutoff)) &&
                        (!branchId.HasValue || c.BranchId == branchId.Value))
            .ToListAsync();
        decimal cashLibFines = libFinesCutoff.Sum(c => c.FineAmount); // Library counter collected cash

        // 3. Salaries Paid up to cutoff
        var salariesBase = _dbContext.TeacherSalaryPayments
            .AsNoTracking()
            .Include(s => s.Teacher)
            .Where(s => s.TenantId == tenantId && s.PaymentDate <= cutoff);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            salariesBase = salariesBase.Where(s => s.Teacher != null && s.Teacher.BranchId == branchId.Value);
        }

        var salariesCutoff = await salariesBase.ToListAsync();
        decimal cashSalariesPaid = salariesCutoff.Where(s => s.PaymentMode == SalaryPaymentMode.Cash).Sum(s => s.NetPaid);
        decimal bankSalariesPaid = salariesCutoff.Where(s => s.PaymentMode != SalaryPaymentMode.Cash).Sum(s => s.NetPaid);
        decimal totalAdvancesAdjustedInSalaries = salariesCutoff.Sum(s => s.AdvanceAdjusted);
        decimal totalStatutoryDeductions = salariesCutoff.Sum(s =>
        {
            decimal itemized = (s.PFDeduction ?? 0m) + (s.TDSDeduction ?? 0m) + (s.OtherStatutoryDeduction ?? 0m);
            return itemized > 0 ? itemized : s.Deductions;
        });

        // 4. Staff Salary Advances Disbursed up to cutoff
        var advancesBase = _dbContext.TeacherSalaryAdvances
            .AsNoTracking()
            .Include(a => a.Teacher)
            .Where(a => a.TenantId == tenantId && (a.ApprovedDate ?? a.RequestDate) <= cutoff && (a.Status == AdvanceStatus.Approved || a.Status == AdvanceStatus.Adjusted));

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            advancesBase = advancesBase.Where(a => a.Teacher != null && a.Teacher.BranchId == branchId.Value);
        }

        var advancesCutoff = await advancesBase.ToListAsync();
        decimal totalAdvancesDisbursed = advancesCutoff.Sum(a => a.Amount);
        decimal remainingStaffAdvances = Math.Max(0m, totalAdvancesDisbursed - totalAdvancesAdjustedInSalaries);

        // 5. Operating Expenses up to cutoff
        var vouchersBase = _dbContext.ExpenseVouchers
            .AsNoTracking()
            .Where(v => v.TenantId == tenantId && v.ExpenseDate <= cutoff);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            vouchersBase = vouchersBase.Where(v => v.BranchId == branchId.Value);
        }

        var vouchersCutoff = await vouchersBase.ToListAsync();
        decimal cashExpensesPaid = vouchersCutoff.Where(v => v.PaymentMode == ExpensePaymentMode.Cash).Sum(v => v.Amount);
        decimal bankExpensesPaid = vouchersCutoff.Where(v => v.PaymentMode != ExpensePaymentMode.Cash).Sum(v => v.Amount);

        // 6. Cash In Hand & Bank Accounts Balances (incorporating Inventory flows)
        var kitSalesBase = _dbContext.InventoryOutwards
            .AsNoTracking()
            .Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && o.IssueDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty) kitSalesBase = kitSalesBase.Where(o => o.BranchId == branchId.Value);
        var kitSalesCutoff = await kitSalesBase.ToListAsync();
        decimal cashKitSales = kitSalesCutoff.Where(o => string.Equals(o.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(o.PaymentMode)).Sum(o => o.TotalAmount);
        decimal bankKitSales = kitSalesCutoff.Where(o => !string.Equals(o.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(o.PaymentMode)).Sum(o => o.TotalAmount);

        var vPayBase = _dbContext.InventoryVendorPayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.PaymentDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty) vPayBase = vPayBase.Where(p => p.BranchId == branchId.Value);
        var vPayCutoff = await vPayBase.ToListAsync();

        var directInvBase = _dbContext.InventoryInwards
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId && !w.VendorId.HasValue && w.PaymentStatus == "Paid" && w.InwardDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty) directInvBase = directInvBase.Where(w => w.BranchId == branchId.Value);
        var directInvCutoff = await directInvBase.ToListAsync();
        decimal cashDirectInvPaid = directInvCutoff.Where(w => string.Equals(w.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(w => w.NetAmount);
        decimal bankDirectInvPaid = directInvCutoff.Where(w => !string.Equals(w.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(w => w.NetAmount);

        decimal cashVendorPaid = vPayCutoff.Where(p => !string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount) + cashDirectInvPaid;
        decimal bankVendorPaid = vPayCutoff.Where(p => !string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && !string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount) + bankDirectInvPaid;
        decimal cashVendorRefunds = vPayCutoff.Where(p => string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount);
        decimal bankVendorRefunds = vPayCutoff.Where(p => string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && !string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount);

        var saleReturnsBase = _dbContext.InventorySaleReturns
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && r.ReturnDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty) saleReturnsBase = saleReturnsBase.Where(r => r.BranchId == branchId.Value);
        var saleReturnsCutoff = await saleReturnsBase.ToListAsync();
        decimal cashKitReturnsRefunded = saleReturnsCutoff.Where(r => string.IsNullOrWhiteSpace(r.RefundPaymentMode) || string.Equals(r.RefundPaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.TotalAmount);
        decimal bankKitReturnsRefunded = saleReturnsCutoff.Where(r => !string.IsNullOrWhiteSpace(r.RefundPaymentMode) && !string.Equals(r.RefundPaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.TotalAmount);

        var stuRefundsBase = _dbContext.StudentFeeRefunds
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && !r.IsDeleted && r.RefundDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty) stuRefundsBase = stuRefundsBase.Where(r => r.BranchId == branchId.Value);
        var stuRefundsCutoff = await stuRefundsBase.ToListAsync();
        decimal cashStudentRefunds = stuRefundsCutoff.Where(r => string.Equals(r.RefundMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);
        decimal bankStudentRefunds = stuRefundsCutoff.Where(r => !string.Equals(r.RefundMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);

        var cashLedger = await _dbContext.AccountLedgers.FirstOrDefaultAsync(l => l.TenantId == tenantId && l.AccountCode == "CASH-MAIN");
        decimal cashOpening = cashLedger?.OpeningBalance ?? 0m;
        // Advances disbursed in cash & advance/caution refunds reduce counter cash, kit sales add cash, vendor payments deduct cash
        decimal cashInHandBalance = Math.Max(0m, cashOpening + cashFeeCollected + cashLibFines + cashKitSales + cashVendorRefunds - cashSalariesPaid - totalAdvancesDisbursed - cashExpensesPaid - cashVendorPaid - cashKitReturnsRefunded - cashStudentRefunds);

        var bankLedger = await _dbContext.AccountLedgers.FirstOrDefaultAsync(l => l.TenantId == tenantId && l.AccountCode == "BANK-MAIN");
        decimal bankOpening = bankLedger?.OpeningBalance ?? 0m;
        decimal bankAccountsBalance = Math.Max(0m, bankOpening + bankFeeCollected + bankKitSales + bankVendorRefunds - bankSalariesPaid - bankExpensesPaid - bankVendorPaid - bankKitReturnsRefunded - bankStudentRefunds);

        // 7. Accounts Receivable (Historically Accurate Student Fee Dues as of Cutoff)
        var feeInvoicesBase = _dbContext.FeeInvoices
            .AsNoTracking()
            .Include(i => i.Student)
            .Include(i => i.Payments)
            .Where(i => i.TenantId == tenantId && i.CreatedAt <= cutoff && i.Status != InvoiceStatus.Cancelled);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            feeInvoicesBase = feeInvoicesBase.Where(i => i.BranchId == branchId.Value);
        }

        if (scope.Equals("School", StringComparison.OrdinalIgnoreCase))
        {
            feeInvoicesBase = feeInvoicesBase.Where(i => 
                i.InvoiceCategory == "School" || 
                i.InvoiceCategory == "Integrated" ||
                (i.InvoiceCategory != "Coaching" && (i.ClassId != null || (i.Student != null && (i.Student.IsSchoolStudent || i.Student.ClassId != null))))
            );
        }
        else if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
        {
            feeInvoicesBase = feeInvoicesBase.Where(i => 
                i.InvoiceCategory == "Coaching" || 
                i.InvoiceCategory == "Integrated" ||
                (i.InvoiceCategory != "School" && (i.Student != null && (i.Student.IsCoachingStudent || i.Student.BatchId != null)))
            );
        }

        var cutoffInvoices = await feeInvoicesBase.ToListAsync();
        decimal accountsReceivable = 0m;
        foreach (var inv in cutoffInvoices)
        {
            decimal paidOnOrBeforeCutoff = inv.Payments != null
                ? inv.Payments.Where(p => !p.IsReversed && p.PaymentDate <= cutoff).Sum(p => Math.Max(0m, p.AmountPaid - p.AdvanceDepositAmount))
                : 0m;
            decimal dueAtCutoff = Math.Max(0m, inv.TotalAmount - paidOnOrBeforeCutoff);
            accountsReceivable += dueAtCutoff;
        }

        // 8. Closing Stock Valuation (Store Inventory Current Asset)
        var invItemsBase = _dbContext.InventoryItems
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId && i.CurrentStock > 0);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            invItemsBase = invItemsBase.Where(i => i.BranchId == branchId.Value);
        }
        var invItemsList = await invItemsBase.ToListAsync();
        decimal totalStockValuation = invItemsList.Sum(i => i.CurrentStock * i.PurchasePrice);

        var currentAssetItems = new List<BalanceSheetItemDto>
        {
            new BalanceSheetItemDto("CA-CASH", "Cash in Hand (Counter Float & Drawer)", cashInHandBalance, "Liquid Cash", true, "Cash drawer balance after fee receipts, advances, kit sales & cash expenses"),
            new BalanceSheetItemDto("CA-BANK", "Bank Accounts Balance (Current & Savings)", bankAccountsBalance, "Bank Balances", true, "Primary bank balance after online fees, kit payments, payroll & vouchers"),
            new BalanceSheetItemDto("CA-FEES", "Accounts Receivable (Student Fee Dues)", accountsReceivable, "Receivables", true, "Historically verified student fee dues outstanding as of cutoff"),
            new BalanceSheetItemDto("CA-ADV", "Staff Advances Receivable", remainingStaffAdvances, "Advances", true, "Unadjusted salary advances disbursed to faculty & staff")
        };

        if (totalStockValuation > 0)
        {
            currentAssetItems.Add(new BalanceSheetItemDto(
                "CA-INV-STOCK",
                "Stock-in-Hand (Store Inventory Valuation)",
                totalStockValuation,
                "Inventories",
                true,
                $"Store closing inventory across {invItemsList.Count} items (valued at unit purchase price)"
            ));
        }

        // Custom Current Assets from AccountLedgers
        var customCurrentAssets = await _dbContext.AccountLedgers
            .Where(l => l.TenantId == tenantId && l.IsActive && l.AccountType == AccountType.Asset && l.SubType == AccountSubType.CurrentAsset && l.AccountCode != "CASH-MAIN" && l.AccountCode != "BANK-MAIN")
            .ToListAsync();
        foreach (var l in customCurrentAssets)
        {
            currentAssetItems.Add(new BalanceSheetItemDto(l.AccountCode, l.AccountName, l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance, "Other Current Assets", false, l.Description));
        }

        var currentAssetsGroup = new BalanceSheetGroupDto("Current Assets", currentAssetItems.Sum(x => x.Amount), currentAssetItems);

        // ─── B. FIXED ASSETS ────────────────────────────────────────────
        var fixedAssetLedgers = await _dbContext.AccountLedgers
            .Where(l => l.TenantId == tenantId && l.IsActive && l.AccountType == AccountType.Asset && l.SubType == AccountSubType.FixedAsset)
            .OrderBy(l => l.AccountCode)
            .ToListAsync();

        var fixedAssetItems = fixedAssetLedgers.Select(l => new BalanceSheetItemDto(
            Code: l.AccountCode,
            Title: l.AccountName,
            Amount: l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance,
            Category: "Tangible Fixed Assets",
            IsDynamic: false,
            Note: l.Description
        )).ToList();

        var fixedAssetsGroup = new BalanceSheetGroupDto("Fixed Assets (Net of Depreciation)", fixedAssetItems.Sum(x => x.Amount), fixedAssetItems);
        decimal totalAssets = currentAssetsGroup.TotalAmount + fixedAssetsGroup.TotalAmount;

        // ─── C. CURRENT LIABILITIES ─────────────────────────────────────
        var currentLiabilityLedgers = await _dbContext.AccountLedgers
            .Where(l => l.TenantId == tenantId && l.IsActive && l.AccountType == AccountType.Liability && l.SubType == AccountSubType.CurrentLiability)
            .ToListAsync();

        var currentLiabilityItems = currentLiabilityLedgers.Select(l => new BalanceSheetItemDto(
            Code: l.AccountCode,
            Title: l.AccountName,
            Amount: l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance,
            Category: "Current Liabilities",
            IsDynamic: false,
            Note: l.Description
        )).ToList();

        // Add Statutory Payroll Withholdings (TDS/PF/ESI) deducted from salaries but pending remittance
        if (totalStatutoryDeductions > 0 && !currentLiabilityItems.Any(i => i.Code.Contains("TDS") || i.Code.Contains("STATUTORY")))
        {
            currentLiabilityItems.Add(new BalanceSheetItemDto(
                Code: "CL-STATUTORY",
                Title: "Statutory Payroll Liabilities (TDS/PF/ESI Withheld)",
                Amount: totalStatutoryDeductions,
                Category: "Current Liabilities",
                IsDynamic: true,
                Note: "TDS, Provident Fund & statutory deductions withheld from faculty salaries pending government remittance"
            ));
        }

        // Add Outstanding Vendor Dues (Sundry Creditors) for Inward Purchases (vendor-linked inwards minus net payments & purchase returns)
        decimal vPaymentsPaidCutoff = vPayCutoff.Where(p => !string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount);
        decimal vPaymentsRefundCutoff = vPayCutoff.Where(p => string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount);

        var inwardsBase = _dbContext.InventoryInwards
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId && w.VendorId.HasValue && w.InwardDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            inwardsBase = inwardsBase.Where(w => w.BranchId == branchId.Value);
        }
        decimal inwardsCutoff = await inwardsBase.SumAsync(w => (decimal?)w.NetAmount) ?? 0m;

        var pReturnsBase = _dbContext.InventoryPurchaseReturns
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.ReturnDate <= cutoff);
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            pReturnsBase = pReturnsBase.Where(r => r.BranchId == branchId.Value);
        }
        decimal pReturnsCutoff = await pReturnsBase.SumAsync(r => (decimal?)r.TotalAmount) ?? 0m;

        decimal vendorPayables = Math.Max(0m, inwardsCutoff - (vPaymentsPaidCutoff - vPaymentsRefundCutoff) - pReturnsCutoff);

        if (vendorPayables > 0)
        {
            currentLiabilityItems.Add(new BalanceSheetItemDto(
                Code: "CL-INV-PAYABLES",
                Title: "Accounts Payable (Inventory Supplier Dues)",
                Amount: vendorPayables,
                Category: "Current Liabilities",
                IsDynamic: true,
                Note: "Outstanding amounts payable to store suppliers for inventory inward orders"
            ));
        }

        // Student Advance Fee Deposits (Unearned Revenue Credit pending next month FIFO adjustment)
        decimal totalAdvDepositsCutoff = feePaymentsCutoff.Sum(p => p.AdvanceDepositAmount);
        decimal totalAdvAdjustedCutoff = cutoffInvoices
            .Where(i => i.Payments != null)
            .SelectMany(i => i.Payments!)
            .Where(p => !p.IsReversed && p.IsAdvanceAdjustment && p.PaymentDate <= cutoff)
            .Sum(p => p.AmountPaid);
        decimal unearnedStudentAdvances = Math.Max(0m, totalAdvDepositsCutoff - totalAdvAdjustedCutoff);

        if (unearnedStudentAdvances > 0)
        {
            currentLiabilityItems.Add(new BalanceSheetItemDto(
                Code: "CL-STUDENT-ADV",
                Title: "Student Advance Fee Deposits (Unearned Credit)",
                Amount: unearnedStudentAdvances,
                Category: "Current Liabilities",
                IsDynamic: true,
                Note: "Advance fees paid by parents carried forward for automatic FIFO adjustment in upcoming billing cycles"
            ));
        }

        var currentLiabilitiesGroup = new BalanceSheetGroupDto("Current Liabilities", currentLiabilityItems.Sum(x => x.Amount), currentLiabilityItems);

        // ─── D. LONG-TERM LIABILITIES ───────────────────────────────────
        var longTermLiabilityLedgers = await _dbContext.AccountLedgers
            .Where(l => l.TenantId == tenantId && l.IsActive && l.AccountType == AccountType.Liability && l.SubType == AccountSubType.LongTermLiability)
            .ToListAsync();

        var longTermLiabilityItems = longTermLiabilityLedgers.Select(l => new BalanceSheetItemDto(
            Code: l.AccountCode,
            Title: l.AccountName,
            Amount: l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance,
            Category: "Long-Term Borrowings",
            IsDynamic: false,
            Note: l.Description
        )).ToList();

        var longTermLiabilitiesGroup = new BalanceSheetGroupDto("Long-Term Liabilities", longTermLiabilityItems.Sum(x => x.Amount), longTermLiabilityItems);

        // ─── E. CAPITAL & EQUITY ────────────────────────────────────────
        // Operational Accrual Surplus up to cutoff date:
        // Revenue (Cash + Bank fees + Library fines + Kit sales + Accounts Receivable) - Gross Salaries - Operating Expenses (including vendor supplies)
        decimal totalAccrualRevenueAllTime = (cashFeeCollected + bankFeeCollected - unearnedStudentAdvances + cashLibFines + cashKitSales + bankKitSales) + accountsReceivable;
        decimal totalGrossSalariesAllTime = (cashSalariesPaid + bankSalariesPaid) + totalAdvancesAdjustedInSalaries + totalStatutoryDeductions;
        decimal totalExpensesAllTime = cashExpensesPaid + bankExpensesPaid + cashVendorPaid + bankVendorPaid;
        decimal netProfitSurplus = totalAccrualRevenueAllTime - (totalGrossSalariesAllTime + totalExpensesAllTime);

        var capitalLedgers = await _dbContext.AccountLedgers
            .Where(l => l.TenantId == tenantId && l.IsActive && l.AccountType == AccountType.Equity)
            .ToListAsync();

        var equityItems = capitalLedgers.Select(l => new BalanceSheetItemDto(
            Code: l.AccountCode,
            Title: l.AccountName,
            Amount: l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance,
            Category: "Capital Fund",
            IsDynamic: false,
            Note: l.Description
        )).ToList();

        // Add Net Profit from Income Statement to Equity
        equityItems.Add(new BalanceSheetItemDto(
            Code: "EQ-RETAINED",
            Title: "Accumulated Net Operating Surplus (from P&L)",
            Amount: netProfitSurplus,
            Category: "Reserves & Surplus",
            IsDynamic: true,
            Note: "Accumulated net surplus from academic operations after payroll & operating costs"
        ));

        // Exact Trial Balance Reconciliation of Initial Opening Equity
        decimal preliminaryLiabilities = currentLiabilitiesGroup.TotalAmount + longTermLiabilitiesGroup.TotalAmount;
        decimal preliminaryEquity = equityItems.Sum(x => x.Amount);
        decimal initialDifference = totalAssets - (preliminaryLiabilities + preliminaryEquity);

        // If institution hasn't configured manual opening capital ledgers, reflect initial opening net assets
        var capitalItem = equityItems.FirstOrDefault(e => e.Code == "EQ-CAPITAL");
        if (capitalItem != null && capitalItem.Amount == 0 && Math.Abs(initialDifference) > 0.001m)
        {
            equityItems.Remove(capitalItem);
            equityItems.Insert(0, capitalItem with { Amount = initialDifference, Note = "Initial opening corpus & net worth balancing reserve" });
        }
        else if (capitalItem == null && Math.Abs(initialDifference) > 0.001m)
        {
            equityItems.Insert(0, new BalanceSheetItemDto(
                "EQ-CORPUS",
                "Corpus Fund / Institutional Net Worth Reserve",
                initialDifference,
                "Capital Fund",
                true,
                "Balancing reserve representing initial institutional equity"
            ));
        }

        var equityGroup = new BalanceSheetGroupDto("Capital Fund & Reserves", equityItems.Sum(x => x.Amount), equityItems);
        decimal totalLiabilitiesAndEquity = currentLiabilitiesGroup.TotalAmount + longTermLiabilitiesGroup.TotalAmount + equityGroup.TotalAmount;
        decimal finalDifference = Math.Round(totalAssets - totalLiabilitiesAndEquity, 2);
        bool isBalanced = Math.Abs(finalDifference) < 0.05m;

        var report = new BalanceSheetReportDto(
            AsOfDate: cutoff,
            BranchId: branchId,
            BranchName: branchName,
            CurrentAssets: currentAssetsGroup,
            FixedAssets: fixedAssetsGroup,
            TotalAssets: totalAssets,
            CurrentLiabilities: currentLiabilitiesGroup,
            LongTermLiabilities: longTermLiabilitiesGroup,
            EquityAndCapital: equityGroup,
            TotalLiabilitiesAndEquity: totalLiabilitiesAndEquity,
            Difference: finalDifference,
            IsBalanced: isBalanced,
            CurrentPeriodProfit: netProfitSurplus,
            AcademicScope: scope,
            RealizedCashBalance: cashInHandBalance + bankAccountsBalance,
            AccountsReceivableTotal: accountsReceivable,
            StaffAdvancesTotal: remainingStaffAdvances
        );

        return Ok(report);
    }

    private static string CategorizeIncomeHead(string headName, string division)
    {
        string h = headName.ToLowerInvariant();
        if (h.Contains("transport") || h.Contains("bus") || h.Contains("van") || h.Contains("conveyance") || h.Contains("route"))
            return "Fleet & Transportation Services";
        if (h.Contains("hostel") || h.Contains("mess") || h.Contains("boarding") || h.Contains("room rent") || h.Contains("dining"))
            return "Residential & Dining Services";
        if (h.Contains("library") || h.Contains("book") || h.Contains("fine"))
            return "Library & Learning Resources";
        if (h.Contains("coaching") || h.Contains("neet") || h.Contains("jee") || h.Contains("foundation") || h.Contains("test series") || h.Contains("dpp") || h.Contains("material"))
            return "Coaching & Competitive Programs";
        if (h.Contains("admission") || h.Contains("registration") || h.Contains("prospectus"))
            return "Admission & Enrollment Fees";
        if (h.Contains("exam") || h.Contains("assessment") || h.Contains("test"))
            return "Examinations & Certifications";
        if (h.Contains("annual") || h.Contains("development") || h.Contains("sports") || h.Contains("activity") || h.Contains("lab"))
            return "Institutional Development & Activities";
        
        return division.Contains("Coaching") ? "Coaching Academic Programs" : "School Academic Curriculum";
    }

    // =========================================================================
    // 3. EXPENSE VOUCHER MANAGEMENT
    // =========================================================================

    [HttpGet("expenses/paged")]
    public async Task<ActionResult<PagedExpenseResultDto>> GetExpensesPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 15,
        [FromQuery] string? searchTerm = null,
        [FromQuery] Guid? categoryId = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] ExpensePaymentMode? paymentMode = null,
        [FromQuery] string? sortBy = "date",
        [FromQuery] bool sortDescending = true)
    {
        var tenantId = _currentUser.TenantId;
        var query = _dbContext.ExpenseVouchers
            .AsNoTracking()
            .Where(v => v.TenantId == tenantId);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            query = query.Where(v => v.BranchId == branchId.Value);
        }

        if (categoryId.HasValue && categoryId.Value != Guid.Empty)
        {
            query = query.Where(v => v.ExpenseCategoryId == categoryId.Value);
        }

        if (paymentMode.HasValue)
        {
            query = query.Where(v => v.PaymentMode == paymentMode.Value);
        }

        if (fromDate.HasValue)
        {
            var start = DateTime.SpecifyKind(fromDate.Value.Date, DateTimeKind.Utc);
            query = query.Where(v => v.ExpenseDate >= start);
        }

        if (toDate.HasValue)
        {
            var end = DateTime.SpecifyKind(toDate.Value.Date.AddDays(1).AddTicks(-1), DateTimeKind.Utc);
            query = query.Where(v => v.ExpenseDate <= end);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            string term = searchTerm.Trim().ToLower();
            query = query.Where(v =>
                v.VoucherNo.ToLower().Contains(term) ||
                v.Title.ToLower().Contains(term) ||
                (v.VendorName != null && v.VendorName.ToLower().Contains(term)) ||
                (v.BillInvoiceNo != null && v.BillInvoiceNo.ToLower().Contains(term)) ||
                (v.Category != null && v.Category.Name.ToLower().Contains(term))
            );
        }

        // Query Optimization: Compute Count, Total Filtered Amount, Cash, Bank in a single SQL query
        var stats = await query
            .GroupBy(x => 1)
            .Select(g => new {
                TotalCount = g.Count(),
                TotalAmount = g.Sum(x => x.Amount),
                CashAmount = g.Sum(x => x.PaymentMode == ExpensePaymentMode.Cash ? x.Amount : 0m),
                BankAmount = g.Sum(x => x.PaymentMode != ExpensePaymentMode.Cash ? x.Amount : 0m)
            })
            .FirstOrDefaultAsync();

        int totalCount = stats?.TotalCount ?? 0;
        decimal totalFilteredAmount = stats?.TotalAmount ?? 0m;
        decimal totalCashAmount = stats?.CashAmount ?? 0m;
        decimal totalBankAmount = stats?.BankAmount ?? 0m;
        int totalPages = pageSize > 0 ? (int)Math.Ceiling(totalCount / (double)pageSize) : 1;

        // Server-Side Dynamic Sorting
        IOrderedQueryable<ExpenseVoucher> orderedQuery = (sortBy?.ToLower()) switch
        {
            "voucherno" => sortDescending ? query.OrderByDescending(v => v.VoucherNo) : query.OrderBy(v => v.VoucherNo),
            "title" => sortDescending ? query.OrderByDescending(v => v.Title) : query.OrderBy(v => v.Title),
            "amount" => sortDescending ? query.OrderByDescending(v => v.Amount) : query.OrderBy(v => v.Amount),
            "mode" => sortDescending ? query.OrderByDescending(v => v.PaymentMode) : query.OrderBy(v => v.PaymentMode),
            "category" => sortDescending ? query.OrderByDescending(v => v.Category != null ? v.Category.Name : "") : query.OrderBy(v => v.Category != null ? v.Category.Name : ""),
            _ => sortDescending ? query.OrderByDescending(v => v.ExpenseDate).ThenByDescending(v => v.CreatedAt) 
                                : query.OrderBy(v => v.ExpenseDate).ThenBy(v => v.CreatedAt)
        };

        // Server-Side Skip & Take with Projection
        var items = await orderedQuery
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(v => new ExpenseVoucherDto(
                v.Id,
                v.TenantId,
                v.BranchId,
                v.Branch != null ? v.Branch.Name : null,
                v.VoucherNo,
                v.ExpenseDate,
                v.ExpenseCategoryId,
                v.Category != null ? v.Category.Name : "General",
                v.Category != null ? v.Category.Code : "GEN",
                v.Title,
                v.Amount,
                v.PaymentMode,
                v.VendorName,
                v.BillInvoiceNo,
                v.Description,
                v.ReceiptAttachmentUrl,
                v.CreatedByUserId,
                v.CreatedByUser != null ? v.CreatedByUser.FullName : null,
                v.CreatedAt
            ))
            .ToListAsync();

        return Ok(new PagedExpenseResultDto(
            items,
            totalCount,
            pageNumber,
            pageSize,
            totalPages,
            totalFilteredAmount,
            totalCashAmount,
            totalBankAmount
        ));
    }

    [HttpGet("expenses/{id:guid}")]
    public async Task<ActionResult<ExpenseVoucherDto>> GetExpenseById(Guid id)
    {
        var v = await _dbContext.ExpenseVouchers
            .AsNoTracking()
            .Include(x => x.Category)
            .Include(x => x.Branch)
            .Include(x => x.CreatedByUser)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (v == null) return NotFound(new { message = "Expense voucher not found" });

        return Ok(new ExpenseVoucherDto(
            v.Id,
            v.TenantId,
            v.BranchId,
            v.Branch?.Name,
            v.VoucherNo,
            v.ExpenseDate,
            v.ExpenseCategoryId,
            v.Category?.Name ?? "General",
            v.Category?.Code ?? "GEN",
            v.Title,
            v.Amount,
            v.PaymentMode,
            v.VendorName,
            v.BillInvoiceNo,
            v.Description,
            v.ReceiptAttachmentUrl,
            v.CreatedByUserId,
            v.CreatedByUser?.FullName,
            v.CreatedAt
        ));
    }

    [HttpPost("expenses")]
    public async Task<ActionResult<ExpenseVoucherDto>> CreateExpense([FromBody] CreateExpenseVoucherDto dto)
    {
        if (dto.Amount <= 0) return BadRequest(new { message = "Expense amount must be greater than zero." });

        var tenantId = _currentUser.TenantId;
        var now = DateTime.UtcNow;

        // Auto-generate voucher number: EXP-yyyyMM-XXXX
        int countToday = await _dbContext.ExpenseVouchers.CountAsync(v => v.TenantId == tenantId && v.CreatedAt.Year == now.Year && v.CreatedAt.Month == now.Month);
        string voucherNo = $"EXP-{now.Year}{now.Month:D2}-{(countToday + 1):D4}";

        var voucher = new ExpenseVoucher
        {
            TenantId = tenantId,
            BranchId = dto.BranchId ?? _currentUser.BranchId,
            VoucherNo = voucherNo,
            ExpenseDate = DateTime.SpecifyKind(dto.ExpenseDate, DateTimeKind.Utc),
            ExpenseCategoryId = dto.ExpenseCategoryId,
            Title = dto.Title.Trim(),
            Amount = dto.Amount,
            PaymentMode = dto.PaymentMode,
            VendorName = dto.VendorName?.Trim(),
            BillInvoiceNo = dto.BillInvoiceNo?.Trim(),
            Description = dto.Description?.Trim(),
            ReceiptAttachmentUrl = dto.ReceiptAttachmentUrl,
            CreatedByUserId = _currentUser.UserId,
            CreatedAt = now
        };

        _dbContext.ExpenseVouchers.Add(voucher);
        await _dbContext.SaveChangesAsync();

        var loaded = await _dbContext.ExpenseVouchers
            .Include(x => x.Category)
            .Include(x => x.Branch)
            .Include(x => x.CreatedByUser)
            .FirstAsync(x => x.Id == voucher.Id);

        return Ok(new ExpenseVoucherDto(
            loaded.Id,
            loaded.TenantId,
            loaded.BranchId,
            loaded.Branch?.Name,
            loaded.VoucherNo,
            loaded.ExpenseDate,
            loaded.ExpenseCategoryId,
            loaded.Category?.Name ?? "General",
            loaded.Category?.Code ?? "GEN",
            loaded.Title,
            loaded.Amount,
            loaded.PaymentMode,
            loaded.VendorName,
            loaded.BillInvoiceNo,
            loaded.Description,
            loaded.ReceiptAttachmentUrl,
            loaded.CreatedByUserId,
            loaded.CreatedByUser?.FullName,
            loaded.CreatedAt
        ));
    }

    [HttpPut("expenses/{id:guid}")]
    public async Task<ActionResult<ExpenseVoucherDto>> UpdateExpense(Guid id, [FromBody] UpdateExpenseVoucherDto dto)
    {
        var voucher = await _dbContext.ExpenseVouchers
            .Include(x => x.Category)
            .Include(x => x.Branch)
            .Include(x => x.CreatedByUser)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (voucher == null) return NotFound(new { message = "Expense voucher not found" });

        voucher.ExpenseDate = DateTime.SpecifyKind(dto.ExpenseDate, DateTimeKind.Utc);
        voucher.ExpenseCategoryId = dto.ExpenseCategoryId;
        voucher.Title = dto.Title.Trim();
        voucher.Amount = dto.Amount;
        voucher.PaymentMode = dto.PaymentMode;
        voucher.VendorName = dto.VendorName?.Trim();
        voucher.BillInvoiceNo = dto.BillInvoiceNo?.Trim();
        voucher.Description = dto.Description?.Trim();
        voucher.ReceiptAttachmentUrl = dto.ReceiptAttachmentUrl;
        if (dto.BranchId.HasValue) voucher.BranchId = dto.BranchId.Value;

        await _dbContext.SaveChangesAsync();

        return Ok(new ExpenseVoucherDto(
            voucher.Id,
            voucher.TenantId,
            voucher.BranchId,
            voucher.Branch?.Name,
            voucher.VoucherNo,
            voucher.ExpenseDate,
            voucher.ExpenseCategoryId,
            voucher.Category?.Name ?? "General",
            voucher.Category?.Code ?? "GEN",
            voucher.Title,
            voucher.Amount,
            voucher.PaymentMode,
            voucher.VendorName,
            voucher.BillInvoiceNo,
            voucher.Description,
            voucher.ReceiptAttachmentUrl,
            voucher.CreatedByUserId,
            voucher.CreatedByUser?.FullName,
            voucher.CreatedAt
        ));
    }

    [HttpDelete("expenses/{id:guid}")]
    public async Task<IActionResult> DeleteExpense(Guid id)
    {
        var voucher = await _dbContext.ExpenseVouchers.FirstOrDefaultAsync(x => x.Id == id);
        if (voucher == null) return NotFound(new { message = "Expense voucher not found" });

        _dbContext.ExpenseVouchers.Remove(voucher);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Expense voucher deleted successfully" });
    }

    // =========================================================================
    // 4. EXPENSE CATEGORIES
    // =========================================================================

    [HttpGet("expense-categories")]
    public async Task<ActionResult<List<ExpenseCategoryDto>>> GetExpenseCategories()
    {
        var tenantId = _currentUser.TenantId;
        var categories = await _dbContext.ExpenseCategories
            .AsNoTracking()
            .Where(c => c.TenantId == tenantId && c.IsActive)
            .Include(c => c.Vouchers)
            .OrderBy(c => c.SortOrder)
            .ThenBy(c => c.Name)
            .Select(c => new ExpenseCategoryDto(
                c.Id,
                c.TenantId,
                c.BranchId,
                c.Name,
                c.Code,
                c.Description,
                c.IsActive,
                c.SortOrder,
                c.Vouchers.Count,
                c.Vouchers.Sum(v => v.Amount)
            ))
            .ToListAsync();

        return Ok(categories);
    }

    [HttpPost("expense-categories")]
    public async Task<ActionResult<ExpenseCategoryDto>> CreateExpenseCategory([FromBody] CreateExpenseCategoryDto dto)
    {
        var tenantId = _currentUser.TenantId;
        bool exists = await _dbContext.ExpenseCategories.AnyAsync(c => c.TenantId == tenantId && c.Code.ToLower() == dto.Code.Trim().ToLower());
        if (exists) return BadRequest(new { message = $"Category with code '{dto.Code}' already exists." });

        var category = new ExpenseCategory
        {
            TenantId = tenantId,
            BranchId = dto.BranchId,
            Name = dto.Name.Trim(),
            Code = dto.Code.Trim().ToUpper(),
            Description = dto.Description?.Trim(),
            SortOrder = dto.SortOrder,
            IsActive = true
        };

        _dbContext.ExpenseCategories.Add(category);
        await _dbContext.SaveChangesAsync();

        return Ok(new ExpenseCategoryDto(
            category.Id,
            category.TenantId,
            category.BranchId,
            category.Name,
            category.Code,
            category.Description,
            category.IsActive,
            category.SortOrder,
            0,
            0m
        ));
    }

    // =========================================================================
    // 5. CHART OF ACCOUNTS / ACCOUNT LEDGERS
    // =========================================================================

    [HttpGet("ledgers/paged")]
    public async Task<ActionResult<PagedLedgerResultDto>> GetAccountLedgersPaged(
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 15,
        [FromQuery] string? searchTerm = null,
        [FromQuery] AccountType? accountType = null,
        [FromQuery] AccountSubType? subType = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? sortBy = "code",
        [FromQuery] bool sortDescending = false)
    {
        var tenantId = _currentUser.TenantId;
        var baseLedgersQuery = _dbContext.AccountLedgers
            .AsNoTracking()
            .Where(l => l.TenantId == tenantId);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            baseLedgersQuery = baseLedgersQuery.Where(l => l.BranchId == branchId.Value);
        }

        // Query Optimization: Single aggregate query for overall portfolio valuations & category counts
        var stats = await baseLedgersQuery
            .GroupBy(x => 1)
            .Select(g => new {
                AssetValuation = g.Sum(l => l.AccountType == AccountType.Asset ? (l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance) : 0m),
                LiabilityValuation = g.Sum(l => l.AccountType == AccountType.Liability ? (l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance) : 0m),
                EquityValuation = g.Sum(l => l.AccountType == AccountType.Equity ? (l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance) : 0m),
                AssetCount = g.Count(l => l.AccountType == AccountType.Asset),
                LiabilityCount = g.Count(l => l.AccountType == AccountType.Liability),
                EquityCount = g.Count(l => l.AccountType == AccountType.Equity)
            })
            .FirstOrDefaultAsync();

        decimal totalAssets = stats?.AssetValuation ?? 0m;
        decimal totalLiabilities = stats?.LiabilityValuation ?? 0m;
        decimal totalEquity = stats?.EquityValuation ?? 0m;
        int assetCount = stats?.AssetCount ?? 0;
        int liabilityCount = stats?.LiabilityCount ?? 0;
        int equityCount = stats?.EquityCount ?? 0;

        // Apply filters
        var filteredQuery = baseLedgersQuery;

        if (accountType.HasValue)
        {
            filteredQuery = filteredQuery.Where(l => l.AccountType == accountType.Value);
        }

        if (subType.HasValue)
        {
            filteredQuery = filteredQuery.Where(l => l.SubType == subType.Value);
        }

        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            string term = searchTerm.Trim().ToLower();
            filteredQuery = filteredQuery.Where(l =>
                l.AccountCode.ToLower().Contains(term) ||
                l.AccountName.ToLower().Contains(term) ||
                (l.Description != null && l.Description.ToLower().Contains(term))
            );
        }

        // Filtered totals
        var filteredStats = await filteredQuery
            .GroupBy(x => 1)
            .Select(g => new {
                Count = g.Count(),
                TotalBalance = g.Sum(l => (l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance))
            })
            .FirstOrDefaultAsync();

        int totalCount = filteredStats?.Count ?? 0;
        decimal totalFilteredBalance = filteredStats?.TotalBalance ?? 0m;
        int totalPages = pageSize > 0 ? (int)Math.Ceiling(totalCount / (double)pageSize) : 1;

        // Dynamic Server-Side Sorting
        IOrderedQueryable<AccountLedger> orderedQuery = (sortBy?.ToLower()) switch
        {
            "code" => sortDescending ? filteredQuery.OrderByDescending(l => l.AccountCode) : filteredQuery.OrderBy(l => l.AccountCode),
            "name" => sortDescending ? filteredQuery.OrderByDescending(l => l.AccountName) : filteredQuery.OrderBy(l => l.AccountName),
            "subtype" => sortDescending ? filteredQuery.OrderByDescending(l => l.SubType) : filteredQuery.OrderBy(l => l.SubType),
            "balance" => sortDescending ? filteredQuery.OrderByDescending(l => (l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance)) 
                                        : filteredQuery.OrderBy(l => (l.CurrentBalance > 0 ? l.CurrentBalance : l.OpeningBalance)),
            _ => sortDescending ? filteredQuery.OrderByDescending(l => l.AccountType).ThenByDescending(l => l.AccountCode)
                                : filteredQuery.OrderBy(l => l.AccountType).ThenBy(l => l.AccountCode)
        };

        // Paged items projection
        var items = await orderedQuery
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new AccountLedgerDto(
                l.Id,
                l.TenantId,
                l.BranchId,
                l.Branch != null ? l.Branch.Name : null,
                l.AccountCode,
                l.AccountName,
                l.AccountType,
                l.SubType,
                l.OpeningBalance,
                l.CurrentBalance,
                l.Description,
                l.IsActive,
                l.IsDefault
            ))
            .ToListAsync();

        return Ok(new PagedLedgerResultDto(
            items,
            totalCount,
            pageNumber,
            pageSize,
            totalPages,
            totalFilteredBalance,
            totalAssets,
            totalLiabilities,
            totalEquity,
            assetCount,
            liabilityCount,
            equityCount
        ));
    }

    [HttpGet("ledgers")]
    public async Task<ActionResult<List<AccountLedgerDto>>> GetAccountLedgers(
        [FromQuery] AccountType? type = null,
        [FromQuery] AccountSubType? subtype = null)
    {
        var tenantId = _currentUser.TenantId;
        var query = _dbContext.AccountLedgers
            .AsNoTracking()
            .Include(l => l.Branch)
            .Where(l => l.TenantId == tenantId);

        if (type.HasValue) query = query.Where(l => l.AccountType == type.Value);
        if (subtype.HasValue) query = query.Where(l => l.SubType == subtype.Value);

        var list = await query
            .OrderBy(l => l.AccountType)
            .ThenBy(l => l.SubType)
            .ThenBy(l => l.AccountName)
            .Select(l => new AccountLedgerDto(
                l.Id,
                l.TenantId,
                l.BranchId,
                l.Branch != null ? l.Branch.Name : null,
                l.AccountCode,
                l.AccountName,
                l.AccountType,
                l.SubType,
                l.OpeningBalance,
                l.CurrentBalance,
                l.Description,
                l.IsActive,
                l.IsDefault
            ))
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost("ledgers")]
    public async Task<ActionResult<AccountLedgerDto>> CreateAccountLedger([FromBody] CreateAccountLedgerDto dto)
    {
        var tenantId = _currentUser.TenantId;
        bool exists = await _dbContext.AccountLedgers.AnyAsync(l => l.TenantId == tenantId && l.AccountCode.ToLower() == dto.AccountCode.Trim().ToLower());
        if (exists) return BadRequest(new { message = $"Ledger code '{dto.AccountCode}' already exists." });

        var ledger = new AccountLedger
        {
            TenantId = tenantId,
            BranchId = dto.BranchId,
            AccountCode = dto.AccountCode.Trim().ToUpper(),
            AccountName = dto.AccountName.Trim(),
            AccountType = dto.AccountType,
            SubType = dto.SubType,
            OpeningBalance = dto.OpeningBalance,
            CurrentBalance = dto.OpeningBalance,
            Description = dto.Description?.Trim(),
            IsActive = true,
            IsDefault = false
        };

        _dbContext.AccountLedgers.Add(ledger);
        await _dbContext.SaveChangesAsync();

        return Ok(new AccountLedgerDto(
            ledger.Id,
            ledger.TenantId,
            ledger.BranchId,
            null,
            ledger.AccountCode,
            ledger.AccountName,
            ledger.AccountType,
            ledger.SubType,
            ledger.OpeningBalance,
            ledger.CurrentBalance,
            ledger.Description,
            ledger.IsActive,
            ledger.IsDefault
        ));
    }

    [HttpPut("ledgers/{id:guid}")]
    public async Task<ActionResult<AccountLedgerDto>> UpdateAccountLedger(Guid id, [FromBody] UpdateAccountLedgerDto dto)
    {
        var ledger = await _dbContext.AccountLedgers.FirstOrDefaultAsync(l => l.Id == id);
        if (ledger == null) return NotFound(new { message = "Ledger not found" });

        ledger.AccountName = dto.AccountName.Trim();
        ledger.AccountType = dto.AccountType;
        ledger.SubType = dto.SubType;
        ledger.OpeningBalance = dto.OpeningBalance;
        ledger.CurrentBalance = dto.OpeningBalance;
        ledger.Description = dto.Description?.Trim();
        ledger.IsActive = dto.IsActive;

        await _dbContext.SaveChangesAsync();

        return Ok(new AccountLedgerDto(
            ledger.Id,
            ledger.TenantId,
            ledger.BranchId,
            null,
            ledger.AccountCode,
            ledger.AccountName,
            ledger.AccountType,
            ledger.SubType,
            ledger.OpeningBalance,
            ledger.CurrentBalance,
            ledger.Description,
            ledger.IsActive,
            ledger.IsDefault
        ));
    }

    [HttpDelete("ledgers/{id:guid}")]
    public async Task<IActionResult> DeleteAccountLedger(Guid id)
    {
        var ledger = await _dbContext.AccountLedgers.FirstOrDefaultAsync(l => l.Id == id);
        if (ledger == null) return NotFound(new { message = "Ledger not found" });
        if (ledger.IsDefault) return BadRequest(new { message = "Default system ledgers cannot be deleted." });

        _dbContext.AccountLedgers.Remove(ledger);
        await _dbContext.SaveChangesAsync();
        return Ok(new { message = "Account ledger deleted successfully" });
    }

    // =========================================================================
    // 6. FINANCE DASHBOARD OVERVIEW KPIS
    // =========================================================================

    [HttpGet("summary")]
    public async Task<ActionResult<FinanceDashboardKpiDto>> GetFinanceSummary([FromQuery] Guid? branchId = null)
    {
        var tenantId = _currentUser.TenantId;
        var now = DateTime.UtcNow;
        var startOfMonth = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        int currentFyYear = now.Month >= 4 ? now.Year : now.Year - 1;
        var startOfFy = new DateTime(currentFyYear, 4, 1, 0, 0, 0, DateTimeKind.Utc);

        // This Month Incomes (Fee Payments + Kit Sales)
        var feeQueryMonth = _dbContext.FeePayments.Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= startOfMonth);
        if (branchId.HasValue && branchId.Value != Guid.Empty) feeQueryMonth = feeQueryMonth.Where(p => p.BranchId == branchId.Value);
        decimal feeIncomeThisMonth = await feeQueryMonth.SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;

        var kitMonthQuery = _dbContext.InventoryOutwards.Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && o.IssueDate >= startOfMonth && (!branchId.HasValue || o.BranchId == branchId.Value));
        decimal kitGrossMonth = await kitMonthQuery.SumAsync(o => (decimal?)o.TotalAmount) ?? 0m;
        decimal kitRefundsMonth = await _dbContext.InventorySaleReturns.Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && r.ReturnDate >= startOfMonth && (!branchId.HasValue || r.BranchId == branchId.Value)).SumAsync(r => (decimal?)r.TotalAmount) ?? 0m;
        decimal kitIncomeThisMonth = Math.Max(0m, kitGrossMonth - kitRefundsMonth);
        decimal incomeThisMonth = feeIncomeThisMonth + kitIncomeThisMonth;

        // This Month Expenses (Salaries + Operating Vouchers + Net Store Vendor Purchases)
        var salaryQueryMonth = _dbContext.TeacherSalaryPayments.Include(s => s.Teacher).Where(s => s.TenantId == tenantId && s.PaymentDate >= startOfMonth);
        if (branchId.HasValue && branchId.Value != Guid.Empty) salaryQueryMonth = salaryQueryMonth.Where(s => s.Teacher != null && s.Teacher.BranchId == branchId.Value);
        decimal salaryThisMonth = await salaryQueryMonth.SumAsync(s => (decimal?)s.NetPaid) ?? 0m;

        var opexQueryMonth = _dbContext.ExpenseVouchers.Where(v => v.TenantId == tenantId && v.ExpenseDate >= startOfMonth);
        if (branchId.HasValue && branchId.Value != Guid.Empty) opexQueryMonth = opexQueryMonth.Where(v => v.BranchId == branchId.Value);
        decimal opexThisMonth = await opexQueryMonth.SumAsync(v => (decimal?)v.Amount) ?? 0m;

        var vPayMonthQuery = _dbContext.InventoryVendorPayments.Where(p => p.TenantId == tenantId && p.PaymentDate >= startOfMonth && p.PaymentType != "Refund" && (!branchId.HasValue || p.BranchId == branchId.Value));
        decimal vPayThisMonth = await vPayMonthQuery.SumAsync(p => (decimal?)p.Amount) ?? 0m;
        decimal vPayRefundThisMonth = await _dbContext.InventoryVendorPayments.Where(p => p.TenantId == tenantId && p.PaymentDate >= startOfMonth && p.PaymentType == "Refund" && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.Amount) ?? 0m;
        var directInvMonthQuery = _dbContext.InventoryInwards.Where(w => w.TenantId == tenantId && !w.VendorId.HasValue && w.PaymentStatus == "Paid" && w.InwardDate >= startOfMonth && (!branchId.HasValue || w.BranchId == branchId.Value));
        decimal directInvThisMonth = await directInvMonthQuery.SumAsync(w => (decimal?)w.NetAmount) ?? 0m;

        decimal expenseThisMonth = salaryThisMonth + opexThisMonth + Math.Max(0m, vPayThisMonth - vPayRefundThisMonth + directInvThisMonth);
        decimal netSurplusThisMonth = incomeThisMonth - expenseThisMonth;

        // Total Outstanding Dues
        var duesQuery = _dbContext.FeeInvoices.Where(i => i.TenantId == tenantId && i.Status != InvoiceStatus.Paid && i.Status != InvoiceStatus.Cancelled);
        if (branchId.HasValue && branchId.Value != Guid.Empty) duesQuery = duesQuery.Where(i => i.BranchId == branchId.Value);
        decimal totalDues = await duesQuery.SumAsync(i => (decimal?)(i.TotalAmount - i.PaidAmount)) ?? 0m;

        // Cash & Bank Balances (incorporating inventory kit sales and supplier payments)
        var cashCollected = await _dbContext.FeePayments.Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.Mode == PaymentMode.Cash && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;
        var cashRefunds = await _dbContext.FeePayments.Where(p => p.TenantId == tenantId && p.IsReversed && p.ReversalType == "RefundToParent" && (p.RefundMode == "Cash" || p.Mode == PaymentMode.Cash) && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;
        var cashLibFines = await _dbContext.LibraryCirculations.Where(c => c.TenantId == tenantId && c.FineStatus == "Paid" && (!branchId.HasValue || c.BranchId == branchId.Value)).SumAsync(c => (decimal?)c.FineAmount) ?? 0m;
        var cashSalaries = await _dbContext.TeacherSalaryPayments.Include(s => s.Teacher).Where(s => s.TenantId == tenantId && s.PaymentMode == SalaryPaymentMode.Cash && (!branchId.HasValue || (s.Teacher != null && s.Teacher.BranchId == branchId.Value))).SumAsync(s => (decimal?)s.NetPaid) ?? 0m;
        var cashAdvances = await _dbContext.TeacherSalaryAdvances.Include(a => a.Teacher).Where(a => a.TenantId == tenantId && (a.Status == AdvanceStatus.Approved || a.Status == AdvanceStatus.Adjusted) && (!branchId.HasValue || (a.Teacher != null && a.Teacher.BranchId == branchId.Value))).SumAsync(a => (decimal?)a.Amount) ?? 0m;
        var cashExpenses = await _dbContext.ExpenseVouchers.Where(v => v.TenantId == tenantId && v.PaymentMode == ExpensePaymentMode.Cash && (!branchId.HasValue || v.BranchId == branchId.Value)).SumAsync(v => (decimal?)v.Amount) ?? 0m;

        var allKitSales = await _dbContext.InventoryOutwards.Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && (!branchId.HasValue || o.BranchId == branchId.Value)).ToListAsync();
        decimal cashKitSales = allKitSales.Where(o => string.Equals(o.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(o.PaymentMode)).Sum(o => o.TotalAmount);
        decimal bankKitSales = allKitSales.Where(o => !string.Equals(o.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(o.PaymentMode)).Sum(o => o.TotalAmount);

        var allVPay = await _dbContext.InventoryVendorPayments.Where(p => p.TenantId == tenantId && (!branchId.HasValue || p.BranchId == branchId.Value)).ToListAsync();
        var allDirectInvPaid = await _dbContext.InventoryInwards.Where(w => w.TenantId == tenantId && !w.VendorId.HasValue && w.PaymentStatus == "Paid" && (!branchId.HasValue || w.BranchId == branchId.Value)).ToListAsync();
        decimal cashDirectPaid = allDirectInvPaid.Where(w => string.Equals(w.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(w => w.NetAmount);
        decimal bankDirectPaid = allDirectInvPaid.Where(w => !string.Equals(w.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(w => w.NetAmount);

        decimal cashVendorPaid = allVPay.Where(p => !string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount) + cashDirectPaid;
        decimal bankVendorPaid = allVPay.Where(p => !string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && !string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount) + bankDirectPaid;
        decimal cashVendorRefunds = allVPay.Where(p => string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount);
        decimal bankVendorRefunds = allVPay.Where(p => string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase) && !string.Equals(p.PaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(p => p.Amount);

        var allKitReturnsList = await _dbContext.InventorySaleReturns.Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && (!branchId.HasValue || r.BranchId == branchId.Value)).ToListAsync();
        decimal allKitRefunds = allKitReturnsList.Where(r => string.IsNullOrWhiteSpace(r.RefundPaymentMode) || string.Equals(r.RefundPaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.TotalAmount);
        decimal bankKitRefunds = allKitReturnsList.Where(r => !string.IsNullOrWhiteSpace(r.RefundPaymentMode) && !string.Equals(r.RefundPaymentMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.TotalAmount);

        var allStuRefundsList = await _dbContext.StudentFeeRefunds.AsNoTracking().Where(r => r.TenantId == tenantId && !r.IsDeleted && (!branchId.HasValue || r.BranchId == branchId.Value)).ToListAsync();
        decimal cashAdvRefunds = allStuRefundsList.Where(r => string.Equals(r.RefundMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);
        decimal bankAdvRefunds = allStuRefundsList.Where(r => !string.Equals(r.RefundMode, "Cash", StringComparison.OrdinalIgnoreCase)).Sum(r => r.Amount);

        var cashLedger = await _dbContext.AccountLedgers.FirstOrDefaultAsync(l => l.TenantId == tenantId && l.AccountCode == "CASH-MAIN");
        decimal cashBalance = Math.Max(0m, (cashLedger?.OpeningBalance ?? 0m) + cashCollected + cashLibFines + cashKitSales + cashVendorRefunds - cashSalaries - cashAdvances - cashExpenses - cashRefunds - cashVendorPaid - allKitRefunds - cashAdvRefunds);

        var bankCollected = await _dbContext.FeePayments.Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.Mode != PaymentMode.Cash && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;
        var bankRefunds = await _dbContext.FeePayments.Where(p => p.TenantId == tenantId && p.IsReversed && p.ReversalType == "RefundToParent" && (p.RefundMode != "Cash" && p.Mode != PaymentMode.Cash) && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;
        var bankSalaries = await _dbContext.TeacherSalaryPayments.Include(s => s.Teacher).Where(s => s.TenantId == tenantId && s.PaymentMode != SalaryPaymentMode.Cash && (!branchId.HasValue || (s.Teacher != null && s.Teacher.BranchId == branchId.Value))).SumAsync(s => (decimal?)s.NetPaid) ?? 0m;
        var bankExpenses = await _dbContext.ExpenseVouchers.Where(v => v.TenantId == tenantId && v.PaymentMode != ExpensePaymentMode.Cash && (!branchId.HasValue || v.BranchId == branchId.Value)).SumAsync(v => (decimal?)v.Amount) ?? 0m;
        var bankLedger = await _dbContext.AccountLedgers.FirstOrDefaultAsync(l => l.TenantId == tenantId && l.AccountCode == "BANK-MAIN");
        decimal bankBalance = Math.Max(0m, (bankLedger?.OpeningBalance ?? 0m) + bankCollected + bankKitSales + bankVendorRefunds - bankSalaries - bankExpenses - bankRefunds - bankVendorPaid - bankKitRefunds - bankAdvRefunds);

        // Current FY Revenue & Expenses (including Inventory net of returns/refunds)
        var fyFeeQuery = _dbContext.FeePayments.Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= startOfFy && (!branchId.HasValue || p.BranchId == branchId.Value));
        decimal fyFeeIncome = await fyFeeQuery.SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;
        var fyKitQuery = _dbContext.InventoryOutwards.Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && o.IssueDate >= startOfFy && (!branchId.HasValue || o.BranchId == branchId.Value));
        decimal fyKitGross = await fyKitQuery.SumAsync(o => (decimal?)o.TotalAmount) ?? 0m;
        decimal fyKitRefunds = await _dbContext.InventorySaleReturns.Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && r.ReturnDate >= startOfFy && (!branchId.HasValue || r.BranchId == branchId.Value)).SumAsync(r => (decimal?)r.TotalAmount) ?? 0m;
        decimal fyIncome = fyFeeIncome + Math.Max(0m, fyKitGross - fyKitRefunds);

        var fySalaries = await _dbContext.TeacherSalaryPayments.Include(s => s.Teacher).Where(s => s.TenantId == tenantId && s.PaymentDate >= startOfFy && (!branchId.HasValue || (s.Teacher != null && s.Teacher.BranchId == branchId.Value))).SumAsync(s => (decimal?)s.NetPaid) ?? 0m;
        var fyExpenses = await _dbContext.ExpenseVouchers.Where(v => v.TenantId == tenantId && v.ExpenseDate >= startOfFy && (!branchId.HasValue || v.BranchId == branchId.Value)).SumAsync(v => (decimal?)v.Amount) ?? 0m;
        var fyVPay = await _dbContext.InventoryVendorPayments.Where(p => p.TenantId == tenantId && p.PaymentDate >= startOfFy && p.PaymentType != "Refund" && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.Amount) ?? 0m;
        var fyVPayRefund = await _dbContext.InventoryVendorPayments.Where(p => p.TenantId == tenantId && p.PaymentDate >= startOfFy && p.PaymentType == "Refund" && (!branchId.HasValue || p.BranchId == branchId.Value)).SumAsync(p => (decimal?)p.Amount) ?? 0m;
        var fyDirectInv = await _dbContext.InventoryInwards.Where(w => w.TenantId == tenantId && !w.VendorId.HasValue && w.PaymentStatus == "Paid" && w.InwardDate >= startOfFy && (!branchId.HasValue || w.BranchId == branchId.Value)).SumAsync(w => (decimal?)w.NetAmount) ?? 0m;
        decimal fyTotalExpense = fySalaries + fyExpenses + Math.Max(0m, fyVPay - fyVPayRefund + fyDirectInv);
        decimal fySurplus = fyIncome - fyTotalExpense;

        return Ok(new FinanceDashboardKpiDto(
            incomeThisMonth,
            expenseThisMonth,
            netSurplusThisMonth,
            totalDues,
            cashBalance,
            bankBalance,
            fyIncome,
            fyTotalExpense,
            fySurplus
        ));
    }

    // =========================================================================
    // 7. DAY BOOK (दैनिक रोकड़ / रोजनामचा बही / Daily Cash & Bank Journal)
    // =========================================================================

    [HttpGet("daybook")]
    public async Task<ActionResult<DayBookReportDto>> GetDayBook(
        [FromQuery] DateTime? date = null,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] Guid? branchId = null,
        [FromQuery] string? voucherType = null,
        [FromQuery] string? paymentMode = null,
        [FromQuery] string? academicScope = "All",
        [FromQuery] string? searchTerm = null,
        [FromQuery] string? sortBy = "timestamp",
        [FromQuery] bool sortDescending = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 25,
        [FromQuery] string? category = null)
    {
        var tenantId = _currentUser.TenantId;
        var tenantFlags = await _dbContext.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(t => t.Id == tenantId)
            .Select(t => new { t.HasSchoolModule, t.HasCoachingModule })
            .FirstOrDefaultAsync();
        bool hasSchoolSub = tenantFlags?.HasSchoolModule ?? true;
        bool hasCoachingSub = tenantFlags?.HasCoachingModule ?? false;

        string scope = string.IsNullOrWhiteSpace(academicScope) ? "All" : academicScope.Trim();
        if (hasSchoolSub && !hasCoachingSub) scope = "School";
        else if (!hasSchoolSub && hasCoachingSub) scope = "Coaching";

        // 1. Determine Date Range in IST (Asia/Kolkata +05:30)
        TimeZoneInfo istTz;
        try { istTz = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"); }
        catch { istTz = TimeZoneInfo.CreateCustomTimeZone("IST", TimeSpan.FromHours(5.5), "IST", "IST"); }

        DateTime nowIst = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, istTz);
        DateTime targetStartIst;
        DateTime targetEndIst;

        if (fromDate.HasValue && toDate.HasValue)
        {
            targetStartIst = fromDate.Value.Date;
            targetEndIst = toDate.Value.Date.AddDays(1).AddTicks(-1);
        }
        else if (date.HasValue)
        {
            targetStartIst = date.Value.Date;
            targetEndIst = date.Value.Date.AddDays(1).AddTicks(-1);
        }
        else
        {
            targetStartIst = nowIst.Date;
            targetEndIst = nowIst.Date.AddDays(1).AddTicks(-1);
        }

        DateTime startUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(targetStartIst, DateTimeKind.Unspecified), istTz);
        DateTime endUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(targetEndIst, DateTimeKind.Unspecified), istTz);

        // Branch Name
        string branchName = "All Campuses Consolidated";
        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            var bName = await _dbContext.Branches.AsNoTracking()
                .Where(x => x.Id == branchId.Value)
                .Select(x => x.Name)
                .FirstOrDefaultAsync();
            if (!string.IsNullOrEmpty(bName)) branchName = bName;
        }

        // 2. Opening Balance Calculation (Cash & Bank before startUtc — single AccountLedgers fetch + SQL aggregations)
        var mainLedgers = await _dbContext.AccountLedgers.AsNoTracking()
            .Where(l => l.TenantId == tenantId && (l.AccountCode == "CASH-MAIN" || l.AccountCode == "BANK-MAIN"))
            .Select(l => new { l.AccountCode, l.OpeningBalance })
            .ToListAsync();
        decimal cashOpening = mainLedgers.FirstOrDefault(l => l.AccountCode == "CASH-MAIN")?.OpeningBalance ?? 0m;
        decimal bankOpening = mainLedgers.FirstOrDefault(l => l.AccountCode == "BANK-MAIN")?.OpeningBalance ?? 0m;

        // Inflows prior to startUtc
        var priorFees = _dbContext.FeePayments.AsNoTracking().Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorFees = priorFees.Where(p => p.BranchId == branchId.Value);
        decimal priorFeeCollected = await priorFees.SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;

        var priorFines = _dbContext.LibraryCirculations.AsNoTracking().Where(c => c.TenantId == tenantId && c.FineStatus == "Paid" && (c.FinePaidAt ?? c.ReturnDate ?? c.IssueDate) < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorFines = priorFines.Where(c => c.BranchId == branchId.Value);
        decimal priorLibFines = await priorFines.SumAsync(c => (decimal?)c.FineAmount) ?? 0m;

        // Outflows prior to startUtc (no heavy .Include() joins needed)
        var priorSalaries = _dbContext.TeacherSalaryPayments.AsNoTracking().Where(s => s.TenantId == tenantId && s.PaymentDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorSalaries = priorSalaries.Where(s => s.Teacher != null && s.Teacher.BranchId == branchId.Value);
        decimal priorSalariesPaid = await priorSalaries.SumAsync(s => (decimal?)s.NetPaid) ?? 0m;

        var priorAdvances = _dbContext.TeacherSalaryAdvances.AsNoTracking().Where(a => a.TenantId == tenantId && (a.Status == AdvanceStatus.Approved || a.Status == AdvanceStatus.Adjusted) && (a.ApprovedDate ?? a.RequestDate) < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorAdvances = priorAdvances.Where(a => a.Teacher != null && a.Teacher.BranchId == branchId.Value);
        decimal priorAdvancesDisbursed = await priorAdvances.SumAsync(a => (decimal?)a.Amount) ?? 0m;

        var priorVouchers = _dbContext.ExpenseVouchers.AsNoTracking().Where(v => v.TenantId == tenantId && v.ExpenseDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorVouchers = priorVouchers.Where(v => v.BranchId == branchId.Value);
        decimal priorExpensesPaid = await priorVouchers.SumAsync(v => (decimal?)v.Amount) ?? 0m;

        var priorRefunds = _dbContext.FeePayments.AsNoTracking().Where(p => p.TenantId == tenantId && p.IsReversed && p.ReversalType == "RefundToParent" && (p.ReversedAt ?? p.PaymentDate) < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorRefunds = priorRefunds.Where(p => p.BranchId == branchId.Value);
        decimal priorRefundsPaid = await priorRefunds.SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;

        var priorKitSalesQuery = _dbContext.InventoryOutwards.AsNoTracking().Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && o.IssueDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorKitSalesQuery = priorKitSalesQuery.Where(o => o.BranchId == branchId.Value);
        decimal priorKitSales = await priorKitSalesQuery.SumAsync(o => (decimal?)o.TotalAmount) ?? 0m;

        var priorVPayQuery = _dbContext.InventoryVendorPayments.AsNoTracking().Where(p => p.TenantId == tenantId && p.PaymentDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorVPayQuery = priorVPayQuery.Where(p => p.BranchId == branchId.Value);
        // Aggregate in SQL instead of loading all historical vendor payments into RAM
        var priorVPaySums = await priorVPayQuery
            .GroupBy(p => p.PaymentType == "Refund")
            .Select(g => new { IsRefund = g.Key, Total = g.Sum(x => x.Amount) })
            .ToListAsync();
        decimal priorVendorPaid = priorVPaySums.Where(x => !x.IsRefund).Sum(x => x.Total);
        decimal priorVendorRefunds = priorVPaySums.Where(x => x.IsRefund).Sum(x => x.Total);

        var priorDirectInvQuery = _dbContext.InventoryInwards.AsNoTracking().Where(w => w.TenantId == tenantId && !w.VendorId.HasValue && w.PaymentStatus == "Paid" && w.InwardDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorDirectInvQuery = priorDirectInvQuery.Where(w => w.BranchId == branchId.Value);
        decimal priorDirectInvPaid = await priorDirectInvQuery.SumAsync(w => (decimal?)w.NetAmount) ?? 0m;
        priorVendorPaid += priorDirectInvPaid;

        var priorSaleReturnsQuery = _dbContext.InventorySaleReturns.AsNoTracking().Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && r.ReturnDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorSaleReturnsQuery = priorSaleReturnsQuery.Where(r => r.BranchId == branchId.Value);
        decimal priorSaleReturnsPaid = await priorSaleReturnsQuery.SumAsync(r => (decimal?)r.TotalAmount) ?? 0m;

        var priorAdvRefundsQuery = _dbContext.StudentFeeRefunds.AsNoTracking().Where(r => r.TenantId == tenantId && !r.IsDeleted && r.RefundDate < startUtc);
        if (branchId.HasValue && branchId.Value != Guid.Empty) priorAdvRefundsQuery = priorAdvRefundsQuery.Where(r => r.BranchId == branchId.Value);
        decimal priorAdvRefundsPaid = await priorAdvRefundsQuery.SumAsync(r => (decimal?)r.Amount) ?? 0m;

        decimal openingBalance = Math.Max(0m, cashOpening + bankOpening + priorFeeCollected + priorLibFines + priorKitSales + priorVendorRefunds - priorSalariesPaid - priorAdvancesDisbursed - priorExpensesPaid - priorRefundsPaid - priorVendorPaid - priorSaleReturnsPaid - priorAdvRefundsPaid);

        // 3. Transactions Query within [startUtc, endUtc] (Skinny SQL projections — zero bloated entity graphs)
        var transactions = new List<DayBookTransactionDto>();

        // (A) Fee Payments (Receipts) - IgnoreQueryFilters so soft-deleted student names still display cleanly
        var feeQuery = _dbContext.FeePayments
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && !p.IsReversed && !p.IsAdvanceAdjustment && p.PaymentDate >= startUtc && p.PaymentDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            feeQuery = feeQuery.Where(p => p.BranchId == branchId.Value);
        }

        var feeList = await feeQuery
            .Select(p => new
            {
                p.Id,
                p.PaymentDate,
                p.ReceiptNumber,
                p.Mode,
                p.TransactionRef,
                p.AmountPaid,
                p.AdvanceDepositAmount,
                p.Remarks,
                InvNumber = p.Invoice != null ? p.Invoice.InvoiceNumber : null,
                InvTitle = p.Invoice != null ? p.Invoice.Title : null,
                InvDueDate = p.Invoice != null ? (DateTime?)p.Invoice.DueDate : null,
                InvCategory = p.Invoice != null ? p.Invoice.InvoiceCategory : null,
                InvClassName = p.Invoice != null ? p.Invoice.ClassName : null,
                ClassName = (p.Invoice != null && p.Invoice.Class != null) ? p.Invoice.Class.Name : null,
                StuName = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.StudentName : null,
                StuRoll = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.RollNumber : null,
                StuAdm = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.AdmissionNumber : null,
                StuParent = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.ParentName : null,
                StuIsSchool = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.IsSchoolStudent,
                StuIsCoaching = p.Invoice != null && p.Invoice.Student != null && p.Invoice.Student.IsCoachingStudent,
                StuClassId = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.ClassId : null,
                StuBatchId = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.BatchId : null
            })
            .ToListAsync();

        var scopedFees = new List<(
            Guid Id, DateTime PaymentDate, string? ReceiptNumber, PaymentMode Mode, string? TransactionRef,
            decimal AmountPaid, decimal AdvanceDepositAmount, string? Remarks,
            string? InvNumber, string? InvTitle, DateTime? InvDueDate, string? InvClassName, string? ClassName,
            string? StuName, string? StuRoll, string? StuAdm, string? StuParent,
            string Division, string ModeStr)>();

        foreach (var p in feeList)
        {
            string division = "General";
            if (!string.IsNullOrWhiteSpace(p.InvCategory))
            {
                division = p.InvCategory;
            }
            else if (p.StuName != null)
            {
                if (hasSchoolSub && hasCoachingSub && p.StuIsSchool && p.StuIsCoaching) division = "Integrated";
                else if (p.StuIsSchool || p.StuClassId != null) division = "School";
                else if (hasCoachingSub && (p.StuIsCoaching || p.StuBatchId != null)) division = "Coaching";
            }
            if (!hasCoachingSub && division.Equals("Coaching", StringComparison.OrdinalIgnoreCase)) division = "School";
            if (!hasCoachingSub && division.Equals("Integrated", StringComparison.OrdinalIgnoreCase)) division = "School";

            if (scope.Equals("School", StringComparison.OrdinalIgnoreCase) && division.Equals("Coaching", StringComparison.OrdinalIgnoreCase))
                continue;
            if (scope.Equals("Coaching", StringComparison.OrdinalIgnoreCase) && division.Equals("School", StringComparison.OrdinalIgnoreCase))
                continue;

            string modeStr = p.Mode switch
            {
                PaymentMode.Cash => "Cash",
                PaymentMode.UPI => "UPI / Online",
                PaymentMode.NetBanking => "Bank Transfer",
                PaymentMode.Card => "Bank Transfer",
                _ => "UPI / Online"
            };

            scopedFees.Add((p.Id, p.PaymentDate, p.ReceiptNumber, p.Mode, p.TransactionRef, p.AmountPaid, p.AdvanceDepositAmount, p.Remarks,
                p.InvNumber, p.InvTitle, p.InvDueDate, p.InvClassName, p.ClassName, p.StuName, p.StuRoll, p.StuAdm, p.StuParent, division, modeStr));
        }

        // Group fee rows sharing the same ReceiptNumber so multi-month settlements display cleanly with expandable month breakdown
        var feeGroups = scopedFees.GroupBy(x =>
            !string.IsNullOrWhiteSpace(x.ReceiptNumber)
                ? $"REC:{x.ReceiptNumber.Trim()}|{x.ModeStr}"
                : $"ID:{x.Id}");

        foreach (var grp in feeGroups)
        {
            var firstItem = grp.OrderBy(x => x.PaymentDate).First();
            string division = firstItem.Division;
            string modeStr = firstItem.ModeStr;

            decimal totalPaid = grp.Sum(x => x.AmountPaid);
            decimal totalAdvance = grp.Sum(x => x.AdvanceDepositAmount);

            string studentInfo = firstItem.StuName != null ? $"{firstItem.StuName} (Roll: {firstItem.StuRoll ?? firstItem.StuAdm ?? "N/A"})" : "Student";
            string classOrBatch = firstItem.InvClassName != null ? $"Class: {firstItem.InvClassName}" : (firstItem.ClassName != null ? $"Class: {firstItem.ClassName}" : "Academic");

            var lineItems = grp.Select(x =>
            {
                string periodLabel = !string.IsNullOrWhiteSpace(x.InvTitle)
                    ? x.InvTitle
                    : (x.InvDueDate.HasValue ? x.InvDueDate.Value.ToString("MMM yyyy") : "Fee Invoice");
                return new DayBookLineItemDto(
                    Label: x.InvNumber ?? "Fee Settlement",
                    SubLabel: periodLabel,
                    Quantity: 1m,
                    Unit: "Inv",
                    UnitPrice: x.AmountPaid,
                    Amount: x.AmountPaid,
                    Tag: x.AdvanceDepositAmount > 0 ? $"+₹{x.AdvanceDepositAmount:N0} Adv" : null
                );
            }).ToList();

            string advSuffix = totalAdvance > 0 ? $" (Includes ₹{totalAdvance:N2} Advance Paid)" : "";
            string invSummarySuffix = grp.Count() > 1 ? $" ({grp.Count()} Monthly Invoices)" : "";
            string particulars = $"{studentInfo} • {classOrBatch} Fee Settlement{invSummarySuffix}{advSuffix}";

            transactions.Add(new DayBookTransactionDto
            {
                Id = firstItem.Id.ToString(),
                Timestamp = firstItem.PaymentDate,
                VoucherNumber = !string.IsNullOrWhiteSpace(firstItem.ReceiptNumber) ? firstItem.ReceiptNumber : $"REC-{firstItem.PaymentDate:yyyyMMdd}-{firstItem.Id.ToString()[..6].ToUpper()}",
                VoucherType = "Receipt",
                Category = "Fees",
                AccountHead = "Student Tuition & Academic Fees",
                Particulars = particulars,
                Division = division,
                PaymentMode = modeStr,
                ReferenceNumber = firstItem.TransactionRef,
                DebitAmount = 0m,
                CreditAmount = totalPaid,
                PayeeOrPayerName = firstItem.StuName ?? firstItem.StuParent,
                Remarks = firstItem.Remarks,
                LineItems = lineItems.Count > 0 ? lineItems : null
            });
        }

        // (A.1) Fee Refunds to Parents (Outflows / Debit)
        var refundQuery = _dbContext.FeePayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.IsReversed && p.ReversalType == "RefundToParent" && (p.ReversedAt ?? p.PaymentDate) >= startUtc && (p.ReversedAt ?? p.PaymentDate) <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            refundQuery = refundQuery.Where(p => p.BranchId == branchId.Value);
        }

        var refundList = await refundQuery
            .Select(p => new
            {
                p.Id,
                p.ReversedAt,
                p.PaymentDate,
                p.ReceiptNumber,
                p.RefundRecipient,
                p.RefundMode,
                p.Mode,
                p.ReversalReason,
                p.RefundReference,
                p.TransactionRef,
                p.AmountPaid,
                p.ReversedBy,
                StuName = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.StudentName : null,
                StuRoll = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.RollNumber : null,
                StuAdm = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.AdmissionNumber : null,
                StuParent = (p.Invoice != null && p.Invoice.Student != null) ? p.Invoice.Student.ParentName : null
            })
            .ToListAsync();

        foreach (var p in refundList)
        {
            string studentInfo = p.StuName != null ? $"{p.StuName} (Roll: {p.StuRoll ?? p.StuAdm ?? "N/A"})" : "Student";
            string refundTo = !string.IsNullOrWhiteSpace(p.RefundRecipient) ? p.RefundRecipient : (p.StuParent ?? studentInfo);
            string modeStr = !string.IsNullOrWhiteSpace(p.RefundMode) ? p.RefundMode : (p.Mode == PaymentMode.Cash ? "Cash" : "Bank Transfer");

            transactions.Add(new DayBookTransactionDto
            {
                Id = p.Id.ToString(),
                Timestamp = p.ReversedAt ?? p.PaymentDate,
                VoucherNumber = $"REF-{p.ReceiptNumber}",
                VoucherType = "Payment",
                Category = "Refunds",
                AccountHead = "Student Fee Refund (शुल्क वापसी)",
                Particulars = $"Fee Refund of {p.ReceiptNumber} to {refundTo} • {p.ReversalReason ?? "Payment reversed by admin"}",
                Division = "General",
                PaymentMode = modeStr,
                ReferenceNumber = p.RefundReference ?? p.TransactionRef,
                DebitAmount = p.AmountPaid,
                CreditAmount = 0m,
                PayeeOrPayerName = refundTo,
                Remarks = $"Reversed by {p.ReversedBy ?? "Admin"}"
            });
        }

        // (A.2) Advance Balance & Caution Money Refund Vouchers (Outflows / Debit)
        var advRefundQuery = _dbContext.StudentFeeRefunds
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && !r.IsDeleted && r.RefundDate >= startUtc && r.RefundDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            advRefundQuery = advRefundQuery.Where(r => r.BranchId == branchId.Value);
        }

        var advRefundList = await advRefundQuery
            .Select(r => new
            {
                r.Id,
                r.RefundDate,
                r.VoucherNumber,
                r.RefundType,
                r.Amount,
                r.RefundMode,
                r.TransactionRef,
                r.RecipientName,
                r.Reason,
                r.RefundedBy,
                StuName = r.Student != null ? r.Student.StudentName : null,
                StuRoll = r.Student != null ? (r.Student.SchoolRollNumber ?? r.Student.RollNumber) : null,
                StuAdm = r.Student != null ? r.Student.AdmissionNumber : null,
                StuParent = r.Student != null ? r.Student.ParentName : null
            })
            .ToListAsync();

        foreach (var r in advRefundList)
        {
            string studentInfo = r.StuName != null ? $"{r.StuName} (Roll: {r.StuRoll ?? r.StuAdm ?? "N/A"})" : "Student";
            string recipient = !string.IsNullOrWhiteSpace(r.RecipientName) ? r.RecipientName : (r.StuParent ?? studentInfo);
            string modeStr = string.Equals(r.RefundMode, "UPI", StringComparison.OrdinalIgnoreCase)
                ? "UPI / QR"
                : (string.Equals(r.RefundMode, "BankTransfer", StringComparison.OrdinalIgnoreCase) ? "Bank Transfer" : "Cash");
            string typeLabel = string.Equals(r.RefundType, "CautionDeposit", StringComparison.OrdinalIgnoreCase)
                ? "Caution Deposit"
                : "Advance Balance";

            transactions.Add(new DayBookTransactionDto
            {
                Id = r.Id.ToString(),
                Timestamp = r.RefundDate,
                VoucherNumber = r.VoucherNumber,
                VoucherType = "Payment",
                Category = "Refunds",
                AccountHead = string.Equals(r.RefundType, "CautionDeposit", StringComparison.OrdinalIgnoreCase)
                    ? "Caution Money Refund (जमानत राशि वापसी)"
                    : "Advance Balance Refund (अग्रिम शुल्क वापसी)",
                Particulars = $"{typeLabel} Refund to {studentInfo} • {r.Reason}",
                Division = "General",
                PaymentMode = modeStr,
                ReferenceNumber = r.TransactionRef,
                DebitAmount = r.Amount,
                CreditAmount = 0m,
                PayeeOrPayerName = recipient,
                Remarks = $"Issued by {r.RefundedBy}"
            });
        }

        // (B) Library Overdue Fines (Receipts)
        var fineQuery = _dbContext.LibraryCirculations
            .AsNoTracking()
            .Where(c => c.TenantId == tenantId && c.FineStatus == "Paid" && c.FineAmount > 0 &&
                   (c.FinePaidAt ?? c.ReturnDate ?? c.IssueDate) >= startUtc &&
                   (c.FinePaidAt ?? c.ReturnDate ?? c.IssueDate) <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            fineQuery = fineQuery.Where(c => c.BranchId == branchId.Value);
        }

        var fineList = await fineQuery
            .Select(c => new
            {
                c.Id,
                c.FinePaidAt,
                c.ReturnDate,
                c.IssueDate,
                c.FinePaymentReceiptNumber,
                c.FineAmount,
                c.Remarks,
                BookTitle = (c.BookCopy != null && c.BookCopy.Book != null) ? c.BookCopy.Book.Title : null,
                StudentName = c.Student != null ? c.Student.StudentName : null
            })
            .ToListAsync();

        foreach (var f in fineList)
        {
            DateTime fineDate = f.FinePaidAt ?? f.ReturnDate ?? f.IssueDate;
            string bookTitle = f.BookTitle ?? "Library Book";
            string studentName = f.StudentName ?? "Student";

            transactions.Add(new DayBookTransactionDto
            {
                Id = f.Id.ToString(),
                Timestamp = fineDate,
                VoucherNumber = !string.IsNullOrWhiteSpace(f.FinePaymentReceiptNumber) ? f.FinePaymentReceiptNumber : $"LIB-FINE-{f.Id.ToString()[..8].ToUpper()}",
                VoucherType = "Receipt",
                Category = "Library",
                AccountHead = "Library Fines & Clearance",
                Particulars = $"{studentName} • Late Return Fine for '{bookTitle}'",
                Division = "General",
                PaymentMode = "Cash",
                DebitAmount = 0m,
                CreditAmount = f.FineAmount,
                PayeeOrPayerName = studentName,
                Remarks = f.Remarks ?? "Library clearance fine"
            });
        }

        // (C) Operating Expense Vouchers (Payments)
        var expenseQuery = _dbContext.ExpenseVouchers
            .AsNoTracking()
            .Where(v => v.TenantId == tenantId && v.ExpenseDate >= startUtc && v.ExpenseDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            expenseQuery = expenseQuery.Where(v => v.BranchId == branchId.Value);
        }

        var expenseList = await expenseQuery
            .Select(v => new
            {
                v.Id,
                v.ExpenseDate,
                v.VoucherNo,
                v.PaymentMode,
                v.VendorName,
                v.Title,
                CategoryName = v.Category != null ? v.Category.Name : null,
                v.Description,
                v.BillInvoiceNo,
                v.Amount,
                CreatedByName = v.CreatedByUser != null ? v.CreatedByUser.FullName : null
            })
            .ToListAsync();

        foreach (var v in expenseList)
        {
            string modeStr = v.PaymentMode switch
            {
                ExpensePaymentMode.Cash => "Cash",
                ExpensePaymentMode.UPI => "UPI / Online",
                ExpensePaymentMode.BankTransfer => "Bank Transfer",
                ExpensePaymentMode.Cheque => "Cheque",
                _ => "Cash"
            };

            string payee = !string.IsNullOrWhiteSpace(v.VendorName) ? v.VendorName : (!string.IsNullOrWhiteSpace(v.Title) ? v.Title : "Vendor / Supplier");
            string catName = v.CategoryName ?? "Operational Expense";
            string desc = !string.IsNullOrWhiteSpace(v.Description) ? $" - {v.Description}" : "";

            transactions.Add(new DayBookTransactionDto
            {
                Id = v.Id.ToString(),
                Timestamp = v.ExpenseDate,
                VoucherNumber = !string.IsNullOrWhiteSpace(v.VoucherNo) ? v.VoucherNo : $"EXP-{v.ExpenseDate:yyyyMMdd}-{v.Id.ToString()[..6].ToUpper()}",
                VoucherType = "Payment",
                Category = "Expenses",
                AccountHead = catName,
                Particulars = $"{v.Title} • Payee: {payee}{desc}",
                Division = "General",
                PaymentMode = modeStr,
                ReferenceNumber = v.BillInvoiceNo,
                DebitAmount = v.Amount,
                CreditAmount = 0m,
                PayeeOrPayerName = payee,
                Remarks = v.Description,
                CreatedBy = v.CreatedByName,
                LineItems = new List<DayBookLineItemDto>
                {
                    new(v.Title, $"Category: {catName} • Payee: {payee}", 1m, "Voucher", v.Amount, v.Amount, v.BillInvoiceNo)
                }
            });
        }

        // (D) Faculty & Staff Salary Payments (Payments)
        var salaryQuery = _dbContext.TeacherSalaryPayments
            .AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.PaymentDate >= startUtc && s.PaymentDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            salaryQuery = salaryQuery.Where(s => s.Teacher != null && s.Teacher.BranchId == branchId.Value);
        }

        var salaryList = await salaryQuery
            .Select(s => new
            {
                s.Id,
                s.PaymentDate,
                s.PaymentMode,
                TeacherName = s.Teacher != null ? s.Teacher.FullName : null,
                TeacherDesig = s.Teacher != null ? s.Teacher.Designation : null,
                s.PaymentYear,
                s.PaymentMonth,
                s.ReceiptNumber,
                s.TransactionRef,
                s.NetPaid,
                s.Remarks
            })
            .ToListAsync();

        foreach (var s in salaryList)
        {
            string modeStr = s.PaymentMode switch
            {
                SalaryPaymentMode.Cash => "Cash",
                SalaryPaymentMode.BankTransfer => "Bank Transfer",
                SalaryPaymentMode.Cheque => "Cheque",
                SalaryPaymentMode.UPI => "UPI / Online",
                _ => "Bank Transfer"
            };

            string teacherName = s.TeacherName != null ? $"{s.TeacherName} ({s.TeacherDesig ?? "Staff"})" : "Faculty Member";
            string monthYear = new DateTime(s.PaymentYear, s.PaymentMonth, 1).ToString("MMM yyyy");
            string vNo = !string.IsNullOrWhiteSpace(s.ReceiptNumber) ? s.ReceiptNumber : $"SAL-{s.PaymentYear}{s.PaymentMonth:D2}-{s.Id.ToString()[..6].ToUpper()}";

            transactions.Add(new DayBookTransactionDto
            {
                Id = s.Id.ToString(),
                Timestamp = s.PaymentDate,
                VoucherNumber = vNo,
                VoucherType = "Payment",
                Category = "Payroll",
                AccountHead = "Faculty & Staff Payroll",
                Particulars = $"{teacherName} • Salary Disbursal for {monthYear}",
                Division = "General",
                PaymentMode = modeStr,
                ReferenceNumber = s.TransactionRef,
                DebitAmount = s.NetPaid,
                CreditAmount = 0m,
                PayeeOrPayerName = s.TeacherName,
                Remarks = s.Remarks
            });
        }

        // (E) Teacher Salary Advances Disbursed (Payments)
        var advQuery = _dbContext.TeacherSalaryAdvances
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId &&
                   (a.Status == AdvanceStatus.Approved || a.Status == AdvanceStatus.Adjusted) &&
                   (a.ApprovedDate ?? a.RequestDate) >= startUtc &&
                   (a.ApprovedDate ?? a.RequestDate) <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            advQuery = advQuery.Where(a => a.Teacher != null && a.Teacher.BranchId == branchId.Value);
        }

        var advList = await advQuery
            .Select(a => new
            {
                a.Id,
                a.ApprovedDate,
                a.RequestDate,
                TeacherName = a.Teacher != null ? a.Teacher.FullName : null,
                a.Reason,
                a.Amount
            })
            .ToListAsync();

        foreach (var a in advList)
        {
            DateTime advDate = a.ApprovedDate ?? a.RequestDate;
            string teacherName = a.TeacherName ?? "Staff Member";
            string reason = !string.IsNullOrWhiteSpace(a.Reason) ? a.Reason : "Personal/Urgent";

            transactions.Add(new DayBookTransactionDto
            {
                Id = a.Id.ToString(),
                Timestamp = advDate,
                VoucherNumber = $"ADV-{advDate:yyyyMMdd}-{a.Id.ToString()[..6].ToUpper()}",
                VoucherType = "Payment",
                Category = "Payroll",
                AccountHead = "Staff Salary Advance",
                Particulars = $"{teacherName} • Salary Advance Disbursed ({reason})",
                Division = "General",
                PaymentMode = "Cash",
                DebitAmount = a.Amount,
                CreditAmount = 0m,
                PayeeOrPayerName = teacherName,
                Remarks = a.Reason
            });
        }

        // (E.1) Inventory Stock Inwards (GRN / Supplier Purchases) + Supplier Payments & Direct Purchases
        var inwardDayQuery = _dbContext.InventoryInwards
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId && w.InwardDate >= startUtc && w.InwardDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            inwardDayQuery = inwardDayQuery.Where(w => w.BranchId == branchId.Value);
        }

        var inwardDayList = await inwardDayQuery
            .Select(w => new
            {
                w.Id,
                w.VendorId,
                VendorName = w.Vendor != null ? w.Vendor.VendorName : null,
                w.InwardDate,
                w.InwardNumber,
                w.InvoiceBillNumber,
                w.NetAmount,
                w.PaymentStatus,
                w.PaymentMode,
                w.Remarks,
                Items = w.Items.Select(it => new
                {
                    ItemName = it.Item != null ? it.Item.ItemName : "Inventory Item",
                    ItemCode = it.Item != null ? it.Item.ItemCode : null,
                    Unit = it.Item != null ? it.Item.UnitOfMeasurement : "pcs",
                    it.Quantity,
                    it.UnitPrice,
                    it.TotalAmount,
                    it.BatchOrSerialNo
                }).ToList()
            })
            .ToListAsync();

        var matchedInwardIds = new HashSet<Guid>();

        List<DayBookLineItemDto> BuildInwardLineItems(int idx) =>
            inwardDayList[idx].Items.Select(it => new DayBookLineItemDto(
                Label: it.ItemName,
                SubLabel: it.ItemCode,
                Quantity: it.Quantity,
                Unit: it.Unit,
                UnitPrice: it.UnitPrice,
                Amount: it.TotalAmount,
                Tag: it.BatchOrSerialNo
            )).ToList();

        var vPayQuery = _dbContext.InventoryVendorPayments
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.PaymentDate >= startUtc && p.PaymentDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            vPayQuery = vPayQuery.Where(p => p.BranchId == branchId.Value);
        }

        var vPayList = await vPayQuery
            .Select(p => new
            {
                p.Id,
                p.VendorId,
                VendorName = p.Vendor != null ? p.Vendor.VendorName : null,
                p.PaymentDate,
                p.VoucherNumber,
                p.PaymentType,
                p.PaymentMode,
                p.ReferenceNumber,
                p.Amount,
                p.Remarks
            })
            .ToListAsync();

        foreach (var p in vPayList)
        {
            var isRefund = string.Equals(p.PaymentType, "Refund", StringComparison.OrdinalIgnoreCase);
            var vendorName = p.VendorName ?? "Inventory Supplier";

            // Link matching Stock Inward bill so cash payment displays full ordered items breakdown cleanly
            int linkedIdx = -1;
            if (!isRefund && !string.IsNullOrWhiteSpace(p.ReferenceNumber))
            {
                for (int idx = 0; idx < inwardDayList.Count; idx++)
                {
                    var w = inwardDayList[idx];
                    if (!matchedInwardIds.Contains(w.Id) &&
                        w.VendorId == p.VendorId &&
                        (string.Equals(w.InvoiceBillNumber, p.ReferenceNumber, StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(w.InwardNumber, p.ReferenceNumber, StringComparison.OrdinalIgnoreCase)))
                    {
                        linkedIdx = idx;
                        matchedInwardIds.Add(w.Id);
                        break;
                    }
                }
            }

            var linked = linkedIdx >= 0 ? inwardDayList[linkedIdx] : null;
            List<DayBookLineItemDto>? invLines = linkedIdx >= 0 ? BuildInwardLineItems(linkedIdx) : null;
            decimal? units = linked != null ? linked.Items.Sum(x => x.Quantity) : null;
            int? itemCnt = linked != null ? linked.Items.Count : null;
            string itemSuffix = linked != null
                ? $" • {itemCnt} Items ({units:0.##} Units) [Bill: {linked.InvoiceBillNumber ?? linked.InwardNumber}]"
                : (string.IsNullOrWhiteSpace(p.ReferenceNumber) ? "" : $" [Ref: {p.ReferenceNumber}]");

            transactions.Add(new DayBookTransactionDto
            {
                Id = p.Id.ToString(),
                Timestamp = p.PaymentDate,
                VoucherNumber = p.VoucherNumber,
                VoucherType = isRefund ? "Receipt" : "Payment",
                Category = "Inventory",
                AccountHead = isRefund ? "Vendor Refund (सप्लायर रिफंड)" : (linked != null ? "Inventory Purchase & Payment (Paid)" : "Inventory Supplier Payment"),
                Particulars = isRefund
                    ? $"{vendorName} • Refund Received ({p.PaymentMode}){itemSuffix}".Trim()
                    : $"{vendorName} • Supplier Payment ({p.PaymentMode}){itemSuffix}".Trim(),
                Division = "General",
                PaymentMode = p.PaymentMode,
                ReferenceNumber = p.ReferenceNumber,
                DebitAmount = isRefund ? 0m : p.Amount,
                CreditAmount = isRefund ? p.Amount : 0m,
                PayeeOrPayerName = vendorName,
                Remarks = p.Remarks ?? linked?.Remarks,
                TotalUnits = units,
                ItemCount = itemCnt,
                LineItems = invLines
            });
        }

        // Remaining Stock Inwards (Direct Market Purchases Paid OR Credit / Pending GRN Bills)
        for (int idx = 0; idx < inwardDayList.Count; idx++)
        {
            var w = inwardDayList[idx];
            if (matchedInwardIds.Contains(w.Id)) continue;

            bool isDirectCashPaid = !w.VendorId.HasValue && string.Equals(w.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase);
            var lines = BuildInwardLineItems(idx);
            decimal units = w.Items.Sum(x => x.Quantity);
            int itemCnt = w.Items.Count;
            string vendorName = w.VendorName ?? "Direct Market Supplier";
            string billRef = !string.IsNullOrWhiteSpace(w.InvoiceBillNumber) ? w.InvoiceBillNumber : w.InwardNumber;

            if (isDirectCashPaid)
            {
                transactions.Add(new DayBookTransactionDto
                {
                    Id = w.Id.ToString(),
                    Timestamp = w.InwardDate,
                    VoucherNumber = billRef,
                    VoucherType = "Payment",
                    Category = "Inventory",
                    AccountHead = "Direct Store Purchase (Paid)",
                    Particulars = $"{vendorName} • {itemCnt} Items ({units:0.##} Units) [GRN: {w.InwardNumber}]",
                    Division = "General",
                    PaymentMode = string.IsNullOrWhiteSpace(w.PaymentMode) ? "Cash" : w.PaymentMode,
                    ReferenceNumber = w.InwardNumber,
                    DebitAmount = w.NetAmount,
                    CreditAmount = 0m,
                    PayeeOrPayerName = vendorName,
                    Remarks = w.Remarks,
                    TotalUnits = units,
                    ItemCount = itemCnt,
                    LineItems = lines
                });
            }
            else
            {
                string statusTag = string.Equals(w.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase)
                    ? "Bill Settled Separately"
                    : "Credit / Payable";
                transactions.Add(new DayBookTransactionDto
                {
                    Id = w.Id.ToString(),
                    Timestamp = w.InwardDate,
                    VoucherNumber = billRef,
                    VoucherType = "Purchase",
                    Category = "Inventory",
                    AccountHead = $"Stock Inward / GRN ({statusTag})",
                    Particulars = $"{vendorName} • {itemCnt} Items ({units:0.##} Units) • Bill ₹{w.NetAmount:N2} [{statusTag}]",
                    Division = "General",
                    PaymentMode = statusTag,
                    ReferenceNumber = w.InwardNumber,
                    DebitAmount = 0m,
                    CreditAmount = 0m,
                    PayeeOrPayerName = vendorName,
                    Remarks = w.Remarks,
                    IsNonCash = true,
                    MemoAmount = w.NetAmount,
                    TotalUnits = units,
                    ItemCount = itemCnt,
                    LineItems = lines
                });
            }
        }

        // (E.2) Inventory Kit & Retail Sales Receipts (Paid)
        var kitDayQuery = _dbContext.InventoryOutwards
            .AsNoTracking()
            .Where(o => o.TenantId == tenantId && o.PaymentStatus == "Paid" && o.IssueDate >= startUtc && o.IssueDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            kitDayQuery = kitDayQuery.Where(o => o.BranchId == branchId.Value);
        }

        var kitDayList = await kitDayQuery
            .Select(o => new
            {
                o.Id,
                o.IssuedToName,
                o.PaymentMode,
                o.IssueDate,
                o.IssueNumber,
                o.IssueType,
                o.TotalAmount,
                o.Remarks,
                Items = o.Items.Select(it => new
                {
                    ItemName = it.Item != null ? it.Item.ItemName : "Kit Item",
                    ItemCode = it.Item != null ? it.Item.ItemCode : null,
                    Unit = it.Item != null ? it.Item.UnitOfMeasurement : "pcs",
                    it.Quantity,
                    it.UnitPrice,
                    it.TotalAmount
                }).ToList()
            })
            .ToListAsync();

        foreach (var o in kitDayList)
        {
            var customerName = !string.IsNullOrWhiteSpace(o.IssuedToName) ? o.IssuedToName : "Student/Customer";
            var modeStr = !string.IsNullOrWhiteSpace(o.PaymentMode) ? o.PaymentMode : "Cash";
            var itemsDesc = o.Items.Count > 0 ? string.Join(", ", o.Items.Select(i => $"{i.ItemName} x{i.Quantity:0.##}")) : "Admission Kit / Uniform / Books";
            var kitLines = o.Items.Select(it => new DayBookLineItemDto(
                Label: it.ItemName,
                SubLabel: it.ItemCode,
                Quantity: it.Quantity,
                Unit: it.Unit,
                UnitPrice: it.UnitPrice,
                Amount: it.TotalAmount
            )).ToList();

            transactions.Add(new DayBookTransactionDto
            {
                Id = o.Id.ToString(),
                Timestamp = o.IssueDate,
                VoucherNumber = !string.IsNullOrWhiteSpace(o.IssueNumber) ? o.IssueNumber : $"KIT-{o.IssueDate:yyyyMMdd}-{o.Id.ToString()[..6].ToUpper()}",
                VoucherType = "Receipt",
                Category = "StoreSales",
                AccountHead = "Student Kit & Book Sales (स्टोर बिक्री)",
                Particulars = $"{customerName} • {itemsDesc} ({o.IssueType})",
                Division = "General",
                PaymentMode = modeStr,
                DebitAmount = 0m,
                CreditAmount = o.TotalAmount,
                PayeeOrPayerName = customerName,
                Remarks = o.Remarks,
                TotalUnits = o.Items.Sum(x => x.Quantity),
                ItemCount = o.Items.Count,
                LineItems = kitLines.Count > 0 ? kitLines : null
            });
        }

        // (E.3) Inventory Sale Returns & Kit Refunds (Cash Outflow / Debits)
        var saleReturnQuery = _dbContext.InventorySaleReturns
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.RefundStatus == "RefundedCash" && r.ReturnDate >= startUtc && r.ReturnDate <= endUtc);

        if (branchId.HasValue && branchId.Value != Guid.Empty)
        {
            saleReturnQuery = saleReturnQuery.Where(r => r.BranchId == branchId.Value);
        }

        var saleReturnList = await saleReturnQuery
            .Select(r => new
            {
                r.Id,
                r.ReturnedByName,
                r.RefundPaymentMode,
                r.ReturnDate,
                r.ReturnNumber,
                r.TotalAmount,
                r.Remarks
            })
            .ToListAsync();
        foreach (var r in saleReturnList)
        {
            var retName = !string.IsNullOrWhiteSpace(r.ReturnedByName) ? r.ReturnedByName : "Student/Customer";
            var modeStr = !string.IsNullOrWhiteSpace(r.RefundPaymentMode) ? r.RefundPaymentMode : "Cash";

            transactions.Add(new DayBookTransactionDto
            {
                Id = r.Id.ToString(),
                Timestamp = r.ReturnDate,
                VoucherNumber = !string.IsNullOrWhiteSpace(r.ReturnNumber) ? r.ReturnNumber : $"SR-{r.ReturnDate:yyyyMMdd}-{r.Id.ToString()[..6].ToUpper()}",
                VoucherType = "Payment",
                Category = "Refunds",
                AccountHead = "Kit / Sale Return Refund (किट रिफंड)",
                Particulars = $"{retName} • Kit Return Refund Disbursed ({modeStr})",
                Division = "General",
                PaymentMode = modeStr,
                DebitAmount = r.TotalAmount,
                CreditAmount = 0m,
                PayeeOrPayerName = retName,
                Remarks = r.Remarks
            });
        }

        // 4. Calculate Running Balance & Aggregates chronologically across all cash/bank transactions
        transactions = transactions.OrderBy(t => t.Timestamp).ToList();

        decimal running = openingBalance;
        decimal totalInflow = 0m;
        decimal totalOutflow = 0m;
        decimal cashInflow = 0m;
        decimal bankInflow = 0m;
        decimal cashOutflow = 0m;
        decimal bankOutflow = 0m;
        int receiptCount = 0;
        int paymentCount = 0;

        foreach (var t in transactions)
        {
            if (t.IsNonCash)
            {
                t.RunningBalance = running;
                continue;
            }

            if (t.VoucherType == "Receipt")
            {
                totalInflow += t.CreditAmount;
                receiptCount++;
                if (t.PaymentMode == "Cash") cashInflow += t.CreditAmount;
                else bankInflow += t.CreditAmount;
                running += t.CreditAmount;
            }
            else
            {
                totalOutflow += t.DebitAmount;
                paymentCount++;
                if (t.PaymentMode == "Cash") cashOutflow += t.DebitAmount;
                else bankOutflow += t.DebitAmount;
                running -= t.DebitAmount;
            }

            t.RunningBalance = running;
        }

        decimal netDailyChange = totalInflow - totalOutflow;
        decimal closingBalance = running;

        // 4.1 Build Executive Category Summary ("Ek Nazar Mein" Breakdown across period)
        DateTime ToIstDate(DateTime ts)
        {
            var utcTs = ts.Kind == DateTimeKind.Utc ? ts : DateTime.SpecifyKind(ts, DateTimeKind.Utc);
            return TimeZoneInfo.ConvertTimeFromUtc(utcTs, istTz).Date;
        }

        var feeTx = transactions.Where(t => !t.IsNonCash && t.Category == "Fees").ToList();
        var expTx = transactions.Where(t => !t.IsNonCash && t.Category == "Expenses").ToList();
        var payTx = transactions.Where(t => !t.IsNonCash && t.Category == "Payroll").ToList();
        var storeTx = transactions.Where(t => !t.IsNonCash && t.Category == "StoreSales").ToList();
        var invPaidTx = transactions.Where(t => !t.IsNonCash && t.Category == "Inventory" && t.VoucherType == "Payment").ToList();
        var otherRecTx = transactions.Where(t => !t.IsNonCash && t.VoucherType == "Receipt" && t.Category != "Fees" && t.Category != "StoreSales").ToList();
        var otherOutTx = transactions.Where(t => !t.IsNonCash && t.VoucherType == "Payment" && t.Category != "Expenses" && t.Category != "Payroll" && t.Category != "Inventory").ToList();

        decimal invBillTotal = inwardDayList.Sum(w => w.NetAmount);
        decimal invTotalUnits = inwardDayList.SelectMany(w => w.Items).Sum(it => it.Quantity);
        decimal invPaidAmt = invPaidTx.Sum(t => t.DebitAmount);
        decimal invCreditAmt = inwardDayList
            .Where(w => !string.Equals(w.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
            .Sum(w => w.NetAmount);

        var categorySummary = new DayBookCategorySummaryDto(
            FeeCollectionTotal: feeTx.Sum(t => t.CreditAmount),
            FeeReceiptCount: feeTx.Count,
            FeeCashTotal: feeTx.Where(t => t.PaymentMode == "Cash").Sum(t => t.CreditAmount),
            FeeBankTotal: feeTx.Where(t => t.PaymentMode != "Cash").Sum(t => t.CreditAmount),
            ExpenseTotal: expTx.Sum(t => t.DebitAmount),
            ExpenseCount: expTx.Count,
            ExpenseCashTotal: expTx.Where(t => t.PaymentMode == "Cash").Sum(t => t.DebitAmount),
            ExpenseBankTotal: expTx.Where(t => t.PaymentMode != "Cash").Sum(t => t.DebitAmount),
            InventoryPurchaseTotal: invBillTotal,
            InventoryBillCount: inwardDayList.Count,
            InventoryTotalUnits: invTotalUnits,
            InventoryPaidToday: invPaidAmt,
            InventoryCreditToday: invCreditAmt,
            PayrollTotal: payTx.Sum(t => t.DebitAmount),
            PayrollCount: payTx.Count,
            StoreSalesTotal: storeTx.Sum(t => t.CreditAmount),
            StoreSalesCount: storeTx.Count,
            OtherReceiptsTotal: otherRecTx.Sum(t => t.CreditAmount),
            OtherOutflowsTotal: otherOutTx.Sum(t => t.DebitAmount)
        );

        // 5. Server-Side Filtering (Category, Voucher Type & Payment Mode)
        string catFilter = string.IsNullOrWhiteSpace(category) ? "All" : category.Trim();
        var filteredList = transactions.AsEnumerable();

        if (!catFilter.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            filteredList = catFilter.ToLowerInvariant() switch
            {
                "fees" => filteredList.Where(t => t.Category == "Fees"),
                "expenses" => filteredList.Where(t => t.Category == "Expenses"),
                "inventory" => filteredList.Where(t => t.Category == "Inventory"),
                "payroll" => filteredList.Where(t => t.Category == "Payroll"),
                "storesales" => filteredList.Where(t => t.Category == "StoreSales" || t.Category == "Library"),
                _ => filteredList.Where(t => t.Category.Equals(catFilter, StringComparison.OrdinalIgnoreCase))
            };
        }

        if (!string.IsNullOrWhiteSpace(voucherType) && !voucherType.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            filteredList = filteredList.Where(t => t.VoucherType.Equals(voucherType, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(paymentMode) && !paymentMode.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            if (paymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase))
                filteredList = filteredList.Where(t => t.PaymentMode == "Cash");
            else if (paymentMode.Equals("Online", StringComparison.OrdinalIgnoreCase) || paymentMode.Equals("UPI", StringComparison.OrdinalIgnoreCase))
                filteredList = filteredList.Where(t => t.PaymentMode.Contains("UPI", StringComparison.OrdinalIgnoreCase) || t.PaymentMode.Contains("Online", StringComparison.OrdinalIgnoreCase));
            else if (paymentMode.Equals("Bank", StringComparison.OrdinalIgnoreCase) || paymentMode.Equals("BankTransfer", StringComparison.OrdinalIgnoreCase))
                filteredList = filteredList.Where(t => t.PaymentMode.Contains("Bank", StringComparison.OrdinalIgnoreCase));
            else if (paymentMode.Equals("Cheque", StringComparison.OrdinalIgnoreCase))
                filteredList = filteredList.Where(t => t.PaymentMode.Contains("Cheque", StringComparison.OrdinalIgnoreCase));
        }

        // 6. Server-Side Searching
        if (!string.IsNullOrWhiteSpace(searchTerm))
        {
            string term = searchTerm.Trim();
            filteredList = filteredList.Where(t =>
                (t.VoucherNumber != null && t.VoucherNumber.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (t.Particulars != null && t.Particulars.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (t.AccountHead != null && t.AccountHead.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (t.PayeeOrPayerName != null && t.PayeeOrPayerName.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (t.ReferenceNumber != null && t.ReferenceNumber.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (t.Remarks != null && t.Remarks.Contains(term, StringComparison.OrdinalIgnoreCase)) ||
                (t.LineItems != null && t.LineItems.Any(li => li.Label.Contains(term, StringComparison.OrdinalIgnoreCase)))
            );
        }

        var matchingTransactions = filteredList.ToList();
        int totalFilteredCount = matchingTransactions.Count;

        // 7. Server-Side Sorting
        string sortCol = (sortBy ?? "timestamp").Trim().ToLowerInvariant();
        IEnumerable<DayBookTransactionDto> sortedTransactions = sortCol switch
        {
            "timestamp" => sortDescending ? matchingTransactions.OrderByDescending(t => t.Timestamp) : matchingTransactions.OrderBy(t => t.Timestamp),
            "vouchernumber" => sortDescending ? matchingTransactions.OrderByDescending(t => t.VoucherNumber) : matchingTransactions.OrderBy(t => t.VoucherNumber),
            "vouchertype" => sortDescending ? matchingTransactions.OrderByDescending(t => t.VoucherType) : matchingTransactions.OrderBy(t => t.VoucherType),
            "accounthead" => sortDescending ? matchingTransactions.OrderByDescending(t => t.AccountHead) : matchingTransactions.OrderBy(t => t.AccountHead),
            "particulars" => sortDescending ? matchingTransactions.OrderByDescending(t => t.Particulars) : matchingTransactions.OrderBy(t => t.Particulars),
            "paymentmode" => sortDescending ? matchingTransactions.OrderByDescending(t => t.PaymentMode) : matchingTransactions.OrderBy(t => t.PaymentMode),
            "debitamount" => sortDescending ? matchingTransactions.OrderByDescending(t => t.DebitAmount) : matchingTransactions.OrderBy(t => t.DebitAmount),
            "creditamount" => sortDescending ? matchingTransactions.OrderByDescending(t => t.CreditAmount) : matchingTransactions.OrderBy(t => t.CreditAmount),
            "runningbalance" => sortDescending ? matchingTransactions.OrderByDescending(t => t.RunningBalance) : matchingTransactions.OrderBy(t => t.RunningBalance),
            _ => sortDescending ? matchingTransactions.OrderByDescending(t => t.Timestamp) : matchingTransactions.OrderBy(t => t.Timestamp)
        };

        // 8. Server-Side Pagination
        int safePageSize = pageSize <= 0 ? 25 : Math.Min(pageSize, 500);
        int safePageNumber = pageNumber <= 0 ? 1 : pageNumber;
        int totalPages = (int)Math.Ceiling((double)totalFilteredCount / safePageSize);

        var pagedTransactions = sortedTransactions
            .Skip((safePageNumber - 1) * safePageSize)
            .Take(safePageSize)
            .ToList();

        // 9. Daily Summaries (Per-Day Receipt Count, Category Matrix & Inventory Items in IST)
        var inwardsByIstDay = inwardDayList
            .GroupBy(w => ToIstDate(w.InwardDate))
            .ToDictionary(g => g.Key, g => g.ToList());

        var txByIstDay = transactions
            .GroupBy(t => ToIstDate(t.Timestamp))
            .ToDictionary(g => g.Key, g => g.ToList());

        var allDayKeys = txByIstDay.Keys
            .Union(inwardsByIstDay.Keys)
            .OrderByDescending(d => d)
            .ToList();

        var dailySummaries = allDayKeys
            .Select(dayKey =>
            {
                var dayTx = txByIstDay.GetValueOrDefault(dayKey) ?? new List<DayBookTransactionDto>();
                var cashTx = dayTx.Where(x => !x.IsNonCash).ToList();
                var hasDayInwards = inwardsByIstDay.TryGetValue(dayKey, out var dayInwards);
                var safeDayInwards = hasDayInwards && dayInwards != null ? dayInwards : new();

                int rCount = cashTx.Count(x => x.VoucherType == "Receipt");
                int pCount = cashTx.Count(x => x.VoucherType == "Payment");
                decimal cIn = cashTx.Where(x => x.VoucherType == "Receipt" && x.PaymentMode == "Cash").Sum(x => x.CreditAmount);
                decimal bIn = cashTx.Where(x => x.VoucherType == "Receipt" && x.PaymentMode != "Cash").Sum(x => x.CreditAmount);
                decimal tIn = cIn + bIn;
                decimal cOut = cashTx.Where(x => x.VoucherType == "Payment" && x.PaymentMode == "Cash").Sum(x => x.DebitAmount);
                decimal bOut = cashTx.Where(x => x.VoucherType == "Payment" && x.PaymentMode != "Cash").Sum(x => x.DebitAmount);
                decimal tOut = cOut + bOut;

                var dayFees = cashTx.Where(x => x.Category == "Fees").ToList();
                var dayExp = cashTx.Where(x => x.Category == "Expenses").ToList();
                var dayPay = cashTx.Where(x => x.Category == "Payroll").ToList();
                var dayInvPaid = cashTx.Where(x => x.Category == "Inventory" && x.VoucherType == "Payment").ToList();

                decimal feeIn = dayFees.Sum(x => x.CreditAmount);
                decimal otherIn = tIn - feeIn;
                decimal expOut = dayExp.Sum(x => x.DebitAmount);
                decimal payOut = dayPay.Sum(x => x.DebitAmount);
                decimal invPaid = dayInvPaid.Sum(x => x.DebitAmount);

                decimal invBillAmt = safeDayInwards.Sum(w => w.NetAmount);
                decimal invUnits = safeDayInwards.SelectMany(w => w.Items).Sum(it => it.Quantity);

                var dayInvItems = safeDayInwards
                    .SelectMany(w => w.Items.Select(it => new
                    {
                        ItemName = it.ItemName,
                        Unit = it.Unit,
                        Vendor = w.VendorName ?? "Direct Market",
                        it.Quantity,
                        it.UnitPrice,
                        it.TotalAmount,
                        Status = w.PaymentStatus
                    }))
                    .GroupBy(x => new { x.ItemName, x.Unit, x.Vendor, x.Status })
                    .Select(g => new DayBookLineItemDto(
                        Label: g.Key.ItemName,
                        SubLabel: $"{g.Key.Vendor} • {g.Key.Status}",
                        Quantity: g.Sum(x => x.Quantity),
                        Unit: g.Key.Unit,
                        UnitPrice: g.Average(x => x.UnitPrice),
                        Amount: g.Sum(x => x.TotalAmount),
                        Tag: g.Key.Status
                    ))
                    .OrderByDescending(x => x.Amount)
                    .ToList();

                return new DayBookDailySummaryDto(
                    Date: dayKey,
                    ReceiptCount: rCount,
                    PaymentCount: pCount,
                    CashInflow: cIn,
                    BankInflow: bIn,
                    TotalInflow: tIn,
                    CashOutflow: cOut,
                    BankOutflow: bOut,
                    TotalOutflow: tOut,
                    NetCash: cIn - cOut,
                    NetTotal: tIn - tOut,
                    FeeInflow: feeIn,
                    FeeCount: dayFees.Count,
                    OtherInflow: otherIn,
                    ExpenseOutflow: expOut,
                    ExpenseCount: dayExp.Count,
                    InventoryPurchaseTotal: invBillAmt,
                    InventoryBillCount: safeDayInwards.Count,
                    InventoryTotalUnits: invUnits,
                    InventoryPaidOutflow: invPaid,
                    PayrollOutflow: payOut,
                    PayrollCount: dayPay.Count,
                    InventoryItemsSummary: dayInvItems.Count > 0 ? dayInvItems : null
                );
            })
            .ToList();

        // 10. Operator / Cashier-Wise Voucher Milaan Summary (exclude non-cash GRN memos from cash drawer handover)
        var operatorSummaries = matchingTransactions
            .Where(t => !t.IsNonCash)
            .GroupBy(t => string.IsNullOrWhiteSpace(t.CreatedBy) ? "System / Online" : t.CreatedBy.Trim())
            .OrderByDescending(g => g.Where(x => x.VoucherType == "Receipt").Sum(x => x.CreditAmount))
            .Select(g =>
            {
                int rCount = g.Count(x => x.VoucherType == "Receipt");
                int pCount = g.Count(x => x.VoucherType == "Payment");
                decimal cIn = g.Where(x => x.VoucherType == "Receipt" && x.PaymentMode == "Cash").Sum(x => x.CreditAmount);
                decimal bIn = g.Where(x => x.VoucherType == "Receipt" && x.PaymentMode != "Cash").Sum(x => x.CreditAmount);
                decimal tIn = cIn + bIn;
                decimal cOut = g.Where(x => x.VoucherType == "Payment" && x.PaymentMode == "Cash").Sum(x => x.DebitAmount);
                decimal bOut = g.Where(x => x.VoucherType == "Payment" && x.PaymentMode != "Cash").Sum(x => x.DebitAmount);
                decimal tOut = cOut + bOut;
                return new DayBookOperatorSummaryDto(
                    g.Key,
                    rCount,
                    pCount,
                    cIn,
                    bIn,
                    tIn,
                    cOut,
                    bOut,
                    tOut,
                    cIn - cOut
                );
            })
            .ToList();

        var report = new DayBookReportDto(
            targetStartIst,
            targetStartIst,
            targetEndIst,
            branchId,
            branchName,
            openingBalance,
            totalInflow,
            totalOutflow,
            netDailyChange,
            closingBalance,
            cashInflow,
            bankInflow,
            cashOutflow,
            bankOutflow,
            transactions.Count(t => !t.IsNonCash),
            receiptCount,
            paymentCount,
            pagedTransactions,
            scope,
            safePageNumber,
            safePageSize,
            totalFilteredCount,
            totalPages,
            dailySummaries,
            operatorSummaries,
            categorySummary,
            catFilter,
            hasCoachingSub,
            hasSchoolSub
        );

        return Ok(report);
    }
}
