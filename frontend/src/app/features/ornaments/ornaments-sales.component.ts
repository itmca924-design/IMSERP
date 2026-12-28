import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, Subject, debounceTime, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import {
  OrnamentsService,
  OrnamentItemDto,
  OrnamentPartyDto,
  OrnamentSalesOrderDto,
  OrnamentSaleReturnDto,
  OrnamentUpiSettingsDto,
  OrnamentReturnableBillOptionDto,
  OrnamentReturnableLineDto
} from '../../core/services/ornaments.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';
import {
  buildOrnamentBrandContext,
  generateNpciQrDataUrl,
  openBrandedPrintWindow,
  openReturnNotePrintWindow,
  renderBrandLogoHtml,
  renderNpciPaymentPrintHtml,
  renderSignatoryFooterHtml
} from '../../core/utils/ornaments-print.util';
import { OrnamentsUpiQrBoxComponent } from './ornaments-upi-qr-box.component';
import { OrnamentsItemsSummaryDialogComponent } from './ornaments-items-summary-dialog.component';

@Component({
  selector: 'app-ornaments-sales',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatTabsModule, MatProgressSpinnerModule, MatDialogModule, MatMenuModule,
    MatTooltipModule, MatSortModule, MatPaginatorModule, LocalDatetimePipe, OrnamentsUpiQrBoxComponent,
    ResizableTableDirective, SelectSearchComponent, FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>point_of_sale</mat-icon></div>
          <div>
            <h2 class="page-title">Jewellery Billing (SO) &amp; Sale Return (SR)</h2>
            <p class="page-subtitle">POS GST Tax Invoice, Old Gold Exchange, Printable Bills, WhatsApp Share &amp; Customer Returns</p>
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
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openSoModal()">
            <mat-icon>add_card</mat-icon><span>New Sales Bill (SO)</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openSrModal()">
            <mat-icon>keyboard_return</mat-icon><span>New Sale Return (SR)</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="printSalesRegister()">
            <mat-icon>print</mat-icon><span>Print Register</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="exportSalesCsv()">
            <mat-icon>download</mat-icon><span>Export GST CSV</span>
          </button>
        </div>
      </div>

      <mat-card class="main-card">
        <mat-tab-group>
          <mat-tab label="Sales Invoices &amp; Orders ({{ ordersTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar five-col" [class.has-clear]="hasActiveFilters" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search invoice no, customer, mobile or item...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="INV-2627, Gold Box Chain..." />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Bill Type</mat-label>
                  <mat-select formControlName="orderType">
                    <mat-option value="All">All Types</mat-option>
                    <mat-option value="TaxInvoice">Tax Invoice</mat-option>
                    <mat-option value="Estimate">Estimate / Quotation</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Payment Status</mat-label>
                  <mat-select formControlName="paymentStatus">
                    <mat-option value="All">All Bills</mat-option>
                    <mat-option value="Due">Pending Due</mat-option>
                    <mat-option value="Settled">Settled / Paid</mat-option>
                    <mat-option value="Cancelled">Cancelled</mat-option>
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
                @if (hasActiveFilters) {
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="clearFilters()">
                    <mat-icon>filter_alt_off</mat-icon><span>Clear</span>
                  </button>
                }
              </div>

              <div class="server-grid-shell">
                <div class="grid-resize-hint">
                  <mat-icon>expand_more</mat-icon>
                  <span>Click any Sales Bill row to expand ornament rate, making, discount, old gold &amp; GST breakup &bull; Drag header edges to resize</span>
                </div>
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onSoSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th class="col-actions" style="width: 38px;"></th>
                        <th mat-sort-header="invoiceNumber">Invoice / SO</th>
                        <th mat-sort-header="customerName">Customer</th>
                        <th>Ornament Items</th>
                        <th mat-sort-header="orderDate">Date (IST)</th>
                        <th mat-sort-header="totalNetWeight">Qty / Net Wt</th>
                        <th mat-sort-header="grandTotal">Grand Total</th>
                        <th mat-sort-header="balanceAmount">Paid / Due</th>
                        <th mat-sort-header="paymentMode">Mode</th>
                        <th class="col-actions">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (so of orders; track so.id) {
                        <tr class="orn-expand-parent-row" [class.is-expanded]="expandedSoId === so.id" (click)="toggleSoExpand(so)">
                          <td class="orn-expand-toggle-cell">
                            <button
                              type="button"
                              class="orn-expand-chev-btn"
                              [class.rotated]="expandedSoId === so.id"
                              (click)="$event.stopPropagation(); toggleSoExpand(so)"
                              matTooltip="Expand item &amp; billing breakup">
                              <mat-icon>chevron_right</mat-icon>
                            </button>
                          </td>
                          <td>
                            <strong>{{ so.invoiceNumber }}</strong>
                            <div class="sub">
                              {{ so.orderType }} &bull; {{ so.soNumber }}
                              @if (so.status === 'Cancelled') { &bull; <strong class="cancel-tag">Cancelled</strong> }
                              @else if (so.status === 'Converted') { &bull; <strong class="converted-tag">Converted</strong> }
                            </div>
                          </td>
                          <td>
                            <strong>{{ so.customerName }}</strong>
                            <div class="sub">{{ so.customerMobile || '' }}</div>
                          </td>
                          <td (click)="$event.stopPropagation()">
                            @if (so.itemSummary) {
                              <button
                                type="button"
                                class="orn-items-trigger"
                                (click)="openItemsModal('Ornaments in Sales Bill', so.invoiceNumber + ' • ' + so.customerName, formatQtyWtBadge(so.totalQty, so.totalNetWeight), so.itemsTooltip, so.itemSummary)">
                                <mat-icon>format_list_numbered</mat-icon>
                                <span>{{ so.itemSummary }}</span>
                              </button>
                            } @else {
                              <span>-</span>
                            }
                          </td>
                          <td>{{ so.orderDate | localDatetime:'datetime' }}</td>
                          <td>{{ so.totalQty }} pcs &bull; <strong>{{ so.totalNetWeight | number:'1.3-3' }} g</strong></td>
                          <td>
                            <strong>&#8377; {{ so.grandTotal | number:'1.2-2' }}</strong>
                            @if (so.oldGoldExchangeAmount > 0) {
                              <div class="sub">Old Gold: -&#8377;{{ so.oldGoldExchangeAmount | number:'1.0-0' }}</div>
                            }
                          </td>
                          <td>
                            @if (so.status === 'Cancelled') {
                              <span class="cancel-pill">Cancelled</span>
                            } @else {
                              <div>Paid: &#8377; {{ so.paidAmount | number:'1.0-0' }}</div>
                              @if (so.balanceAmount > 0) { <div class="due-text">Due: &#8377; {{ so.balanceAmount | number:'1.0-0' }}</div> }
                            }
                          </td>
                          <td>{{ so.paymentMode }}</td>
                          <td (click)="$event.stopPropagation()">
                            <div class="row-actions">
                              @if (so.status !== 'Cancelled') {
                                <button type="button" mat-icon-button [matMenuTriggerFor]="soMenu" matTooltip="Actions" aria-label="Sales Bill Actions">
                                  <mat-icon>more_vert</mat-icon>
                                </button>
                                <mat-menu #soMenu="matMenu">
                                  <button type="button" mat-menu-item (click)="printInvoice(so)">
                                    <mat-icon color="primary">print</mat-icon>
                                    <span>Bill</span>
                                  </button>
                                  @if (so.orderType === 'Estimate' && so.status !== 'Converted') {
                                    <button type="button" mat-menu-item (click)="convertEstimateToInvoice(so)">
                                      <mat-icon color="primary">receipt_long</mat-icon>
                                      <span>Convert to Tax Invoice</span>
                                    </button>
                                  }
                                  @if (so.balanceAmount > 0 && so.orderType !== 'Estimate') {
                                    <button type="button" mat-menu-item (click)="openReceivePayment(so)">
                                      <mat-icon color="primary">payments</mat-icon>
                                      <span>Pay</span>
                                    </button>
                                  }
                                  @if ((so.orderType === 'Estimate' && so.status !== 'Converted') || (so.orderType !== 'Estimate' && so.paidAmount <= 0)) {
                                    <button type="button" mat-menu-item (click)="cancelSo(so)">
                                      <mat-icon color="warn">cancel</mat-icon>
                                      <span>Cancel</span>
                                    </button>
                                  }
                                </mat-menu>
                              } @else {
                                <span class="cancel-pill">Cancelled</span>
                              }
                            </div>
                          </td>
                        </tr>
                        <tr class="orn-expand-detail-row" [class.is-open]="expandedSoId === so.id">
                          <td colspan="10">
                            <div class="orn-accordion-anim-wrap" [class.open]="expandedSoId === so.id">
                              <div class="orn-accordion-anim-inner">
                                <div class="orn-expand-surface">
                                  @if (loadingSoDetailId === so.id && !soDetailCache[so.id]) {
                                    <div class="orn-inline-loader">
                                      <mat-spinner diameter="22"></mat-spinner>
                                      <span>Loading Invoice line breakup...</span>
                                    </div>
                                  } @else if (soDetailCache[so.id]; as d) {
                                    <div class="orn-expand-head">
                                      <div class="orn-ep-title">
                                        <mat-icon>receipt_long</mat-icon>
                                        <span>{{ d.invoiceNumber }} &bull; {{ d.customerName }} ({{ d.items?.length || 0 }} {{ (d.items?.length || 0) === 1 ? 'Ornament' : 'Ornaments' }})</span>
                                      </div>
                                      <div class="orn-ep-badges">
                                        <span class="orn-ep-stat">{{ d.totalQty }} pcs &bull; {{ d.totalNetWeight | number:'1.3-3' }} g Net</span>
                                        @if (d.oldGoldExchangeAmount > 0) {
                                          <span class="orn-ep-stat warn">Old Gold: -&#8377; {{ d.oldGoldExchangeAmount | number:'1.0-0' }} ({{ d.oldGoldExchangeWeight | number:'1.3-3' }}g)</span>
                                        }
                                        <span class="orn-ep-stat ok">Grand: &#8377; {{ d.grandTotal | number:'1.2-2' }}</span>
                                        @if (d.balanceAmount > 0 && d.status !== 'Cancelled' && d.orderType !== 'Estimate') {
                                          <span class="orn-ep-stat due">Due: &#8377; {{ d.balanceAmount | number:'1.2-2' }}</span>
                                        }
                                        @if (d.status !== 'Cancelled') {
                                          <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="printInvoice(d)">
                                            <mat-icon>print</mat-icon><span>Bill</span>
                                          </button>
                                          @if (d.orderType === 'Estimate' && d.status !== 'Converted') {
                                            <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="convertEstimateToInvoice(d)">
                                              <mat-icon>receipt_long</mat-icon><span>Convert to Invoice</span>
                                            </button>
                                          }
                                          @if (d.balanceAmount > 0 && d.orderType !== 'Estimate') {
                                            <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="openReceivePayment(d)">
                                              <mat-icon>payments</mat-icon><span>Pay</span>
                                            </button>
                                          }
                                        }
                                      </div>
                                    </div>

                                    @if (d.items && d.items.length > 0) {
                                      <div class="orn-nested-wrap">
                                        <table class="orn-nested-table">
                                          <thead>
                                            <tr>
                                              <th style="width: 34px;">#</th>
                                              <th>Ornament &amp; HUID</th>
                                              <th>Metal &amp; Purity</th>
                                              <th>Qty</th>
                                              <th>Gross / Stone / Net Wt (g)</th>
                                              <th>Rate / g</th>
                                              <th>Making + Stone</th>
                                              <th>Discount</th>
                                              <th>GST</th>
                                              <th>Line Total</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            @for (it of d.items; track it.id || $index; let idx = $index) {
                                              <tr>
                                                <td>{{ idx + 1 }}</td>
                                                <td>
                                                  <strong>{{ it.itemName }}</strong>
                                                  @if (it.huidCode || it.locationVault) {
                                                    <div class="sub">
                                                      @if (it.huidCode) { HUID: {{ it.huidCode }} }
                                                      @if (it.huidCode && it.locationVault) { &bull; }
                                                      @if (it.locationVault) { Rack: {{ it.locationVault }} }
                                                    </div>
                                                  }
                                                </td>
                                                <td><span class="orn-purity-pill">{{ it.metalType }} {{ it.purity }}</span></td>
                                                <td><strong>{{ it.qty }}</strong></td>
                                                <td>
                                                  <strong>{{ it.netWeight | number:'1.3-3' }} g Net</strong>
                                                  <div class="sub">G: {{ it.grossWeight | number:'1.3-3' }}g &bull; S: {{ (it.stoneWeight || 0) | number:'1.3-3' }}g</div>
                                                </td>
                                                <td>&#8377; {{ it.ratePerGram | number:'1.2-2' }}</td>
                                                <td>
                                                  &#8377; {{ ((it.makingCharges || 0) + (it.stoneCharges || 0)) | number:'1.2-2' }}
                                                  @if (it.stoneCharges > 0) {
                                                    <div class="sub">M: {{ it.makingCharges | number:'1.0-0' }} + S: {{ it.stoneCharges | number:'1.0-0' }}</div>
                                                  }
                                                </td>
                                                <td>{{ (it.discountAmount || 0) > 0 ? ('-₹ ' + (it.discountAmount | number:'1.2-2')) : '-' }}</td>
                                                <td>
                                                  {{ it.gstPercent | number:'1.0-2' }}%
                                                  <div class="sub">&#8377; {{ (it.gstAmount || 0) | number:'1.2-2' }}</div>
                                                </td>
                                                <td><strong>&#8377; {{ it.lineTotal | number:'1.2-2' }}</strong></td>
                                              </tr>
                                            }
                                          </tbody>
                                        </table>
                                      </div>
                                    }

                                    <div class="orn-expand-footer">
                                      <div class="orn-ef-meta">
                                        <span><strong>Bullion SubTotal:</strong> &#8377; {{ d.subTotalAmount | number:'1.2-2' }}</span>
                                        <span><strong>Making:</strong> &#8377; {{ d.makingAmount | number:'1.2-2' }}</span>
                                        @if (d.discountAmount > 0) {
                                          <span><strong>Bill Discount:</strong> -&#8377; {{ d.discountAmount | number:'1.2-2' }}</span>
                                        }
                                        <span><strong>GST:</strong> &#8377; {{ d.gstAmount | number:'1.2-2' }}</span>
                                        <span><strong>Mode:</strong> {{ d.paymentMode }}</span>
                                      </div>
                                      <div class="orn-ef-meta">
                                        @if (d.customerGstin) {
                                          <span><strong>GSTIN:</strong> {{ d.customerGstin }}</span>
                                        }
                                        @if (d.remarks) {
                                          <span><strong>Notes:</strong> {{ d.remarks }}</span>
                                        }
                                        @if (d.salesPersonName) {
                                          <span class="sub">By: {{ d.salesPersonName }}</span>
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
                      @if (!loading && orders.length === 0) {
                        <tr><td colspan="10" class="empty-cell">No sales invoices created yet.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator
                  [length]="ordersTotalCount"
                  [pageIndex]="ordersPageNumber - 1"
                  [pageSize]="ordersPageSize"
                  [pageSizeOptions]="[10, 25, 50, 100]"
                  showFirstLastButtons
                  (page)="onSoPage($event)">
                </mat-paginator>
              </div>
            </div>
          </mat-tab>

          <mat-tab label="Sale Returns ({{ returnsTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar three-col" [class.has-clear]="hasActiveFilters" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search SR number, customer, item or reason...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="SR-2627, Gold Box Chain..." />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date-field">
                  <mat-label>From Date</mat-label>
                  <input matInput type="date" formControlName="fromDate" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="date-field">
                  <mat-label>To Date</mat-label>
                  <input matInput type="date" formControlName="toDate" />
                </mat-form-field>
                @if (hasActiveFilters) {
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="clearFilters()">
                    <mat-icon>filter_alt_off</mat-icon><span>Clear</span>
                  </button>
                }
              </div>
              <div class="server-grid-shell">
                <div class="grid-resize-hint">
                  <mat-icon>expand_more</mat-icon>
                  <span>Click any Sale Return row to expand returned ornament items &amp; refund breakup &bull; Drag header edges to resize</span>
                </div>
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onSrSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th class="col-actions" style="width: 38px;"></th>
                        <th mat-sort-header="srNumber">SR Number</th>
                        <th mat-sort-header="customerName">Customer</th>
                        <th>Ornament Items</th>
                        <th mat-sort-header="returnDate">Return Date (IST)</th>
                        <th mat-sort-header="totalNetWeight">Qty / Net Wt</th>
                        <th mat-sort-header="grandTotal">Credit Value</th>
                        <th>Refund Mode</th>
                        <th>Reason</th>
                        <th class="col-actions">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (sr of returns; track sr.id) {
                        <tr class="orn-expand-parent-row" [class.is-expanded]="expandedSrId === sr.id" (click)="toggleSrExpand(sr)">
                          <td class="orn-expand-toggle-cell">
                            <button
                              type="button"
                              class="orn-expand-chev-btn"
                              [class.rotated]="expandedSrId === sr.id"
                              (click)="$event.stopPropagation(); toggleSrExpand(sr)"
                              matTooltip="Expand returned items breakup">
                              <mat-icon>chevron_right</mat-icon>
                            </button>
                          </td>
                          <td>
                            <strong>{{ sr.srNumber }}</strong>
                            @if (sr.invoiceNumber) { <div class="sub">Ref: {{ sr.invoiceNumber }}</div> }
                          </td>
                          <td>{{ sr.customerName }}</td>
                          <td (click)="$event.stopPropagation()">
                            @if (sr.itemSummary) {
                              <button
                                type="button"
                                class="orn-items-trigger"
                                (click)="openItemsModal('Ornaments in Sale Return', sr.srNumber + ' • ' + sr.customerName, formatQtyWtBadge(sr.totalQty, sr.totalNetWeight), sr.itemsTooltip, sr.itemSummary)">
                                <mat-icon>format_list_numbered</mat-icon>
                                <span>{{ sr.itemSummary }}</span>
                              </button>
                            } @else {
                              <span>-</span>
                            }
                          </td>
                          <td>{{ sr.returnDate | localDatetime:'datetime' }}</td>
                          <td>{{ sr.totalQty }} pcs &bull; {{ sr.totalNetWeight | number:'1.3-3' }} g</td>
                          <td><strong>&#8377; {{ sr.grandTotal | number:'1.2-2' }}</strong></td>
                          <td>{{ sr.refundMode }}</td>
                          <td>{{ sr.reason || '-' }}</td>
                          <td (click)="$event.stopPropagation()">
                            <div class="row-actions">
                              <button type="button" mat-icon-button [matMenuTriggerFor]="srMenu" matTooltip="Actions" aria-label="Sale Return Actions">
                                <mat-icon>more_vert</mat-icon>
                              </button>
                              <mat-menu #srMenu="matMenu">
                                <button type="button" mat-menu-item (click)="printSaleReturn(sr)">
                                  <mat-icon color="primary">print</mat-icon>
                                  <span>Note</span>
                                </button>
                                <button type="button" mat-menu-item (click)="openCustomerLedger(sr.customerId)">
                                  <mat-icon color="primary">account_balance_wallet</mat-icon>
                                  <span>Ledger</span>
                                </button>
                              </mat-menu>
                            </div>
                          </td>
                        </tr>
                        <tr class="orn-expand-detail-row" [class.is-open]="expandedSrId === sr.id">
                          <td colspan="10">
                            <div class="orn-accordion-anim-wrap" [class.open]="expandedSrId === sr.id">
                              <div class="orn-accordion-anim-inner">
                                <div class="orn-expand-surface">
                                  @if (loadingSrDetailId === sr.id && !srDetailCache[sr.id]) {
                                    <div class="orn-inline-loader">
                                      <mat-spinner diameter="22"></mat-spinner>
                                      <span>Loading Sale Return details...</span>
                                    </div>
                                  } @else if (srDetailCache[sr.id]; as d) {
                                    <div class="orn-expand-head">
                                      <div class="orn-ep-title">
                                        <mat-icon>keyboard_return</mat-icon>
                                        <span>{{ d.srNumber }} &bull; {{ d.customerName }} ({{ d.items?.length || 0 }} {{ (d.items?.length || 0) === 1 ? 'Ornament' : 'Ornaments' }})</span>
                                      </div>
                                      <div class="orn-ep-badges">
                                        @if (d.invoiceNumber) {
                                          <span class="orn-ep-stat">Against Invoice: {{ d.invoiceNumber }}</span>
                                        }
                                        <span class="orn-ep-stat">{{ d.totalQty }} pcs &bull; {{ d.totalNetWeight | number:'1.3-3' }} g Net</span>
                                        <span class="orn-ep-stat ok">Credit / Refund: &#8377; {{ (d.refundAmount || d.grandTotal) | number:'1.2-2' }}</span>
                                        <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="printSaleReturn(d)">
                                          <mat-icon>print</mat-icon><span>Note</span>
                                        </button>
                                        <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="openCustomerLedger(d.customerId)">
                                          <mat-icon>account_balance_wallet</mat-icon><span>Ledger</span>
                                        </button>
                                      </div>
                                    </div>

                                    @if (d.reason) {
                                      <div class="orn-reason-strip">
                                        <mat-icon>info</mat-icon>
                                        <span><strong>Return Reason:</strong> {{ d.reason }}</span>
                                      </div>
                                    }

                                    @if (d.items && d.items.length > 0) {
                                      <div class="orn-nested-wrap">
                                        <table class="orn-nested-table">
                                          <thead>
                                            <tr>
                                              <th style="width: 34px;">#</th>
                                              <th>Ornament Name</th>
                                              <th>Purity</th>
                                              <th>Qty Returned</th>
                                              <th>Gross / Net Wt (g)</th>
                                              <th>Rate / g</th>
                                              <th>Making</th>
                                              <th>GST</th>
                                              <th>Credit Value</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            @for (it of d.items; track it.id || $index; let idx = $index) {
                                              <tr>
                                                <td>{{ idx + 1 }}</td>
                                                <td>
                                                  <strong>{{ it.itemName }}</strong>
                                                  @if (it.locationVault) {
                                                    <div class="sub">Rack: {{ it.locationVault }}</div>
                                                  }
                                                </td>
                                                <td><span class="orn-purity-pill">{{ it.purity }}</span></td>
                                                <td><strong>{{ it.qty }}</strong></td>
                                                <td>
                                                  <strong>{{ it.netWeight | number:'1.3-3' }} g Net</strong>
                                                  <div class="sub">Gross: {{ it.grossWeight | number:'1.3-3' }} g</div>
                                                </td>
                                                <td>&#8377; {{ it.ratePerGram | number:'1.2-2' }}</td>
                                                <td>&#8377; {{ (it.makingCharges || 0) | number:'1.2-2' }}</td>
                                                <td>
                                                  {{ it.gstPercent | number:'1.0-2' }}%
                                                  <div class="sub">&#8377; {{ (it.gstAmount || 0) | number:'1.2-2' }}</div>
                                                </td>
                                                <td><strong>&#8377; {{ it.lineTotal | number:'1.2-2' }}</strong></td>
                                              </tr>
                                            }
                                          </tbody>
                                        </table>
                                      </div>
                                    }

                                    <div class="orn-expand-footer">
                                      <div class="orn-ef-meta">
                                        <span><strong>Taxable SubTotal:</strong> &#8377; {{ d.subTotalAmount | number:'1.2-2' }}</span>
                                        <span><strong>GST Reversed:</strong> &#8377; {{ d.gstAmount | number:'1.2-2' }}</span>
                                        <span><strong>Refund Mode:</strong> {{ d.refundMode }}</span>
                                      </div>
                                      @if (d.remarks) {
                                        <span><strong>Remarks:</strong> {{ d.remarks }}</span>
                                      }
                                    </div>
                                  }
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      }
                      @if (!loading && returns.length === 0) {
                        <tr><td colspan="10" class="empty-cell">No sale returns recorded yet.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator
                  [length]="returnsTotalCount"
                  [pageIndex]="returnsPageNumber - 1"
                  [pageSize]="returnsPageSize"
                  [pageSizeOptions]="[10, 25, 50, 100]"
                  showFirstLastButtons
                  (page)="onSrPage($event)">
                </mat-paginator>
              </div>
            </div>
          </mat-tab>
        </mat-tab-group>
      </mat-card>

      @if (showModal) {
        <div class="modal-backdrop" (click)="showModal = false">
          <div class="modal-card modal-xl" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>{{ modalMode === 'SO' ? 'point_of_sale' : 'keyboard_return' }}</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ modalMode === 'SO' ? 'Jewellery Sales Billing (SO / Tax Invoice)' : 'Customer Sale Return (SR / Credit Note)' }}</h2>
                  <p class="dialog-subtitle">Live weight valuation, making charges, GST &amp; instant stock/ledger update</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="txForm" (ngSubmit)="submitTransaction()" class="dialog-body">
              @if (sourceEstimateNumber) {
                <div class="orn-reason-strip" style="background:#eff6ff; border-color:#bfdbfe; color:#1e3a8a;">
                  <mat-icon style="color:#2563eb;">receipt_long</mat-icon>
                  <span>
                    Converting Estimate <strong>{{ sourceEstimateNumber }}</strong> into a Final GST Tax Invoice &bull; Review weights, stock &amp; payment before saving
                  </span>
                </div>
              }
              <div class="form-grid-4">
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Customer</mat-label>
                  <mat-select formControlName="customerId" (selectionChange)="onModalCustomerChange($event.value)" (closed)="customerSearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="customerSearch" placeholder="Search customer name or mobile..."></app-select-search>
                    </mat-option>
                    @for (c of customers | filterOptions:customerSearch:['fullName','mobile','partyCode']:txForm.get('customerId')?.value; track c.id) {
                      <mat-option [value]="c.id">{{ c.fullName }} ({{ c.mobile }})</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                @if (modalMode === 'SO') {
                  <mat-form-field appearance="outline">
                    <mat-label>Bill Type</mat-label>
                    <mat-select formControlName="orderType">
                      <mat-option value="TaxInvoice">Final GST Tax Invoice</mat-option>
                      <mat-option value="Estimate">Quotation / Estimate</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Payment Mode</mat-label>
                    <mat-select formControlName="paymentMode">
                      <mat-option value="Cash">Cash</mat-option>
                      <mat-option value="UPI">UPI</mat-option>
                      <mat-option value="Card">Card</mat-option>
                      <mat-option value="Bank">Bank / RTGS</mat-option>
                      <mat-option value="Credit">Credit Account</mat-option>
                    </mat-select>
                  </mat-form-field>
                } @else {
                  <mat-form-field appearance="outline" class="span-2">
                    <mat-label>Original Invoice (Auto-Load Sold Items)</mat-label>
                    <mat-select
                      formControlName="salesOrderId"
                      panelWidth=""
                      panelClass="orn-item-select-panel"
                      [disabled]="loadingReturnBills"
                      (selectionChange)="onSelectReturnInvoice($event.value)"
                      (closed)="invoiceSearch = ''">
                      <mat-option disabled class="select-search-option">
                        <app-select-search [(searchText)]="invoiceSearch" placeholder="Search invoice no..."></app-select-search>
                      </mat-option>
                      <mat-option [value]="''">Manual Return (Without Linked Invoice)</mat-option>
                      @for (inv of returnableInvoices | filterOptions:invoiceSearch:['billNumber','secondaryNumber']:txForm.get('salesOrderId')?.value; track inv.id) {
                        <mat-option [value]="inv.id" [disabled]="inv.isFullyReturned">
                          <div class="orn-opt-row">
                            <div class="orn-opt-main">
                              <span class="orn-opt-name">{{ inv.billNumber }} &bull; {{ inv.billDate | localDatetime:'date' }}</span>
                              <span class="orn-opt-meta">
                                Billed: {{ inv.originalQty }} pcs / {{ inv.originalNetWeight | number:'1.3-3' }}g &bull; &#8377; {{ inv.grandTotal | number:'1.2-2' }}
                              </span>
                            </div>
                            @if (inv.isFullyReturned) {
                              <span class="orn-opt-stock dup">Fully Returned</span>
                            } @else {
                              <span class="orn-opt-stock">
                                Left: {{ inv.remainingQty }} pcs / {{ inv.remainingNetWeight | number:'1.3-3' }}g
                              </span>
                            }
                          </div>
                        </mat-option>
                      }
                    </mat-select>
                    @if (loadingReturnBills) {
                      <mat-hint>Loading customer invoices...</mat-hint>
                    } @else if (returnableInvoices.length === 0) {
                      <mat-hint>No finalized invoices found — manual return allowed.</mat-hint>
                    }
                  </mat-form-field>
                  <mat-form-field appearance="outline" class="span-2">
                    <mat-label>Refund / Settlement Mode</mat-label>
                    <mat-select formControlName="refundMode">
                      <mat-option value="LedgerAdjust">Adjust in Customer Ledger</mat-option>
                      <mat-option value="Cash">Cash Refund Paid</mat-option>
                      <mat-option value="UPI">UPI Refund Paid</mat-option>
                      <mat-option value="Bank">Bank Transfer Refund</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline" class="span-2">
                    <mat-label>Return Reason</mat-label>
                    <input matInput formControlName="reason" required placeholder="Size exchange, upgrade..." />
                    @if (isReturnReasonMissing) {
                      <mat-hint style="color:#dc2626; font-weight:600;">Return reason is mandatory to confirm.</mat-hint>
                    }
                  </mat-form-field>
                }
              </div>

              <div class="lines-header">
                <strong>Ornaments / Jewellery Line Items @if (loadingReturnLines) { <span class="sub">(Loading invoice items...)</span> }</strong>
                <button
                  type="button"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="loadingReturnLines || (isBillLinkedReturn ? lineControls.length >= returnableLineCount : (items.length > 0 && lineControls.length >= items.length))"
                  (click)="addLine()">
                  <mat-icon>add</mat-icon><span>Add Item Row</span>
                </button>
              </div>

              <div class="table-responsive line-items-wrap" formArrayName="items">
                <table class="erp-table line-items-table">
                  <thead>
                    <tr>
                      <th class="col-item">Select Item *</th>
                      <th class="col-qty">Qty</th>
                      <th class="col-wt">Gross (g)</th>
                      <th class="col-wt">Stone (g)</th>
                      <th class="col-wt">Net (g)</th>
                      <th class="col-rate">Rate/g (&#8377;)</th>
                      <th class="col-rate">Making (&#8377;)</th>
                      <th class="col-gst">GST %</th>
                      <th class="col-total">Total</th>
                      <th class="col-del"></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of lineControls; track line; let idx = $index) {
                      <tr [formGroupName]="idx">
                        <td class="col-item">
                          <div class="line-item-cell">
                            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-w line-item-select">
                              <mat-select
                                formControlName="ornamentItemId"
                                placeholder="Choose ornament..."
                                panelWidth=""
                                panelClass="orn-item-select-panel"
                                (selectionChange)="onSelectItem(idx, $event.value)"
                                (closed)="itemSearch = ''">
                                <mat-select-trigger>
                                  {{ line.get('itemName')?.value || 'Choose ornament...' }}
                                </mat-select-trigger>
                                <mat-option disabled class="select-search-option">
                                  <app-select-search [(searchText)]="itemSearch" placeholder="Search item, purity, SKU..."></app-select-search>
                                </mat-option>
                                @for (it of items | filterOptions:itemSearch:['itemName','itemCode','purity','huidCode']:line.get('ornamentItemId')?.value; track it.id) {
                                  <mat-option [value]="it.id" [disabled]="!!getOtherRowNumberForItem(idx, it.id) || !isItemAllowedInLinkedReturn(it.id)">
                                    <div class="orn-opt-row">
                                      <div class="orn-opt-main">
                                        <span class="orn-opt-name">{{ it.itemName }}</span>
                                        <span class="orn-opt-meta">
                                          {{ it.purity }}
                                          @if (it.itemCode) { • {{ it.itemCode }} }
                                          @if (it.locationVault) { • Rack: {{ it.locationVault }} }
                                        </span>
                                      </div>
                                      @if (getOtherRowNumberForItem(idx, it.id); as dupRow) {
                                        <span class="orn-opt-stock dup">Added (#{{ dupRow }})</span>
                                      } @else if (isBillLinkedReturn) {
                                        @if (getReturnableLine(it.id); as rl) {
                                          <span class="orn-opt-stock" [class.empty]="rl.maxAllowedQty <= 0">
                                            Returnable: {{ rl.maxAllowedQty }} pcs • {{ rl.maxAllowedNetWeight | number:'1.3-3' }}g
                                          </span>
                                        } @else {
                                          <span class="orn-opt-stock empty">Not on Invoice</span>
                                        }
                                      } @else {
                                        <span class="orn-opt-stock" [class.empty]="it.currentQty <= 0">
                                          {{ it.currentQty }} pcs • {{ it.currentNetWeight }}g
                                        </span>
                                      }
                                    </div>
                                  </mat-option>
                                }
                              </mat-select>
                            </mat-form-field>
                            @if (getDuplicateItemError(idx); as dupErr) {
                              <div class="cell-err">{{ dupErr }}</div>
                            } @else if (isBillLinkedReturn && line.get('maxReturnQty')?.value != null) {
                              <div class="line-stock-sub">
                                <span>{{ line.get('purity')?.value }}</span>
                                <span class="dot-sep">&bull;</span>
                                <span>Max Return: {{ line.get('maxReturnQty')?.value }} pcs / {{ line.get('maxReturnNetWt')?.value | number:'1.3-3' }}g</span>
                              </div>
                            } @else if (getSelectedItem(idx); as sel) {
                              <div class="line-stock-sub" [class.out]="sel.currentQty <= 0">
                                <span>{{ sel.purity }}</span>
                                <span class="dot-sep">&bull;</span>
                                <span class="stock-val">Stock: {{ sel.currentQty }} pcs / {{ sel.currentNetWeight }}g</span>
                                @if (sel.locationVault) {
                                  <span class="dot-sep">&bull;</span>
                                  <span>Rack: {{ sel.locationVault }}</span>
                                }
                              </div>
                            }
                          </div>
                        </td>
                        <td class="col-qty">
                          <input
                            class="cell-input"
                            [class.invalid-cell]="!!getQtyError(idx)"
                            type="number"
                            min="1"
                            formControlName="qty"
                            (input)="onQtyChange(idx)" />
                          @if (getQtyError(idx); as err) {
                            <div class="cell-err">{{ err }}</div>
                          }
                        </td>
                        <td class="col-wt">
                          <input class="cell-input" type="number" min="0" step="0.001" formControlName="grossWeight" (input)="syncNetWeight(idx)" />
                        </td>
                        <td class="col-wt">
                          <input
                            class="cell-input"
                            [class.invalid-cell]="!!getStoneError(idx)"
                            type="number"
                            min="0"
                            step="0.001"
                            formControlName="stoneWeight"
                            (input)="syncNetWeight(idx)" />
                          @if (getStoneError(idx); as err) {
                            <div class="cell-err">{{ err }}</div>
                          }
                        </td>
                        <td class="col-wt">
                          <input
                            class="cell-input"
                            [class.invalid-cell]="!!getNetWeightError(idx)"
                            type="number"
                            min="0"
                            step="0.001"
                            formControlName="netWeight"
                            (input)="syncMakingFromWeight(idx)" />
                          @if (getNetWeightError(idx); as err) {
                            <div class="cell-err">{{ err }}</div>
                          }
                        </td>
                        <td class="col-rate">
                          <input
                            class="cell-input"
                            [class.invalid-cell]="!!getRateError(idx)"
                            type="number"
                            min="0"
                            step="0.01"
                            formControlName="ratePerGram"
                            (input)="syncMakingFromWeight(idx)" />
                          @if (getRateError(idx); as err) {
                            <div class="cell-err">{{ err }}</div>
                          }
                        </td>
                        <td class="col-rate"><input class="cell-input" type="number" min="0" step="0.01" formControlName="makingCharges" /></td>
                        <td class="col-gst"><input class="cell-input" type="number" min="0" step="0.01" formControlName="gstPercent" /></td>
                        <td class="col-total"><span class="line-total-val">&#8377; {{ computeLineTotal(idx) | number:'1.2-2' }}</span></td>
                        <td class="col-del">
                          @if (lineControls.length > 1) {
                            <button type="button" mat-icon-button color="warn" class="line-del-btn" (click)="removeLine(idx)"><mat-icon>delete</mat-icon></button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              @if (modalMode === 'SO') {
                <div class="form-grid-4">
                  <mat-form-field appearance="outline">
                    <mat-label>Discount (&#8377;)</mat-label>
                    <input matInput type="number" formControlName="discountAmount" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Old Gold Exchange Wt (g)</mat-label>
                    <input matInput type="number" step="0.001" formControlName="oldGoldExchangeWeight" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Old Gold Deduction (&#8377;)</mat-label>
                    <input matInput type="number" formControlName="oldGoldExchangeAmount" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Paid Now (&#8377;)</mat-label>
                    <input matInput type="number" formControlName="paidAmount" />
                  </mat-form-field>
                </div>
              }

              <div class="totals-bar">
                <div class="grand-box">
                  <span>Net Payable Total</span>
                  <strong>&#8377; {{ computeGrandTotal() | number:'1.2-2' }}</strong>
                </div>
              </div>

              @if (modalMode === 'SO' && txForm.get('orderType')?.value !== 'Estimate' && txForm.get('paymentMode')?.value === 'UPI') {
                <app-ornaments-upi-qr-box
                  [upiSettings]="upiSettings"
                  [amount]="salesModalQrAmount"
                  [note]="'Showroom Jewellery Bill'"
                  [heading]="'Customer UPI Scan & Pay (NPCI Live QR)'"
                  [compact]="true"
                  [showMissingHint]="true">
                </app-ornaments-upi-qr-box>
              }

              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showModal = false">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || isReturnReasonMissing || hasLineValidationErrors()">
                  {{ saving ? 'Saving...' : (modalMode === 'SO' ? 'Generate Bill & Save' : 'Confirm Sale Return') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .page-container { padding: 0 0 40px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px; }
    .page-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px; padding: 16px 20px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; }
    .header-left { display: flex; align-items: center; gap: 14px; }
    .header-icon-box { width: 46px; height: 46px; border-radius: 12px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; }
    .page-title { margin: 0; font-size: 1.35rem; font-weight: 800; color: #1e3a8a; }
    .page-subtitle { margin: 2px 0 0; font-size: 0.85rem; color: #64748b; }
    .header-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .branch-select { min-width: 295px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; }
    .row-actions { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
    .single-loader-card { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 40px; background: #fff; border-radius: 12px; border: 1px solid #e2e8f0; }
    .main-card { border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; }
    .tab-body { padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .filter-bar {
      display: grid; gap: 10px; align-items: center; width: 100%;
      > mat-form-field { min-width: 0 !important; width: 100%; }
      &.five-col {
        grid-template-columns: minmax(180px, 1.8fr) repeat(2, minmax(115px, 0.95fr)) repeat(2, minmax(130px, 0.9fr));
        &.has-clear { grid-template-columns: minmax(165px, 1.6fr) repeat(2, minmax(110px, 0.9fr)) repeat(2, minmax(125px, 0.85fr)) auto; }
        @media (max-width: 1080px) { grid-template-columns: repeat(3, minmax(0, 1fr)); &.has-clear { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
        @media (max-width: 680px) { grid-template-columns: repeat(2, minmax(0, 1fr)); &.has-clear { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 480px) { grid-template-columns: minmax(0, 1fr); &.has-clear { grid-template-columns: minmax(0, 1fr); } }
      }
      &.three-col {
        grid-template-columns: minmax(220px, 2fr) repeat(2, minmax(140px, 1fr));
        &.has-clear { grid-template-columns: minmax(200px, 1.8fr) repeat(2, minmax(135px, 1fr)) auto; }
        @media (max-width: 780px) { grid-template-columns: repeat(2, minmax(0, 1fr)); &.has-clear { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 480px) { grid-template-columns: minmax(0, 1fr); &.has-clear { grid-template-columns: minmax(0, 1fr); } }
      }
    }
    .search-field { min-width: 0; }
    .date-field { min-width: 0; }
    .table-responsive { width: 100%; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; }
    .erp-table {
      width: 100%; min-width: 780px; border-collapse: collapse;
      th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.84rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
    }
    .sub { font-size: 0.74rem; color: #64748b; }
    .due-text { font-size: 0.75rem; color: #dc2626; font-weight: 700; }
    .cancel-tag { color: #dc2626; }
    .converted-tag { color: #15803d; }
    .cancel-pill { padding: 3px 10px; border-radius: 999px; font-weight: 700; font-size: 0.75rem; background: #fee2e2; color: #991b1b; display: inline-block; }
    .empty-cell { padding: 28px; text-align: center; color: #64748b; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.52); z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { width: min(96vw, 1200px); max-width: 1200px; max-height: 92vh; overflow-y: auto; background: #fff; border-radius: 16px; box-shadow: 0 24px 48px rgba(15,23,42,0.25); }
    .dialog-header { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box { width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; }
    .dialog-body { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
    .form-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; .span-2 { grid-column: span 2; } @media (max-width: 800px) { grid-template-columns: minmax(0, 1fr); .span-2 { grid-column: span 1; } } }
    .lines-header { display: flex; justify-content: space-between; align-items: center; }
    .full-w { width: 100%; }
    .cell-input { width: 100%; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.84rem; box-sizing: border-box; }
    .totals-bar { display: flex; justify-content: flex-end; align-items: center; background: #f8fafc; padding: 12px 16px; border-radius: 10px; border: 1px solid #e2e8f0; }
    .grand-box { text-align: right; span { display: block; font-size: 0.74rem; color: #64748b; } strong { font-size: 1.3rem; color: #1e3a8a; } }
    .dialog-footer { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
  `]
})
export class OrnamentsSalesComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private secureRoute = inject(SecureRouteStateService);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  branches: BranchDto[] = [];
  customers: OrnamentPartyDto[] = [];
  items: OrnamentItemDto[] = [];
  orders: OrnamentSalesOrderDto[] = [];
  returns: OrnamentSaleReturnDto[] = [];
  expandedSoId: string | null = null;
  loadingSoDetailId: string | null = null;
  soDetailCache: Record<string, OrnamentSalesOrderDto> = {};
  expandedSrId: string | null = null;
  loadingSrDetailId: string | null = null;
  srDetailCache: Record<string, OrnamentSaleReturnDto> = {};
  upiSettings: OrnamentUpiSettingsDto | null = null;
  returnableInvoices: OrnamentReturnableBillOptionDto[] = [];
  returnableLines: OrnamentReturnableLineDto[] = [];

  branchSearch = '';
  customerSearch = '';
  invoiceSearch = '';
  itemSearch = '';
  loadingReturnBills = false;
  loadingReturnLines = false;

  ordersTotalCount = 0;
  ordersPageNumber = 1;
  ordersPageSize = 25;
  soSortBy = 'orderDate';
  soSortDesc = true;

  returnsTotalCount = 0;
  returnsPageNumber = 1;
  returnsPageSize = 25;
  srSortBy = 'returnDate';
  srSortDesc = true;

  loading = true;
  saving = false;
  showModal = false;
  modalMode: 'SO' | 'SR' = 'SO';
  sourceEstimateId: string | null = null;
  sourceEstimateNumber: string | null = null;

  filterForm: FormGroup;
  txForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      orderType: ['All'],
      paymentStatus: ['All'],
      fromDate: [''],
      toDate: [''],
      search: ['']
    });
    this.txForm = this.fb.group({
      customerId: ['', Validators.required],
      salesOrderId: [''],
      orderType: ['TaxInvoice'],
      paymentMode: ['Cash'],
      refundMode: ['LedgerAdjust'],
      reason: [''],
      discountAmount: [0],
      oldGoldExchangeWeight: [0],
      oldGoldExchangeAmount: [0],
      paidAmount: [0],
      items: this.fb.array([])
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  get lineArray(): FormArray { return this.txForm.get('items') as FormArray; }
  get lineControls() { return this.lineArray.controls as FormGroup[]; }
  private get branchId(): string | null { return this.filterForm.get('branchId')?.value || null; }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({ next: b => { this.branches = b || []; }, error: () => {} });
    this.filterForm.valueChanges
      .pipe(debounceTime(280), takeUntil(this.destroy$))
      .subscribe(() => {
        this.ordersPageNumber = 1;
        this.returnsPageNumber = 1;
        this.loadData();
      });
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSoSort(sort: Sort): void {
    this.soSortBy = sort.active || 'orderDate';
    this.soSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.ordersPageNumber = 1;
    this.loadData();
  }

  onSoPage(event: PageEvent): void {
    this.ordersPageNumber = event.pageIndex + 1;
    this.ordersPageSize = event.pageSize;
    this.loadData();
  }

  onSrSort(sort: Sort): void {
    this.srSortBy = sort.active || 'returnDate';
    this.srSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.returnsPageNumber = 1;
    this.loadData();
  }

  onSrPage(event: PageEvent): void {
    this.returnsPageNumber = event.pageIndex + 1;
    this.returnsPageSize = event.pageSize;
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    this.expandedSoId = null;
    this.expandedSrId = null;
    this.soDetailCache = {};
    this.srDetailCache = {};
    const f = this.filterForm.getRawValue();
    this.ornService.getUpiSettings(this.branchId).subscribe({ next: u => { this.upiSettings = u; this.cdr.markForCheck(); }, error: () => {} });
    this.ornService.getParties({ branchId: this.branchId, partyType: 'Customer' }).subscribe({ next: c => { this.customers = c || []; }, error: () => {} });
    this.ornService.getItems({ branchId: this.branchId }).subscribe({ next: i => { this.items = i || []; }, error: () => {} });
    this.ornService.getSaleReturnsPaged({
      branchId: this.branchId,
      fromDate: f.fromDate || null,
      toDate: f.toDate || null,
      search: f.search || null,
      sortBy: this.srSortBy,
      sortDescending: this.srSortDesc,
      pageNumber: this.returnsPageNumber,
      pageSize: this.returnsPageSize
    }).subscribe({
      next: res => {
        this.returns = res?.items || [];
        this.returnsTotalCount = res?.totalCount ?? this.returns.length;
        this.cdr.markForCheck();
      },
      error: () => {}
    });
    this.ornService.getSalesOrdersPaged({
      branchId: this.branchId,
      orderType: f.orderType,
      paymentStatus: f.paymentStatus || 'All',
      fromDate: f.fromDate || null,
      toDate: f.toDate || null,
      search: f.search || null,
      sortBy: this.soSortBy,
      sortDescending: this.soSortDesc,
      pageNumber: this.ordersPageNumber,
      pageSize: this.ordersPageSize
    }).subscribe({
      next: res => {
        this.orders = res?.items || [];
        this.ordersTotalCount = res?.totalCount ?? this.orders.length;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  private createLineGroup(): FormGroup {
    return this.fb.group({
      ornamentItemId: ['', Validators.required],
      itemName: [''],
      huidCode: [''],
      metalType: ['Gold'],
      purity: ['22K (916)'],
      qty: [1, [Validators.required, Validators.min(1)]],
      grossWeight: [0, Validators.required],
      stoneWeight: [0],
      netWeight: [0, Validators.required],
      ratePerGram: [0, Validators.required],
      makingCharges: [0],
      stoneCharges: [0],
      discountAmount: [0],
      gstPercent: [3],
      maxReturnQty: [null],
      maxReturnNetWt: [null],
      unitStone: [null],
      unitNet: [null],
      unitMaking: [null]
    });
  }

  get isBillLinkedReturn(): boolean {
    return this.modalMode === 'SR' && !!this.txForm.get('salesOrderId')?.value;
  }

  get returnableLineCount(): number {
    return this.returnableLines.filter(l => l.maxAllowedQty > 0 && l.maxAllowedNetWeight > 0).length;
  }

  getReturnableLine(itemId: string): OrnamentReturnableLineDto | undefined {
    return this.returnableLines.find(l => l.ornamentItemId === itemId);
  }

  isItemAllowedInLinkedReturn(itemId: string): boolean {
    if (!this.isBillLinkedReturn) return true;
    const rl = this.getReturnableLine(itemId);
    return !!rl && rl.maxAllowedQty > 0 && rl.maxAllowedNetWeight > 0;
  }

  get isReturnReasonMissing(): boolean {
    return this.modalMode === 'SR' && !(this.txForm.get('reason')?.value || '').trim();
  }

  formatQtyWtBadge(qty?: number | null, netWt?: number | null): string {
    return `${qty || 0} pcs • ${Number(netWt || 0).toFixed(3)} g`;
  }

  openItemsModal(title: string, subtitle: string, badgeText: string, itemsText?: string | null, fallbackSummary?: string | null): void {
    this.dialog.open(OrnamentsItemsSummaryDialogComponent, {
      width: 'min(580px, 95vw)',
      maxWidth: '95vw',
      data: { title, subtitle, badgeText, itemsText, fallbackSummary }
    });
  }

  toggleSoExpand(so: OrnamentSalesOrderDto): void {
    if (this.expandedSoId === so.id) {
      this.expandedSoId = null;
      return;
    }
    this.expandedSoId = so.id;
    if (this.soDetailCache[so.id]) return;
    this.loadingSoDetailId = so.id;
    this.ornService.getSalesOrderById(so.id, true).subscribe({
      next: detail => {
        this.soDetailCache[so.id] = detail;
        this.loadingSoDetailId = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingSoDetailId = null;
        this.cdr.markForCheck();
      }
    });
  }

  toggleSrExpand(sr: OrnamentSaleReturnDto): void {
    if (this.expandedSrId === sr.id) {
      this.expandedSrId = null;
      return;
    }
    this.expandedSrId = sr.id;
    if (this.srDetailCache[sr.id]) return;
    this.loadingSrDetailId = sr.id;
    this.ornService.getSaleReturnById(sr.id, true).subscribe({
      next: detail => {
        this.srDetailCache[sr.id] = detail;
        this.loadingSrDetailId = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingSrDetailId = null;
        this.cdr.markForCheck();
      }
    });
  }

  get hasActiveFilters(): boolean {
    const v = this.filterForm.getRawValue();
    return Boolean(v.search || v.fromDate || v.toDate || v.orderType !== 'All' || v.paymentStatus !== 'All');
  }

  clearFilters(): void {
    this.filterForm.patchValue({ search: '', orderType: 'All', paymentStatus: 'All', fromDate: '', toDate: '' });
  }

  openSoModal(): void {
    this.modalMode = 'SO';
    this.sourceEstimateId = null;
    this.sourceEstimateNumber = null;
    this.returnableInvoices = [];
    this.returnableLines = [];
    this.loadingReturnBills = false;
    this.loadingReturnLines = false;
    this.txForm.get('reason')?.clearValidators();
    this.txForm.get('reason')?.updateValueAndValidity();
    this.txForm.reset({
      customerId: this.customers[0]?.id || '',
      salesOrderId: '',
      orderType: 'TaxInvoice',
      paymentMode: 'Cash',
      discountAmount: 0,
      oldGoldExchangeWeight: 0,
      oldGoldExchangeAmount: 0,
      paidAmount: 0
    });
    this.lineArray.clear();
    this.lineArray.push(this.createLineGroup());
    this.showModal = true;
  }

  openSrModal(): void {
    this.modalMode = 'SR';
    const defaultCustomerId = this.customers[0]?.id || '';
    this.returnableInvoices = [];
    this.returnableLines = [];
    this.txForm.get('reason')?.setValidators([Validators.required]);
    this.txForm.get('reason')?.updateValueAndValidity();
    this.txForm.reset({ customerId: defaultCustomerId, salesOrderId: '', refundMode: 'LedgerAdjust', reason: '' });
    this.lineArray.clear();
    this.lineArray.push(this.createLineGroup());
    this.showModal = true;
    this.loadReturnableInvoices(defaultCustomerId);
  }

  onModalCustomerChange(customerId: string): void {
    if (this.modalMode !== 'SR') return;
    this.loadReturnableInvoices(customerId);
  }

  private loadReturnableInvoices(customerId: string): void {
    this.returnableInvoices = [];
    this.returnableLines = [];
    this.txForm.patchValue({ salesOrderId: '' });
    if (!customerId) {
      this.lineArray.clear();
      this.lineArray.push(this.createLineGroup());
      this.cdr.markForCheck();
      return;
    }
    this.loadingReturnBills = true;
    this.ornService.getCustomerReturnableInvoices(customerId, this.branchId).subscribe({
      next: list => {
        this.loadingReturnBills = false;
        this.returnableInvoices = list || [];
        const firstAvailable = this.returnableInvoices.find(i => !i.isFullyReturned && i.remainingQty > 0);
        if (firstAvailable) {
          this.txForm.patchValue({ salesOrderId: firstAvailable.id });
          this.onSelectReturnInvoice(firstAvailable.id);
        } else {
          this.lineArray.clear();
          this.lineArray.push(this.createLineGroup());
          this.cdr.markForCheck();
        }
      },
      error: () => {
        this.loadingReturnBills = false;
        this.lineArray.clear();
        this.lineArray.push(this.createLineGroup());
        this.cdr.markForCheck();
      }
    });
  }

  onSelectReturnInvoice(salesOrderId: string): void {
    this.returnableLines = [];
    this.lineArray.clear();
    if (!salesOrderId) {
      this.lineArray.push(this.createLineGroup());
      this.cdr.markForCheck();
      return;
    }
    this.loadingReturnLines = true;
    this.ornService.getSalesOrderReturnableItems(salesOrderId).subscribe({
      next: lines => {
        this.loadingReturnLines = false;
        this.returnableLines = lines || [];
        const avail = this.returnableLines.filter(l => l.maxAllowedQty > 0 && l.maxAllowedNetWeight > 0);
        this.lineArray.clear();
        if (avail.length === 0) {
          this.lineArray.push(this.createLineGroup());
        } else {
          for (const l of avail) {
            const g = this.createLineGroup();
            this.patchLineFromReturnable(g, l);
            this.lineArray.push(g);
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingReturnLines = false;
        this.lineArray.push(this.createLineGroup());
        this.cdr.markForCheck();
      }
    });
  }

  private patchLineFromReturnable(ctrl: FormGroup, l: OrnamentReturnableLineDto): void {
    const origQty = Math.max(1, l.originalQty);
    const remQty = Math.max(1, l.remainingQty);
    const unitStone = l.originalStoneWeight / origQty;
    const unitNet = l.remainingNetWeight / remQty;
    const unitMaking = l.originalMakingCharges / origQty;
    const netWt = Number(l.maxAllowedNetWeight.toFixed(3));
    const stoneWt = Number((unitStone * l.maxAllowedQty).toFixed(3));
    const grossWt = Number((netWt + stoneWt).toFixed(3));
    const making = Number((unitMaking * l.maxAllowedQty).toFixed(2));

    ctrl.patchValue({
      ornamentItemId: l.ornamentItemId,
      itemName: l.itemName,
      huidCode: '',
      metalType: l.metalType,
      purity: l.purity,
      qty: l.maxAllowedQty,
      grossWeight: grossWt,
      stoneWeight: stoneWt,
      netWeight: netWt,
      ratePerGram: l.ratePerGram,
      makingCharges: making,
      stoneCharges: 0,
      discountAmount: 0,
      gstPercent: l.gstPercent,
      maxReturnQty: l.maxAllowedQty,
      maxReturnNetWt: l.maxAllowedNetWeight,
      unitStone,
      unitNet,
      unitMaking
    });
  }

  addLine(): void { this.lineArray.push(this.createLineGroup()); }
  removeLine(idx: number): void { this.lineArray.removeAt(idx); }

  openReceivePayment(so: OrnamentSalesOrderDto): void {
    this.secureRoute.navigate(['/ornaments/ledger'], {
      partyId: so.customerId,
      action: 'RECEIPT'
    });
  }

  cancelSo(so: OrnamentSalesOrderDto): void {
    this.confirmDialog
      .confirm(
        'Cancel Sales Invoice',
        `Cancel ${so.invoiceNumber} for ${so.customerName}? Stock and customer ledger due will be cleanly restored.`
      )
      .subscribe(ok => {
        if (!ok) return;
        this.ornService.cancelSalesOrder(so.id).subscribe({
          next: res => {
            this.confirmDialog.alert('Invoice Cancelled', res?.message || `${so.invoiceNumber} cancelled.`, 'success');
            if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
            this.loadData();
          },
          error: err => this.confirmDialog.alert('Cannot Cancel', err?.error?.message || 'Failed to cancel invoice.', 'danger')
        });
      });
  }

  openCustomerLedger(customerId: string): void {
    this.secureRoute.navigate(['/ornaments/ledger'], {
      partyId: customerId
    });
  }

  printSaleReturn(sr: OrnamentSaleReturnDto): void {
    this.ornService.getSaleReturnById(sr.id).subscribe({
      next: full => {
        openReturnNotePrintWindow(buildOrnamentBrandContext(this.authService, this.branchId), {
          docTitle: 'CREDIT NOTE (SALE RETURN)',
          docNumber: full.srNumber,
          dateUtc: full.returnDate,
          partyLabel: 'Customer',
          partyName: full.customerName,
          settlementLabel: full.refundMode,
          reason: full.reason,
          refBillLabel: 'Original Invoice',
          refBillNo: full.invoiceNumber,
          subTotal: full.subTotalAmount,
          gstAmount: full.gstAmount,
          grandTotal: full.grandTotal,
          items: full.items || []
        });
      }
    });
  }

  getSelectedItem(idx: number): OrnamentItemDto | undefined {
    const id = this.lineControls[idx]?.get('ornamentItemId')?.value;
    return id ? this.items.find(i => i.id === id) : undefined;
  }

  getOtherRowNumberForItem(idx: number, itemId: string): number | null {
    if (!itemId) return null;
    const foundIdx = this.lineControls.findIndex((c, i) => i !== idx && c.get('ornamentItemId')?.value === itemId);
    return foundIdx >= 0 ? foundIdx + 1 : null;
  }

  getDuplicateItemError(idx: number): string | null {
    const id = this.lineControls[idx]?.get('ornamentItemId')?.value;
    const dupRow = this.getOtherRowNumberForItem(idx, id);
    return dupRow ? `Already in row #${dupRow}` : null;
  }

  onSelectItem(idx: number, itemId: string): void {
    const item = this.items.find(i => i.id === itemId);
    if (!item) return;
    const dupRow = this.getOtherRowNumberForItem(idx, itemId);
    if (dupRow) {
      this.lineControls[idx].patchValue({
        ornamentItemId: '',
        itemName: '',
        huidCode: '',
        grossWeight: 0,
        stoneWeight: 0,
        netWeight: 0,
        ratePerGram: 0,
        makingCharges: 0
      });
      this.confirmDialog.alert(
        'Duplicate Ornament Item',
        `${item.itemName} is already selected in row #${dupRow}. Please update Qty or Weight on that row instead.`,
        'warning'
      );
      return;
    }
    const ctrl = this.lineControls[idx];
    if (this.isBillLinkedReturn) {
      const rl = this.getReturnableLine(itemId);
      if (rl) {
        this.patchLineFromReturnable(ctrl, rl);
        return;
      }
    }
    const qty = Math.max(1, Number(ctrl.get('qty')?.value || 1));
    const unitGross = item.currentQty > 0 ? item.currentGrossWeight / item.currentQty : 0;
    const unitStone = item.currentQty > 0 ? item.currentStoneWeight / item.currentQty : 0;
    const grossWt = Number((unitGross * qty).toFixed(3));
    const stoneWt = Number((unitStone * qty).toFixed(3));
    const netWt = Number(Math.max(0, grossWt - stoneWt).toFixed(3));

    ctrl.patchValue({
      itemName: item.itemName,
      huidCode: item.huidCode || '',
      metalType: item.metalType,
      purity: item.purity,
      grossWeight: grossWt,
      stoneWeight: stoneWt,
      netWeight: netWt,
      ratePerGram: item.defaultRatePerGram,
      gstPercent: item.gstPercent,
      maxReturnQty: null,
      maxReturnNetWt: null,
      unitStone: null,
      unitNet: null,
      unitMaking: null
    });
    this.syncMakingFromWeight(idx);
  }

  onQtyChange(idx: number): void {
    const ctrl = this.lineControls[idx];
    const qty = Math.max(1, Number(ctrl.get('qty')?.value || 1));
    const unitNet = ctrl.get('unitNet')?.value;
    if (this.isBillLinkedReturn && unitNet !== null && unitNet !== undefined) {
      const unitStone = Number(ctrl.get('unitStone')?.value || 0);
      const unitMaking = Number(ctrl.get('unitMaking')?.value || 0);
      const netWt = Number((Number(unitNet) * qty).toFixed(3));
      const stoneWt = Number((unitStone * qty).toFixed(3));
      const grossWt = Number((netWt + stoneWt).toFixed(3));
      const making = Number((unitMaking * qty).toFixed(2));
      ctrl.patchValue({ grossWeight: grossWt, stoneWeight: stoneWt, netWeight: netWt, makingCharges: making });
      return;
    }
    const itemId = ctrl.get('ornamentItemId')?.value;
    const item = this.items.find(i => i.id === itemId);
    if (!item || item.currentQty <= 0) return;

    const unitGross = item.currentGrossWeight / item.currentQty;
    const unitStone = item.currentStoneWeight / item.currentQty;
    const grossWt = Number((unitGross * qty).toFixed(3));
    const stoneWt = Number((unitStone * qty).toFixed(3));
    const netWt = Number(Math.max(0, grossWt - stoneWt).toFixed(3));
    ctrl.patchValue({ grossWeight: grossWt, stoneWeight: stoneWt, netWeight: netWt });
    this.syncMakingFromWeight(idx);
  }

  syncNetWeight(idx: number): void {
    const g = this.lineControls[idx];
    const gross = Number(g.get('grossWeight')?.value || 0);
    const stone = Number(g.get('stoneWeight')?.value || 0);
    g.patchValue({ netWeight: Math.max(0, Number((gross - stone).toFixed(3))) });
    this.syncMakingFromWeight(idx);
  }

  syncMakingFromWeight(idx: number): void {
    const ctrl = this.lineControls[idx];
    const itemId = ctrl.get('ornamentItemId')?.value;
    const item = this.items.find(i => i.id === itemId);
    if (!item || !item.makingChargeValue) return;

    const netWt = Math.max(0, Number(ctrl.get('netWeight')?.value || 0));
    const rate = Math.max(0, Number(ctrl.get('ratePerGram')?.value || item.defaultRatePerGram || 0));
    const qty = Math.max(1, Number(ctrl.get('qty')?.value || 1));
    let making = 0;
    if (item.makingChargeType === 'Percentage') {
      making = (netWt * rate) * (item.makingChargeValue / 100);
    } else if (item.makingChargeType === 'Fixed') {
      making = item.makingChargeValue * qty;
    } else {
      making = netWt * item.makingChargeValue;
    }
    ctrl.patchValue({ makingCharges: Number(making.toFixed(2)) }, { emitEvent: false });
  }

  private get enforceStockLimit(): boolean {
    return this.modalMode === 'SO' && this.txForm.get('orderType')?.value !== 'Estimate';
  }

  getQtyError(idx: number): string | null {
    const ctrl = this.lineControls[idx];
    const qty = Number(ctrl.get('qty')?.value || 0);
    if (qty < 1) return 'Min 1';
    if (this.isBillLinkedReturn) {
      const maxReturnQty = ctrl.get('maxReturnQty')?.value;
      if (maxReturnQty !== null && maxReturnQty !== undefined && qty > Number(maxReturnQty)) {
        return `Bill max: ${maxReturnQty} pcs`;
      }
      return null;
    }
    if (!this.enforceStockLimit) return null;
    const itemId = ctrl.get('ornamentItemId')?.value;
    const item = this.items.find(i => i.id === itemId);
    if (!item) return null;
    if (item.currentQty <= 0) return 'Out of stock';
    const totalUsed = this.lineControls
      .filter(c => c.get('ornamentItemId')?.value === itemId)
      .reduce((sum, c) => sum + Math.max(0, Number(c.get('qty')?.value || 0)), 0);
    return totalUsed > item.currentQty ? `Max: ${item.currentQty} pcs` : null;
  }

  getStoneError(idx: number): string | null {
    const ctrl = this.lineControls[idx];
    const gross = Number(ctrl.get('grossWeight')?.value || 0);
    const stone = Number(ctrl.get('stoneWeight')?.value || 0);
    return stone > gross + 0.0001 ? 'Stone ≤ Gross' : null;
  }

  getNetWeightError(idx: number): string | null {
    const ctrl = this.lineControls[idx];
    const itemId = ctrl.get('ornamentItemId')?.value;
    if (!itemId) return null;
    const netWt = Number(ctrl.get('netWeight')?.value || 0);
    if (netWt <= 0) return 'Req > 0g';
    if (this.isBillLinkedReturn) {
      const maxReturnNet = ctrl.get('maxReturnNetWt')?.value;
      if (maxReturnNet !== null && maxReturnNet !== undefined && netWt > Number(maxReturnNet) + 0.001) {
        return `Bill max: ${Number(maxReturnNet).toFixed(3)}g`;
      }
      return null;
    }
    if (!this.enforceStockLimit) return null;
    const item = this.items.find(i => i.id === itemId);
    if (!item) return null;
    const totalNet = this.lineControls
      .filter(c => c.get('ornamentItemId')?.value === itemId)
      .reduce((sum, c) => sum + Math.max(0, Number(c.get('netWeight')?.value || 0)), 0);
    return totalNet > item.currentNetWeight + 0.001 ? `Max: ${item.currentNetWeight}g` : null;
  }

  getRateError(idx: number): string | null {
    const ctrl = this.lineControls[idx];
    if (!ctrl.get('ornamentItemId')?.value) return null;
    return Number(ctrl.get('ratePerGram')?.value || 0) <= 0 ? 'Req > ₹0' : null;
  }

  hasLineValidationErrors(): boolean {
    if (this.lineControls.length === 0) return true;
    return this.lineControls.some((_, idx) =>
      !this.lineControls[idx].get('ornamentItemId')?.value ||
      !!this.getDuplicateItemError(idx) ||
      !!this.getQtyError(idx) ||
      !!this.getStoneError(idx) ||
      !!this.getNetWeightError(idx) ||
      !!this.getRateError(idx)
    );
  }

  computeLineTotal(idx: number): number {
    const v = this.lineControls[idx].getRawValue();
    const taxable = Math.max(0, Number(v.netWeight || 0) * Number(v.ratePerGram || 0) + Number(v.makingCharges || 0));
    const isEst = this.modalMode === 'SO' && this.txForm.get('orderType')?.value === 'Estimate';
    const gst = isEst ? 0 : taxable * (Number(v.gstPercent || 0) / 100);
    return Number((taxable + gst).toFixed(2));
  }

  computeGrandTotal(): number {
    const sum = this.lineControls.reduce((acc, _, idx) => acc + this.computeLineTotal(idx), 0);
    if (this.modalMode === 'SR') return sum;
    const disc = Number(this.txForm.get('discountAmount')?.value || 0);
    const oldGold = Number(this.txForm.get('oldGoldExchangeAmount')?.value || 0);
    return Math.max(0, Number((sum - disc - oldGold).toFixed(2)));
  }

  submitTransaction(): void {
    const v = this.txForm.getRawValue();
    if (this.isReturnReasonMissing) {
      this.txForm.get('reason')?.markAsTouched();
      this.confirmDialog.alert('Validation', 'Return reason is mandatory before confirming the Sale Return.', 'warning');
      return;
    }
    if (!v.customerId || this.hasLineValidationErrors()) {
      this.confirmDialog.alert('Validation', 'Please check Customer, Qty/Weight limits (against Stock & Original Bill), and item rates before saving.', 'warning');
      return;
    }
    this.saving = true;
    const itemsPayload = this.lineControls.map(c => c.getRawValue());
    const grand = this.computeGrandTotal();

    const req$: Observable<any> = this.modalMode === 'SO'
      ? this.ornService.createSalesOrder({
          customerId: v.customerId,
          orderType: v.orderType,
          discountAmount: Number(v.discountAmount || 0),
          oldGoldExchangeWeight: Number(v.oldGoldExchangeWeight || 0),
          oldGoldExchangeAmount: Number(v.oldGoldExchangeAmount || 0),
          paidAmount: Number(v.paidAmount || 0),
          paymentMode: v.paymentMode,
          branchId: this.branchId,
          items: itemsPayload,
          sourceEstimateId: this.sourceEstimateId || null
        })
      : this.ornService.createSaleReturn({
          customerId: v.customerId,
          salesOrderId: v.salesOrderId || null,
          reason: (v.reason || '').trim(),
          refundAmount: grand,
          refundMode: v.refundMode || 'LedgerAdjust',
          branchId: this.branchId,
          items: itemsPayload
        });

    req$.subscribe({
      next: () => {
        this.saving = false;
        this.showModal = false;
        this.confirmDialog.alert('Saved', `${this.modalMode} posted & stock/ledger updated successfully.`, 'success');
        if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
        this.loadData();
      },
      error: (err: any) => {
        this.saving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Transaction failed.', 'danger');
      }
    });
  }

  get salesModalQrAmount(): number {
    const paidNow = Math.max(0, Number(this.txForm.get('paidAmount')?.value || 0));
    return paidNow > 0 ? paidNow : this.computeGrandTotal();
  }

  printInvoice(so: OrnamentSalesOrderDto): void {
    this.ornService.getSalesOrderById(so.id).subscribe({
      next: async full => {
        const brand = buildOrnamentBrandContext(this.authService, this.branchId);
        const logoHtml = renderBrandLogoHtml(brand);
        const footerHtml = renderSignatoryFooterHtml(brand);
        const payDue = Math.max(0, Number(full.balanceAmount || 0));
        const upiQrUrl = await generateNpciQrDataUrl({
          upiId: this.upiSettings?.upiId,
          merchantName: this.upiSettings?.merchantName || brand.instituteName,
          merchantCode: this.upiSettings?.merchantCode,
          amount: payDue,
          note: `Invoice ${full.invoiceNumber}`,
          referenceNo: full.invoiceNumber
        });
        const paymentStripHtml = renderNpciPaymentPrintHtml(
          this.upiSettings,
          upiQrUrl,
          payDue,
          payDue > 0 ? `Scan & Pay Invoice Balance (${full.invoiceNumber})` : 'Showroom NPCI UPI & Bank Payment Details'
        );
        const istDate = new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        }).format(new Date(full.orderDate));

        const rowsHtml = (full.items || []).map((i: any, idx: number) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${i.itemName}</strong><br><small>${i.metalType} ${i.purity} ${i.huidCode ? '• HUID: ' + i.huidCode : ''}</small></td>
            <td style="text-align:center;">${i.qty}</td>
            <td style="text-align:right;">${Number(i.grossWeight).toFixed(3)}</td>
            <td style="text-align:right;">${Number(i.netWeight).toFixed(3)}</td>
            <td style="text-align:right;">₹ ${Number(i.ratePerGram).toFixed(2)}</td>
            <td style="text-align:right;">₹ ${Number(i.makingCharges).toFixed(2)}</td>
            <td style="text-align:right;">₹ ${Number(i.gstAmount).toFixed(2)}</td>
            <td style="text-align:right;"><strong>₹ ${Number(i.lineTotal).toFixed(2)}</strong></td>
          </tr>`).join('');

        const bodyHtml = `
          <div class="head">
            <div class="brand-wrap">
              ${logoHtml}
              <div><h1>${brand.instituteName}</h1>${brand.branchAddress ? `<div class="org-addr">${brand.branchAddress}</div>` : ''}</div>
            </div>
            <div style="text-align:right;">
              <span class="doc-badge">${full.orderType === 'Estimate' ? 'ESTIMATE' : 'JEWELLERY TAX INVOICE'}</span>
              <div class="doc-date">No: <strong>${full.invoiceNumber}</strong> &bull; ${istDate}</div>
            </div>
          </div>
          <div class="meta">
            <div><strong>Customer:</strong> ${full.customerName}<br>Mobile: ${full.customerMobile || '-'}<br>${full.customerAddress || ''} ${full.customerGstin ? '• GSTIN: ' + full.customerGstin : ''}</div>
            <div style="text-align:right;"><strong>Payment Mode:</strong> ${full.paymentMode}<br><strong>Status:</strong> ${full.status}<br><strong>Salesperson:</strong> ${full.salesPersonName || '-'}</div>
          </div>
          <table><thead><tr><th>#</th><th>Description &amp; Purity</th><th>Qty</th><th>Gross (g)</th><th>Net (g)</th><th>Rate/g</th><th>Making</th><th>GST</th><th>Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
          <div class="summary"><div class="sum-box">
            <div class="sum-row"><span>Discount</span><span>- ₹ ${Number(full.discountAmount).toFixed(2)}</span></div>
            <div class="sum-row"><span>Old Gold Exchange (${Number(full.oldGoldExchangeWeight).toFixed(3)}g)</span><span>- ₹ ${Number(full.oldGoldExchangeAmount).toFixed(2)}</span></div>
            <div class="sum-row"><span>Total GST</span><span>₹ ${Number(full.gstAmount).toFixed(2)}</span></div>
            <div class="sum-row grand"><span>Grand Total</span><span>₹ ${Number(full.grandTotal).toFixed(2)}</span></div>
            <div class="sum-row"><span>Paid Amount</span><span>₹ ${Number(full.paidAmount).toFixed(2)}</span></div>
            <div class="sum-row"><span>Balance Due</span><span>₹ ${Number(full.balanceAmount).toFixed(2)}</span></div>
          </div></div>
          ${paymentStripHtml}
          ${footerHtml}
        `;

        const invoiceCss = `
          .summary { margin-top: 14px; display: flex; justify-content: flex-end; }
          .sum-box { width: 320px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 12.5px; background: #f8fafc; }
          .sum-row { display: flex; justify-content: space-between; margin-bottom: 6px; }
          .grand { border-top: 2px solid #1e3a8a; padding-top: 8px; font-size: 15px; font-weight: bold; color: #1e3a8a; }
        `;
        openBrandedPrintWindow(full.invoiceNumber, bodyHtml, invoiceCss);
      }
    });
  }

  convertEstimateToInvoice(est: OrnamentSalesOrderDto): void {
    const applyEstimate = (full: OrnamentSalesOrderDto) => {
      this.modalMode = 'SO';
      this.sourceEstimateId = full.id;
      this.sourceEstimateNumber = full.invoiceNumber;
      this.returnableInvoices = [];
      this.returnableLines = [];
      this.loadingReturnBills = false;
      this.loadingReturnLines = false;
      this.txForm.get('reason')?.clearValidators();
      this.txForm.get('reason')?.updateValueAndValidity();

      this.txForm.reset({
        customerId: full.customerId,
        salesOrderId: '',
        orderType: 'TaxInvoice',
        paymentMode: full.paymentMode || 'Cash',
        discountAmount: full.discountAmount || 0,
        oldGoldExchangeWeight: full.oldGoldExchangeWeight || 0,
        oldGoldExchangeAmount: full.oldGoldExchangeAmount || 0,
        paidAmount: 0
      });

      this.lineArray.clear();
      const lines = full.items || [];
      if (lines.length === 0) {
        this.lineArray.push(this.createLineGroup());
      } else {
        for (const it of lines) {
          const g = this.createLineGroup();
          g.patchValue({
            ornamentItemId: it.ornamentItemId,
            itemName: it.itemName,
            huidCode: it.huidCode || '',
            metalType: it.metalType || 'Gold',
            purity: it.purity || '22K (916)',
            qty: it.qty || 1,
            grossWeight: Number(it.grossWeight || 0),
            stoneWeight: Number(it.stoneWeight || 0),
            netWeight: Number(it.netWeight || 0),
            ratePerGram: Number(it.ratePerGram || 0),
            makingCharges: Number(it.makingCharges || 0),
            stoneCharges: Number(it.stoneCharges || 0),
            discountAmount: Number(it.discountAmount || 0),
            gstPercent: Number(it.gstPercent || 3)
          }, { emitEvent: false });
          this.lineArray.push(g);
        }
      }
      this.showModal = true;
      this.cdr.markForCheck();
    };

    const cached = this.soDetailCache[est.id];
    if (cached && cached.items) {
      applyEstimate(cached);
      return;
    }
    this.ornService.getSalesOrderById(est.id).subscribe({
      next: full => {
        this.soDetailCache[est.id] = full;
        applyEstimate(full);
      },
      error: err => this.confirmDialog.alert('Load Error', err?.error?.message || 'Unable to load Estimate items.', 'danger')
    });
  }

  printSalesRegister(): void {
    const brand = buildOrnamentBrandContext(this.authService, this.branchId);
    const logoHtml = renderBrandLogoHtml(brand);
    const footerHtml = renderSignatoryFooterHtml(brand);
    const rowsHtml = this.orders.map(so => `
      <tr>
        <td><strong>${so.invoiceNumber}</strong><br><small>${so.orderType}</small></td>
        <td>${so.customerName}${so.customerGstin ? '<br><small>GSTIN: ' + so.customerGstin + '</small>' : ''}</td>
        <td>${new Date(so.orderDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
        <td class="num">${so.totalQty} pcs (${Number(so.totalNetWeight).toFixed(3)} g)</td>
        <td class="num">₹ ${Number(so.gstAmount).toFixed(2)}</td>
        <td class="num"><strong>₹ ${Number(so.grandTotal).toFixed(2)}</strong></td>
        <td class="num">₹ ${Number(so.paidAmount).toFixed(2)}</td>
        <td class="num"><strong>₹ ${Number(so.balanceAmount).toFixed(2)}</strong></td>
        <td>${so.status}</td>
      </tr>`).join('');
    const bodyHtml = `
      <div class="head">
        <div class="brand-wrap">
          ${logoHtml}
          <div><h1>${brand.instituteName}</h1>${brand.branchAddress ? `<div class="org-addr">${brand.branchAddress}</div>` : ''}</div>
        </div>
        <div style="text-align:right;">
          <span class="doc-badge">SALES REGISTER (SO / GST)</span>
          <div class="doc-date">Total Bills: ${this.orders.length}</div>
        </div>
      </div>
      <table><thead><tr><th>Invoice / Type</th><th>Customer</th><th>Date (IST)</th><th class="num">Qty / Net Wt</th><th class="num">GST</th><th class="num">Grand Total</th><th class="num">Paid</th><th class="num">Due</th><th>Status</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="9">No sales bills found.</td></tr>'}</tbody></table>
      ${footerHtml}
    `;
    openBrandedPrintWindow(`${brand.instituteName} - Sales Register`, bodyHtml);
  }

  exportSalesCsv(): void {
    const header = [
      'Invoice Number', 'Order Type', 'Order Date (IST)', 'Customer', 'Mobile', 'Customer GSTIN',
      'Items Summary', 'Qty (Pcs)', 'Net Wt (g)', 'Bullion SubTotal', 'Making Charges',
      'Bill Discount', 'Old Gold Wt (g)', 'Old Gold Value', 'CGST (1.5%)', 'SGST (1.5%)',
      'Total GST', 'Grand Total', 'Paid Amount', 'Balance Due', 'Mode', 'Status'
    ];
    const rows = this.orders.map(so => {
      const gst = Number(so.gstAmount || 0);
      const halfGst = (gst / 2).toFixed(2);
      return [
        so.invoiceNumber,
        so.orderType,
        new Date(so.orderDate).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        so.customerName,
        so.customerMobile || '',
        so.customerGstin || '',
        so.itemSummary || '',
        so.totalQty,
        Number(so.totalNetWeight || 0).toFixed(3),
        Number(so.subTotalAmount || 0).toFixed(2),
        Number(so.makingAmount || 0).toFixed(2),
        Number(so.discountAmount || 0).toFixed(2),
        Number(so.oldGoldExchangeWeight || 0).toFixed(3),
        Number(so.oldGoldExchangeAmount || 0).toFixed(2),
        halfGst,
        halfGst,
        gst.toFixed(2),
        Number(so.grandTotal || 0).toFixed(2),
        Number(so.paidAmount || 0).toFixed(2),
        Number(so.balanceAmount || 0).toFixed(2),
        so.paymentMode,
        so.status
      ];
    });
    const csv = [header, ...rows]
      .map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ornaments-sales-gst-register-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
