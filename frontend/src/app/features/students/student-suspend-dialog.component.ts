import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CoachingService } from '../../core/services/coaching.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { FeesService, StudentFeeCard } from '../../core/services/fees.service';

export interface StudentSuspendDialogData {
  student: any;
}

@Component({
  selector: 'app-student-suspend-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatProgressBarModule,
    MatTooltipModule
  ],
  template: `
    <div class="suspend-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>{{ isAlreadySuspended ? 'verified_user' : 'pause_circle' }}</mat-icon>
          </div>
          <div class="header-titles">
            <h2>{{ isAlreadySuspended ? 'Manage Student Suspension' : 'Suspend Student Temporarily' }}</h2>
            <p class="subtitle">
              <strong>{{ data.student?.studentName }}</strong>
              @if (data.student?.className || data.student?.batchName) {
                <span> · {{ data.student?.className || data.student?.batchName }}{{ data.student?.sectionName ? ' (' + data.student.sectionName + ')' : '' }}</span>
              }
              @if (data.student?.admissionNumber || data.student?.rollNumber) {
                <span> · {{ data.student?.admissionNumber || data.student?.rollNumber }}</span>
              }
            </p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="dialogRef.close()" matTooltip="Close" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Single Loader -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="dialog-loader"></mat-progress-bar>
      }

      <div class="dialog-body">
        <!-- Live Fee Ledger & Unpaid Months Insight -->
        <div class="dues-insight-card" [class.has-dues]="totalPendingBalance > 0" [class.cleared]="!loadingFee && totalPendingBalance === 0">
          <div class="dues-head">
            <div class="dues-title">
              <mat-icon>{{ totalPendingBalance > 0 ? 'account_balance_wallet' : 'check_circle' }}</mat-icon>
              <span>Live Fee Ledger Status (Before Action)</span>
            </div>
            <strong class="dues-amount">
              @if (loadingFee) {
                Checking dues...
              } @else if (totalPendingBalance > 0) {
                Pending Due: ₹{{ totalPendingBalance | number:'1.0-0' }}
              } @else {
                ₹0 Pending (All Clear)
              }
            </strong>
          </div>

          @if (!loadingFee && unpaidMonthLabels.length > 0) {
            <div class="unpaid-months-row">
              <span class="um-lbl">{{ unpaidMonthLabels.length }} Unpaid Month(s):</span>
              <div class="um-chips">
                @for (m of unpaidMonthLabels; track m) {
                  <span class="um-chip">{{ m }}</span>
                }
              </div>
            </div>
          }
        </div>

        <!-- Difference Reminder -->
        <div class="info-banner">
          <mat-icon>info</mat-icon>
          <span>
            Temporary Suspension holds daily attendance, live classes &amp; exam access without cancelling admission or issuing a TC. Pending fees remain visible in Ledger until cleared.
          </span>
        </div>

        <!-- Reactive Form -->
        <form [formGroup]="suspendForm" class="suspend-form">
          <div class="form-grid">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Suspension Reason</mat-label>
              <mat-select formControlName="suspensionReason">
                @for (r of reasons; track r.value) {
                  <mat-option [value]="r.value">{{ r.label }}</mat-option>
                }
              </mat-select>
              @if (suspendForm.get('suspensionReason')?.hasError('required')) {
                <mat-error>Reason is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Suspended From Date</mat-label>
              <input matInput type="date" formControlName="suspendedFromDate" />
              @if (suspendForm.get('suspendedFromDate')?.hasError('required')) {
                <mat-error>Start date is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Suspended Until Date (Optional)</mat-label>
              <input matInput type="date" formControlName="suspendedUntilDate" />
            </mat-form-field>
          </div>

          <div class="date-hint-badge-row">
            <span class="date-hint-badge">
              <mat-icon>schedule</mat-icon>
              <span>Leave Until Date blank for indefinite hold until manual Resume</span>
            </span>
          </div>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Office / Disciplinary / Fee Hold Remarks</mat-label>
            <textarea matInput rows="2" formControlName="suspensionRemarks" placeholder="e.g. 3 months tuition fee overdue since Oct 2026 — resume after dues clearance"></textarea>
          </mat-form-field>

          <div class="pause-fee-box" [class.pause-active]="suspendForm.get('pauseFeesDuringSuspension')?.value">
            <div class="pause-header-row">
              <mat-checkbox formControlName="pauseFeesDuringSuspension" color="primary">
                <strong>Pause Monthly Fee Generation while suspended</strong>
              </mat-checkbox>
              <span class="pause-state-pill" [class.is-paused]="suspendForm.get('pauseFeesDuringSuspension')?.value">
                {{ suspendForm.get('pauseFeesDuringSuspension')?.value ? 'Fees Paused (Checked)' : 'Billing Active (Unchecked)' }}
              </span>
            </div>

            <div class="pause-compare-grid">
              <div class="pause-mode-card" [class.selected]="!suspendForm.get('pauseFeesDuringSuspension')?.value">
                <div class="pmc-head">
                  <mat-icon>check_box_outline_blank</mat-icon>
                  <strong>Unchecked (Default — Fee Hold / Discipline)</strong>
                </div>
                <p class="pmc-text">
                  Only Attendance, Live Classes &amp; Exams stay on hold. <strong>Monthly fee invoices continue generating normally.</strong>
                </p>
                <p class="pmc-hi">
                  हाजिरी/क्लास रुकेगी, लेकिन हर महीने की फीस नियमित बनती रहेगी।
                </p>
              </div>

              <div class="pause-mode-card paused-card" [class.selected]="suspendForm.get('pauseFeesDuringSuspension')?.value">
                <div class="pmc-head">
                  <mat-icon>check_box</mat-icon>
                  <strong>Checked (Medical / Special Leave Freeze)</strong>
                </div>
                <p class="pmc-text">
                  <strong>No new monthly invoices</strong> generate (Auto-Pilot &amp; manual billing skip student) until resumed. Old dues remain intact.
                </p>
                <p class="pmc-hi">
                  सस्पेंड रहने तक नए माह की फीस नहीं बनेगी (Resume करते ही फिर शुरू होगी)।
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div class="dialog-footer">
        <div>
          @if (isAlreadySuspended) {
            <button type="button" color="primary" class="action-btn resume-btn" (click)="resumeStudent()" [disabled]="loading" matButton="filled">
              <mat-icon>play_circle</mat-icon>
              <span>Resume Student Now</span>
            </button>
          }
        </div>
        <div class="footer-right">
          <button type="button" class="action-btn cancel-btn" (click)="dialogRef.close()" [disabled]="loading" matButton="filled">
            Cancel
          </button>
          <button type="button" color="primary" class="action-btn save-btn" (click)="submitSuspension()" [disabled]="loading || suspendForm.invalid" matButton="filled">
            <mat-icon>{{ isAlreadySuspended ? 'save' : 'pause_circle' }}</mat-icon>
            <span>{{ isAlreadySuspended ? 'Update Suspension' : 'Confirm Suspend' }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .suspend-dialog-shell {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      position: relative;
    }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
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
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }

    .header-titles {
      min-width: 0;
      h2 {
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
    }

    .close-btn {
      color: #64748b;
      &:hover { color: #1e293b; }
    }

    .dialog-loader {
      position: absolute;
      top: 74px;
      left: 0;
      right: 0;
      z-index: 5;
    }

    .dialog-body {
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      max-height: 74vh;
      overflow-y: auto;
    }

    .dues-insight-card {
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;

      &.has-dues {
        background: #fff7ed;
        border-color: #fdba74;
        .dues-title { color: #9a3412; }
        .dues-amount { color: #c2410c; }
      }

      &.cleared {
        background: #f0fdf4;
        border-color: #86efac;
        .dues-title { color: #166534; }
        .dues-amount { color: #15803d; }
      }
    }

    .dues-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }

    .dues-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.82rem;
      font-weight: 700;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }

    .dues-amount {
      font-size: 0.9rem;
    }

    .unpaid-months-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px dashed rgba(194, 65, 12, 0.25);

      .um-lbl {
        font-size: 0.76rem;
        font-weight: 700;
        color: #9a3412;
      }

      .um-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }

      .um-chip {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: #ffedd5;
        color: #9a3412;
        border: 1px solid #fdba74;
      }
    }

    .info-banner {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 8px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-size: 0.78rem;
      line-height: 1.4;
      mat-icon { font-size: 18px; width: 18px; height: 18px; flex-shrink: 0; margin-top: 1px; }
    }

    .suspend-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .date-hint-badge-row {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      margin-top: -2px;
    }

    .date-hint-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 999px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      color: #475569;
      font-size: 0.74rem;
      font-weight: 600;
      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #2563eb;
      }
    }

    .full-width { width: 100%; }

    .pause-fee-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: all 0.15s ease;

      &.pause-active {
        background: #fffbeb;
        border-color: #fcd34d;
      }

      .pause-header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
      }

      .pause-state-pill {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 2px 9px;
        border-radius: 999px;
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;

        &.is-paused {
          background: #fef3c7;
          color: #92400e;
          border-color: #f59e0b;
        }
      }

      .pause-compare-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }

      .pause-mode-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 8px 10px;
        opacity: 0.75;
        transition: all 0.15s ease;

        &.selected {
          opacity: 1;
          border-color: #2563eb;
          box-shadow: 0 0 0 1px rgba(37, 99, 235, 0.18);
          background: #eff6ff;
        }

        &.paused-card.selected {
          border-color: #d97706;
          box-shadow: 0 0 0 1px rgba(217, 119, 6, 0.18);
          background: #fefce8;
        }

        .pmc-head {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 0.75rem;
          color: #0f172a;
          margin-bottom: 3px;
          mat-icon {
            font-size: 15px;
            width: 15px;
            height: 15px;
            color: #475569;
          }
        }

        .pmc-text {
          margin: 0;
          font-size: 0.72rem;
          color: #334155;
          line-height: 1.35;
        }

        .pmc-hi {
          margin: 3px 0 0;
          font-size: 0.71rem;
          color: #475569;
          line-height: 1.3;
        }
      }

      @media (max-width: 640px) {
        .pause-compare-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    }

    .dialog-footer {
      padding: 12px 20px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }

    .footer-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      display: inline-flex !important;
      align-items: center;
      gap: 6px;
    }

    .cancel-btn {
      background: #e2e8f0 !important;
      color: #334155 !important;
    }

    .save-btn {
      background: #d97706 !important;
      color: #ffffff !important;
    }

    .resume-btn {
      background: #16a34a !important;
      color: #ffffff !important;
    }

    @media (max-width: 680px) {
      .form-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `]
})
export class StudentSuspendDialogComponent implements OnInit {
  loading = false;
  loadingFee = true;
  totalPendingBalance = 0;
  unpaidMonthLabels: string[] = [];
  isAlreadySuspended = false;

