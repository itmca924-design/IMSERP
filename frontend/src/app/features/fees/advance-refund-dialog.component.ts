import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, debounceTime, distinctUntilChanged, forkJoin, takeUntil } from 'rxjs';
import {
  AdvanceRefundStudentContext,
  FeesService,
  StudentFeeRefundDto
} from '../../core/services/fees.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

@Component({
  selector: 'app-advance-refund-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="refund-shell">
      <div class="dialog-header">
        <div class="header-icon-box">
          <mat-icon>currency_exchange</mat-icon>
        </div>
        <div class="header-titles">
          <h2 class="main-title">Advance Balance &amp; Caution Money Refund Voucher</h2>
          <p class="subtitle">
            Issue TC / Leaving Refunds from Student Advance Wallet or Caution Deposit &bull; Auto-synced with Day Book &amp; Cash Tally &bull;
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
        <div class="workspace-grid">
          <!-- Left Pane: Student Search & Selection -->
          <div class="student-picker-panel">
            <div class="panel-heading">
              <mat-icon>person_search</mat-icon>
              <span>1. Select Student / Advance Wallet</span>
            </div>

            <form [formGroup]="searchForm" class="search-form">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-w">
                <mat-label>Search Student, Adm/Roll No or Phone</mat-label>
                <mat-icon matPrefix>search</mat-icon>
                <input matInput formControlName="query" placeholder="Type name, roll, or mobile..." />
              </mat-form-field>
            </form>

            <div class="student-list">
              @if (students.length === 0 && !loading) {
                <div class="empty-note">No students matched your search in current campus.</div>
              }
              @for (st of students; track st.studentId) {
                <button
                  type="button"
                  class="stu-item"
                  [class.selected]="selectedStudent?.studentId === st.studentId"
                  (click)="selectStudent(st)">
                  <div class="stu-main">
                    <strong>{{ st.studentName }}</strong>
                    <span class="stu-meta">
                      {{ st.classOrBatchName || 'General' }}
                      @if (st.rollNumber || st.admissionNumber) {
                        &bull; {{ st.rollNumber || st.admissionNumber }}
                      }
                    </span>
                    @if (st.parentName) {
                      <span class="stu-parent">Parent: {{ st.parentName }}</span>
                    }
                  </div>
                  <div class="stu-wallet-col">
                    <div class="stu-wallet" [class.has-adv]="st.advanceBalance > 0">
                      <span>Advance Wallet</span>
                      <strong>₹{{ st.advanceBalance | number:'1.0-0' }}</strong>
                    </div>
                    <div class="stu-paid-cap" [class.has-paid]="(st.availablePaidRefundCap || 0) > 0">
                      Paid Fees: ₹{{ (st.availablePaidRefundCap || 0) | number:'1.0-0' }}
                    </div>
                  </div>
                </button>
              }
            </div>
          </div>

          <!-- Right Pane: Voucher Issue Form -->
          <div class="refund-form-panel">
            <div class="panel-heading">
              <mat-icon>receipt_long</mat-icon>
              <span>2. Issue Refund Voucher</span>
            </div>

            @if (selectedStudent) {
              <div class="selected-stu-card">
                <div class="sc-left">
                  <div class="sc-name">{{ selectedStudent.studentName }}</div>
                  <div class="sc-sub">
                    {{ selectedStudent.classOrBatchName }}
                    @if (selectedStudent.admissionNumber) { &bull; Adm: {{ selectedStudent.admissionNumber }} }
                    @if (selectedStudent.branchName) { &bull; {{ selectedStudent.branchName }} }
                  </div>
                  <div class="authority-chip" [class.admin-auth]="selectedStudent.canOverrideDiscretionaryRefund">
                    <mat-icon>{{ selectedStudent.canOverrideDiscretionaryRefund ? 'verified_user' : 'lock' }}</mat-icon>
                    <span>
                      {{ selectedStudent.canOverrideDiscretionaryRefund
                        ? 'Principal / Admin (Up to Net Paid Balance)'
                        : 'Cashier Role (Verified Advance / Caution Deposit Only)' }}
                    </span>
                  </div>
                </div>
                <div class="sc-wallets">
                  <div class="sc-wallet">
                    <span>Advance Wallet</span>
                    <strong>₹{{ selectedStudent.advanceBalance | number:'1.2-2' }}</strong>
                  </div>
                  <div class="sc-wallet paid">
                    <span>Net Paid Refundable</span>
                    <strong>₹{{ (selectedStudent.availablePaidRefundCap || 0) | number:'1.2-2' }}</strong>
                  </div>
                </div>
              </div>
            } @else {
              <div class="select-prompt">
                <mat-icon>touch_app</mat-icon>
                <span>Select a student on the left to issue an Advance Wallet or Caution Deposit refund.</span>
              </div>
            }

            <form [formGroup]="refundForm" (ngSubmit)="submitRefund()" class="voucher-form">
              <div class="form-grid-2">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Refund Type</mat-label>
                  <mat-select formControlName="refundType">
                    <mat-option value="AdvanceBalance">Advance Wallet Refund</mat-option>
                    <mat-option value="CautionDeposit">Caution Money / TC Refund</mat-option>
                  </mat-select>
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Refund Mode</mat-label>
                  <mat-select formControlName="refundMode">
                    <mat-option value="Cash">Cash Counter Payout</mat-option>
                    <mat-option value="UPI">UPI / PhonePe / GPay</mat-option>
                    <mat-option value="BankTransfer">Bank Transfer / NEFT / IMPS</mat-option>
                  </mat-select>
                </mat-form-field>
              </div>

              <div class="form-grid-2">
                <div class="amt-wrap">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-w">
                    <mat-label>Refund Amount (₹)</mat-label>
                    <input matInput type="number" min="1" step="0.01" formControlName="amount" />
                    @if (maxRefundForSelectedType > 0) {
                      <button
                        type="button"
                        matSuffix
                        class="max-fill-pill"
                        (click)="fillMaxAllowed()"
                        matTooltip="Fill maximum verified refundable balance">
                        Max ₹{{ maxRefundForSelectedType | number:'1.0-0' }}
                      </button>
                    }
                  </mat-form-field>
                </div>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Refund Date (IST)</mat-label>
                  <input matInput type="date" formControlName="refundDateIst" />
                </mat-form-field>
              </div>

              <div class="form-grid-2">
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Paid To / Recipient Name</mat-label>
                  <input matInput formControlName="recipientName" placeholder="Parent / Guardian Name" />
                </mat-form-field>

                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>UTR / Cheque / Reference No.</mat-label>
                  <input matInput formControlName="transactionRef" placeholder="Optional for Cash" />
                </mat-form-field>
              </div>

              <div class="preset-reasons">
                <span class="pr-label">Quick Reasons:</span>
                <button type="button" class="pr-chip" (click)="setReason('TC / School Leaving Full Settlement')">TC Settlement</button>
                @if (refundForm.value.refundType === 'AdvanceBalance') {
                  <button type="button" class="pr-chip" (click)="setReason('Excess Advance Fee Balance Refund to Parent')">Excess Advance</button>
                } @else {
                  <button type="button" class="pr-chip" (click)="setReason('Caution Money / Hostel Security Deposit Return')">Caution Money Return</button>
                }
              </div>

              @if (guardrailMessage) {
                <div class="guardrail-banner">
                  <mat-icon>gpp_bad</mat-icon>
                  <div class="gb-content">{{ guardrailMessage }}</div>
                </div>
              }

              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-w">
                <mat-label>Settlement / Refund Reason</mat-label>
                <input matInput formControlName="reason" placeholder="e.g. TC issued - refunding remaining advance balance" />
              </mat-form-field>

              <div class="form-actions">
                <button type="button" matButton="filled" class="app-button-cancel" (click)="close()">Close</button>
                <button
                  type="submit"
                  color="primary"
                  matButton="filled"
                  class="action-btn"
                  [disabled]="isSubmitBlocked">
                  <mat-icon>assignment_return</mat-icon>
                  <span>{{ saving ? 'Issuing Voucher...' : 'Issue Refund & Print Voucher' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        <!-- Recent Refund Vouchers Table -->
        <div class="history-wrap">
          <div class="hist-header">
            <h4>Recent Advance &amp; Caution Money Refund Vouchers ({{ history.length }})</h4>
          </div>
          <div class="table-responsive">
            <table class="hist-table">
              <thead>
                <tr>
                  <th>Voucher No</th>
                  <th>Date (IST)</th>
                  <th>Student</th>
                  <th>Type</th>
                  <th>Mode</th>
                  <th>Amount (₹)</th>
                  <th>Recipient</th>
                  <th>Reason</th>
                  <th>Voucher</th>
                </tr>
              </thead>
              <tbody>
                @if (history.length === 0) {
                  <tr>
                    <td colspan="9" class="empty-cell">No advance or caution refunds issued yet for this campus.</td>
                  </tr>
                }
                @for (r of history; track r.id) {
                  <tr>
                    <td><strong class="vno">{{ r.voucherNumber }}</strong></td>
                    <td><span [appIstDatetime]="r.refundDate" format="shortDatetime"></span></td>
                    <td>
                      <strong>{{ r.studentName }}</strong>
                      <div class="sub-cell">{{ r.classOrBatchName }}</div>
                    </td>
                    <td>
                      <span class="type-pill" [class.caution]="r.refundType === 'CautionDeposit'">
                        {{ r.refundType === 'CautionDeposit' ? 'Caution Deposit' : 'Advance Wallet' }}
                      </span>
                    </td>
                    <td>{{ r.refundMode }}</td>
                    <td class="amt-cell">-₹{{ r.amount | number:'1.2-2' }}</td>
                    <td>{{ r.recipientName || r.parentName || 'Parent' }}</td>
                    <td class="reason-cell" [matTooltip]="r.reason">{{ r.reason }}</td>
                    <td>
                      <button type="button" mat-icon-button color="primary" matTooltip="Print Official Refund Voucher" (click)="printRefundVoucher(r)">
                        <mat-icon>print</mat-icon>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .refund-shell { display: flex; flex-direction: column; max-height: 92vh; width: 100%; background: #ffffff; overflow: hidden; }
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
    .dialog-body { padding: 14px 18px; overflow-y: auto; max-height: calc(92vh - 75px); display: flex; flex-direction: column; gap: 16px; }
    .workspace-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr); gap: 14px; }
    .student-picker-panel, .refund-form-panel {
      border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 10px; min-width: 0;
    }
    .refund-form-panel { background: #ffffff; }
    .panel-heading { display: flex; align-items: center; gap: 8px; font-weight: 700; color: #1e3a8a; font-size: 0.88rem; }
    .full-w { width: 100%; }
    .student-list { max-height: 290px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 2px; }
    .empty-note { padding: 18px; text-align: center; color: #64748b; font-size: 0.82rem; }
    .stu-item {
      width: 100%; text-align: left; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 9px;
      padding: 8px 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer;
      transition: all 0.15s ease;
      &:hover { border-color: #93c5fd; background: #eff6ff; }
      &.selected { border-color: #2563eb; background: #eff6ff; box-shadow: 0 0 0 2px rgba(37,99,235,0.15); }
    }
    .stu-main {
      display: flex; flex-direction: column; gap: 2px; min-width: 0;
      strong { font-size: 0.84rem; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .stu-meta, .stu-parent { font-size: 0.72rem; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    .stu-wallet-col { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex-shrink: 0; }
    .stu-paid-cap { font-size: 0.68rem; font-weight: 600; color: #64748b; &.has-paid { color: #1d4ed8; } }
    .stu-wallet {
      flex-shrink: 0; text-align: right; padding: 4px 8px; border-radius: 7px; background: #f1f5f9; color: #475569;
      span { display: block; font-size: 0.61rem; font-weight: 700; text-transform: uppercase; white-space: nowrap; }
      strong { font-size: 0.82rem; font-weight: 800; }
      &.has-adv { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    }
    .selected-stu-card {
      background: linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%); border: 1px solid #86efac; border-radius: 10px;
      padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      .sc-name { font-size: 0.94rem; font-weight: 700; color: #064e3b; }
      .sc-sub { font-size: 0.75rem; color: #047857; }
      .authority-chip {
        display: inline-flex; align-items: center; gap: 5px; margin-top: 5px; padding: 2px 8px; border-radius: 999px;
        font-size: 0.68rem; font-weight: 700; background: #fef3c7; color: #92400e;
        mat-icon { font-size: 13px; width: 13px; height: 13px; }
        &.admin-auth { background: #dbeafe; color: #1e40af; }
      }
      .sc-wallets { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
      .sc-wallet { text-align: right; span { display: block; font-size: 0.68rem; font-weight: 700; color: #047857; } strong { font-size: 1.05rem; font-weight: 800; color: #065f46; }
        &.paid { span { color: #1e40af; } strong { color: #1e3a8a; } }
      }
    }
    .guardrail-banner {
      display: flex; align-items: flex-start; gap: 9px; padding: 9px 12px; border-radius: 9px;
      background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 0.77rem; font-weight: 600;
      mat-icon { font-size: 18px; width: 18px; height: 18px; flex-shrink: 0; margin-top: 1px; }
      .gb-content { display: flex; flex-direction: column; gap: 4px; }
      &.override-allowed { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    }
    .select-prompt {
      background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; padding: 12px;
      display: flex; align-items: center; gap: 10px; color: #64748b; font-size: 0.82rem;
    }
    .voucher-form { display: flex; flex-direction: column; gap: 10px; }
    .form-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; mat-form-field { width: 100%; min-width: 0; } }
    .preset-reasons { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; .pr-label { font-size: 0.74rem; font-weight: 600; color: #64748b; } }
    .pr-chip {
      border: 1px solid #bfdbfe; background: #eff6ff; color: #1e40af; border-radius: 999px;
      padding: 3px 10px; font-size: 0.72rem; font-weight: 600; cursor: pointer;
      &:hover { background: #dbeafe; }
    }
    .max-fill-pill {
      display: inline-flex; align-items: center; justify-content: center;
      white-space: nowrap; flex-shrink: 0; letter-spacing: normal; line-height: 1.2;
      border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8;
      border-radius: 999px; font-size: 11px; font-weight: 700;
      padding: 4px 10px; margin-right: 6px; cursor: pointer;
      &:hover { background: #dbeafe; border-color: #93c5fd; }
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
    .action-btn { border-radius: 999px !important; font-weight: 600 !important; }
    .history-wrap { display: flex; flex-direction: column; gap: 8px; }
    .hist-header h4 { margin: 0; color: #1e3a8a; font-size: 0.92rem; }
    .table-responsive { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; -webkit-overflow-scrolling: touch; }
    .hist-table { width: 100%; border-collapse: collapse; font-size: 0.8rem;
      th { background: #f8fafc; padding: 8px; text-align: left; font-weight: 700; color: #475569; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
      td { padding: 7px 8px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; }
    }
    .vno { color: #1e40af; font-family: monospace; font-size: 0.8rem; }
    .sub-cell { font-size: 0.7rem; color: #64748b; }
    .type-pill {
      display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 700;
      background: #ecfdf5; color: #047857;
      &.caution { background: #fef3c7; color: #92400e; }
    }
    .amt-cell { font-weight: 700; color: #b91c1c; }
    .reason-cell { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
    .empty-cell { text-align: center; color: #64748b; padding: 16px !important; }
    @media (max-width: 820px) {
      .workspace-grid { grid-template-columns: minmax(0, 1fr); }
      .form-grid-2 { grid-template-columns: minmax(0, 1fr); }
    }
  `]
})
export class AdvanceRefundDialogComponent implements OnInit, OnDestroy {
  searchForm: FormGroup;
  refundForm: FormGroup;
  students: AdvanceRefundStudentContext[] = [];
  history: StudentFeeRefundDto[] = [];
  selectedStudent: AdvanceRefundStudentContext | null = null;
  loading = false;
  saving = false;
  hasIssuedRefund = false;
  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    private dialogRef: MatDialogRef<AdvanceRefundDialogComponent>
  ) {
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    this.searchForm = this.fb.group({ query: [''] });
    this.refundForm = this.fb.group({
      refundType: ['AdvanceBalance', Validators.required],
      refundMode: ['Cash', Validators.required],
      amount: [null, [Validators.required, Validators.min(1)]],
      refundDateIst: [todayIst, Validators.required],
      recipientName: [''],
      transactionRef: [''],
      reason: ['', Validators.required]
    });
  }

  get maxRefundForSelectedType(): number {
    if (!this.selectedStudent) return 0;
    if (this.refundForm.value.refundType === 'AdvanceBalance') {
      return Math.max(0, Number(this.selectedStudent.advanceBalance || 0));
    }
    const paidCap = Math.max(0, Number(this.selectedStudent.availablePaidRefundCap || 0));
    if (this.selectedStudent.canOverrideDiscretionaryRefund) {
      return paidCap;
    }
    const cautionRemaining = Math.max(
      0,
      Number(this.selectedStudent.cautionPaid || 0) - Number(this.selectedStudent.alreadyCautionRefunded || 0)
    );
    return Math.min(paidCap, cautionRemaining);
  }

  get guardrailMessage(): string | null {
    if (!this.selectedStudent) return null;
    const type = this.refundForm.value.refundType;
    const amt = Number(this.refundForm.value.amount || 0);
    if (type === 'AdvanceBalance') {
      if (this.selectedStudent.advanceBalance <= 0) {
        return `${this.selectedStudent.studentName} has ₹0 Advance Wallet balance. Cannot issue Advance refund.`;
      }
      if (amt > this.selectedStudent.advanceBalance) {
        return `Advance refund (₹${amt.toLocaleString('en-IN')}) cannot exceed Advance Wallet balance (₹${this.selectedStudent.advanceBalance.toLocaleString('en-IN')}).`;
      }
      return null;
    }

    const paidCap = Number(this.selectedStudent.availablePaidRefundCap || 0);
    if (paidCap <= 0) {
      return `Blocked: ${this.selectedStudent.studentName} has ₹0 verified fee or caution deposit paid. No refund can be issued without prior paid balance.`;
    }
    const maxCap = this.maxRefundForSelectedType;
    if (amt > maxCap) {
      if (!this.selectedStudent.canOverrideDiscretionaryRefund && paidCap > maxCap) {
        return `Cashier can only refund verified Caution/Security heads (₹${maxCap.toLocaleString('en-IN')}). General fee settlement up to ₹${paidCap.toLocaleString('en-IN')} requires Principal / Admin role.`;
      }
      return `Blocked: Refund amount ₹${amt.toLocaleString('en-IN')} exceeds verified refundable balance (₹${maxCap.toLocaleString('en-IN')}).`;
    }
    return null;
  }

  get isSubmitBlocked(): boolean {
    if (this.saving || !this.selectedStudent || this.refundForm.invalid) return true;
    const amt = Number(this.refundForm.value.amount || 0);
    if (amt <= 0) return true;
    const maxCap = this.maxRefundForSelectedType;
    return maxCap <= 0 || amt > maxCap;
  }

  ngOnInit(): void {
    this.loadData('');
    this.searchForm.get('query')!.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(q => this.loadStudentsOnly(q || ''));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(query: string): void {
    this.loading = true;
    const branchId = this.authService.selectedBranchId() || null;
    forkJoin({
      students: this.feesService.getAdvanceRefundStudents(query, branchId),
      history: this.feesService.getAdvanceRefundHistory(branchId)
    }).subscribe({
      next: ({ students, history }) => {
        this.students = students || [];
        this.history = history || [];
        if (!this.selectedStudent && this.students.length > 0 && this.students[0].advanceBalance > 0) {
          this.selectStudent(this.students[0]);
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: err => {
        this.loading = false;
        this.cdr.detectChanges();
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not load advance refund data.', 'danger');
      }
    });
  }

  loadStudentsOnly(query: string): void {
    const branchId = this.authService.selectedBranchId() || null;
    this.feesService.getAdvanceRefundStudents(query, branchId).subscribe({
      next: list => { this.students = list; }
    });
  }

  selectStudent(st: AdvanceRefundStudentContext): void {
    this.selectedStudent = st;
    const patch: Record<string, any> = {
      recipientName: st.parentName || st.studentName
    };
    if (st.advanceBalance > 0) {
      patch['refundType'] = 'AdvanceBalance';
      patch['amount'] = st.advanceBalance;
    } else {
      patch['refundType'] = 'CautionDeposit';
      patch['amount'] = null;
    }
    this.refundForm.patchValue(patch);
  }

  fillMaxAllowed(): void {
    const maxCap = this.maxRefundForSelectedType;
    if (maxCap > 0) {
      this.refundForm.patchValue({ amount: maxCap });
    }
  }

  setReason(text: string): void {
    this.refundForm.patchValue({ reason: text });
  }

  submitRefund(): void {
    if (!this.selectedStudent || this.refundForm.invalid) return;
    const v = this.refundForm.value;
    const amt = Number(v.amount || 0);

    if (v.refundType === 'AdvanceBalance' && amt > this.selectedStudent.advanceBalance) {
      this.confirmDialog.alert(
        'Insufficient Advance Balance',
        `${this.selectedStudent.studentName} has only ₹${this.selectedStudent.advanceBalance.toLocaleString('en-IN')} in their Advance Wallet.`,
        'warning'
      );
      return;
    }

    this.saving = true;
    this.feesService.issueAdvanceRefund({
      studentId: this.selectedStudent.studentId,
      refundType: v.refundType,
      amount: amt,
      refundMode: v.refundMode,
      transactionRef: v.transactionRef || null,
      recipientName: v.recipientName || null,
      reason: v.reason,
      refundDateIst: v.refundDateIst || null
    }).subscribe({
      next: rec => {
        this.saving = false;
        this.hasIssuedRefund = true;
        this.history = [rec, ...this.history.filter(x => x.id !== rec.id)];
        this.students = this.students.map(s =>
          s.studentId === rec.studentId ? { ...s, advanceBalance: rec.remainingAdvanceBalance } : s
        );
        if (this.selectedStudent && this.selectedStudent.studentId === rec.studentId) {
          this.selectedStudent = { ...this.selectedStudent, advanceBalance: rec.remainingAdvanceBalance };
        }
        this.refundForm.patchValue({
          amount: rec.remainingAdvanceBalance > 0 ? rec.remainingAdvanceBalance : null,
          transactionRef: '',
          reason: ''
        });
        this.cdr.detectChanges();
        this.loadData(this.searchForm.value.query || '');
        this.confirmDialog.confirm(
          'Refund Voucher Issued',
          `Voucher ${rec.voucherNumber} for ₹${rec.amount.toLocaleString('en-IN')} (${rec.refundMode}) issued successfully. Would you like to print the Official Refund Voucher now?`,
          'Print Voucher',
          'Done'
        ).subscribe(ok => {
          if (ok) this.printRefundVoucher(rec);
        });
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Refund Failed', err?.error?.message || 'Could not issue refund voucher.', 'danger');
      }
    });
  }

  printRefundVoucher(r: StudentFeeRefundDto): void {
    const instituteName = this.authService.getInstituteName() || '';
    const logoUrl = this.authService.getInstituteLogoUrl() || '';
    const sealUrl = this.authService.getOfficialSealUrl() || '';
    const sigUrl = this.authService.getDigitalSignatureUrl() || '';
    const user = this.authService.currentUser();
    const branch = user?.branches?.find(b => b.id === this.authService.selectedBranchId()) || user?.branches?.[0];
    const branchLine = [r.branchName || branch?.name, branch?.address].filter(Boolean).join(' • ');
    const istDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date(r.refundDate));

    const typeTitle = r.refundType === 'CautionDeposit'
      ? 'CAUTION MONEY / SECURITY REFUND VOUCHER'
      : 'ADVANCE BALANCE REFUND & SETTLEMENT VOUCHER';

    const w = window.open('', '_blank', 'width=880,height=720');
    if (!w) return;

    w.document.write(`
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Refund Voucher - ${this.esc(r.voucherNumber)}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 24px; background: #fff; }
          .voucher { max-width: 780px; margin: 0 auto; border: 2px solid #1e3a8a; border-radius: 10px; padding: 20px 24px; }
          .hdr { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #bfdbfe; padding-bottom: 12px; }
          .logo { width: 58px; height: 58px; object-fit: contain; border-radius: 8px; }
          .inst h1 { margin: 0; font-size: 20px; color: #1e3a8a; text-transform: uppercase; }
          .inst p { margin: 3px 0 0; font-size: 12px; color: #475569; }
          .vtitle { margin: 14px 0; text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-weight: 800; padding: 7px; border-radius: 6px; letter-spacing: 0.5px; font-size: 13px; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; font-size: 13px; margin-bottom: 14px; }
          .meta-row { display: flex; justify-content: space-between; border-bottom: 1px dashed #e2e8f0; padding: 4px 0; }
          .meta-row span { color: #64748b; }
          .amt-box { background: #fef2f2; border: 1.5px solid #fecaca; border-radius: 8px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; margin: 12px 0; }
          .amt-box .lbl { font-size: 12px; color: #991b1b; font-weight: 700; text-transform: uppercase; }
          .amt-box .val { font-size: 22px; font-weight: 800; color: #991b1b; }
          .reason-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; font-size: 13px; margin-bottom: 22px; }
          .sigs { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px; padding-top: 12px; }
          .sig-col { text-align: center; width: 32%; font-size: 12px; color: #334155; }
          .sig-line { border-top: 1px solid #64748b; margin-top: 38px; padding-top: 4px; font-weight: 600; }
          .seal-img { height: 52px; object-fit: contain; display: block; margin: 0 auto 4px; }
          @media print { body { margin: 8mm; } }
        </style>
      </head>
      <body>
        <div class="voucher">
          <div class="hdr">
            ${logoUrl ? `<img class="logo" src="${this.esc(logoUrl)}" />` : ''}
            <div class="inst">
              <h1>${this.esc(instituteName)}</h1>
              ${branchLine ? `<p>${this.esc(branchLine)}</p>` : ''}
            </div>
          </div>
          <div class="vtitle">${typeTitle}</div>
          <div class="meta-grid">
            <div class="meta-row"><span>Voucher No:</span><strong>${this.esc(r.voucherNumber)}</strong></div>
            <div class="meta-row"><span>Date &amp; Time (IST):</span><strong>${this.esc(istDate)}</strong></div>
            <div class="meta-row"><span>Student Name:</span><strong>${this.esc(r.studentName)}</strong></div>
            <div class="meta-row"><span>Class / Batch:</span><strong>${this.esc(r.classOrBatchName || 'General')}</strong></div>
            <div class="meta-row"><span>Adm / Roll No:</span><strong>${this.esc(r.rollNumber || r.admissionNumber || 'N/A')}</strong></div>
            <div class="meta-row"><span>Paid To:</span><strong>${this.esc(r.recipientName || r.parentName || 'Parent')}</strong></div>
            <div class="meta-row"><span>Payout Mode:</span><strong>${this.esc(r.refundMode)}</strong></div>
            <div class="meta-row"><span>Reference / UTR:</span><strong>${this.esc(r.transactionRef || 'Counter Settlement')}</strong></div>
          </div>
          <div class="amt-box">
            <div>
              <div class="lbl">Refund Amount Disbursed</div>
              <div style="font-size:12px;color:#475569;margin-top:2px;">Remaining Advance Wallet Balance: ₹${r.remainingAdvanceBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            <div class="val">₹${r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          </div>
          <div class="reason-box">
            <strong>Particulars / Settlement Reason:</strong> ${this.esc(r.reason)}
          </div>
          <div class="sigs">
            <div class="sig-col">
              <div class="sig-line">Receiver / Parent Signature</div>
            </div>
            <div class="sig-col">
              ${sealUrl ? `<img class="seal-img" src="${this.esc(sealUrl)}" />` : ''}
              <div style="font-size:11px;color:#64748b;">Prepared by: ${this.esc(r.refundedBy)}</div>
            </div>
            <div class="sig-col">
              ${sigUrl ? `<img class="seal-img" src="${this.esc(sigUrl)}" />` : ''}
              <div class="sig-line">Authorized Accounts Signatory</div>
            </div>
          </div>
        </div>
        <script>
          (function() {
            var imgs = Array.prototype.slice.call(document.images || []);
            if (!imgs.length) { setTimeout(function(){ window.print(); }, 150); return; }
            Promise.all(imgs.map(function(img) {
              if (img.complete) return Promise.resolve();
              return new Promise(function(res) { img.onload = res; img.onerror = res; });
            })).then(function() { setTimeout(function(){ window.print(); }, 150); });
          })();
        </script>
      </body>
      </html>
    `);
    w.document.close();
  }

  private esc(s: string): string {
    return (s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
  }

  close(): void { this.dialogRef.close(this.hasIssuedRefund); }
}
