import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, debounceTime, takeUntil } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import {
  OrnamentsService,
  OrnamentPartyDto,
  OrnamentPaymentHistoryRowDto,
  OrnamentUpiSettingsDto
} from '../../core/services/ornaments.service';
import { OrnamentsLedgerPrintDialogComponent } from './ornaments-ledger-print-dialog.component';
import { OrnamentsUpiQrBoxComponent } from './ornaments-upi-qr-box.component';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { SelectSearchComponent } from '../../shared/components/select-search.component';
import { FilterOptionsPipe } from '../../shared/pipes/filter-options.pipe';

@Component({
  selector: 'app-ornaments-payments',
  standalone: true,
  imports: [
    CommonModule, RouterModule, ReactiveFormsModule, MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatCheckboxModule, MatProgressSpinnerModule,
    MatDialogModule, MatMenuModule, MatTooltipModule, MatSortModule, MatPaginatorModule,
    LocalDatetimePipe, OrnamentsUpiQrBoxComponent, ResizableTableDirective, SelectSearchComponent, FilterOptionsPipe
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box"><mat-icon>history</mat-icon></div>
          <div>
            <h2 class="page-title">Payment History, Advances &amp; Voucher Reversals</h2>
            <p class="page-subtitle">Reverse mistaken customer/supplier payments, track advance FIFO credits &amp; recalculate bills cleanly</p>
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
              <mat-icon>south_west</mat-icon><span>Customer Receipt / Advance</span>
            </button>
          }
          @if (showSupplierPaymentHeaderBtn) {
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openVoucherModal('PAYMENT')">
              <mat-icon>north_east</mat-icon><span>Supplier Payment / Advance</span>
            </button>
          }
          <a routerLink="/ornaments/ledger" color="primary" matButton="filled" class="action-btn">
            <mat-icon>account_balance_wallet</mat-icon><span>Open Party Ledger</span>
          </a>
        </div>
      </div>

      <!-- KPI Summary Cards -->
      <div class="kpi-grid">
        <mat-card class="kpi-card">
          <div class="kpi-label">Customer Receipts &amp; Advances (In)</div>
          <div class="kpi-value dr">&#8377; {{ totalCustomerIn | number:'1.2-2' }}</div>
          <div class="kpi-sub">{{ customerInCount }} active voucher(s)</div>
        </mat-card>
        <mat-card class="kpi-card">
          <div class="kpi-label">Supplier Payments &amp; Extra Paid (Out)</div>
          <div class="kpi-value adj">&#8377; {{ totalSupplierOut | number:'1.2-2' }}</div>
          <div class="kpi-sub">{{ supplierOutCount }} active voucher(s)</div>
        </mat-card>
        <mat-card class="kpi-card">
          <div class="kpi-label">Discount / Dues Adjustments</div>
          <div class="kpi-value warn">&#8377; {{ totalAdjustments | number:'1.2-2' }}</div>
          <div class="kpi-sub">Active settlement adjustments</div>
        </mat-card>
        <mat-card class="kpi-card">
          <div class="kpi-label">Reversed Vouchers (Audit)</div>
          <div class="kpi-value cr">{{ reversedCount }} Reversed</div>
          <div class="kpi-sub">Original bills restored via FIFO</div>
        </mat-card>
      </div>

      <mat-card class="panel-card">
        <div class="filter-bar" [formGroup]="filterForm">
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
            <mat-label>Party Role</mat-label>
            <mat-select formControlName="partyType">
              <mat-option value="All">All Parties</mat-option>
              <mat-option value="Customer">Customers Only</mat-option>
              <mat-option value="Supplier">Suppliers Only</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="party-field">
            <mat-label>Filter by Customer / Supplier</mat-label>
            <mat-select formControlName="partyId" (closed)="partyFilterSearch = ''">
              <mat-option disabled class="select-search-option">
                <app-select-search [(searchText)]="partyFilterSearch" placeholder="Search customer, supplier, mobile..."></app-select-search>
              </mat-option>
              <mat-option value="">All Parties</mat-option>
              @for (p of filteredPartyDropdown | filterOptions:partyFilterSearch:['fullName','mobile','partyType','partyCode']:filterForm.get('partyId')?.value; track p.id) {
                <mat-option [value]="p.id">{{ p.fullName }} ({{ p.partyType }} &bull; Bal: &#8377;{{ Math.abs(p.currentBalance) | number:'1.0-0' }} {{ p.currentBalance >= 0 ? 'Dr' : 'Cr' }})</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
            <mat-label>Voucher Type</mat-label>
            <mat-select formControlName="entryType">
              <mat-option value="All">All Payment Vouchers</mat-option>
              <mat-option value="RECEIPT">Customer Receipts</mat-option>
              <mat-option value="ADVANCE_RECEIPT">Customer Advances (FIFO)</mat-option>
              <mat-option value="PAYMENT">Supplier Payments</mat-option>
              <mat-option value="ADVANCE_PAYMENT">Supplier Extra / Advance (FIFO)</mat-option>
              <mat-option value="ADJUSTMENT">Dues Adjustments</mat-option>
              <mat-option value="REVERSAL">Reversal Entries (REV)</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
            <mat-label>Search voucher no, party or UTR...</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="search" placeholder="RCP, PAY, ADV, REV, name..." />
          </mat-form-field>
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
                  <th mat-sort-header="debitAmount">Paid / Debit (+)</th>
                  <th mat-sort-header="creditAmount">Received / Credit (-)</th>
                  <th mat-sort-header="runningBalance">Running Balance</th>
                  <th>Mode &amp; Narration</th>
                  <th>Status</th>
                  <th class="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows; track row.id) {
                  <tr [class.reversed-row]="row.isReversed || row.entryType === 'REVERSAL'">
                    <td>{{ row.entryDate | localDatetime:'datetime' }}</td>
                    <td>
                      <strong>{{ row.partyName }}</strong>
                      <div class="sub">{{ row.partyType }} @if (row.partyMobile) { &bull; {{ row.partyMobile }} }</div>
                    </td>
                    <td><strong>{{ row.voucherNumber }}</strong></td>
                    <td>
                      <span
                        class="e-pill"
                        [class.adv-pill]="row.entryType === 'ADVANCE_RECEIPT' || row.entryType === 'ADVANCE_PAYMENT'"
                        [class.adj-pill]="row.entryType === 'ADJUSTMENT'"
                        [class.rev-pill]="row.entryType === 'REVERSAL'">
                        {{ formatEntryType(row.entryType) }}
                      </span>
                    </td>
                    <td class="dr">{{ row.debitAmount > 0 ? ('₹ ' + (row.debitAmount | number:'1.2-2')) : '-' }}</td>
                    <td class="cr">{{ row.creditAmount > 0 ? ('₹ ' + (row.creditAmount | number:'1.2-2')) : '-' }}</td>
                    <td>
                      <strong>&#8377; {{ Math.abs(row.runningBalance) | number:'1.2-2' }}</strong>
                      <span class="sub"> {{ row.runningBalance >= 0 ? 'Dr' : 'Cr' }}</span>
                    </td>
                    <td class="narration-cell">
                      {{ row.paymentMode }}
                      @if (row.transactionRef) { &bull; Ref: {{ row.transactionRef }} }
                      @if (row.narration) { &bull; {{ row.narration }} }
                    </td>
                    <td>
                      @if (row.entryType === 'REVERSAL') {
                        <span class="status-badge" data-status="Reversal">Audit Reversal</span>
                      } @else if (row.isReversed) {
                        <span class="status-badge" data-status="Reversed">Reversed ({{ row.reversedByVoucher }})</span>
                      } @else {
                        <span class="status-badge" data-status="Active">Active</span>
                      }
                    </td>
                    <td>
                      <div class="row-actions">
                        <button type="button" mat-icon-button [matMenuTriggerFor]="payMenu" matTooltip="Actions" aria-label="Payment Actions">
                          <mat-icon>more_vert</mat-icon>
                        </button>
                        <mat-menu #payMenu="matMenu">
                          <button type="button" mat-menu-item (click)="openVoucherPrintPreview(row)">
                            <mat-icon color="primary">print</mat-icon>
                            <span>Print Receipt</span>
                          </button>
                          @if (row.canReverse) {
                            <button type="button" mat-menu-item (click)="openReverseModal(row)">
                              <mat-icon color="warn">undo</mat-icon>
                              <span>Reverse Payment</span>
                            </button>
                          }
                        </mat-menu>
                      </div>
                    </td>
                  </tr>
                }
                @if (!loading && rows.length === 0) {
                  <tr><td colspan="10" class="empty-cell">No payment vouchers match the selected filters.</td></tr>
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

      <!-- Record Receipt / Payment / Advance Modal -->
      @if (showVoucherModal) {
        <div class="modal-backdrop" (click)="showVoucherModal = false">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>account_balance_wallet</mat-icon></div>
                <div>
                  <h2 class="dialog-title">
                    {{ isCustomerMode ? 'Customer Receipt / Advance (FIFO)' : 'Supplier Payment / Extra Advance (FIFO)' }}
                  </h2>
                  <p class="dialog-subtitle">Allocates oldest unpaid bills FIFO &amp; stores any excess as Advance Balance</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="showVoucherModal = false"><mat-icon>close</mat-icon></button>
            </div>

            <form [formGroup]="voucherForm" (ngSubmit)="saveVoucher()" class="dialog-body">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Select {{ isCustomerMode ? 'Customer' : 'Supplier' }}</mat-label>
                <mat-select formControlName="partyId" (closed)="modalPartySearch = ''">
                  <mat-option disabled class="select-search-option">
                    <app-select-search [(searchText)]="modalPartySearch" placeholder="Search name, mobile or code..."></app-select-search>
                  </mat-option>
                  @for (p of modalPartyList | filterOptions:modalPartySearch:['fullName','mobile','partyType','partyCode']:voucherForm.get('partyId')?.value; track p.id) {
                    <mat-option [value]="p.id">
                      {{ p.fullName }} ({{ p.partyType }} &bull; Bal: &#8377;{{ Math.abs(p.currentBalance) | number:'1.2-2' }} {{ p.currentBalance >= 0 ? 'Dr' : 'Cr' }})
                    </mat-option>
                  }
                </mat-select>
              </mat-form-field>

              @if (selectedModalParty) {
                <div class="party-due-strip">
                  <div>
                    <span>Current Balance</span>
                    <strong>
                      &#8377; {{ Math.abs(selectedModalParty.currentBalance) | number:'1.2-2' }}
                      {{ balanceDirectionLabel(selectedModalParty) }}
                    </strong>
                  </div>
                  @if (remainingAfterSettlement > 0) {
                    <button type="button" color="primary" matButton="filled" class="action-btn mini-btn" (click)="settleRemainingAsAdjustment()">
                      <mat-icon>auto_fix_high</mat-icon>
                      <span>Adjust Remaining (&#8377; {{ remainingAfterSettlement | number:'1.0-0' }})</span>
                    </button>
                  }
                </div>
              }

              <div class="advance-toggle-row">
                <mat-checkbox formControlName="isAdvance" color="primary">
                  {{ isCustomerMode
                    ? 'Record as Customer Advance Payment (auto-adjusts future Sales Invoices in FIFO order)'
                    : 'Record as Supplier Extra / Advance Payment (auto-adjusts future Purchase Bills in FIFO order)' }}
                </mat-checkbox>
              </div>

              <div class="form-grid-2">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ isCustomerMode ? 'Cash / Bank Received (₹)' : 'Cash / Bank Paid (₹)' }}</mat-label>
                  <input matInput type="number" step="0.01" formControlName="amount" placeholder="e.g. 50000" />
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Discount / Adjustment (&#8377;)</mat-label>
                  <input matInput type="number" step="0.01" formControlName="adjustmentAmount" placeholder="e.g. 500" />
                </mat-form-field>
              </div>

              @if (totalSettlementNow > 0) {
                <div class="settlement-preview">
                  <div>
                    <span>Amount</span>
                    <strong>&#8377; {{ Number(voucherForm.get('amount')?.value || 0) | number:'1.2-2' }}</strong>
                  </div>
                  <div>
                    <span>Adjustment</span>
                    <strong>&#8377; {{ Number(voucherForm.get('adjustmentAmount')?.value || 0) | number:'1.2-2' }}</strong>
                  </div>
                  <div>
                    <span>Total FIFO Impact</span>
                    <strong>&#8377; {{ totalSettlementNow | number:'1.2-2' }}</strong>
                  </div>
                  <div>
                    <span>New Balance</span>
                    <strong>&#8377; {{ Math.abs(projectedNewBalance) | number:'1.2-2' }} {{ projectedNewBalance >= 0 ? 'Dr' : 'Cr' }}</strong>
                  </div>
                </div>
              }

              <div class="form-grid-2">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Payment Mode</mat-label>
                  <mat-select formControlName="paymentMode">
                    <mat-option value="Cash">Cash</mat-option>
                    <mat-option value="UPI">UPI</mat-option>
                    <mat-option value="Bank">Bank / NEFT</mat-option>
                    <mat-option value="Card">Card</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Reference / UTR</mat-label>
                  <input matInput formControlName="transactionRef" />
                </mat-form-field>
              </div>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Narration / Note</mat-label>
                <input matInput formControlName="narration" placeholder="e.g. Booking advance or extra payment to karigar/supplier..." />
              </mat-form-field>

              @if (isCustomerMode && voucherForm.get('paymentMode')?.value === 'UPI') {
                <app-ornaments-upi-qr-box
                  [upiSettings]="upiSettings"
                  [amount]="modalQrAmount"
                  [note]="'Payment ' + (selectedModalParty?.fullName || '')"
                  [referenceNo]="selectedModalParty?.partyCode || ''"
                  [heading]="'Customer UPI Scan & Pay (NPCI Live QR)'"
                  [compact]="true"
                  [showMissingHint]="true">
                </app-ornaments-upi-qr-box>
              }

              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="showVoucherModal = false">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || totalSettlementNow <= 0">
                  {{ saving ? 'Posting...' : 'Post FIFO Voucher' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Reverse Mistaken Payment Confirmation Modal -->
      @if (reverseTarget) {
        <div class="modal-backdrop" (click)="reverseTarget = null">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>undo</mat-icon></div>
                <div>
                  <h2 class="dialog-title">Reverse Payment Voucher &bull; {{ reverseTarget.voucherNumber }}</h2>
                  <p class="dialog-subtitle">{{ reverseTarget.partyName }} ({{ reverseTarget.partyType }}) &bull; Audit-safe FIFO rollback</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="reverseTarget = null"><mat-icon>close</mat-icon></button>
            </div>

            <form [formGroup]="reverseForm" (ngSubmit)="confirmReverse()" class="dialog-body">
              <div class="reverse-info-box">
                <div><strong>Original Voucher:</strong> {{ reverseTarget.voucherNumber }} ({{ formatEntryType(reverseTarget.entryType) }})</div>
                <div><strong>Voucher Amount:</strong> &#8377; {{ Math.max(reverseTarget.debitAmount, reverseTarget.creditAmount) | number:'1.2-2' }} ({{ reverseTarget.paymentMode }})</div>
                <div class="hint">
                  Reversing posts a <strong>REV</strong> counter-entry and deterministically recalculates Running Balance and every SO/PO bill's FIFO Paid &amp; Pending Balance back to pre-payment state.
                </div>
              </div>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Reversal Reason *</mat-label>
                <input matInput formControlName="reason" placeholder="e.g. Wrong amount entered / bounced cheque / duplicate entry" />
              </mat-form-field>

              <div class="dialog-footer">
                <button type="button" color="primary" matButton="filled" class="action-btn" (click)="reverseTarget = null">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="reversing || reverseForm.invalid">
                  {{ reversing ? 'Reversing...' : 'Confirm Reversal & Recalculate FIFO' }}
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
    .header-icon-box { width: 46px; height: 46px; border-radius: 12px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .page-title { margin: 0; font-size: 1.32rem; font-weight: 800; color: #1e3a8a; }
    .page-subtitle { margin: 2px 0 0; font-size: 0.84rem; color: #64748b; }
    .header-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .branch-select { min-width: 295px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
    .mini-btn { height: 34px; font-size: 0.78rem !important; }
    .reverse-btn { height: 32px; font-size: 0.76rem !important; padding: 0 12px !important; }
    .single-loader-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 36px; display: flex; align-items: center; justify-content: center; gap: 14px; color: #475569; font-weight: 600; }
    .kpi-grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px;
      @media (max-width: 1024px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      @media (max-width: 350px) { grid-template-columns: minmax(0, 1fr); }
    }
    .kpi-card {
      border-radius: 14px !important; border: 1px solid #e2e8f0 !important; padding: 16px 18px !important; background: #fff; min-width: 0;
      @media (max-width: 640px) { padding: 11px 12px !important; }
    }
    .kpi-label { font-size: 0.76rem; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.03em; @media (max-width: 640px) { font-size: 0.65rem; } }
    .kpi-value { font-size: 1.45rem; font-weight: 800; margin: 6px 0 4px; word-break: break-word; @media (max-width: 640px) { font-size: 1.12rem; margin: 4px 0 2px; } }
    .kpi-sub { font-size: 0.78rem; color: #64748b; @media (max-width: 640px) { font-size: 0.68rem; } }
    .panel-card { border-radius: 14px !important; border: 1px solid #e2e8f0 !important; padding: 18px !important; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
    .party-field { min-width: 260px; flex: 1; @media (max-width: 640px) { min-width: 100%; } }
    .compact-field { min-width: 200px; @media (max-width: 640px) { width: 100%; } }
    .search-field { flex: 1; min-width: 220px; @media (max-width: 640px) { min-width: 100%; } }
    .table-responsive { overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 10px; }
    .erp-table {
      width: 100%; border-collapse: collapse; min-width: 1050px;
      th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 0.84rem; white-space: nowrap; }
      th { background: #f8fafc; color: #1e3a8a; font-weight: 700; }
      tbody tr { transition: background-color 0.16s ease; &:hover { background: #eff6ff; } }
      tbody tr.reversed-row { background: #f8fafc; opacity: 0.78; }
    }
    .narration-cell { white-space: normal !important; min-width: 240px; }
    .sub { font-size: 0.74rem; color: #64748b; }
    .dr { color: #059669; font-weight: 700; }
    .cr { color: #dc2626; font-weight: 700; }
    .adj { color: #2563eb; font-weight: 700; }
    .warn { color: #d97706; font-weight: 700; }
    .e-pill { background: #eff6ff; color: #1e40af; padding: 2px 9px; border-radius: 999px; font-weight: 700; font-size: 0.72rem; }
    .adv-pill { background: #dcfce7; color: #15803d; }
    .adj-pill { background: #fef3c7; color: #b45309; }
    .rev-pill { background: #fee2e2; color: #b91c1c; }
    .status-badge { padding: 3px 9px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .status-badge[data-status="Active"] { background: #dcfce7; color: #15803d; }
    .status-badge[data-status="Reversed"] { background: #fee2e2; color: #b91c1c; }
    .status-badge[data-status="Reversal"] { background: #f1f5f9; color: #475569; }
    .row-actions { display: inline-flex; align-items: center; gap: 6px; }
    .empty-cell { padding: 28px; text-align: center; color: #64748b; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.52); z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { width: 100%; max-width: 610px; max-height: 92vh; display: flex; flex-direction: column; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 24px 48px rgba(15,23,42,0.25); }
    .dialog-header { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border-bottom: 1px solid #bfdbfe; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
    .dialog-header-left { display: flex; align-items: center; gap: 12px; }
    .dialog-icon-box { width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); flex-shrink: 0; }
    .dialog-title { margin: 0; font-size: 1.06rem; font-weight: 700; color: #1e3a8a; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .dialog-close-btn { color: #64748b !important; }
    .dialog-body { padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; }
    .party-due-strip { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; > div > span { display: block; font-size: 0.72rem; color: #92400e; font-weight: 600; } > div > strong { font-size: 0.94rem; color: #b45309; font-weight: 800; } }
    .advance-toggle-row { padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 0.82rem; }
    .settlement-preview { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; padding: 10px 12px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; @media (max-width: 560px) { grid-template-columns: repeat(2, minmax(0, 1fr)); } span { display: block; font-size: 0.7rem; color: #3b82f6; font-weight: 600; text-transform: uppercase; } strong { font-size: 0.88rem; color: #1e3a8a; font-weight: 800; } }
    .reverse-info-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 12px 14px; font-size: 0.85rem; color: #1e3a8a; display: flex; flex-direction: column; gap: 4px; .hint { margin-top: 4px; font-size: 0.78rem; color: #1d4ed8; } }
    .form-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; @media (max-width: 600px) { grid-template-columns: minmax(0, 1fr); } }
    .dialog-footer { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; flex-wrap: wrap; }
  `]
})
export class OrnamentsPaymentsComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private ornService = inject(OrnamentsService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  readonly Number = Number;
  readonly Math = Math;

  branches: BranchDto[] = [];
  parties: OrnamentPartyDto[] = [];
  rows: OrnamentPaymentHistoryRowDto[] = [];
  upiSettings: OrnamentUpiSettingsDto | null = null;

  branchSearch = '';
  partyFilterSearch = '';
  modalPartySearch = '';

  totalCount = 0;
  pageNumber = 1;
  pageSize = 25;
  sortBy = 'entryDate';
  sortDescending = true;

  totalCustomerIn = 0;
  customerInCount = 0;
  totalSupplierOut = 0;
  supplierOutCount = 0;
  totalAdjustments = 0;
  reversedCount = 0;

  loading = true;
  saving = false;
  reversing = false;
  showVoucherModal = false;
  modalMode: 'RECEIPT' | 'PAYMENT' = 'RECEIPT';
  reverseTarget: OrnamentPaymentHistoryRowDto | null = null;

  filterForm: FormGroup;
  voucherForm: FormGroup;
  reverseForm: FormGroup;

  constructor() {
    this.filterForm = this.fb.group({
      branchId: [this.authService.selectedBranchId() || ''],
      partyType: ['All'],
      partyId: [''],
      entryType: ['All'],
      search: ['']
    });
    this.voucherForm = this.fb.group({
      partyId: ['', Validators.required],
      isAdvance: [false],
      amount: [null, [Validators.min(0)]],
      adjustmentAmount: [0, [Validators.min(0)]],
      paymentMode: ['Cash'],
      transactionRef: [''],
      narration: ['']
    });
    this.reverseForm = this.fb.group({
      reason: ['', [Validators.required, Validators.minLength(3)]]
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.filterForm.get('branchId')?.value !== globalBranch) {
        this.filterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  private get branchId(): string | null { return this.filterForm.get('branchId')?.value || null; }

  get isCustomerMode(): boolean { return this.modalMode === 'RECEIPT'; }

  get filteredPartyDropdown(): OrnamentPartyDto[] {
    const pt = this.filterForm.get('partyType')?.value;
    if (!pt || pt === 'All') return this.parties;
    return this.parties.filter(p => p.partyType === pt);
  }

  get showCustomerReceiptHeaderBtn(): boolean {
    const partyId = this.filterForm.get('partyId')?.value;
    if (partyId) {
      const p = this.parties.find(x => x.id === partyId);
      if (p) return p.partyType === 'Customer' || p.partyType === 'Both';
    }
    return this.filterForm.get('partyType')?.value !== 'Supplier';
  }

  get showSupplierPaymentHeaderBtn(): boolean {
    const partyId = this.filterForm.get('partyId')?.value;
    if (partyId) {
      const p = this.parties.find(x => x.id === partyId);
      if (p) return p.partyType === 'Supplier' || p.partyType === 'Both';
    }
    return this.filterForm.get('partyType')?.value !== 'Customer';
  }

  get modalPartyList(): OrnamentPartyDto[] {
    const target = this.isCustomerMode ? 'Customer' : 'Supplier';
    return this.parties.filter(p => p.partyType === target || p.partyType === 'Both');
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
    return Number((this.isCustomerMode ? bal - this.totalSettlementNow : bal + this.totalSettlementNow).toFixed(2));
  }

  get remainingAfterSettlement(): number {
    const p = this.selectedModalParty;
    if (!p) return 0;
    const absDue = this.isCustomerMode ? Math.max(0, p.currentBalance) : Math.max(0, -p.currentBalance);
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
    this.ornService.getUpiSettings(this.branchId).subscribe({
      next: u => { this.upiSettings = u; this.cdr.markForCheck(); },
      error: () => {}
    });
    this.ornService.getParties({ branchId: this.branchId }).subscribe({
      next: p => { this.parties = p || []; this.cdr.markForCheck(); },
      error: () => {}
    });

    this.ornService.getPaymentHistoryPaged({
      branchId: this.branchId,
      partyType: f.partyType,
      partyId: f.partyId || null,
      entryType: f.entryType,
      search: f.search || null,
      sortBy: this.sortBy,
      sortDescending: this.sortDescending,
      pageNumber: this.pageNumber,
      pageSize: this.pageSize
    }).subscribe({
      next: res => {
        this.rows = res?.items || [];
        this.totalCount = res?.totalCount ?? this.rows.length;
        this.totalCustomerIn = res?.totalCustomerIn ?? 0;
        this.customerInCount = res?.customerInCount ?? 0;
        this.totalSupplierOut = res?.totalSupplierOut ?? 0;
        this.supplierOutCount = res?.supplierOutCount ?? 0;
        this.totalAdjustments = res?.totalAdjustments ?? 0;
        this.reversedCount = res?.reversedCount ?? 0;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  formatEntryType(t: string): string {
    switch (t) {
      case 'RECEIPT': return 'Receipt';
      case 'ADVANCE_RECEIPT': return 'Customer Advance';
      case 'PAYMENT': return 'Supplier Payment';
      case 'ADVANCE_PAYMENT': return 'Supplier Advance';
      case 'ADJUSTMENT': return 'Adjustment';
      case 'REVERSAL': return 'Reversal (REV)';
      default: return t;
    }
  }

  balanceDirectionLabel(p: OrnamentPartyDto): string {
    if (p.partyType === 'Supplier') {
      return p.currentBalance < 0 ? 'Cr (Payable)' : p.currentBalance > 0 ? 'Dr (Advance Paid)' : 'Settled';
    }
    return p.currentBalance > 0 ? 'Dr (Receivable)' : p.currentBalance < 0 ? 'Cr (Advance Held)' : 'Settled';
  }

  openVoucherModal(mode: 'RECEIPT' | 'PAYMENT'): void {
    this.modalMode = mode;
    const list = this.modalPartyList;
    const selectedParty = this.filterForm.get('partyId')?.value;
    const defaultPartyId = list.some(p => p.id === selectedParty) ? selectedParty : (list[0]?.id || '');

    this.voucherForm.reset({
      partyId: defaultPartyId,
      isAdvance: false,
      amount: null,
      adjustmentAmount: 0,
      paymentMode: 'Cash',
      transactionRef: '',
      narration: ''
    });
    this.showVoucherModal = true;
  }

  settleRemainingAsAdjustment(): void {
    if (this.remainingAfterSettlement <= 0) return;
    this.voucherForm.patchValue({ adjustmentAmount: this.remainingAfterSettlement });
  }

  saveVoucher(): void {
    if (this.voucherForm.invalid || this.totalSettlementNow <= 0) {
      this.confirmDialog.alert('Validation', 'Please select a party and enter a valid amount.', 'warning');
      return;
    }
    this.saving = true;
    const v = this.voucherForm.getRawValue();
    const voucherType = v.isAdvance
      ? (this.isCustomerMode ? 'ADVANCE_RECEIPT' : 'ADVANCE_PAYMENT')
      : this.modalMode;

    this.ornService.recordVoucher({
      partyId: v.partyId,
      voucherType,
      amount: Number(v.amount || 0),
      adjustmentAmount: Number(v.adjustmentAmount || 0),
      paymentMode: v.paymentMode,
      transactionRef: v.transactionRef,
      narration: v.narration,
      branchId: this.branchId
    }).subscribe({
      next: res => {
        this.saving = false;
        this.showVoucherModal = false;
        const absBal = Math.abs(res.runningBalance);
        const side = res.runningBalance >= 0 ? 'Dr' : 'Cr';
        this.confirmDialog.alert(
          'Voucher Posted (FIFO Synced)',
          `${res.voucherNumber} posted successfully. Updated Party Balance: ₹${absBal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${side}.`,
          'success'
        );
        if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
        this.loadData();
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Unable to post voucher.', 'danger');
      }
    });
  }

  openReverseModal(row: OrnamentPaymentHistoryRowDto): void {
    this.reverseTarget = row;
    this.reverseForm.reset({ reason: '' });
  }

  confirmReverse(): void {
    if (!this.reverseTarget || this.reverseForm.invalid) return;
    this.reversing = true;
    const reason = this.reverseForm.get('reason')?.value?.trim() || 'Wrong payment reversed';
    this.ornService.reverseVoucher({
      voucherLedgerId: this.reverseTarget.id,
      reason,
      branchId: this.branchId
    }).subscribe({
      next: res => {
        this.reversing = false;
        const oldNo = this.reverseTarget?.voucherNumber || '';
        this.reverseTarget = null;
        const absBal = Math.abs(res.runningBalance);
        const side = res.runningBalance >= 0 ? 'Dr' : 'Cr';
        this.confirmDialog.alert(
          'Payment Reversed & FIFO Restored',
          `${oldNo} reversed via ${res.voucherNumber}. Bills & Running Balance recalculated to ₹${absBal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${side}.`,
          'success'
        );
        if (typeof window !== 'undefined') { window.dispatchEvent(new CustomEvent('ornaments-ledger-updated')); }
        this.loadData();
      },
      error: err => {
        this.reversing = false;
        this.confirmDialog.alert('Reversal Failed', err?.error?.message || 'Unable to reverse this voucher.', 'danger');
      }
    });
  }

  openVoucherPrintPreview(row: OrnamentPaymentHistoryRowDto): void {
    const party = this.parties.find(p => p.id === row.partyId) || null;
    this.dialog.open(OrnamentsLedgerPrintDialogComponent, {
      width: 'min(760px, 96vw)',
      maxWidth: '96vw',
      data: {
        mode: 'VOUCHER',
        branchId: this.branchId,
        summary: party ? {
          party,
          totalSalesBilled: 0,
          totalPurchaseBilled: 0,
          totalPaidOrReceived: 0,
          totalAdjustments: 0,
          netOutstanding: party.currentBalance,
          bills: [],
          entries: []
        } : null,
        voucher: row
      }
    });
  }
}