  readonly reasons = [
    { value: 'Fee Hold', label: 'Fee Hold / Overdue Dues' },
    { value: 'Long Absence', label: 'Long Uninformed Absence' },
    { value: 'Discipline', label: 'Disciplinary Suspension' },
    { value: 'Parent Request', label: 'Parent Request / Medical Break' },
    { value: 'Other', label: 'Other Administrative Hold' }
  ];

  suspendForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private coachingService: CoachingService,
    private feesService: FeesService,
    private confirmDialog: ConfirmDialogService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<StudentSuspendDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: StudentSuspendDialogData
  ) {
    const st = data?.student || {};
    this.isAlreadySuspended = !!st.isSuspended;

    const istToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const fromIso = st.suspendedFromDate
      ? new Date(st.suspendedFromDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : istToday;
    const untilIso = st.suspendedUntilDate
      ? new Date(st.suspendedUntilDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : '';

    this.suspendForm = this.fb.group({
      suspensionReason: new FormControl<string>(st.suspensionReason || 'Fee Hold', [Validators.required]),
      suspendedFromDate: new FormControl<string>(fromIso, [Validators.required]),
      suspendedUntilDate: new FormControl<string>(untilIso),
      suspensionRemarks: new FormControl<string>(st.suspensionRemarks || ''),
      pauseFeesDuringSuspension: new FormControl<boolean>(!!st.pauseFeesDuringSuspension)
    });
  }

  ngOnInit(): void {
    const studentId = this.data?.student?.id;
    if (!studentId) {
      this.loadingFee = false;
      return;
    }

    this.feesService.getStudentFeeCard(studentId).subscribe({
      next: (card: StudentFeeCard) => {
        this.loadingFee = false;
        const unpaidEntries = (card.months || []).filter(
          m => (m.status === 'Due' || m.status === 'PartiallyPaid') && (m.balanceDue || 0) > 0
        );
        this.unpaidMonthLabels = unpaidEntries.map(m => {
          const shortTxt = String(m.monthShort || m.monthName || '').trim();
          const label = shortTxt.includes(String(m.calendarYear)) ? shortTxt : `${shortTxt} ${m.calendarYear}`;
          return `${label} (₹${Math.round(m.balanceDue)})`;
        });
        const monthsDueTotal = unpaidEntries.reduce((sum, m) => sum + (m.balanceDue || 0), 0);
        this.totalPendingBalance = Math.max(monthsDueTotal, card.totalBalanceDue || 0, this.data?.student?.pendingFeeDues || 0);

        if (!this.isAlreadySuspended && this.totalPendingBalance > 0 && !this.suspendForm.value.suspensionRemarks) {
          this.suspendForm.patchValue({
            suspensionReason: 'Fee Hold'
          });
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingFee = false;
        this.totalPendingBalance = Number(this.data?.student?.pendingFeeDues || 0);
        this.cdr.markForCheck();
      }
    });
  }

  submitSuspension(): void {
    if (this.suspendForm.invalid) return;
    const studentId = this.data?.student?.id;
    if (!studentId) return;

    const v = this.suspendForm.getRawValue();
    if (v.suspendedUntilDate && v.suspendedUntilDate < v.suspendedFromDate) {
      this.confirmDialog.alert('Invalid Date Range', 'Until date cannot be earlier than From date.', 'warning');
      return;
    }

    this.loading = true;
    this.cdr.markForCheck();

    this.coachingService.suspendStudent(studentId, {
      suspendedFromDate: new Date(`${v.suspendedFromDate}T00:00:00+05:30`).toISOString(),
      suspendedUntilDate: v.suspendedUntilDate ? new Date(`${v.suspendedUntilDate}T23:59:59+05:30`).toISOString() : null,
      suspensionReason: v.suspensionReason,
      suspensionRemarks: v.suspensionRemarks?.trim() || undefined,
      pauseFeesDuringSuspension: !!v.pauseFeesDuringSuspension
    }).subscribe({
      next: (res) => {
        this.loading = false;
        this.confirmDialog.alert('Student Suspended', res?.message || 'Student marked temporarily suspended.', 'success')
          .subscribe(() => this.dialogRef.close({ updated: true, suspended: true }));
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Suspension Failed', err?.error?.message || 'Unable to suspend student.', 'danger');
      }
    });
  }

  resumeStudent(): void {
    const studentId = this.data?.student?.id;
    if (!studentId) return;

    this.confirmDialog.confirm(
      'Resume Suspended Student?',
      `Lift temporary suspension for "${this.data.student.studentName}" and restore normal attendance & portal access?`,
      'primary'
    ).subscribe((confirmed) => {
      if (!confirmed) return;
      this.loading = true;
      this.cdr.markForCheck();

      this.coachingService.resumeStudent(studentId, {
        remarks: this.suspendForm.value.suspensionRemarks?.trim() || 'Suspension lifted by Admin'
      }).subscribe({
        next: (res) => {
          this.loading = false;
          this.confirmDialog.alert('Student Resumed', res?.message || 'Student restored to Active status.', 'success')
            .subscribe(() => this.dialogRef.close({ updated: true, resumed: true }));
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Resume Failed', err?.error?.message || 'Unable to resume student.', 'danger');
        }
      });
    });
  }
}
