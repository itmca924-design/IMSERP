import { Component, Inject, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';
import {
  OrnamentsService,
  OrnamentPartyBillStatusDto,
  OrnamentPartyLedgerEntryDto,
  OrnamentPartyStatementSummaryDto,
  OrnamentPurchaseOrderDto,
  OrnamentSalesOrderDto,
  OrnamentUpiSettingsDto
} from '../../core/services/ornaments.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { OrnamentsUpiQrBoxComponent } from './ornaments-upi-qr-box.component';
import {
  buildOrnamentBrandContext,
  openBrandedPrintWindow,
  OrnamentPrintBrandContext,
  renderSignatoryFooterHtml
} from '../../core/utils/ornaments-print.util';

export interface OrnamentsLedgerPrintDialogData {
  mode: 'PASSBOOK' | 'BILL' | 'VOUCHER';
  branchId?: string | null;
  summary?: OrnamentPartyStatementSummaryDto | null;
  bill?: OrnamentPartyBillStatusDto | null;
  salesOrder?: OrnamentSalesOrderDto | null;
  purchaseOrder?: OrnamentPurchaseOrderDto | null;
  voucher?: OrnamentPartyLedgerEntryDto | null;
  allEntries?: OrnamentPartyLedgerEntryDto[];
}

export interface MonthlyLedgerBreakdown {
  monthKey: string;
  monthLabel: string;
  billedAmount: number;
  paidOrReceived: number;
  adjustments: number;
  closingBalance: number;
}

@Component({
  selector: 'app-ornaments-ledger-print-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatIconModule, LocalDatetimePipe, OrnamentsUpiQrBoxComponent],
  template: `
    <div class="print-dialog">
      <!-- Strict Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon">
            <mat-icon>{{ data.mode === 'PASSBOOK' ? 'summarize' : 'receipt_long' }}</mat-icon>
          </div>
          <div>
            <h2>
              {{ data.mode === 'PASSBOOK'
                ? 'Arrears + Current Customer Passbook Preview'
                : data.mode === 'BILL'
                  ? ('Bill & Payment Preview • ' + (data.bill?.billNumber || ''))
                  : ('Voucher Print Preview • ' + (data.voucher?.voucherNumber || '')) }}
            </h2>
            <p class="header-subtitle">
              <strong>{{ instituteName }}</strong>
              @if (partyName) { &bull; {{ partyName }} }
            </p>
          </div>
        </div>
        <button mat-icon-button type="button" class="close-btn" (click)="close()" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <mat-dialog-content class="dialog-body">
        <div class="paper-sheet">
          <!-- Dynamic Showroom Letterhead -->
          <div class="sheet-head">
            <div class="brand-wrap">
              @if (brand.logoUrl) {
                <img [src]="brand.logoUrl" [alt]="brand.instituteName" class="brand-logo" />
              } @else {
                <div class="brand-crest">{{ brand.initials }}</div>
              }
              <div>
                <h1 class="org-name">{{ brand.instituteName }}</h1>
                @if (brand.branchAddress) {
                  <p class="org-addr">{{ brand.branchAddress }}</p>
                }
              </div>
            </div>
            <div class="doc-badge-box">
              <span class="doc-badge">
                {{ data.mode === 'PASSBOOK'
                  ? 'COMPLETE PASSBOOK (ARREARS + CURRENT)'
                  : data.mode === 'BILL'
                    ? (data.bill?.billType === 'PO' ? 'PURCHASE BILL STATEMENT' : 'JEWELLERY BILL & PAYMENT RECEIPT')
                    : (data.voucher?.entryType || 'PAYMENT VOUCHER') }}
              </span>
              <div class="doc-date">Generated: {{ generatedAtIso | localDatetime:'datetime' }}</div>
            </div>
          </div>

          <!-- MODE 1: COMPLETE ARREARS + CURRENT PASSBOOK -->
          @if (data.mode === 'PASSBOOK') {
            @if (data.summary; as s) {
              <div class="party-meta-bar">
                <div>
                  <span class="meta-lbl">Party Account</span>
                  <strong>{{ s.party.fullName }} ({{ s.party.partyCode || s.party.partyType }})</strong>
                  <div class="meta-sub">
                    {{ s.party.mobile }}
                    @if (s.party.address || s.party.city) { &bull; {{ s.party.address }} {{ s.party.city }} }
                    @if (s.party.gstin) { &bull; GSTIN: {{ s.party.gstin }} }
                  </div>
                </div>
                <div class="net-box" [class.due]="s.netOutstanding > 0" [class.clear]="s.netOutstanding <= 0">
                  <span>Net Closing Balance</span>
                  <strong>
                    &#8377; {{ Math.abs(s.netOutstanding) | number:'1.2-2' }}
                    {{ s.netOutstanding >= 0 ? 'Dr (Due)' : 'Cr' }}
                  </strong>
                </div>
              </div>

              <!-- Arrears + Current Split Summary -->
              <div class="arrears-grid">
                <div class="arrear-card">
                  <span>Previous Arrears Pending</span>
                  <strong>&#8377; {{ Math.abs(arrearsPendingAmount) | number:'1.2-2' }}</strong>
                  <small>{{ previousBillsCount }} older bill(s) + opening</small>
                </div>
                <div class="arrear-card">
                  <span>Current / Latest Bill Pending</span>
                  <strong>&#8377; {{ currentBillPendingAmount | number:'1.2-2' }}</strong>
                  <small>{{ latestBillLabel }}</small>
                </div>
                <div class="arrear-card">
                  <span>Total Paid + Adjustments</span>
                  <strong class="green">&#8377; {{ (s.totalPaidOrReceived + s.totalAdjustments) | number:'1.2-2' }}</strong>
                  <small>Paid: &#8377;{{ s.totalPaidOrReceived | number:'1.0-0' }} &bull; Adj: &#8377;{{ s.totalAdjustments | number:'1.0-0' }}</small>
                </div>
                <div class="arrear-card total">
                  <span>Total Dues (Arrears + Current)</span>
                  <strong>
                    &#8377; {{ Math.abs(s.netOutstanding) | number:'1.2-2' }}
                    {{ s.netOutstanding >= 0 ? 'Dr' : 'Cr' }}
                  </strong>
                  <small>Total Billed: &#8377;{{ totalBilledAmount | number:'1.2-2' }}</small>
                </div>
              </div>

              <!-- Month-by-Month Payment & Adjustment Breakdown -->
              @if (monthlyBreakdown.length > 0) {
                <div class="sec-title">Month-by-Month Billing, Payments &amp; Adjustments</div>
                <div class="table-responsive">
                  <table class="sheet-table">
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th class="num">Billed (+)</th>
                        <th class="num">Paid / Received (-)</th>
                        <th class="num">Discount / Adj (-)</th>
                        <th class="num">Month Closing Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of monthlyBreakdown; track m.monthKey) {
                        <tr>
                          <td><strong>{{ m.monthLabel }}</strong></td>
                          <td class="num">&#8377; {{ m.billedAmount | number:'1.2-2' }}</td>
                          <td class="num green">&#8377; {{ m.paidOrReceived | number:'1.2-2' }}</td>
                          <td class="num blue">&#8377; {{ m.adjustments | number:'1.2-2' }}</td>
                          <td class="num">
                            <strong>&#8377; {{ Math.abs(m.closingBalance) | number:'1.2-2' }} {{ m.closingBalance >= 0 ? 'Dr' : 'Cr' }}</strong>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }

              <!-- Bill-by-Bill FIFO Status -->
              @if (s.bills.length > 0) {
                <div class="sec-title">Bill-by-Bill FIFO Settlement Status (Oldest ➔ Newest)</div>
                <div class="table-responsive">
                  <table class="sheet-table">
                    <thead>
                      <tr>
                        <th>FIFO #</th>
                        <th>Bill No</th>
                        <th>Date (IST)</th>
                        <th>Qty / Net Wt</th>
                        <th class="num">Bill Total</th>
                        <th class="num">Paid / Settled</th>
                        <th class="num">Pending Due</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (b of s.bills; track b.id; let idx = $index) {
                        <tr>
                          <td>#{{ idx + 1 }}</td>
                          <td><strong>{{ b.billNumber }}</strong></td>
                          <td>{{ b.billDate | localDatetime:'date' }}</td>
                          <td>{{ b.totalQty }} pcs &bull; {{ b.totalNetWeight | number:'1.3-3' }} g</td>
                          <td class="num">&#8377; {{ b.grandTotal | number:'1.2-2' }}</td>
                          <td class="num green">&#8377; {{ b.paidAmount | number:'1.2-2' }}</td>
                          <td class="num red"><strong>&#8377; {{ b.balanceAmount | number:'1.2-2' }}</strong></td>
                          <td><strong>{{ b.status }}</strong></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            }

            <!-- Chronological Complete History -->
            <div class="sec-title">Complete Transaction &amp; Payment History (Oldest ➔ Newest)</div>
            <div class="table-responsive">
              <table class="sheet-table">
                <thead>
                  <tr>
                    <th>Date (IST)</th>
                    <th>Voucher No</th>
                    <th>Type</th>
                    <th>Mode &amp; Narration</th>
                    <th class="num">Debit (+)</th>
                    <th class="num">Credit (-)</th>
                    <th class="num">Running Balance</th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of chronologicalEntries; track e.id) {
                    <tr>
                      <td>{{ e.entryDate | localDatetime:'datetime' }}</td>
                      <td><strong>{{ e.voucherNumber }}</strong></td>
                      <td>{{ e.entryType }}</td>
                      <td class="wrap-cell">{{ e.paymentMode }} &bull; {{ e.narration || '-' }}</td>
                      <td class="num">{{ e.debitAmount > 0 ? ('₹ ' + (e.debitAmount | number:'1.2-2')) : '-' }}</td>
                      <td class="num green">{{ e.creditAmount > 0 ? ('₹ ' + (e.creditAmount | number:'1.2-2')) : '-' }}</td>
                      <td class="num">
                        <strong>&#8377; {{ Math.abs(e.runningBalance) | number:'1.2-2' }} {{ e.runningBalance >= 0 ? 'Dr' : 'Cr' }}</strong>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <!-- MODE 2: SINGLE BILL + PAYMENT RECEIPT PREVIEW -->
          @if (data.mode === 'BILL' && data.bill) {
            <div class="party-meta-bar">
              <div>
                <span class="meta-lbl">Billed To / Party</span>
                <strong>{{ data.salesOrder?.customerName || data.purchaseOrder?.supplierName || data.summary?.party?.fullName }}</strong>
                <div class="meta-sub">
                  Bill: <strong>{{ data.bill.billNumber }}</strong> &bull; Date: {{ data.bill.billDate | localDatetime:'datetime' }}
                  @if (data.salesOrder?.customerMobile || data.purchaseOrder?.supplierMobile) {
                    &bull; {{ data.salesOrder?.customerMobile || data.purchaseOrder?.supplierMobile }}
                  }
                </div>
              </div>
              <div class="net-box" [class.due]="data.bill.balanceAmount > 0" [class.clear]="data.bill.balanceAmount <= 0">
                <span>Bill Status ({{ data.bill.status }})</span>
                <strong>Pending: &#8377; {{ data.bill.balanceAmount | number:'1.2-2' }}</strong>
              </div>
            </div>

            <div class="sec-title">Ornament Item Details</div>
            <div class="table-responsive">
              <table class="sheet-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Ornament Item</th>
                    <th>Purity / HUID</th>
                    <th class="num">Qty</th>
                    <th class="num">Gross / Net Wt</th>
                    <th class="num">Rate/g</th>
                    <th class="num">Making + GST</th>
                    <th class="num">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  @for (it of (data.salesOrder?.items || data.purchaseOrder?.items || []); track it.id; let i = $index) {
                    <tr>
                      <td>{{ i + 1 }}</td>
                      <td><strong>{{ it.itemName }}</strong></td>
                      <td>{{ it.purity }}</td>
                      <td class="num">{{ it.qty }}</td>
                      <td class="num">{{ it.grossWeight | number:'1.3-3' }}g / <strong>{{ it.netWeight | number:'1.3-3' }}g</strong></td>
                      <td class="num">&#8377; {{ it.ratePerGram | number:'1.2-2' }}</td>
                      <td class="num">&#8377; {{ (it.makingCharges + it.gstAmount) | number:'1.2-2' }}</td>
                      <td class="num"><strong>&#8377; {{ it.lineTotal | number:'1.2-2' }}</strong></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="arrears-grid">
              <div class="arrear-card">
                <span>Bill Grand Total</span>
                <strong>&#8377; {{ data.bill.grandTotal | number:'1.2-2' }}</strong>
              </div>
              <div class="arrear-card">
                <span>Total Paid / FIFO Settled</span>
                <strong class="green">&#8377; {{ data.bill.paidAmount | number:'1.2-2' }}</strong>
              </div>
              <div class="arrear-card">
                <span>This Bill Balance Due</span>
                <strong class="red">&#8377; {{ data.bill.balanceAmount | number:'1.2-2' }}</strong>
              </div>
              @if (data.summary) {
                <div class="arrear-card total">
                  <span>Party Overall Balance</span>
                  <strong>&#8377; {{ Math.abs(data.summary.netOutstanding) | number:'1.2-2' }} {{ data.summary.netOutstanding >= 0 ? 'Dr' : 'Cr' }}</strong>
                  <small>Across all bills (Arrears + Current)</small>
                </div>
              }
            </div>

            @if (billLinkedPayments.length > 0) {
              <div class="sec-title">Payments &amp; Adjustments Applied to {{ data.bill.billNumber }}</div>
              <div class="table-responsive">
                <table class="sheet-table">
                  <thead>
                    <tr>
                      <th>Date (IST)</th>
                      <th>Voucher</th>
                      <th>Type</th>
                      <th>Mode &amp; Narration</th>
                      <th class="num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of billLinkedPayments; track p.id) {
                      <tr>
                        <td>{{ p.entryDate | localDatetime:'datetime' }}</td>
                        <td><strong>{{ p.voucherNumber }}</strong></td>
                        <td>{{ p.entryType }}</td>
                        <td class="wrap-cell">{{ p.paymentMode }} &bull; {{ p.narration }}</td>
                        <td class="num green"><strong>&#8377; {{ (p.creditAmount > 0 ? p.creditAmount : p.debitAmount) | number:'1.2-2' }}</strong></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }

          <!-- MODE 3: SINGLE VOUCHER RECEIPT PREVIEW -->
          @if (data.mode === 'VOUCHER' && data.voucher) {
            <div class="party-meta-bar">
              <div>
                <span class="meta-lbl">Party Account</span>
                <strong>{{ data.voucher.partyName }} ({{ data.voucher.partyType }})</strong>
                <div class="meta-sub">
                  {{ data.voucher.partyMobile || '-' }} &bull; Voucher: <strong>{{ data.voucher.voucherNumber }}</strong>
                </div>
              </div>
              <div class="net-box clear">
                <span>Voucher Amount</span>
                <strong>&#8377; {{ (data.voucher.creditAmount > 0 ? data.voucher.creditAmount : data.voucher.debitAmount) | number:'1.2-2' }}</strong>
              </div>
            </div>

            <div class="arrears-grid">
              <div class="arrear-card">
                <span>Entry Type</span>
                <strong>{{ data.voucher.entryType }}</strong>
              </div>
              <div class="arrear-card">
                <span>Payment Mode</span>
                <strong>{{ data.voucher.paymentMode }}</strong>
                @if (data.voucher.transactionRef) { <small>Ref: {{ data.voucher.transactionRef }}</small> }
              </div>
              <div class="arrear-card">
                <span>Voucher Date (IST)</span>
                <strong>{{ data.voucher.entryDate | localDatetime:'date' }}</strong>
                <small>{{ data.voucher.entryDate | localDatetime:'time' }}</small>
              </div>
              <div class="arrear-card total">
                <span>Balance After Entry</span>
                <strong>&#8377; {{ Math.abs(data.voucher.runningBalance) | number:'1.2-2' }} {{ data.voucher.runningBalance >= 0 ? 'Dr' : 'Cr' }}</strong>
              </div>
            </div>
            <div class="narration-box">
              <strong>Narration / FIFO Allocation:</strong> {{ data.voucher.narration || '-' }}
            </div>
          }

          <!-- Dynamic NPCI UPI QR & Bank Payment Strip (Customer Prints) -->
          @if (showPaymentQr) {
            <app-ornaments-upi-qr-box
              [upiSettings]="upiSettings"
              [amount]="qrPayableAmount"
              [note]="qrNote"
              [referenceNo]="qrReferenceNo"
              [heading]="qrHeading"
              [compact]="true">
            </app-ornaments-upi-qr-box>
          }

          <!-- Dynamic Seal & Authorized Signatory Footer -->
          <div class="print-signatory-footer">
            <div class="signatory-note">
              Computer-generated statement &bull; All dates shown in IST (Asia/Kolkata).
            </div>
            <div class="signatory-right">
              @if (brand.officialSealUrl) {
                <img [src]="brand.officialSealUrl" alt="Official Seal" class="seal-img" />
              }
              <div class="sig-block">
                @if (brand.digitalSignatureUrl) {
                  <img [src]="brand.digitalSignatureUrl" alt="Authorized Signature" class="sig-img" />
                }
                <div class="sig-line"><strong>{{ brand.signatoryName }}</strong></div>
                <div class="sig-sub">For {{ brand.instituteName }}</div>
              </div>
            </div>
          </div>
        </div>
      </mat-dialog-content>

      <mat-dialog-actions class="dialog-footer">
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="close()">Close</button>
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="triggerBrowserPrint()">
          <mat-icon>print</mat-icon>
          <span>Print Now</span>
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .print-dialog { display: flex; flex-direction: column; max-height: 92vh; }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .header-icon {
      width: 40px; height: 40px; border-radius: 10px; background: #2563eb; color: #fff;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .dialog-header h2 { margin: 0; font-size: 1.04rem; font-weight: 700; color: #1e3a8a; line-height: 1.2; }
    .header-subtitle { margin: 2px 0 0; font-size: 0.78rem; color: #3b82f6; }
    .header-subtitle strong { color: #1e40af; }
    .close-btn { color: #64748b !important; &:hover { color: #1e293b !important; } }
    .dialog-body { padding: 18px !important; background: #f1f5f9; max-height: calc(90vh - 134px) !important; overflow-y: auto; }
    .paper-sheet {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
    }
    .sheet-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 2px solid #1e3a8a;
    }
    .brand-wrap { display: flex; align-items: center; gap: 12px; }
    .brand-logo { height: 48px; width: 48px; object-fit: contain; border-radius: 8px; border: 1px solid #e2e8f0; background: #fff; }
    .brand-crest {
      height: 48px; width: 48px; border-radius: 10px;
      background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
      color: #ffffff; font-weight: 800; font-size: 16px;
      display: flex; align-items: center; justify-content: center;
      letter-spacing: 0.04em; flex-shrink: 0;
    }
    .print-signatory-footer {
      display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 14px;
      margin-top: 8px; padding-top: 12px; border-top: 1px dashed #cbd5e1;
      font-size: 0.74rem; color: #475569;
    }
    .signatory-right { display: flex; align-items: flex-end; gap: 14px; }
    .seal-img { height: 54px; width: 54px; object-fit: contain; opacity: 0.92; }
    .sig-block { text-align: right; min-width: 150px; }
    .sig-img { height: 36px; object-fit: contain; display: block; margin-left: auto; margin-bottom: 4px; }
    .sig-line { border-top: 1px solid #64748b; padding-top: 4px; color: #0f172a; }
    .sig-sub { font-size: 0.7rem; color: #64748b; }
    .org-name { margin: 0; font-size: 1.25rem; font-weight: 800; color: #1e3a8a; }
    .org-addr { margin: 2px 0 0; font-size: 0.78rem; color: #475569; }
    .doc-badge-box { text-align: right; }
    .doc-badge {
      display: inline-block; padding: 4px 12px; border-radius: 999px;
      background: #eff6ff; color: #1e3a8a; border: 1px solid #bfdbfe;
      font-size: 0.72rem; font-weight: 800; letter-spacing: 0.04em;
    }
    .doc-date { font-size: 0.74rem; color: #64748b; margin-top: 4px; }
    .party-meta-bar {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;
      padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;
    }
    .meta-lbl { display: block; font-size: 0.7rem; text-transform: uppercase; font-weight: 700; color: #64748b; }
    .meta-sub { font-size: 0.78rem; color: #475569; margin-top: 2px; }
    .net-box {
      padding: 8px 14px; border-radius: 10px; text-align: right;
      span { display: block; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; }
      strong { font-size: 1.05rem; font-weight: 800; }
      &.due { background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; }
      &.clear { background: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; }
    }
    .arrears-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      @media (max-width: 780px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 460px) { grid-template-columns: minmax(0, 1fr); }
    }
    .arrear-card {
      padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 2px;
      span { font-size: 0.7rem; font-weight: 700; color: #64748b; text-transform: uppercase; }
      strong { font-size: 0.98rem; font-weight: 800; color: #0f172a; }
      small { font-size: 0.7rem; color: #64748b; }
      &.total { background: #eff6ff; border-color: #93c5fd; strong { color: #1e3a8a; } }
    }
    .sec-title { font-size: 0.85rem; font-weight: 800; color: #1e3a8a; margin-top: 2px; }
    .table-responsive { width: 100%; overflow-x: auto; border: 1px solid #cbd5e1; border-radius: 8px; }
    .sheet-table {
      width: 100%; min-width: 620px; border-collapse: collapse; font-size: 0.8rem;
      th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; white-space: nowrap; }
      th { background: #eff6ff; color: #1e3a8a; font-weight: 700; }
      .num { text-align: right; }
      .wrap-cell { white-space: normal; min-width: 210px; }
    }
    .green { color: #059669 !important; }
    .red { color: #dc2626 !important; }
    .blue { color: #2563eb !important; }
    .narration-box {
      padding: 10px 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0;
      font-size: 0.82rem; color: #334155;
    }
    .dialog-footer {
      padding: 10px 20px !important; border-top: 1px solid #e2e8f0; background: #ffffff;
      display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap;
    }
    .action-btn {
      border-radius: 999px !important; font-weight: 600 !important;
      display: inline-flex; align-items: center; gap: 6px;
    }
  `]
})
export class OrnamentsLedgerPrintDialogComponent implements OnInit {
  private authService = inject(AuthService);
  private ornService = inject(OrnamentsService);
  private cdr = inject(ChangeDetectorRef);
  private dialogRef = inject(MatDialogRef<OrnamentsLedgerPrintDialogComponent>);

