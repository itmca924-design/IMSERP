import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, debounceTime, firstValueFrom, forkJoin, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  OrnamentsService,
  OrnamentDailyStockSummaryDto,
  OrnamentItemStockTraceDto,
  OrnamentOldGoldExchangeRowDto,
  OrnamentOldGoldSummaryPagedDto,
  OrnamentPartyBillStatusDto,
  OrnamentPurityWeightSummaryDto,
  OrnamentRackStockSummaryDto,
  OrnamentStockAnalyticsItemDto,
  OrnamentStockMovementDto,
  OrnamentStockRegisterPagedDto,
  OrnamentStockVoucherSummaryDto
} from '../../core/services/ornaments.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';
import { OrnamentsStockAdjustDialogComponent } from './ornaments-stock-adjust-dialog.component';
import { OrnamentsStockTallyDialogComponent } from './ornaments-stock-tally-dialog.component';
import { OrnamentsLedgerPrintDialogComponent } from './ornaments-ledger-print-dialog.component';
import { OrnamentsItemsSummaryDialogComponent } from './ornaments-items-summary-dialog.component';
import {
  buildOrnamentBrandContext,
  openBrandedPrintWindow,
  openReturnNotePrintWindow,
  renderBrandLogoHtml,
  renderSignatoryFooterHtml
} from '../../core/utils/ornaments-print.util';

