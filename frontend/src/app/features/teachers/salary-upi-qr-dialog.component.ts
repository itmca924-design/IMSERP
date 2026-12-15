import { Component, Inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import * as QRCode from '../../shared/utils/qr-code';
import { API_BASE, SalaryPaymentDto } from './teacher.models';

export interface SalaryUpiQrDialogData {
  teacherId: string;
  teacherName: string;
  employeeCode: string;
  designation?: string;
  upiId?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankAccountHolder?: string | null;
  paymentMonth: number;
  paymentYear: number;
  monthLabel: string;
  grossAmount: number;
  arrearsAmount?: number;
  arrearsRemarks?: string;
  deductions: number;
  advanceAdjusted: number;
  netPaid: number;
  presentDays: number;
  absentDays: number;
  paymentDate: string;
  remarks?: string;
  allowEarlyDisbursal?: boolean;
}

@Component({
  selector: 'app-salary-upi-qr-dialog',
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
    MatTooltipModule
  ],
  template: `
    <div class="salary-upi-dialog">
      <!-- Strict IMSERP Dialog Header Rule: Light blue gradient header -->
      <header class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>qr_code_scanner</mat-icon>
          </div>
          <div class="header-titles">
            <h2 class="main-title">Scan &amp; Pay Staff Salary via UPI</h2>
            <p class="subtitle">
              <strong>{{ data.teacherName }}</strong> ({{ data.employeeCode }}) &bull;
              <strong>{{ data.monthLabel }}</strong> &bull; Zero Gateway Fee (0₹)
            </p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="close()" aria-label="Close dialog" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </header>

      @if (savingPayment || savingUpi) {
        <mat-progress-bar mode="indeterminate" class="dialog-loader"></mat-progress-bar>
      }

      <div class="dialog-body">
        @if (errorMsg) {
          <div class="alert-banner error">
            <mat-icon>error_outline</mat-icon>
            <span>{{ errorMsg }}</span>
          </div>
        }
        @if (infoMsg) {
          <div class="alert-banner success">
            <mat-icon>check_circle</mat-icon>
            <span>{{ infoMsg }}</span>
          </div>
        }

        <div class="upi-grid">
          <!-- Left: QR Code Display -->
          <div class="qr-panel">
            <div class="amount-badge">
              <span class="amt-label">Net Salary Payable</span>
              <span class="amt-val">₹{{ data.netPaid | number:'1.2-2' }}</span>
            </div>

            @if (qrDataUrl && activeUpiId) {
              <div class="qr-frame">
                <img [src]="qrDataUrl" alt="Staff Salary UPI QR" class="qr-img" />
              </div>
              <div class="upi-chip-row">
                <span class="upi-id-pill">
                  <mat-icon>account_balance_wallet</mat-icon>
                  <span>{{ activeUpiId }}</span>
                </span>
                <button type="button" (click)="copyUpiId()" matTooltip="Copy UPI ID" mat-icon-button class="copy-btn">
                  <mat-icon>{{ copied ? 'check' : 'content_copy' }}</mat-icon>
                </button>
              </div>
              <p class="scan-note">
                Scan with <strong>BHIM, PhonePe, Google Pay, or Paytm</strong>. Amount ₹{{ data.netPaid | number:'1.0-0' }} fills automatically.
              </p>
            } @else {
              <div class="qr-placeholder">
                <mat-icon>qr_code_2</mat-icon>
                <h4>Staff UPI ID Not Saved</h4>
                <p>Enter {{ data.teacherName }}'s UPI ID on the right and click <strong>Save &amp; Generate QR</strong>.</p>
              </div>
            }

            @if (data.bankAccountNumber || data.bankName) {
              <div class="bank-mini-card">
                <div class="bank-mini-title"><mat-icon>account_balance</mat-icon> Linked Bank A/C</div>
                <div class="bank-mini-text">{{ data.bankName || 'Bank' }} &bull; A/C: <strong>{{ data.bankAccountNumber || '—' }}</strong></div>
                @if (data.bankIfscCode) {
                  <div class="bank-mini-text">IFSC: <strong>{{ data.bankIfscCode }}</strong></div>
                }
              </div>
            }
          </div>

          <!-- Right: UPI Setup & Payment Confirmation Reactive Form -->
          <div class="form-panel">
            <form [formGroup]="upiForm" class="upi-setup-box">
              <div class="section-heading">
                <mat-icon>alternate_email</mat-icon>
                <span>1. Staff Receiver UPI ID</span>
              </div>
              <div class="upi-input-row">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="upi-field">
                  <mat-label>Staff UPI ID (VPA)</mat-label>
                  <input matInput formControlName="upiId" placeholder="e.g. name@ybl or 9876543210@sbi">
                  @if (upiForm.get('upiId')?.hasError('pattern')) {
                    <mat-error>Enter valid UPI ID (e.g. name&#64;bank)</mat-error>
                  }
                </mat-form-field>
                <button type="button" color="primary" matButton="filled" class="save-upi-btn"
                  [disabled]="savingUpi || upiForm.get('upiId')?.invalid || !upiForm.get('upiId')?.value?.trim()"
                  (click)="saveTeacherUpi()">
                  <mat-icon>qr_code</mat-icon>
                  <span>{{ activeUpiId ? 'Update QR' : 'Save & Generate QR' }}</span>
                </button>
              </div>
            </form>

            <form [formGroup]="confirmForm" (ngSubmit)="confirmAndMarkPaid()" class="confirm-box">
              <div class="section-heading">
                <mat-icon>verified</mat-icon>
                <span>2. Confirm After Transfer (Record Paid &amp; Payslip)</span>
              </div>

              <div class="confirm-fields">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Payment Date *</mat-label>
                  <input matInput type="date" formControlName="paymentDate">
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>UPI Transaction / UTR Ref No. *</mat-label>
                  <input matInput formControlName="transactionRef" placeholder="12-digit UTR e.g. 434918294012">
                  @if (confirmForm.get('transactionRef')?.touched && confirmForm.get('transactionRef')?.hasError('required')) {
                    <mat-error>Enter UTR / UPI ref after transfer</mat-error>
                  }
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-span">
                  <mat-label>Remarks</mat-label>
                  <input matInput formControlName="remarks">
                </mat-form-field>
              </div>

              <div class="salary-mini-breakdown">
                <span>Gross: <strong>₹{{ data.grossAmount | number:'1.0-0' }}</strong></span>
                <span>Deductions: <strong class="neg">-₹{{ data.deductions | number:'1.0-0' }}</strong></span>
                @if (data.advanceAdjusted > 0) {
                  <span>Adv. Adj: <strong class="neg">-₹{{ data.advanceAdjusted | number:'1.0-0' }}</strong></span>
                }
                <span>Net Paid: <strong class="pos">₹{{ data.netPaid | number:'1.0-0' }}</strong></span>
              </div>

              <div class="dialog-actions">
                <button type="button" (click)="close()" [disabled]="savingPayment" matButton="filled" class="app-button-cancel">Cancel</button>
                <button type="submit" color="primary" matButton="filled" class="confirm-paid-btn"
                  [disabled]="confirmForm.invalid || savingPayment || !activeUpiId">
                  <mat-icon>check_circle</mat-icon>
                  <span>{{ savingPayment ? 'Recording...' : 'Confirm & Mark Paid' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .salary-upi-dialog {
      display: flex;
      flex-direction: column;
      max-width: 100%;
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
    .header-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .header-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .main-title {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 700;
      color: #1e3a8a;
    }
    .subtitle {
      margin: 2px 0 0;
      font-size: 0.8rem;
      color: #3b82f6;
      strong { color: #1e40af; }
    }
    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }
    .dialog-loader {
      height: 3px;
    }
    .dialog-body {
      padding: 18px 20px 20px;
      overflow-y: auto;
      max-height: calc(90vh - 85px);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .alert-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 0.84rem;
      font-weight: 500;
      &.error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
      &.success { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }
    }
    .upi-grid {
      display: grid;
      grid-template-columns: 270px 1fr;
      gap: 18px;
      align-items: start;
    }
    .qr-panel {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      text-align: center;
    }
    .amount-badge {
      width: 100%;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      .amt-label { font-size: 0.72rem; color: #3b82f6; font-weight: 600; text-transform: uppercase; }
      .amt-val { font-size: 1.35rem; font-weight: 800; color: #1e3a8a; }
    }
    .qr-frame {
      background: #ffffff;
      padding: 10px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
    }
    .qr-img {
      width: 196px;
      height: 196px;
      display: block;
    }
    .upi-chip-row {
      display: flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
    }
    .upi-id-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 0.78rem;
      font-weight: 600;
      color: #0f172a;
      word-break: break-all;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
    }
    .copy-btn {
      width: 30px;
      height: 30px;
      color: #475569;
    }
    .scan-note {
      margin: 0;
      font-size: 0.76rem;
      color: #475569;
      line-height: 1.35;
    }
    .qr-placeholder {
      padding: 28px 12px;
      color: #64748b;
      mat-icon { font-size: 46px; width: 46px; height: 46px; color: #94a3b8; }
      h4 { margin: 8px 0 4px; color: #334155; font-size: 0.92rem; }
      p { margin: 0; font-size: 0.78rem; line-height: 1.4; }
    }
    .bank-mini-card {
      width: 100%;
      background: #ffffff;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 8px 10px;
      text-align: left;
      font-size: 0.75rem;
      color: #475569;
      .bank-mini-title {
        display: flex;
        align-items: center;
        gap: 5px;
        font-weight: 700;
        color: #1e293b;
        margin-bottom: 3px;
        mat-icon { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }
      }
      .bank-mini-text { line-height: 1.4; }
    }
    .form-panel {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .upi-setup-box, .confirm-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .section-heading {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.85rem;
      font-weight: 700;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }
    .upi-input-row {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
      .upi-field { flex: 1; min-width: 190px; }
      .save-upi-btn { height: 42px; white-space: nowrap; }
    }
    .confirm-fields {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      .full-span { grid-column: 1 / -1; }
    }
    .salary-mini-breakdown {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 16px;
      background: #f8fafc;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 0.8rem;
      color: #475569;
      .neg { color: #dc2626; }
      .pos { color: #16a34a; }
    }
    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 4px;
    }
    .confirm-paid-btn {
      font-weight: 600;
    }
    @media (max-width: 720px) {
      .upi-grid {
        grid-template-columns: 1fr;
      }
      .confirm-fields {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class SalaryUpiQrDialogComponent implements OnInit {
  private api = API_BASE;

  upiForm!: FormGroup;
  confirmForm!: FormGroup;
  activeUpiId = '';
  qrDataUrl: string | null = null;
  savingUpi = false;
  savingPayment = false;
  copied = false;
  errorMsg = '';
  infoMsg = '';

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private dialogRef: MatDialogRef<SalaryUpiQrDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SalaryUpiQrDialogData
  ) {}

  ngOnInit(): void {
    this.activeUpiId = (this.data.upiId || '').trim().toLowerCase();

    this.upiForm = this.fb.group({
      upiId: [this.activeUpiId, [Validators.pattern(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/)]]
    });

    this.confirmForm = this.fb.group({
      paymentDate: [this.data.paymentDate || new Date().toISOString().split('T')[0], Validators.required],
      transactionRef: ['', [Validators.required, Validators.minLength(4)]],
      remarks: [this.data.remarks || `UPI Salary Payout - ${this.data.monthLabel}`]
    });

    if (this.activeUpiId) {
      this.generateQr();
    }
  }

  private async generateQr(): Promise<void> {
    if (!this.activeUpiId) {
      this.qrDataUrl = null;
      return;
    }
    const payeeName = (this.data.bankAccountHolder || this.data.teacherName || 'Staff').trim();
    const note = `Salary ${this.data.monthLabel} ${this.data.employeeCode}`.trim();
    const amount = Math.max(0, Number(this.data.netPaid) || 0).toFixed(2);
    const upiUri = `upi://pay?pa=${encodeURIComponent(this.activeUpiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
    try {
      this.qrDataUrl = await QRCode.toDataURL(upiUri, { width: 280, margin: 2, errorCorrectionLevel: 'M' });
    } catch {
      this.qrDataUrl = null;
      this.errorMsg = 'Could not generate UPI QR image.';
    }
  }

  saveTeacherUpi(): void {
    const val = (this.upiForm.get('upiId')?.value || '').trim().toLowerCase();
    if (!val || this.upiForm.get('upiId')?.invalid) return;

    this.savingUpi = true;
    this.errorMsg = '';
    this.infoMsg = '';
    this.http.put<{ upiId: string; message: string }>(`${this.api}/teachers/${this.data.teacherId}/upi`, { upiId: val }).subscribe({
      next: async res => {
        this.savingUpi = false;
        this.activeUpiId = res?.upiId || val;
        this.infoMsg = 'Staff UPI ID saved & dynamic salary QR updated!';
        await this.generateQr();
      },
      error: err => {
        this.savingUpi = false;
        this.errorMsg = err?.error?.message || 'Failed to save staff UPI ID.';
      }
    });
  }

  copyUpiId(): void {
    if (!this.activeUpiId || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(this.activeUpiId).then(() => {
      this.copied = true;
      setTimeout(() => { this.copied = false; }, 1800);
    });
  }

  confirmAndMarkPaid(): void {
    if (this.confirmForm.invalid || !this.activeUpiId) {
      this.confirmForm.markAllAsTouched();
      return;
    }

    const v = this.confirmForm.value;
    this.savingPayment = true;
    this.errorMsg = '';
    this.infoMsg = '';

    const payload = {
      teacherId: this.data.teacherId,
      paymentMonth: this.data.paymentMonth,
      paymentYear: this.data.paymentYear,
      paymentDate: v.paymentDate,
      grossAmount: this.data.grossAmount,
      arrearsAmount: this.data.arrearsAmount || 0,
      arrearsRemarks: this.data.arrearsRemarks || null,
      deductions: this.data.deductions,
      advanceAdjusted: this.data.advanceAdjusted,
      netPaid: this.data.netPaid,
      paymentMode: 'UPI',
      transactionRef: (v.transactionRef || '').trim(),
      presentDays: this.data.presentDays,
      absentDays: this.data.absentDays,
      remarks: (v.remarks || '').trim(),
      allowEarlyDisbursal: this.data.allowEarlyDisbursal ?? true
    };

    this.http.post<SalaryPaymentDto>(`${this.api}/teachers/salary-payments`, payload).subscribe({
      next: payment => {
        this.savingPayment = false;
        this.dialogRef.close({ paid: true, payment, updatedUpiId: this.activeUpiId });
      },
      error: err => {
        this.savingPayment = false;
        this.errorMsg = err?.error?.message || 'Failed to record UPI salary payment.';
      }
    });
  }

  close(): void {
    this.dialogRef.close(null);
  }
}