  readonly Math = Math;
  readonly generatedAtIso = new Date().toISOString();
  upiSettings: OrnamentUpiSettingsDto | null = null;

  constructor(@Inject(MAT_DIALOG_DATA) public data: OrnamentsLedgerPrintDialogData) {}

  ngOnInit(): void {
    this.ornService.getUpiSettings(this.data.branchId).subscribe({
      next: cfg => { this.upiSettings = cfg; this.cdr.markForCheck(); },
      error: () => {}
    });
  }

  get showPaymentQr(): boolean {
    if (this.data.mode === 'PASSBOOK') {
      return this.data.summary?.party?.partyType !== 'Supplier';
    }
    if (this.data.mode === 'BILL') {
      return this.data.bill?.billType !== 'PO';
    }
    if (this.data.mode === 'VOUCHER') {
      return this.data.voucher?.partyType !== 'Supplier';
    }
    return false;
  }

  get qrPayableAmount(): number {
    if (this.data.mode === 'PASSBOOK') {
      return Math.max(0, Number(this.data.summary?.netOutstanding || 0));
    }
    if (this.data.mode === 'BILL') {
      return Math.max(0, Number(this.data.bill?.balanceAmount || 0));
    }
    if (this.data.mode === 'VOUCHER') {
      return Math.max(0, Number(this.data.voucher?.runningBalance || 0));
    }
    return 0;
  }

