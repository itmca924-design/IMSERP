import {
  Component,
  OnInit,
  OnDestroy,
  AfterViewInit,
  ViewChild,
  ElementRef,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
  effect
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import ApexCharts from 'apexcharts';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import {
  OrnamentsService,
  OrnamentDashboardDto,
  OrnamentMetalRateDto,
  OrnamentRateHistoryPointDto
} from '../../core/services/ornaments.service';
import { OrnamentsRateDialogComponent } from './ornaments-rate-dialog.component';
import { OrnamentsItemsSummaryDialogComponent } from './ornaments-items-summary-dialog.component';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';

@Component({
  selector: 'app-ornaments-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatDialogModule,
    LocalDatetimePipe,
    ResizableTableDirective,
    SelectSearchComponent,
    FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <!-- Luxury Showroom Hero Command Deck -->
      <div class="hero-card">
        <div class="hero-banner">
          <div class="hero-left">
            <div class="hero-emblem">
              <mat-icon>diamond</mat-icon>
            </div>
            <div class="hero-title-wrap">
              <div class="hero-eyebrow">ORNAMENTS &amp; JEWELLERY COMMAND CENTER</div>
              <h1 class="hero-title">{{ authService.getInstituteName() || 'Ornaments ERP' }}</h1>
              <p class="hero-subtitle">
                Bullion Rates &bull; Vault Inventory &bull; PO / PR / SO / SR Billing &amp; Party Ledgers
              </p>
            </div>
          </div>

          <div class="hero-telemetry">
            <div class="telemetry-pill">
              <mat-icon>auto_graph</mat-icon>
              <div>
                <span>Active Rates</span>
                <strong>{{ summary?.liveMetalRates?.length || 0 }} Boards</strong>
              </div>
            </div>
            <div class="telemetry-pill">
              <mat-icon>inventory_2</mat-icon>
              <div>
                <span>Vault Stock</span>
                <strong>{{ summary?.totalVaultQty || 0 }} Pcs ({{ (summary?.totalVaultNetWeightGrams || 0) | number:'1.2-2' }} g)</strong>
              </div>
            </div>
            <div class="telemetry-pill">
              <mat-icon>groups</mat-icon>
              <div>
                <span>Active Parties</span>
                <strong>{{ (summary?.totalCustomersCount || 0) + (summary?.totalSuppliersCount || 0) }} Accounts</strong>
              </div>
            </div>
          </div>
        </div>

        <div class="hero-dock">
          <div class="hero-controls" [formGroup]="filterForm">
            @if (branches.length > 0) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="hero-select">
                <mat-label>Showroom / Branch</mat-label>
                <mat-select formControlName="branchId" (closed)="branchSearch = ''">
                  <mat-option disabled class="select-search-option">
                    <app-select-search [(searchText)]="branchSearch" placeholder="Search showroom / branch..."></app-select-search>
                  </mat-option>
                  <mat-option value="">All Branches Consolidated</mat-option>
                  @for (b of branches | filterOptions:branchSearch:['name','code']:filterForm.get('branchId')?.value; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }} ({{ b.code }})</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="hero-days-select">
              <mat-label>Analytics Window</mat-label>
              <mat-select formControlName="days">
                <mat-option [value]="7">Last 7 Days</mat-option>
                <mat-option [value]="14">Last 14 Days</mat-option>
                <mat-option [value]="30">Last 30 Days</mat-option>
                <mat-option [value]="90">Last 90 Days</mat-option>
              </mat-select>
            </mat-form-field>
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="loadDashboard()">
              <mat-icon>refresh</mat-icon>
              <span>Refresh Live</span>
            </button>
          </div>

          <div class="quick-actions-strip">
            <button type="button" color="primary" matButton="filled" class="action-btn quick-btn" (click)="goTo('/ornaments/sales')">
              <mat-icon>point_of_sale</mat-icon>
              <span>Sales Bill (SO)</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn quick-btn" (click)="goTo('/ornaments/purchase')">
              <mat-icon>shopping_cart</mat-icon>
              <span>Purchase (PO)</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn quick-btn" (click)="openRateModal()">
              <mat-icon>trending_up</mat-icon>
              <span>Live Metal Rate</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn quick-btn" (click)="goTo('/ornaments/parties')">
              <mat-icon>storefront</mat-icon>
              <span>Customers &amp; Supp.</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn quick-btn" (click)="goTo('/ornaments/stock')">
              <mat-icon>inventory_2</mat-icon>
              <span>Vault Stock</span>
            </button>
            <button type="button" color="primary" matButton="filled" class="action-btn quick-btn" (click)="goTo('/ornaments/ledger')">
              <mat-icon>account_balance_wallet</mat-icon>
              <span>Party Ledger</span>
            </button>
          </div>
        </div>
      </div>

      @if (summary) {
        <!-- Live Bullion Metal Rate Ticker Strip -->
        <mat-card class="ticker-card">
          <div class="ticker-header">
            <div class="ticker-title">
              <mat-icon>auto_graph</mat-icon>
              <span>Today's Live Metal &amp; Bullion Board Rates (per gram)</span>
            </div>
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openRateModal()">
              <mat-icon>edit</mat-icon>
              <span>Set Rate</span>
            </button>
          </div>
          @if (summary.liveMetalRates.length === 0) {
            <div class="empty-inline">
              No live bullion rates configured yet. Click <strong>Set Rate</strong> to configure 24K/22K/18K Gold &amp; Silver rates.
            </div>
          } @else {
            <div class="rates-grid">
              @for (r of summary.liveMetalRates; track r.id) {
                <div class="rate-tile" [class.gold]="r.metalType === 'Gold'" [class.silver]="r.metalType === 'Silver'" (click)="openRateModal(r)">
                  <div class="rate-top">
                    <span class="metal-badge">{{ r.metalType }} &bull; {{ r.purity }}</span>
                    <div class="rate-tile-actions" (click)="$event.stopPropagation()">
                      <button type="button" class="tile-icon-btn edit" matTooltip="Edit Rate" (click)="openRateModal(r)">
                        <mat-icon>edit</mat-icon>
                      </button>
                      <button type="button" class="tile-icon-btn delete" matTooltip="Delete Rate" (click)="deleteRate(r, $event)">
                        <mat-icon>delete</mat-icon>
                      </button>
                    </div>
                  </div>
                  <div class="rate-price">&#8377; {{ r.ratePerGram | number:'1.2-2' }} <small>/ g</small></div>
                  @if (getLatestRateDelta(r); as d) {
                    @if (d.changeAmount !== 0) {
                      <div class="rate-delta-row">
                        <span class="delta-pill" [class.up]="d.changeAmount > 0" [class.down]="d.changeAmount < 0">
                          {{ d.changeAmount > 0 ? '▲' : '▼' }}
                          {{ d.changeAmount > 0 ? '+' : '' }}&#8377; {{ d.changeAmount | number:'1.2-2' }}/g
                          ({{ d.changePercent > 0 ? '+' : '' }}{{ d.changePercent | number:'1.2-2' }}%)
                        </span>
                      </div>
                    }
                  }
                  <div class="rate-meta">
                    <span>
                      10g: &#8377; {{ (r.ratePerGram * 10) | number:'1.0-0' }}
                      @if (r.metalType === 'Silver') {
                        &bull; 1Kg: &#8377; {{ (r.ratePerGram * 1000) | number:'1.0-0' }}
                      }
                    </span>
                    <span>&bull; {{ r.effectiveDate | localDatetime:'shortDatetime' }}</span>
                  </div>
                  @if (r.linkedItemNames && r.linkedItemNames.length > 0) {
                    <div class="rate-linked-ornaments" [matTooltip]="r.linkedItemNames.join(', ')">
                      <mat-icon>diamond</mat-icon>
                      <span>{{ formatRateTileOrnaments(r) }}</span>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </mat-card>

        <!-- 4 Executive Dynamic KPI Cards -->
        <div class="kpi-grid">
          <mat-card class="kpi-card gold-card">
            <div class="kpi-top-row">
              <div>
                <span class="kpi-label">Total Sales ({{ filterForm.get('days')?.value }}D)</span>
                <div class="kpi-value">&#8377; {{ summary.periodSalesAmount | number:'1.2-2' }}</div>
              </div>
              <div class="kpi-icon-circle emerald"><mat-icon>point_of_sale</mat-icon></div>
            </div>
            <div class="kpi-footer-meta">
              <span>Today: <strong>&#8377; {{ summary.todaySalesAmount | number:'1.0-0' }}</strong></span>
              <span>{{ summary.periodSalesNetWeightGrams | number:'1.3-3' }} g &bull; {{ summary.periodSalesCount }} Bills</span>
            </div>
          </mat-card>

          <mat-card class="kpi-card">
            <div class="kpi-top-row">
              <div>
                <span class="kpi-label">Total Purchase ({{ filterForm.get('days')?.value }}D)</span>
                <div class="kpi-value">&#8377; {{ summary.periodPurchaseAmount | number:'1.2-2' }}</div>
              </div>
              <div class="kpi-icon-circle blue"><mat-icon>shopping_cart</mat-icon></div>
            </div>
            <div class="kpi-footer-meta">
              <span>Today: <strong>&#8377; {{ summary.todayPurchaseAmount | number:'1.0-0' }}</strong></span>
              <span>{{ summary.periodPurchaseNetWeightGrams | number:'1.3-3' }} g &bull; {{ summary.periodPurchaseCount }} POs</span>
            </div>
          </mat-card>

          <mat-card class="kpi-card">
            <div class="kpi-top-row">
              <div>
                <span class="kpi-label">Vault Stock Valuation</span>
                <div class="kpi-value">&#8377; {{ summary.totalVaultValuation | number:'1.2-2' }}</div>
              </div>
              <div class="kpi-icon-circle amber"><mat-icon>diamond</mat-icon></div>
            </div>
            <div class="kpi-footer-meta">
              <span>Net: <strong>{{ summary.totalVaultNetWeightGrams | number:'1.3-3' }} g</strong></span>
              <span>Gross: {{ summary.totalVaultGrossWeightGrams | number:'1.3-3' }} g &bull; {{ summary.totalVaultQty }} Pcs</span>
            </div>
          </mat-card>

          <mat-card class="kpi-card">
            <div class="kpi-top-row">
              <div>
                <span class="kpi-label">Receivable vs Payable</span>
                <div class="kpi-value">&#8377; {{ summary.totalCustomerReceivable | number:'1.0-0' }} <small class="due-tag">Dr</small></div>
              </div>
              <div class="kpi-icon-circle violet"><mat-icon>account_balance_wallet</mat-icon></div>
            </div>
            <div class="kpi-footer-meta">
              <span>Supplier Payable: <strong>&#8377; {{ summary.totalSupplierPayable | number:'1.0-0' }}</strong></span>
              <span>SR: &#8377;{{ summary.periodSaleReturnAmount | number:'1.0-0' }} &bull; PR: &#8377;{{ summary.periodPurchaseReturnAmount | number:'1.0-0' }}</span>
            </div>
          </mat-card>
        </div>

        <!-- Dynamic Charts Row (Sales/Purchase Trend + Purity Stock Mix) -->
        <div class="charts-grid">
          <mat-card class="panel-card chart-wide">
            <div class="panel-head">
              <div>
                <h3>Sales vs Purchase Revenue Trend</h3>
                <p>Daily billing revenue vs bullion/jewellery inward procurement (IST)</p>
              </div>
              <div class="summary-chips">
                <span class="mini-chip sales">{{ summary.periodSalesCount }} Sales Bills</span>
                <span class="mini-chip purchase">{{ summary.periodPurchaseCount }} PO Bills</span>
              </div>
            </div>
            <div #trendChartHost class="chart-host"></div>
          </mat-card>

          <mat-card class="panel-card">
            <div class="panel-head">
              <div>
                <h3>Vault Valuation by Metal &amp; Purity</h3>
                <p>Live valuation mix across current physical stock</p>
              </div>
            </div>
            @if (summary.metalBreakdown.length === 0) {
              <div class="empty-inline">Add items with stock in Catalog / PO to view purity breakdown.</div>
            } @else {
              <div #metalChartHost class="chart-host"></div>
            }
          </mat-card>
        </div>

        <!-- Operational Tables Row -->
        <div class="ops-grid">
          <!-- Recent Activity Feed -->
          <mat-card class="panel-card ops-wide">
            <div class="panel-head">
              <div>
                <h3>Recent Billing, Orders &amp; Return History</h3>
                <p>Live stream across SO Invoices, Purchase Orders (PO) &amp; Returns (SR/PR)</p>
              </div>
            </div>
            @if (summary.recentTransactions.length === 0) {
              <div class="empty-inline">No transactions recorded in this window yet. Create a PO or Sales Bill to see live history.</div>
            } @else {
              <div class="table-responsive">
                <table appResizableTable class="erp-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Voucher No</th>
                      <th>Party Name</th>
                      <th>Ornament Items</th>
                      <th>Net Wt (g)</th>
                      <th>Amount</th>
                      <th>Mode / Status</th>
                      <th>Date (IST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (tx of summary.recentTransactions; track tx.voucherNumber + tx.id) {
                      <tr>
                        <td>
                          <span class="v-badge" [attr.data-type]="tx.voucherType">{{ tx.voucherType }}</span>
                        </td>
                        <td><strong>{{ tx.voucherNumber }}</strong></td>
                        <td>{{ tx.partyName }}</td>
                        <td>
                          @if (tx.itemSummary) {
                            <button
                              type="button"
                              class="orn-items-trigger"
                              (click)="openItemsModal('Ornaments in ' + tx.voucherType, tx.voucherNumber + ' • ' + tx.partyName, formatNetWtBadge(tx.netWeightGrams), tx.itemsTooltip, tx.itemSummary)">
                              <mat-icon>format_list_numbered</mat-icon>
                              <span>{{ tx.itemSummary }}</span>
                            </button>
                          } @else {
                            <span>-</span>
                          }
                        </td>
                        <td>{{ tx.netWeightGrams | number:'1.3-3' }} g</td>
                        <td><strong>&#8377; {{ tx.amount | number:'1.2-2' }}</strong></td>
                        <td>{{ tx.paymentMode }} &bull; {{ tx.status }}</td>
                        <td>{{ tx.timestamp | localDatetime:'datetime' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </mat-card>

          <!-- Parties & Low Stock Side Column -->
          <div class="side-stack">
            <!-- Top Receivables & Payables -->
            <mat-card class="panel-card">
              <div class="panel-head">
                <div>
                  <h3>Top Customer Dues &amp; Supplier Payables</h3>
                  <p>Live party ledger balances across {{ summary.totalCustomersCount }} Customers &amp; {{ summary.totalSuppliersCount }} Suppliers</p>
                </div>
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="goTo('/ornaments/ledger')">
                  <mat-icon>open_in_new</mat-icon>
                  <span>Ledger</span>
                </button>
              </div>
              @if (summary.topCustomerReceivables.length === 0 && summary.topSupplierPayables.length === 0) {
                <div class="empty-inline">All customer &amp; supplier accounts are settled (zero balance).</div>
              } @else {
                <div class="party-list">
                  @for (c of summary.topCustomerReceivables; track c.id) {
                    <div class="party-row">
                      <div>
                        <strong>{{ c.fullName }}</strong>
                        <span class="sub">Customer &bull; {{ c.mobile }}</span>
                      </div>
                      <span class="bal dr">+&#8377; {{ c.currentBalance | number:'1.0-0' }} Dr</span>
                    </div>
                  }
                  @for (s of summary.topSupplierPayables; track s.id) {
                    <div class="party-row">
                      <div>
                        <strong>{{ s.fullName }}</strong>
                        <span class="sub">Supplier &bull; {{ s.mobile }}</span>
                      </div>
                      <span class="bal cr">&#8377; {{ (s.currentBalance < 0 ? -s.currentBalance : s.currentBalance) | number:'1.0-0' }} Cr</span>
                    </div>
                  }
                </div>
              }
            </mat-card>

            <!-- Low Stock Alerts -->
            <mat-card class="panel-card">
              <div class="panel-head" [formGroup]="filterForm">
                <div>
                  <h3>Low Stock Alerts ({{ summary.lowStockItemsCount }})</h3>
                  <p>
                    @if (filterForm.get('lowStockBelowQty')?.value > 0) {
                      Items below {{ filterForm.get('lowStockBelowQty')?.value }} qty or at catalog reorder level
                    } @else {
                      Items at or below catalog reorder level
                    }
                  </p>
                </div>
                <div class="low-stock-tools">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="low-thresh-select">
                    <mat-label>Alert Limit</mat-label>
                    <mat-select formControlName="lowStockBelowQty">
                      <mat-option [value]="3">&lt; 3 Qty</mat-option>
                      <mat-option [value]="5">&lt; 5 Qty</mat-option>
                      <mat-option [value]="10">&lt; 10 Qty</mat-option>
                      <mat-option [value]="15">&lt; 15 Qty</mat-option>
                      <mat-option [value]="0">Catalog Level</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="goTo('/ornaments/purchase')">
                    <mat-icon>add_shopping_cart</mat-icon>
                    <span>Restock</span>
                  </button>
                </div>
              </div>
              @if (summary.lowStockItems.length === 0) {
                <div class="empty-inline">All vault ornament items are sufficiently stocked.</div>
              } @else {
                <div class="party-list low-stock-scroll">
                  @for (item of summary.lowStockItems; track item.id) {
                    <div class="party-row">
                      <div>
                        <strong>{{ item.itemName }}</strong>
                        <span class="sub">{{ item.itemCode }} &bull; {{ item.metalType }} {{ item.purity }}</span>
                      </div>
                      <span class="stock-warn" [class.zero]="item.currentQty <= 0">
                        {{ item.currentQty }} {{ item.unit }} ({{ item.currentNetWeight | number:'1.2-2' }}g)
                      </span>
                    </div>
                  }
                </div>
              }
            </mat-card>
          </div>
        </div>

        <!-- Live Bullion Rate Movement Chart & Date-Wise Change History -->
        <div class="rate-analytics-grid">
          <mat-card class="panel-card">
            <div class="rate-panel-head">
              <div class="rate-title-row">
                <div class="rate-heading-wrap">
                  <h3>
                    <span>Live Metal &amp; Purity Rate Movement</span>
                    <span class="trend-dir-badge"><span class="up-tri">&#9650;</span> / <span class="dn-tri">&#9660;</span> Live</span>
                  </h3>
                  <p>Date-wise Gold / Silver rate fluctuation, high/low &amp; net rise or drop (IST)</p>
                </div>
              </div>
              <div class="rate-chart-controls-grid" [formGroup]="rateChartForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="rate-smart-field">
                  <mat-label>Metal / Purity</mat-label>
                  <mat-icon matPrefix>diamond</mat-icon>
                  <mat-select formControlName="selectionKey" panelWidth="" (closed)="rateFilterSearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="rateFilterSearch" placeholder="Search metal or purity..."></app-select-search>
                    </mat-option>
                    @for (opt of rateFilterOptions | filterOptions:rateFilterSearch:['label','value']:rateChartForm.get('selectionKey')?.value:'value'; track opt.value) {
                      <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="rate-smart-field">
                  <mat-label>Display Unit</mat-label>
                  <mat-icon matPrefix>scale</mat-icon>
                  <mat-select formControlName="unitMultiplier" panelWidth="" (closed)="unitSearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="unitSearch" placeholder="Search unit (1g, 10g, 1kg)..."></app-select-search>
                    </mat-option>
                    @for (u of displayUnitOptions | filterOptions:unitSearch:['label']:rateChartForm.get('unitMultiplier')?.value:'value'; track u.value) {
                      <mat-option [value]="u.value">{{ u.label }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
            </div>

            @if (filteredRateHistoryAsc.length === 0) {
              <div class="empty-inline">
                No rate history found yet. Click <strong>Set Rate</strong> to start recording daily Gold / Silver price movement.
              </div>
            } @else {
              <div class="rate-stats-strip">
                <div class="rate-stat-pill">
                  <span>Latest ({{ selectedRateSeriesLabel }})</span>
                  <strong>&#8377; {{ (latestSelectedRate * unitMultiplier) | number:'1.2-2' }} <small>/ {{ unitShortLabel }}</small></strong>
                </div>
                <div class="rate-stat-pill">
                  <span>Period High</span>
                  <strong>&#8377; {{ (periodHighRate * unitMultiplier) | number:'1.2-2' }}</strong>
                </div>
                <div class="rate-stat-pill">
                  <span>Period Low</span>
                  <strong>&#8377; {{ (periodLowRate * unitMultiplier) | number:'1.2-2' }}</strong>
                </div>
                <div class="rate-stat-pill" [class.up]="netPeriodDelta > 0" [class.down]="netPeriodDelta < 0">
                  <span>Net Change</span>
                  <strong>
                    {{ netPeriodDelta > 0 ? '▲ +' : netPeriodDelta < 0 ? '▼ ' : '' }}&#8377; {{ (netPeriodDelta * unitMultiplier) | number:'1.2-2' }}
                    ({{ netPeriodDeltaPct > 0 ? '+' : '' }}{{ netPeriodDeltaPct | number:'1.2-2' }}%)
                  </strong>
                </div>
              </div>
              <div #rateTrendChartHost class="chart-host"></div>
            }
          </mat-card>

          <mat-card class="panel-card">
            <div class="panel-head">
              <div>
                <h3>Date-Wise Rate Change Log ({{ filteredRateHistoryDesc.length }})</h3>
                <p>Exact &#9650; Increase / &#9660; Decrease per update in IST</p>
              </div>
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openRateModal()">
                <mat-icon>edit</mat-icon>
                <span>Update Rate</span>
              </button>
            </div>
            @if (filteredRateHistoryDesc.length === 0) {
              <div class="empty-inline">No date-wise rate changes available for the selected filter.</div>
            } @else {
              <div class="table-responsive rate-log-scroll">
                <table appResizableTable class="erp-table rate-log-table">
                  <thead>
                    <tr>
                      <th>Date (IST)</th>
                      <th>Metal &amp; Purity</th>
                      <th>Rate / {{ unitShortLabel }}</th>
                      <th>Change (&#9650; / &#9660;)</th>
                      <th>Updated By</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (rh of filteredRateHistoryDesc; track rh.id) {
                      <tr>
                        <td>{{ rh.effectiveDate | localDatetime:'shortDatetime' }}</td>
                        <td>
                          <strong>{{ rh.metalType }} {{ rh.purity }}</strong>
                          @if (rh.isActive) { <span class="live-tag">LIVE</span> }
                        </td>
                        <td>
                          <strong>&#8377; {{ (rh.ratePerGram * unitMultiplier) | number:'1.2-2' }}</strong>
                          @if (unitMultiplier !== 1) {
                            <div class="sub">&#8377;{{ rh.ratePerGram | number:'1.2-2' }}/g</div>
                          }
                        </td>
                        <td>
                          @if (rh.changeAmount > 0) {
                            <span class="delta-pill up">
                              &#9650; +&#8377;{{ (rh.changeAmount * unitMultiplier) | number:'1.2-2' }} (+{{ rh.changePercent | number:'1.2-2' }}%)
                            </span>
                          } @else if (rh.changeAmount < 0) {
                            <span class="delta-pill down">
                              &#9660; &#8377;{{ (rh.changeAmount * unitMultiplier) | number:'1.2-2' }} ({{ rh.changePercent | number:'1.2-2' }}%)
                            </span>
                          } @else {
                            <span class="delta-pill flat">Base Rate</span>
                          }
                        </td>
                        <td class="sub">{{ rh.updatedByName || '-' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </mat-card>
        </div>
      }
    </div>
  `,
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
      @media (max-width: 640px) {
        gap: 14px;
        padding-bottom: 24px;
      }
    }
    .hero-card {
      border-radius: 16px;
      overflow: hidden;
      background: #ffffff;
      border: 1px solid #dbeafe;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.08);
    }
    .hero-banner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      padding: 20px 24px;
      background:
        radial-gradient(circle at 92% 18%, rgba(251, 191, 36, 0.22) 0%, transparent 45%),
        linear-gradient(135deg, #0f172a 0%, #1e3a8a 58%, #1d4ed8 100%);
      color: #ffffff;
      @media (max-width: 640px) {
        padding: 14px;
        gap: 12px;
        flex-direction: column;
        align-items: stretch;
      }
    }
    .hero-left {
      display: flex;
      align-items: center;
      gap: 16px;
      min-width: 0;
      @media (max-width: 640px) { gap: 11px; }
    }
    .hero-title-wrap {
      min-width: 0;
    }
    .hero-emblem {
      width: 54px;
      height: 54px;
      border-radius: 14px;
      background: linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%);
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 6px 18px rgba(245, 158, 11, 0.42);
      mat-icon { font-size: 28px; width: 28px; height: 28px; }
      @media (max-width: 640px) {
        width: 42px;
        height: 42px;
        border-radius: 11px;
        mat-icon { font-size: 22px; width: 22px; height: 22px; }
      }
    }
    .hero-eyebrow {
      font-size: 0.7rem;
      letter-spacing: 0.12em;
      font-weight: 700;
      color: #fde68a;
      @media (max-width: 640px) { font-size: 0.64rem; letter-spacing: 0.08em; }
    }
    .hero-title {
      margin: 2px 0 0;
      font-size: 1.48rem;
      font-weight: 800;
      color: #ffffff;
      line-height: 1.2;
      @media (max-width: 640px) { font-size: 1.2rem; }
    }
    .hero-subtitle {
      margin: 4px 0 0;
      font-size: 0.84rem;
      color: #dbeafe;
      @media (max-width: 640px) { font-size: 0.76rem; line-height: 1.35; }
    }
    .hero-telemetry {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      @media (max-width: 640px) {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        width: 100%;
      }
    }
    .telemetry-pill {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 14px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.22);
      backdrop-filter: blur(8px);
      min-width: 0;
      mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
        color: #fbbf24;
        flex-shrink: 0;
      }
      div {
        display: flex;
        flex-direction: column;
        line-height: 1.2;
        min-width: 0;
      }
      span {
        font-size: 0.68rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #cbd5e1;
        font-weight: 600;
      }
      strong {
        font-size: 0.85rem;
        color: #ffffff;
        font-weight: 700;
        white-space: nowrap;
      }
      @media (max-width: 640px) {
        padding: 8px 10px;
        gap: 8px;
        &:last-child { grid-column: 1 / -1; }
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
        span { font-size: 0.62rem; }
        strong { font-size: 0.78rem; white-space: normal; word-break: break-word; }
      }
    }
    .hero-dock {
      padding: 14px 22px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
      border-top: 1px solid #e2e8f0;
      @media (max-width: 640px) {
        padding: 12px 14px 14px;
        gap: 10px;
      }
    }
    .hero-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      color: #0f172a;
      @media (max-width: 640px) {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 8px;
        width: 100%;
      }
    }
    .hero-select {
      min-width: 295px;
      @media (max-width: 640px) {
        grid-column: 1 / -1;
        width: 100%;
        min-width: 0;
      }
    }
    .hero-days-select {
      min-width: 150px;
      @media (max-width: 640px) {
        width: 100%;
        min-width: 0;
      }
    }
    .quick-actions-strip {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 8px;
      padding-top: 12px;
      border-top: 1px dashed #cbd5e1;
      @media (max-width: 1120px) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      @media (max-width: 640px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
        padding-top: 10px;
      }
    }
    .quick-btn {
      width: 100%;
      justify-content: center;
      height: 38px !important;
      padding: 0 10px !important;
      font-size: 0.79rem !important;
      white-space: nowrap;
      overflow: hidden;
      mat-icon { font-size: 17px; width: 17px; height: 17px; flex-shrink: 0; }
      @media (max-width: 640px) {
        height: 36px !important;
        padding: 0 8px !important;
        font-size: 0.74rem !important;
        gap: 4px !important;
        mat-icon { font-size: 15px; width: 15px; height: 15px; }
      }
    }
    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .single-loader-card {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 44px;
      background: #ffffff;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      color: #475569;
      font-weight: 600;
    }
    .ticker-card {
      padding: 16px 18px;
      border-radius: 14px;
      border: 1px solid #fde68a;
      background: linear-gradient(180deg, #fffbeb 0%, #ffffff 100%);
      box-shadow: 0 4px 14px rgba(217, 119, 6, 0.08) !important;
      @media (max-width: 640px) { padding: 13px 14px; }
    }
    .ticker-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 12px;
    }
    .ticker-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 800;
      color: #92400e;
      font-size: 0.98rem;
      @media (max-width: 640px) { font-size: 0.88rem; }
      mat-icon { color: #d97706; flex-shrink: 0; }
    }
    .rates-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(215px, 100%), 1fr));
      gap: 12px;
      @media (max-width: 640px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 9px;
      }
      @media (max-width: 350px) {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .rate-tile {
      cursor: pointer;
      padding: 12px 14px;
      border-radius: 12px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      min-width: 0;
      transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
      &:hover {
        transform: translateY(-2px);
        border-color: #2563eb;
        box-shadow: 0 8px 18px rgba(37, 99, 235, 0.1);
      }
      &.gold { border-left: 4px solid #d97706; }
      &.silver { border-left: 4px solid #64748b; }
      @media (max-width: 640px) { padding: 10px; }
    }
    .rate-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      .metal-badge { font-size: 0.78rem; font-weight: 700; color: #334155; }
    }
    .rate-tile-actions {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }
    .tile-icon-btn {
      width: 26px;
      height: 26px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: #94a3b8;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background 0.15s ease, color 0.15s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &.edit:hover { background: #eff6ff; color: #2563eb; }
      &.delete:hover { background: #fef2f2; color: #dc2626; }
    }
    .rate-price {
      margin-top: 6px;
      font-size: 1.3rem;
      font-weight: 800;
      color: #0f172a;
      small { font-size: 0.78rem; color: #64748b; font-weight: 600; }
      @media (max-width: 640px) { font-size: 1.06rem; }
    }
    .rate-meta {
      margin-top: 4px;
      font-size: 0.74rem;
      color: #64748b;
      display: flex;
      gap: 5px;
      flex-wrap: wrap;
      @media (max-width: 640px) { font-size: 0.69rem; }
    }
    .rate-linked-ornaments {
      margin-top: 6px;
      padding-top: 5px;
      border-top: 1px dashed #e2e8f0;
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 0.71rem;
      font-weight: 600;
      color: #1e40af;
      min-width: 0;
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: #d97706; flex-shrink: 0; }
      span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
      @media (max-width: 1024px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      @media (max-width: 350px) { grid-template-columns: minmax(0, 1fr); }
    }
    .kpi-card {
      border-radius: 14px;
      padding: 16px 18px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05) !important;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
      min-width: 0;
      @media (max-width: 640px) { padding: 12px; gap: 8px; }
    }
    .kpi-top-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      > div:first-child { min-width: 0; }
    }
    .kpi-label {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      @media (max-width: 640px) { font-size: 0.67rem; }
    }
    .kpi-value {
      margin-top: 4px;
      font-size: 1.5rem;
      font-weight: 800;
      color: #0f172a;
      word-break: break-word;
      .due-tag { font-size: 0.75rem; color: #2563eb; }
      @media (max-width: 640px) { font-size: 1.08rem; }
    }
    .kpi-icon-circle {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      &.emerald { background: #ecfdf5; color: #059669; }
      &.blue { background: #eff6ff; color: #2563eb; }
      &.amber { background: #fffbeb; color: #d97706; }
      &.violet { background: #f5f3ff; color: #7c3aed; }
      @media (max-width: 640px) {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
    }
    .kpi-footer-meta {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      padding-top: 8px;
      border-top: 1px dashed #e2e8f0;
      font-size: 0.76rem;
      color: #475569;
      @media (max-width: 640px) { font-size: 0.69rem; padding-top: 6px; }
    }
    .charts-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: 16px;
      width: 100%;
      @media (max-width: 1120px) { grid-template-columns: minmax(0, 1fr); }
    }
    .ops-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
      gap: 16px;
      width: 100%;
      @media (max-width: 1220px) { grid-template-columns: minmax(0, 1fr); }
    }
    .rate-analytics-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
      gap: 16px;
      width: 100%;
      @media (max-width: 1220px) { grid-template-columns: minmax(0, 1fr); }
    }
    .rate-delta-row { margin-top: 4px; }
    .delta-pill {
      display: inline-flex; align-items: center; gap: 3px; padding: 2px 8px; border-radius: 999px;
      font-size: 0.72rem; font-weight: 700; white-space: nowrap;
      &.up { background: #dcfce7; color: #166534; }
      &.down { background: #fee2e2; color: #991b1b; }
      &.flat { background: #f1f5f9; color: #475569; }
    }
    .live-tag {
      margin-left: 5px; padding: 1px 6px; border-radius: 999px; background: #dbeafe;
      color: #1d4ed8; font-size: 0.65rem; font-weight: 800; vertical-align: middle;
    }
    .rate-panel-head { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }
    .rate-title-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .rate-heading-wrap {
      min-width: 0; width: 100%;
      h3 { margin: 0; font-size: 1.02rem; font-weight: 800; color: #0f172a; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; line-height: 1.3; }
      p { margin: 3px 0 0; font-size: 0.78rem; color: #64748b; }
    }
    .trend-dir-badge {
      display: inline-flex; align-items: center; gap: 3px; padding: 2px 9px; border-radius: 999px;
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 0.72rem; font-weight: 800;
      white-space: nowrap; flex-shrink: 0;
      .up-tri { color: #16a34a; }
      .dn-tri { color: #dc2626; }
    }
    .rate-chart-controls-grid {
      display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 10px; width: 100%; align-items: center;
      @media (max-width: 480px) { grid-template-columns: minmax(0, 1fr); }
    }
    .rate-smart-field { width: 100%; min-width: 0; }
    .rate-stats-strip {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 10px;
      @media (max-width: 780px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 340px) { grid-template-columns: minmax(0, 1fr); }
    }
    .rate-stat-pill {
      padding: 8px 11px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0; min-width: 0;
      span { display: block; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      strong { display: block; margin-top: 2px; font-size: 0.92rem; font-weight: 800; color: #0f172a; word-break: break-word; small { font-weight: 600; color: #64748b; } @media (max-width: 640px) { font-size: 0.84rem; } }
      &.up { background: #ecfdf5; border-color: #a7f3d0; strong { color: #047857; } }
      &.down { background: #fef2f2; border-color: #fecaca; strong { color: #b91c1c; } }
    }
    .rate-log-scroll { max-height: 360px; overflow: auto; }
    .rate-log-table { min-width: 560px !important; }
    .side-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }
    .panel-card {
      border-radius: 14px;
      padding: 18px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.04) !important;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      overflow: hidden;
      @media (max-width: 640px) { padding: 13px 14px; }
    }
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 12px;
      > div { flex: 1; min-width: 180px; }
      .action-btn { flex-shrink: 0; }
      h3 { margin: 0; font-size: 1.04rem; font-weight: 700; color: #1e3a8a; }
      p { margin: 2px 0 0; font-size: 0.8rem; color: #64748b; }
    }
    .summary-chips {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .mini-chip {
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 700;
      &.sales { background: #dcfce7; color: #166534; }
      &.purchase { background: #dbeafe; color: #1e40af; }
    }
    .chart-host {
      min-height: 290px;
      width: 100%;
      @media (max-width: 640px) { min-height: 240px; }
    }
    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
    }
    .erp-table {
      width: 100%;
      min-width: 680px;
      border-collapse: collapse;
      th, td {
        padding: 10px 12px;
        border-bottom: 1px solid #e2e8f0;
        text-align: left;
        font-size: 0.83rem;
        white-space: nowrap;
      }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr {
        transition: background-color 0.16s ease;
        &:hover { background: #eff6ff; }
      }
    }
    .v-badge {
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 800;
      &[data-type='SO'] { background: #dcfce7; color: #166534; }
      &[data-type='PO'] { background: #dbeafe; color: #1e40af; }
      &[data-type='SR'] { background: #fef3c7; color: #92400e; }
      &[data-type='PR'] { background: #fee2e2; color: #991b1b; }
    }
    .party-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .party-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 9px 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      > div { flex: 1; min-width: 140px; overflow-wrap: anywhere; }
      strong { display: block; font-size: 0.86rem; color: #0f172a; }
      .sub { font-size: 0.75rem; color: #64748b; }
    }
    .bal {
      font-weight: 800;
      font-size: 0.85rem;
      white-space: nowrap;
      flex-shrink: 0;
      &.dr { color: #059669; }
      &.cr { color: #dc2626; }
    }
    .stock-warn {
      font-weight: 700;
      font-size: 0.8rem;
      color: #b45309;
      background: #fef3c7;
      padding: 3px 9px;
      border-radius: 999px;
      white-space: nowrap;
      &.zero {
        background: #fee2e2;
        color: #991b1b;
      }
    }
    .low-stock-tools {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      @media (max-width: 640px) { width: 100%; justify-content: space-between; }
    }
    .low-thresh-select {
      width: 122px;
      --mat-form-field-container-height: 36px;
      --mat-form-field-container-vertical-padding: 6px;
      @media (max-width: 640px) { flex: 1; min-width: 120px; }
    }
    .low-stock-scroll {
      max-height: 290px;
      overflow-y: auto;
    }
    .empty-inline {
      padding: 18px;
      text-align: center;
      color: #64748b;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 10px;
      font-size: 0.86rem;
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.52);
      z-index: 1200;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .modal-card {
      width: 100%;
      max-width: 520px;
      background: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 24px 48px rgba(15, 23, 42, 0.25);
    }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; &:hover { color: #1e293b !important; } }
    .dialog-body { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
    .form-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      .span-2 { grid-column: span 2; }
      @media (max-width: 600px) {
        grid-template-columns: 1fr;
        .span-2 { grid-column: span 1; }
      }
    }
    .dialog-footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
    }
  `]
})
export class OrnamentsDashboardComponent implements OnInit, AfterViewInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  readonly authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('trendChartHost') trendChartHost?: ElementRef<HTMLDivElement>;
  @ViewChild('metalChartHost') metalChartHost?: ElementRef<HTMLDivElement>;
  @ViewChild('rateTrendChartHost') rateTrendChartHost?: ElementRef<HTMLDivElement>;

  private trendChart?: ApexCharts;
  private metalChart?: ApexCharts;
  private rateTrendChart?: ApexCharts;

  branches: BranchDto[] = [];
  branchSearch = '';
  rateFilterSearch = '';
  unitSearch = '';
  readonly displayUnitOptions = [
    { value: 1, label: 'Per 1 Gram (1g)' },
    { value: 10, label: 'Per 10 Gram (10g)' },
    { value: 1000, label: 'Per 1 Kg (1000g)' }
  ];
  rateFilterOptions: { label: string; value: string }[] = [];
  summary: OrnamentDashboardDto | null = null;
  loading = true;

  filterForm: FormGroup;
  rateChartForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      days: [14],
      lowStockBelowQty: [5]
    });

    this.rateChartForm = this.fb.group({
      selectionKey: ['METAL::Gold'],
      unitMultiplier: [1]
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({
      next: (list) => { this.branches = list || []; },
      error: () => {}
    });

    this.filterForm.valueChanges.subscribe(() => {
      this.loadDashboard();
    });

    this.rateChartForm.valueChanges.subscribe(() => {
      this.cdr.markForCheck();
      setTimeout(() => this.renderRateTrendChart(), 40);
    });

    this.loadDashboard();
  }

  ngAfterViewInit(): void {
    if (this.summary) {
      this.renderCharts();
    }
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  loadDashboard(): void {
    this.loading = true;
    const val = this.filterForm.getRawValue();
    this.ornService.getDashboardSummary({
      branchId: val.branchId || null,
      days: Number(val.days || 14),
      lowStockBelowQty: Number(val.lowStockBelowQty ?? 5)
    }).subscribe({
      next: (data) => {
        this.summary = data;
        this.syncRateFilterOptions();
        this.loading = false;
        this.cdr.markForCheck();
        setTimeout(() => this.renderCharts(), 60);
      },
      error: (err) => {
        this.loading = false;
        this.confirmDialog.alert('Dashboard Error', err?.error?.message || 'Unable to load Ornaments dashboard.', 'danger');
      }
    });
  }

  private destroyCharts(): void {
    if (this.trendChart) { this.trendChart.destroy(); this.trendChart = undefined; }
    if (this.metalChart) { this.metalChart.destroy(); this.metalChart = undefined; }
    if (this.rateTrendChart) { this.rateTrendChart.destroy(); this.rateTrendChart = undefined; }
  }

  get unitMultiplier(): number {
    return Number(this.rateChartForm?.get('unitMultiplier')?.value || 1);
  }

  get unitShortLabel(): string {
    const u = this.unitMultiplier;
    return u === 1000 ? 'Kg' : u === 10 ? '10g' : 'g';
  }

  private get allRateHistory(): OrnamentRateHistoryPointDto[] {
    return this.summary?.rateHistory || [];
  }

  get filteredRateHistoryAsc(): OrnamentRateHistoryPointDto[] {
    const key = String(this.rateChartForm?.get('selectionKey')?.value || 'ALL');
    const list = this.allRateHistory;
    if (key === 'ALL') return list;
    if (key.startsWith('METAL::')) {
      const metal = key.slice(7);
      return list.filter(r => r.metalType.toLowerCase() === metal.toLowerCase());
    }
    const [metal, purity] = key.split('::');
    return list.filter(r => r.metalType === metal && r.purity === purity);
  }

  get filteredRateHistoryDesc(): OrnamentRateHistoryPointDto[] {
    return [...this.filteredRateHistoryAsc].sort(
      (a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime()
    );
  }

  get selectedRateSeriesLabel(): string {
    const key = String(this.rateChartForm?.get('selectionKey')?.value || 'ALL');
    if (key === 'ALL') return 'All Metals';
    if (key.startsWith('METAL::')) return `All ${key.slice(7)}`;
    return key.replace('::', ' ');
  }

  get latestSelectedRate(): number {
    const list = this.filteredRateHistoryDesc;
    return list.length ? list[0].ratePerGram : 0;
  }

  get periodHighRate(): number {
    const list = this.filteredRateHistoryAsc;
    return list.length ? Math.max(...list.map(x => x.ratePerGram)) : 0;
  }

  get periodLowRate(): number {
    const list = this.filteredRateHistoryAsc;
    return list.length ? Math.min(...list.map(x => x.ratePerGram)) : 0;
  }

  get netPeriodDelta(): number {
    const asc = this.filteredRateHistoryAsc;
    if (asc.length === 0) return 0;
    const key = String(this.rateChartForm?.get('selectionKey')?.value || 'ALL');
    // If single purity or primary series: compare latest vs earliest in view
    const latestGroup = this.filteredRateHistoryDesc[0];
    const samePurity = asc.filter(x => x.metalType === latestGroup.metalType && x.purity === latestGroup.purity);
    if (samePurity.length >= 2) {
      return Number((samePurity[samePurity.length - 1].ratePerGram - samePurity[0].ratePerGram).toFixed(2));
    }
    if (key !== 'ALL' && samePurity.length === 1) {
      return samePurity[0].changeAmount;
    }
    return latestGroup.changeAmount;
  }

  get netPeriodDeltaPct(): number {
    const asc = this.filteredRateHistoryAsc;
    if (asc.length === 0) return 0;
    const latestGroup = this.filteredRateHistoryDesc[0];
    const samePurity = asc.filter(x => x.metalType === latestGroup.metalType && x.purity === latestGroup.purity);
    const baseRate = samePurity.length >= 2 ? samePurity[0].ratePerGram : latestGroup.previousRatePerGram;
    return baseRate > 0 ? Number(((this.netPeriodDelta / baseRate) * 100).toFixed(2)) : 0;
  }

  formatRateTileOrnaments(r: OrnamentMetalRateDto): string {
    const names = r.linkedItemNames || [];
    if (names.length === 0) return '';
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} (+${names.length - 2} more)`;
  }

  getLatestRateDelta(r: OrnamentMetalRateDto): OrnamentRateHistoryPointDto | null {
    const list = this.allRateHistory.filter(
      h => h.metalType.toLowerCase() === r.metalType.toLowerCase() && h.purity.toLowerCase() === r.purity.toLowerCase()
    );
    if (list.length === 0) return null;
    return list[list.length - 1];
  }

  private syncRateFilterOptions(): void {
    const hist = this.allRateHistory;
    const metals = Array.from(new Set(hist.map(h => h.metalType))).sort();
    const purities = Array.from(new Set(hist.map(h => `${h.metalType}::${h.purity}`)));

    const opts: { label: string; value: string }[] = [];
    metals.forEach(m => opts.push({ label: `All ${m} Purities`, value: `METAL::${m}` }));
    purities.forEach(k => {
      const [m, p] = k.split('::');
      opts.push({ label: `${m} • ${p}`, value: k });
    });
    opts.push({ label: 'All Metals & Purities', value: 'ALL' });
    this.rateFilterOptions = opts;

    const current = this.rateChartForm.get('selectionKey')?.value;
    if (!opts.some(o => o.value === current)) {
      const preferred = opts.find(o => o.value === 'METAL::Gold') || opts[0];
      if (preferred) {
        this.rateChartForm.patchValue({ selectionKey: preferred.value }, { emitEvent: false });
      }
    }
  }

  private formatIstRateTime(ts: number): string {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  }

  private esc(v: string | null | undefined): string {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private renderRateTrendChart(): void {
    if (this.rateTrendChart) {
      this.rateTrendChart.destroy();
      this.rateTrendChart = undefined;
    }
    const list = this.filteredRateHistoryAsc;
    if (!this.rateTrendChartHost?.nativeElement || list.length === 0) return;

    const mult = this.unitMultiplier;
    const unitLbl = this.unitShortLabel;

    const grouped = new Map<string, OrnamentRateHistoryPointDto[]>();
    for (const pt of list) {
      const k = `${pt.metalType} • ${pt.purity}`;
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k)!.push(pt);
    }

    const palette = ['#d97706', '#2563eb', '#059669', '#ea580c', '#7c3aed', '#0891b2'];
    const series = Array.from(grouped.entries()).map(([name, pts]) => ({
      name,
      data: pts.map(p => ({
        x: new Date(p.effectiveDate).getTime(),
        y: Number((p.ratePerGram * mult).toFixed(2)),
        meta: p
      }))
    }));

    this.rateTrendChart = new ApexCharts(this.rateTrendChartHost.nativeElement, {
      chart: {
        type: 'area',
        height: 280,
        toolbar: { show: false },
        zoom: { enabled: false },
        fontFamily: 'inherit'
      },
      colors: palette,
      stroke: { curve: 'smooth', width: 2.8 },
      markers: { size: 5, hover: { size: 7 } },
      fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.28, opacityTo: 0.03 } },
      dataLabels: { enabled: false },
      series,
      xaxis: {
        type: 'datetime',
        labels: {
          datetimeUTC: false,
          formatter: (_val: string, ts: number) => ts ? this.formatIstRateTime(ts) : ''
        }
      },
      yaxis: {
        labels: {
          formatter: (v: number) => `₹${v >= 100000 ? (v / 100000).toFixed(2) + 'L' : v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0)}`
        }
      },
      legend: { position: 'top' },
      tooltip: {
        shared: false,
        custom: ({ seriesIndex, dataPointIndex, w }: any) => {
          const point = w.config.series[seriesIndex]?.data?.[dataPointIndex];
          const meta: OrnamentRateHistoryPointDto | undefined = point?.meta;
          if (!meta) return '';
          const istLabel = this.formatIstRateTime(new Date(meta.effectiveDate).getTime());
          const scaledRate = (meta.ratePerGram * mult).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          const scaledDelta = (meta.changeAmount * mult).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          const arrow = meta.changeAmount > 0 ? '▲' : meta.changeAmount < 0 ? '▼' : '•';
          const deltaColor = meta.changeAmount > 0 ? '#16a34a' : meta.changeAmount < 0 ? '#dc2626' : '#64748b';
          const deltaText = meta.changeAmount === 0
            ? 'Base / Opening Rate'
            : `${arrow} ${meta.changeAmount > 0 ? '+' : ''}₹${scaledDelta} (${meta.changePercent > 0 ? '+' : ''}${meta.changePercent.toFixed(2)}%) vs prev`;
          return `
            <div style="padding:10px 12px;font-size:12px;line-height:1.45;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 4px 12px rgba(15,23,42,0.12);">
              <div style="font-weight:800;color:#1e3a8a;">${this.esc(meta.metalType)} ${this.esc(meta.purity)}</div>
              <div style="color:#64748b;font-size:11px;margin-bottom:4px;">${this.esc(istLabel)} IST</div>
              <div style="font-size:13.5px;font-weight:800;color:#0f172a;">₹ ${scaledRate} / ${this.esc(unitLbl)}</div>
              <div style="font-weight:700;color:${deltaColor};margin-top:2px;">${this.esc(deltaText)}</div>
              ${meta.updatedByName ? `<div style="color:#64748b;font-size:10.5px;margin-top:3px;">By: ${this.esc(meta.updatedByName)}</div>` : ''}
            </div>
          `;
        }
      }
    });
    this.rateTrendChart.render();
  }

  private renderCharts(): void {
    if (!this.summary) return;
    this.destroyCharts();
    this.renderRateTrendChart();

    if (this.trendChartHost?.nativeElement && this.summary.trendSeries.length > 0) {
      const labels = this.summary.trendSeries.map(p => p.label);
      const sales = this.summary.trendSeries.map(p => p.salesAmount);
      const purchases = this.summary.trendSeries.map(p => p.purchaseAmount);

      this.trendChart = new ApexCharts(this.trendChartHost.nativeElement, {
        chart: { type: 'area', height: 290, toolbar: { show: false }, fontFamily: 'inherit' },
        colors: ['#059669', '#2563eb'],
        stroke: { curve: 'smooth', width: 2.5 },
        fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.04 } },
        dataLabels: { enabled: false },
        series: [
          { name: 'Sales (SO)', data: sales },
          { name: 'Purchase (PO)', data: purchases }
        ],
        xaxis: { categories: labels },
        yaxis: {
          labels: {
            formatter: (v: number) => `₹${v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0)}`
          }
        },
        legend: { position: 'top' },
        tooltip: { y: { formatter: (v: number) => `₹ ${v.toLocaleString('en-IN')}` } }
      });
      this.trendChart.render();
    }

    if (this.metalChartHost?.nativeElement && this.summary.metalBreakdown.length > 0) {
      const labels = this.summary.metalBreakdown.map(m => `${m.metalLabel} (${m.totalNetWeightGrams}g)`);
      const values = this.summary.metalBreakdown.map(m => m.estimatedValue > 0 ? m.estimatedValue : m.totalNetWeightGrams);

      this.metalChart = new ApexCharts(this.metalChartHost.nativeElement, {
        chart: { type: 'donut', height: 290, fontFamily: 'inherit' },
        colors: ['#d97706', '#2563eb', '#64748b', '#059669', '#7c3aed', '#e11d48'],
        labels,
        series: values,
        legend: { position: 'bottom' },
        plotOptions: {
          pie: {
            donut: {
              size: '64%',
              labels: {
                show: true,
                total: {
                  show: true,
                  label: 'Vault Stock',
                  formatter: () => `₹${Math.round(this.summary?.totalVaultValuation || 0).toLocaleString('en-IN')}`
                }
              }
            }
          }
        }
      });
      this.metalChart.render();
    }
  }

  openRateModal(existing?: OrnamentMetalRateDto): void {
    const ref = this.dialog.open(OrnamentsRateDialogComponent, {
      width: 'min(820px, 96vw)',
      maxWidth: '96vw',
      data: {
        branchId: this.filterForm.get('branchId')?.value || null,
        existing: existing || null
      }
    });
    ref.afterClosed().subscribe((saved?: OrnamentMetalRateDto | null) => {
      if (saved) {
        this.confirmDialog.alert(
          'Rate Published',
          `${saved.metalType} ${saved.purity} updated to ₹${saved.ratePerGram}/g (₹${Math.round(saved.ratePerGram * 10).toLocaleString('en-IN')} per 10g).`,
          'success'
        );
        this.loadDashboard();
      }
    });
  }

  deleteRate(r: OrnamentMetalRateDto, event?: Event): void {
    event?.stopPropagation();
    this.confirmDialog
      .confirm(
        'Delete Metal Rate',
        `Remove ${r.metalType} • ${r.purity} (₹${r.ratePerGram}/g) from showroom board?`,
        'Delete',
        'Cancel',
        'danger'
      )
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.ornService.deleteRate(r.id).subscribe({
          next: () => {
            this.confirmDialog.alert('Rate Deleted', `${r.metalType} ${r.purity} rate removed.`, 'success');
            this.loadDashboard();
          },
          error: (err) => {
            this.confirmDialog.alert('Error', err?.error?.message || 'Failed to delete metal rate.', 'danger');
          }
        });
      });
  }

  goTo(route: string): void {
    this.router.navigate([route]);
  }

  formatNetWtBadge(netWt?: number | null): string {
    return `${Number(netWt || 0).toFixed(3)} g Net`;
  }

  openItemsModal(title: string, subtitle: string, badgeText: string, itemsText?: string | null, fallbackSummary?: string | null): void {
    this.dialog.open(OrnamentsItemsSummaryDialogComponent, {
      width: 'min(580px, 95vw)',
      maxWidth: '95vw',
      data: { title, subtitle, badgeText, itemsText, fallbackSummary }
    });
  }
}
