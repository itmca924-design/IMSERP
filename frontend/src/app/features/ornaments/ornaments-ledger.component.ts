import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subject, debounceTime, takeUntil } from 'rxjs';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import {
  OrnamentsService,
  OrnamentPartyBillStatusDto,
  OrnamentPartyDto,
  OrnamentPartyLedgerEntryDto,
  OrnamentPartyStatementSummaryDto,
  OrnamentUpiSettingsDto
} from '../../core/services/ornaments.service';
import { OrnamentsLedgerPrintDialogComponent } from './ornaments-ledger-print-dialog.component';
import { OrnamentsItemsSummaryDialogComponent } from './ornaments-items-summary-dialog.component';
import { OrnamentsUpiQrBoxComponent } from './ornaments-upi-qr-box.component';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';

@Component({
  selector: 'app-ornaments-ledger',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatCheckboxModule, MatProgressSpinnerModule,
    MatDialogModule, MatTooltipModule, MatSortModule, MatPaginatorModule,
    LocalDatetimePipe, OrnamentsUpiQrBoxComponent, ResizableTableDirective, SelectSearchComponent, FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>account_balance_wallet</mat-icon></div>
          <div>
            <h2 class="page-title">Party Ledger, FIFO Dues &amp; Adjustments</h2>
            <p class="page-subtitle">Bill-by-bill FIFO settlement, discount adjustments &amp; Dr/Cr passbook history</p>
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
          @if (showCustomerReceiptHeaderBtn) {
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openVoucherModal('RECEIPT')">
              <mat-icon>south_west</mat-icon><span>Customer Receipt</span>
            </button>
          }
          @if (showSupplierPaymentHeaderBtn) {
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openVoucherModal('PAYMENT')">
              <mat-icon>north_east</mat-icon><span>Supplier Payment</span>
            </button>
          }
        </div>
      </div>

      <!-- Selected Party FIFO Statement & Open Bills Queue -->
      @if (!loading && partySummary) {
        <mat-card class="fifo-card">
            <div class="fifo-head">
              <div>
                <h3>{{ partySummary.party.fullName }} &bull; {{ partySummary.party.partyType }} Statement</h3>
                <p>
                  {{ partySummary.party.mobile }}
                  @if (partySummary.party.city) { &bull; {{ partySummary.party.city }} }
                  &bull; Chronological FIFO settlement (oldest bill clears first)
                </p>
              </div>
              <div class="fifo-actions">
                <button
                  type="button"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  (click)="openVoucherModal(partySummary.party.partyType === 'Supplier' ? 'PAYMENT' : 'RECEIPT')">
                  <mat-icon>payments</mat-icon>
                  <span>{{ partySummary.party.partyType === 'Supplier' ? 'Pay Supplier' : 'Receive Payment' }}</span>
                </button>
                <button
                  type="button"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  (click)="openVoucherModal('ADJUSTMENT')">
                  <mat-icon>tune</mat-icon>
                  <span>Dues Adjustment</span>
                </button>
                <button
                  type="button"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  (click)="openArrearsPassbookPreview()">
                  <mat-icon>summarize</mat-icon>
                  <span>Arrears + Current Print</span>
                </button>
              </div>
            </div>

            <div class="fifo-kpi-grid">
              <div class="fifo-kpi">
                <span>Total Billed ({{ partySummary.party.partyType === 'Supplier' ? 'PO' : 'SO' }})</span>
                <strong>&#8377; {{ (partySummary.party.partyType === 'Supplier' ? partySummary.totalPurchaseBilled : partySummary.totalSalesBilled) | number:'1.2-2' }}</strong>
              </div>
              <div class="fifo-kpi">
                <span>Total Paid / Received</span>
                <strong class="dr">&#8377; {{ partySummary.totalPaidOrReceived | number:'1.2-2' }}</strong>
              </div>
              <div class="fifo-kpi">
                <span>Discount / Adjustments</span>
                <strong class="adj">&#8377; {{ partySummary.totalAdjustments | number:'1.2-2' }}</strong>
              </div>
              <div class="fifo-kpi">
                <span>
                  @if (partySummary.party.partyType !== 'Supplier' && partySummary.netOutstanding < 0) {
                    Customer Advance (FIFO Credit)
                  } @else if (partySummary.party.partyType === 'Supplier' && partySummary.netOutstanding > 0) {
                    Supplier Advance / Extra Paid
                  } @else {
                    Net Pending Balance
                  }
                </span>
                <strong
                  [class.cr]="partySummary.party.partyType !== 'Supplier' ? partySummary.netOutstanding > 0 : partySummary.netOutstanding < 0"
                  [class.dr]="partySummary.party.partyType !== 'Supplier' ? partySummary.netOutstanding <= 0 : partySummary.netOutstanding >= 0">
                  &#8377; {{ (partySummary.netOutstanding < 0 ? -partySummary.netOutstanding : partySummary.netOutstanding) | number:'1.2-2' }}
                  {{ partySummary.netOutstanding >= 0 ? 'Dr' : 'Cr' }}
                </strong>
              </div>
            </div>

            @if (partySummary.bills.length > 0) {
              <div class="fifo-bills-title">Bill-by-Bill FIFO Allocation Queue (Oldest ➔ Newest)</div>
            <div class="table-responsive">
              <table appResizableTable class="erp-table">
                  <thead>
                    <tr>
                      <th>FIFO #</th>
                      <th>Bill Type</th>
                      <th>Invoice / PO No</th>
                      <th>Date (IST)</th>
                      <th>Qty &amp; Net Wt</th>
                      <th>Bill Total</th>
                      <th>FIFO Settled</th>
                      <th>Pending Due</th>
                      <th>FIFO Status</th>
                      <th>Print</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (b of partySummary.bills; track b.id; let idx = $index) {
                      <tr>
                        <td><strong>#{{ idx + 1 }}</strong></td>
                        <td><span class="e-pill">{{ b.billType }}</span></td>
                        <td>
                          <strong>{{ b.billNumber }}</strong>
                          @if (b.itemSummary) {
                            <div>
                              <button
                                type="button"
                                class="orn-items-trigger compact"
                                (click)="openItemsModal('Ornaments in ' + b.billType + ' Bill', b.billNumber, formatQtyWtBadge(b.totalQty, b.totalNetWeight), b.itemsTooltip, b.itemSummary)">
                                <mat-icon>format_list_numbered</mat-icon>
                                <span>{{ b.itemSummary }}</span>
                              </button>
                            </div>
                          }
                        </td>
                        <td>{{ b.billDate | localDatetime:'date' }}</td>
                        <td>{{ b.totalQty }} pcs &bull; {{ b.totalNetWeight | number:'1.3-3' }} g</td>
                        <td>&#8377; {{ b.grandTotal | number:'1.2-2' }}</td>
                        <td class="dr">&#8377; {{ b.paidAmount | number:'1.2-2' }}</td>
                        <td [class.cr]="b.balanceAmount > 0"><strong>&#8377; {{ b.balanceAmount | number:'1.2-2' }}</strong></td>
                        <td>
                          <span class="status-badge" [attr.data-status]="b.status">{{ b.status }}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            mat-icon-button
                            color="primary"
                            matTooltip="Print Bill &amp; Payment Preview"
                            (click)="openBillPrintPreview(b)">
                            <mat-icon>print</mat-icon>
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </mat-card>
        }

        <mat-card class="panel-card">
          <div class="filter-bar" [formGroup]="filterForm">
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="party-field">
              <mat-label>Filter by Customer / Supplier</mat-label>
              <mat-select formControlName="partyId" (closed)="partyFilterSearch = ''">
                <mat-option disabled class="select-search-option">
                  <app-select-search [(searchText)]="partyFilterSearch" placeholder="Search customer, supplier, mobile, code..."></app-select-search>
                </mat-option>
                <mat-option value="">All Parties</mat-option>
                @for (p of parties | filterOptions:partyFilterSearch:['fullName','mobile','partyType','partyCode','companyName']:filterForm.get('partyId')?.value; track p.id) {
                  <mat-option [value]="p.id">{{ p.fullName }} ({{ p.partyType }} &bull; Bal: &#8377;{{ (p.currentBalance < 0 ? -p.currentBalance : p.currentBalance) | number:'1.0-0' }} {{ p.currentBalance >= 0 ? 'Dr' : 'Cr' }})</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
              <mat-label>Entry Type</mat-label>
              <mat-select formControlName="entryType">
                <mat-option value="All">All Entries</mat-option>
                <mat-option value="SO_INVOICE">Sales Invoices (SO)</mat-option>
                <mat-option value="PO_BILL">Purchase Bills (PO)</mat-option>
                <mat-option value="RECEIPT">Receipts (In)</mat-option>
                <mat-option value="ADVANCE_RECEIPT">Customer Advances (FIFO)</mat-option>
                <mat-option value="PAYMENT">Payments (Out)</mat-option>
                <mat-option value="ADVANCE_PAYMENT">Supplier Extra / Advance (FIFO)</mat-option>
                <mat-option value="ADJUSTMENT">Settlement Adjustments</mat-option>
                <mat-option value="REVERSAL">Reversal Entries (REV)</mat-option>
                <mat-option value="SR_CREDIT_NOTE">Sale Returns (SR)</mat-option>
                <mat-option value="PR_DEBIT_NOTE">Purchase Returns (PR)</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
              <mat-label>Search voucher no, party or narration...</mat-label>
              <mat-icon matPrefix>search</mat-icon>
              <input matInput formControlName="search" placeholder="INV, PO, RCP, ADJ..." />
            </mat-form-field>
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="printStatement()">
              <mat-icon>print</mat-icon><span>Print Ledger</span>
            </button>
          </div>

          <div class="server-grid-shell">
            <div class="grid-resize-hint">
              <mat-icon>swap_horiz</mat-icon>
              <span>Click column headers to sort &bull; Drag header edges to resize (double-click to reset)</span>
            </div>
            <div class="table-responsive">
              <table appResizableTable matSort (matSortChange)="onSortChange($event)" class="erp-table">
                <thead>
                  <tr>
                    <th mat-sort-header="entryDate">Date (IST)</th>
                    <th mat-sort-header="partyName">Party</th>
                    <th mat-sort-header="voucherNumber">Voucher No</th>
                    <th mat-sort-header="entryType">Type</th>
                    <th mat-sort-header="debitAmount">Debit (+)</th>
                    <th mat-sort-header="creditAmount">Credit (-)</th>
                    <th mat-sort-header="runningBalance">Running Balance</th>
                    <th>Mode &amp; FIFO Narration</th>
                    <th class="col-actions">Print</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of entries; track row.id) {
                    <tr>
                      <td>{{ row.entryDate | localDatetime:'datetime' }}</td>
                      <td>
                        <strong>{{ row.partyName }}</strong>
                        <div class="sub">{{ row.partyType }} @if (row.partyMobile) { &bull; {{ row.partyMobile }} }</div>
                      </td>
                      <td>
                        <strong>{{ row.voucherNumber }}</strong>
                        @if (row.itemSummary) {
                          <div>
                            <button
                              type="button"
                              class="orn-items-trigger compact"
                              (click)="openItemsModal('Ornaments in Voucher', row.voucherNumber + ' • ' + row.partyName, row.entryType, row.itemsTooltip, row.itemSummary)">
                              <mat-icon>format_list_numbered</mat-icon>
                              <span>{{ row.itemSummary }}</span>
                            </button>
                          </div>
                        }
                      </td>
                      <td>
                        <span
                          class="e-pill"
                          [class.adv-pill]="row.entryType === 'ADVANCE_RECEIPT' || row.entryType === 'ADVANCE_PAYMENT'"
                          [class.adj-pill]="row.entryType === 'ADJUSTMENT'"
                          [class.rev-pill]="row.entryType === 'REVERSAL'">
                          {{ row.entryType }}
                        </span>
                      </td>
                      <td class="dr">{{ row.debitAmount > 0 ? ('₹ ' + (row.debitAmount | number:'1.2-2')) : '-' }}</td>
                      <td class="cr">{{ row.creditAmount > 0 ? ('₹ ' + (row.creditAmount | number:'1.2-2')) : '-' }}</td>
                      <td>
                        <strong>&#8377; {{ (row.runningBalance < 0 ? -row.runningBalance : row.runningBalance) | number:'1.2-2' }}</strong>
                        <span class="sub"> {{ row.runningBalance >= 0 ? 'Dr' : 'Cr' }}</span>
                      </td>
                      <td class="narration-cell">{{ row.paymentMode }} &bull; {{ row.narration || '-' }}</td>
                      <td>
                        <button
                          type="button"
                          mat-icon-button
                          color="primary"
                          matTooltip="Print Voucher Receipt"
                          (click)="openVoucherPrintPreview(row)">
                          <mat-icon>print</mat-icon>
                        </button>
                      </td>
                    </tr>
                  }
                  @if (!loading && entries.length === 0) {
                    <tr><td colspan="9" class="empty-cell">No ledger entries recorded for selected filter.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <mat-paginator
              [length]="totalCount"
              [pageIndex]="pageNumber - 1"
              [pageSize]="pageSize"
              [pageSizeOptions]="[10, 25, 50, 100]"
              showFirstLastButtons
              (page)="onPageChange($event)">
            </mat-paginator>
          </div>
        </mat-card>

      @if (showModal) {
        <div class="modal-backdrop" (click)="showModal = false">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>account_balance_wallet</mat-icon></div>
                <div>
                  <h2 class="dialog-title">
                    {{ voucherForm.get('voucherType')?.value === 'RECEIPT'
                      ? 'Customer Receipt & Dues Settlement'
                      : voucherForm.get('voucherType')?.value === 'ADJUSTMENT'
                        ? 'Dues Discount / Settlement Adjustment'
                        : 'Supplier Payment & Settlement' }}
                  </h2>
                  <p class="dialog-subtitle">Allocates oldest unpaid bills in FIFO order &amp; updates running ledger</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showModal = false"><mat-icon>close</mat-icon></button>
            </div>
            <form [formGroup]="voucherForm" (ngSubmit)="saveVoucher()" class="dialog-body">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ voucherForm.get('voucherType')?.value === 'RECEIPT' ? 'Select Customer' : voucherForm.get('voucherType')?.value === 'PAYMENT' ? 'Select Supplier' : 'Select Party' }}</mat-label>
                <mat-select formControlName="partyId" (closed)="modalPartySearch = ''">
                  <mat-option disabled class="select-search-option">
                    <app-select-search [(searchText)]="modalPartySearch" placeholder="Search name, mobile, code..."></app-select-search>
                  </mat-option>
                  @for (p of modalPartyList | filterOptions:modalPartySearch:['fullName','mobile','partyType','partyCode']:voucherForm.get('partyId')?.value; track p.id) {
                    <mat-option [value]="p.id">{{ p.fullName }} ({{ p.partyType }} &bull; Bal: &#8377;{{ (p.currentBalance < 0 ? -p.currentBalance : p.currentBalance) | number:'1.2-2' }} {{ p.currentBalance >= 0 ? 'Dr' : 'Cr' }})</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              @if (selectedModalParty) {
                <div class="party-due-strip">
                  <div>
                    <span>Current Balance</span>
                    <strong>
                      &#8377; {{ (selectedModalParty.currentBalance < 0 ? -selectedModalParty.currentBalance : selectedModalParty.currentBalance) | number:'1.2-2' }}
                      {{ selectedModalParty.currentBalance >= 0 ? 'Dr (Receivable)' : 'Cr (Payable)' }}
                    </strong>
                  </div>
                  @if (remainingAfterSettlement > 0 && voucherForm.get('voucherType')?.value !== 'ADJUSTMENT') {
                    <button type="button" color="primary" matButton="filled" class="action-btn mini-btn" (click)="settleRemainingAsAdjustment()">
                      <mat-icon>auto_fix_high</mat-icon>
                      <span>Adjust Remaining (&#8377; {{ remainingAfterSettlement | number:'1.0-0' }})</span>
                    </button>
                  }
                </div>
              }

              @if (voucherForm.get('voucherType')?.value !== 'ADJUSTMENT') {
                <div class="advance-toggle-row">
                  <mat-checkbox formControlName="isAdvance" color="primary">
                    {{ voucherForm.get('voucherType')?.value === 'RECEIPT'
                      ? 'Mark as Customer Advance Payment (auto-applies FIFO to future bills)'
                      : 'Mark as Supplier Extra / Advance Payment (auto-applies FIFO to future POs)' }}
                  </mat-checkbox>
                </div>
                <div class="form-grid-2">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>{{ voucherForm.get('voucherType')?.value === 'RECEIPT' ? 'Cash / Bank Paid (₹)' : 'Amount Paid (₹)' }}</mat-label>
                    <input matInput type="number" step="0.01" formControlName="amount" placeholder="e.g. 45500" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Discount / Adjustment (&#8377;)</mat-label>
                    <input matInput type="number" step="0.01" formControlName="adjustmentAmount" placeholder="e.g. 500 or 4500" />
                  </mat-form-field>
                </div>
              } @else {
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Adjustment / Waiver Amount (&#8377;)</mat-label>
                  <input matInput type="number" step="0.01" formControlName="adjustmentAmount" placeholder="e.g. 500" />
                </mat-form-field>
              }

              <!-- Live Settlement Math Preview -->
              @if (totalSettlementNow > 0) {
                <div class="settlement-preview">
                  <div>
                    <span>Paying</span>
                    <strong>&#8377; {{ Number(voucherForm.get('amount')?.value || 0) | number:'1.2-2' }}</strong>
                  </div>
                  <div>
                    <span>Adjustment</span>
                    <strong>&#8377; {{ Number(voucherForm.get('adjustmentAmount')?.value || 0) | number:'1.2-2' }}</strong>
                  </div>
                  <div>
                    <span>Total FIFO Settled</span>
                    <strong>&#8377; {{ totalSettlementNow | number:'1.2-2' }}</strong>
                  </div>
                  <div>
                    <span>New Balance</span>
                    <strong>&#8377; {{ Math.abs(projectedNewBalance) | number:'1.2-2' }} {{ projectedNewBalance >= 0 ? 'Dr' : 'Cr' }}</strong>
                  </div>
                </div>
              }

              <div class="form-grid-2">
                @if (voucherForm.get('voucherType')?.value !== 'ADJUSTMENT') {
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Payment Mode</mat-label>
                    <mat-select formControlName="paymentMode">
                      <mat-option value="Cash">Cash</mat-option>
                      <mat-option value="UPI">UPI</mat-option>
                      <mat-option value="Bank">Bank / NEFT</mat-option>
                      <mat-option value="Card">Card</mat-option>
                    </mat-select>
                  </mat-form-field>
                }
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Reference / UTR</mat-label>
                  <input matInput formControlName="transactionRef" />
                </mat-form-field>
              </div>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Narration / Adjustment Reason</mat-label>
                <input matInput formControlName="narration" placeholder="e.g. Full settlement with discount / against bill..." />
              </mat-form-field>

              @if (voucherForm.get('voucherType')?.value === 'RECEIPT' && voucherForm.get('paymentMode')?.value === 'UPI') {
                <app-ornaments-upi-qr-box
                  [upiSettings]="upiSettings"
                  [amount]="modalQrAmount"
                  [note]="'Receipt ' + (selectedModalParty?.fullName || '')"
                  [referenceNo]="selectedModalParty?.partyCode || ''"
                  [heading]="'Customer UPI Scan & Pay (NPCI Live QR)'"
                  [compact]="true"
                  [showMissingHint]="true">
                </app-ornaments-upi-qr-box>
              }

              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showModal = false">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || totalSettlementNow <= 0">
                  {{ saving ? 'Posting...' : 'Post FIFO Settlement' }}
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
    .branch-select { min-width: 260px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
    .mini-btn { height: 32px !important; font-size: 0.76rem !important; padding: 0 12px !important; }
    .single-loader-card { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 40px; background: #fff; border-radius: 12px; border: 1px solid #e2e8f0; }
    .fifo-card { padding: 18px; border-radius: 14px; border: 1px solid #bfdbfe; background: linear-gradient(180deg, #eff6ff 0%, #ffffff 42%); display: flex; flex-direction: column; gap: 14px; }
    .fifo-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; h3 { margin: 0; font-size: 1.05rem; font-weight: 800; color: #1e3a8a; } p { margin: 2px 0 0; font-size: 0.8rem; color: #475569; } }
    .fifo-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .fifo-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; @media (max-width: 900px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; } @media (max-width: 350px) { grid-template-columns: minmax(0, 1fr); } }
    .fifo-kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; min-width: 0; span { font-size: 0.74rem; color: #64748b; font-weight: 600; text-transform: uppercase; @media (max-width: 640px) { font-size: 0.65rem; } } strong { font-size: 1.12rem; font-weight: 800; color: #0f172a; word-break: break-word; @media (max-width: 640px) { font-size: 0.98rem; } } @media (max-width: 640px) { padding: 10px 11px; } }
    .fifo-bills-title { font-size: 0.85rem; font-weight: 700; color: #1e3a8a; }
    .status-badge { padding: 3px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .status-badge[data-status="Settled"] { background: #dcfce7; color: #15803d; }
    .status-badge[data-status="Partial"] { background: #fef3c7; color: #b45309; }
    .status-badge[data-status="Unpaid"] { background: #fee2e2; color: #b91c1c; }
    .panel-card { padding: 18px; border-radius: 14px; border: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 14px; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    .party-field { min-width: 260px; flex: 1; @media (max-width: 640px) { min-width: 100%; } }
    .compact-field { min-width: 190px; @media (max-width: 640px) { width: 100%; } }
    .search-field { min-width: 220px; flex: 1; @media (max-width: 640px) { min-width: 100%; } }
    .table-responsive { width: 100%; overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
    .erp-table {
      width: 100%; min-width: 820px; border-collapse: collapse;
      th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.84rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
    }
    .narration-cell { white-space: normal !important; min-width: 240px; }
    .sub { font-size: 0.74rem; color: #64748b; }
    .dr { color: #059669; font-weight: 700; }
    .cr { color: #dc2626; font-weight: 700; }
    .adj { color: #2563eb; font-weight: 700; }
    .e-pill { background: #eff6ff; color: #1e40af; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 0.72rem; }
    .adv-pill { background: #dcfce7; color: #15803d; }
    .adj-pill { background: #fef3c7; color: #b45309; }
    .rev-pill { background: #fee2e2; color: #b91c1c; }
    .advance-toggle-row { padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 0.82rem; }
    .empty-cell { padding: 28px; text-align: center; color: #64748b; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.52); z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { width: 100%; max-width: 600px; max-height: 92vh; display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 24px 48px rgba(15,23,42,0.25); }
    .dialog-header { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box { width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); }
    .dialog-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; }
    .dialog-body { padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; }
    .party-due-strip { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; > div > span { display: block; font-size: 0.72rem; color: #92400e; font-weight: 600; } > div > strong { font-size: 0.94rem; color: #b45309; font-weight: 800; } }
    .settlement-preview { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 10px 12px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; @media (max-width: 560px) { grid-template-columns: repeat(2, minmax(0, 1fr)); } span { display: block; font-size: 0.7rem; color: #3b82f6; font-weight: 600; text-transform: uppercase; } strong { font-size: 0.88rem; color: #1e3a8a; font-weight: 800; } }
    .form-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; @media (max-width: 600px) { grid-template-columns: minmax(0, 1fr); } }
    .dialog-footer { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; }
  `]
})
export class OrnamentsLedgerComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private route = inject(ActivatedRoute);
  private secureRoute = inject(SecureRouteStateService);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  readonly Number = Number;
  readonly Math = Math;

  branches: BranchDto[] = [];
  parties: OrnamentPartyDto[] = [];
  entries: OrnamentPartyLedgerEntryDto[] = [];
  partySummary: OrnamentPartyStatementSummaryDto | null = null;
  upiSettings: OrnamentUpiSettingsDto | null = null;

  branchSearch = '';
  partyFilterSearch = '';
  modalPartySearch = '';

  totalCount = 0;
  pageNumber = 1;
  pageSize = 25;
  sortBy = 'entryDate';
  sortDescending = true;

  loading = true;
  saving = false;
  showModal = false;
  private pendingAction: 'RECEIPT' | 'PAYMENT' | null = null;

  filterForm: FormGroup;
  voucherForm: FormGroup;

  constructor() {
    const decoded = this.secureRoute.readParamMap<{ partyId?: string; action?: string }>(
      this.route.snapshot.queryParamMap,
      this.route,
      ['partyId', 'action']
    );
    const prePartyId = decoded?.partyId || '';
    const rawAction = (decoded?.action || '').toUpperCase();
    if (rawAction === 'RECEIPT' || rawAction === 'PAYMENT') {
      this.pendingAction = rawAction;
    }
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      partyId: [prePartyId],
      entryType: ['All'],
      search: ['']
    });
    this.voucherForm = this.fb.group({
      voucherType: ['RECEIPT'],
      partyId: ['', Validators.required],
      isAdvance: [false],
      amount: [0, [Validators.min(0)]],
      adjustmentAmount: [0, [Validators.min(0)]],
      paymentMode: ['Cash'],
      transactionRef: [''],
      narration: ['']
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  private get branchId(): string | null { return this.filterForm.get('branchId')?.value || null; }

  get selectedFilterParty(): OrnamentPartyDto | null {
    const id = this.filterForm.get('partyId')?.value;
    if (!id) return null;
    const summaryParty = this.partySummary?.party ?? null;
    return this.parties.find(p => p.id === id) || (summaryParty && summaryParty.id === id ? summaryParty : null);
  }

  get showCustomerReceiptHeaderBtn(): boolean {
    const p = this.selectedFilterParty;
    return !p || p.partyType === 'Customer' || p.partyType === 'Both';
  }

  get showSupplierPaymentHeaderBtn(): boolean {
    const p = this.selectedFilterParty;
    return !p || p.partyType === 'Supplier' || p.partyType === 'Both';
  }

  get modalPartyList(): OrnamentPartyDto[] {
    const vType = this.voucherForm.get('voucherType')?.value;
    if (vType === 'RECEIPT') {
      return this.parties.filter(p => p.partyType === 'Customer' || p.partyType === 'Both');
    }
    if (vType === 'PAYMENT') {
      return this.parties.filter(p => p.partyType === 'Supplier' || p.partyType === 'Both');
    }
    return this.parties;
  }

  get selectedModalParty(): OrnamentPartyDto | null {
    const id = this.voucherForm.get('partyId')?.value;
    return this.parties.find(p => p.id === id) || null;
  }

  get totalSettlementNow(): number {
    const paid = Math.max(0, Number(this.voucherForm.get('amount')?.value || 0));
    const adj = Math.max(0, Number(this.voucherForm.get('adjustmentAmount')?.value || 0));
    return Number((paid + adj).toFixed(2));
  }

  get projectedNewBalance(): number {
    const bal = Number(this.selectedModalParty?.currentBalance || 0);
    const vType = this.voucherForm.get('voucherType')?.value;
    const isCustomer = vType === 'RECEIPT' || (vType === 'ADJUSTMENT' && (this.selectedModalParty?.partyType === 'Customer' || bal >= 0));
    return Number((isCustomer ? bal - this.totalSettlementNow : bal + this.totalSettlementNow).toFixed(2));
  }

  get remainingAfterSettlement(): number {
    const p = this.selectedModalParty;
    if (!p) return 0;
    const vType = this.voucherForm.get('voucherType')?.value;
    const absDue = vType === 'RECEIPT' ? Math.max(0, p.currentBalance) : Math.max(0, -p.currentBalance);
    const paid = Math.max(0, Number(this.voucherForm.get('amount')?.value || 0));
    return paid > 0 && absDue > paid ? Number((absDue - paid).toFixed(2)) : 0;
  }

  get modalQrAmount(): number {
    const paid = Math.max(0, Number(this.voucherForm.get('amount')?.value || 0));
    if (paid > 0) return paid;
    return Math.max(0, Number(this.selectedModalParty?.currentBalance || 0));
  }

  ngOnInit(): void {
    this.branchService.getBranches().subscribe({ next: b => { this.branches = b || []; }, error: () => {} });
    this.filterForm.valueChanges
      .pipe(debounceTime(280), takeUntil(this.destroy$))
      .subscribe(() => {
        this.pageNumber = 1;
        this.loadData();
      });
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'entryDate';
    this.sortDescending = sort.direction === '' ? true : sort.direction === 'desc';
    this.pageNumber = 1;
    this.loadData();
  }

  onPageChange(event: PageEvent): void {
    this.pageNumber = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    const f = this.filterForm.getRawValue();
    this.ornService.getUpiSettings(this.branchId).subscribe({ next: u => { this.upiSettings = u; this.cdr.markForCheck(); }, error: () => {} });
    this.ornService.getParties({ branchId: this.branchId }).subscribe({
      next: p => {
        this.parties = p || [];
        if (this.pendingAction) {
          const act = this.pendingAction;
          this.pendingAction = null;
          this.openVoucherModal(act);
        }
        this.cdr.markForCheck();
      },
      error: () => {}
    });

    if (f.partyId) {
      this.ornService.getPartySummary(f.partyId, this.branchId).subscribe({
        next: summary => { this.partySummary = summary; this.cdr.markForCheck(); },
        error: () => { this.partySummary = null; }
      });
    } else {
      this.partySummary = null;
    }

    this.ornService.getLedgerEntriesPaged({
      branchId: this.branchId,
      partyId: f.partyId || null,
      entryType: f.entryType,
      search: f.search || null,
      sortBy: this.sortBy,
      sortDescending: this.sortDescending,
      pageNumber: this.pageNumber,
      pageSize: this.pageSize
    }).subscribe({
      next: res => {
        this.entries = res?.items || [];
        this.totalCount = res?.totalCount ?? this.entries.length;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  openVoucherModal(vType: 'RECEIPT' | 'PAYMENT' | 'ADJUSTMENT'): void {
    this.voucherForm.patchValue({ voucherType: vType }, { emitEvent: false });
    const allowed = this.modalPartyList;
    const filteredPartyId = this.filterForm.get('partyId')?.value;
    const selectedPartyId = allowed.some(p => p.id === filteredPartyId)
      ? filteredPartyId
      : (allowed[0]?.id || '');
    this.voucherForm.reset({
      voucherType: vType,
      partyId: selectedPartyId,
      isAdvance: false,
      amount: null,
      adjustmentAmount: 0,
      paymentMode: 'Cash',
      transactionRef: '',
      narration: ''
    });
    this.modalPartySearch = '';
    this.showModal = true;
  }

  settleRemainingAsAdjustment(): void {
    if (this.remainingAfterSettlement <= 0) return;
    this.voucherForm.patchValue({ adjustmentAmount: this.remainingAfterSettlement });
  }

  saveVoucher(): void {
    if (this.voucherForm.invalid || this.totalSettlementNow <= 0) {
      this.confirmDialog.alert('Validation', 'Please select Party and enter a valid payment or adjustment amount.', 'warning');
      return;
    }
    this.saving = true;
    const v = this.voucherForm.getRawValue();
    const resolvedType = v.voucherType === 'ADJUSTMENT'
      ? 'ADJUSTMENT'
      : v.isAdvance
        ? (v.voucherType === 'RECEIPT' ? 'ADVANCE_RECEIPT' : 'ADVANCE_PAYMENT')
        : v.voucherType;
    this.ornService.recordVoucher({
      ...v,
      voucherType: resolvedType,
      amount: Number(v.amount || 0),
      adjustmentAmount: Number(v.adjustmentAmount || 0),
      branchId: this.branchId
    }).subscribe({
      next: res => {
        this.saving = false;
        this.showModal = false;
        const absBal = Math.abs(res.runningBalance);
        const side = res.runningBalance >= 0 ? 'Dr' : 'Cr';
        this.confirmDialog.alert('FIFO Settlement Posted', `${res.voucherNumber} posted. Updated Balance: ₹${absBal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${side}.`, 'success');
        if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
        this.loadData();
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Voucher failed.', 'danger');
      }
    });
  }

  openArrearsPassbookPreview(): void {
    this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
      width: 'min(940px, 96vw)',
      maxWidth: '96vw',
      data: {
        mode: 'PASSBOOK',
        branchId: this.branchId,
        summary: this.partySummary,
        allEntries: this.entries
      }
    });
  }

  openBillPrintPreview(bill: OrnamentPartyBillStatusDto): void {
    const req$: Observable<any> = bill.billType === 'PO'
      ? this.ornService.getPurchaseOrderById(bill.id)
      : this.ornService.getSalesOrderById(bill.id);

    req$.subscribe({
      next: (doc: any) => {
        this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
          width: 'min(900px, 96vw)',
          maxWidth: '96vw',
          data: {
            mode: 'BILL',
            branchId: this.branchId,
            summary: this.partySummary,
            bill,
            salesOrder: bill.billType === 'SO' ? doc : null,
            purchaseOrder: bill.billType === 'PO' ? doc : null,
            allEntries: this.entries
          }
        });
      },
      error: (err: any) => {
        this.confirmDialog.alert('Preview Error', err?.error?.message || 'Unable to load bill details for print preview.', 'danger');
      }
    });
  }

  openVoucherPrintPreview(voucher: OrnamentPartyLedgerEntryDto): void {
    this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
      width: 'min(760px, 96vw)',
      maxWidth: '96vw',
      data: {
        mode: 'VOUCHER',
        branchId: this.branchId,
        summary: this.partySummary,
        voucher
      }
    });
  }

  printStatement(): void {
    this.openArrearsPassbookPreview();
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
}