  get qrReferenceNo(): string {
    return (
      this.data.bill?.billNumber ||
      this.data.voucher?.voucherNumber ||
      this.data.summary?.party?.partyCode ||
      ''
    );
  }

  get qrNote(): string {
    if (this.data.mode === 'PASSBOOK') return `Passbook ${this.partyName}`.trim();
    if (this.data.mode === 'BILL') return `Invoice ${this.data.bill?.billNumber || ''}`.trim();
    return `Voucher ${this.data.voucher?.voucherNumber || ''}`.trim();
  }

  get qrHeading(): string {
    return this.qrPayableAmount > 0
      ? 'Scan & Pay Pending Balance via NPCI Bharat UPI'
      : 'Showroom NPCI UPI & Bank Payment Details';
  }

  get brand(): OrnamentPrintBrandContext {
    return buildOrnamentBrandContext(this.authService, this.data.branchId);
  }

  get instituteName(): string {
    return this.brand.instituteName;
  }

  get partyName(): string {
    return (
      this.data.summary?.party?.fullName ||
      this.data.salesOrder?.customerName ||
      this.data.purchaseOrder?.supplierName ||
      this.data.voucher?.partyName ||
      ''
    );
  }

  get chronologicalEntries(): OrnamentPartyLedgerEntryDto[] {
    const raw = this.data.summary?.entries || this.data.allEntries || [];
    return [...raw].sort((a, b) => new Date(a.entryDate).getTime() - new Date(b.entryDate).getTime());
  }