@Component({
  selector: 'app-ornaments-stock-register',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTabsModule,
    MatCheckboxModule,
    MatDialogModule,
    MatMenuModule,
    MatSortModule,
    MatPaginatorModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    LocalDatetimePipe,
    ResizableTableDirective,
    SelectSearchComponent,
    FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <!-- Top Control & Action Deck -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>analytics</mat-icon></div>
          <div>
            <h2 class="page-title">Stock Register, Sold-Out &amp; Flow Intelligence</h2>
            <p class="page-subtitle">
              Real-time Opening/IN/OUT/Closing audit, metal &amp; purity breakdown, physical audit adjustment, ageing alerts &amp; drill-down trail
            </p>
          </div>
        </div>
        <div class="header-actions" [formGroup]="filterForm">
          @if (branches.length > 0) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="branch-select">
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
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="thresh-select">
            <mat-label>Low Stock Limit</mat-label>
            <mat-select formControlName="lowStockBelowQty">
              <mat-option [value]="3">&lt; 3 Qty</mat-option>
              <mat-option [value]="5">&lt; 5 Qty</mat-option>
              <mat-option [value]="10">&lt; 10 Qty</mat-option>
              <mat-option [value]="15">&lt; 15 Qty</mat-option>
              <mat-option [value]="0">Catalog Level</mat-option>
            </mat-select>
          </mat-form-field>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openPhysicalTallyDialog()">
            <mat-icon>fact_check</mat-icon><span>Counter Tally</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="goTo('/ornaments/purchase')">
            <mat-icon>add_shopping_cart</mat-icon><span>New PO</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="exportActiveTabCsv()">
            <mat-icon>download</mat-icon><span>Export CSV</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="printActiveTabReport()">
            <mat-icon>print</mat-icon><span>Print Report</span>
          </button>
        </div>
      </div>

      <!-- 4 Responsive Stock & Flow KPI Cards -->
      <div class="kpi-grid">
        <mat-card class="kpi-card">
          <div class="kpi-top">
            <div>
              <span class="kpi-label">Active Vault Stock</span>
              <div class="kpi-value">{{ summary?.totalInStockQty ?? 0 }} pcs</div>
            </div>
            <div class="kpi-badge blue"><mat-icon>inventory_2</mat-icon></div>
          </div>
          <div class="kpi-meta">
            <span>{{ summary?.totalSkus ?? 0 }} Catalog Items</span>
            <span><strong>{{ (summary?.totalNetWeightGrams ?? 0) | number:'1.3-3' }} g</strong> &bull; &#8377; {{ (summary?.totalValuation ?? 0) | number:'1.0-0' }}</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card">
          <div class="kpi-top">
            <div>
              <span class="kpi-label">Stock Health &amp; Compliance Alerts</span>
              <div class="kpi-value warn-txt">{{ (summary?.lowStockCount ?? 0) + (summary?.outOfStockCount ?? 0) }} Attention</div>
            </div>
            <div class="kpi-badge amber"><mat-icon>warning_amber</mat-icon></div>
          </div>
          <div class="kpi-chips">
            <span class="health-chip healthy" [class.active]="filterForm.get('stockStatus')?.value === 'Healthy'" (click)="quickStatusFilter('Healthy')">
              Healthy: {{ summary?.healthyStockCount ?? 0 }}
            </span>
            <span class="health-chip low" [class.active]="filterForm.get('stockStatus')?.value === 'LowStock'" (click)="quickStatusFilter('LowStock')">
              Low: {{ summary?.lowStockCount ?? 0 }}
            </span>
            <span class="health-chip out" [class.active]="filterForm.get('stockStatus')?.value === 'OutOfStock'" (click)="quickStatusFilter('OutOfStock')">
              0 Qty: {{ summary?.outOfStockCount ?? 0 }}
            </span>
            <span class="health-chip slow" [class.active]="filterForm.get('stockStatus')?.value === 'SlowMoving'" (click)="quickStatusFilter('SlowMoving')">
              Slow 30d+: {{ summary?.slowMovingCount ?? 0 }}
            </span>
            <span class="health-chip huid" [class.active]="filterForm.get('stockStatus')?.value === 'MissingHuid'" (click)="quickStatusFilter('MissingHuid')">
              No HUID: {{ summary?.missingHuidCount ?? 0 }}
            </span>
          </div>
        </mat-card>

        <mat-card class="kpi-card">
          <div class="kpi-top">
            <div>
              <span class="kpi-label">Purchased IN (PO)</span>
              <div class="kpi-value in-txt"><span class="arrow-inline">&darr;</span> {{ summary?.totalPurchasedQty ?? 0 }} pcs</div>
            </div>
            <div class="kpi-badge green"><mat-icon>arrow_downward</mat-icon></div>
          </div>
          <div class="kpi-meta">
            <span>Total Net Wt IN: <strong>{{ (summary?.totalPurchasedNetWeight ?? 0) | number:'1.3-3' }} g</strong></span>
            <span>Sale Returns (SR): +{{ summary?.totalSaleReturnedQty ?? 0 }} pcs</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card">
          <div class="kpi-top">
            <div>
              <span class="kpi-label">Sold OUT (SO)</span>
              <div class="kpi-value out-txt"><span class="arrow-inline">&uarr;</span> {{ summary?.totalSoldOutQty ?? 0 }} pcs</div>
            </div>
            <div class="kpi-badge rose"><mat-icon>arrow_upward</mat-icon></div>
          </div>
          <div class="kpi-meta">
            <span>Total Net Wt Sold: <strong>{{ (summary?.totalSoldOutNetWeight ?? 0) | number:'1.3-3' }} g</strong></span>
            <span>Purchase Returns (PR): -{{ summary?.totalPurchaseReturnedQty ?? 0 }} pcs</span>
          </div>
        </mat-card>
      </div>

      <!-- Dynamic Metal & Purity Wise Weight Summary Strip -->
      @if (summary?.purityBreakdown?.length) {
        <mat-card class="purity-strip-card">
          <div class="purity-strip-head">
            <div class="purity-strip-title">
              <mat-icon>diamond</mat-icon>
              <span>Metal &amp; Purity Wise Vault Weight Breakdown (Click to filter)</span>
            </div>
            @if (filterForm.get('purity')?.value !== 'All') {
              <button type="button" color="primary" matButton="filled" class="action-btn mini-clear" (click)="filterForm.patchValue({ purity: 'All' })">
                <mat-icon>close</mat-icon><span>Clear Purity</span>
              </button>
            }
          </div>
          <div class="purity-chip-row">
            @for (pb of summary?.purityBreakdown ?? []; track pb.metalType + '::' + pb.purity) {
              <button
                type="button"
                class="purity-summary-chip"
                [class.selected]="filterForm.get('metalType')?.value === pb.metalType && filterForm.get('purity')?.value === pb.purity"
                (click)="togglePurityBreakdownChip(pb)">
                <span class="pb-label">{{ pb.metalType }} {{ pb.purity }}</span>
                <strong>{{ pb.totalNetWeightGrams | number:'1.3-3' }} g</strong>
                <span class="pb-meta">{{ pb.totalQty }} pcs &bull; {{ pb.itemCount }} SKU(s)</span>
              </button>
            }
          </div>
        </mat-card>
      }

      <!-- Dynamic Rack & Counter Wise Stock Summary Strip -->
      @if (summary?.rackBreakdown?.length) {
        <mat-card class="purity-strip-card">
          <div class="purity-strip-head">
            <div class="purity-strip-title">
              <mat-icon>shelves</mat-icon>
              <span>Rack / Counter / Safe Wise Vault Stock Breakdown (Click to filter)</span>
            </div>
            @if (filterForm.get('vaultLocation')?.value !== 'All') {
              <button type="button" color="primary" matButton="filled" class="action-btn mini-clear" (click)="filterForm.patchValue({ vaultLocation: 'All' })">
                <mat-icon>close</mat-icon><span>Clear Rack</span>
              </button>
            }
          </div>
          <div class="purity-chip-row">
            @for (rk of summary?.rackBreakdown ?? []; track rk.rackLabel) {
              @if (rk.rackLabel !== 'Unassigned Rack') {
                <button
                  type="button"
                  class="purity-summary-chip"
                  [class.selected]="filterForm.get('vaultLocation')?.value === rk.rackLabel"
                  (click)="toggleRackBreakdownChip(rk)">
                  <span class="pb-label">{{ rk.rackLabel }}</span>
                  <strong>{{ rk.totalNetWeightGrams | number:'1.3-3' }} g</strong>
                  <span class="pb-meta">{{ rk.totalQty }} pcs &bull; {{ rk.itemCount }} SKU(s)</span>
                </button>
              }
            }
          </div>
        </mat-card>
      }

      <!-- Global Multi-Tier Filter Strip -->
      <mat-card class="filter-card" [formGroup]="filterForm">
        <div class="filter-bar">
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
            <mat-label>Search ornament name, SKU, HUID, purity, vault or voucher...</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="search" placeholder="Gold Box Chain, ORN-, PO-, INV-, HUID..." />
            @if (filterForm.get('search')?.value) {
              <button type="button" mat-icon-button matSuffix aria-label="Clear search" (click)="filterForm.patchValue({ search: '' })">
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
            <mat-label>Metal Type</mat-label>
            <mat-select formControlName="metalType" (closed)="metalSearch = ''">
              <mat-option disabled class="select-search-option">
                <app-select-search [(searchText)]="metalSearch" placeholder="Search metal..."></app-select-search>
              </mat-option>
              @for (m of metalTypeOptions | filterOptions:metalSearch:['label','value']:filterForm.get('metalType')?.value:'value'; track m.value) {
                <mat-option [value]="m.value">{{ m.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
            <mat-label>Stock Health</mat-label>
            <mat-select formControlName="stockStatus">
              <mat-option value="All">All Items</mat-option>
              <mat-option value="Healthy">Healthy Stock</mat-option>
              <mat-option value="LowStock">Low Stock (Below Limit)</mat-option>
              <mat-option value="OutOfStock">Out of Stock (0 Qty)</mat-option>
              <mat-option value="SlowMoving">Slow Moving (30+ Days Unsold)</mat-option>
              <mat-option value="MissingHuid">Missing HUID Only</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date-field">
            <mat-label>From Date</mat-label>
            <input matInput type="date" formControlName="fromDate" />
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date-field">
            <mat-label>To Date</mat-label>
            <input matInput type="date" formControlName="toDate" />
          </mat-form-field>
        </div>

        <div class="filter-bar secondary-bar">
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="attr-field">
            <mat-label>Category</mat-label>
            <mat-select formControlName="categoryName" (closed)="categorySearch = ''">
              <mat-option disabled class="select-search-option">
                <app-select-search [(searchText)]="categorySearch" placeholder="Search category..."></app-select-search>
              </mat-option>
              <mat-option value="All">All Categories</mat-option>
              @for (c of categoryOptions | filterOptions:categorySearch:['label','value']:filterForm.get('categoryName')?.value:'value'; track c.value) {
                <mat-option [value]="c.value">{{ c.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="attr-field">
            <mat-label>Purity / Carat</mat-label>
            <mat-select formControlName="purity" (closed)="puritySearch = ''">
              <mat-option disabled class="select-search-option">
                <app-select-search [(searchText)]="puritySearch" placeholder="Search purity..."></app-select-search>
              </mat-option>
              <mat-option value="All">All Purities</mat-option>
              @for (p of purityOptions | filterOptions:puritySearch:['label','value']:filterForm.get('purity')?.value:'value'; track p.value) {
                <mat-option [value]="p.value">{{ p.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="attr-field">
            <mat-label>Rack / Vault / Tray</mat-label>
            <mat-select formControlName="vaultLocation" (closed)="vaultSearch = ''">
              <mat-option disabled class="select-search-option">
                <app-select-search [(searchText)]="vaultSearch" placeholder="Search rack / vault..."></app-select-search>
              </mat-option>
              <mat-option value="All">All Racks / Vaults</mat-option>
              @for (v of vaultOptions | filterOptions:vaultSearch:['label','value']:filterForm.get('vaultLocation')?.value:'value'; track v.value) {
                <mat-option [value]="v.value">{{ v.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="attr-field">
            <mat-label>Unsold Ageing</mat-label>
            <mat-select formControlName="minUnsoldDays">
              <mat-option [value]="0">Any Ageing</mat-option>
              <mat-option [value]="15">15+ Days Unsold</mat-option>
              <mat-option [value]="30">30+ Days Unsold (Slow)</mat-option>
              <mat-option [value]="60">60+ Days Unsold (Dead Alert)</mat-option>
              <mat-option [value]="90">90+ Days Unsold (Critical)</mat-option>
            </mat-select>
          </mat-form-field>

          <div class="checkbox-wrap">
            <mat-checkbox formControlName="missingHuidOnly" color="primary">
              Missing HUID Only ({{ summary?.missingHuidCount ?? 0 }})
            </mat-checkbox>
          </div>

          @if (hasActiveFilters) {
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="clearFilters()">
              <mat-icon>filter_alt_off</mat-icon><span>Reset Filters</span>
            </button>
          }
        </div>
      </mat-card>

      <mat-card class="main-card">
        <mat-tab-group [selectedIndex]="activeTab" (selectedIndexChange)="activeTab = $event">
          <!-- TAB 1: Complete Ornament Stock, Opening-to-Closing Audit, Ageing & Adjustments -->
          <mat-tab label="Ornament Stock Details ({{ itemsTotalCount }})">
            <div class="tab-body">
              <div class="grid-resize-hint">
                <mat-icon>swap_horiz</mat-icon>
                <span>
                  Click any ornament row to expand Invoice / PO breakdown &bull; Drag edges to resize &bull; Opening + IN - OUT = Closing Stock
                </span>
              </div>
              <div class="table-responsive">
                <table appResizableTable matSort (matSortChange)="onItemSort($event)" class="erp-table">
                  <thead>
                    <tr>
                      <th class="col-actions" style="width: 42px;"></th>
                      <th mat-sort-header="itemName">Ornament &amp; HUID</th>
                      <th mat-sort-header="purity">Metal / Purity / Rack</th>
                      <th mat-sort-header="currentQty">Live Stock &amp; Health</th>
                      <th mat-sort-header="periodClosingQty">Opening &rarr; IN/OUT &rarr; Closing</th>
                      <th mat-sort-header="currentNetWeight">Weight (G / St / Net)</th>
                      <th mat-sort-header="estimatedValuation">Rate &amp; Est. Value</th>
                      <th mat-sort-header="purchasedQty">Purchased IN (PO)</th>
                      <th mat-sort-header="soldOutQty">Sold OUT (SO)</th>
                      <th>Returns (SR / PR)</th>
                      <th mat-sort-header="unsoldDays">Ageing &amp; Last Activity</th>
                      <th class="col-actions">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (it of analyticsItems; track it.id) {
                      <tr class="expand-parent-row" [class.is-expanded]="expandedItemId === it.id" (click)="toggleItemExpand(it)">
                        <td class="expand-toggle-cell">
                          <button
                            type="button"
                            class="expand-chev-btn"
                            [class.rotated]="expandedItemId === it.id"
                            (click)="$event.stopPropagation(); toggleItemExpand(it)"
                            matTooltip="Expand PO purchases &amp; Sales Invoices for this ornament">
                            <mat-icon>chevron_right</mat-icon>
                          </button>
                        </td>
                        <td>
                          <strong>{{ it.itemName }}</strong>
                          <div class="sub">
                            {{ it.itemCode }}
                            @if (it.categoryName) { &bull; {{ it.categoryName }} }
                            @if (it.huidCode) {
                              &bull; <span class="huid-ok">HUID: {{ it.huidCode }}</span>
                            } @else {
                              &bull; <span class="huid-miss">No HUID</span>
                            }
                          </div>
                        </td>
                        <td>
                          <span class="purity-pill">{{ it.metalType }} {{ it.purity }}</span>
                          <div class="sub">
                            Rack: {{ it.locationVault || '-' }} &bull; GST {{ it.gstPercent }}%
                          </div>
                        </td>
                        <td>
                          <span class="qty-pill" [attr.data-health]="it.stockStatus">
                            <span class="dot"></span>
                            <strong>{{ it.currentQty }} {{ it.unit }}</strong>
                            <span>
                              {{ it.stockStatus === 'OutOfStock' ? '(Sold Out)' : it.stockStatus === 'LowStock' ? '(Low Stock)' : '(In Stock)' }}
                            </span>
                          </span>
                          <div class="sub">Reorder &le; {{ it.reorderLevelQty }} {{ it.unit }}</div>
                        </td>
                        <td>
                          <div class="audit-flow">
                            <span>Open: <strong>{{ it.openingQty ?? 0 }}</strong> ({{ (it.openingNetWeight ?? 0) | number:'1.3-3' }}g)</span>
                            <span class="sub">
                              IN +{{ (it.purchasedQty || 0) + (it.saleReturnedQty || 0) }} / OUT -{{ (it.soldOutQty || 0) + (it.purchaseReturnedQty || 0) }}
                              @if (it.adjustmentsNetQty) {
                                &bull; Adj {{ it.adjustmentsNetQty > 0 ? '+' + it.adjustmentsNetQty : it.adjustmentsNetQty }}
                              }
                            </span>
                            <span class="audit-close">
                              {{ summary?.hasPeriodRange ? 'Period Close:' : 'Closing:' }}
                              <strong>{{ it.periodClosingQty ?? it.currentQty }} {{ it.unit }}</strong>
                              ({{ (it.periodClosingNetWeight ?? it.currentNetWeight) | number:'1.3-3' }}g)
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>Net: {{ it.currentNetWeight | number:'1.3-3' }} g</strong>
                          <div class="sub">Gross: {{ it.currentGrossWeight | number:'1.3-3' }}g &bull; Stone: {{ it.currentStoneWeight | number:'1.3-3' }}g</div>
                        </td>
                        <td>
                          <strong>&#8377; {{ it.estimatedValuation | number:'1.2-2' }}</strong>
                          <div class="sub">&#64; &#8377;{{ it.ratePerGram | number:'1.2-2' }}/g &bull; Making: {{ it.makingChargeValue }} ({{ it.makingChargeType }})</div>
                        </td>
                        <td>
                          <span class="flow-pill in">
                            <mat-icon>arrow_downward</mat-icon>
                            <span>{{ it.purchasedQty }} {{ it.unit }}</span>
                          </span>
                          <div class="sub">{{ it.purchasedNetWeight | number:'1.3-3' }} g IN</div>
                        </td>
                        <td>
                          <span class="flow-pill out" [class.muted]="it.soldOutQty === 0">
                            <mat-icon>arrow_upward</mat-icon>
                            <span>{{ it.soldOutQty }} {{ it.unit }}</span>
                          </span>
                          <div class="sub">{{ it.soldOutNetWeight | number:'1.3-3' }} g Sold</div>
                        </td>
                        <td>
                          <div class="ret-stack">
                            <span class="ret-chip in">&darr; SR: {{ it.saleReturnedQty }}</span>
                            <span class="ret-chip out">&uarr; PR: {{ it.purchaseReturnedQty }}</span>
                          </div>
                        </td>
                        <td>
                          @if (it.unsoldDays !== null && it.unsoldDays !== undefined) {
                            <span class="age-badge" [class.dead]="it.unsoldDays >= 60" [class.slow]="it.unsoldDays >= 30 && it.unsoldDays < 60">
                              {{ it.unsoldDays }}d unsold
                            </span>
                          } @else {
                            <span class="sub">0 qty in vault</span>
                          }
                          @if (it.lastMovementDate) {
                            <div class="sub">{{ it.lastMovementDate | localDatetime:'datetime' }}</div>
                            <div class="sub">{{ it.lastMovementType }} &bull; {{ it.lastReferenceNumber }}</div>
                          } @else {
                            <div class="sub">No movements</div>
                          }
                        </td>
                        <td>
                          <div class="row-actions" (click)="$event.stopPropagation()">
                            <button type="button" mat-icon-button [matMenuTriggerFor]="stockMenu" matTooltip="Actions" aria-label="Vault Item Actions">
                              <mat-icon>more_vert</mat-icon>
                            </button>
                            <mat-menu #stockMenu="matMenu">
                              <button type="button" mat-menu-item (click)="inspectItemHistory(it)">
                                <mat-icon color="primary">timeline</mat-icon>
                                <span>Flow</span>
                              </button>
                              <button type="button" mat-menu-item (click)="openAdjustDialog(it)">
                                <mat-icon color="primary">tune</mat-icon>
                                <span>Adjust</span>
                              </button>
                            </mat-menu>
                          </div>
                        </td>
                      </tr>
                      <!-- Smooth Animated Expansion Panel Row -->
                      <tr class="expand-detail-row" [class.is-open]="expandedItemId === it.id">
                        <td colspan="12">
                          <div class="accordion-anim-wrap" [class.open]="expandedItemId === it.id">
                            <div class="accordion-anim-inner">
                              <div class="expand-panel-surface">
                                @if (traceLoadingItemId === it.id && !itemTraceCache[it.id]) {
                                  <div class="inline-trace-loader">
                                    <mat-spinner diameter="22"></mat-spinner>
                                    <span>Loading PO purchases, Sales Invoices &amp; party trail for {{ it.itemName }}...</span>
                                  </div>
                                } @else if (itemTraceCache[it.id]; as trace) {
                                  <div class="expand-panel-head">
                                    <div class="ep-title">
                                      <mat-icon>route</mat-icon>
                                      <span>{{ trace.itemName }} ({{ trace.itemCode }} &bull; {{ trace.metalType }} {{ trace.purity }}) &mdash; Source PO to Sold Invoice Trail</span>
                                    </div>
                                    <div class="ep-badges">
                                      <span class="ep-stat in">&darr; Total IN: +{{ trace.totalInQty }} {{ trace.unit }} ({{ trace.totalInNetWeight | number:'1.3-3' }} g)</span>
                                      <span class="ep-stat out">&uarr; Total OUT: -{{ trace.totalOutQty }} {{ trace.unit }} ({{ trace.totalOutNetWeight | number:'1.3-3' }} g)</span>
                                      <span class="ep-stat bal">Live Vault: {{ trace.currentQty }} {{ trace.unit }} ({{ trace.currentNetWeight | number:'1.3-3' }} g)</span>
                                    </div>
                                  </div>
                                  <div class="trace-split-grid">
                                    <!-- IN Sources -->
                                    <div class="trace-box in-box">
                                      <div class="trace-box-head">
                                        <mat-icon>arrow_downward</mat-icon>
                                        <strong>Stock IN Sources (Purchased PO / Sale Returns / Opening)</strong>
                                        <span class="trace-count">{{ trace.inMovements.length }}</span>
                                      </div>
                                      @if (trace.inMovements.length === 0) {
                                        <div class="trace-empty">No inward PO, Sale Return, or Opening records in this period.</div>
                                      } @else {
                                        <div class="nested-table-wrap">
                                          <table class="nested-table">
                                            <thead>
                                              <tr>
                                                <th>Date (IST)</th>
                                                <th>Voucher / Bill</th>
                                                <th>Supplier / Customer</th>
                                                <th>Qty &amp; Net Wt</th>
                                                <th>Rate &amp; Value</th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              @for (m of trace.inMovements; track m.id) {
                                                <tr>
                                                  <td>
                                                    <div>{{ m.movementDate | localDatetime:'datetime' }}</div>
                                                    <div class="sub">{{ m.movementType }}</div>
                                                  </td>
                                                  <td>
                                                    <div class="item-name-note-row">
                                                      <div class="item-name-info">
                                                        @if (canOpenVoucherPreview(m)) {
                                                          <button type="button" class="drill-link mini-drill" (click)="openVoucherPreview(m)">
                                                            <strong>{{ m.referenceNumber }}</strong>
                                                            <mat-icon>receipt_long</mat-icon>
                                                          </button>
                                                        } @else {
                                                          <strong>{{ m.referenceNumber }}</strong>
                                                        }
                                                        @if (m.linkedReferenceNumber) {
                                                          <div class="sub">{{ m.linkedReferenceNumber }}</div>
                                                        }
                                                      </div>
                                                      <button
                                                        type="button"
                                                        class="item-note-icon-btn"
                                                        [class.has-note]="!!m.notes"
                                                        (click)="$event.stopPropagation(); openTraceMovementNotePopup(it, m)"
                                                        [matTooltip]="m.notes ? 'View item notes & remarks' : 'View item movement details'">
                                                        <mat-icon>{{ m.notes ? 'sticky_note_2' : 'info' }}</mat-icon>
                                                      </button>
                                                    </div>
                                                  </td>
                                                  <td><strong>{{ m.partyName || '-' }}</strong></td>
                                                  <td class="in-txt">
                                                    <strong>+{{ m.qtyChange }} {{ trace.unit }}</strong>
                                                    <div class="sub">+{{ m.netWeightChange | number:'1.3-3' }} g</div>
                                                  </td>
                                                  <td>
                                                    <strong>&#8377; {{ (m.lineTotalAmount || 0) | number:'1.2-2' }}</strong>
                                                    <div class="sub">&#64; &#8377;{{ m.ratePerGram | number:'1.2-2' }}/g</div>
                                                  </td>
                                                </tr>
                                              }
                                            </tbody>
                                          </table>
                                        </div>
                                      }
                                    </div>

                                    <!-- OUT Destinations -->
                                    <div class="trace-box out-box">
                                      <div class="trace-box-head">
                                        <mat-icon>arrow_upward</mat-icon>
                                        <strong>Stock OUT Destinations (Sold Invoices / Purchase Returns)</strong>
                                        <span class="trace-count">{{ trace.outMovements.length }}</span>
                                      </div>
                                      @if (trace.outMovements.length === 0) {
                                        <div class="trace-empty">Not sold or returned yet in this period.</div>
                                      } @else {
                                        <div class="nested-table-wrap">
                                          <table class="nested-table">
                                            <thead>
                                              <tr>
                                                <th>Date (IST)</th>
                                                <th>Invoice / Return</th>
                                                <th>Customer / Supplier</th>
                                                <th>Qty &amp; Net Wt</th>
                                                <th>Rate &amp; Value</th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              @for (m of trace.outMovements; track m.id) {
                                                <tr>
                                                  <td>
                                                    <div>{{ m.movementDate | localDatetime:'datetime' }}</div>
                                                    <div class="sub">{{ m.movementType }}</div>
                                                  </td>
                                                  <td>
                                                    <div class="item-name-note-row">
                                                      <div class="item-name-info">
                                                        @if (canOpenVoucherPreview(m)) {
                                                          <button type="button" class="drill-link mini-drill" (click)="openVoucherPreview(m)">
                                                            <strong>{{ m.referenceNumber }}</strong>
                                                            <mat-icon>receipt_long</mat-icon>
                                                          </button>
                                                        } @else {
                                                          <strong>{{ m.referenceNumber }}</strong>
                                                        }
                                                        @if (m.linkedReferenceNumber) {
                                                          <div class="sub">{{ m.linkedReferenceNumber }}</div>
                                                        }
                                                      </div>
                                                      <button
                                                        type="button"
                                                        class="item-note-icon-btn"
                                                        [class.has-note]="!!m.notes"
                                                        (click)="$event.stopPropagation(); openTraceMovementNotePopup(it, m)"
                                                        [matTooltip]="m.notes ? 'View item notes & remarks' : 'View item movement details'">
                                                        <mat-icon>{{ m.notes ? 'sticky_note_2' : 'info' }}</mat-icon>
                                                      </button>
                                                    </div>
                                                  </td>
                                                  <td><strong>{{ m.partyName || '-' }}</strong></td>
                                                  <td class="out-txt">
                                                    <strong>{{ m.qtyChange }} {{ trace.unit }}</strong>
                                                    <div class="sub">{{ m.netWeightChange | number:'1.3-3' }} g</div>
                                                  </td>
                                                  <td>
                                                    <strong>&#8377; {{ (m.lineTotalAmount || 0) | number:'1.2-2' }}</strong>
                                                    <div class="sub">&#64; &#8377;{{ m.ratePerGram | number:'1.2-2' }}/g</div>
                                                  </td>
                                                </tr>
                                              }
                                            </tbody>
                                          </table>
                                        </div>
                                      }
                                    </div>
                                  </div>
                                }
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    }
                    @if (!loading && analyticsItems.length === 0) {
                      <tr><td colspan="12" class="empty-cell">No ornaments match your selected filters.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
              <mat-paginator
                [length]="itemsTotalCount"
                [pageIndex]="itemsPageNumber - 1"
                [pageSize]="itemsPageSize"
                [pageSizeOptions]="[10, 25, 50, 100]"
                showFirstLastButtons
                (page)="onItemsPage($event)">
              </mat-paginator>
            </div>
          </mat-tab>

          <!-- TAB 2: Date-Wise PO / SO / PR / SR Tracker (Clickable Date Drill-Down to Tab 3) -->
          <mat-tab label="Date-Wise PO / SO / PR / SR ({{ dailyTotalCount }})">
            <div class="tab-body">
              <div class="grid-resize-hint">
                <mat-icon>calendar_month</mat-icon>
                <span>Day-by-day summary in IST &bull; Click any Date to drill down into that day&apos;s IN / OUT Arrow Trail &bull; Hover Ornament Items for full list</span>
              </div>
              <div class="table-responsive">
                <table appResizableTable matSort (matSortChange)="onDailySort($event)" class="erp-table">
                  <thead>
                    <tr>
                      <th mat-sort-header="dateIst">Date (IST)</th>
                      <th mat-sort-header="poQty">PO Purchased (&darr; IN)</th>
                      <th mat-sort-header="soQty">SO Sold (&uarr; OUT)</th>
                      <th mat-sort-header="srQty">Sale Return (&darr; IN)</th>
                      <th mat-sort-header="prQty">Purchase Return (&uarr; OUT)</th>
                      <th mat-sort-header="netQtyDelta">Day Net Stock Change</th>
                      <th>Ornaments Moved</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (d of dailyRows; track d.dateIst) {
                      <tr>
                        <td>
                          <button type="button" class="drill-link" (click)="drillDownDateToTrail(d)" matTooltip="View all IN / OUT movements for {{ d.dateLabel }}">
                            <strong>{{ d.dateLabel }}</strong>
                            <mat-icon>open_in_new</mat-icon>
                          </button>
                        </td>
                        <td>
                          <span class="flow-pill in" [class.muted]="d.poQty === 0">
                            <mat-icon>arrow_downward</mat-icon>
                            <span>+{{ d.poQty }} pcs</span>
                          </span>
                          <div class="sub">{{ d.poBillsCount }} PO(s) &bull; {{ d.poNetWeight | number:'1.3-3' }} g</div>
                        </td>
                        <td>
                          <span class="flow-pill out" [class.muted]="d.soQty === 0">
                            <mat-icon>arrow_upward</mat-icon>
                            <span>-{{ d.soQty }} pcs</span>
                          </span>
                          <div class="sub">{{ d.soBillsCount }} Bill(s) &bull; {{ d.soNetWeight | number:'1.3-3' }} g</div>
                        </td>
                        <td>
                          <span class="flow-pill in" [class.muted]="d.srQty === 0">
                            <mat-icon>arrow_downward</mat-icon>
                            <span>+{{ d.srQty }} pcs</span>
                          </span>
                          <div class="sub">{{ d.srCount }} SR(s) &bull; {{ d.srNetWeight | number:'1.3-3' }} g</div>
                        </td>
                        <td>
                          <span class="flow-pill out" [class.muted]="d.prQty === 0">
                            <mat-icon>arrow_upward</mat-icon>
                            <span>-{{ d.prQty }} pcs</span>
                          </span>
                          <div class="sub">{{ d.prCount }} PR(s) &bull; {{ d.prNetWeight | number:'1.3-3' }} g</div>
                        </td>
                        <td>
                          <strong [class.in-txt]="d.netQtyDelta > 0" [class.out-txt]="d.netQtyDelta < 0">
                            {{ d.netQtyDelta >= 0 ? ('+' + d.netQtyDelta) : d.netQtyDelta }} pcs
                            ({{ d.netWeightDelta >= 0 ? ('+' + (d.netWeightDelta | number:'1.3-3')) : (d.netWeightDelta | number:'1.3-3') }} g)
                          </strong>
                        </td>
                        <td>
                          @if (d.itemsSummary) {
                            <button
                              type="button"
                              class="orn-items-trigger"
                              (click)="openDailyItemsModal(d)">
                              <mat-icon>format_list_numbered</mat-icon>
                              <span>{{ d.itemsSummary }}</span>
                            </button>
                          } @else {
                            <span>-</span>
                          }
                        </td>
                      </tr>
                    }
                    @if (!loading && dailyRows.length === 0) {
                      <tr><td colspan="7" class="empty-cell">No stock activity recorded in the selected date range.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
              <mat-paginator
                [length]="dailyTotalCount"
                [pageIndex]="dailyPageNumber - 1"
                [pageSize]="dailyPageSize"
                [pageSizeOptions]="[10, 25, 50, 100]"
                showFirstLastButtons
                (page)="onDailyPage($event)">
              </mat-paginator>
            </div>
          </mat-tab>

          <!-- TAB 3: Bill / Voucher-Wise Smart Expandable Trail + Flat Item Trail -->
          <mat-tab label="IN / OUT Arrow Trail ({{ trailViewMode === 'voucher' ? vouchersTotalCount : movementsTotalCount }})">
            <div class="tab-body">
              <div class="trail-bar" [formGroup]="filterForm">
                <div class="trail-controls-grid">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="trail-control-field">
                    <mat-label>Global Search</mat-label>
                    <mat-icon matPrefix>search</mat-icon>
                    <input matInput formControlName="trailSearch" placeholder="Voucher, supplier, customer, ornament, SKU, purity..." />
                    @if (filterForm.get('trailSearch')?.value) {
                      <button type="button" mat-icon-button matSuffix aria-label="Clear global search" (click)="filterForm.patchValue({ trailSearch: '' })">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </mat-form-field>

                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="trail-control-field">
                    <mat-label>Movement Type</mat-label>
                    <mat-select formControlName="movementType" panelWidth="" (closed)="movementSearch = ''">
                      <mat-option disabled class="select-search-option">
                        <app-select-search [(searchText)]="movementSearch" placeholder="Search movement type (PO, SO, SR, PR, Opening)..."></app-select-search>
                      </mat-option>
                      @for (opt of movementTypeOptions | filterOptions:movementSearch:['label','value']:filterForm.get('movementType')?.value:'value'; track opt.value) {
                        <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <div class="trail-mode-toggle">
                    <button
                      type="button"
                      class="mode-pill"
                      [class.active]="trailViewMode === 'voucher'"
                      (click)="setTrailViewMode('voucher')">
                      <mat-icon>receipt_long</mat-icon>
                      <span>Bill / PO Wise (Expandable)</span>
                    </button>
                    <button
                      type="button"
                      class="mode-pill"
                      [class.active]="trailViewMode === 'flat'"
                      (click)="setTrailViewMode('flat')">
                      <mat-icon>format_list_bulleted</mat-icon>
                      <span>Item Trail (Flat)</span>
                    </button>
                  </div>
                </div>
                @if (selectedItemFilterName) {
                  <div class="selected-item-chip">
                    <span>Filtered Item: <strong>{{ selectedItemFilterName }}</strong></span>
                    <button type="button" color="primary" matButton="filled" class="action-btn mini-clear" (click)="clearItemFilter()">
                      <mat-icon>close</mat-icon><span>Show All</span>
                    </button>
                  </div>
                }
              </div>

              @if (trailViewMode === 'voucher') {
                <div class="grid-resize-hint">
                  <mat-icon>expand_more</mat-icon>
                  <span>Click any Invoice / PO / Return row to smoothly expand all ornaments purchased or sold inside that bill</span>
                </div>
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onVoucherSort($event)" class="erp-table voucher-erp-table">
                    <thead>
                      <tr>
                        <th class="col-actions" style="width: 42px;"></th>
                        <th mat-sort-header="movementDate">Date (IST)</th>
                        <th>Direction &amp; Type</th>
                        <th mat-sort-header="referenceNumber">Invoice / PO (Preview)</th>
                        <th mat-sort-header="partyName">Supplier / Customer</th>
                        <th mat-sort-header="itemsCount">Ornaments in Bill</th>
                        <th mat-sort-header="totalQtyDelta">Total Qty &amp; Net Wt</th>
                        <th mat-sort-header="totalBillAmount">Bill Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (v of vouchers; track v.voucherKey) {
                        <tr class="expand-parent-row" [class.is-expanded]="expandedVoucherKey === v.voucherKey" (click)="toggleVoucherExpand(v)">
                          <td class="expand-toggle-cell">
                            <button
                              type="button"
                              class="expand-chev-btn"
                              [class.rotated]="expandedVoucherKey === v.voucherKey"
                              (click)="$event.stopPropagation(); toggleVoucherExpand(v)"
                              matTooltip="Expand all items inside {{ v.referenceNumber }}">
                              <mat-icon>chevron_right</mat-icon>
                            </button>
                          </td>
                          <td>{{ v.movementDate | localDatetime:'datetime' }}</td>
                          <td>
                            @if (v.direction === 'IN') {
                              <span class="flow-pill in">
                                <mat-icon>arrow_downward</mat-icon>
                                <span>IN &bull; {{ v.movementType }}</span>
                              </span>
                            } @else {
                              <span class="flow-pill out">
                                <mat-icon>arrow_upward</mat-icon>
                                <span>OUT &bull; {{ v.movementType }}</span>
                              </span>
                            }
                          </td>
                          <td (click)="$event.stopPropagation()">
                            @if (canOpenVoucherRef(v.referenceType, v.referenceId)) {
                              <button type="button" class="drill-link" (click)="openVoucherRefPreview(v.referenceType, v.referenceId, v.lines[0]?.ornamentItemId, v.lines[0]?.itemName, v.lines[0]?.itemCode)" matTooltip="Open bill / return note print preview">
                                <strong>{{ v.referenceNumber }}</strong>
                                <mat-icon>receipt_long</mat-icon>
                              </button>
                            } @else {
                              <strong>{{ v.referenceNumber }}</strong>
                            }
                            @if (v.linkedReferenceNumber) {
                              <div class="sub">{{ v.linkedReferenceNumber }}</div>
                            }
                          </td>
                          <td>
                            <strong>{{ v.partyName || '-' }}</strong>
                            @if (v.createdByName) {
                              <div class="sub">By: {{ v.createdByName }}</div>
                            }
                          </td>
                          <td>
                            <div class="voucher-items-cell">
                              <span class="items-count-chip">{{ v.itemsCount }} {{ v.itemsCount === 1 ? 'Item' : 'Items' }}</span>
                              <span class="sub">{{ v.itemsPreview }}</span>
                            </div>
                          </td>
                          <td [class.in-txt]="v.totalQtyDelta > 0" [class.out-txt]="v.totalQtyDelta < 0">
                            <strong>{{ v.totalQtyDelta > 0 ? '+' + v.totalQtyDelta : v.totalQtyDelta }} pcs</strong>
                            <div class="sub">{{ v.totalNetWeightDelta > 0 ? '+' + (v.totalNetWeightDelta | number:'1.3-3') : (v.totalNetWeightDelta | number:'1.3-3') }} g Net</div>
                          </td>
                          <td>
                            <strong>&#8377; {{ v.totalBillAmount | number:'1.2-2' }}</strong>
                          </td>
                        </tr>
                        <!-- Smooth Animated Nested Bill Items Row -->
                        <tr class="expand-detail-row" [class.is-open]="expandedVoucherKey === v.voucherKey">
                          <td colspan="8">
                            <div class="accordion-anim-wrap" [class.open]="expandedVoucherKey === v.voucherKey">
                              <div class="accordion-anim-inner">
                                <div class="expand-panel-surface">
                                  <div class="expand-panel-head">
                                    <div class="ep-title">
                                      <mat-icon>inventory_2</mat-icon>
                                      <span>{{ v.referenceNumber }} &bull; {{ v.partyName || 'Vault Movement' }} ({{ v.itemsCount }} {{ v.itemsCount === 1 ? 'Ornament' : 'Ornaments' }})</span>
                                    </div>
                                    <div class="ep-badges">
                                      <span class="ep-stat" [class.in]="v.direction === 'IN'" [class.out]="v.direction !== 'IN'">
                                        Qty Delta: {{ v.totalQtyDelta > 0 ? '+' + v.totalQtyDelta : v.totalQtyDelta }} pcs &bull; {{ v.totalNetWeightDelta > 0 ? '+' + (v.totalNetWeightDelta | number:'1.3-3') : (v.totalNetWeightDelta | number:'1.3-3') }} g Net
                                      </span>
                                      @if (canOpenVoucherRef(v.referenceType, v.referenceId)) {
                                        <button type="button" color="primary" matButton="filled" class="action-btn mini-clear" (click)="openVoucherRefPreview(v.referenceType, v.referenceId, v.lines[0]?.ornamentItemId, v.lines[0]?.itemName, v.lines[0]?.itemCode)" matTooltip="Print / View Bill">
                                          <mat-icon>print</mat-icon><span>Bill</span>
                                        </button>
                                      }
                                    </div>
                                  </div>
                                  <div class="nested-table-wrap">
                                    <table class="nested-table">
                                      <thead>
                                        <tr>
                                          <th style="width: 36px;">#</th>
                                          <th>Ornament &amp; SKU</th>
                                          <th>Metal &amp; Purity</th>
                                          <th>Qty Delta</th>
                                          <th>Gross / Net Wt Delta (g)</th>
                                          <th>Rate / g &amp; Line Value</th>
                                          <th>Closing Vault Stock</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        @for (ln of v.lines; track ln.movementId; let idx = $index) {
                                          <tr>
                                            <td>{{ idx + 1 }}</td>
                                            <td>
                                              <div class="item-name-note-row">
                                                <div class="item-name-info">
                                                  <strong>{{ ln.itemName }}</strong>
                                                  <div class="sub">
                                                    {{ ln.itemCode }}
                                                    @if (ln.locationVault) { &bull; Rack: {{ ln.locationVault }} }
                                                  </div>
                                                </div>
                                                <button
                                                  type="button"
                                                  class="item-note-icon-btn"
                                                  [class.has-note]="!!ln.notes"
                                                  (click)="$event.stopPropagation(); openVoucherLineNotePopup(v, ln)"
                                                  [matTooltip]="ln.notes ? 'View item notes & remarks' : 'View item movement details'">
                                                  <mat-icon>{{ ln.notes ? 'sticky_note_2' : 'info' }}</mat-icon>
                                                </button>
                                              </div>
                                            </td>
                                            <td><span class="purity-pill">{{ ln.metalType }} {{ ln.purity }}</span></td>
                                            <td [class.in-txt]="ln.qtyChange > 0" [class.out-txt]="ln.qtyChange < 0">
                                              <strong>{{ ln.qtyChange > 0 ? '+' + ln.qtyChange : ln.qtyChange }}</strong>
                                            </td>
                                            <td>
                                              <strong>{{ ln.netWeightChange > 0 ? '+' + (ln.netWeightChange | number:'1.3-3') : (ln.netWeightChange | number:'1.3-3') }} g Net</strong>
                                              <div class="sub">Gross: {{ ln.grossWeightChange > 0 ? '+' + (ln.grossWeightChange | number:'1.3-3') : (ln.grossWeightChange | number:'1.3-3') }} g</div>
                                            </td>
                                            <td>
                                              <strong>&#8377; {{ ln.lineTotalAmount | number:'1.2-2' }}</strong>
                                              <div class="sub">&#64; &#8377;{{ ln.ratePerGram | number:'1.2-2' }}/g</div>
                                            </td>
                                            <td><strong>{{ ln.balanceQty }} pcs</strong> &bull; {{ ln.balanceNetWeight | number:'1.3-3' }} g</td>
                                          </tr>
                                        }
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      }
                      @if (!loading && vouchers.length === 0) {
                        <tr><td colspan="8" class="empty-cell">No vouchers / bills match the selected filters.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator
                  [length]="vouchersTotalCount"
                  [pageIndex]="vouchersPageNumber - 1"
                  [pageSize]="vouchersPageSize"
                  [pageSizeOptions]="[10, 25, 50, 100]"
                  showFirstLastButtons
                  (page)="onVoucherPage($event)">
                </mat-paginator>
              } @else {
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onMovementSort($event)" class="erp-table flat-erp-table">
                    <thead>
                      <tr>
                        <th mat-sort-header="movementDate">Date (IST)</th>
                        <th mat-sort-header="movementType">Direction &amp; Type</th>
                        <th mat-sort-header="referenceNumber">Voucher / Ref (Preview)</th>
                        <th>Party &amp; Linked Bill</th>
                        <th mat-sort-header="itemName">Ornament &amp; Purity</th>
                        <th mat-sort-header="qtyChange">Qty Delta</th>
                        <th mat-sort-header="netWeightChange">Net Wt Delta (g)</th>
                        <th>Rate &amp; Value</th>
                        <th mat-sort-header="balanceNetWeight">Closing Vault Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of movements; track m.id) {
                        <tr>
                          <td>{{ m.movementDate | localDatetime:'datetime' }}</td>
                          <td>
                            @if (isInMovement(m)) {
                              <span class="flow-pill in">
                                <mat-icon>arrow_downward</mat-icon>
                                <span>IN &bull; {{ m.movementType }}</span>
                              </span>
                            } @else {
                              <span class="flow-pill out">
                                <mat-icon>arrow_upward</mat-icon>
                                <span>OUT &bull; {{ m.movementType }}</span>
                              </span>
                            }
                          </td>
                          <td>
                            @if (canOpenVoucherPreview(m)) {
                              <button type="button" class="drill-link" (click)="openVoucherPreview(m)" matTooltip="Open bill / return note print preview">
                                <strong>{{ m.referenceNumber }}</strong>
                                <mat-icon>receipt_long</mat-icon>
                              </button>
                            } @else {
                              <strong>{{ m.referenceNumber }}</strong>
                            }
                          </td>
                          <td>
                            <strong>{{ m.partyName || '-' }}</strong>
                            @if (m.linkedReferenceNumber) {
                              <div class="sub">{{ m.linkedReferenceNumber }}</div>
                            }
                          </td>
                          <td>
                            <div class="item-name-note-row">
                              <div class="item-name-info">
                                <strong>{{ m.itemName }}</strong>
                                <div class="sub">
                                  {{ m.itemCode }} &bull; {{ m.purity }}
                                  @if (m.locationVault) { &bull; Rack: {{ m.locationVault }} }
                                </div>
                              </div>
                              <button
                                type="button"
                                class="item-note-icon-btn"
                                [class.has-note]="!!m.notes"
                                (click)="$event.stopPropagation(); openMovementNotePopup(m)"
                                [matTooltip]="m.notes ? 'View item notes & remarks' : 'View item movement details'">
                                <mat-icon>{{ m.notes ? 'sticky_note_2' : 'info' }}</mat-icon>
                              </button>
                            </div>
                          </td>
                          <td [class.in-txt]="m.qtyChange > 0" [class.out-txt]="m.qtyChange < 0">
                            <strong>{{ m.qtyChange > 0 ? '+' + m.qtyChange : m.qtyChange }}</strong>
                          </td>
                          <td [class.in-txt]="m.netWeightChange > 0" [class.out-txt]="m.netWeightChange < 0">
                            <strong>{{ m.netWeightChange > 0 ? '+' + (m.netWeightChange | number:'1.3-3') : (m.netWeightChange | number:'1.3-3') }}</strong>
                          </td>
                          <td>
                            <strong>&#8377; {{ (m.lineTotalAmount || 0) | number:'1.2-2' }}</strong>
                            <div class="sub">&#64; &#8377;{{ m.ratePerGram | number:'1.2-2' }}/g</div>
                          </td>
                          <td><strong>{{ m.balanceQty }} pcs</strong> &bull; {{ m.balanceNetWeight | number:'1.3-3' }} g</td>
                        </tr>
                      }
                      @if (!loading && movements.length === 0) {
                        <tr><td colspan="9" class="empty-cell">No movement records match the selected filters.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator
                  [length]="movementsTotalCount"
                  [pageIndex]="movementsPageNumber - 1"
                  [pageSize]="movementsPageSize"
                  [pageSizeOptions]="[10, 25, 50, 100]"
                  showFirstLastButtons
                  (page)="onMovementPage($event)">
                </mat-paginator>
              }
            </div>
          </mat-tab>

          <!-- TAB 4: OLD GOLD EXCHANGE REGISTER -->
          <mat-tab label="Old Gold Exchange ({{ oldGoldTotalCount }})">
            <div class="tab-body">
              <div class="old-gold-banner">
                <div class="og-stat">
                  <span>Total Old Gold Received</span>
                  <strong>{{ (oldGoldSummary?.totalOldGoldWeightGrams ?? 0) | number:'1.3-3' }} g</strong>
                </div>
                <div class="og-stat">
                  <span>Total Exchange Value Deducted</span>
                  <strong>&#8377; {{ (oldGoldSummary?.totalOldGoldAmount ?? 0) | number:'1.2-2' }}</strong>
                </div>
                <div class="og-stat">
                  <span>Bills with Old Gold</span>
                  <strong>{{ oldGoldTotalCount }} Invoices</strong>
                </div>
              </div>

              <div class="table-responsive">
                <table appResizableTable matSort (matSortChange)="onOldGoldSort($event)" class="erp-table flat-erp-table">
                  <thead>
                    <tr>
                      <th mat-sort-header="orderDate">Date (IST)</th>
                      <th mat-sort-header="invoiceNumber">Invoice (Preview)</th>
                      <th mat-sort-header="customerName">Customer</th>
                      <th mat-sort-header="oldGoldWeightGrams">Old Gold Weight (g)</th>
                      <th mat-sort-header="oldGoldAmount">Exchange Value (&#8377;)</th>
                      <th>Bill Grand Total</th>
                      <th>Salesperson &amp; Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (og of oldGoldRows; track og.salesOrderId) {
                      <tr>
                        <td>{{ og.orderDate | localDatetime:'datetime' }}</td>
                        <td>
                          <button type="button" class="drill-link" (click)="openVoucherRefPreview('SalesOrder', og.salesOrderId)" matTooltip="View invoice print">
                            <strong>{{ og.invoiceNumber }}</strong>
                            <mat-icon>receipt_long</mat-icon>
                          </button>
                          <div class="sub">{{ og.soNumber }}</div>
                        </td>
                        <td>
                          <strong>{{ og.customerName }}</strong>
                          @if (og.customerMobile) {
                            <div class="sub">{{ og.customerMobile }}</div>
                          }
                        </td>
                        <td>
                          <span class="flow-pill in">
                            <mat-icon>arrow_downward</mat-icon>
                            <span>+{{ og.oldGoldWeightGrams | number:'1.3-3' }} g</span>
                          </span>
                        </td>
                        <td><strong>&#8377; {{ og.oldGoldAmount | number:'1.2-2' }}</strong></td>
                        <td>&#8377; {{ og.billGrandTotal | number:'1.2-2' }}</td>
                        <td>
                          <div>{{ og.salesPersonName || '-' }}</div>
                          @if (og.remarks) {
                            <div class="sub">{{ og.remarks }}</div>
                          }
                        </td>
                      </tr>
                    }
                    @if (!loading && oldGoldRows.length === 0) {
                      <tr><td colspan="7" class="empty-cell">No Old Gold Exchange transactions recorded in this period.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
              <mat-paginator
                [length]="oldGoldTotalCount"
                [pageIndex]="oldGoldPageNumber - 1"
                [pageSize]="oldGoldPageSize"
                [pageSizeOptions]="[10, 25, 50, 100]"
                showFirstLastButtons
                (page)="onOldGoldPage($event)">
              </mat-paginator>
            </div>
          </mat-tab>
        </mat-tab-group>
      </mat-card>

      <!-- Item Notes & Movement Details Popup (Light-Blue Gradient Header Standard) -->
      @if (activeNoteModal; as nm) {
        <div class="note-modal-backdrop" (click)="closeNotePopup()">
          <div class="note-modal-card" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" aria-label="Ornament Item Notes &amp; Details">
            <div class="note-modal-header">
              <div class="note-modal-head-left">
                <div class="note-modal-icon-box">
                  <mat-icon>sticky_note_2</mat-icon>
                </div>
                <div class="note-modal-title-wrap">
                  <h3>{{ nm.itemName }}</h3>
                  <p>
                    {{ nm.itemCode }} &bull;
                    <strong>{{ nm.metalType }} {{ nm.purity }}</strong> &bull;
                    <span>{{ nm.movementDate | localDatetime:'datetime' }}</span>
                  </p>
                </div>
              </div>
              <button type="button" class="note-modal-close-btn" (click)="closeNotePopup()" aria-label="Close popup">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="note-modal-body">
              <div class="note-highlight-box" [class.is-empty]="!nm.notes">
                <div class="note-highlight-label">
                  <mat-icon>notes</mat-icon>
                  <span>Item Notes / Voucher Remarks</span>
                </div>
                <div class="note-highlight-text">{{ nm.notes || 'No custom notes or remarks were recorded for this entry.' }}</div>
              </div>

              <div class="note-detail-grid">
                <div class="note-detail-cell">
                  <span class="nd-label">Voucher / Bill Ref</span>
                  <span class="nd-val">
                    {{ nm.referenceNumber }}
                    <span class="flow-pill inline-flow" [class.in]="nm.direction === 'IN'" [class.out]="nm.direction !== 'IN'">
                      {{ nm.direction }} &bull; {{ nm.movementType }}
                    </span>
                  </span>
                </div>
                <div class="note-detail-cell">
                  <span class="nd-label">Party / Counterparty</span>
                  <span class="nd-val">
                    {{ nm.partyName || '-' }}
                    @if (nm.linkedReferenceNumber) {
                      <span class="sub">({{ nm.linkedReferenceNumber }})</span>
                    }
                  </span>
                </div>
                <div class="note-detail-cell">
                  <span class="nd-label">Qty &amp; Weight Delta</span>
                  <span class="nd-val" [class.in-txt]="nm.qtyChange > 0" [class.out-txt]="nm.qtyChange < 0">
                    {{ nm.qtyChange > 0 ? '+' + nm.qtyChange : nm.qtyChange }} pcs &bull;
                    {{ nm.netWeightChange > 0 ? '+' + (nm.netWeightChange | number:'1.3-3') : (nm.netWeightChange | number:'1.3-3') }} g Net
                    <span class="sub">(Gross: {{ nm.grossWeightChange > 0 ? '+' + (nm.grossWeightChange | number:'1.3-3') : (nm.grossWeightChange | number:'1.3-3') }} g)</span>
                  </span>
                </div>
                <div class="note-detail-cell">
                  <span class="nd-label">Rate &amp; Line Value</span>
                  <span class="nd-val">
                    &#8377; {{ (nm.lineTotalAmount || 0) | number:'1.2-2' }}
                    <span class="sub">(&#64; &#8377;{{ (nm.ratePerGram || 0) | number:'1.2-2' }}/g)</span>
                  </span>
                </div>
                <div class="note-detail-cell">
                  <span class="nd-label">Closing Vault Stock</span>
                  <span class="nd-val">{{ nm.balanceQty }} pcs &bull; {{ nm.balanceNetWeight | number:'1.3-3' }} g Net</span>
                </div>
                <div class="note-detail-cell">
                  <span class="nd-label">Recorded By</span>
                  <span class="nd-val">{{ nm.createdByName || 'System' }}</span>
                </div>
              </div>
            </div>

            <div class="note-modal-footer">
              @if (canOpenVoucherRef(nm.referenceType, nm.referenceId)) {
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="previewFromNoteModal(nm)" matTooltip="Print / View Bill">
                  <mat-icon>print</mat-icon><span>Bill</span>
                </button>
              }
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="closeNotePopup()">
                <mat-icon>check</mat-icon><span>Close</span>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .page-container { padding: 0 0 40px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px; }
    .page-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px; padding: 16px 20px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; }
    .header-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .header-icon-box { width: 46px; height: 46px; border-radius: 12px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .page-title { margin: 0; font-size: 1.32rem; font-weight: 800; color: #1e3a8a; }
    .page-subtitle { margin: 2px 0 0; font-size: 0.84rem; color: #64748b; }
    .header-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .branch-select { min-width: 245px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .thresh-select { width: 140px; @media (max-width: 640px) { width: 100%; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .row-btn { min-height: 32px !important; padding: 0 12px !important; font-size: 0.76rem !important; }
    .kpi-grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px;
      @media (max-width: 1024px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      @media (max-width: 350px) { grid-template-columns: minmax(0, 1fr); }
    }
    .kpi-card {
      border-radius: 14px; padding: 15px 18px; border: 1px solid #e2e8f0; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; min-width: 0;
      @media (max-width: 640px) { padding: 11px 12px; gap: 8px; }
    }
    .kpi-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; > div:first-child { min-width: 0; } }
    .kpi-label { font-size: 0.75rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; @media (max-width: 640px) { font-size: 0.65rem; } }
    .kpi-value { font-size: 1.45rem; font-weight: 800; color: #0f172a; margin-top: 2px; line-height: 1.2; word-break: break-word; @media (max-width: 640px) { font-size: 1.12rem; } }
    .kpi-badge {
      width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      &.blue { background: #dbeafe; color: #1d4ed8; }
      &.amber { background: #fef3c7; color: #b45309; }
      &.green { background: #dcfce7; color: #15803d; }
      &.rose { background: #fee2e2; color: #b91c1c; }
      @media (max-width: 640px) { width: 32px; height: 32px; border-radius: 8px; mat-icon { font-size: 18px; width: 18px; height: 18px; } }
    }
    .kpi-meta { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; font-size: 0.76rem; color: #475569; border-top: 1px solid #f1f5f9; padding-top: 8px; @media (max-width: 640px) { font-size: 0.68rem; padding-top: 6px; } }
    .kpi-chips { display: flex; flex-wrap: wrap; gap: 6px; border-top: 1px solid #f1f5f9; padding-top: 8px; }
    .health-chip { cursor: pointer; padding: 2px 9px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; border: 1px solid transparent; transition: all 0.15s ease;
      &.healthy { background: #dcfce7; color: #166534; }
      &.low { background: #fef3c7; color: #92400e; }
      &.out { background: #fee2e2; color: #991b1b; }
      &.slow { background: #fff7ed; color: #c2410c; }
      &.huid { background: #f3e8ff; color: #6b21a8; }
      &.active { border-color: #1e3a8a; box-shadow: 0 0 0 1px #1e3a8a; }
    }
    .purity-strip-card { border-radius: 14px; padding: 12px 16px; border: 1px solid #dbeafe; background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%); display: flex; flex-direction: column; gap: 10px; }
    .purity-strip-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .purity-strip-title { display: inline-flex; align-items: center; gap: 7px; font-size: 0.8rem; font-weight: 800; color: #1e3a8a;
      mat-icon { font-size: 18px !important; width: 18px !important; height: 18px !important; color: #2563eb; }
    }
    .purity-chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .purity-summary-chip {
      cursor: pointer; display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px;
      border-radius: 999px; border: 1px solid #bfdbfe; background: #ffffff; color: #0f172a;
      font-size: 0.78rem; transition: all 0.16s ease;
      .pb-label { font-weight: 700; color: #1e3a8a; }
      .pb-meta { font-size: 0.72rem; color: #64748b; }
      &:hover { border-color: #2563eb; background: #eff6ff; }
      &.selected { background: #2563eb; border-color: #1d4ed8; color: #ffffff; .pb-label, .pb-meta { color: #eff6ff; } }
    }
    .filter-card { border-radius: 14px; padding: 14px 16px; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 10px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .secondary-bar { padding-top: 4px; border-top: 1px dashed #e2e8f0; }
    .search-field { flex: 1 1 250px; min-width: 220px; }
    .compact-field { min-width: 170px; @media (max-width: 640px) { width: 100%; } }
    .attr-field { flex: 1 1 160px; min-width: 155px; @media (max-width: 640px) { width: 100%; } }
    .date-field { width: 155px; @media (max-width: 640px) { width: 100%; } }
    .checkbox-wrap { display: flex; align-items: center; padding: 0 4px; }
    .main-card { border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; }
    .tab-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
    .trail-bar { display: flex; flex-direction: column; gap: 10px; width: 100%; }
    .trail-controls-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) auto; gap: 12px; width: 100%; align-items: center; @media (max-width: 960px) { grid-template-columns: minmax(0, 1fr); } }
    .trail-control-field { width: 100%; min-width: 0; }
    .trail-mode-toggle {
      display: inline-flex; align-items: center; padding: 4px; gap: 4px;
      background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; width: fit-content;
      @media (max-width: 640px) { width: 100%; .mode-pill { flex: 1; justify-content: center; } }
    }
    .mode-pill {
      appearance: none; border: none; background: transparent; color: #475569;
      border-radius: 999px; padding: 7px 14px; font-size: 0.78rem; font-weight: 700;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap;
      transition: all 0.2s cubic-bezier(0.22, 1, 0.36, 1);
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &.active { background: #2563eb; color: #ffffff; box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28); }
      &:hover:not(.active) { background: #e2e8f0; color: #0f172a; }
    }
    .voucher-items-cell { display: flex; flex-direction: column; gap: 3px; min-width: 0; max-width: 280px; white-space: normal; }
    .items-count-chip {
      display: inline-block; width: fit-content; padding: 1px 8px; border-radius: 999px;
      font-size: 0.7rem; font-weight: 800; color: #1d4ed8; background: #eff6ff; border: 1px solid #bfdbfe;
    }

    /* Smooth GPU-Accelerated Accordion Expansion Styles */
    .expand-parent-row {
      cursor: pointer;
      &.is-expanded {
        background: #eff6ff !important;
        td { border-bottom-color: #bfdbfe !important; }
      }
    }
    .expand-toggle-cell { text-align: center !important; padding: 6px 8px !important; }
    .expand-chev-btn {
      width: 28px; height: 28px; border-radius: 50%; border: 1px solid #cbd5e1; background: #ffffff;
      color: #1e3a8a; display: inline-flex; align-items: center; justify-content: center;
      cursor: pointer; padding: 0; transition: all 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      mat-icon { font-size: 18px; width: 18px; height: 18px; transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1); }
      &:hover { border-color: #2563eb; background: #eff6ff; }
      &.rotated {
        background: #2563eb; border-color: #1d4ed8; color: #ffffff;
        mat-icon { transform: rotate(90deg); }
      }
    }
    .expand-detail-row {
      background: #f8fafc !important;
      &:hover { background: #f8fafc !important; }
      > td {
        padding: 0 !important;
        border-bottom: none !important;
        white-space: normal !important;
      }
      &.is-open > td {
        border-bottom: 1px solid #cbd5e1 !important;
      }
    }
    .accordion-anim-wrap {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      transition: grid-template-rows 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
      &.open {
        grid-template-rows: 1fr;
        opacity: 1;
      }
    }
    .accordion-anim-inner {
      overflow: hidden;
      min-height: 0;
      transform: translateY(-6px);
      transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .accordion-anim-wrap.open .accordion-anim-inner {
      transform: translateY(0);
    }
    .expand-panel-surface {
      margin: 8px 6px 10px;
      padding: 12px 14px;
      width: calc(100% - 12px);
      max-width: 100%;
      box-sizing: border-box;
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.06);
      display: flex;
      flex-direction: column;
      gap: 10px;
      @media (max-width: 640px) { margin: 6px 4px; width: calc(100% - 8px); padding: 10px; }
    }
    .inline-trace-loader {
      display: flex; align-items: center; justify-content: center; gap: 10px;
      padding: 18px; color: #1e3a8a; font-size: 0.84rem; font-weight: 600;
    }
    .expand-panel-head {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
      padding-bottom: 10px; border-bottom: 1px dashed #cbd5e1;
    }
    .ep-title {
      display: inline-flex; align-items: center; gap: 8px; font-weight: 800; color: #1e3a8a; font-size: 0.9rem;
      mat-icon { color: #2563eb; font-size: 19px; width: 19px; height: 19px; }
    }
    .ep-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .ep-stat {
      padding: 3px 10px; border-radius: 999px; font-size: 0.74rem; font-weight: 700;
      &.in { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
      &.out { background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
      &.bal { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; }
    }
    .trace-split-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
      @media (max-width: 1080px) { grid-template-columns: minmax(0, 1fr); }
    }
    .trace-box {
      border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; min-width: 0; background: #ffffff;
      &.in-box { border-color: #bbf7d0; .trace-box-head { background: #f0fdf4; color: #166534; } }
      &.out-box { border-color: #fecaca; .trace-box-head { background: #fef2f2; color: #991b1b; } }
    }
    .trace-box-head {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px; font-size: 0.8rem; border-bottom: 1px solid #e2e8f0;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      .trace-count {
        margin-left: auto; background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.12);
        border-radius: 999px; padding: 0 7px; font-size: 0.72rem; font-weight: 800;
      }
    }
    .trace-empty { padding: 14px; text-align: center; font-size: 0.79rem; color: #64748b; }
    .nested-table-wrap { width: 100%; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .nested-table {
      width: 100%; min-width: 440px; border-collapse: collapse;
      th, td { padding: 7px 9px; font-size: 0.78rem; border-bottom: 1px solid #f1f5f9; text-align: left; white-space: nowrap; }
      th { background: #f8fafc; color: #334155; font-weight: 700; font-size: 0.74rem; }
      tbody tr:last-child td { border-bottom: none; }
      tbody tr:hover { background: #eff6ff; }
    }
    .mini-drill { padding: 2px 8px !important; font-size: 0.74rem !important; }
    .selected-item-chip { display: inline-flex; align-items: center; gap: 10px; padding: 5px 12px; border-radius: 999px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 0.82rem; width: fit-content; }
    .mini-clear { min-height: 30px !important; padding: 0 12px !important; font-size: 0.76rem !important; }
    .table-responsive { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 10px; }
    .erp-table {
      width: 100%; min-width: 980px; border-collapse: collapse;
      th, td { padding: 10px 11px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.82rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
    }
    .voucher-erp-table, .flat-erp-table {
      min-width: 0;
      th, td { padding: 8px 6px; font-size: 0.78rem; }
      @media (max-width: 980px) { min-width: 780px; }
    }
    .voucher-items-cell .sub {
      display: block; max-width: 145px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .item-name-note-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;
    }
    .item-name-info { min-width: 0; }
    .item-note-icon-btn {
      appearance: none;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #2563eb;
      width: 26px;
      height: 26px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: all 0.16s ease;
      mat-icon { font-size: 16px !important; width: 16px !important; height: 16px !important; }
      &:hover {
        background: #2563eb; color: #ffffff; border-color: #1d4ed8;
        transform: scale(1.06);
      }
      &.has-note {
        background: #fef3c7; border-color: #fcd34d; color: #b45309;
        &:hover { background: #d97706; color: #ffffff; border-color: #b45309; }
      }
    }
    .note-modal-backdrop {
      position: fixed; inset: 0; z-index: 1200;
      background: rgba(15, 23, 42, 0.45);
      backdrop-filter: blur(2px);
      display: flex; align-items: center; justify-content: center;
      padding: 16px;
      animation: noteFadeIn 0.18s ease-out;
    }
    .note-modal-card {
      width: min(620px, 96vw); max-height: 90vh; overflow: hidden;
      background: #ffffff; border-radius: 14px;
      border: 1px solid #bfdbfe;
      box-shadow: 0 22px 48px rgba(15, 23, 42, 0.24);
      display: flex; flex-direction: column;
      animation: notePopIn 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .note-modal-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 18px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
    }
    .note-modal-head-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .note-modal-icon-box {
      width: 40px; height: 40px; border-radius: 10px;
      background: #2563eb; color: #ffffff;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .note-modal-title-wrap {
      min-width: 0;
      h3 { margin: 0; font-size: 1.04rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
      p { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; strong { color: #1e40af; } }
    }
    .note-modal-close-btn {
      appearance: none; border: none; background: transparent; cursor: pointer;
      color: #64748b; width: 32px; height: 32px; border-radius: 8px;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      transition: all 0.15s ease;
      &:hover { color: #1e293b; background: rgba(30, 58, 138, 0.08); }
    }
    .note-modal-body {
      padding: 16px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px;
    }
    .note-highlight-box {
      background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 12px 14px;
      &.is-empty { background: #f8fafc; border-color: #e2e8f0; }
    }
    .note-highlight-label {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 0.74rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em;
      color: #b45309; margin-bottom: 6px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .note-highlight-box.is-empty .note-highlight-label { color: #64748b; }
    .note-highlight-text {
      font-size: 0.92rem; line-height: 1.5; color: #0f172a; font-weight: 600;
      white-space: pre-wrap; word-break: break-word;
    }
    .note-highlight-box.is-empty .note-highlight-text { color: #64748b; font-weight: 500; font-style: italic; }
    .note-detail-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
      @media (max-width: 560px) { grid-template-columns: minmax(0, 1fr); }
    }
    .note-detail-cell {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9px; padding: 9px 11px;
      display: flex; flex-direction: column; gap: 3px; min-width: 0;
    }
    .nd-label { font-size: 0.7rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
    .nd-val { font-size: 0.84rem; font-weight: 700; color: #0f172a; word-break: break-word; }
    .inline-flow { margin-left: 6px; font-size: 0.68rem !important; padding: 1px 7px !important; }
    .note-modal-footer {
      padding: 12px 18px; border-top: 1px solid #e2e8f0; background: #f8fafc;
      display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px;
    }
    .old-gold-banner {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
      padding: 12px 14px; border-radius: 12px; background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
      border: 1px solid #fcd34d;
      @media (max-width: 720px) { grid-template-columns: minmax(0, 1fr); }
    }
    .og-stat {
      display: flex; flex-direction: column; gap: 2px;
      span { font-size: 0.72rem; font-weight: 700; color: #92400e; text-transform: uppercase; letter-spacing: 0.03em; }
      strong { font-size: 1.15rem; font-weight: 800; color: #78350f; }
    }
    @keyframes noteFadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes notePopIn { from { opacity: 0; transform: scale(0.96) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
    .sub { font-size: 0.73rem; color: #64748b; }
    .huid-ok { color: #047857; font-weight: 600; }
    .huid-miss { color: #9333ea; font-weight: 700; }
    .purity-pill { padding: 2px 9px; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 0.74rem; font-weight: 700; display: inline-block; }
    .qty-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 0.76rem;
      .dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
      &[data-health='Healthy'] { background: #dcfce7; color: #166534; .dot { background: #16a34a; } }
      &[data-health='LowStock'] { background: #fef3c7; color: #92400e; .dot { background: #d97706; } }
      &[data-health='OutOfStock'] { background: #fee2e2; color: #991b1b; .dot { background: #dc2626; } }
    }
    .audit-flow { display: flex; flex-direction: column; gap: 2px; font-size: 0.76rem; }
    .audit-close { color: #1e3a8a; }
    .age-badge {
      display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 700;
      background: #dcfce7; color: #166534;
      &.slow { background: #fef3c7; color: #b45309; }
      &.dead { background: #fee2e2; color: #b91c1c; }
    }
    .flow-pill {
      display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px; font-size: 0.75rem; font-weight: 700;
      mat-icon { font-size: 15px !important; width: 15px !important; height: 15px !important; font-weight: 800; }
      &.in { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
      &.out { background: #fee2e2; color: #991b1b; border: 1px solid #fecaca; }
      &.muted { background: #f1f5f9; color: #64748b; border-color: #e2e8f0; }
    }
    .drill-link {
      appearance: none; border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8;
      border-radius: 999px; padding: 3px 10px; font-size: 0.78rem; cursor: pointer;
      display: inline-flex; align-items: center; gap: 5px; transition: all 0.15s ease;
      mat-icon { font-size: 14px !important; width: 14px !important; height: 14px !important; }
      &:hover { background: #2563eb; color: #ffffff; border-color: #1d4ed8; }
    }
    .ret-stack { display: flex; gap: 6px; align-items: center; }
    .ret-chip { padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 700;
      &.in { background: #ecfdf5; color: #047857; }
      &.out { background: #fff1f2; color: #be123c; }
    }
    .in-txt { color: #15803d !important; }
    .out-txt { color: #dc2626 !important; }
    .warn-txt { color: #b45309 !important; }
    .arrow-inline { font-weight: 900; }
    .row-actions { display: flex; gap: 6px; align-items: center; }
    .empty-cell { padding: 28px; text-align: center; color: #64748b; }
  `]
})
export class OrnamentsStockRegisterComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  branches: BranchDto[] = [];
  branchSearch = '';
  metalSearch = '';
  categorySearch = '';
  puritySearch = '';
  vaultSearch = '';
  movementSearch = '';

  readonly metalTypeOptions = [
    { value: 'All', label: 'All Metals' },
    { value: 'Gold', label: 'Gold' },
    { value: 'Silver', label: 'Silver' },
    { value: 'Platinum', label: 'Platinum' },
    { value: 'Diamond', label: 'Diamond' }
  ];

  readonly movementTypeOptions = [
    { value: 'All', label: 'All Movements' },
    { value: 'PO_IN', label: 'Purchase IN (↓ PO)' },
    { value: 'SO_OUT', label: 'Sold OUT (↑ SO)' },
    { value: 'SR_IN', label: 'Sale Return IN (↓ SR)' },
    { value: 'PR_OUT', label: 'Purchase Return OUT (↑ PR)' },
    { value: 'OPENING', label: 'Opening Stock (↓ OPENING)' },
    { value: 'CANCEL_IN', label: 'Cancelled Invoice Restore (↓ IN)' },
    { value: 'CANCEL_OUT', label: 'Cancelled PO Reversal (↑ OUT)' },
    { value: 'ADJUSTMENT', label: 'Manual Adjustment' }
  ];

  summary: OrnamentStockRegisterPagedDto | null = null;
  analyticsItems: OrnamentStockAnalyticsItemDto[] = [];
  dailyRows: OrnamentDailyStockSummaryDto[] = [];
  movements: OrnamentStockMovementDto[] = [];
  vouchers: OrnamentStockVoucherSummaryDto[] = [];
  oldGoldSummary: OrnamentOldGoldSummaryPagedDto | null = null;
  oldGoldRows: OrnamentOldGoldExchangeRowDto[] = [];
  oldGoldTotalCount = 0;
  oldGoldPageNumber = 1;
  oldGoldPageSize = 25;
  oldGoldSortBy = 'orderDate';
  oldGoldSortDesc = true;

  expandedItemId: string | null = null;
  traceLoadingItemId: string | null = null;
  itemTraceCache: Record<string, OrnamentItemStockTraceDto> = {};

  trailViewMode: 'voucher' | 'flat' = 'voucher';
  expandedVoucherKey: string | null = null;
  activeNoteModal: {
    itemId: string;
    itemName: string;
    itemCode: string;
    metalType: string;
    purity: string;
    movementDate: string;
    direction: string;
    movementType: string;
    referenceNumber: string;
    referenceType?: string | null;
    referenceId?: string | null;
    linkedReferenceNumber?: string | null;
    partyName?: string | null;
    qtyChange: number;
    grossWeightChange: number;
    netWeightChange: number;
    ratePerGram?: number | null;
    lineTotalAmount?: number | null;
    balanceQty: number;
    balanceNetWeight: number;
    createdByName?: string | null;
    notes?: string | null;
  } | null = null;

  categoryOptions: { label: string; value: string }[] = [];
  purityOptions: { label: string; value: string }[] = [];
  vaultOptions: { label: string; value: string }[] = [];

  activeTab = 0;
  selectedItemFilterId: string | null = null;
  selectedItemFilterName: string | null = null;

  itemsTotalCount = 0;
  itemsPageNumber = 1;
  itemsPageSize = 25;
  itemSortBy = 'currentQty';
  itemSortDesc = false;

  dailyTotalCount = 0;
  dailyPageNumber = 1;
  dailyPageSize = 25;
  dailySortBy = 'dateIst';
  dailySortDesc = true;

  vouchersTotalCount = 0;
  vouchersPageNumber = 1;
  vouchersPageSize = 25;
  voucherSortBy = 'movementDate';
  voucherSortDesc = true;

  movementsTotalCount = 0;
  movementsPageNumber = 1;
  movementsPageSize = 25;
  movSortBy = 'movementDate';
  movSortDesc = true;

  loading = true;
  filterForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      lowStockBelowQty: [5],
      metalType: ['All'],
      categoryName: ['All'],
      purity: ['All'],
      vaultLocation: ['All'],
      stockStatus: ['All'],
      minUnsoldDays: [0],
      missingHuidOnly: [false],
      movementType: ['All'],
      fromDate: [''],
      toDate: [''],
      search: [''],
      trailSearch: ['']
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  private get branchId(): string | null { return this.filterForm.get('branchId')?.value || null; }

  get hasActiveFilters(): boolean {
    const v = this.filterForm.getRawValue();
    return Boolean(
      v.search || v.trailSearch || v.fromDate || v.toDate ||
      v.metalType !== 'All' || v.categoryName !== 'All' || v.purity !== 'All' || v.vaultLocation !== 'All' ||
      v.stockStatus !== 'All' || v.movementType !== 'All' ||
      Number(v.minUnsoldDays || 0) > 0 || v.missingHuidOnly ||
      this.selectedItemFilterId
    );
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({ next: b => { this.branches = b || []; }, error: () => {} });
    this.filterForm.valueChanges
      .pipe(debounceTime(280), takeUntil(this.destroy$))
      .subscribe(() => {
        this.itemsPageNumber = 1;
        this.dailyPageNumber = 1;
        this.vouchersPageNumber = 1;
        this.movementsPageNumber = 1;
        this.oldGoldPageNumber = 1;
        this.loadData();
      });
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  goTo(route: string): void {
    this.router.navigateByUrl(route);
  }

  quickStatusFilter(status: 'Healthy' | 'LowStock' | 'OutOfStock' | 'SlowMoving' | 'MissingHuid'): void {
    const curr = this.filterForm.get('stockStatus')?.value;
    this.filterForm.patchValue({ stockStatus: curr === status ? 'All' : status });
    this.activeTab = 0;
  }

  togglePurityBreakdownChip(pb: OrnamentPurityWeightSummaryDto): void {
    const currMetal = this.filterForm.get('metalType')?.value;
    const currPurity = this.filterForm.get('purity')?.value;
    if (currMetal === pb.metalType && currPurity === pb.purity) {
      this.filterForm.patchValue({ metalType: 'All', purity: 'All' });
    } else {
      this.filterForm.patchValue({ metalType: pb.metalType, purity: pb.purity });
    }
    this.activeTab = 0;
  }

  toggleRackBreakdownChip(rk: OrnamentRackStockSummaryDto): void {
    const currVault = this.filterForm.get('vaultLocation')?.value;
    this.filterForm.patchValue({
      vaultLocation: currVault === rk.rackLabel ? 'All' : rk.rackLabel
    });
    this.activeTab = 0;
  }

  clearFilters(): void {
    this.selectedItemFilterId = null;
    this.selectedItemFilterName = null;
    this.filterForm.patchValue({
      search: '',
      trailSearch: '',
      metalType: 'All',
      categoryName: 'All',
      purity: 'All',
      vaultLocation: 'All',
      stockStatus: 'All',
      minUnsoldDays: 0,
      missingHuidOnly: false,
      movementType: 'All',
      fromDate: '',
      toDate: ''
    });
  }

  inspectItemHistory(item: OrnamentStockAnalyticsItemDto): void {
    this.selectedItemFilterId = item.id;
    this.selectedItemFilterName = `${item.itemName} (${item.itemCode})`;
    this.vouchersPageNumber = 1;
    this.movementsPageNumber = 1;
    this.activeTab = 2;
    this.loadData();
  }

  clearItemFilter(): void {
    this.selectedItemFilterId = null;
    this.selectedItemFilterName = null;
    this.vouchersPageNumber = 1;
    this.movementsPageNumber = 1;
    this.loadData();
  }

  setTrailViewMode(mode: 'voucher' | 'flat'): void {
    this.trailViewMode = mode;
    this.expandedVoucherKey = null;
  }

  toggleVoucherExpand(v: OrnamentStockVoucherSummaryDto): void {
    this.expandedVoucherKey = this.expandedVoucherKey === v.voucherKey ? null : v.voucherKey;
  }

  toggleItemExpand(it: OrnamentStockAnalyticsItemDto): void {
    if (this.expandedItemId === it.id) {
      this.expandedItemId = null;
      return;
    }
    this.expandedItemId = it.id;
    if (this.itemTraceCache[it.id]) return;

    this.traceLoadingItemId = it.id;
    const f = this.filterForm.getRawValue();
    this.ornService.getItemStockTrace(it.id, {
      branchId: this.branchId,
      fromDate: f.fromDate || null,
      toDate: f.toDate || null
    }).subscribe({
      next: res => {
        this.itemTraceCache[it.id] = res;
        this.traceLoadingItemId = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.traceLoadingItemId = null;
        this.cdr.markForCheck();
      }
    });
  }

  openAdjustDialog(item: OrnamentStockAnalyticsItemDto): void {
    const ref = this.dialog.open(OrnamentsStockAdjustDialogComponent, {
      width: 'min(640px, 95vw)',
      maxWidth: '95vw',
      data: { item, branchId: this.branchId }
    });
    ref.afterClosed().subscribe(updated => {
      if (updated) this.loadData();
    });
  }

  openPhysicalTallyDialog(): void {
    const ref = this.dialog.open(OrnamentsStockTallyDialogComponent, {
      width: 'min(1140px, 96vw)',
      maxWidth: '96vw',
      data: { branchId: this.branchId }
    });
    ref.afterClosed().subscribe(updated => {
      if (updated) this.loadData();
    });
  }

  onOldGoldSort(sort: Sort): void {
    this.oldGoldSortBy = sort.active || 'orderDate';
    this.oldGoldSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.oldGoldPageNumber = 1;
    this.loadData();
  }

  onOldGoldPage(event: PageEvent): void {
    this.oldGoldPageNumber = event.pageIndex + 1;
    this.oldGoldPageSize = event.pageSize;
    this.loadData();
  }

  drillDownDateToTrail(day: OrnamentDailyStockSummaryDto): void {
    const isoDay = (day.dateIst || '').slice(0, 10);
    if (!isoDay) return;
    this.movementsPageNumber = 1;
    this.filterForm.patchValue({
      fromDate: isoDay,
      toDate: isoDay,
      movementType: 'All'
    });
    this.activeTab = 2;
  }

  canOpenVoucherPreview(m: OrnamentStockMovementDto): boolean {
    return this.canOpenVoucherRef(m.referenceType, m.referenceId);
  }

  canOpenVoucherRef(referenceType?: string | null, referenceId?: string | null): boolean {
    if (!referenceId) return false;
    return referenceType === 'SalesOrder' ||
      referenceType === 'PurchaseOrder' ||
      referenceType === 'SaleReturn' ||
      referenceType === 'PurchaseReturn' ||
      referenceType === 'ItemMaster';
  }

  openVoucherLineNotePopup(v: OrnamentStockVoucherSummaryDto, ln: OrnamentStockVoucherSummaryDto['lines'][number]): void {
    this.activeNoteModal = {
      itemId: ln.ornamentItemId,
      itemName: ln.itemName,
      itemCode: ln.itemCode,
      metalType: ln.metalType,
      purity: ln.purity,
      movementDate: v.movementDate,
      direction: v.direction,
      movementType: v.movementType,
      referenceNumber: v.referenceNumber,
      referenceType: v.referenceType,
      referenceId: v.referenceId,
      linkedReferenceNumber: v.linkedReferenceNumber,
      partyName: v.partyName,
      qtyChange: ln.qtyChange,
      grossWeightChange: ln.grossWeightChange,
      netWeightChange: ln.netWeightChange,
      ratePerGram: ln.ratePerGram,
      lineTotalAmount: ln.lineTotalAmount,
      balanceQty: ln.balanceQty,
      balanceNetWeight: ln.balanceNetWeight,
      createdByName: v.createdByName,
      notes: ln.notes
    };
  }

  openMovementNotePopup(m: OrnamentStockMovementDto): void {
    this.activeNoteModal = {
      itemId: m.ornamentItemId,
      itemName: m.itemName,
      itemCode: m.itemCode,
      metalType: m.metalType,
      purity: m.purity,
      movementDate: m.movementDate,
      direction: this.isInMovement(m) ? 'IN' : 'OUT',
      movementType: m.movementType,
      referenceNumber: m.referenceNumber,
      referenceType: m.referenceType,
      referenceId: m.referenceId,
      linkedReferenceNumber: m.linkedReferenceNumber,
      partyName: m.partyName,
      qtyChange: m.qtyChange,
      grossWeightChange: m.grossWeightChange,
      netWeightChange: m.netWeightChange,
      ratePerGram: m.ratePerGram,
      lineTotalAmount: m.lineTotalAmount,
      balanceQty: m.balanceQty,
      balanceNetWeight: m.balanceNetWeight,
      createdByName: m.createdByName,
      notes: m.notes
    };
  }

  openTraceMovementNotePopup(it: OrnamentStockAnalyticsItemDto, m: OrnamentStockMovementDto): void {
    this.activeNoteModal = {
      itemId: m.ornamentItemId || it.id,
      itemName: m.itemName || it.itemName,
      itemCode: m.itemCode || it.itemCode,
      metalType: m.metalType || it.metalType,
      purity: m.purity || it.purity,
      movementDate: m.movementDate,
      direction: this.isInMovement(m) ? 'IN' : 'OUT',
      movementType: m.movementType,
      referenceNumber: m.referenceNumber,
      referenceType: m.referenceType,
      referenceId: m.referenceId,
      linkedReferenceNumber: m.linkedReferenceNumber,
      partyName: m.partyName,
      qtyChange: m.qtyChange,
      grossWeightChange: m.grossWeightChange,
      netWeightChange: m.netWeightChange,
      ratePerGram: m.ratePerGram,
      lineTotalAmount: m.lineTotalAmount,
      balanceQty: m.balanceQty,
      balanceNetWeight: m.balanceNetWeight,
      createdByName: m.createdByName,
      notes: m.notes
    };
  }

  openDailyItemsModal(d: OrnamentDailyStockSummaryDto): void {
    this.dialog.open(OrnamentsItemsSummaryDialogComponent, {
      width: 'min(580px, 95vw)',
      maxWidth: '95vw',
      data: {
        title: 'Ornaments Traded on Date',
        subtitle: (d.dateIst || '').slice(0, 10),
        badgeText: `${d.netQtyDelta >= 0 ? '+' + d.netQtyDelta : d.netQtyDelta} pcs • ${d.netWeightDelta >= 0 ? '+' + Number(d.netWeightDelta).toFixed(3) : Number(d.netWeightDelta).toFixed(3)} g Net`,
        itemsText: d.itemsTooltip,
        fallbackSummary: d.itemsSummary
      }
    });
  }

  closeNotePopup(): void {
    this.activeNoteModal = null;
  }

  previewFromNoteModal(nm: NonNullable<OrnamentsStockRegisterComponent['activeNoteModal']>): void {
    this.closeNotePopup();
    this.openVoucherRefPreview(nm.referenceType, nm.referenceId, nm.itemId, nm.itemName, nm.itemCode);
  }

  openVoucherPreview(m: OrnamentStockMovementDto): void {
    this.openVoucherRefPreview(m.referenceType, m.referenceId, m.ornamentItemId, m.itemName, m.itemCode);
  }

  openVoucherRefPreview(
    referenceType?: string | null,
    referenceId?: string | null,
    ornamentItemId?: string | null,
    itemName?: string | null,
    itemCode?: string | null
  ): void {
    if (!referenceId) return;
    if (referenceType === 'ItemMaster' && ornamentItemId) {
      this.selectedItemFilterId = ornamentItemId;
      this.selectedItemFilterName = `${itemName || 'Item'} (${itemCode || ''})`;
      this.vouchersPageNumber = 1;
      this.movementsPageNumber = 1;
      this.activeTab = 2;
      this.loadData();
      return;
    }

    if (referenceType === 'SalesOrder') {
      this.ornService.getSalesOrderById(referenceId).subscribe({
        next: so => {
          const bill: OrnamentPartyBillStatusDto = {
            id: so.id,
            billType: 'SO',
            billNumber: so.invoiceNumber,
            billDate: so.orderDate,
            grandTotal: so.grandTotal,
            paidAmount: so.paidAmount,
            balanceAmount: so.balanceAmount,
            status: so.status,
            totalQty: (so.items || []).reduce((s, i) => s + i.qty, 0),
            totalNetWeight: (so.items || []).reduce((s, i) => s + i.netWeight, 0)
          };
          this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
            width: 'min(900px, 96vw)',
            maxWidth: '96vw',
            data: { mode: 'BILL', branchId: so.branchId || this.branchId, bill, salesOrder: so }
          });
        },
        error: err => this.confirmDialog.alert('Preview Error', err?.error?.message || 'Unable to load sales bill preview.', 'danger')
      });
      return;
    }

    if (referenceType === 'PurchaseOrder') {
      this.ornService.getPurchaseOrderById(referenceId).subscribe({
        next: po => {
          const bill: OrnamentPartyBillStatusDto = {
            id: po.id,
            billType: 'PO',
            billNumber: po.poNumber,
            billDate: po.poDate,
            grandTotal: po.grandTotal,
            paidAmount: po.paidAmount,
            balanceAmount: po.balanceAmount,
            status: po.status,
            totalQty: (po.items || []).reduce((s, i) => s + i.qty, 0),
            totalNetWeight: (po.items || []).reduce((s, i) => s + i.netWeight, 0)
          };
          this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
            width: 'min(900px, 96vw)',
            maxWidth: '96vw',
            data: { mode: 'BILL', branchId: po.branchId || this.branchId, bill, purchaseOrder: po }
          });
        },
        error: err => this.confirmDialog.alert('Preview Error', err?.error?.message || 'Unable to load purchase bill preview.', 'danger')
      });
      return;
    }

    if (referenceType === 'SaleReturn') {
      this.ornService.getSaleReturnById(referenceId).subscribe({
        next: sr => {
          openReturnNotePrintWindow(buildOrnamentBrandContext(this.authService, sr.branchId || this.branchId), {
            docTitle: 'CREDIT NOTE (SALE RETURN)',
            docNumber: sr.srNumber,
            dateUtc: sr.returnDate,
            partyLabel: 'Customer',
            partyName: sr.customerName,
            settlementLabel: sr.refundMode,
            reason: sr.reason,
            refBillLabel: 'Original Invoice',
            refBillNo: sr.invoiceNumber,
            subTotal: sr.subTotalAmount,
            gstAmount: sr.gstAmount,
            grandTotal: sr.grandTotal,
            items: sr.items || []
          });
        },
        error: err => this.confirmDialog.alert('Preview Error', err?.error?.message || 'Unable to load sale return preview.', 'danger')
      });
      return;
    }

    if (referenceType === 'PurchaseReturn') {
      this.ornService.getPurchaseReturnById(referenceId).subscribe({
        next: pr => {
          openReturnNotePrintWindow(buildOrnamentBrandContext(this.authService, pr.branchId || this.branchId), {
            docTitle: 'DEBIT NOTE (PURCHASE RETURN)',
            docNumber: pr.prNumber,
            dateUtc: pr.returnDate,
            partyLabel: 'Supplier',
            partyName: pr.supplierName,
            settlementLabel: pr.settlementMode,
            reason: pr.reason,
            refBillLabel: 'Original PO',
            refBillNo: pr.poNumber,
            subTotal: pr.subTotalAmount,
            gstAmount: pr.gstAmount,
            grandTotal: pr.grandTotal,
            items: pr.items || []
          });
        },
        error: err => this.confirmDialog.alert('Preview Error', err?.error?.message || 'Unable to load purchase return preview.', 'danger')
      });
    }
  }

  onItemSort(sort: Sort): void {
    this.itemSortBy = sort.active || 'currentQty';
    this.itemSortDesc = sort.direction === 'desc';
    this.itemsPageNumber = 1;
    this.loadData();
  }

  onItemsPage(event: PageEvent): void {
    this.itemsPageNumber = event.pageIndex + 1;
    this.itemsPageSize = event.pageSize;
    this.loadData();
  }

  onDailySort(sort: Sort): void {
    this.dailySortBy = sort.active || 'dateIst';
    this.dailySortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.dailyPageNumber = 1;
    this.loadData();
  }

  onDailyPage(event: PageEvent): void {
    this.dailyPageNumber = event.pageIndex + 1;
    this.dailyPageSize = event.pageSize;
    this.loadData();
  }

  onMovementSort(sort: Sort): void {
    this.movSortBy = sort.active || 'movementDate';
    this.movSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.movementsPageNumber = 1;
    this.loadData();
  }

  onMovementPage(event: PageEvent): void {
    this.movementsPageNumber = event.pageIndex + 1;
    this.movementsPageSize = event.pageSize;
    this.loadData();
  }

  onVoucherSort(sort: Sort): void {
    this.voucherSortBy = sort.active || 'movementDate';
    this.voucherSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.vouchersPageNumber = 1;
    this.loadData();
  }

  onVoucherPage(event: PageEvent): void {
    this.vouchersPageNumber = event.pageIndex + 1;
    this.vouchersPageSize = event.pageSize;
    this.loadData();
  }

  isInMovement(m: OrnamentStockMovementDto): boolean {
    return m.qtyChange > 0 || (m.qtyChange === 0 && m.netWeightChange > 0);
  }

  private buildCommonFilters(): Record<string, any> {
    const f = this.filterForm.getRawValue();
    return {
      branchId: this.branchId,
      metalType: f.metalType,
      categoryName: f.categoryName,
      purity: f.purity,
      vaultLocation: f.vaultLocation,
      missingHuidOnly: f.missingHuidOnly ? true : null,
      fromDate: f.fromDate || null,
      toDate: f.toDate || null,
      search: f.search || null
    };
  }

  loadData(): void {
    this.loading = true;
    this.itemTraceCache = {};
    this.expandedItemId = null;
    this.expandedVoucherKey = null;
    const f = this.filterForm.getRawValue();
    const common = this.buildCommonFilters();

    forkJoin({
      analytics: this.ornService.getStockAnalyticsPaged({
        ...common,
        stockStatus: f.stockStatus,
        minUnsoldDays: Number(f.minUnsoldDays || 0) || null,
        lowStockBelowQty: Number(f.lowStockBelowQty ?? 5),
        sortBy: this.itemSortBy,
        sortDescending: this.itemSortDesc,
        pageNumber: this.itemsPageNumber,
        pageSize: this.itemsPageSize
      }),
      daily: this.ornService.getDailyStockSummaryPaged({
        ...common,
        itemId: this.selectedItemFilterId,
        sortBy: this.dailySortBy,
        sortDescending: this.dailySortDesc,
        pageNumber: this.dailyPageNumber,
        pageSize: this.dailyPageSize
      }),
      vouchers: this.ornService.getStockVouchersPaged({
        ...common,
        itemId: this.selectedItemFilterId,
        movementType: f.movementType,
        trailSearch: f.trailSearch || null,
        sortBy: this.voucherSortBy,
        sortDescending: this.voucherSortDesc,
        pageNumber: this.vouchersPageNumber,
        pageSize: this.vouchersPageSize
      }),
      movements: this.ornService.getStockMovementsPaged({
        ...common,
        itemId: this.selectedItemFilterId,
        movementType: f.movementType,
        trailSearch: f.trailSearch || null,
        sortBy: this.movSortBy,
        sortDescending: this.movSortDesc,
        pageNumber: this.movementsPageNumber,
        pageSize: this.movementsPageSize
      }),
      oldGold: this.ornService.getOldGoldExchangePaged({
        branchId: this.branchId,
        fromDate: f.fromDate || null,
        toDate: f.toDate || null,
        search: f.search || null,
        sortBy: this.oldGoldSortBy,
        sortDescending: this.oldGoldSortDesc,
        pageNumber: this.oldGoldPageNumber,
        pageSize: this.oldGoldPageSize
      })
    }).subscribe({
      next: res => {
        this.summary = res.analytics;
        this.analyticsItems = res.analytics?.items || [];
        this.itemsTotalCount = res.analytics?.totalCount ?? this.analyticsItems.length;
        this.categoryOptions = (res.analytics?.availableCategories || []).map(x => ({ label: x, value: x }));
        this.purityOptions = (res.analytics?.availablePurities || []).map(x => ({ label: x, value: x }));
        this.vaultOptions = (res.analytics?.availableVaults || []).map(x => ({ label: x, value: x }));

        this.dailyRows = res.daily?.items || [];
        this.dailyTotalCount = res.daily?.totalCount ?? this.dailyRows.length;

        this.vouchers = res.vouchers?.items || [];
        this.vouchersTotalCount = res.vouchers?.totalCount ?? this.vouchers.length;

        this.movements = res.movements?.items || [];
        this.movementsTotalCount = res.movements?.totalCount ?? this.movements.length;

        this.oldGoldSummary = res.oldGold;
        this.oldGoldRows = res.oldGold?.items || [];
        this.oldGoldTotalCount = res.oldGold?.totalCount ?? this.oldGoldRows.length;

        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  private async fetchAllPages<T>(
    fetchPage: (pageNumber: number, pageSize: number) => Promise<{ items: T[]; totalCount: number }>
  ): Promise<T[]> {
    const all: T[] = [];
    let page = 1;
    let total = 1;
    while (all.length < total) {
      const res = await fetchPage(page, 200);
      const batch = res?.items || [];
      total = res?.totalCount ?? batch.length;
      all.push(...batch);
      if (batch.length < 200) break;
      page++;
    }
    return all;
  }

  private fetchAllAnalyticsRows(): Promise<OrnamentStockAnalyticsItemDto[]> {
    const f = this.filterForm.getRawValue();
    const base = {
      ...this.buildCommonFilters(),
      stockStatus: f.stockStatus,
      minUnsoldDays: Number(f.minUnsoldDays || 0) || null,
      lowStockBelowQty: Number(f.lowStockBelowQty ?? 5),
      sortBy: this.itemSortBy,
      sortDescending: this.itemSortDesc
    };
    return this.fetchAllPages((pageNumber, pageSize) =>
      firstValueFrom(this.ornService.getStockAnalyticsPaged({ ...base, pageNumber, pageSize }))
    );
  }

  private fetchAllDailyRows(): Promise<OrnamentDailyStockSummaryDto[]> {
    const base = {
      ...this.buildCommonFilters(),
      itemId: this.selectedItemFilterId,
      sortBy: this.dailySortBy,
      sortDescending: this.dailySortDesc
    };
    return this.fetchAllPages((pageNumber, pageSize) =>
      firstValueFrom(this.ornService.getDailyStockSummaryPaged({ ...base, pageNumber, pageSize }))
    );
  }

  private fetchAllMovementRows(): Promise<OrnamentStockMovementDto[]> {
    const f = this.filterForm.getRawValue();
    const base = {
      ...this.buildCommonFilters(),
      itemId: this.selectedItemFilterId,
      movementType: f.movementType,
      trailSearch: f.trailSearch || null,
      sortBy: this.movSortBy,
      sortDescending: this.movSortDesc
    };
    return this.fetchAllPages((pageNumber, pageSize) =>
      firstValueFrom(this.ornService.getStockMovementsPaged({ ...base, pageNumber, pageSize }))
    );
  }

  private escapeHtml(val: string | number | null | undefined): string {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private formatIstDateTime(iso?: string | null): string {
    if (!iso) return '-';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(new Date(iso));
  }

  async printActiveTabReport(): Promise<void> {
    const brand = buildOrnamentBrandContext(this.authService, this.branchId);
    const logoHtml = renderBrandLogoHtml(brand);
    const footerHtml = renderSignatoryFooterHtml(brand);
    const f = this.filterForm.getRawValue();
    const periodLabel = f.fromDate || f.toDate
      ? `${f.fromDate || 'Start'} to ${f.toDate || 'Today'}`
      : 'All Dates';

    if (this.activeTab === 0) {
      const rows = await this.fetchAllAnalyticsRows();
      const purityStrip = (this.summary?.purityBreakdown || [])
        .map(p => `<span style="margin-right:10px;"><strong>${this.escapeHtml(p.metalType)} ${this.escapeHtml(p.purity)}:</strong> ${p.totalNetWeightGrams.toFixed(3)}g (${p.totalQty} pcs)</span>`)
        .join(' &bull; ');

      const rowsHtml = rows.map(it => `
        <tr>
          <td><strong>${this.escapeHtml(it.itemName)}</strong><br><small>${this.escapeHtml(it.itemCode)} &bull; ${this.escapeHtml(it.metalType)} ${this.escapeHtml(it.purity)} ${it.huidCode ? '&bull; HUID: ' + this.escapeHtml(it.huidCode) : '&bull; No HUID'}</small></td>
          <td>${it.stockStatus === 'OutOfStock' ? 'Sold Out (0)' : it.stockStatus === 'LowStock' ? 'Low Stock' : 'Healthy'}</td>
          <td class="num">${it.openingQty ?? 0} (${Number(it.openingNetWeight ?? 0).toFixed(3)}g)</td>
          <td class="num">&darr; ${it.purchasedQty} / +SR ${it.saleReturnedQty}</td>
          <td class="num">&uarr; ${it.soldOutQty} / -PR ${it.purchaseReturnedQty}</td>
          <td class="num"><strong>${it.periodClosingQty ?? it.currentQty} ${this.escapeHtml(it.unit)}</strong><br><small>${Number(it.periodClosingNetWeight ?? it.currentNetWeight).toFixed(3)} g</small></td>
          <td class="num">${it.unsoldDays !== null && it.unsoldDays !== undefined ? it.unsoldDays + 'd' : '-'}</td>
          <td class="num">₹ ${Number(it.estimatedValuation).toFixed(2)}</td>
        </tr>`).join('');

      const bodyHtml = `
        <div class="head">
          <div class="brand-wrap">
            ${logoHtml}
            <div><h1>${this.escapeHtml(brand.instituteName)}</h1>${brand.branchAddress ? `<div class="org-addr">${this.escapeHtml(brand.branchAddress)}</div>` : ''}</div>
          </div>
          <div style="text-align:right;">
            <span class="doc-badge">COMPLETE STOCK &amp; PERIOD AUDIT REGISTER</span>
            <div class="doc-date">Period: ${this.escapeHtml(periodLabel)} &bull; Rows: ${rows.length} &bull; Vault Net Wt: ${Number(this.summary?.totalNetWeightGrams ?? 0).toFixed(3)} g</div>
          </div>
        </div>
        ${purityStrip ? `<div class="narration-box">${purityStrip}</div>` : ''}
        <table>
          <thead>
            <tr><th>Ornament &amp; HUID</th><th>Status</th><th class="num">Opening</th><th class="num">IN (PO/SR)</th><th class="num">OUT (SO/PR)</th><th class="num">Closing Stock</th><th class="num">Ageing</th><th class="num">Est. Value</th></tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="8">No stock records found.</td></tr>'}</tbody>
        </table>
        ${footerHtml}
      `;
      openBrandedPrintWindow(`${brand.instituteName} - Stock Register`, bodyHtml);
      return;
    }

    if (this.activeTab === 1) {
      const rows = await this.fetchAllDailyRows();
      const rowsHtml = rows.map(d => `
        <tr>
          <td><strong>${this.escapeHtml(d.dateLabel)}</strong></td>
          <td class="num">+${d.poQty} pcs (${Number(d.poNetWeight).toFixed(3)}g)</td>
          <td class="num">-${d.soQty} pcs (${Number(d.soNetWeight).toFixed(3)}g)</td>
          <td class="num">+${d.srQty} pcs (${Number(d.srNetWeight).toFixed(3)}g)</td>
          <td class="num">-${d.prQty} pcs (${Number(d.prNetWeight).toFixed(3)}g)</td>
          <td class="num"><strong>${d.netQtyDelta >= 0 ? '+' + d.netQtyDelta : d.netQtyDelta} pcs (${Number(d.netWeightDelta).toFixed(3)}g)</strong></td>
          <td>${this.escapeHtml(d.itemsTooltip || d.itemsSummary || '-')}</td>
        </tr>`).join('');

      const bodyHtml = `
        <div class="head">
          <div class="brand-wrap">
            ${logoHtml}
            <div><h1>${this.escapeHtml(brand.instituteName)}</h1>${brand.branchAddress ? `<div class="org-addr">${this.escapeHtml(brand.branchAddress)}</div>` : ''}</div>
          </div>
          <div style="text-align:right;">
            <span class="doc-badge">DATE-WISE PO / SO / PR / SR SUMMARY</span>
            <div class="doc-date">Period: ${this.escapeHtml(periodLabel)} &bull; Days: ${rows.length}</div>
          </div>
        </div>
        <table>
          <thead>
            <tr><th>Date (IST)</th><th class="num">PO IN</th><th class="num">SO OUT</th><th class="num">SR IN</th><th class="num">PR OUT</th><th class="num">Day Net Delta</th><th>Ornaments Moved</th></tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="7">No date-wise movements found.</td></tr>'}</tbody>
        </table>
        ${footerHtml}
      `;
      openBrandedPrintWindow(`${brand.instituteName} - Date-Wise Stock Flow`, bodyHtml);
      return;
    }

    if (this.activeTab === 3) {
      const rows = this.oldGoldRows;
      const rowsHtml = rows.map(og => `
        <tr>
          <td>${this.escapeHtml(this.formatIstDateTime(og.orderDate))}</td>
          <td><strong>${this.escapeHtml(og.invoiceNumber)}</strong></td>
          <td>${this.escapeHtml(og.customerName)}</td>
          <td class="num">+${Number(og.oldGoldWeightGrams).toFixed(3)} g</td>
          <td class="num">₹ ${Number(og.oldGoldAmount).toFixed(2)}</td>
          <td class="num">₹ ${Number(og.billGrandTotal).toFixed(2)}</td>
          <td>${this.escapeHtml(og.salesPersonName || '-')}</td>
        </tr>`).join('');
      const bodyHtml = `
        <div class="head">
          <div class="brand-wrap">
            ${logoHtml}
            <div><h1>${this.escapeHtml(brand.instituteName)}</h1>${brand.branchAddress ? `<div class="org-addr">${this.escapeHtml(brand.branchAddress)}</div>` : ''}</div>
          </div>
          <div style="text-align:right;">
            <span class="doc-badge">OLD GOLD EXCHANGE REGISTER</span>
            <div class="doc-date">Total Weight: ${Number(this.oldGoldSummary?.totalOldGoldWeightGrams || 0).toFixed(3)} g &bull; Value: ₹ ${Number(this.oldGoldSummary?.totalOldGoldAmount || 0).toFixed(2)}</div>
          </div>
        </div>
        <table><thead><tr><th>Date (IST)</th><th>Invoice</th><th>Customer</th><th class="num">Old Gold Wt (g)</th><th class="num">Exchange Value</th><th class="num">Bill Total</th><th>Salesperson</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="7">No Old Gold entries found.</td></tr>'}</tbody></table>
        ${footerHtml}
      `;
      openBrandedPrintWindow(`${brand.instituteName} - Old Gold Exchange`, bodyHtml);
      return;
    }

    const rows = await this.fetchAllMovementRows();
    const rowsHtml = rows.map(m => `
      <tr>
        <td>${this.escapeHtml(this.formatIstDateTime(m.movementDate))}</td>
        <td>${this.isInMovement(m) ? '↓ IN' : '↑ OUT'} &bull; ${this.escapeHtml(m.movementType)}</td>
        <td><strong>${this.escapeHtml(m.referenceNumber)}</strong></td>
        <td><strong>${this.escapeHtml(m.itemName)}</strong><br><small>${this.escapeHtml(m.itemCode)} &bull; ${this.escapeHtml(m.purity)}</small></td>
        <td class="num">${m.qtyChange > 0 ? '+' + m.qtyChange : m.qtyChange}</td>
        <td class="num">${m.netWeightChange > 0 ? '+' + Number(m.netWeightChange).toFixed(3) : Number(m.netWeightChange).toFixed(3)} g</td>
        <td class="num"><strong>${m.balanceQty} pcs</strong> &bull; ${Number(m.balanceNetWeight).toFixed(3)} g</td>
        <td>${this.escapeHtml(m.notes || '-')}</td>
      </tr>`).join('');

    const bodyHtml = `
      <div class="head">
        <div class="brand-wrap">
          ${logoHtml}
          <div><h1>${this.escapeHtml(brand.instituteName)}</h1>${brand.branchAddress ? `<div class="org-addr">${this.escapeHtml(brand.branchAddress)}</div>` : ''}</div>
        </div>
        <div style="text-align:right;">
          <span class="doc-badge">IN / OUT STOCK MOVEMENT AUDIT TRAIL</span>
          <div class="doc-date">Period: ${this.escapeHtml(periodLabel)} &bull; Entries: ${rows.length}</div>
        </div>
      </div>
      <table>
        <thead>
          <tr><th>Date (IST)</th><th>Direction &amp; Type</th><th>Voucher / Ref</th><th>Ornament</th><th class="num">Qty Delta</th><th class="num">Net Wt Delta</th><th class="num">Closing Vault</th><th>Notes</th></tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="8">No movement trail records found.</td></tr>'}</tbody>
      </table>
      ${footerHtml}
    `;
    openBrandedPrintWindow(`${brand.instituteName} - Stock Movement Trail`, bodyHtml);
  }

  async exportActiveTabCsv(): Promise<void> {
    let headers: string[] = [];
    let csvRows: any[][] = [];
    let filePrefix = 'ornaments-stock-register';

    if (this.activeTab === 0) {
      const rows = await this.fetchAllAnalyticsRows();
      headers = [
        'Item Code', 'Item Name', 'Category', 'Metal', 'Purity', 'HUID', 'Vault',
        'Live Qty', 'Unit', 'Status', 'Opening Qty', 'Opening Net Wt (g)',
        'PO IN Qty', 'SR IN Qty', 'SO OUT Qty', 'PR OUT Qty', 'Adj Qty',
        'Closing Qty', 'Closing Net Wt (g)', 'Gross Wt (g)', 'Stone Wt (g)',
        'Net Wt (g)', 'Rate/g', 'Est. Valuation', 'Unsold Days', 'Last Activity IST', 'Last Ref'
      ];
      csvRows = rows.map(it => [
        it.itemCode, it.itemName, it.categoryName || '', it.metalType, it.purity,
        it.huidCode || 'MISSING', it.locationVault || '', it.currentQty, it.unit, it.stockStatus,
        it.openingQty ?? 0, Number(it.openingNetWeight ?? 0).toFixed(3),
        it.purchasedQty, it.saleReturnedQty, it.soldOutQty, it.purchaseReturnedQty, it.adjustmentsNetQty ?? 0,
        it.periodClosingQty ?? it.currentQty, Number(it.periodClosingNetWeight ?? it.currentNetWeight).toFixed(3),
        Number(it.currentGrossWeight).toFixed(3), Number(it.currentStoneWeight).toFixed(3), Number(it.currentNetWeight).toFixed(3),
        Number(it.ratePerGram).toFixed(2), Number(it.estimatedValuation).toFixed(2),
        it.unsoldDays ?? '', this.formatIstDateTime(it.lastMovementDate), it.lastReferenceNumber || ''
      ]);
      filePrefix = 'ornaments-stock-details';
    } else if (this.activeTab === 1) {
      const rows = await this.fetchAllDailyRows();
      headers = [
        'Date (IST)', 'PO Bills', 'PO Qty', 'PO Net Wt (g)',
        'SO Bills', 'SO Qty', 'SO Net Wt (g)',
        'SR Count', 'SR Qty', 'SR Net Wt (g)',
        'PR Count', 'PR Qty', 'PR Net Wt (g)',
        'Net Qty Delta', 'Net Wt Delta (g)', 'Ornaments Moved'
      ];
      csvRows = rows.map(d => [
        d.dateLabel, d.poBillsCount, d.poQty, Number(d.poNetWeight).toFixed(3),
        d.soBillsCount, d.soQty, Number(d.soNetWeight).toFixed(3),
        d.srCount, d.srQty, Number(d.srNetWeight).toFixed(3),
        d.prCount, d.prQty, Number(d.prNetWeight).toFixed(3),
        d.netQtyDelta, Number(d.netWeightDelta).toFixed(3), d.itemsTooltip || d.itemsSummary || ''
      ]);
      filePrefix = 'ornaments-datewise-flow';
    } else if (this.activeTab === 3) {
      headers = [
        'Date (IST)', 'Invoice Number', 'SO Number', 'Customer', 'Mobile',
        'Old Gold Weight (g)', 'Exchange Value', 'Bill Grand Total', 'Salesperson', 'Remarks'
      ];
      csvRows = this.oldGoldRows.map(og => [
        this.formatIstDateTime(og.orderDate),
        og.invoiceNumber, og.soNumber, og.customerName, og.customerMobile || '',
        Number(og.oldGoldWeightGrams || 0).toFixed(3),
        Number(og.oldGoldAmount || 0).toFixed(2),
        Number(og.billGrandTotal || 0).toFixed(2),
        og.salesPersonName || '', og.remarks || ''
      ]);
      filePrefix = 'ornaments-old-gold-exchange';
    } else {
      const rows = await this.fetchAllMovementRows();
      headers = [
        'Date (IST)', 'Direction', 'Movement Type', 'Reference Type', 'Voucher / Ref',
        'Item Code', 'Item Name', 'Metal', 'Purity', 'Qty Delta', 'Gross Wt Delta (g)',
        'Net Wt Delta (g)', 'Closing Balance Qty', 'Closing Balance Net Wt (g)', 'Notes', 'Created By'
      ];
      csvRows = rows.map(m => [
        this.formatIstDateTime(m.movementDate),
        this.isInMovement(m) ? 'IN' : 'OUT',
        m.movementType, m.referenceType, m.referenceNumber,
        m.itemCode, m.itemName, m.metalType, m.purity,
        m.qtyChange, Number(m.grossWeightChange).toFixed(3), Number(m.netWeightChange).toFixed(3),
        m.balanceQty, Number(m.balanceNetWeight).toFixed(3), m.notes || '', m.createdByName || ''
      ]);
      filePrefix = 'ornaments-movement-trail';
    }

    const csvEscape = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...csvRows.map(r => r.map(csvEscape).join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
