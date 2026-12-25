import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup, FormControl } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { FinanceService, DayBookReportDto, DayBookTransactionDto } from '../../core/services/finance.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { PrintBrandHeaderComponent, PrintBrandFooterComponent } from '../../shared/components/print-brand-blocks.component';

@Component({
  selector: 'app-day-book',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatCardModule,
    MatChipsModule,
    MatButtonToggleModule,
    MatPaginatorModule,
    MatSortModule,
    IstDatetimeDirective,
    PrintBrandHeaderComponent,
    PrintBrandFooterComponent
  ],
  template: `
<div class="page-container" [formGroup]="filterForm">
  <!-- Top Header Bar -->
  <div class="header-card no-print">
    <div class="header-left">
      <div class="header-icon-box">
        <mat-icon>auto_stories</mat-icon>
      </div>
      <div>
        <h1 class="page-title">Day Book</h1>
        <p class="page-subtitle">दैनिक रोकड़ / रोजनामचा बही &bull; Daily Chronological Cash &amp; Bank Transaction Journal</p>
      </div>
    </div>

    <mat-card class="smart-control-deck no-print">
      <div class="deck-heading">
        <div>
          <span class="deck-eyebrow">Smart Journal Filters</span>
          <strong>Choose period and campus scope</strong>
        </div>
        <mat-button-toggle-group
          class="date-mode-toggle"
          [value]="dateMode"
          (change)="setDateMode($event.value)"
          aria-label="Date selection mode">
          <mat-button-toggle value="single">
            <mat-icon>today</mat-icon>
            Single Day
          </mat-button-toggle>
          <mat-button-toggle value="range">
            <mat-icon>date_range</mat-icon>
            Date Range
          </mat-button-toggle>
        </mat-button-toggle-group>
      </div>

      <div class="deck-fields">
        @if (dateMode === 'single') {
          <mat-form-field appearance="outline" class="date-field">
            <mat-label>Transaction Date</mat-label>
            <mat-icon matPrefix>event</mat-icon>
            <input matInput [matDatepicker]="dayPicker" formControlName="date" readonly>
            <mat-datepicker-toggle matSuffix [for]="dayPicker"></mat-datepicker-toggle>
            <mat-datepicker #dayPicker></mat-datepicker>
          </mat-form-field>
        } @else {
          <mat-form-field appearance="outline" class="date-field">
            <mat-label>From Date</mat-label>
            <mat-icon matPrefix>calendar_month</mat-icon>
            <input matInput [matDatepicker]="fromPicker" formControlName="fromDate" readonly>
            <mat-datepicker-toggle matSuffix [for]="fromPicker"></mat-datepicker-toggle>
            <mat-datepicker #fromPicker></mat-datepicker>
          </mat-form-field>
          <mat-form-field appearance="outline" class="date-field">
            <mat-label>To Date</mat-label>
            <mat-icon matPrefix>event_available</mat-icon>
            <input matInput [matDatepicker]="toPicker" formControlName="toDate" readonly>
            <mat-datepicker-toggle matSuffix [for]="toPicker"></mat-datepicker-toggle>
            <mat-datepicker #toPicker></mat-datepicker>
          </mat-form-field>
        }

        @if (branches.length > 0) {
          <mat-form-field appearance="outline" class="scope-field">
            <mat-label>Campus Scope</mat-label>
            <mat-icon matPrefix>apartment</mat-icon>
            <mat-select formControlName="branchId">
              <mat-option [value]="null">All Campuses Consolidated</mat-option>
              @for (b of branches; track b) {
                <mat-option [value]="b.id">{{ b.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }

        @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
          <mat-form-field appearance="outline" class="scope-field">
            <mat-label>Division Scope</mat-label>
            <mat-icon matPrefix>hub</mat-icon>
            <mat-select formControlName="academicScope">
              <mat-option value="All">All Divisions (Hybrid Consolidated)</mat-option>
              <mat-option value="School">School Operations Only</mat-option>
              <mat-option value="Coaching">Coaching / Prep Division Only</mat-option>
            </mat-select>
          </mat-form-field>
        }
      </div>

      <div class="deck-actions">
        <button type="button" class="smart-btn refresh-btn" (click)="loadDayBook()" matTooltip="Reload Day Book" [disabled]="loading" matButton="filled">
          <mat-icon [class.spin-icon]="loading">refresh</mat-icon>
          <span>Refresh</span>
        </button>
        <button type="button" color="primary" class="smart-btn print-btn" (click)="printDayBook()" matTooltip="Print Daily Journal Sheet" [disabled]="loading || !report" matButton="filled">
          <mat-icon>print</mat-icon>
          <span>Print Day Book</span>
        </button>
        <button type="button" class="smart-btn export-btn" (click)="exportToCSV()" matTooltip="Export to CSV / Excel" [disabled]="loading || !filteredTransactions.length" matButton="filled">
          <mat-icon>download</mat-icon>
          <span>Export CSV</span>
        </button>
      </div>
    </mat-card>
  </div>

  <!-- Single Global Loading Bar (only when initial report not yet loaded) -->
  @if (loading && !report) {
    <mat-progress-bar mode="indeterminate" class="global-progress no-print"></mat-progress-bar>
  }

  <!-- Error Alert -->
  @if (error) {
    <div class="error-banner no-print">
      <mat-icon>error_outline</mat-icon>
      <span>{{ error }}</span>
      <button (click)="loadDayBook()" matButton="filled">Try Again</button>
    </div>
  }

  <!-- Date Preset Fast Switcher & Filter Pills -->
  <div class="filters-strip no-print">
    <div class="presets-group">
      <span class="strip-label">Quick Jump:</span>
      @for (p of quickDatePresets; track p.id) {
        <button
          class="preset-pill"
          [class.active]="dateMode === 'single' && isPresetDateActive(p.date)"
          (click)="setPresetDate(p.date)" matButton="filled">
          {{ p.label }}
        </button>
      }
      <button
        class="preset-pill"
        [class.active]="dateMode === 'range' && activeRangePreset === 'last7'"
        (click)="setRangePreset('last7')" matButton="filled">
        Last 7 Days
      </button>
      <button
        class="preset-pill"
        [class.active]="dateMode === 'range' && activeRangePreset === 'month'"
        (click)="setRangePreset('month')" matButton="filled">
        This Month
      </button>
    </div>

    <div class="type-filter-group">
      <span class="strip-label">Category:</span>
      <button class="filter-pill" [class.active]="categoryFilter === 'All'" (click)="setCategoryFilter('All')" matButton="filled">All Heads</button>
      <button class="filter-pill green-pill" [class.active]="categoryFilter === 'Fees'" (click)="setCategoryFilter('Fees')" matButton="filled">
        <mat-icon class="pill-icon">school</mat-icon> Fees
      </button>
      <button class="filter-pill red-pill" [class.active]="categoryFilter === 'Expenses'" (click)="setCategoryFilter('Expenses')" matButton="filled">
        <mat-icon class="pill-icon">receipt_long</mat-icon> Expenses
      </button>
      <button class="filter-pill amber-pill" [class.active]="categoryFilter === 'Inventory'" (click)="setCategoryFilter('Inventory')" matButton="filled">
        <mat-icon class="pill-icon">inventory_2</mat-icon> Inventory
      </button>
      <button class="filter-pill indigo-pill" [class.active]="categoryFilter === 'Payroll'" (click)="setCategoryFilter('Payroll')" matButton="filled">
        <mat-icon class="pill-icon">groups</mat-icon> Payroll
      </button>
      @if ((report?.categorySummary?.storeSalesTotal || 0) > 0 || categoryFilter === 'StoreSales') {
        <button class="filter-pill" [class.active]="categoryFilter === 'StoreSales'" (click)="setCategoryFilter('StoreSales')" matButton="filled">
          <mat-icon class="pill-icon">shopping_bag</mat-icon> Store Sales
        </button>
      }
    </div>

    <div class="type-filter-group">
      <span class="strip-label">Voucher:</span>
      <button class="filter-pill" [class.active]="voucherTypeFilter === 'All'" (click)="setVoucherFilter('All')" matButton="filled">All ({{ report?.totalTransactions || 0 }})</button>
      <button class="filter-pill green-pill" [class.active]="voucherTypeFilter === 'Receipt'" (click)="setVoucherFilter('Receipt')" matButton="filled">
        <mat-icon class="pill-icon">south_west</mat-icon> Receipts ({{ report?.receiptCount || 0 }})
      </button>
      <button class="filter-pill red-pill" [class.active]="voucherTypeFilter === 'Payment'" (click)="setVoucherFilter('Payment')" matButton="filled">
        <mat-icon class="pill-icon">north_east</mat-icon> Payments ({{ report?.paymentCount || 0 }})
      </button>
    </div>

    <div class="mode-filter-group">
      <span class="strip-label">Mode:</span>
      <button class="mode-pill" [class.active]="paymentModeFilter === 'All'" (click)="setModeFilter('All')" matButton="filled">All</button>
      <button class="mode-pill" [class.active]="paymentModeFilter === 'Cash'" (click)="setModeFilter('Cash')" matButton="filled">Cash Only</button>
      <button class="mode-pill" [class.active]="paymentModeFilter === 'Online'" (click)="setModeFilter('Online')" matButton="filled">UPI / Bank Only</button>
    </div>

    <!-- Search Box -->
    <div class="search-input-box">
      <mat-icon>search</mat-icon>
      <input type="text" formControlName="searchTerm" placeholder="Filter by voucher, student, payee, head...">
      @if (searchTerm) {
        <mat-icon class="clear-icon" (click)="clearSearch()">close</mat-icon>
      }
    </div>
  </div>

  <!-- Summary KPI Cards -->
  @if (report) {
    <div class="kpi-grid no-print">
      <!-- Opening Balance Card -->
      <div class="kpi-card opening-card">
        <div class="kpi-icon-wrap opening-icon">
          <mat-icon>account_balance</mat-icon>
        </div>
        <div class="kpi-body">
          <span class="kpi-title">Opening Balance (प्रारंभिक शेष)</span>
          <span class="kpi-value">₹{{ report.openingBalance | number:'1.2-2' }}</span>
          <span class="kpi-sub">Liquid Cash &amp; Bank float at period start</span>
        </div>
      </div>
      <!-- Total Inflow (Receipts) Card -->
      <div class="kpi-card inflow-card">
        <div class="kpi-icon-wrap inflow-icon">
          <mat-icon>arrow_downward</mat-icon>
        </div>
        <div class="kpi-body">
          <span class="kpi-title">Total Receipts ({{ report.receiptCount }} रसीदें)</span>
          <span class="kpi-value text-green">+₹{{ report.totalInflow | number:'1.2-2' }}</span>
          <div class="kpi-split">
            <span class="split-tag">Cash: ₹{{ report.cashInflow | number:'1.2-2' }}</span>
            <span class="split-tag">Bank/UPI: ₹{{ report.bankInflow | number:'1.2-2' }}</span>
          </div>
        </div>
      </div>
      <!-- Total Outflow (Payments) Card -->
      <div class="kpi-card outflow-card">
        <div class="kpi-icon-wrap outflow-icon">
          <mat-icon>arrow_upward</mat-icon>
        </div>
        <div class="kpi-body">
          <span class="kpi-title">Total Payments ({{ report.paymentCount }} वाउचर)</span>
          <span class="kpi-value text-rose">-₹{{ report.totalOutflow | number:'1.2-2' }}</span>
          <div class="kpi-split">
            <span class="split-tag">Cash: ₹{{ report.cashOutflow | number:'1.2-2' }}</span>
            <span class="split-tag">Bank/UPI: ₹{{ report.bankOutflow | number:'1.2-2' }}</span>
          </div>
        </div>
      </div>
      <!-- Closing Balance Card -->
      <div class="kpi-card closing-card">
        <div class="kpi-icon-wrap closing-icon">
          <mat-icon>savings</mat-icon>
        </div>
        <div class="kpi-body">
          <span class="kpi-title">Closing Balance (अंतिम रोकड़)</span>
          <span class="kpi-value text-blue">₹{{ report.closingBalance | number:'1.2-2' }}</span>
          <div class="kpi-split">
            <span class="net-tag" [class.surplus]="report.netDailyChange >= 0" [class.deficit]="report.netDailyChange < 0">
              Net Cash: ₹{{ (report.cashInflow - report.cashOutflow) | number:'1.2-2' }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Ek Nazar Mein: Owner Executive Category Pulse Strip -->
    @if (report.categorySummary; as cs) {
      <div class="category-pulse-grid no-print">
        <div
          class="pulse-card pulse-fees"
          [class.pulse-active]="categoryFilter === 'Fees'"
          (click)="toggleCategoryCard('Fees')"
          matTooltip="Click to filter Fee Collection receipts">
          <div class="pulse-head">
            <span class="pulse-label"><mat-icon>school</mat-icon> Fee Collection (फीस वसूली)</span>
            <span class="pulse-badge green">{{ cs.feeReceiptCount }} Receipts</span>
          </div>
          <div class="pulse-amount text-green">+₹{{ cs.feeCollectionTotal | number:'1.2-2' }}</div>
          <div class="pulse-meta">
            <span>Cash: ₹{{ cs.feeCashTotal | number:'1.0-0' }}</span>
            <span>UPI/Bank: ₹{{ cs.feeBankTotal | number:'1.0-0' }}</span>
          </div>
        </div>

        <div
          class="pulse-card pulse-expenses"
          [class.pulse-active]="categoryFilter === 'Expenses'"
          (click)="toggleCategoryCard('Expenses')"
          matTooltip="Click to filter School Operating Expenses">
          <div class="pulse-head">
            <span class="pulse-label"><mat-icon>receipt_long</mat-icon> School Expenses (खर्च वाउचर)</span>
            <span class="pulse-badge rose">{{ cs.expenseCount }} Vouchers</span>
          </div>
          <div class="pulse-amount text-rose">-₹{{ cs.expenseTotal | number:'1.2-2' }}</div>
          <div class="pulse-meta">
            <span>Cash: ₹{{ cs.expenseCashTotal | number:'1.0-0' }}</span>
            <span>UPI/Bank: ₹{{ cs.expenseBankTotal | number:'1.0-0' }}</span>
          </div>
        </div>

        <div
          class="pulse-card pulse-inventory"
          [class.pulse-active]="categoryFilter === 'Inventory'"
          (click)="toggleCategoryCard('Inventory')"
          matTooltip="Click to inspect Inventory Inwards, Items Ordered & Supplier Payments">
          <div class="pulse-head">
            <span class="pulse-label"><mat-icon>inventory_2</mat-icon> Inventory &amp; Supplier</span>
            <span class="pulse-badge amber">{{ cs.inventoryBillCount }} Bills • {{ cs.inventoryTotalUnits | number:'1.0-2' }} Units</span>
          </div>
          <div class="pulse-amount text-amber">₹{{ cs.inventoryPurchaseTotal | number:'1.2-2' }}</div>
          <div class="pulse-meta">
            <span>Paid Out: ₹{{ cs.inventoryPaidToday | number:'1.0-0' }}</span>
            <span>Credit Due: ₹{{ cs.inventoryCreditToday | number:'1.0-0' }}</span>
          </div>
        </div>

        <div
          class="pulse-card pulse-payroll"
          [class.pulse-active]="categoryFilter === 'Payroll'"
          (click)="toggleCategoryCard('Payroll')"
          matTooltip="Click to filter Staff Salary & Advance Payments">
          <div class="pulse-head">
            <span class="pulse-label"><mat-icon>groups</mat-icon> Payroll &amp; Advances</span>
            <span class="pulse-badge indigo">{{ cs.payrollCount }} Entries</span>
          </div>
          <div class="pulse-amount text-indigo">-₹{{ cs.payrollTotal | number:'1.2-2' }}</div>
          <div class="pulse-meta">
            <span>Salaries &amp; Staff Advances Disbursed</span>
          </div>
        </div>

        @if (cs.storeSalesTotal > 0 || cs.otherReceiptsTotal > 0) {
          <div
            class="pulse-card pulse-store"
            [class.pulse-active]="categoryFilter === 'StoreSales'"
            (click)="toggleCategoryCard('StoreSales')"
            matTooltip="Click to filter Store Kit Sales & Library Receipts">
            <div class="pulse-head">
              <span class="pulse-label"><mat-icon>shopping_bag</mat-icon> Store Sales &amp; Misc</span>
              <span class="pulse-badge teal">{{ cs.storeSalesCount }} Sales</span>
            </div>
            <div class="pulse-amount text-teal">+₹{{ (cs.storeSalesTotal + cs.otherReceiptsTotal) | number:'1.2-2' }}</div>
            <div class="pulse-meta">
              <span>Kits/Books: ₹{{ cs.storeSalesTotal | number:'1.0-0' }}</span>
              @if (cs.otherReceiptsTotal > 0) {
                <span>Other: ₹{{ cs.otherReceiptsTotal | number:'1.0-0' }}</span>
              }
            </div>
          </div>
        }
      </div>
    }

    <!-- View Mode Tabs: Register | Day-Wise Category Matrix | Voucher & Cash Milaan -->
    <div class="view-tabs-bar no-print">
      <button type="button" class="view-tab-btn" [class.active]="activeTab === 'register'" (click)="activeTab = 'register'">
        <mat-icon>view_list</mat-icon>
        <span>Chronological Register ({{ report.totalCount !== undefined ? report.totalCount : filteredTransactions.length }})</span>
      </button>
      <button type="button" class="view-tab-btn" [class.active]="activeTab === 'daily'" (click)="activeTab = 'daily'">
        <mat-icon>calendar_view_day</mat-icon>
        <span>Day-Wise Category Matrix ({{ report.dailySummaries?.length || 0 }})</span>
      </button>
      <button type="button" class="view-tab-btn" [class.active]="activeTab === 'milaan'" (click)="activeTab = 'milaan'">
        <mat-icon>fact_check</mat-icon>
        <span>Voucher &amp; Cash Milaan ({{ report.operatorSummaries?.length || 0 }})</span>
      </button>
    </div>
  }

  <!-- Day Book Register Table Card -->
  @if (report && activeTab === 'register') {
    <div class="content-card no-print">
      <div class="card-header-row">
        <div class="card-title-wrap">
          <mat-icon class="title-icon">view_list</mat-icon>
          <span class="card-title">Chronological Day Book Register</span>
          <span class="count-badge">{{ report.totalCount !== undefined ? report.totalCount : filteredTransactions.length }} Entries</span>
        </div>
        <div class="table-legend">
          <span class="legend-item"><span class="legend-bullet receipt"></span> Receipt (Credit / Inflow)</span>
          <span class="legend-item"><span class="legend-bullet payment"></span> Payment (Debit / Outflow)</span>
        </div>
      </div>
      <div class="table-container-relative">
        <!-- Single Loading Overlay -->
        @if (loading) {
          <div class="grid-loading-overlay">
            <div class="loader-content">
              <mat-spinner diameter="42" strokeWidth="3.5"></mat-spinner>
              <span class="loader-text">Loading Day Book records...</span>
            </div>
          </div>
        }
        <!-- Transactions Table -->
        @if (filteredTransactions.length > 0) {
          <div class="table-responsive">
            <table class="daybook-table" matSort [matSortActive]="sortBy" [matSortDirection]="sortDescending ? 'desc' : 'asc'" (matSortChange)="onSortChange($event)">
              <thead>
                <tr>
                  <th class="col-index">#</th>
                  <th class="col-expand"></th>
                  <th class="col-time" mat-sort-header="timestamp">Date &amp; Time (IST)</th>
                  <th class="col-voucher" mat-sort-header="voucherNumber">Voucher No</th>
                  <th class="col-type text-center" mat-sort-header="voucherType">Type</th>
                  <th class="col-account" mat-sort-header="accountHead">Account Head</th>
                  <th class="col-particulars" mat-sort-header="particulars">Particulars &amp; Beneficiary</th>
                  <th class="col-mode" mat-sort-header="paymentMode">Payment Mode</th>
                  <th class="col-debit text-right" mat-sort-header="debitAmount">Debit / Outflow (₹)</th>
                  <th class="col-credit text-right" mat-sort-header="creditAmount">Credit / Inflow (₹)</th>
                  <th class="col-balance text-right" mat-sort-header="runningBalance">Running Balance (₹)</th>
                </tr>
              </thead>
              <tbody>
                <!-- Day Opening Row (shown on page 1 when no search is active) -->
                @if (pageIndex === 0 && !searchTerm.trim() && voucherTypeFilter === 'All' && categoryFilter === 'All') {
                  <tr class="day-opening-row">
                    <td colspan="10">
                      <div class="opening-label-wrap">
                        <mat-icon class="op-icon">history</mat-icon>
                        <strong>DAY OPENING BALANCE (प्रारंभिक शेष)</strong>
                        <span class="op-sub">as of {{ selectedDate | date:'fullDate' }} 00:00 AM IST</span>
                      </div>
                    </td>
                    <td class="text-right opening-amount">
                      <strong>₹{{ report.openingBalance | number:'1.2-2' }}</strong>
                    </td>
                  </tr>
                }
                <!-- Dynamic Transactions -->
                @for (t of filteredTransactions; track t.id + t.voucherNumber; let i = $index) {
                  <tr class="tx-row"
                      [class.receipt-row]="t.voucherType === 'Receipt'"
                      [class.payment-row]="t.voucherType === 'Payment'"
                      [class.purchase-row]="t.voucherType === 'Purchase' || t.isNonCash"
                      [class.clickable-row]="(t.lineItems?.length || 0) > 0"
                      (click)="t.lineItems?.length ? toggleTxExpand(t.id) : null">
                    <td class="col-index text-muted">{{ (pageIndex * pageSize) + i + 1 }}</td>
                    <td class="col-expand text-center">
                      @if ((t.lineItems?.length || 0) > 0) {
                        <button type="button" mat-icon-button class="expand-mini-btn" (click)="$event.stopPropagation(); toggleTxExpand(t.id)" matTooltip="Expand / Collapse items breakdown">
                          <mat-icon>{{ isTxExpanded(t.id) ? 'expand_less' : 'chevron_right' }}</mat-icon>
                        </button>
                      }
                    </td>
                    <td class="col-time">
                      <div class="dt-cell-stack">
                        <span class="date-text" [appIstDatetime]="t.timestamp" format="date"></span>
                        <span class="time-text" [appIstDatetime]="t.timestamp" format="timeSec"></span>
                      </div>
                    </td>
                    <td class="col-voucher">
                      <span class="voucher-tag" (click)="$event.stopPropagation(); copyVoucher(t.voucherNumber)" matTooltip="Click to copy voucher number">
                        <span class="v-num">{{ t.voucherNumber }}</span>
                        <mat-icon class="copy-icon">content_copy</mat-icon>
                      </span>
                    </td>
                    <td class="col-type text-center">
                      <span class="badge-pill"
                            [class.badge-receipt]="t.voucherType === 'Receipt'"
                            [class.badge-payment]="t.voucherType === 'Payment'"
                            [class.badge-purchase]="t.voucherType === 'Purchase' || t.isNonCash">
                        {{ t.voucherType === 'Purchase' ? 'GRN / Bill' : t.voucherType }}
                      </span>
                    </td>
                    <td class="col-account">
                      <div class="head-title">{{ t.accountHead }}</div>
                      <div class="head-tags-row">
                        @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
                          <span class="scope-tag" [class.school-tag]="t.division === 'School'" [class.coaching-tag]="t.division === 'Coaching'" [class.integrated-tag]="t.division === 'Integrated'">
                            {{ t.division }}
                          </span>
                        }
                        @if (t.totalUnits) {
                          <span class="unit-pill">{{ t.itemCount }} Items • {{ t.totalUnits | number:'1.0-2' }} Units</span>
                        }
                      </div>
                    </td>
                    <td class="col-particulars">
                      <div class="particulars-text">{{ t.particulars }}</div>
                      @if (t.remarks) {
                        <div class="remarks-sub">{{ t.remarks }}</div>
                      }
                    </td>
                    <td class="col-mode">
                      <div class="mode-pill-box">
                        <mat-icon class="mode-icon">{{ getModeIcon(t.paymentMode) }}</mat-icon>
                        <span>{{ t.paymentMode }}</span>
                      </div>
                      @if (t.referenceNumber) {
                        <div class="ref-sub">Ref: {{ t.referenceNumber }}</div>
                      }
                    </td>
                    <td class="col-debit text-right">
                      @if (t.isNonCash && (t.memoAmount || 0) > 0) {
                        <span class="memo-bill-val" matTooltip="Credit / Non-cash bill — Cash balance unaffected">
                          Bill: ₹{{ t.memoAmount | number:'1.2-2' }}
                        </span>
                        <div class="ref-sub">Non-Cash GRN</div>
                      } @else if (t.debitAmount > 0) {
                        <span class="debit-val">₹{{ t.debitAmount | number:'1.2-2' }}</span>
                      } @else {
                        <span class="text-muted">-</span>
                      }
                    </td>
                    <td class="col-credit text-right">
                      @if (t.creditAmount > 0) {
                        <span class="credit-val">₹{{ t.creditAmount | number:'1.2-2' }}</span>
                      }
                      @if (t.creditAmount === 0) {
                        <span class="text-muted">-</span>
                      }
                    </td>
                    <td class="col-balance text-right">
                      <strong class="balance-val">₹{{ t.runningBalance | number:'1.2-2' }}</strong>
                    </td>
                  </tr>
                  <!-- Expandable Item / Monthly Breakdown Drawer -->
                  @if (isTxExpanded(t.id) && (t.lineItems?.length || 0) > 0) {
                    <tr class="expanded-detail-row">
                      <td colspan="11">
                        <div class="detail-drawer">
                          <div class="detail-drawer-head">
                            <mat-icon>list_alt</mat-icon>
                            <strong>Itemized Breakdown — {{ t.voucherNumber }} ({{ t.accountHead }})</strong>
                            @if (t.totalUnits) {
                              <span class="count-badge">{{ t.itemCount }} Distinct Items • {{ t.totalUnits | number:'1.0-2' }} Total Qty</span>
                            }
                          </div>
                          <table class="mini-detail-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Item / Head</th>
                                <th>Code / Period / Details</th>
                                <th class="text-right">Qty</th>
                                <th class="text-right">Rate (₹)</th>
                                <th class="text-right">Amount (₹)</th>
                              </tr>
                            </thead>
                            <tbody>
                              @for (li of t.lineItems || []; track li; let idx = $index) {
                                <tr>
                                  <td>{{ idx + 1 }}</td>
                                  <td>
                                    <strong>{{ li.label }}</strong>
                                    @if (li.tag) {
                                      <span class="mini-tag">{{ li.tag }}</span>
                                    }
                                  </td>
                                  <td class="text-muted">{{ li.subLabel || '-' }}</td>
                                  <td class="text-right">
                                    @if (li.quantity != null) {
                                      {{ li.quantity | number:'1.0-2' }} {{ li.unit || '' }}
                                    } @else { - }
                                  </td>
                                  <td class="text-right">
                                    @if (li.unitPrice != null) {
                                      ₹{{ li.unitPrice | number:'1.2-2' }}
                                    } @else { - }
                                  </td>
                                  <td class="text-right"><strong>₹{{ li.amount | number:'1.2-2' }}</strong></td>
                                </tr>
                              }
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  }
                }
                <!-- Day Summary Total Row (shown on last page or single page) -->
                @if (isLastPage()) {
                  <tr class="day-closing-row">
                    <td colspan="8" class="text-right">
                      <strong>DAILY TOTALS &amp; CLOSING BALANCE (दैनिक सारांश):</strong>
                    </td>
                    <td class="text-right total-debit">
                      <strong>-₹{{ report.totalOutflow | number:'1.2-2' }}</strong>
                    </td>
                    <td class="text-right total-credit">
                      <strong>+₹{{ report.totalInflow | number:'1.2-2' }}</strong>
                    </td>
                    <td class="text-right grand-closing">
                      <strong>₹{{ report.closingBalance | number:'1.2-2' }}</strong>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty-state">
            <mat-icon class="empty-icon">event_busy</mat-icon>
            <h3>No Transactions Found For This Date</h3>
            <p>No fee receipts, expense vouchers, or payroll entries were recorded on {{ selectedDate | date:'mediumDate' }}.</p>
            <div class="empty-actions">
              <button color="primary" (click)="setPreset('today')" matButton="filled">
                <mat-icon>today</mat-icon> Go to Today
              </button>
              <button (click)="setPreset('yesterday')" matButton="filled">
                <mat-icon>history</mat-icon> View Yesterday
              </button>
            </div>
          </div>
        }
        <!-- Server-Side Pagination Bar -->
        @if ((report.totalCount || 0) > 0) {
          <mat-paginator
            [length]="report.totalCount || 0"
            [pageSize]="pageSize"
            [pageIndex]="pageIndex"
            [pageSizeOptions]="pageSizeOptions"
            (page)="onPageChange($event)"
            showFirstLastButtons
            aria-label="Select page of Day Book transactions"
            class="custom-table-paginator no-print">
          </mat-paginator>
        }
      </div>
      <!-- Empty State -->
    </div>
  }

  <!-- TAB 2: Day-Wise Category Matrix (Per-Day Fees, Expenses & Inventory Ordered + Paid) -->
  @if (report && activeTab === 'daily') {
    <div class="content-card no-print">
      <div class="card-header-row">
        <div class="card-title-wrap">
          <mat-icon class="title-icon">calendar_view_day</mat-icon>
          <span class="card-title">Day-Wise Category Matrix (तारीख-वार फीस, खर्च व इन्वेंटरी हिसाब)</span>
          <span class="count-badge">{{ report.dailySummaries?.length || 0 }} Days</span>
        </div>
        <span class="summary-hint">Click any date row to expand ordered inventory items or jump to register</span>
      </div>

      @if ((report.dailySummaries?.length || 0) > 0) {
        <div class="table-responsive">
          <table class="daybook-table daily-summary-table">
            <thead>
              <tr>
                <th style="width: 34px;"></th>
                <th>Date (IST)</th>
                <th class="text-right">Fee Collection (₹)</th>
                <th class="text-right">Store / Other In (₹)</th>
                <th class="text-right">Expenses (₹)</th>
                <th class="text-center">Inventory Ordered (Bills &amp; Qty)</th>
                <th class="text-right">Supplier Paid (₹)</th>
                <th class="text-right">Payroll (₹)</th>
                <th class="text-right">Net Cash (₹)</th>
                <th class="text-right">Net Total (₹)</th>
                <th class="text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              @for (d of report.dailySummaries || []; track d.date) {
                <tr class="tx-row clickable-row" (click)="toggleDayExpand(d.date)">
                  <td class="text-center">
                    <button type="button" mat-icon-button class="expand-mini-btn" (click)="$event.stopPropagation(); toggleDayExpand(d.date)">
                      <mat-icon>{{ isDayExpanded(d.date) ? 'expand_less' : 'chevron_right' }}</mat-icon>
                    </button>
                  </td>
                  <td>
                    <strong>{{ d.date | date:'dd MMM yyyy (EEE)' }}</strong>
                    <div class="ref-sub">{{ d.receiptCount }} Receipts • {{ d.paymentCount }} Payments</div>
                  </td>
                  <td class="text-right text-green">
                    <strong>+₹{{ (d.feeInflow || 0) | number:'1.2-2' }}</strong>
                    @if ((d.feeCount || 0) > 0) {
                      <div class="ref-sub">{{ d.feeCount }} Rec</div>
                    }
                  </td>
                  <td class="text-right">
                    ₹{{ (d.otherInflow || 0) | number:'1.2-2' }}
                  </td>
                  <td class="text-right text-rose">
                    <strong>-₹{{ (d.expenseOutflow || 0) | number:'1.2-2' }}</strong>
                    @if ((d.expenseCount || 0) > 0) {
                      <div class="ref-sub">{{ d.expenseCount }} Vouchers</div>
                    }
                  </td>
                  <td class="text-center">
                    @if ((d.inventoryBillCount || 0) > 0) {
                      <span class="badge-pill badge-purchase">
                        {{ d.inventoryBillCount }} Bills • {{ (d.inventoryTotalUnits || 0) | number:'1.0-2' }} Units
                      </span>
                      <div class="ref-sub">Bill Total: ₹{{ (d.inventoryPurchaseTotal || 0) | number:'1.2-2' }}</div>
                    } @else {
                      <span class="text-muted">-</span>
                    }
                  </td>
                  <td class="text-right text-rose">
                    @if ((d.inventoryPaidOutflow || 0) > 0) {
                      -₹{{ d.inventoryPaidOutflow | number:'1.2-2' }}
                    } @else {
                      <span class="text-muted">-</span>
                    }
                  </td>
                  <td class="text-right text-rose">
                    @if ((d.payrollOutflow || 0) > 0) {
                      -₹{{ d.payrollOutflow | number:'1.2-2' }}
                    } @else {
                      <span class="text-muted">-</span>
                    }
                  </td>
                  <td class="text-right"><strong>₹{{ d.netCash | number:'1.2-2' }}</strong></td>
                  <td class="text-right text-blue"><strong>₹{{ d.netTotal | number:'1.2-2' }}</strong></td>
                  <td class="text-center">
                    <button type="button" color="primary" matButton="filled" class="mini-open-btn" (click)="$event.stopPropagation(); jumpToDay(d.date)">
                      <mat-icon>open_in_new</mat-icon> View
                    </button>
                  </td>
                </tr>
                @if (isDayExpanded(d.date)) {
                  <tr class="expanded-detail-row">
                    <td colspan="11">
                      <div class="detail-drawer">
                        <div class="day-drawer-top">
                          <span><strong>Cash In:</strong> ₹{{ d.cashInflow | number:'1.2-2' }}</span>
                          <span><strong>UPI/Bank In:</strong> ₹{{ d.bankInflow | number:'1.2-2' }}</span>
                          <span><strong>Cash Out:</strong> ₹{{ d.cashOutflow | number:'1.2-2' }}</span>
                          <span><strong>UPI/Bank Out:</strong> ₹{{ d.bankOutflow | number:'1.2-2' }}</span>
                        </div>
                        @if ((d.inventoryItemsSummary?.length || 0) > 0) {
                          <div class="detail-drawer-head" style="margin-top: 8px;">
                            <mat-icon>inventory_2</mat-icon>
                            <strong>Items Ordered from Suppliers on {{ d.date | date:'dd MMM yyyy' }}</strong>
                            <span class="count-badge">{{ d.inventoryItemsSummary?.length }} Items • {{ d.inventoryTotalUnits | number:'1.0-2' }} Total Qty</span>
                          </div>
                          <table class="mini-detail-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Item Name</th>
                                <th>Supplier &amp; Status</th>
                                <th class="text-right">Quantity</th>
                                <th class="text-right">Avg Rate (₹)</th>
                                <th class="text-right">Amount (₹)</th>
                              </tr>
                            </thead>
                            <tbody>
                              @for (it of d.inventoryItemsSummary || []; track it; let idx = $index) {
                                <tr>
                                  <td>{{ idx + 1 }}</td>
                                  <td><strong>{{ it.label }}</strong></td>
                                  <td>{{ it.subLabel }}</td>
                                  <td class="text-right">{{ it.quantity | number:'1.0-2' }} {{ it.unit }}</td>
                                  <td class="text-right">₹{{ it.unitPrice | number:'1.2-2' }}</td>
                                  <td class="text-right"><strong>₹{{ it.amount | number:'1.2-2' }}</strong></td>
                                </tr>
                              }
                            </tbody>
                          </table>
                        } @else {
                          <div class="remarks-sub" style="margin-top: 6px;">No supplier inventory items ordered on this date.</div>
                        }
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
            <tfoot>
              <tr class="summary-grand-row">
                <td colspan="2"><strong>PERIOD TOTAL</strong></td>
                <td class="text-right text-green"><strong>+₹{{ (report.categorySummary?.feeCollectionTotal ?? report.totalInflow) | number:'1.2-2' }}</strong></td>
                <td class="text-right"><strong>+₹{{ ((report.categorySummary?.storeSalesTotal || 0) + (report.categorySummary?.otherReceiptsTotal || 0)) | number:'1.2-2' }}</strong></td>
                <td class="text-right text-rose"><strong>-₹{{ (report.categorySummary?.expenseTotal || 0) | number:'1.2-2' }}</strong></td>
                <td class="text-center">
                  <strong>{{ report.categorySummary?.inventoryBillCount || 0 }} Bills • {{ (report.categorySummary?.inventoryTotalUnits || 0) | number:'1.0-2' }} Units (₹{{ (report.categorySummary?.inventoryPurchaseTotal || 0) | number:'1.2-2' }})</strong>
                </td>
                <td class="text-right text-rose"><strong>-₹{{ (report.categorySummary?.inventoryPaidToday || 0) | number:'1.2-2' }}</strong></td>
                <td class="text-right text-rose"><strong>-₹{{ (report.categorySummary?.payrollTotal || 0) | number:'1.2-2' }}</strong></td>
                <td class="text-right"><strong>₹{{ (report.cashInflow - report.cashOutflow) | number:'1.2-2' }}</strong></td>
                <td class="text-right text-blue"><strong>₹{{ report.netDailyChange | number:'1.2-2' }}</strong></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } @else {
        <div class="empty-state">
          <div class="empty-icon-circle"><mat-icon>calendar_today</mat-icon></div>
          <h3>No Daily Summary Available</h3>
          <p>No receipts or vouchers were found for the selected date range.</p>
        </div>
      }
    </div>
  }

  <!-- TAB 3: Voucher, Cash & Online/UPI Milaan (Operator Handover + Physical Cash + Bank/UPI Reconciliation) -->
  @if (report && activeTab === 'milaan') {
    <div class="milaan-grid no-print">
      <!-- Left Stack: Operator Milaan + Online/UPI Reference Audit -->
      <div class="milaan-stack">
        <!-- Operator / Cashier-Wise Voucher Milaan -->
        <div class="content-card">
          <div class="card-header-row">
            <div class="card-title-wrap">
              <mat-icon class="title-icon">badge</mat-icon>
              <span class="card-title">Staff / Operator Voucher Milaan</span>
              <span class="count-badge">{{ report.operatorSummaries?.length || 0 }} Counters</span>
            </div>
          </div>
          @if ((report.operatorSummaries?.length || 0) > 0) {
            <div class="table-responsive">
              <table class="daybook-table">
                <thead>
                  <tr>
                    <th>Operator / Counter</th>
                    <th class="text-center">Rec</th>
                    <th class="text-center">Pay</th>
                    <th class="text-right">Cash In (₹)</th>
                    <th class="text-right">Cash Out (₹)</th>
                    <th class="text-right">Net Cash Handover (₹)</th>
                    <th class="text-right">Bank/UPI In (₹)</th>
                    <th class="text-right">Bank/UPI Out (₹)</th>
                    <th class="text-right">Net Bank (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  @for (op of report.operatorSummaries || []; track op.operatorName) {
                    <tr class="tx-row">
                      <td><strong>{{ op.operatorName }}</strong></td>
                      <td class="text-center"><span class="badge-pill badge-receipt">{{ op.receiptCount }}</span></td>
                      <td class="text-center"><span class="badge-pill badge-payment">{{ op.paymentCount }}</span></td>
                      <td class="text-right text-green">₹{{ op.cashInflow | number:'1.2-2' }}</td>
                      <td class="text-right text-rose">-₹{{ op.cashOutflow | number:'1.2-2' }}</td>
                      <td class="text-right text-blue"><strong>₹{{ op.netCashHandover | number:'1.2-2' }}</strong></td>
                      <td class="text-right text-green">₹{{ op.bankInflow | number:'1.2-2' }}</td>
                      <td class="text-right text-rose">-₹{{ op.bankOutflow | number:'1.2-2' }}</td>
                      <td class="text-right text-indigo"><strong>₹{{ (op.bankInflow - op.bankOutflow) | number:'1.2-2' }}</strong></td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="summary-grand-row">
                    <td><strong>TOTAL</strong></td>
                    <td class="text-center"><strong>{{ report.receiptCount }}</strong></td>
                    <td class="text-center"><strong>{{ report.paymentCount }}</strong></td>
                    <td class="text-right text-green"><strong>₹{{ report.cashInflow | number:'1.2-2' }}</strong></td>
                    <td class="text-right text-rose"><strong>-₹{{ report.cashOutflow | number:'1.2-2' }}</strong></td>
                    <td class="text-right text-blue"><strong>₹{{ systemNetCash | number:'1.2-2' }}</strong></td>
                    <td class="text-right text-green"><strong>₹{{ report.bankInflow | number:'1.2-2' }}</strong></td>
                    <td class="text-right text-rose"><strong>-₹{{ report.bankOutflow | number:'1.2-2' }}</strong></td>
                    <td class="text-right text-indigo"><strong>₹{{ systemNetBank | number:'1.2-2' }}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          } @else {
            <div class="empty-state">
              <div class="empty-icon-circle"><mat-icon>person_search</mat-icon></div>
              <h3>No Operator Activity</h3>
              <p>No receipts or payment vouchers recorded in this period.</p>
            </div>
          }
        </div>

        <!-- Online / UPI / Bank Reference Audit List (UTR / Bank Passbook Matching) -->
        <div class="content-card">
          <div class="card-header-row">
            <div class="card-title-wrap">
              <mat-icon class="title-icon">qr_code_2</mat-icon>
              <span class="card-title">Online / UPI / Bank Reference Audit (बैंक स्टेटमेंट मिलान)</span>
              <span class="count-badge">{{ onlineTransactions.length }} Entries</span>
            </div>
            <span class="summary-hint">Match Ref/UTR against Bank / Paytm / GPay statement</span>
          </div>
          @if (onlineTransactions.length > 0) {
            <div class="table-responsive">
              <table class="daybook-table">
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Voucher No</th>
                    <th>Particulars &amp; Operator</th>
                    <th>Mode &amp; Ref/UTR</th>
                    <th class="text-right">Bank Credit (+₹)</th>
                    <th class="text-right">Bank Debit (-₹)</th>
                  </tr>
                </thead>
                <tbody>
                  @for (ot of onlineTransactions; track ot.id + ot.voucherNumber) {
                    <tr class="tx-row">
                      <td class="col-time">
                        <div class="dt-cell-stack">
                          <span class="date-text" [appIstDatetime]="ot.timestamp" format="date"></span>
                          <span class="time-text" [appIstDatetime]="ot.timestamp" format="time"></span>
                        </div>
                      </td>
                      <td>
                        <span class="voucher-tag" (click)="copyVoucher(ot.voucherNumber)" matTooltip="Click to copy voucher no">
                          <span class="v-num">{{ ot.voucherNumber }}</span>
                          <mat-icon class="copy-icon">content_copy</mat-icon>
                        </span>
                      </td>
                      <td>
                        <div class="head-title">{{ ot.accountHead }}</div>
                        <div class="remarks-sub">{{ ot.particulars }}</div>
                      </td>
                      <td>
                        <div class="mode-pill-box">
                          <mat-icon class="mode-icon">{{ getModeIcon(ot.paymentMode) }}</mat-icon>
                          <span>{{ ot.paymentMode }}</span>
                        </div>
                        @if (ot.referenceNumber) {
                          <div class="ref-sub">UTR/Ref: {{ ot.referenceNumber }}</div>
                        }
                      </td>
                      <td class="text-right">
                        @if (ot.creditAmount > 0) {
                          <span class="credit-val">+₹{{ ot.creditAmount | number:'1.2-2' }}</span>
                        } @else { <span class="text-muted">-</span> }
                      </td>
                      <td class="text-right">
                        @if (ot.debitAmount > 0) {
                          <span class="debit-val">-₹{{ ot.debitAmount | number:'1.2-2' }}</span>
                        } @else { <span class="text-muted">-</span> }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty-state">
              <div class="empty-icon-circle"><mat-icon>account_balance</mat-icon></div>
              <h3>No Online / Bank Entries</h3>
              <p>All entries in this view were in Cash (no UPI/Bank transactions found).</p>
            </div>
          }
        </div>
      </div>

      <!-- Right Stack: Physical Cash Milaan + Online / Bank & UPI Milaan -->
      <div class="milaan-stack">
        <!-- Physical Cash Denomination Counter (गल्ला मिलान कैलकुलेटर) -->
        <div class="content-card cash-counter-card" [formGroup]="denominationForm">
          <div class="card-header-row">
            <div class="card-title-wrap">
              <mat-icon class="title-icon">calculate</mat-icon>
              <span class="card-title">Physical Cash Milaan (गल्ला मिलान)</span>
            </div>
            <button type="button" mat-stroked-button (click)="resetDenominationCounter()">
              <mat-icon>restart_alt</mat-icon> Reset
            </button>
          </div>

          <div class="denomination-body">
            <div class="denom-rows">
              @for (d of denominations; track d.control) {
                <div class="denom-row">
                  <span class="denom-label">{{ d.label }}</span>
                  <span class="denom-x">&times;</span>
                  <input type="number" min="0" [formControlName]="d.control" class="denom-input" placeholder="0">
                  <span class="denom-eq">=</span>
                  <span class="denom-subtotal">₹{{ getDenomSubtotal(d.control, d.value) | number:'1.0-0' }}</span>
                </div>
              }
              <div class="denom-row">
                <span class="denom-label">Coins / Loose (₹)</span>
                <span class="denom-x">+</span>
                <input type="number" min="0" formControlName="coins" class="denom-input" placeholder="0">
                <span class="denom-eq">=</span>
                <span class="denom-subtotal">₹{{ (denominationForm.controls.coins.value || 0) | number:'1.0-0' }}</span>
              </div>
            </div>

            <div class="milaan-reconcile-box">
              <div class="reconcile-line">
                <span>System Net Cash (Cash In - Cash Out):</span>
                <strong>₹{{ systemNetCash | number:'1.2-2' }}</strong>
              </div>
              <div class="reconcile-line">
                <span>Physical Cash Counted (गल्ला कुल):</span>
                <strong>₹{{ physicalCashTotal | number:'1.2-2' }}</strong>
              </div>
              <div class="reconcile-status" [class.matched]="cashVariance === 0" [class.mismatch]="cashVariance !== 0">
                @if (cashVariance === 0) {
                  <mat-icon>verified</mat-icon>
                  <span>Cash Matched Perfectly (मिलान 100% सही है)</span>
                } @else if (cashVariance > 0) {
                  <mat-icon>trending_up</mat-icon>
                  <span>Excess Cash: +₹{{ cashVariance | number:'1.2-2' }}</span>
                } @else {
                  <mat-icon>warning_amber</mat-icon>
                  <span>Short Cash: -₹{{ (-cashVariance) | number:'1.2-2' }}</span>
                }
              </div>
            </div>
          </div>
        </div>

        <!-- Online / Bank & UPI Milaan Card (बैंक / UPI मिलान) -->
        <div class="content-card bank-reconcile-card" [formGroup]="bankReconcileForm">
          <div class="card-header-row">
            <div class="card-title-wrap">
              <mat-icon class="title-icon">account_balance</mat-icon>
              <span class="card-title">Online / Bank &amp; UPI Milaan (ऑनलाइन मिलान)</span>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" color="primary" matButton="filled" class="mini-open-btn" (click)="syncBankStatementWithSystem()" matTooltip="Auto-fill from system Bank/UPI totals">
                <mat-icon>sync</mat-icon> Match System
              </button>
              <button type="button" mat-stroked-button (click)="resetBankReconcile()">
                <mat-icon>restart_alt</mat-icon> Reset
              </button>
            </div>
          </div>

          <div class="denomination-body">
            <div class="bank-system-summary">
              <div class="bs-cell">
                <span class="bs-lbl">System UPI/Bank In (Receipts)</span>
                <strong class="text-green">+₹{{ report.bankInflow | number:'1.2-2' }}</strong>
              </div>
              <div class="bs-cell">
                <span class="bs-lbl">System UPI/Bank Out (Payments)</span>
                <strong class="text-rose">-₹{{ report.bankOutflow | number:'1.2-2' }}</strong>
              </div>
            </div>

            <div class="denom-rows">
              <div class="bank-input-row">
                <span class="denom-label">Bank / Merchant App Credits Received (बैंक में जमा ₹):</span>
                <input type="number" min="0" step="0.01" formControlName="bankAppCredits" class="denom-input" placeholder="0">
              </div>
              <div class="bank-input-row">
                <span class="denom-label">Bank / UPI App Debits Paid (बैंक से कटा ₹):</span>
                <input type="number" min="0" step="0.01" formControlName="bankAppDebits" class="denom-input" placeholder="0">
              </div>
            </div>

            <div class="milaan-reconcile-box">
              <div class="reconcile-line">
                <span>System Net Bank Change (In - Out):</span>
                <strong class="text-indigo">₹{{ systemNetBank | number:'1.2-2' }}</strong>
              </div>
              <div class="reconcile-line">
                <span>Bank / App Statement Net (Cr - Dr):</span>
                <strong>₹{{ bankAppNetTotal | number:'1.2-2' }}</strong>
              </div>
              @if (bankCreditVariance !== 0 || bankDebitVariance !== 0) {
                <div class="reconcile-sub-diffs">
                  @if (bankCreditVariance !== 0) {
                    <span>Receipt Diff: {{ bankCreditVariance > 0 ? '+' : '' }}₹{{ bankCreditVariance | number:'1.2-2' }}</span>
                  }
                  @if (bankDebitVariance !== 0) {
                    <span>Payment Diff: {{ bankDebitVariance > 0 ? '+' : '' }}₹{{ bankDebitVariance | number:'1.2-2' }}</span>
                  }
                </div>
              }
              <div class="reconcile-status" [class.matched]="bankNetVariance === 0 && bankCreditVariance === 0 && bankDebitVariance === 0" [class.mismatch]="bankNetVariance !== 0 || bankCreditVariance !== 0 || bankDebitVariance !== 0">
                @if (bankNetVariance === 0 && bankCreditVariance === 0 && bankDebitVariance === 0) {
                  <mat-icon>verified</mat-icon>
                  <span>Online / Bank Matched Perfectly (बैंक मिलान 100% सही है)</span>
                } @else {
                  <mat-icon>warning_amber</mat-icon>
                  <span>Bank / UPI Variance: {{ bankNetVariance > 0 ? '+' : '' }}₹{{ bankNetVariance | number:'1.2-2' }}</span>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  }

  <!-- Hidden Printable A4 Day Book Sheet -->
  <div id="printableDayBook" class="only-print">
    <app-print-brand-header
      reportTitle="OFFICIAL DAY BOOK &amp; EXECUTIVE SUMMARY (दैनिक रोजनामचा बही)"
      [subtitle]="getPrintSubtitle()"
      [branchId]="filterForm.get('branchId')?.value">
    </app-print-brand-header>

    <div class="print-kpi-strip">
      <div class="pk-item">
        <span class="pk-lbl">Opening Balance</span>
        <span class="pk-val">₹{{ (report?.openingBalance ?? 0) | number:'1.2-2' }}</span>
      </div>
      <div class="pk-item">
        <span class="pk-lbl">Total Receipts (Cr)</span>
        <span class="pk-val text-green">+₹{{ (report?.totalInflow ?? 0) | number:'1.2-2' }}</span>
      </div>
      <div class="pk-item">
        <span class="pk-lbl">Total Payments (Dr)</span>
        <span class="pk-val text-rose">-₹{{ (report?.totalOutflow ?? 0) | number:'1.2-2' }}</span>
      </div>
      <div class="pk-item">
        <span class="pk-lbl">Closing Day Balance</span>
        <span class="pk-val text-blue">₹{{ (report?.closingBalance ?? 0) | number:'1.2-2' }}</span>
      </div>
    </div>

    <!-- Print Section: Ek Nazar Mein Category Summary -->
    @if (report?.categorySummary; as pcs) {
      <div class="print-section-heading">CATEGORY-WISE EXECUTIVE SUMMARY (एक नज़र में सारांश)</div>
      <div class="print-category-grid">
        <div class="pc-box">
          <div class="pc-title">Fee Collection ({{ pcs.feeReceiptCount }} Receipts)</div>
          <div class="pc-val text-green">+₹{{ pcs.feeCollectionTotal | number:'1.2-2' }}</div>
          <div class="pc-sub">Cash: ₹{{ pcs.feeCashTotal | number:'1.0-0' }} | Bank/UPI: ₹{{ pcs.feeBankTotal | number:'1.0-0' }}</div>
        </div>
        <div class="pc-box">
          <div class="pc-title">School Expenses ({{ pcs.expenseCount }} Vouchers)</div>
          <div class="pc-val text-rose">-₹{{ pcs.expenseTotal | number:'1.2-2' }}</div>
          <div class="pc-sub">Cash: ₹{{ pcs.expenseCashTotal | number:'1.0-0' }} | Bank/UPI: ₹{{ pcs.expenseBankTotal | number:'1.0-0' }}</div>
        </div>
        <div class="pc-box">
          <div class="pc-title">Inventory Purchased ({{ pcs.inventoryBillCount }} Bills • {{ pcs.inventoryTotalUnits | number:'1.0-2' }} Units)</div>
          <div class="pc-val">₹{{ pcs.inventoryPurchaseTotal | number:'1.2-2' }}</div>
          <div class="pc-sub">Paid: ₹{{ pcs.inventoryPaidToday | number:'1.0-0' }} | Credit: ₹{{ pcs.inventoryCreditToday | number:'1.0-0' }}</div>
        </div>
        <div class="pc-box">
          <div class="pc-title">Payroll &amp; Advances ({{ pcs.payrollCount }})</div>
          <div class="pc-val text-rose">-₹{{ pcs.payrollTotal | number:'1.2-2' }}</div>
          <div class="pc-sub">Store Sales: +₹{{ pcs.storeSalesTotal | number:'1.0-0' }} ({{ pcs.storeSalesCount }})</div>
        </div>
      </div>
    }

    <!-- Print Section: Day-Wise Matrix Summary -->
    @if ((report?.dailySummaries?.length || 0) > 0) {
      <div class="print-section-heading">DAY-WISE SUMMARY (तारीख-वार फीस, खर्च व इन्वेंटरी)</div>
      <table class="print-table print-daily-table">
        <thead>
          <tr>
            <th>Date (IST)</th>
            <th class="text-right">Fees (₹)</th>
            <th class="text-right">Store/Other</th>
            <th class="text-right">Expenses (₹)</th>
            <th>Inventory Ordered (Qty &amp; Items)</th>
            <th class="text-right">Inv Bill</th>
            <th class="text-right">Inv Paid</th>
            <th class="text-right">Payroll</th>
            <th class="text-right">Net Cash (₹)</th>
          </tr>
        </thead>
        <tbody>
          @for (d of report?.dailySummaries || []; track d.date) {
            <tr>
              <td class="print-nowrap"><strong>{{ d.date | date:'dd MMM yyyy' }}</strong></td>
              <td class="text-right print-nowrap">+₹{{ (d.feeInflow || 0) | number:'1.2-2' }}</td>
              <td class="text-right print-nowrap">+₹{{ (d.otherInflow || 0) | number:'1.2-2' }}</td>
              <td class="text-right print-nowrap">-₹{{ (d.expenseOutflow || 0) | number:'1.2-2' }}</td>
              <td>
                @if ((d.inventoryBillCount || 0) > 0) {
                  <span>{{ d.inventoryBillCount }} Bills ({{ d.inventoryTotalUnits | number:'1.0-2' }} Units)</span>
                  @if ((d.inventoryItemsSummary?.length || 0) > 0) {
                    <div class="print-items-sub">
                      @for (it of d.inventoryItemsSummary || []; track it; let last = $last) {
                        <span>{{ it.label }} ({{ it.quantity | number:'1.0-2' }} {{ it.unit }} = ₹{{ it.amount | number:'1.0-0' }})@if (!last) {, }</span>
                      }
                    </div>
                  }
                } @else { - }
              </td>
              <td class="text-right print-nowrap">{{ (d.inventoryPurchaseTotal || 0) > 0 ? ('₹' + (d.inventoryPurchaseTotal | number:'1.2-2')) : '-' }}</td>
              <td class="text-right print-nowrap">{{ (d.inventoryPaidOutflow || 0) > 0 ? ('-₹' + (d.inventoryPaidOutflow | number:'1.2-2')) : '-' }}</td>
              <td class="text-right print-nowrap">{{ (d.payrollOutflow || 0) > 0 ? ('-₹' + (d.payrollOutflow | number:'1.2-2')) : '-' }}</td>
              <td class="text-right print-nowrap"><strong>₹{{ d.netCash | number:'1.2-2' }}</strong></td>
            </tr>
          }
        </tbody>
      </table>
    }

    <div class="print-section-heading">CHRONOLOGICAL TRANSACTION REGISTER</div>
    <table class="print-table print-register-table">
      <thead>
        <tr>
          <th style="width: 22px;">#</th>
          <th style="width: 72px;">Date &amp; Time</th>
          <th style="width: 95px;">Voucher No</th>
          <th style="width: 48px;">Type</th>
          <th style="width: 110px;">Account Head</th>
          <th>Particulars &amp; Item Breakdown</th>
          <th style="width: 58px;">Mode</th>
          <th style="width: 68px;" class="text-right">Debit (₹)</th>
          <th style="width: 68px;" class="text-right">Credit (₹)</th>
          <th style="width: 76px;" class="text-right">Balance (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td colspan="9"><strong>OPENING BALANCE B/F:</strong></td>
          <td class="text-right print-nowrap"><strong>₹{{ (report?.openingBalance ?? 0) | number:'1.2-2' }}</strong></td>
        </tr>
        @for (t of filteredTransactions; track t.id + t.voucherNumber; let i = $index) {
          <tr>
            <td>{{ i + 1 }}</td>
            <td class="print-nowrap">
              <div [appIstDatetime]="t.timestamp" format="date" style="font-weight:700;"></div>
              <div [appIstDatetime]="t.timestamp" format="timeSec" style="font-size:0.6rem;color:#64748b;"></div>
            </td>
            <td class="print-nowrap" style="font-family:monospace;font-size:0.62rem;">{{ t.voucherNumber }}</td>
            <td>{{ t.voucherType }}</td>
            <td>{{ t.accountHead }}</td>
            <td>
              <div>{{ t.particulars }}</div>
              @if ((t.lineItems?.length || 0) > 0 && t.category === 'Inventory') {
                <div class="print-items-sub">
                  @for (li of t.lineItems || []; track li; let last = $last) {
                    <span>{{ li.label }} x{{ li.quantity | number:'1.0-2' }} (₹{{ li.amount | number:'1.0-0' }})@if (!last) {, }</span>
                  }
                </div>
              }
            </td>
            <td>{{ t.paymentMode }}</td>
            <td class="text-right print-nowrap">
              @if (t.isNonCash && (t.memoAmount || 0) > 0) {
                <span>Bill: ₹{{ t.memoAmount | number:'1.2-2' }}*</span>
              } @else {
                {{ t.debitAmount > 0 ? (t.debitAmount | number:'1.2-2') : '-' }}
              }
            </td>
            <td class="text-right print-nowrap">{{ t.creditAmount > 0 ? (t.creditAmount | number:'1.2-2') : '-' }}</td>
            <td class="text-right print-nowrap">{{ t.runningBalance | number:'1.2-2' }}</td>
          </tr>
        }
        <tr class="print-total-row">
          <td colspan="7" class="text-right"><strong>DAILY TOTALS:</strong></td>
          <td class="text-right print-nowrap"><strong>₹{{ (report?.totalOutflow ?? 0) | number:'1.2-2' }}</strong></td>
          <td class="text-right print-nowrap"><strong>₹{{ (report?.totalInflow ?? 0) | number:'1.2-2' }}</strong></td>
          <td class="text-right print-nowrap"><strong>₹{{ (report?.closingBalance ?? 0) | number:'1.2-2' }}</strong></td>
        </tr>
      </tbody>
    </table>

    <app-print-brand-footer
      leftLabel="Cashier / Entry Operator"
      centerLabel="Official Seal / Stamp"
      rightLabel="Authorized Signatory">
    </app-print-brand-footer>
  </div>
</div>
`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .page-container {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    /* Header Bar */
    .header-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px 20px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      box-shadow: 0 2px 4px -1px rgba(0, 0, 0, 0.04);
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 16px;
      flex: 0 0 auto;
    }

    .header-icon-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      color: #2563eb;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #bfdbfe;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.15);

      mat-icon {
        font-size: 26px;
        width: 26px;
        height: 26px;
      }
    }

    .page-title {
      font-size: 1.5rem;
      font-weight: 800;
      color: #1e3a8a;
      margin: 0;
      letter-spacing: -0.02em;
    }

    .page-subtitle {
      font-size: 0.85rem;
      color: #64748b;
      margin: 3px 0 0;
    }

    /* Smart Control Deck */
    .smart-control-deck {
      display: flex;
      flex-direction: column;
      gap: 12px;
      flex: 1 1 650px;
      min-width: 0;
      padding: 14px 16px;
      background: #ffffff;
      border: 1px solid #dbeafe;
      border-radius: 14px;
      box-shadow: 0 4px 16px -8px rgba(37, 99, 235, 0.22);
    }

    .deck-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .deck-heading > div {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .deck-eyebrow {
      color: #2563eb;
      font-size: 0.68rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .deck-heading strong {
      color: #1e3a8a;
      font-size: 0.92rem;
      margin-top: 2px;
    }

    .date-mode-toggle {
      border-radius: 9px;
      overflow: hidden;
      background: #eff6ff;
      border: 0;
      box-shadow: none;

      &.mat-button-toggle-group-appearance-standard {
        border: 0 !important;
        box-shadow: none !important;
      }

      ::ng-deep .mat-button-toggle-appearance-standard {
        border: 0 !important;
      }

      ::ng-deep .mat-button-toggle-appearance-standard + .mat-button-toggle-appearance-standard {
        border-left: 0 !important;
      }

      ::ng-deep .mat-button-toggle-button {
        height: 36px;
      }

      ::ng-deep .mat-button-toggle-label-content {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 0 12px;
        font-size: 0.78rem;
        font-weight: 700;
      }

      ::ng-deep .mat-button-toggle-checked {
        background: #2563eb;
        color: #ffffff;
      }

      mat-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }
    }

    .deck-fields {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 10px;
      align-items: start;
    }

    .deck-fields mat-form-field {
      width: 100%;
    }

    .deck-fields ::ng-deep .mat-mdc-form-field-subscript-wrapper {
      display: none;
    }

    .deck-fields ::ng-deep .mat-mdc-text-field-wrapper {
      background: #f8fafc;
    }

    .deck-fields ::ng-deep .mat-mdc-form-field-icon-prefix {
      color: #2563eb;
      padding-right: 8px;
    }

    .deck-fields ::ng-deep .mat-mdc-form-field-icon-suffix {
      color: #64748b;
    }

    .control-unit {
      height: 48px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 0 16px;
      border-radius: 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      cursor: pointer;
      transition: all 0.2s ease;

      &:hover {
        border-color: #cbd5e1;
        background: #fafbfc;
      }

      &.date-unit { min-width: 250px; }
      &.branch-unit { min-width: 260px; max-width: 380px; }
      &.division-unit { min-width: 240px; }
    }

    .unit-icon-badge {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: #eff6ff;
      color: #2563eb;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    .unit-details {
      display: flex;
      flex-direction: column;
    }

    .unit-label {
      font-size: 0.68rem;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.04em;
    }

    .date-display-row {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .date-text {
      font-size: 0.88rem;
      font-weight: 700;
      color: #0f172a;
    }

    .hidden-picker-input {
      width: 0;
      height: 0;
      opacity: 0;
      padding: 0;
      border: none;
      position: absolute;
    }

    .inline-picker-toggle {
      width: 20px;
      height: 20px;
      margin-left: 2px;
      ::ng-deep .mat-mdc-icon-button {
        width: 20px;
        height: 20px;
        padding: 0;
      }
    }

    .unit-select {
      font-size: 0.88rem;
      font-weight: 700;
      color: #0f172a;
    }

    .unit-separator {
      width: 1px;
      height: 32px;
      background: #e2e8f0;
    }

    .deck-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }

    .smart-btn {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      font-size: 0.84rem;
      padding: 0 14px;
      height: 40px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      cursor: pointer;
      transition: all 0.2s ease;

      &:hover:not([disabled]) {
        background: #f8fafc;
        border-color: #94a3b8;
      }

      &.print-btn {
        background: #eff6ff;
        border-color: #bfdbfe;
        color: #1e40af;
        &:hover:not([disabled]) {
          background: #dbeafe;
        }
      }

      &.export-btn {
        background: #f0fdf4;
        border-color: #bbf7d0;
        color: #166534;
        &:hover:not([disabled]) {
          background: #dcfce7;
        }
      }
    }

    .spin-icon {
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      100% { transform: rotate(360deg); }
    }

    /* Filters Strip */
    .filters-strip {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 18px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
      margin-bottom: 20px;
    }

    .strip-label {
      font-size: 0.75rem;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      margin-right: 6px;
    }

    .presets-group, .type-filter-group, .mode-filter-group {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .preset-pill, .filter-pill, .mode-pill {
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 20px;
      padding: 4px 12px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #475569;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s ease;

      &:hover {
        background: #e2e8f0;
        color: #1e293b;
      }

      &.active {
        background: #2563eb;
        color: #ffffff;
        border-color: #2563eb;
      }

      &.green-pill.active {
        background: #16a34a;
        border-color: #16a34a;
      }

      &.red-pill.active {
        background: #e11d48;
        border-color: #e11d48;
      }

      .pill-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
      }
    }

    .search-input-box {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 8px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 4px 12px;
      width: 280px;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #94a3b8;
      }

      input {
        border: none;
        outline: none;
        background: transparent;
        font-size: 0.84rem;
        width: 100%;
        color: #0f172a;
      }

      .clear-icon {
        cursor: pointer;
        &:hover { color: #475569; }
      }
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 16px;
      margin-bottom: 22px;
    }

    .kpi-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      transition: transform 0.2s ease, box-shadow 0.2s ease;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 12px -2px rgba(0, 0, 0, 0.08);
      }
    }

    .kpi-icon-wrap {
      width: 52px;
      height: 52px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      mat-icon {
        font-size: 28px;
        width: 28px;
        height: 28px;
      }

      &.opening-icon { background: #f1f5f9; color: #475569; }
      &.inflow-icon { background: #dcfce7; color: #16a34a; }
      &.outflow-icon { background: #ffe4e6; color: #e11d48; }
      &.closing-icon { background: #eff6ff; color: #2563eb; }
    }

    .kpi-body {
      display: flex;
      flex-direction: column;
      flex: 1;
    }

    .kpi-title {
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.03em;
    }

    .kpi-value {
      font-size: 1.45rem;
      font-weight: 800;
      color: #0f172a;
      margin: 2px 0;
    }

    .text-green { color: #16a34a !important; }
    .text-rose { color: #e11d48 !important; }
    .text-blue { color: #2563eb !important; }

    .kpi-sub {
      font-size: 0.74rem;
      color: #94a3b8;
    }

    .kpi-split {
      display: flex;
      gap: 8px;
      margin-top: 3px;
    }

    .split-tag {
      font-size: 0.7rem;
      font-weight: 600;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 1px 6px;
      border-radius: 4px;
      color: #475569;
    }

    .net-tag {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 4px;

      &.surplus { background: #dcfce7; color: #15803d; }
      &.deficit { background: #ffe4e6; color: #be123c; }
    }

    /* Content Card */
    .content-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
    }

    .card-header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
    }

    .card-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;

      .title-icon { color: #2563eb; }
      .card-title { font-size: 1.15rem; font-weight: 800; color: #1e3a8a; }
      .count-badge {
        background: #eff6ff;
        color: #1e40af;
        border: 1px solid #bfdbfe;
        padding: 2px 8px;
        border-radius: 12px;
        font-size: 0.75rem;
        font-weight: 700;
      }
    }

    .table-legend {
      display: flex;
      gap: 16px;
      font-size: 0.78rem;
      color: #64748b;
      font-weight: 600;

      .legend-item {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .legend-bullet {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        &.receipt { background: #22c55e; }
        &.payment { background: #f43f5e; }
      }
    }

    /* Table Progress & Container */
    .table-progress-bar {
      height: 3px;
    }

    .table-container-relative {
      position: relative;
      min-height: 220px;
    }

    .grid-loading-overlay {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(255, 255, 255, 0.78);
      backdrop-filter: blur(2px);
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;

      .loader-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        background: #ffffff;
        padding: 20px 32px;
        border-radius: 12px;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05);
        border: 1px solid #bfdbfe;

        .loader-text {
          font-size: 0.88rem;
          font-weight: 600;
          color: #1e3a8a;
          letter-spacing: 0.01em;
        }
      }
    }

    /* Day Book Table */
    .table-responsive {
      overflow-x: auto;
    }

    .daybook-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;

      th {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        color: #1e3a8a;
        font-weight: 700;
        padding: 10px 12px;
        border-top: 1px solid #bfdbfe;
        border-bottom: 2px solid #bfdbfe;
        text-align: left;
        font-size: 0.78rem;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        white-space: nowrap;

        ::ng-deep .mat-sort-header-container {
          display: inline-flex;
          align-items: center;
          font-weight: 700;
          color: #1e3a8a;
        }

        &.text-right ::ng-deep .mat-sort-header-container {
          justify-content: flex-end;
        }

        &.text-center ::ng-deep .mat-sort-header-container {
          justify-content: center;
        }
      }

      td {
        padding: 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }

      tr.tx-row:hover {
        background: #f8fafc;
      }
    }

    .day-opening-row {
      background: #f8fafc;
      border-bottom: 2px solid #cbd5e1;
      .opening-label-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #334155;
        font-size: 0.86rem;
        .op-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
        .op-sub { font-size: 0.74rem; color: #64748b; margin-left: 6px; }
      }
      .opening-amount {
        font-size: 1rem;
        color: #0f172a;
      }
    }

    /* Column Widths & Alignments */
    .col-index { width: 44px; min-width: 44px; text-align: center; white-space: nowrap; }
    .col-time { width: 128px; min-width: 128px; white-space: nowrap; }
    .col-voucher { width: 180px; min-width: 180px; white-space: nowrap; }
    .col-type { width: 95px; min-width: 95px; text-align: center; white-space: nowrap; }
    .col-account { min-width: 160px; }
    .col-particulars { min-width: 250px; }
    .col-mode { width: 140px; min-width: 140px; white-space: nowrap; }
    .col-debit { width: 125px; min-width: 125px; white-space: nowrap; }
    .col-credit { width: 125px; min-width: 125px; white-space: nowrap; }
    .col-balance { width: 140px; min-width: 140px; white-space: nowrap; }

    .dt-cell-stack {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .date-text {
      font-weight: 700;
      font-size: 0.82rem;
      color: #0f172a;
      white-space: nowrap;
    }

    .time-text {
      font-weight: 600;
      font-size: 0.74rem;
      color: #64748b;
      white-space: nowrap;
    }

    .voucher-tag {
      font-family: 'Roboto Mono', 'SF Mono', Consolas, monospace;
      font-weight: 700;
      font-size: 0.8rem;
      background: #f1f5f9;
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      transition: all 0.15s ease-in-out;
      user-select: none;
      vertical-align: middle;

      &:hover {
        background: #e2e8f0;
        border-color: #94a3b8;
        color: #1e40af;

        .copy-icon {
          color: #2563eb;
        }
      }

      .v-num {
        white-space: nowrap;
        display: inline-block;
      }

      .copy-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        line-height: 14px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #64748b;
        flex-shrink: 0;
        overflow: visible;
        margin: 0;
        padding: 0;
      }
    }

    .badge-pill {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 12px;
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;

      &.badge-receipt { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
      &.badge-payment { background: #ffe4e6; color: #be123c; border: 1px solid #fecdd3; }
    }

    .head-title {
      font-weight: 700;
      color: #0f172a;
    }

    .scope-tag {
      display: inline-block;
      margin-top: 2px;
      font-size: 0.68rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #64748b;

      &.school-tag { background: #eff6ff; color: #1e40af; }
      &.coaching-tag { background: #faf5ff; color: #6b21a8; }
      &.integrated-tag { background: #ecfdf5; color: #047857; }
    }

    .particulars-text {
      color: #1e293b;
      font-weight: 500;
      max-width: 320px;
    }

    .remarks-sub {
      font-size: 0.72rem;
      color: #64748b;
      margin-top: 2px;
    }

    .mode-pill-box {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #334155;

      .mode-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: #2563eb;
      }
    }

    .ref-sub {
      font-size: 0.7rem;
      color: #64748b;
      font-family: monospace;
    }

    .debit-val {
      font-weight: 700;
      color: #e11d48;
    }

    .credit-val {
      font-weight: 700;
      color: #16a34a;
    }

    .balance-val {
      color: #0f172a;
      font-size: 0.92rem;
    }

    .day-closing-row {
      background: #f8fafc;
      border-top: 2px solid #cbd5e1;
      font-size: 0.92rem;

      .total-debit { color: #e11d48; }
      .total-credit { color: #16a34a; }
      .grand-closing { color: #2563eb; font-size: 1.05rem; }
    }

    /* Empty State */
    .empty-state {
      text-align: center;
      padding: 48px 24px;

      .empty-icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
        color: #94a3b8;
        margin-bottom: 12px;
      }

      h3 {
        font-size: 1.15rem;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 6px;
      }

      p {
        color: #64748b;
        font-size: 0.88rem;
        max-width: 440px;
        margin: 0 auto 16px;
      }

      .empty-actions {
        display: flex;
        justify-content: center;
        gap: 12px;
      }
    }

    /* Paginator Styling */
    .custom-table-paginator {
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      color: #334155;
      font-size: 0.84rem;
    }

    /* ─── Responsive Design Rules (Mobile, Tablet, Desktop) ─── */
    @media (max-width: 1024px) {
      .header-card {
        flex-direction: column;
        align-items: stretch;
        gap: 14px;
      }

      .smart-control-deck {
        width: 100%;
        box-sizing: border-box;
      }

      .control-unit.date-unit,
      .control-unit.branch-unit,
      .control-unit.division-unit {
        flex: 1 1 calc(50% - 10px);
        min-width: 200px;
        max-width: none;
      }

      .unit-separator {
        display: none;
      }

      .deck-actions {
        width: 100%;
        justify-content: flex-end;
      }

      .filters-strip {
        gap: 12px;
      }

      .search-input-box {
        width: 240px;
      }

      .kpi-grid {
        grid-template-columns: repeat(2, 1fr);
      }
    }

    @media (max-width: 768px) {
      .header-card {
        padding: 14px 16px;
      }

      .header-left {
        gap: 12px;
      }

      .page-title {
        font-size: 1.25rem;
      }

      .smart-control-deck {
        flex-direction: column;
        gap: 8px;
        padding: 8px;
      }

      .deck-heading {
        flex-direction: column;
        align-items: stretch;
      }

      .date-mode-toggle {
        width: 100%;
      }

      .date-mode-toggle ::ng-deep .mat-button-toggle {
        flex: 1;
      }

      .deck-fields {
        grid-template-columns: 1fr;
      }

      .control-unit {
        width: 100%;
        min-width: 0 !important;
        max-width: 100% !important;
        height: 44px;
      }

      .deck-actions {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;

        .smart-btn {
          width: 100%;
          justify-content: center;
          padding: 0 8px;
          font-size: 0.78rem;

          .btn-text {
            display: inline;
          }
        }
      }

      .filters-strip {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
        padding: 12px 14px;
      }

      .presets-group,
      .type-filter-group,
      .mode-filter-group {
        display: flex;
        flex-wrap: wrap;
        width: 100%;
        gap: 6px;
      }

      .search-input-box {
        width: 100%;
        margin-left: 0;
        box-sizing: border-box;
      }

      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }

      .kpi-card {
        padding: 10px 10px;
      }

      .card-header-row {
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
      }

      .table-legend {
        width: 100%;
        justify-content: flex-start;
        gap: 12px;
      }

      .content-card {
        padding: 14px 12px;
        border-radius: 10px;
      }

      .daybook-table {
        font-size: 0.8rem;
      }

      .custom-table-paginator {
        ::ng-deep .mat-mdc-paginator-container {
          flex-wrap: wrap;
          justify-content: center;
          padding: 8px;
        }
      }
    }

    @media (max-width: 480px) {
      .header-icon-box {
        width: 40px;
        height: 40px;
        mat-icon { font-size: 22px; width: 22px; height: 22px; }
      }

      .page-title {
        font-size: 1.15rem;
      }

      .deck-actions {
        grid-template-columns: 1fr;
      }

      .preset-pill, .filter-pill, .mode-pill {
        font-size: 0.72rem;
        padding: 3px 8px;
      }
    }

    /* Print Template */
    .only-print {
      display: none;
    }

    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      .no-print { display: none !important; }
      .only-print { display: block !important; }
      body { background: #fff !important; }
      :host { padding: 0 !important; }

      ::ng-deep app-print-brand-header .pb-header {
        padding-bottom: 6px !important;
        margin-bottom: 8px !important;
      }

      ::ng-deep app-print-brand-footer .pb-signatures {
        margin-top: 16px !important;
        padding-top: 6px !important;
      }

      .print-kpi-strip {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
        padding: 6px 10px;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        margin-bottom: 8px;
      }

      .pk-item { display: flex; flex-direction: column; }
      .pk-lbl { font-size: 0.62rem; text-transform: uppercase; color: #64748b; font-weight: 700; }
      .pk-val { font-size: 0.88rem; font-weight: 800; color: #0f172a; white-space: nowrap; }

      .print-nowrap {
        white-space: nowrap !important;
      }

      .print-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.66rem;
        line-height: 1.25;

        th {
          background: #eff6ff !important;
          color: #1e3a8a !important;
          border-top: 1px solid #bfdbfe;
          border-bottom: 2px solid #bfdbfe;
          padding: 4px 5px;
          text-align: left;
          font-weight: 700;
          white-space: nowrap;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        td {
          padding: 4px 5px;
          border-bottom: 1px solid #e2e8f0;
          vertical-align: top;
        }

        .print-total-row {
          background: #f8fafc !important;
          border-top: 2px solid #0f172a;
          font-weight: 700;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
      }

      .print-daily-table {
        margin-bottom: 8px;
      }

      .print-section-heading {
        font-size: 0.7rem;
        font-weight: 800;
        color: #1e3a8a;
        background: #eff6ff !important;
        padding: 3px 8px;
        border-left: 3px solid #2563eb;
        margin: 6px 0 4px;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .print-category-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
        margin-bottom: 8px;
      }

      .pc-box {
        border: 1px solid #cbd5e1;
        border-radius: 5px;
        padding: 4px 7px;
        background: #f8fafc !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      .pc-title { font-size: 0.6rem; font-weight: 700; color: #475569; text-transform: uppercase; line-height: 1.2; }
      .pc-val { font-size: 0.84rem; font-weight: 800; color: #0f172a; margin: 1px 0; white-space: nowrap; }
      .pc-sub { font-size: 0.6rem; color: #64748b; }

      .print-items-sub {
        font-size: 0.6rem;
        color: #475569;
        margin-top: 2px;
        line-height: 1.25;
      }

      .print-signatures {
        display: flex;
        justify-content: space-between;
        margin-top: 40px;
        padding-top: 12px;

        .sig-block {
          width: 180px;
          text-align: center;
        }

        .sig-line {
          height: 1px;
          background: #334155;
          margin-bottom: 6px;
        }

        .sig-lbl {
          font-size: 0.74rem;
          font-weight: 700;
          color: #475569;
        }
      }
    }

    /* Date Mode Toggle & View Tabs */
    .date-mode-toggle {
      display: inline-flex;
      background: #e2e8f0;
      padding: 3px;
      border-radius: 9px;
      gap: 2px;

      .dm-btn {
        border: none;
        background: transparent;
        padding: 6px 12px;
        border-radius: 7px;
        font-size: 0.78rem;
        font-weight: 600;
        color: #475569;
        cursor: pointer;
        transition: all 0.15s ease;

        &.active {
          background: #ffffff;
          color: #1e40af;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }
      }
    }

    .view-tabs-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      background: #ffffff;
      padding: 8px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;

      .view-tab-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 9px 16px;
        border-radius: 9px;
        border: 1px solid transparent;
        background: #f8fafc;
        color: #475569;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }

        &:hover {
          background: #eff6ff;
          color: #1d4ed8;
        }

        &.active {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
        }
      }
    }

    .summary-hint {
      font-size: 0.78rem;
      color: #64748b;
    }

    .clickable-row {
      cursor: pointer;
      &:hover {
        background: #eff6ff !important;
      }
    }

    .summary-grand-row td {
      background: #f1f5f9;
      border-top: 2px solid #cbd5e1;
      padding: 12px 14px;
      font-size: 0.88rem;
    }

    .milaan-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
      gap: 20px;
      align-items: start;

      @media (max-width: 1100px) {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .milaan-stack {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .bank-system-summary {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;

      .bs-cell {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 8px 12px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .bs-lbl {
        font-size: 0.72rem;
        font-weight: 700;
        color: #64748b;
      }
    }

    .bank-input-row {
      display: grid;
      grid-template-columns: 1fr 120px;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;

      .denom-label {
        font-weight: 600;
        color: #1e293b;
        font-size: 0.84rem;
      }

      .denom-input {
        width: 100%;
        box-sizing: border-box;
        padding: 6px 8px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        text-align: right;
        font-weight: 700;
        font-size: 0.86rem;
        background: #ffffff;
      }
    }

    .reconcile-sub-diffs {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 0.76rem;
      font-weight: 700;
      color: #b45309;
    }

    .denomination-body {
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .denom-rows {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .denom-row {
      display: grid;
      grid-template-columns: 1fr auto 88px auto 95px;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;

      .denom-label {
        font-weight: 600;
        color: #1e293b;
        font-size: 0.86rem;
      }

      .denom-x, .denom-eq {
        color: #64748b;
        font-weight: 600;
      }

      .denom-input {
        width: 100%;
        box-sizing: border-box;
        padding: 5px 8px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        text-align: right;
        font-weight: 600;
        font-size: 0.86rem;
        background: #ffffff;
      }

      .denom-subtotal {
        text-align: right;
        font-weight: 700;
        color: #0f172a;
        font-size: 0.86rem;
      }
    }

    .milaan-reconcile-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .reconcile-line {
        display: flex;
        justify-content: space-between;
        font-size: 0.86rem;
        color: #334155;
      }

      .reconcile-status {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 9px 12px;
        border-radius: 8px;
        font-weight: 700;
        font-size: 0.86rem;
        margin-top: 4px;

        &.matched {
          background: #dcfce7;
          color: #166534;
          border: 1px solid #86efac;
        }

        &.mismatch {
          background: #fef3c7;
          color: #92400e;
          border: 1px solid #fcd34d;
        }
      }
    }

    /* Ek Nazar Mein Category Pulse Cards */
    .category-pulse-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(215px, 1fr));
      gap: 12px;
    }

    .pulse-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #2563eb;
      border-radius: 12px;
      padding: 12px 14px;
      cursor: pointer;
      transition: all 0.18s ease;
      display: flex;
      flex-direction: column;
      gap: 6px;
      box-shadow: 0 2px 6px -2px rgba(15, 23, 42, 0.05);

      &:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 14px -4px rgba(37, 99, 235, 0.14);
      }

      &.pulse-fees { border-left-color: #16a34a; }
      &.pulse-expenses { border-left-color: #e11d48; }
      &.pulse-inventory { border-left-color: #d97706; }
      &.pulse-payroll { border-left-color: #4f46e5; }
      &.pulse-store { border-left-color: #0d9488; }

      &.pulse-active {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.18);
        background: #f8fbff;
      }
    }

    .pulse-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .pulse-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.76rem;
      font-weight: 700;
      color: #475569;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
    }

    .pulse-badge {
      font-size: 0.68rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;

      &.green { background: #dcfce7; color: #166534; }
      &.rose { background: #ffe4e6; color: #9f1239; }
      &.amber { background: #fef3c7; color: #92400e; }
      &.indigo { background: #e0e7ff; color: #3730a3; }
      &.teal { background: #ccfbf1; color: #115e59; }
    }

    .pulse-amount {
      font-size: 1.25rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .text-amber { color: #b45309; }
    .text-indigo { color: #4338ca; }
    .text-teal { color: #0f766e; }

    .pulse-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 0.72rem;
      color: #64748b;
      font-weight: 600;
    }

    .amber-pill.active {
      background: #fffbeb !important;
      color: #b45309 !important;
      border-color: #fcd34d !important;
    }

    .indigo-pill.active {
      background: #eef2ff !important;
      color: #4338ca !important;
      border-color: #a5b4fc !important;
    }

    .col-expand {
      width: 34px;
      padding: 4px !important;
    }

    .expand-mini-btn {
      width: 28px !important;
      height: 28px !important;
      line-height: 28px !important;
      padding: 0 !important;
      color: #475569;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .purchase-row {
      background: #fffcf5;
    }

    .badge-purchase {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fde68a;
    }

    .memo-bill-val {
      color: #b45309;
      font-weight: 700;
      font-size: 0.84rem;
    }

    .head-tags-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin-top: 2px;
    }

    .unit-pill {
      font-size: 0.68rem;
      font-weight: 700;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      padding: 1px 6px;
      white-space: nowrap;
    }

    .expanded-detail-row > td {
      padding: 0 !important;
      background: #f8fafc;
      border-bottom: 1px solid #cbd5e1;
    }

    .detail-drawer {
      padding: 12px 18px 14px;
      background: #f8fbff;
      border-left: 3px solid #2563eb;
    }

    .detail-drawer-head {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      color: #1e3a8a;
      margin-bottom: 8px;
      flex-wrap: wrap;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #2563eb;
      }
    }

    .day-drawer-top {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 0.8rem;
      color: #334155;
      padding: 6px 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
    }

    .mini-detail-table {
      width: 100%;
      border-collapse: collapse;
      background: #ffffff;
      border: 1px solid #dbeafe;
      border-radius: 8px;
      overflow: hidden;
      font-size: 0.8rem;

      th {
        background: #eff6ff;
        color: #1e3a8a;
        font-weight: 700;
        padding: 6px 10px;
        text-align: left;
        border-bottom: 1px solid #bfdbfe;
      }

      td {
        padding: 6px 10px;
        border-bottom: 1px solid #f1f5f9;
        color: #1e293b;
      }
    }

    .mini-tag {
      display: inline-block;
      margin-left: 6px;
      padding: 1px 6px;
      border-radius: 4px;
      background: #e0f2fe;
      color: #0369a1;
      font-size: 0.68rem;
      font-weight: 700;
    }

    .mini-open-btn {
      height: 30px !important;
      font-size: 0.75rem !important;
      padding: 0 10px !important;
      border-radius: 999px !important;

      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        margin-right: 4px;
      }
    }
  `]
})
export class DayBookComponent implements OnInit, OnDestroy {
  loading = false;
  error: string | null = null;
  report: DayBookReportDto | null = null;

  dateMode: 'single' | 'range' = 'single';
  activeRangePreset: 'last7' | 'month' | null = null;
  activeTab: 'register' | 'daily' | 'milaan' = 'register';

  // Server-side pagination & sorting state
  pageIndex = 0;
  pageSize = 25;
  pageSizeOptions: number[] = [10, 25, 50, 100];
  sortBy = 'timestamp';
  sortDescending = false;

  private searchSub?: Subscription;
  quickDatePresets: { id: string; label: string; date: Date }[] = [];

  filterForm = new FormGroup({
    date: new FormControl<Date>(new Date(), { nonNullable: true }),
    fromDate: new FormControl<Date>(new Date(), { nonNullable: true }),
    toDate: new FormControl<Date>(new Date(), { nonNullable: true }),
    branchId: new FormControl<string | null>(null),
    academicScope: new FormControl<string>('All', { nonNullable: true }),
    category: new FormControl<string>('All', { nonNullable: true }),
    voucherType: new FormControl<string>('All', { nonNullable: true }),
    paymentMode: new FormControl<string>('All', { nonNullable: true }),
    searchTerm: new FormControl<string>('', { nonNullable: true })
  });

  expandedTxIds = new Set<string>();
  expandedDayDates = new Set<string>();

  readonly denominations: { control: 'n2000' | 'n500' | 'n200' | 'n100' | 'n50' | 'n20' | 'n10' | 'n5'; label: string; value: number }[] = [
    { control: 'n2000', label: '₹2,000 Notes', value: 2000 },
    { control: 'n500', label: '₹500 Notes', value: 500 },
    { control: 'n200', label: '₹200 Notes', value: 200 },
    { control: 'n100', label: '₹100 Notes', value: 100 },
    { control: 'n50', label: '₹50 Notes', value: 50 },
    { control: 'n20', label: '₹20 Notes', value: 20 },
    { control: 'n10', label: '₹10 Notes', value: 10 },
    { control: 'n5', label: '₹5 Notes', value: 5 }
  ];

  denominationForm = new FormGroup({
    n2000: new FormControl<number>(0, { nonNullable: true }),
    n500: new FormControl<number>(0, { nonNullable: true }),
    n200: new FormControl<number>(0, { nonNullable: true }),
    n100: new FormControl<number>(0, { nonNullable: true }),
    n50: new FormControl<number>(0, { nonNullable: true }),
    n20: new FormControl<number>(0, { nonNullable: true }),
    n10: new FormControl<number>(0, { nonNullable: true }),
    n5: new FormControl<number>(0, { nonNullable: true }),
    coins: new FormControl<number>(0, { nonNullable: true })
  });

  bankReconcileForm = new FormGroup({
    bankAppCredits: new FormControl<number>(0, { nonNullable: true }),
    bankAppDebits: new FormControl<number>(0, { nonNullable: true })
  });

  branches: BranchDto[] = [];

  constructor(
    private financeService: FinanceService,
    private branchService: BranchService,
    public authService: AuthService,
    private dialogService: ConfirmDialogService
  ) {}

  get selectedDate(): Date {
    return this.filterForm.controls.date.value;
  }

  get selectedFromDate(): Date {
    return this.filterForm.controls.fromDate.value;
  }

  get selectedToDate(): Date {
    return this.filterForm.controls.toDate.value;
  }

  get selectedBranchId(): string | null {
    return this.filterForm.controls.branchId.value;
  }

  get selectedAcademicScope(): string {
    return this.filterForm.controls.academicScope.value;
  }

  get voucherTypeFilter(): string {
    return this.filterForm.controls.voucherType.value;
  }

  get categoryFilter(): string {
    return this.filterForm.controls.category.value;
  }

  get paymentModeFilter(): string {
    return this.filterForm.controls.paymentMode.value;
  }

  get searchTerm(): string {
    return this.filterForm.controls.searchTerm.value;
  }

  get systemNetCash(): number {
    if (!this.report) return 0;
    return Number((this.report.cashInflow - this.report.cashOutflow).toFixed(2));
  }

  get systemNetBank(): number {
    if (!this.report) return 0;
    return Number((this.report.bankInflow - this.report.bankOutflow).toFixed(2));
  }

  get bankAppNetTotal(): number {
    const v = this.bankReconcileForm.getRawValue();
    return Number(((Number(v.bankAppCredits) || 0) - (Number(v.bankAppDebits) || 0)).toFixed(2));
  }

  get bankCreditVariance(): number {
    const appCr = Number(this.bankReconcileForm.controls.bankAppCredits.value) || 0;
    return Number((appCr - (this.report?.bankInflow || 0)).toFixed(2));
  }

  get bankDebitVariance(): number {
    const appDr = Number(this.bankReconcileForm.controls.bankAppDebits.value) || 0;
    return Number((appDr - (this.report?.bankOutflow || 0)).toFixed(2));
  }

  get bankNetVariance(): number {
    return Number((this.bankAppNetTotal - this.systemNetBank).toFixed(2));
  }

  get onlineTransactions(): DayBookTransactionDto[] {
    return this.filteredTransactions.filter(
      t => !t.isNonCash && t.paymentMode && !t.paymentMode.toLowerCase().includes('cash')
    );
  }

  syncBankStatementWithSystem(): void {
    this.bankReconcileForm.patchValue({
      bankAppCredits: Number((this.report?.bankInflow || 0).toFixed(2)),
      bankAppDebits: Number((this.report?.bankOutflow || 0).toFixed(2))
    });
  }

  resetBankReconcile(): void {
    this.bankReconcileForm.reset({ bankAppCredits: 0, bankAppDebits: 0 });
  }

  get physicalCashTotal(): number {
    const v = this.denominationForm.getRawValue();
    const sum =
      (Number(v.n2000) || 0) * 2000 +
      (Number(v.n500) || 0) * 500 +
      (Number(v.n200) || 0) * 200 +
      (Number(v.n100) || 0) * 100 +
      (Number(v.n50) || 0) * 50 +
      (Number(v.n20) || 0) * 20 +
      (Number(v.n10) || 0) * 10 +
      (Number(v.n5) || 0) * 5 +
      (Number(v.coins) || 0);
    return Number(sum.toFixed(2));
  }

  get cashVariance(): number {
    return Number((this.physicalCashTotal - this.systemNetCash).toFixed(2));
  }

  getDenomSubtotal(control: 'n2000' | 'n500' | 'n200' | 'n100' | 'n50' | 'n20' | 'n10' | 'n5', value: number): number {
    const qty = Number(this.denominationForm.controls[control].value) || 0;
    return Math.max(0, qty) * value;
  }

  resetDenominationCounter(): void {
    this.denominationForm.reset({ n2000: 0, n500: 0, n200: 0, n100: 0, n50: 0, n20: 0, n10: 0, n5: 0, coins: 0 });
  }

  ngOnInit(): void {
    this.quickDatePresets = this.createQuickDatePresets();

    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const defaultScope = (hasSchool && hasCoaching) ? 'All' : (hasCoaching && !hasSchool ? 'Coaching' : 'School');

    const activeBranch = this.authService.selectedBranchId();
    this.filterForm.patchValue({
      branchId: activeBranch || null,
      academicScope: defaultScope
    }, { emitEvent: false });

    // Reactive Filter Listeners - Reset to Page 0 on filter change
    this.filterForm.get('date')?.valueChanges.subscribe(() => {
      if (this.dateMode === 'single') {
        this.pageIndex = 0;
        this.loadDayBook();
      }
    });

    this.filterForm.get('fromDate')?.valueChanges.subscribe(() => {
      if (this.dateMode === 'range') {
        this.activeRangePreset = null;
        this.pageIndex = 0;
        this.loadDayBook();
      }
    });

    this.filterForm.get('toDate')?.valueChanges.subscribe(() => {
      if (this.dateMode === 'range') {
        this.activeRangePreset = null;
        this.pageIndex = 0;
        this.loadDayBook();
      }
    });

    this.filterForm.get('branchId')?.valueChanges.subscribe(() => {
      this.pageIndex = 0;
      this.loadDayBook();
    });

    this.filterForm.get('academicScope')?.valueChanges.subscribe(() => {
      this.pageIndex = 0;
      this.loadDayBook();
    });

    this.filterForm.get('category')?.valueChanges.subscribe(() => {
      this.pageIndex = 0;
      this.loadDayBook();
    });

    this.filterForm.get('voucherType')?.valueChanges.subscribe(() => {
      this.pageIndex = 0;
      this.loadDayBook();
    });

    this.filterForm.get('paymentMode')?.valueChanges.subscribe(() => {
      this.pageIndex = 0;
      this.loadDayBook();
    });

    // Server-Side Search with 350ms debounce
    this.searchSub = this.filterForm.get('searchTerm')?.valueChanges.pipe(
      debounceTime(350),
      distinctUntilChanged()
    ).subscribe(() => {
      this.pageIndex = 0;
      this.loadDayBook();
    });

    this.loadBranches();
    this.loadDayBook();
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  setDateMode(mode: 'single' | 'range'): void {
    if (this.dateMode === mode) return;
    this.dateMode = mode;
    this.activeRangePreset = null;
    if (mode === 'range') {
      const today = new Date();
      const start = new Date();
      start.setDate(today.getDate() - 6);
      this.activeRangePreset = 'last7';
      this.filterForm.patchValue({ fromDate: start, toDate: today }, { emitEvent: false });
    }
    this.pageIndex = 0;
    this.loadDayBook();
  }

  setRangePreset(preset: 'last7' | 'month'): void {
    const today = new Date();
    const start = new Date();
    if (preset === 'last7') {
      start.setDate(today.getDate() - 6);
    } else {
      start.setDate(1);
    }
    this.dateMode = 'range';
    this.activeRangePreset = preset;
    this.filterForm.patchValue({ fromDate: start, toDate: today }, { emitEvent: false });
    this.pageIndex = 0;
    this.loadDayBook();
  }

  jumpToDay(dateStr: string): void {
    const parsed = new Date(dateStr);
    if (isNaN(parsed.getTime())) return;
    this.dateMode = 'single';
    this.activeRangePreset = null;
    this.activeTab = 'register';
    this.pageIndex = 0;
    this.filterForm.patchValue({ date: parsed });
  }

  loadBranches(): void {
    this.branchService.getBranches().subscribe({
      next: (res) => {
        this.branches = res || [];
      },
      error: () => {}
    });
  }

  getSelectedBranchName(): string {
    if (!this.selectedBranchId) return 'All Campuses Consolidated';
    const found = this.branches.find(b => b.id === this.selectedBranchId);
    return found ? found.name : 'All Campuses Consolidated';
  }

  onDateChanged(): void {
    this.pageIndex = 0;
    this.loadDayBook();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'timestamp';
    this.sortDescending = sort.direction === 'desc';
    this.pageIndex = 0;
    this.loadDayBook();
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadDayBook();
  }

  isLastPage(): boolean {
    if (!this.report) return false;
    const totalCount = this.report.totalCount ?? (this.report.transactions?.length || 0);
    const totalPages = this.report.totalPages || (totalCount > 0 ? Math.ceil(totalCount / this.pageSize) : 1);
    return this.pageIndex >= totalPages - 1;
  }

  loadDayBook(): void {
    this.loading = true;
    this.error = null;

    const dateParams = this.dateMode === 'range'
      ? {
          fromDate: this.formatDateParam(this.selectedFromDate),
          toDate: this.formatDateParam(this.selectedToDate)
        }
      : {
          date: this.formatDateParam(this.selectedDate)
        };

    this.financeService.getDayBook({
      ...dateParams,
      branchId: this.selectedBranchId || undefined,
      category: this.categoryFilter !== 'All' ? this.categoryFilter : undefined,
      voucherType: this.voucherTypeFilter !== 'All' ? this.voucherTypeFilter : undefined,
      paymentMode: this.paymentModeFilter !== 'All' ? this.paymentModeFilter : undefined,
      academicScope: this.selectedAcademicScope,
      searchTerm: this.searchTerm.trim() ? this.searchTerm.trim() : undefined,
      sortBy: this.sortBy,
      sortDescending: this.sortDescending,
      pageNumber: this.pageIndex + 1,
      pageSize: this.pageSize
    }).subscribe({
      next: (res) => {
        this.report = res;
        this.expandedTxIds.clear();
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || err?.message || 'Could not load Day Book records for the selected date.';
      }
    });
  }

  private formatDateParam(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Dynamic Quick Relative Date Presets
  private createQuickDatePresets(): { id: string; label: string; date: Date }[] {
    const today = new Date();
    const y = new Date();
    y.setDate(today.getDate() - 1);
    const d2 = new Date();
    d2.setDate(today.getDate() - 2);
    const d3 = new Date();
    d3.setDate(today.getDate() - 3);

    return [
      { id: 'today', label: 'Today', date: today },
      { id: 'yesterday', label: 'Yesterday', date: y },
      { id: 'd2', label: this.formatPresetDateLabel(d2), date: d2 },
      { id: 'd3', label: this.formatPresetDateLabel(d3), date: d3 }
    ];
  }

  private formatPresetDateLabel(d: Date): string {
    return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(d);
  }

  setPresetDate(d: Date): void {
    const wasRange = this.dateMode === 'range';
    this.dateMode = 'single';
    this.activeRangePreset = null;
    this.pageIndex = 0;
    const sameDate = this.selectedDate.toDateString() === d.toDateString();
    this.filterForm.patchValue({ date: new Date(d) });
    if (wasRange && sameDate) {
      this.loadDayBook();
    }
  }

  isPresetDateActive(d: Date): boolean {
    return this.selectedDate.toDateString() === d.toDateString();
  }

  setPreset(preset: string): void {
    const wasRange = this.dateMode === 'range';
    this.dateMode = 'single';
    this.activeRangePreset = null;
    this.pageIndex = 0;
    const today = new Date();
    if (preset === 'today') {
      const same = this.selectedDate.toDateString() === today.toDateString();
      this.filterForm.patchValue({ date: today });
      if (wasRange && same) this.loadDayBook();
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(today.getDate() - 1);
      const same = this.selectedDate.toDateString() === y.toDateString();
      this.filterForm.patchValue({ date: y });
      if (wasRange && same) this.loadDayBook();
    }
  }

  isPresetActive(preset: string): boolean {
    const d = this.selectedDate;
    if (preset === 'today') {
      const t = new Date();
      return d.toDateString() === t.toDateString();
    }
    if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      return d.toDateString() === y.toDateString();
    }
    return false;
  }

  setCategoryFilter(cat: string): void {
    this.pageIndex = 0;
    this.filterForm.patchValue({ category: cat });
  }

  toggleCategoryCard(cat: string): void {
    const nextCat = this.categoryFilter === cat ? 'All' : cat;
    this.activeTab = 'register';
    this.setCategoryFilter(nextCat);
  }

  toggleTxExpand(id: string): void {
    if (this.expandedTxIds.has(id)) this.expandedTxIds.delete(id);
    else this.expandedTxIds.add(id);
  }

  isTxExpanded(id: string): boolean {
    return this.expandedTxIds.has(id);
  }

  toggleDayExpand(dateStr: string): void {
    if (this.expandedDayDates.has(dateStr)) this.expandedDayDates.delete(dateStr);
    else this.expandedDayDates.add(dateStr);
  }

  isDayExpanded(dateStr: string): boolean {
    return this.expandedDayDates.has(dateStr);
  }

  getPrintSubtitle(): string {
    const branch = this.getSelectedBranchName();
    const dateLabel = this.dateMode === 'range'
      ? `${this.formatDateParam(this.selectedFromDate)} to ${this.formatDateParam(this.selectedToDate)}`
      : (this.selectedDate ? this.selectedDate.toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) : '');
    const catLabel = this.categoryFilter !== 'All' ? ` • Head: ${this.categoryFilter}` : '';
    const scopeLabel = (this.authService.hasSchoolModule() && this.authService.hasCoachingModule())
      ? ` • Scope: ${this.selectedAcademicScope}`
      : '';
    return `Branch: ${branch} • Period: ${dateLabel}${catLabel}${scopeLabel}`;
  }

  setVoucherFilter(type: string): void {
    this.pageIndex = 0;
    this.filterForm.patchValue({ voucherType: type });
  }

  setModeFilter(mode: string): void {
    this.pageIndex = 0;
    this.filterForm.patchValue({ paymentMode: mode });
  }

  clearSearch(): void {
    this.pageIndex = 0;
    this.filterForm.patchValue({ searchTerm: '' });
  }

  // Returns server-filtered, sorted and paged transactions
  get filteredTransactions(): DayBookTransactionDto[] {
    return this.report?.transactions || [];
  }

  formatToISTDateTime(dateVal: string | Date | undefined): string {
    if (!dateVal) return '-';
    let str = String(dateVal).trim();
    if (!str.endsWith('Z') && !str.includes('+') && str.includes('T')) {
      str += 'Z';
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return String(dateVal);

    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(d);
  }

  getModeIcon(mode: string): string {
    if (!mode) return 'payment';
    const m = mode.toLowerCase();
    if (m.includes('cash')) return 'payments';
    if (m.includes('upi') || m.includes('online')) return 'qr_code_2';
    if (m.includes('bank') || m.includes('neft')) return 'account_balance';
    if (m.includes('cheque')) return 'receipt';
    return 'credit_card';
  }

  copyVoucher(voucherNo: string): void {
    if (!voucherNo) return;
    navigator.clipboard.writeText(voucherNo).then(() => {
      this.dialogService.alert(
        'Voucher Copied (वाउचर कॉपी किया गया)',
        `Voucher number "${voucherNo}" has been copied to your clipboard successfully.`,
        'success'
      );
    });
  }

  printDayBook(): void {
    window.print();
  }

  exportToCSV(): void {
    if (!this.report?.transactions.length) return;

    const total = this.report.totalCount || this.report.transactions.length;
    // If the server has more matching records than the current page, fetch all for full CSV export
    if (total > this.report.transactions.length) {
      this.loading = true;
      const dateParams = this.dateMode === 'range'
        ? {
            fromDate: this.formatDateParam(this.selectedFromDate),
            toDate: this.formatDateParam(this.selectedToDate)
          }
        : {
            date: this.formatDateParam(this.selectedDate)
          };
      this.financeService.getDayBook({
        ...dateParams,
        branchId: this.selectedBranchId || undefined,
        category: this.categoryFilter !== 'All' ? this.categoryFilter : undefined,
        voucherType: this.voucherTypeFilter !== 'All' ? this.voucherTypeFilter : undefined,
        paymentMode: this.paymentModeFilter !== 'All' ? this.paymentModeFilter : undefined,
        academicScope: this.selectedAcademicScope,
        searchTerm: this.searchTerm.trim() ? this.searchTerm.trim() : undefined,
        sortBy: this.sortBy,
        sortDescending: this.sortDescending,
        pageNumber: 1,
        pageSize: 10000
      }).subscribe({
        next: (fullReport) => {
          this.loading = false;
          this.downloadCSV(fullReport.transactions);
        },
        error: () => {
          this.loading = false;
          this.downloadCSV(this.report!.transactions);
          this.dialogService.alert(
            'Notice (सूचना)',
            'Could not retrieve full dataset from server. Exported current visible page records.',
            'warning'
          );
        }
      });
    } else {
      this.downloadCSV(this.report.transactions);
    }
  }

  private downloadCSV(transactions: DayBookTransactionDto[]): void {
    if (!transactions.length) return;

    const headers = [
      '#',
      'Date & Time (IST)',
      'Voucher No',
      'Type',
      'Category',
      'Account Head',
      'Division',
      'Particulars',
      'Items / Units',
      'Payment Mode',
      'Reference No',
      'Debit Outflow (INR)',
      'Credit Inflow (INR)',
      'Non-Cash Bill (INR)',
      'Running Balance (INR)'
    ];

    const rows = transactions.map((t, idx) => [
      (idx + 1).toString(),
      `"${this.formatToISTDateTime(t.timestamp)}"`,
      `"${t.voucherNumber}"`,
      `"${t.voucherType}"`,
      `"${t.category || 'General'}"`,
      `"${t.accountHead}"`,
      `"${t.division}"`,
      `"${(t.particulars || '').replace(/"/g, '""')}"`,
      `"${t.totalUnits ? `${t.itemCount || 0} items / ${t.totalUnits} units` : ''}"`,
      `"${t.paymentMode}"`,
      `"${t.referenceNumber || ''}"`,
      t.debitAmount.toFixed(2),
      t.creditAmount.toFixed(2),
      (t.memoAmount || 0).toFixed(2),
      t.runningBalance.toFixed(2)
    ]);

    const csvContent = [
      `"DAY BOOK JOURNAL - ${this.formatDateParam(this.selectedDate)}"`,
      `"Campus: ${this.getSelectedBranchName()}"`,
      `"Opening Balance: INR ${this.report?.openingBalance.toFixed(2) || '0.00'}"`,
      `"Total Receipts: INR ${this.report?.totalInflow.toFixed(2) || '0.00'}"`,
      `"Total Payments: INR ${this.report?.totalOutflow.toFixed(2) || '0.00'}"`,
      `"Closing Balance: INR ${this.report?.closingBalance.toFixed(2) || '0.00'}"`,
      '',
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DayBook_${this.formatDateParam(this.selectedDate)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