  get totalBilledAmount(): number {
    const s = this.data.summary;
    if (!s) return 0;
    return s.party.partyType === 'Supplier' ? s.totalPurchaseBilled : s.totalSalesBilled;
  }

  get currentBillPendingAmount(): number {
    const bills = this.data.summary?.bills || [];
    if (bills.length === 0) return 0;
    return bills[bills.length - 1].balanceAmount || 0;
  }

  get latestBillLabel(): string {
    const bills = this.data.summary?.bills || [];
    if (bills.length === 0) return 'No active bills';
    const latest = bills[bills.length - 1];
    return `${latest.billNumber} (Total ₹${latest.grandTotal.toLocaleString('en-IN')})`;
  }

  get previousBillsCount(): number {
    const bills = this.data.summary?.bills || [];
    return Math.max(0, bills.length - 1);
  }

  get arrearsPendingAmount(): number {
    const s = this.data.summary;
    if (!s) return 0;
    return Math.round((s.netOutstanding - this.currentBillPendingAmount) * 100) / 100;
  }

  get monthlyBreakdown(): MonthlyLedgerBreakdown[] {
    const map = new Map<string, MonthlyLedgerBreakdown>();
    const byId = new Map<string, OrnamentPartyLedgerEntryDto>();
    for (const row of this.chronologicalEntries) {
      byId.set(row.id, row);
    }
    const fmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', year: 'numeric' });
    const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' });

    for (const e of this.chronologicalEntries) {
      const dt = new Date(e.entryDate);
      const key = keyFmt.format(dt);
      const label = fmt.format(dt);
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { monthKey: key, monthLabel: label, billedAmount: 0, paidOrReceived: 0, adjustments: 0, closingBalance: 0 };
        map.set(key, bucket);
      }
      if (e.entryType === 'SO_INVOICE' || e.entryType === 'PO_BILL' || e.entryType === 'OPENING') {
        bucket.billedAmount += e.debitAmount > 0 ? e.debitAmount : e.creditAmount;
      } else if (
        e.entryType === 'RECEIPT' ||
        e.entryType === 'ADVANCE_RECEIPT' ||
        e.entryType === 'PAYMENT' ||
        e.entryType === 'ADVANCE_PAYMENT'
      ) {
        bucket.paidOrReceived += e.creditAmount > 0 ? e.creditAmount : e.debitAmount;
      } else if (e.entryType === 'ADJUSTMENT') {
        bucket.adjustments += e.creditAmount > 0 ? e.creditAmount : e.debitAmount;
      } else if (e.entryType === 'REVERSAL') {
        const orig = e.referenceId ? byId.get(e.referenceId) : undefined;
        const revAmt = e.creditAmount > 0 ? e.creditAmount : e.debitAmount;
        if (orig?.entryType === 'ADJUSTMENT') {
          bucket.adjustments = Math.max(0, bucket.adjustments - revAmt);
        } else {
          bucket.paidOrReceived = Math.max(0, bucket.paidOrReceived - revAmt);
        }
      }
      bucket.closingBalance = e.runningBalance;
    }
    return Array.from(map.values());
  }

  get billLinkedPayments(): OrnamentPartyLedgerEntryDto[] {
    const billNo = this.data.bill?.billNumber;
    if (!billNo) return [];
    const reversedIds = new Set(
      this.chronologicalEntries.filter(e => e.entryType === 'REVERSAL' && e.referenceId).map(e => e.referenceId as string)
    );
    return this.chronologicalEntries.filter(
      e =>
        !reversedIds.has(e.id) &&
        (e.entryType === 'RECEIPT' ||
          e.entryType === 'ADVANCE_RECEIPT' ||
          e.entryType === 'PAYMENT' ||
          e.entryType === 'ADVANCE_PAYMENT' ||
          e.entryType === 'ADJUSTMENT') &&
        (e.voucherNumber === billNo || (e.narration && e.narration.includes(billNo)))
    );
  }

  triggerBrowserPrint(): void {
    const sheetEl = document.querySelector('.print-dialog .paper-sheet');
    const bodyHtml = sheetEl ? sheetEl.innerHTML : renderSignatoryFooterHtml(this.brand);
    openBrandedPrintWindow(`${this.instituteName} - Print`, bodyHtml);
  }

  close(): void {
    this.dialogRef.close();
  }
}
