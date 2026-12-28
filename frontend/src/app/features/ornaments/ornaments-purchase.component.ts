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
  OrnamentPartyBillStatusDto,
  OrnamentPartyDto,
  OrnamentPurchaseOrderDto,
  OrnamentPurchaseReturnDto,
  OrnamentRackDto,
  OrnamentReturnableBillOptionDto,
  OrnamentReturnableLineDto
} from '../../core/services/ornaments.service';
import { OrnamentsLedgerPrintDialogComponent } from './ornaments-ledger-print-dialog.component';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { OrnamentsItemsSummaryDialogComponent } from './ornaments-items-summary-dialog.component';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';
import {
  buildOrnamentBrandContext,
  openBrandedPrintWindow,
  openReturnNotePrintWindow,
  renderBrandLogoHtml,
  renderSignatoryFooterHtml
} from '../../core/utils/ornaments-print.util';

@Component({
  selector: 'app-ornaments-purchase',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatTabsModule, MatProgressSpinnerModule,
    MatDialogModule, MatMenuModule, MatTooltipModule, MatSortModule, MatPaginatorModule, LocalDatetimePipe, ResizableTableDirective, SelectSearchComponent, FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>shopping_cart</mat-icon></div>
          <div>
            <h2 class="page-title">Purchase Order (PO) &amp; Purchase Return (PR)</h2>
            <p class="page-subtitle">Supplier bullion &amp; jewellery procurement, automatic stock IN/OUT &amp; supplier ledger</p>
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
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openPoModal()">
            <mat-icon>add_shopping_cart</mat-icon><span>New Purchase Order (PO)</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openPrModal()">
            <mat-icon>assignment_return</mat-icon><span>New Purchase Return (PR)</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="printRegister()">
            <mat-icon>print</mat-icon><span>Print Register</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="exportPurchaseCsv()">
            <mat-icon>download</mat-icon><span>Export CSV</span>
          </button>
        </div>
      </div>

      <mat-card class="main-card">
        <mat-tab-group>
          <mat-tab label="Purchase Orders ({{ ordersTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar five-col" [class.has-clear]="hasActiveFilters" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search PO number, supplier, invoice or item...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="PO-2627, Gold Box Chain..." />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Status</mat-label>
                  <mat-select formControlName="status">
                    <mat-option value="All">All Status</mat-option>
                    <mat-option value="Received">Received</mat-option>
                    <mat-option value="Ordered">Ordered</mat-option>
                    <mat-option value="Cancelled">Cancelled</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Payment</mat-label>
                  <mat-select formControlName="paymentStatus">
                    <mat-option value="All">All Bills</mat-option>
                    <mat-option value="Due">Pending Due</mat-option>
                    <mat-option value="Settled">Settled / Paid</mat-option>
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
                  <span>Click any Purchase Order row to expand ornament rate, making &amp; GST breakup &bull; Drag header edges to resize</span>
                </div>
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onPoSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th class="col-actions" style="width: 38px;"></th>
                        <th mat-sort-header="poNumber">PO Number &amp; Inv</th>
                        <th mat-sort-header="supplierName">Supplier</th>
                        <th>Ornament Items</th>
                        <th mat-sort-header="poDate">Date (IST)</th>
                        <th mat-sort-header="totalNetWeight">Qty / Net Wt</th>
                        <th mat-sort-header="grandTotal">Grand Total</th>
                        <th mat-sort-header="balanceAmount">Paid / Balance</th>
                        <th mat-sort-header="status">Status</th>
                        <th class="col-actions">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (po of orders; track po.id) {
                        <tr class="orn-expand-parent-row" [class.is-expanded]="expandedPoId === po.id" (click)="togglePoExpand(po)">
                          <td class="orn-expand-toggle-cell">
                            <button
                              type="button"
                              class="orn-expand-chev-btn"
                              [class.rotated]="expandedPoId === po.id"
                              (click)="$event.stopPropagation(); togglePoExpand(po)"
                              matTooltip="Expand item breakup">
                              <mat-icon>chevron_right</mat-icon>
                            </button>
                          </td>
                          <td>
                            <strong>{{ po.poNumber }}</strong>
                            @if (po.supplierInvoiceNo) { <div class="sub">Inv: {{ po.supplierInvoiceNo }}</div> }
                          </td>
                          <td>
                            <strong>{{ po.supplierName }}</strong>
                            <div class="sub">{{ po.supplierMobile || '' }}</div>
                          </td>
                          <td (click)="$event.stopPropagation()">
                            @if (po.itemSummary) {
                              <button
                                type="button"
                                class="orn-items-trigger"
                                (click)="openItemsModal('Ornaments in Purchase Order', po.poNumber + ' • ' + po.supplierName, formatQtyWtBadge(po.totalQty, po.totalNetWeight), po.itemsTooltip, po.itemSummary)">
                                <mat-icon>format_list_numbered</mat-icon>
                                <span>{{ po.itemSummary }}</span>
                              </button>
                            } @else {
                              <span>-</span>
                            }
                          </td>
                          <td>{{ po.poDate | localDatetime:'date' }}</td>
                          <td>{{ po.totalQty }} pcs &bull; <strong>{{ po.totalNetWeight | number:'1.3-3' }} g</strong></td>
                          <td><strong>&#8377; {{ po.grandTotal | number:'1.2-2' }}</strong></td>
                          <td>
                            @if (po.status === 'Cancelled') {
                              <span class="status-pill" data-status="Cancelled">Cancelled</span>
                            } @else {
                              <div>Paid: &#8377; {{ po.paidAmount | number:'1.0-0' }}</div>
                              @if (po.balanceAmount > 0) { <div class="due-text">Due: &#8377; {{ po.balanceAmount | number:'1.0-0' }}</div> }
                            }
                          </td>
                          <td><span class="status-pill" [attr.data-status]="po.status">{{ po.status }}</span></td>
                          <td (click)="$event.stopPropagation()">
                            <div class="row-actions">
                              @if (po.status === 'Cancelled') {
                                <span class="status-pill" data-status="Cancelled">Cancelled</span>
                              } @else {
                                <button type="button" mat-icon-button [matMenuTriggerFor]="poMenu" matTooltip="Actions" aria-label="PO Actions">
                                  <mat-icon>more_vert</mat-icon>
                                </button>
                                <mat-menu #poMenu="matMenu">
                                  <button type="button" mat-menu-item (click)="printPurchaseOrder(po)">
                                    <mat-icon color="primary">print</mat-icon>
                                    <span>Print PO</span>
                                  </button>
                                  <button type="button" mat-menu-item (click)="openSupplierLedger(po.supplierId)">
                                    <mat-icon color="primary">account_balance_wallet</mat-icon>
                                    <span>Supplier Ledger</span>
                                  </button>
                                  @if (po.status !== 'Received') {
                                    <button type="button" mat-menu-item (click)="receivePo(po)">
                                      <mat-icon color="primary">inventory</mat-icon>
                                      <span>Receive Stock</span>
                                    </button>
                                  } @else if (po.balanceAmount > 0) {
                                    <button type="button" mat-menu-item (click)="openPaySupplier(po)">
                                      <mat-icon color="primary">payments</mat-icon>
                                      <span>Pay</span>
                                    </button>
                                  }
                                  @if (po.status !== 'Received' || po.paidAmount <= 0) {
                                    <button type="button" mat-menu-item (click)="cancelPo(po)">
                                      <mat-icon color="warn">cancel</mat-icon>
                                      <span>Cancel</span>
                                    </button>
                                  }
                                </mat-menu>
                              }
                            </div>
                          </td>
                        </tr>
                        <tr class="orn-expand-detail-row" [class.is-open]="expandedPoId === po.id">
                          <td colspan="10">
                            <div class="orn-accordion-anim-wrap" [class.open]="expandedPoId === po.id">
                              <div class="orn-accordion-anim-inner">
                                <div class="orn-expand-surface">
                                  @if (loadingPoDetailId === po.id && !poDetailCache[po.id]) {
                                    <div class="orn-inline-loader">
                                      <mat-spinner diameter="22"></mat-spinner>
                                      <span>Loading Purchase Order line breakup...</span>
                                    </div>
                                  } @else if (poDetailCache[po.id]; as d) {
                                    <div class="orn-expand-head">
                                      <div class="orn-ep-title">
                                        <mat-icon>shopping_cart</mat-icon>
                                        <span>{{ d.poNumber }} &bull; {{ d.supplierName }} ({{ d.items?.length || 0 }} {{ (d.items?.length || 0) === 1 ? 'Ornament' : 'Ornaments' }})</span>
                                      </div>
                                      <div class="orn-ep-badges">
                                        <span class="orn-ep-stat">{{ d.totalQty }} pcs &bull; {{ d.totalNetWeight | number:'1.3-3' }} g Net</span>
                                        <span class="orn-ep-stat ok">Grand: &#8377; {{ d.grandTotal | number:'1.2-2' }}</span>
                                        @if (d.balanceAmount > 0 && d.status !== 'Cancelled') {
                                          <span class="orn-ep-stat due">Due: &#8377; {{ d.balanceAmount | number:'1.2-2' }}</span>
                                        }
                                        @if (d.status !== 'Cancelled') {
                                          <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="printPurchaseOrder(d)">
                                            <mat-icon>print</mat-icon><span>Print PO</span>
                                          </button>
                                        }
                                        @if (d.status !== 'Cancelled' && d.status !== 'Received') {
                                          <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="receivePo(d)">
                                            <mat-icon>inventory</mat-icon><span>Receive Stock</span>
                                          </button>
                                        }
                                        @if (d.status === 'Received' && d.balanceAmount > 0) {
                                          <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="openPaySupplier(d)">
                                            <mat-icon>payments</mat-icon><span>Pay</span>
                                          </button>
                                        }
                                      </div>
                                    </div>

                                    @if (d.items && d.items.length > 0) {
                                      <div class="orn-nested-wrap">
                                        <table class="orn-nested-table">
                                          <thead>
                                            <tr>
                                              <th style="width: 34px;">#</th>
                                              <th>Ornament Name</th>
                                              <th>Metal &amp; Purity</th>
                                              <th>Qty</th>
                                              <th>Gross / Stone / Net Wt (g)</th>
                                              <th>Rate / g</th>
                                              <th>Making + Stone</th>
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
                                                  @if (it.locationVault) {
                                                    <div class="sub">Rack: {{ it.locationVault }}</div>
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
                                          <span><strong>Discount:</strong> -&#8377; {{ d.discountAmount | number:'1.2-2' }}</span>
                                        }
                                        <span><strong>GST:</strong> &#8377; {{ d.gstAmount | number:'1.2-2' }}</span>
                                        <span><strong>Mode:</strong> {{ d.paymentMode }}</span>
                                      </div>
                                      <div class="orn-ef-meta">
                                        @if (d.remarks) {
                                          <span><strong>Notes:</strong> {{ d.remarks }}</span>
                                        }
                                        @if (d.createdByName) {
                                          <span class="sub">By: {{ d.createdByName }}</span>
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
                        <tr><td colspan="10" class="empty-cell">No purchase orders recorded yet.</td></tr>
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
                  (page)="onPoPage($event)">
                </mat-paginator>
              </div>
            </div>
          </mat-tab>

          <mat-tab label="Purchase Returns ({{ returnsTotalCount }})">
            <div class="tab-body">
              <div class="filter-bar three-col" [class.has-clear]="hasActiveFilters" [formGroup]="filterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search PR number, supplier, item or reason...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="search" placeholder="PR-2627, Gold Box Chain..." />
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
                  <span>Click any Purchase Return row to expand returned ornament items &amp; credit breakup &bull; Drag header edges to resize</span>
                </div>
                <div class="table-responsive">
                  <table appResizableTable matSort (matSortChange)="onPrSort($event)" class="erp-table">
                    <thead>
                      <tr>
                        <th class="col-actions" style="width: 38px;"></th>
                        <th mat-sort-header="prNumber">PR Number</th>
                        <th mat-sort-header="supplierName">Supplier</th>
                        <th>Ornament Items</th>
                        <th mat-sort-header="returnDate">Return Date (IST)</th>
                        <th mat-sort-header="totalNetWeight">Qty / Net Wt</th>
                        <th mat-sort-header="grandTotal">Return Value</th>
                        <th>Settlement</th>
                        <th>Reason</th>
                        <th class="col-actions">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (pr of returns; track pr.id) {
                        <tr class="orn-expand-parent-row" [class.is-expanded]="expandedPrId === pr.id" (click)="togglePrExpand(pr)">
                          <td class="orn-expand-toggle-cell">
                            <button
                              type="button"
                              class="orn-expand-chev-btn"
                              [class.rotated]="expandedPrId === pr.id"
                              (click)="$event.stopPropagation(); togglePrExpand(pr)"
                              matTooltip="Expand returned items breakup">
                              <mat-icon>chevron_right</mat-icon>
                            </button>
                          </td>
                          <td>
                            <strong>{{ pr.prNumber }}</strong>
                            @if (pr.poNumber) { <div class="sub">Ref: {{ pr.poNumber }}</div> }
                          </td>
                          <td>{{ pr.supplierName }}</td>
                          <td (click)="$event.stopPropagation()">
                            @if (pr.itemSummary) {
                              <button
                                type="button"
                                class="orn-items-trigger"
                                (click)="openItemsModal('Ornaments in Purchase Return', pr.prNumber + ' • ' + pr.supplierName, formatQtyWtBadge(pr.totalQty, pr.totalNetWeight), pr.itemsTooltip, pr.itemSummary)">
                                <mat-icon>format_list_numbered</mat-icon>
                                <span>{{ pr.itemSummary }}</span>
                              </button>
                            } @else {
                              <span>-</span>
                            }
                          </td>
                          <td>{{ pr.returnDate | localDatetime:'datetime' }}</td>
                          <td>{{ pr.totalQty }} pcs &bull; {{ pr.totalNetWeight | number:'1.3-3' }} g</td>
                          <td><strong>&#8377; {{ pr.grandTotal | number:'1.2-2' }}</strong></td>
                          <td>{{ pr.settlementMode }}</td>
                          <td>{{ pr.reason || '-' }}</td>
                          <td (click)="$event.stopPropagation()">
                            <div class="row-actions">
                              <button type="button" mat-icon-button [matMenuTriggerFor]="prMenu" matTooltip="Actions" aria-label="PR Actions">
                                <mat-icon>more_vert</mat-icon>
                              </button>
                              <mat-menu #prMenu="matMenu">
                                <button type="button" mat-menu-item (click)="printPurchaseReturn(pr)">
                                  <mat-icon color="primary">print</mat-icon>
                                  <span>Note</span>
                                </button>
                                <button type="button" mat-menu-item (click)="openSupplierLedger(pr.supplierId)">
                                  <mat-icon color="primary">account_balance_wallet</mat-icon>
                                  <span>Ledger</span>
                                </button>
                              </mat-menu>
                            </div>
                          </td>
                        </tr>
                        <tr class="orn-expand-detail-row" [class.is-open]="expandedPrId === pr.id">
                          <td colspan="10">
                            <div class="orn-accordion-anim-wrap" [class.open]="expandedPrId === pr.id">
                              <div class="orn-accordion-anim-inner">
                                <div class="orn-expand-surface">
                                  @if (loadingPrDetailId === pr.id && !prDetailCache[pr.id]) {
                                    <div class="orn-inline-loader">
                                      <mat-spinner diameter="22"></mat-spinner>
                                      <span>Loading Purchase Return details...</span>
                                    </div>
                                  } @else if (prDetailCache[pr.id]; as d) {
                                    <div class="orn-expand-head">
                                      <div class="orn-ep-title">
                                        <mat-icon>assignment_return</mat-icon>
                                        <span>{{ d.prNumber }} &bull; {{ d.supplierName }} ({{ d.items?.length || 0 }} {{ (d.items?.length || 0) === 1 ? 'Ornament' : 'Ornaments' }})</span>
                                      </div>
                                      <div class="orn-ep-badges">
                                        @if (d.poNumber) {
                                          <span class="orn-ep-stat">Against PO: {{ d.poNumber }}</span>
                                        }
                                        <span class="orn-ep-stat">{{ d.totalQty }} pcs &bull; {{ d.totalNetWeight | number:'1.3-3' }} g Net</span>
                                        <span class="orn-ep-stat ok">Credit: &#8377; {{ d.grandTotal | number:'1.2-2' }}</span>
                                        <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="printPurchaseReturn(d)">
                                          <mat-icon>print</mat-icon><span>Note</span>
                                        </button>
                                        <button type="button" color="primary" matButton="filled" class="action-btn orn-ep-mini-btn" (click)="openSupplierLedger(d.supplierId)">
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
                                        <span><strong>Settlement:</strong> {{ d.settlementMode }}</span>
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
                        <tr><td colspan="10" class="empty-cell">No purchase returns recorded yet.</td></tr>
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
                  (page)="onPrPage($event)">
                </mat-paginator>
              </div>
            </div>
          </mat-tab>
        </mat-tab-group>
      </mat-card>

      <!-- PO / PR TRANSACTION MODAL -->
      @if (showModal) {
        <div class="modal-backdrop" (click)="showModal = false">
          <div class="modal-card modal-xl" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>{{ modalMode === 'PO' ? 'add_shopping_cart' : 'assignment_return' }}</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ modalMode === 'PO' ? 'Create Purchase Order (PO)' : 'Create Purchase Return (PR / Debit Note)' }}</h2>
                  <p class="dialog-subtitle">Automatic weight valuation, GST &amp; supplier ledger posting</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="txForm" (ngSubmit)="submitTransaction()" class="dialog-body">
              <div class="form-grid-4">
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Supplier / Bullion Dealer</mat-label>
                  <mat-select formControlName="supplierId" (selectionChange)="onModalSupplierChange($event.value)" (closed)="supplierSearch = ''">
                    <mat-option disabled class="select-search-option">
                      <app-select-search [(searchText)]="supplierSearch" placeholder="Search supplier name or mobile..."></app-select-search>
                    </mat-option>
                    @for (s of suppliers | filterOptions:supplierSearch:['fullName','mobile','companyName','partyCode']:txForm.get('supplierId')?.value; track s.id) {
                      <mat-option [value]="s.id">{{ s.fullName }} ({{ s.mobile }})</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                @if (modalMode === 'PO') {
                  <mat-form-field appearance="outline">
                    <mat-label>Supplier Invoice No</mat-label>
                    <input matInput formControlName="supplierInvoiceNo" placeholder="Supplier bill no (PO auto-gens)" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>PO Action / Status</mat-label>
                    <mat-select formControlName="status">
                      <mat-option value="Received">Receive Now (Update Stock)</mat-option>
                      <mat-option value="Ordered">Order Pending (Draft PO)</mat-option>
                    </mat-select>
                  </mat-form-field>
                } @else {
                  <mat-form-field appearance="outline" class="span-2">
                    <mat-label>Original Received PO (Auto-Load Purchased Items)</mat-label>
                    <mat-select
                      formControlName="purchaseOrderId"
                      panelWidth=""
                      panelClass="orn-item-select-panel"
                      [disabled]="loadingReturnPos"
                      (selectionChange)="onSelectReturnPo($event.value)"
                      (closed)="poSearch = ''">
                      <mat-option disabled class="select-search-option">
                        <app-select-search [(searchText)]="poSearch" placeholder="Search PO or invoice no..."></app-select-search>
                      </mat-option>
                      <mat-option [value]="''">Manual Return (Without Linked PO)</mat-option>
                      @for (p of returnablePos | filterOptions:poSearch:['billNumber','secondaryNumber']:txForm.get('purchaseOrderId')?.value; track p.id) {
                        <mat-option [value]="p.id" [disabled]="p.isFullyReturned">
                          <div class="orn-opt-row">
                            <div class="orn-opt-main">
                              <span class="orn-opt-name">{{ p.billNumber }}@if (p.secondaryNumber) { ({{ p.secondaryNumber }}) } &bull; {{ p.billDate | localDatetime:'date' }}</span>
                              <span class="orn-opt-meta">
                                Purchased: {{ p.originalQty }} pcs / {{ p.originalNetWeight | number:'1.3-3' }}g &bull; &#8377; {{ p.grandTotal | number:'1.2-2' }}
                              </span>
                            </div>
                            @if (p.isFullyReturned) {
                              <span class="orn-opt-stock dup">Fully Returned</span>
                            } @else {
                              <span class="orn-opt-stock">
                                Left: {{ p.remainingQty }} pcs / {{ p.remainingNetWeight | number:'1.3-3' }}g
                              </span>
                            }
                          </div>
                        </mat-option>
                      }
                    </mat-select>
                    @if (loadingReturnPos) {
                      <mat-hint>Loading supplier received POs...</mat-hint>
                    } @else if (returnablePos.length === 0) {
                      <mat-hint>No received POs found — manual return allowed.</mat-hint>
                    }
                  </mat-form-field>
                  <mat-form-field appearance="outline" class="span-2">
                    <mat-label>Settlement Mode</mat-label>
                    <mat-select formControlName="settlementMode">
                      <mat-option value="LedgerCredit">Adjust in Supplier Ledger</mat-option>
                      <mat-option value="Cash">Cash Refund Received</mat-option>
                      <mat-option value="UPI">UPI Refund Received</mat-option>
                      <mat-option value="Bank">Bank Refund Received</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline" class="span-2">
                    <mat-label>Return Reason</mat-label>
                    <input matInput formControlName="reason" required placeholder="Purity mismatch, damaged stone..." />
                    @if (isReturnReasonMissing) {
                      <mat-hint style="color:#dc2626; font-weight:600;">Return reason is mandatory to confirm.</mat-hint>
                    }
                  </mat-form-field>
                }
              </div>

              <div class="lines-header">
                <strong>Line Items ({{ lineControls.length }}) @if (loadingReturnLines) { <span class="sub">(Loading PO items...)</span> }</strong>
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
                      <th class="col-idx">#</th>
                      <th class="col-item">Ornament Item *</th>
                      <th class="col-qty">Qty</th>
                      <th class="col-wt">Gross Wt (g)</th>
                      <th class="col-wt">Stone Wt (g)</th>
                      <th class="col-wt">Net Wt (g)</th>
                      <th class="col-rate">Rate/g (&#8377;)</th>
                      <th class="col-rate">Making (&#8377;)</th>
                      <th class="col-gst">GST %</th>
                      <th class="col-total">Line Total</th>
                      <th class="col-del"></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of lineControls; track line; let idx = $index) {
                      <tr [formGroupName]="idx">
                        <td class="col-idx"><span class="line-idx-badge">#{{ idx + 1 }}</span></td>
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
                                            Allowed: {{ rl.maxAllowedQty }} pcs • {{ rl.maxAllowedNetWeight | number:'1.3-3' }}g
                                          </span>
                                        } @else {
                                          <span class="orn-opt-stock empty">Not in PO</span>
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
                              <div class="line-stock-sub" [class.out]="line.get('maxReturnQty')?.value <= 0">
                                <span>{{ line.get('purity')?.value }}</span>
                                <span class="dot-sep">&bull;</span>
                                <span>Max Allowed (PO &cap; Vault): {{ line.get('maxReturnQty')?.value }} pcs / {{ line.get('maxReturnNetWt')?.value | number:'1.3-3' }}g</span>
                              </div>
                            } @else if (getSelectedItem(idx); as sel) {
                              <div class="line-stock-sub" [class.out]="sel.currentQty <= 0 && modalMode === 'PR'">
                                <span>{{ sel.purity }}</span>
                                <span class="dot-sep">&bull;</span>
                                <span class="stock-val">Stock: {{ sel.currentQty }} pcs / {{ sel.currentNetWeight }}g</span>
                                @if (sel.locationVault) {
                                  <span class="dot-sep">&bull;</span>
                                  <span>Rack: {{ sel.locationVault }}</span>
                                }
                              </div>
                              @if (modalMode === 'PO' && racks.length > 0) {
                                <div class="line-rack-assign">
                                  <select formControlName="rackId" class="cell-input rack-mini-select" aria-label="Target Rack / Vault">
                                    <option value="">Keep Current Rack ({{ sel.locationVault || 'None' }})</option>
                                    @for (rk of racks; track rk.id) {
                                      <option [value]="rk.id">Rack: {{ rk.rackCode ? (rk.rackCode + ' • ' + rk.name) : rk.name }}</option>
                                    }
                                  </select>
                                </div>
                              }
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
                        <td class="col-wt"><input class="cell-input" type="number" min="0" step="0.001" formControlName="grossWeight" (input)="syncNetWeight(idx)" /></td>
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
                            formControlName="netWeight" />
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
                            formControlName="ratePerGram" />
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

              <div class="totals-bar">
                @if (modalMode === 'PO') {
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Paid Amount (&#8377;)</mat-label>
                    <input matInput type="number" formControlName="paidAmount" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Payment Mode</mat-label>
                    <mat-select formControlName="paymentMode">
                      <mat-option value="Credit">Credit (Payable)</mat-option>
                      <mat-option value="Bank">Bank Transfer / NEFT</mat-option>
                      <mat-option value="Cash">Cash</mat-option>
                      <mat-option value="UPI">UPI</mat-option>
                    </mat-select>
                  </mat-form-field>
                }
                <div class="grand-box">
                  <span>Estimated Grand Total</span>
                  <strong>&#8377; {{ computeGrandTotal() | number:'1.2-2' }}</strong>
                </div>
              </div>

              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showModal = false">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || isReturnReasonMissing || hasLineValidationErrors()">
                  {{ saving ? 'Posting...' : (modalMode === 'PO' ? 'Save Purchase Order' : 'Confirm Purchase Return') }}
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
    .compact-field { min-width: 0; }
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
    .status-pill { padding: 2px 10px; border-radius: 999px; font-weight: 700; font-size: 0.75rem; background: #dcfce7; color: #166534; &[data-status='Ordered'] { background: #fef3c7; color: #92400e; } &[data-status='Cancelled'] { background: #fee2e2; color: #991b1b; } }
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
    .line-rack-assign { margin-top: 2px; width: 100%; min-width: 0; }
    .line-rack-assign .cell-input.rack-mini-select { width: 100%; height: 32px !important; min-height: 32px !important; font-size: 0.74rem !important; padding: 0 8px !important; background: #eff6ff !important; color: #1e3a8a; border-color: #bfdbfe !important; text-overflow: ellipsis; }
    .totals-bar { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 14px; background: #f8fafc; padding: 12px 16px; border-radius: 10px; border: 1px solid #e2e8f0; }
    .grand-box { text-align: right; span { display: block; font-size: 0.74rem; color: #64748b; } strong { font-size: 1.25rem; color: #1e3a8a; } }
    .dialog-footer { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
  `]
})
export class OrnamentsPurchaseComponent implements OnInit, OnDestroy {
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
  suppliers: OrnamentPartyDto[] = [];
  racks: OrnamentRackDto[] = [];
  items: OrnamentItemDto[] = [];
  orders: OrnamentPurchaseOrderDto[] = [];
  returns: OrnamentPurchaseReturnDto[] = [];
  expandedPoId: string | null = null;
  loadingPoDetailId: string | null = null;
  poDetailCache: Record<string, OrnamentPurchaseOrderDto> = {};
  expandedPrId: string | null = null;
  loadingPrDetailId: string | null = null;
  prDetailCache: Record<string, OrnamentPurchaseReturnDto> = {};
  returnablePos: OrnamentReturnableBillOptionDto[] = [];
  returnableLines: OrnamentReturnableLineDto[] = [];

  branchSearch = '';
  supplierSearch = '';
  poSearch = '';
  itemSearch = '';
  loadingReturnPos = false;
  loadingReturnLines = false;

  ordersTotalCount = 0;
  ordersPageNumber = 1;
  ordersPageSize = 25;
  poSortBy = 'poDate';
  poSortDesc = true;

  returnsTotalCount = 0;
  returnsPageNumber = 1;
  returnsPageSize = 25;
  prSortBy = 'returnDate';
  prSortDesc = true;

  loading = true;
  saving = false;
  showModal = false;
  modalMode: 'PO' | 'PR' = 'PO';

  filterForm: FormGroup;
  txForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      search: [''],
      status: ['All'],
      paymentStatus: ['All'],
      fromDate: [''],
      toDate: ['']
    });
    this.txForm = this.fb.group({
      supplierId: ['', Validators.required],
      purchaseOrderId: [''],
      supplierInvoiceNo: [''],
      status: ['Received'],
      settlementMode: ['LedgerCredit'],
      reason: [''],
      paidAmount: [0],
      paymentMode: ['Credit'],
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

  onPoSort(sort: Sort): void {
    this.poSortBy = sort.active || 'poDate';
    this.poSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.ordersPageNumber = 1;
    this.loadData();
  }

  onPoPage(event: PageEvent): void {
    this.ordersPageNumber = event.pageIndex + 1;
    this.ordersPageSize = event.pageSize;
    this.loadData();
  }

  onPrSort(sort: Sort): void {
    this.prSortBy = sort.active || 'returnDate';
    this.prSortDesc = sort.direction === '' ? true : sort.direction === 'desc';
    this.returnsPageNumber = 1;
    this.loadData();
  }

  onPrPage(event: PageEvent): void {
    this.returnsPageNumber = event.pageIndex + 1;
    this.returnsPageSize = event.pageSize;
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    this.expandedPoId = null;
    this.expandedPrId = null;
    this.poDetailCache = {};
    this.prDetailCache = {};
    const f = this.filterForm.getRawValue();
    this.ornService.getParties({ branchId: this.branchId, partyType: 'Supplier' }).subscribe({ next: p => { this.suppliers = p || []; }, error: () => {} });
    this.ornService.getItems({ branchId: this.branchId }).subscribe({ next: i => { this.items = i || []; }, error: () => {} });
    this.ornService.getRacks(this.branchId).subscribe({ next: r => { this.racks = r || []; this.cdr.markForCheck(); }, error: () => {} });
    this.ornService.getPurchaseReturnsPaged({
      branchId: this.branchId,
      fromDate: f.fromDate || null,
      toDate: f.toDate || null,
      search: f.search || null,
      sortBy: this.prSortBy,
      sortDescending: this.prSortDesc,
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
    this.ornService.getPurchaseOrdersPaged({
      branchId: this.branchId,
      status: f.status,
      paymentStatus: f.paymentStatus || 'All',
      fromDate: f.fromDate || null,
      toDate: f.toDate || null,
      search: f.search || null,
      sortBy: this.poSortBy,
      sortDescending: this.poSortDesc,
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
      rackId: [''],
      maxReturnQty: [null],
      maxReturnNetWt: [null],
      unitStone: [null],
      unitNet: [null],
      unitMaking: [null]
    });
  }

  get isBillLinkedReturn(): boolean {
    return this.modalMode === 'PR' && !!this.txForm.get('purchaseOrderId')?.value;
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
    return this.modalMode === 'PR' && !(this.txForm.get('reason')?.value || '').trim();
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

  togglePoExpand(po: OrnamentPurchaseOrderDto): void {
    if (this.expandedPoId === po.id) {
      this.expandedPoId = null;
      return;
    }
    this.expandedPoId = po.id;
    if (this.poDetailCache[po.id]) return;
    this.loadingPoDetailId = po.id;
    this.ornService.getPurchaseOrderById(po.id, true).subscribe({
      next: detail => {
        this.poDetailCache[po.id] = detail;
        this.loadingPoDetailId = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingPoDetailId = null;
        this.cdr.markForCheck();
      }
    });
  }

  togglePrExpand(pr: OrnamentPurchaseReturnDto): void {
    if (this.expandedPrId === pr.id) {
      this.expandedPrId = null;
      return;
    }
    this.expandedPrId = pr.id;
    if (this.prDetailCache[pr.id]) return;
    this.loadingPrDetailId = pr.id;
    this.ornService.getPurchaseReturnById(pr.id, true).subscribe({
      next: detail => {
        this.prDetailCache[pr.id] = detail;
        this.loadingPrDetailId = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingPrDetailId = null;
        this.cdr.markForCheck();
      }
    });
  }

  openPoModal(): void {
    this.modalMode = 'PO';
    this.returnablePos = [];
    this.returnableLines = [];
    this.loadingReturnPos = false;
    this.loadingReturnLines = false;
    this.txForm.get('reason')?.clearValidators();
    this.txForm.get('reason')?.updateValueAndValidity();
    this.txForm.reset({ supplierId: this.suppliers[0]?.id || '', purchaseOrderId: '', supplierInvoiceNo: '', status: 'Received', paidAmount: 0, paymentMode: 'Credit' });
    this.lineArray.clear();
    this.lineArray.push(this.createLineGroup());
    this.showModal = true;
  }

  openPrModal(): void {
    this.modalMode = 'PR';
    const defaultSupplierId = this.suppliers[0]?.id || '';
    this.returnablePos = [];
    this.returnableLines = [];
    this.txForm.get('reason')?.setValidators([Validators.required]);
    this.txForm.get('reason')?.updateValueAndValidity();
    this.txForm.reset({ supplierId: defaultSupplierId, purchaseOrderId: '', settlementMode: 'LedgerCredit', reason: '' });
    this.lineArray.clear();
    this.lineArray.push(this.createLineGroup());
    this.showModal = true;
    this.loadReturnablePos(defaultSupplierId);
  }

  onModalSupplierChange(supplierId: string): void {
    if (this.modalMode !== 'PR') return;
    this.loadReturnablePos(supplierId);
  }

  private loadReturnablePos(supplierId: string): void {
    this.returnablePos = [];
    this.returnableLines = [];
    this.txForm.patchValue({ purchaseOrderId: '' });
    if (!supplierId) {
      this.lineArray.clear();
      this.lineArray.push(this.createLineGroup());
      this.cdr.markForCheck();
      return;
    }
    this.loadingReturnPos = true;
    this.ornService.getSupplierReturnablePos(supplierId, this.branchId).subscribe({
      next: list => {
        this.loadingReturnPos = false;
        this.returnablePos = list || [];
        const firstAvailable = this.returnablePos.find(p => !p.isFullyReturned && p.remainingQty > 0);
        if (firstAvailable) {
          this.txForm.patchValue({ purchaseOrderId: firstAvailable.id });
          this.onSelectReturnPo(firstAvailable.id);
        } else {
          this.lineArray.clear();
          this.lineArray.push(this.createLineGroup());
          this.cdr.markForCheck();
        }
      },
      error: () => {
        this.loadingReturnPos = false;
        this.lineArray.clear();
        this.lineArray.push(this.createLineGroup());
        this.cdr.markForCheck();
      }
    });
  }

  onSelectReturnPo(purchaseOrderId: string): void {
    this.returnableLines = [];
    this.lineArray.clear();
    if (!purchaseOrderId) {
      this.lineArray.push(this.createLineGroup());
      this.cdr.markForCheck();
      return;
    }
    this.loadingReturnLines = true;
    this.ornService.getPurchaseOrderReturnableItems(purchaseOrderId).subscribe({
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

  openPaySupplier(po: OrnamentPurchaseOrderDto): void {
    this.secureRoute.navigate(['/ornaments/ledger'], {
      partyId: po.supplierId,
      action: 'PAYMENT'
    });
  }

  openSupplierLedger(supplierId: string): void {
    this.secureRoute.navigate(['/ornaments/ledger'], {
      partyId: supplierId
    });
  }

  printPurchaseReturn(pr: OrnamentPurchaseReturnDto): void {
    this.ornService.getPurchaseReturnById(pr.id).subscribe({
      next: full => {
        openReturnNotePrintWindow(buildOrnamentBrandContext(this.authService, this.branchId), {
          docTitle: 'DEBIT NOTE (PURCHASE RETURN)',
          docNumber: full.prNumber,
          dateUtc: full.returnDate,
          partyLabel: 'Supplier',
          partyName: full.supplierName,
          settlementLabel: full.settlementMode,
          reason: full.reason,
          refBillLabel: 'Original PO',
          refBillNo: full.poNumber,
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

    ctrl.patchValue({
      itemName: item.itemName,
      metalType: item.metalType,
      purity: item.purity,
      qty,
      grossWeight: grossWt,
      stoneWeight: stoneWt,
      netWeight: Number(Math.max(0, grossWt - stoneWt).toFixed(3)),
      ratePerGram: item.defaultRatePerGram,
      makingCharges: Number(ctrl.get('makingCharges')?.value || 0),
      gstPercent: item.gstPercent,
      rackId: item.rackId || '',
      maxReturnQty: null,
      maxReturnNetWt: null,
      unitStone: null,
      unitNet: null,
      unitMaking: null
    });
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
    const item = this.items.find(i => i.id === ctrl.get('ornamentItemId')?.value);
    if (!item || item.currentQty <= 0) return;
    const unitGross = item.currentGrossWeight / item.currentQty;
    const unitStone = item.currentStoneWeight / item.currentQty;
    const grossWt = Number((unitGross * qty).toFixed(3));
    const stoneWt = Number((unitStone * qty).toFixed(3));
    ctrl.patchValue({
      grossWeight: grossWt,
      stoneWeight: stoneWt,
      netWeight: Number(Math.max(0, grossWt - stoneWt).toFixed(3))
    });
  }

  syncNetWeight(idx: number): void {
    const g = this.lineControls[idx];
    const gross = Number(g.get('grossWeight')?.value || 0);
    const stone = Number(g.get('stoneWeight')?.value || 0);
    g.patchValue({ netWeight: Math.max(0, Number((gross - stone).toFixed(3))) });
  }

  getQtyError(idx: number): string | null {
    const ctrl = this.lineControls[idx];
    const qty = Number(ctrl.get('qty')?.value || 0);
    if (qty < 1) return 'Min 1';
    if (this.modalMode !== 'PR') return null;
    if (this.isBillLinkedReturn) {
      const maxReturnQty = ctrl.get('maxReturnQty')?.value;
      if (maxReturnQty !== null && maxReturnQty !== undefined && qty > Number(maxReturnQty)) {
        return `Max allowed: ${maxReturnQty} pcs`;
      }
    }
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
    if (this.modalMode !== 'PR') return null;
    if (this.isBillLinkedReturn) {
      const maxReturnNet = ctrl.get('maxReturnNetWt')?.value;
      if (maxReturnNet !== null && maxReturnNet !== undefined && netWt > Number(maxReturnNet) + 0.001) {
        return `Max allowed: ${Number(maxReturnNet).toFixed(3)}g`;
      }
    }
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
    const gst = taxable * (Number(v.gstPercent || 0) / 100);
    return Number((taxable + gst).toFixed(2));
  }

  computeGrandTotal(): number {
    return this.lineControls.reduce((acc, _, idx) => acc + this.computeLineTotal(idx), 0);
  }

  submitTransaction(): void {
    const v = this.txForm.getRawValue();
    if (this.isReturnReasonMissing) {
      this.txForm.get('reason')?.markAsTouched();
      this.confirmDialog.alert('Validation', 'Return reason is mandatory before confirming the Purchase Return.', 'warning');
      return;
    }
    if (!v.supplierId || this.hasLineValidationErrors()) {
      this.confirmDialog.alert('Validation', 'Please check Supplier, Qty/Weight limits, and Item Rates before saving.', 'warning');
      return;
    }
    this.saving = true;
    const itemsPayload = this.lineControls.map(c => {
      const rv = c.getRawValue();
      return { ...rv, rackId: rv.rackId || null };
    });

    const req$: Observable<any> = this.modalMode === 'PO'
      ? this.ornService.createPurchaseOrder({
          supplierId: v.supplierId,
          supplierInvoiceNo: v.supplierInvoiceNo || null,
          status: v.status,
          discountAmount: 0,
          paidAmount: Number(v.paidAmount || 0),
          paymentMode: v.paymentMode,
          branchId: this.branchId,
          items: itemsPayload
        })
      : this.ornService.createPurchaseReturn({
          supplierId: v.supplierId,
          purchaseOrderId: v.purchaseOrderId || null,
          reason: (v.reason || '').trim(),
          settlementMode: v.settlementMode || 'LedgerCredit',
          branchId: this.branchId,
          items: itemsPayload
        });

    req$.subscribe({
      next: () => {
        this.saving = false;
        this.showModal = false;
        this.confirmDialog.alert('Success', `${this.modalMode} recorded and stock/ledger updated.`, 'success');
        if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
        this.loadData();
      },
      error: (err: any) => {
        this.saving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Transaction failed.', 'danger');
      }
    });
  }

  receivePo(po: OrnamentPurchaseOrderDto): void {
    this.ornService.receivePurchaseOrder(po.id).subscribe({
      next: res => {
        this.confirmDialog.alert('Stock Received', res?.message || 'PO received into vault.', 'success');
        this.loadData();
      },
      error: err => this.confirmDialog.alert('Error', err?.error?.message || 'Failed to receive PO.', 'danger')
    });
  }

  cancelPo(po: OrnamentPurchaseOrderDto): void {
    this.confirmDialog
      .confirm(
        'Cancel Purchase Order',
        `Cancel ${po.poNumber} for ${po.supplierName}? Unpaid PO stock & supplier payable will be safely reverted.`
      )
      .subscribe(ok => {
        if (!ok) return;
        this.ornService.cancelPurchaseOrder(po.id).subscribe({
          next: res => {
            this.confirmDialog.alert('PO Cancelled', res?.message || `${po.poNumber} cancelled.`, 'success');
            if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
            this.loadData();
          },
          error: err => this.confirmDialog.alert('Cannot Cancel', err?.error?.message || 'Failed to cancel PO.', 'danger')
        });
      });
  }

  get hasActiveFilters(): boolean {
    const v = this.filterForm.getRawValue();
    return Boolean(v.search || v.fromDate || v.toDate || v.status !== 'All' || v.paymentStatus !== 'All');
  }

  clearFilters(): void {
    this.filterForm.patchValue({ search: '', status: 'All', paymentStatus: 'All', fromDate: '', toDate: '' });
  }

  printPurchaseOrder(po: OrnamentPurchaseOrderDto): void {
    const openDialog = (fullPo: OrnamentPurchaseOrderDto) => {
      const bill: OrnamentPartyBillStatusDto = {
        id: fullPo.id,
        billType: 'PO',
        billNumber: fullPo.poNumber,
        billDate: fullPo.poDate,
        grandTotal: fullPo.grandTotal,
        paidAmount: fullPo.paidAmount,
        balanceAmount: fullPo.balanceAmount,
        status: fullPo.status,
        totalQty: fullPo.totalQty,
        totalNetWeight: fullPo.totalNetWeight
      };
      this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
        width: 'min(900px, 96vw)',
        maxWidth: '96vw',
        data: { mode: 'BILL', branchId: fullPo.branchId || this.branchId, bill, purchaseOrder: fullPo }
      });
    };
    const cached = this.poDetailCache[po.id];
    if (cached && cached.items) {
      openDialog(cached);
      return;
    }
    this.ornService.getPurchaseOrderById(po.id).subscribe({
      next: full => {
        this.poDetailCache[po.id] = full;
        openDialog(full);
      },
      error: err => this.confirmDialog.alert('Preview Error', err?.error?.message || 'Unable to load PO preview.', 'danger')
    });
  }

  exportPurchaseCsv(): void {
    const header = [
      'PO Number', 'Supplier Invoice', 'PO Date (IST)', 'Supplier', 'Items Summary',
      'Qty (Pcs)', 'Net Wt (g)', 'Bullion SubTotal', 'Making Charges', 'Discount',
      'GST Amount', 'Grand Total', 'Paid Amount', 'Balance Due', 'Mode', 'Status'
    ];
    const rows = this.orders.map(po => [
      po.poNumber,
      po.supplierInvoiceNo || '',
      new Date(po.poDate).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      po.supplierName,
      po.itemSummary || '',
      po.totalQty,
      Number(po.totalNetWeight || 0).toFixed(3),
      Number(po.subTotalAmount || 0).toFixed(2),
      Number(po.makingAmount || 0).toFixed(2),
      Number(po.discountAmount || 0).toFixed(2),
      Number(po.gstAmount || 0).toFixed(2),
      Number(po.grandTotal || 0).toFixed(2),
      Number(po.paidAmount || 0).toFixed(2),
      Number(po.balanceAmount || 0).toFixed(2),
      po.paymentMode,
      po.status
    ]);
    const csv = [header, ...rows]
      .map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ornaments-purchase-register-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  printRegister(): void {
    const brand = buildOrnamentBrandContext(this.authService, this.branchId);
    const logoHtml = renderBrandLogoHtml(brand);
    const footerHtml = renderSignatoryFooterHtml(brand);
    const rowsHtml = this.orders.map(po => `
      <tr>
        <td><strong>${po.poNumber}</strong>${po.supplierInvoiceNo ? '<br><small>Inv: ' + po.supplierInvoiceNo + '</small>' : ''}</td>
        <td>${po.supplierName}</td>
        <td>${new Date(po.poDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
        <td class="num">${po.totalQty} pcs (${Number(po.totalNetWeight).toFixed(3)} g)</td>
        <td class="num">₹ ${Number(po.grandTotal).toFixed(2)}</td>
        <td class="num">₹ ${Number(po.paidAmount).toFixed(2)}</td>
        <td class="num"><strong>₹ ${Number(po.balanceAmount).toFixed(2)}</strong></td>
        <td>${po.status}</td>
      </tr>`).join('');
    const bodyHtml = `
      <div class="head">
        <div class="brand-wrap">
          ${logoHtml}
          <div><h1>${brand.instituteName}</h1>${brand.branchAddress ? `<div class="org-addr">${brand.branchAddress}</div>` : ''}</div>
        </div>
        <div style="text-align:right;">
          <span class="doc-badge">PURCHASE REGISTER (PO)</span>
          <div class="doc-date">Total Orders: ${this.orders.length}</div>
        </div>
      </div>
      <table><thead><tr><th>PO No</th><th>Supplier</th><th>Date (IST)</th><th class="num">Qty / Net Wt</th><th class="num">Grand Total</th><th class="num">Paid</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="8">No purchase orders found.</td></tr>'}</tbody></table>
      ${footerHtml}
    `;
    openBrandedPrintWindow(`${brand.instituteName} - Purchase Register`, bodyHtml);
  }
}
