import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { CashierDayClosingSummary, FeesService } from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

@Component({
  selector: 'app-cashier-day-closing-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="closing-shell">
      <div class="dialog-header">
        <div class="header-icon-box">
          <mat-icon>point_of_sale</mat-icon>
        </div>
        <div class="header-titles">
          <h2 class="main-title">Cashier Counter Day Closing &amp; Cash Tally</h2>
          <p class="subtitle">
            Reconcile physical currency notes against today's system Cash, UPI &amp; Bank collections &bull;
            <strong>{{ authService.getInstituteName() }}</strong>
          </p>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading) {
        <mat-progress-bar mode="indeterminate"></mat-progress-bar>
      }

      <div class="dialog-body">
        <form [formGroup]="closingForm" (ngSubmit)="submitClosing()" class="closing-form">
          <div class="top-bar">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Closing Date (IST)</mat-label>
              <input matInput type="date" formControlName="dateIst" (change)="loadSummary()" />
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Handed Over To</mat-label>
              <input matInput formControlName="handedOverTo" placeholder="e.g. Principal / Accounts Office" />
            </mat-form-field>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Closing Remarks (Optional)</mat-label>
              <input matInput formControlName="remarks" placeholder="Any short/excess explanation" />
            </mat-form-field>
          </div>

          @if (summary) {
            <div class="sys-cards">
              <div class="sc green">
                <span>Net System Cash Due</span>
                <strong>₹{{ summary.systemCashTotal | number:'1.2-2' }}</strong>
                @if ((summary.refundsTotal || 0) > 0) {
                  <small class="refund-sub">Net after ₹{{ summary.refundsTotal | number:'1.0-0' }} refunds</small>
                }
              </div>
              <div class="sc blue">
                <span>UPI / QR Receipts</span>
                <strong>₹{{ summary.systemUpiTotal | number:'1.2-2' }}</strong>
              </div>
              <div class="sc purple">
                <span>Bank / Cheque</span>
                <strong>₹{{ (summary.systemBankTotal + summary.systemChequeTotal) | number:'1.2-2' }}</strong>
              </div>
              <div class="sc dark">
                <span>Total ({{ summary.receiptsCount }} Receipts)</span>
                <strong>₹{{ summary.systemTotalCollected | number:'1.2-2' }}</strong>
              </div>
            </div>

            <div class="denom-box">
              <div class="denom-title">
                <mat-icon>payments</mat-icon>
                <span>Physical Cash Denomination Counter</span>
              </div>
              <div class="denom-grid">
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>₹500 Notes</mat-label><input matInput type="number" min="0" formControlName="n500" (focus)="onDenomFocus('n500')" (blur)="onDenomBlur('n500')" /></mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>₹200 Notes</mat-label><input matInput type="number" min="0" formControlName="n200" (focus)="onDenomFocus('n200')" (blur)="onDenomBlur('n200')" /></mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>₹100 Notes</mat-label><input matInput type="number" min="0" formControlName="n100" (focus)="onDenomFocus('n100')" (blur)="onDenomBlur('n100')" /></mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>₹50 Notes</mat-label><input matInput type="number" min="0" formControlName="n50" (focus)="onDenomFocus('n50')" (blur)="onDenomBlur('n50')" /></mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>₹20 Notes</mat-label><input matInput type="number" min="0" formControlName="n20" (focus)="onDenomFocus('n20')" (blur)="onDenomBlur('n20')" /></mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>₹10 Notes</mat-label><input matInput type="number" min="0" formControlName="n10" (focus)="onDenomFocus('n10')" (blur)="onDenomBlur('n10')" /></mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Coins / Loose ₹</mat-label><input matInput type="number" min="0" formControlName="coins" (focus)="onDenomFocus('coins')" (blur)="onDenomBlur('coins')" /></mat-form-field>
              </div>

              <div class="tally-strip" [class.ok]="variance === 0" [class.short]="variance < 0" [class.excess]="variance > 0">
                <div>Physical Cash Counted: <strong>₹{{ physicalTotal | number:'1.2-2' }}</strong></div>
                <div>System Cash Expected: <strong>₹{{ summary.systemCashTotal | number:'1.2-2' }}</strong></div>
                <div>
                  Variance:
                  <strong>
                    {{ variance === 0 ? '✓ ₹0 Exact Tally' : (variance > 0 ? '+₹' + (variance | number:'1.2-2') + ' Excess' : '-₹' + ((-variance) | number:'1.2-2') + ' Short') }}
                  </strong>
                </div>
              </div>
            </div>
          }

          <div class="footer-actions">
            <button type="button" matButton="filled" class="app-button-cancel" (click)="close()">Close</button>
            <button type="button" color="primary" matButton="filled" class="action-btn" [disabled]="!summary" (click)="printHandoverSlip()">
              <mat-icon>print</mat-icon>
              <span>Print Handover Slip</span>
            </button>
            <button type="submit" color="primary" matButton="filled" class="action-btn" [disabled]="saving || !summary">
              <mat-icon>lock_clock</mat-icon>
              <span>{{ saving ? 'Submitting...' : 'Submit & Lock Counter Closing' }}</span>
            </button>
          </div>
        </form>

        @if ((summary?.closings?.length || 0) > 0) {
          <div class="history-wrap">
            <h4>Recent Counter Handovers</h4>
            <div class="table-responsive">
              <table class="hist-table">
                <thead>
                  <tr>
                    <th>Date (IST)</th>
                    <th>Cashier</th>
                    <th>Sys Cash</th>
                    <th>Physical Cash</th>
                    <th>Variance</th>
                    <th>UPI + Bank</th>
                    <th>Handed To</th>
                    <th>Submitted (IST)</th>
                    <th>Slip</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of summary!.closings; track c.id) {
                    <tr>
                      <td><strong><span [appIstDatetime]="c.closingDateIst" format="date"></span></strong></td>
                      <td>{{ c.closedByName }}</td>
                      <td>₹{{ c.systemCashTotal | number:'1.0-0' }}</td>
                      <td><strong>₹{{ c.physicalCashCounted | number:'1.0-0' }}</strong></td>
                      <td [style.color]="c.varianceAmount === 0 ? '#047857' : '#b91c1c'">
                        {{ c.varianceAmount === 0 ? '₹0 Tally' : ('₹' + (c.varianceAmount | number:'1.0-0')) }}
                      </td>
                      <td>₹{{ (c.systemUpiTotal + c.systemBankTotal + c.systemChequeTotal) | number:'1.0-0' }}</td>
                      <td>{{ c.handedOverTo || '—' }}</td>
                      <td><span [appIstDatetime]="c.createdAt" format="shortDatetime"></span></td>
                      <td>
                        <button type="button" mat-icon-button color="primary" (click)="printRecordedClosing(c)">
                          <mat-icon>print</mat-icon>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .closing-shell { display: flex; flex-direction: column; max-height: 92vh; width: 100%; background: #ffffff; overflow: hidden; }
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 12px 18px; display: flex; align-items: center; gap: 12px; flex-shrink: 0;
    }
    .header-icon-box {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); flex-shrink: 0;
    }
    .header-titles {
      flex: 1; min-width: 0;
      .main-title { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
      .subtitle { margin: 2px 0 0; font-size: 0.76rem; color: #3b82f6; strong { color: #1e40af; } }
    }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }
    .dialog-body { padding: 14px 18px; overflow-y: auto; max-height: calc(92vh - 75px); display: flex; flex-direction: column; gap: 14px; }
    .closing-form { display: flex; flex-direction: column; gap: 12px; }
    .top-bar { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; mat-form-field { width: 100%; min-width: 0; } }
    .sys-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .sc {
      padding: 10px 12px; border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc;
      span { display: block; font-size: 0.72rem; font-weight: 700; color: #64748b; }
      strong { font-size: 1.1rem; font-weight: 800; color: #0f172a; }
      .refund-sub { display: block; font-size: 0.68rem; color: #b91c1c; font-weight: 600; margin-top: 2px; }
      &.green { background: #ecfdf5; border-color: #a7f3d0; strong { color: #047857; } }
      &.blue { background: #eff6ff; border-color: #bfdbfe; strong { color: #1e3a8a; } }
      &.purple { background: #f5f3ff; border-color: #ddd6fe; strong { color: #5b21b6; } }
    }
    .denom-box { border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; display: flex; flex-direction: column; gap: 10px; }
    .denom-title { display: flex; align-items: center; gap: 8px; font-weight: 700; color: #1e3a8a; font-size: 0.88rem; }
    .denom-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; mat-form-field { width: 100%; min-width: 0; background: #ffffff; border-radius: 6px; } }
    .tally-strip {
      display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; padding: 10px 14px; border-radius: 8px; font-size: 0.86rem;
      &.ok { background: #dcfce7; color: #14532d; border: 1px solid #86efac; }
      &.short { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      &.excess { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
    }
    .footer-actions { display: flex; justify-content: flex-end; gap: 10px; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; }
    .history-wrap { h4 { margin: 0 0 8px; color: #1e3a8a; font-size: 0.92rem; } }
    .table-responsive { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; }
    .hist-table { width: 100%; border-collapse: collapse; font-size: 0.8rem;
      th { background: #f8fafc; padding: 8px; text-align: left; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
      td { padding: 7px 8px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; }
    }
    @media (max-width: 720px) { .sys-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `]
})
export class CashierDayClosingDialogComponent implements OnInit {
  closingForm: FormGroup;
  summary: CashierDayClosingSummary | null = null;
  loading = false;
  saving = false;

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialogRef: MatDialogRef<CashierDayClosingDialogComponent>
  ) {
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    this.closingForm = this.fb.group({
      dateIst: [todayIst],
      handedOverTo: [''],
      remarks: [''],
      n500: [0],
      n200: [0],
      n100: [0],
      n50: [0],
      n20: [0],
      n10: [0],
      coins: [0]
    });
  }

  get physicalTotal(): number {
    const v = this.closingForm.value;
    return (Number(v.n500 || 0) * 500) +
           (Number(v.n200 || 0) * 200) +
           (Number(v.n100 || 0) * 100) +
           (Number(v.n50 || 0) * 50) +
           (Number(v.n20 || 0) * 20) +
           (Number(v.n10 || 0) * 10) +
           Number(v.coins || 0);
  }

  get variance(): number {
    const sys = this.summary?.systemCashTotal ?? 0;
    return Math.round((this.physicalTotal - sys) * 100) / 100;
  }

  onDenomFocus(key: string): void {
    const ctrl = this.closingForm.get(key);
    if (ctrl && (ctrl.value === 0 || ctrl.value === '0')) {
      ctrl.setValue(null);
    }
  }

  onDenomBlur(key: string): void {
    const ctrl = this.closingForm.get(key);
    if (!ctrl) return;
    const raw = ctrl.value;
    if (raw === null || raw === undefined || raw === '' || Number.isNaN(Number(raw)) || Number(raw) < 0) {
      ctrl.setValue(0);
    }
  }

  ngOnInit(): void {
    this.loadSummary();
  }

  loadSummary(): void {
    this.loading = true;
    this.feesService.getDayClosingSummary(this.closingForm.value.dateIst, this.authService.selectedBranchId() || null).subscribe({
      next: res => {
        this.summary = res;
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not load day closing summary.', 'danger');
      }
    });
  }

  submitClosing(): void {
    const v = this.closingForm.value;
    const denom = { n500: v.n500 || 0, n200: v.n200 || 0, n100: v.n100 || 0, n50: v.n50 || 0, n20: v.n20 || 0, n10: v.n10 || 0, coins: v.coins || 0 };
    this.saving = true;
    this.feesService.submitDayClosing({
      dateIst: v.dateIst,
      branchId: this.authService.selectedBranchId() || null,
      physicalCashCounted: this.physicalTotal,
      denominationBreakdownJson: JSON.stringify(denom),
      handedOverTo: v.handedOverTo || null,
      remarks: v.remarks || null
    }).subscribe({
      next: rec => {
        this.saving = false;
        this.confirmDialog.alert(
          'Counter Closing Submitted',
          `Physical cash ₹${rec.physicalCashCounted.toLocaleString('en-IN')} recorded (Variance: ₹${rec.varianceAmount.toLocaleString('en-IN')}).`,
          'success'
        );
        this.loadSummary();
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Failed', err?.error?.message || 'Could not save counter closing.', 'danger');
      }
    });
  }

  printHandoverSlip(): void {
    if (!this.summary) return;
    const v = this.closingForm.value;
    this.openSlipWindow({
      dateLabel: v.dateIst,
      branchName: this.summary.branchName || '',
      cashierName: this.authService.currentUser()?.fullName || this.authService.currentUser()?.username || 'Cashier',
      handedOverTo: v.handedOverTo || 'Principal / Accounts Office',
      remarks: v.remarks || '',
      sysCash: this.summary.systemCashTotal,
      sysUpi: this.summary.systemUpiTotal,
      sysBank: this.summary.systemBankTotal,
      sysCheque: this.summary.systemChequeTotal,
      sysTotal: this.summary.systemTotalCollected,
      refundsTotal: this.summary.refundsTotal || 0,
      receiptsCount: this.summary.receiptsCount,
      physicalCash: this.physicalTotal,
      variance: this.variance,
      denom: { n500: Number(v.n500 || 0), n200: Number(v.n200 || 0), n100: Number(v.n100 || 0), n50: Number(v.n50 || 0), n20: Number(v.n20 || 0), n10: Number(v.n10 || 0), coins: Number(v.coins || 0) }
    });
  }

  printRecordedClosing(c: any): void {
    let denom = { n500: 0, n200: 0, n100: 0, n50: 0, n20: 0, n10: 0, coins: 0 };
    try { if (c.denominationBreakdownJson) denom = { ...denom, ...JSON.parse(c.denominationBreakdownJson) }; } catch {}
    const dStr = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(c.closingDateIst));
    this.openSlipWindow({
      dateLabel: dStr,
      branchName: c.branchName || '',
      cashierName: c.closedByName || 'Cashier',
      handedOverTo: c.handedOverTo || 'Principal / Accounts Office',
      remarks: c.remarks || '',
      sysCash: c.systemCashTotal,
      sysUpi: c.systemUpiTotal,
      sysBank: c.systemBankTotal,
      sysCheque: c.systemChequeTotal,
      sysTotal: c.systemTotalCollected,
      refundsTotal: 0,
      receiptsCount: c.receiptsCount,
      physicalCash: c.physicalCashCounted,
      variance: c.varianceAmount,
      denom
    });
  }

  private openSlipWindow(p: {
    dateLabel: string; branchName: string; cashierName: string; handedOverTo: string; remarks: string;
    sysCash: number; sysUpi: number; sysBank: number; sysCheque: number; sysTotal: number; refundsTotal: number;
    receiptsCount: number; physicalCash: number; variance: number;
    denom: { n500: number; n200: number; n100: number; n50: number; n20: number; n10: number; coins: number };
  }): void {
    const inst = this.authService.getInstituteName() || '';
    const logo = this.authService.getInstituteLogoUrl() || '';
    const seal = this.authService.getOfficialSealUrl() || '';
    const w = window.open('', '_blank', 'width=820,height=760');
    if (!w) return;
    const esc = (s: string) => (s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
    const denomRows = [
      ['₹500', p.denom.n500, p.denom.n500 * 500],
      ['₹200', p.denom.n200, p.denom.n200 * 200],
      ['₹100', p.denom.n100, p.denom.n100 * 100],
      ['₹50', p.denom.n50, p.denom.n50 * 50],
      ['₹20', p.denom.n20, p.denom.n20 * 20],
      ['₹10', p.denom.n10, p.denom.n10 * 10],
      ['Coins / Loose', p.denom.coins > 0 ? 1 : 0, p.denom.coins]
    ].map(r => `<tr><td>${r[0]}</td><td style="text-align:center">${r[1]}</td><td style="text-align:right">₹${Number(r[2]).toLocaleString('en-IN')}</td></tr>`).join('');

    w.document.write(`
      <!doctype html><html><head><meta charset="utf-8" />
      <title>Counter Handover Slip - ${esc(p.dateLabel)}</title>
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; color: #0f172a; }
        .slip { max-width: 720px; margin: 0 auto; border: 2px solid #1e3a8a; border-radius: 10px; padding: 18px 22px; }
        .hdr { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #bfdbfe; padding-bottom: 10px; }
        .hdr img { height: 50px; width: 50px; object-fit: contain; }
        .hdr h1 { margin: 0; font-size: 18px; color: #1e3a8a; text-transform: uppercase; }
        .hdr p { margin: 2px 0 0; font-size: 12px; color: #475569; }
        .title { text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-weight: 800; padding: 6px; border-radius: 6px; margin: 12px 0; font-size: 13px; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; font-size: 12.5px; margin-bottom: 12px; }
        .row { display: flex; justify-content: space-between; border-bottom: 1px dashed #e2e8f0; padding: 3px 0; }
        table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
        th { background: #f8fafc; color: #334155; }
        .summary { margin-top: 12px; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .sigs { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 34px; font-size: 12px; }
        .sig { width: 32%; text-align: center; }
        .line { border-top: 1px solid #64748b; padding-top: 4px; font-weight: 600; margin-top: 34px; }
      </style></head><body>
      <div class="slip">
        <div class="hdr">${logo ? `<img src="${esc(logo)}" />` : ''}<div><h1>${esc(inst)}</h1>${p.branchName ? `<p>${esc(p.branchName)}</p>` : ''}</div></div>
        <div class="title">DAILY CASHIER COUNTER CLOSING &amp; CASH HANDOVER SLIP</div>
        <div class="grid">
          <div class="row"><span>Closing Date (IST):</span><strong>${esc(p.dateLabel)}</strong></div>
          <div class="row"><span>Total Receipts:</span><strong>${p.receiptsCount}</strong></div>
          <div class="row"><span>Cashier:</span><strong>${esc(p.cashierName)}</strong></div>
          <div class="row"><span>Handed Over To:</span><strong>${esc(p.handedOverTo)}</strong></div>
          <div class="row"><span>Net System Cash Expected:</span><strong>₹${p.sysCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
          <div class="row"><span>UPI / QR + Bank / Chq:</span><strong>₹${(p.sysUpi + p.sysBank + p.sysCheque).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
        </div>
        ${p.refundsTotal > 0 ? `<div style="font-size:12px;color:#b91c1c;margin-bottom:6px;">* Advance / Caution Refunds Deducted: ₹${p.refundsTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>` : ''}
        <table>
          <thead><tr><th>Denomination</th><th style="text-align:center">Count</th><th style="text-align:right">Amount (₹)</th></tr></thead>
          <tbody>${denomRows}</tbody>
        </table>
        <div class="summary">
          <div>Physical Cash Handed Over: <strong>₹${p.physicalCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
          <div>Variance: <strong>${p.variance === 0 ? '₹0 Exact Tally' : '₹' + p.variance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
          ${p.remarks ? `<div style="grid-column:1/-1">Remarks: ${esc(p.remarks)}</div>` : ''}
        </div>
        <div class="sigs">
          <div class="sig"><div class="line">Cashier Signature</div></div>
          <div class="sig">${seal ? `<img src="${esc(seal)}" style="height:46px;object-fit:contain;" />` : ''}</div>
          <div class="sig"><div class="line">Received By (${esc(p.handedOverTo)})</div></div>
        </div>
      </div>
      <script>
        (function(){
          var imgs = Array.prototype.slice.call(document.images || []);
          if (!imgs.length) { setTimeout(function(){ window.print(); }, 150); return; }
          Promise.all(imgs.map(function(i){ return i.complete ? Promise.resolve() : new Promise(function(r){ i.onload=r; i.onerror=r; }); }))
            .then(function(){ setTimeout(function(){ window.print(); }, 150); });
        })();
      </script></body></html>
    `);
    w.document.close();
  }

  close(): void { this.dialogRef.close(); }
}
