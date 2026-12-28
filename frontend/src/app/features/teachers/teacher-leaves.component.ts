import { Component, OnInit, Inject, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { MatDialog, MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule, provideNativeDateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import {
  API_BASE,
  AttendanceSettingsDto,
  TeacherDto,
  LeaveDto,
  TeacherAttendanceRegularizationDto,
  TeacherLeaveBalancesSummaryDto,
  LeavePolicySettingsDto,
  HolidayDto
} from './teacher.models';
import { isWeeklyOffDate } from '../../shared/utils/weekly-off.util';
import {
  ApplyTeacherRegularizationDialogComponent,
  ReviewTeacherRegularizationDialogComponent
} from './teacher-regularization-dialog.component';
import {
  RequestLeaveCancellationDialogComponent,
  ReviewLeaveCancellationDialogComponent
} from './teacher-leave-cancel-dialog.component';
import { LeavePolicySettingsDialogComponent } from './leave-policy-settings-dialog.component';

// ═══════════════════════════════════════════════════════════════════
// REJECT TEACHER LEAVE DIALOG
// ═══════════════════════════════════════════════════════════════════
@Component({
  selector: 'app-reject-teacher-leave-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="fd-dialog-sm">
      <div class="fd-dialog-header">
        <div class="fd-dialog-icon">
          <mat-icon>cancel</mat-icon>
        </div>
        <div class="fd-dialog-title-group">
          <h2 class="fd-dialog-title">Reject Faculty Leave Request</h2>
          <span class="fd-dialog-sub">{{data.teacherName}} ({{data.employeeCode}}) — <strong>{{data.leaveType}}</strong></span>
        </div>
        <button class="fd-dialog-close" (click)="cancel()" mat-icon-button><mat-icon>close</mat-icon></button>
      </div>
    
      <div class="fd-dialog-body">
        <div class="rejection-notice">
          <mat-icon>info</mat-icon>
          <div>
            <strong>Rejection Reason Required:</strong> Please specify the cause for rejecting this faculty leave application. This reason will be recorded and visible to the faculty member.
          </div>
        </div>
    
        <div class="quick-causes">
          <div class="quick-causes-label">Common Rejection Reasons:</div>
          <div class="causes-chips">
            <button type="button" class="cause-chip" (click)="setReason('No substitute faculty available for assigned lectures')" matButton="filled">
              👨‍🏫 No Substitute Available
            </button>
            <button type="button" class="cause-chip" (click)="setReason('Scheduled school examination / assessmentduty')" matButton="filled">
              📝 Exam Duty Scheduled
            </button>
            <button type="button" class="cause-chip" (click)="setReason('Exceeded permissible casual / medical leave limit')" matButton="filled">
              ⚠️ Leave Quota Exceeded
            </button>
            <button type="button" class="cause-chip" (click)="setReason('Short notice / Prior approval required')" matButton="filled">
              ⏱️ Short Notice
            </button>
          </div>
        </div>
    
        <mat-form-field appearance="outline" class="fd-field-full">
          <mat-label>Rejection Reason / Cause *</mat-label>
          <textarea matInput [(ngModel)]="reason" rows="3" placeholder="Explain the reason for rejecting this leave..."></textarea>
          @if (!reason.trim()) {
            <mat-hint class="rejection-error-hint">
              * Please enter or select a rejection reason before rejecting
            </mat-hint>
          }
        </mat-form-field>
      </div>
    
      <div class="fd-dialog-footer">
        <button (click)="cancel()" matButton="filled" class="app-button-cancel">Cancel</button>
        <button color="warn" (click)="confirm()" [disabled]="saving || !reason.trim()" matButton="filled">
          <mat-icon>block</mat-icon>
          {{saving ? 'Rejecting...' : 'Reject Leave Application'}}
        </button>
      </div>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .fd-dialog-sm { width: 100%; max-width: 480px; box-sizing: border-box; }
    .fd-dialog-header {
      display: flex; align-items: center; gap: 14px; padding: 20px 24px 14px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .fd-dialog-icon {
      background: #ef4444; color: #fff; border-radius: 10px; width: 44px; height: 44px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(239,68,68,0.25); flex-shrink: 0;
    }
    .fd-dialog-title { color: #1e3a8a; font-weight: 700; font-size: 1.05rem; margin: 0; line-height: 1.2; }
    .fd-dialog-sub { color: #3b82f6; font-size: 0.82rem; }
    .fd-dialog-sub strong { color: #1e40af; }
    .fd-dialog-title-group { flex: 1; min-width: 0; }
    .fd-dialog-close { color: #64748b; margin-left: auto; flex-shrink: 0; }
    .fd-dialog-body { padding: 18px 24px; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; }
    .fd-dialog-footer { display: flex; gap: 12px; justify-content: flex-end; padding: 14px 24px; border-top: 1px solid #e2e8f0; }
    .fd-field-full { width: 100%; display: block; }

    .rejection-notice {
      display: flex; gap: 10px; align-items: flex-start;
      background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px;
      padding: 10px 14px; color: #991b1b; font-size: 0.82rem; line-height: 1.4;
    }
    .rejection-notice mat-icon { font-size: 18px; width: 18px; height: 18px; color: #dc2626; flex-shrink: 0; margin-top: 1px; }

    .quick-causes-label {
      font-size: 0.76rem; font-weight: 600; color: #64748b;
      text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 6px;
    }
    .causes-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .cause-chip {
      background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 16px;
      padding: 4px 10px; font-size: 0.76rem; color: #334155; cursor: pointer;
      transition: all 0.15s ease; white-space: nowrap;
    }
    .cause-chip:hover { background: #fee2e2; border-color: #fca5a5; color: #991b1b; }
    .rejection-error-hint { color: #dc2626; font-size: 0.75rem; font-weight: 500; }

    @media (max-width: 520px) {
      .fd-dialog-header { padding: 14px 16px 12px; gap: 10px; }
      .fd-dialog-icon { width: 36px; height: 36px; }
      .fd-dialog-title { font-size: 0.95rem; }
      .fd-dialog-body { padding: 14px 16px; gap: 10px; }
      .fd-dialog-footer { padding: 10px 16px; gap: 8px; }
      .fd-dialog-footer button { flex: 1 1 auto; }
    }
  `]
})
export class RejectTeacherLeaveDialogComponent {
  saving = false;
  reason = '';

  constructor(
    private dialogRef: MatDialogRef<RejectTeacherLeaveDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { id: string; teacherName: string; employeeCode: string; leaveType: string },
    private http: HttpClient
  ) {}

  setReason(r: string) { this.reason = r; }

  confirm() {
    if (!this.reason.trim()) return;
    this.saving = true;
    this.http.put(`${API_BASE}/teachers/leaves/${this.data.id}/approve`, {
      approve: false,
      rejectionReason: this.reason.trim()
    }).subscribe({
      next: () => { this.saving = false; this.dialogRef.close(true); },
      error: () => { this.saving = false; }
    });
  }

  cancel() { this.dialogRef.close(false); }
}

// ═══════════════════════════════════════════════════════════════════
// APPLY TEACHER LEAVE DIALOG
// ═══════════════════════════════════════════════════════════════════
@Component({
  selector: 'app-apply-teacher-leave-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule
  ],
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'en-IN' }
  ],
  template: `
    <div class="fd-dialog-md">
      <div class="fd-dialog-header">
        <div class="fd-dialog-icon">
          <mat-icon>beach_access</mat-icon>
        </div>
        <div class="fd-dialog-title-group">
          <h2 class="fd-dialog-title">{{dialogTitle}}</h2>
          <span class="fd-dialog-sub">{{dialogSub}}</span>
        </div>
        <button class="fd-dialog-close" (click)="cancel()" mat-icon-button><mat-icon>close</mat-icon></button>
      </div>
    
      <form [formGroup]="form" (ngSubmit)="submit()">
        <div class="fd-dialog-body">
    
          <!-- Option B: Smart Mode Switcher for HR & Staff Managers -->
          @if (hasLinkedProfile && !isTeacherSelf) {
            <div class="apply-mode-switcher">
              <button type="button" class="mode-btn" [class.active]="applyMode === 'self'" (click)="setMode('self')" matButton="filled">
                <mat-icon>person</mat-icon>
                <span>Apply for Myself ({{myProfile?.fullName?.split(' ')?.[0] || 'Self'}})</span>
              </button>
              <button type="button" class="mode-btn" [class.active]="applyMode === 'behalf'" (click)="setMode('behalf')" matButton="filled">
                <mat-icon>groups</mat-icon>
                <span>On Behalf of Faculty Member</span>
              </button>
            </div>
          }
    
          <!-- Self Profile Banner: When Teacher applies OR HR applies for self -->
          @if (applyMode === 'self' && myProfile) {
            <div class="profile-strip self-active">
              <div class="profile-avatar"><mat-icon>account_circle</mat-icon></div>
              <div class="profile-info">
                <div class="profile-name">{{myProfile.fullName}}</div>
                <div class="profile-meta">
                  <span>Code: <strong>{{userEmployeeCode}}</strong></span>
                  @if (myProfile.department) {
                    <span>Dept: <strong>{{myProfile.department}}</strong></span>
                  }
                  @if (myProfile.designation) {
                    <span>Role: <strong>{{myProfile.designation}}</strong></span>
                  }
                </div>
                @if (!isTeacherSelf) {
                  <div class="self-sub-note">
                    <mat-icon>verified_user</mat-icon>
                    <span>HR Personal Application • Forwarded to School Admin / Director for sanction</span>
                  </div>
                }
              </div>
            </div>
          }
    
          <!-- Faculty Member Dropdown: When Admin OR applying on behalf -->
          @if (applyMode === 'behalf') {
            <mat-form-field appearance="outline" class="fd-field-full">
              <mat-label>Select Faculty Member</mat-label>
              <mat-select formControlName="teacherId">
                @for (t of otherTeachers; track t) {
                  <mat-option [value]="t.id">
                    {{t.fullName}} ({{t.employeeCode}}){{t.department ? ' — ' + t.department : ''}}
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
    
          <!-- Live Leave Quota Balances Strip -->
          @if (leaveBalances) {
            <div class="quota-ledger-strip">
              <div class="quota-header-row">
                <span class="quota-title"><mat-icon>account_balance_wallet</mat-icon> Live Leave Balance:</span>
                <span class="quota-sub">Session entitlement & monthly accrual</span>
              </div>
              <div class="quota-chips-grid">
                @for (b of leaveBalances.balances; track b) {
                  <div
                    class="quota-chip"
                    [class.active-type]="form.get('leaveType')?.value === b.leaveType"
                    [class.low-bal]="b.availableBalance <= 2 && b.leaveType !== 'UnpaidLeave'"
                    [class.zero-bal]="b.availableBalance <= 0 && b.leaveType !== 'UnpaidLeave'"
                    (click)="selectLeaveType(b.leaveType)">
                    <span class="chip-label">{{b.leaveType === 'CasualLeave' ? 'Casual (CL)' : (b.leaveType === 'SickLeave' ? 'Sick (SL)' : (b.leaveType === 'EarnedLeave' ? 'Earned (EL)' : 'LWP (Unpaid)'))}}</span>
                    <span class="chip-val">{{b.leaveType === 'UnpaidLeave' ? 'Unlimited' : (b.availableBalance + ' Left')}}</span>
                  </div>
                }
              </div>
            </div>
          }
    
          <!-- Conflict / Backend Error Banner -->
          @if (backendError) {
            <div class="conflict-error-banner">
              <mat-icon>error_outline</mat-icon>
              <div>
                <strong>Action Blocked:</strong> {{backendError}}
              </div>
            </div>
          }
    
          <div class="leave-controls-grid">
            <mat-form-field appearance="outline" class="leave-type-col">
              <mat-label>Leave Type</mat-label>
              <mat-select formControlName="leaveType">
                <mat-option value="CasualLeave">Casual Leave (CL)</mat-option>
                <mat-option value="SickLeave">Sick Leave (SL)</mat-option>
                <mat-option value="EarnedLeave">Earned Leave (EL)</mat-option>
                <mat-option value="UnpaidLeave">Unpaid Leave (LWP)</mat-option>
                <mat-option value="EmergencyLeave">Emergency Leave</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="leave-range-col">
              <mat-label>Leave Duration (From – To)</mat-label>
              <mat-date-range-input [rangePicker]="leaveRangePicker" [min]="minSelectableDate">
                <input matStartDate formControlName="fromDate" placeholder="Start Date" (dateChange)="calcDays()" />
                <input matEndDate formControlName="toDate" placeholder="End Date" (dateChange)="calcDays()" />
              </mat-date-range-input>
              <mat-datepicker-toggle matIconSuffix [for]="leaveRangePicker"></mat-datepicker-toggle>
              <mat-date-range-picker #leaveRangePicker></mat-date-range-picker>
              <mat-hint>DD/MM/YYYY – DD/MM/YYYY (Pick range on calendar)</mat-hint>
            </mat-form-field>
          </div>

          <!-- Quick Preset Selector -->
          <div class="quick-preset-bar">
            <span class="preset-label"><mat-icon>bolt</mat-icon> Quick Range:</span>
            <div class="preset-chips-wrap">
              <button type="button" class="preset-btn" (click)="setPreset('today')">Today (1d)</button>
              <button type="button" class="preset-btn" (click)="setPreset('tomorrow')">Tomorrow (1d)</button>
              <button type="button" class="preset-btn" (click)="setPreset('next2days')">Next 2 Days</button>
              <button type="button" class="preset-btn" (click)="setPreset('next3days')">Next 3 Days</button>
              <button type="button" class="preset-btn" (click)="setPreset('thisWeek')">Rest of Week</button>
            </div>
          </div>
    
          <!-- Date Validation Error Banner -->
          @if (form.hasError('dateRangeInvalid')) {
            <div class="date-error-banner">
              <mat-icon>warning</mat-icon>
              <span><strong>Invalid Date Range:</strong> "To Date" must be on or after "From Date".</span>
            </div>
          }

          <!-- Past Month Restriction Error Banner -->
          @if (isPastMonthSelected) {
            <div class="past-month-error-banner">
              <mat-icon>history_toggle_off</mat-icon>
              <div class="past-month-text">
                <strong>Past Month Restriction (बीता हुआ महीना):</strong>
                <span>
                  <strong>{{selectedMonthName}}</strong> का महीना समाप्त हो चुका है और उपस्थिति रजिस्टर लॉक/क्लोज्ड है। 
                  बीते हुए महीने की लीव अप्लाई नहीं की जा सकती। यदि कोई अनुपस्थिति ठीक करनी है, तो कृपया 
                  <strong>Attendance Regularization (उपस्थिति नियमितीकरण)</strong> का उपयोग करें।
                </span>
              </div>
            </div>
          }
    
          <!-- SMART HOLIDAY & WEEK-OFF REMINDER BANNER -->
          @if ((holidaysInRange.length > 0 || sundaysInRange.length > 0) && !form.hasError('dateRangeInvalid') && calendarDays > 0) {
            <div class="holiday-reminder-card">
              <div class="reminder-header">
                <div class="reminder-icon-box">
                  <mat-icon>celebration</mat-icon>
                </div>
                <div class="reminder-text-group">
                  <div class="reminder-heading">Holiday & Week-Off Notice</div>
                  <div class="reminder-subheading">
                    These days will not be <strong>deducted from your leave quota</strong> due to school holidays / weekly offs:
                  </div>
                </div>
              </div>
              <!-- List of detected holidays & Sundays -->
              <div class="reminder-dates-grid">
                @for (h of holidaysInRange; track h) {
                  <div class="date-pill holiday-pill">
                    <span class="pill-badge pill-holiday">🏖️ Holiday</span>
                    <span class="pill-date">{{h.date | date:'dd MMM (EEE)'}}:</span>
                    <strong class="pill-name">{{h.title}}</strong>
                  </div>
                }
                @for (s of sundaysInRange; track s) {
                  <div class="date-pill sunday-pill">
                    <span class="pill-badge pill-sunday">☀️ Week-Off</span>
                    <span class="pill-date">{{s | date:'dd MMM'}}:</span>
                    <strong class="pill-name">{{s | date:'EEEE'}}</strong>
                  </div>
                }
              </div>
              <!-- Calculation Breakdown Formula -->
              <div class="breakdown-strip">
                <div class="b-item">
                  <span class="b-lbl">Total Span</span>
                  <span class="b-val">{{calendarDays}} Days</span>
                </div>
                <span class="b-math">−</span>
                <div class="b-item">
                  <span class="b-lbl">Holidays & Weekly Offs</span>
                  <span class="b-val text-exempt">{{holidaysInRange.length + sundaysInRange.length}} Days Exempt</span>
                </div>
                <span class="b-math">=</span>
                <div class="b-item b-final">
                  <span class="b-lbl">Actual Leave Deducted</span>
                  <span class="b-val text-primary">{{deductibleDays}} Working Day(s)</span>
                </div>
              </div>
            </div>
          }
    
          <!-- Notice if entire range is holidays/Sundays -->
          @if (calendarDays > 0 && deductibleDays === 0 && !form.hasError('dateRangeInvalid')) {
            <div class="zero-deductible-notice">
              <mat-icon>info</mat-icon>
              <span>All selected dates fall on official holidays / weekly offs. Therefore, <strong>0 days</strong> will be deducted from your leave quota.</span>
            </div>
          }
    
          <!-- Total Duration Badge & Live Quota Match -->
          @if (calendarDays > 0 && !form.hasError('dateRangeInvalid')) {
            <div class="days-badge-wrap" [class.badge-danger]="isInsufficientBalance">
              <mat-icon [style.color]="isInsufficientBalance ? '#dc2626' : '#2563eb'" style="font-size:16px;width:16px;height:16px;">
                {{isInsufficientBalance ? 'warning' : 'date_range'}}
              </mat-icon>
              <span>Net Leave Count: <strong>{{deductibleDays}} Working Day(s)</strong></span>
              @if (calendarDays !== deductibleDays) {
                <span class="cal-span-sub">({{calendarDays}} calendar days span)</span>
              }
              @if (currentAvailableBalance !== null) {
                <span class="balance-limit-text">
                  • Quota Balance: <strong>{{currentAvailableBalance}} Day(s)</strong>
                </span>
              }
            </div>
          }
    
          <!-- Prominent Quota Exceeded Warning Banner -->
          @if (isInsufficientBalance) {
            <div class="quota-exceeded-banner">
              <div class="banner-top">
                <mat-icon>block</mat-icon>
                <div class="banner-msg">
                  <strong>Insufficient {{selectedLeaveTypeName}} Balance!</strong>
                  <p>
                    Aapke paas sirf <strong>{{currentAvailableBalance}} din</strong> bache hain, lekin aapne <strong>{{totalDays}} din</strong> select kiya hai (Excess: <strong>{{balanceShortfall}} din</strong>).
                  </p>
                </div>
              </div>
              <div class="banner-actions">
                <button type="button" class="btn-switch-unpaid" (click)="switchToUnpaid()" matButton="filled">
                  <mat-icon>swap_horiz</mat-icon>
                  <span>Switch to Unpaid Leave (LWP)</span>
                </button>
                <span class="or-text">or adjust From/To dates to maximum {{currentAvailableBalance}} day(s)</span>
              </div>
            </div>
          }
    
          <mat-form-field appearance="outline" class="fd-field-full">
            <mat-label>Reason for Leave</mat-label>
            <textarea matInput formControlName="reason" rows="3" placeholder="Provide medical reason, personal emergency, family function, etc..."></textarea>
          </mat-form-field>
        </div>
    
        <div class="fd-dialog-footer">
          <button type="button" (click)="cancel()" matButton="filled" class="app-button-cancel">Cancel</button>
          <button color="primary" type="submit" [disabled]="form.invalid || isInsufficientBalance || isPastMonthSelected || saving" matButton="filled">
            <mat-icon>{{isPastMonthSelected ? 'block' : (isInsufficientBalance ? 'block' : 'send')}}</mat-icon>
            {{saving ? 'Submitting...' : (isPastMonthSelected ? 'Past Month Blocked' : (isInsufficientBalance ? 'Insufficient Balance' : 'Submit Application'))}}
          </button>
        </div>
      </form>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .fd-dialog-md { width: 100%; max-width: 680px; box-sizing: border-box; }
    .fd-dialog-header {
      display: flex; align-items: center; gap: 14px; padding: 20px 24px 14px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .fd-dialog-icon {
      background: #2563eb; color: #fff; border-radius: 10px; width: 44px; height: 44px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25); flex-shrink: 0;
    }
    .fd-dialog-title { color: #1e3a8a; font-weight: 700; font-size: 1.05rem; margin: 0; }
    .fd-dialog-sub { color: #3b82f6; font-size: 0.82rem; margin-top: 2px; }
    .fd-dialog-title-group { flex: 1; min-width: 0; }
    .fd-dialog-close { color: #64748b; margin-left: auto; flex-shrink: 0; }
    .fd-dialog-body { padding: 18px 24px; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; }
    .fd-dialog-footer { display: flex; gap: 12px; justify-content: flex-end; padding: 14px 24px; border-top: 1px solid #e2e8f0; }
    .fd-field-full { width: 100%; display: block; }
    .form-row { display: flex; gap: 12px; flex-wrap: wrap; }
    .form-col { flex: 1; min-width: 140px; }

    .leave-controls-grid {
      display: grid;
      grid-template-columns: 210px 1fr;
      gap: 12px;
      align-items: flex-start;
    }
    .leave-type-col { width: 100%; }
    .leave-range-col { width: 100%; }

    @media (max-width: 600px) {
      .leave-controls-grid {
        grid-template-columns: 1fr;
      }
    }

    .quick-preset-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 6px 12px;
      margin-top: -6px;
    }
    .preset-label {
      font-size: 0.74rem;
      font-weight: 700;
      color: #475569;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .preset-label mat-icon { font-size: 15px; width: 15px; height: 15px; color: #f59e0b; }
    .preset-chips-wrap {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .preset-btn {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 3px 9px;
      font-size: 0.72rem;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .preset-btn:hover {
      background: #eff6ff;
      border-color: #3b82f6;
      color: #1d4ed8;
    }

    .past-month-error-banner {
      background: #fff1f2;
      border: 1px solid #fecdd3;
      border-left: 4px solid #e11d48;
      border-radius: 8px;
      padding: 10px 14px;
      display: flex;
      gap: 10px;
      align-items: flex-start;
      color: #9f1239;
    }
    .past-month-error-banner mat-icon {
      font-size: 20px;
      width: 20px;
      height: 20px;
      color: #e11d48;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .past-month-text {
      font-size: 0.82rem;
      line-height: 1.4;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .quota-ledger-strip {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .quota-header-row {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px;
    }
    .quota-title {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 0.78rem; font-weight: 700; color: #1e40af; text-transform: uppercase; letter-spacing: 0.3px;
    }
    .quota-title mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
    .quota-sub { font-size: 0.72rem; color: #64748b; }
    .quota-chips-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }
    .quota-chip {
      background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px;
      padding: 8px 10px; display: flex; flex-direction: column; cursor: pointer;
      transition: all 0.15s ease; min-width: 0;
    }
    .quota-chip:hover { border-color: #93c5fd; background: #eff6ff; }
    .quota-chip.active-type {
      background: #eff6ff; border-color: #3b82f6; box-shadow: 0 0 0 1px #3b82f6;
    }
    .quota-chip .chip-label { font-size: 0.74rem; color: #64748b; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .quota-chip .chip-val { font-size: 0.95rem; font-weight: 700; color: #1e293b; margin-top: 3px; }
    .quota-chip.low-bal .chip-val { color: #d97706; }
    .quota-chip.zero-bal { background: #fef2f2; border-color: #fecaca; }
    .quota-chip.zero-bal .chip-val { color: #dc2626; }

    @media (max-width: 600px) {
      .quota-chips-grid {
        grid-template-columns: repeat(2, 1fr);
      }
    }

    .conflict-error-banner {
      display: flex; gap: 10px; align-items: flex-start;
      background: #fef2f2; border: 1px solid #fca5a5; border-radius: 8px;
      padding: 10px 14px; color: #991b1b; font-size: 0.82rem; line-height: 1.4;
    }
    .conflict-error-banner mat-icon { font-size: 20px; width: 20px; height: 20px; color: #dc2626; flex-shrink: 0; }

    .apply-mode-switcher {
      display: flex; gap: 6px;
      background: #f1f5f9; padding: 4px; border-radius: 10px; border: 1px solid #e2e8f0;
    }
    .mode-btn {
      flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 8px 12px; border-radius: 7px; border: none; background: transparent;
      font-size: 0.82rem; font-weight: 600; color: #64748b; cursor: pointer; transition: all 0.15s ease;
    }
    .mode-btn mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .mode-btn:hover { color: #1e293b; background: rgba(255,255,255,0.7); }
    .mode-btn.active {
      background: #ffffff; color: #2563eb;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06);
    }
    .self-sub-note {
      display: flex; align-items: center; gap: 5px;
      margin-top: 6px; font-size: 0.72rem; color: #2563eb; font-weight: 600;
    }
    .self-sub-note mat-icon { font-size: 14px; width: 14px; height: 14px; }

    .profile-strip {
      display: flex; align-items: center; gap: 12px;
      background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 10px 14px;
    }
    .profile-avatar {
      width: 38px; height: 38px; border-radius: 8px; background: #16a34a; color: #fff;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .profile-name { font-size: 14px; font-weight: 700; color: #14532d; }
    .profile-meta { font-size: 12px; color: #166534; display: flex; gap: 12px; flex-wrap: wrap; margin-top: 2px; }
    .profile-meta strong { color: #0f172a; }

    .days-badge-wrap {
      display: inline-flex; align-items: center; gap: 6px;
      background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px;
      padding: 6px 12px; font-size: 13px; color: #1e40af; width: fit-content;
      transition: all 0.2s ease;
    }
    .days-badge-wrap.badge-danger {
      background: #fef2f2; border-color: #fca5a5; color: #991b1b;
    }
    .balance-limit-text {
      font-size: 12px; opacity: 0.85; margin-left: 4px;
    }

    .quota-exceeded-banner {
      background: #fef2f2; border: 1px solid #fecaca; border-left: 4px solid #dc2626;
      border-radius: 8px; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px;
    }
    .quota-exceeded-banner .banner-top {
      display: flex; align-items: flex-start; gap: 10px;
    }
    .quota-exceeded-banner .banner-top mat-icon {
      color: #dc2626; font-size: 20px; width: 20px; height: 20px; flex-shrink: 0; margin-top: 1px;
    }
    .quota-exceeded-banner .banner-msg {
      font-size: 0.82rem; color: #991b1b; line-height: 1.4;
    }
    .quota-exceeded-banner .banner-msg strong {
      color: #7f1d1d;
    }
    .quota-exceeded-banner .banner-msg p {
      margin: 3px 0 0; font-size: 0.8rem; color: #7f1d1d;
    }
    .quota-exceeded-banner .banner-actions {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-left: 30px;
    }
    .btn-switch-unpaid {
      display: inline-flex; align-items: center; gap: 5px;
      background: #2563eb; color: #ffffff; border: none; border-radius: 6px;
      padding: 5px 10px; font-size: 0.78rem; font-weight: 600; cursor: pointer;
      transition: background 0.15s ease;
    }
    .btn-switch-unpaid:hover { background: #1d4ed8; }
    .btn-switch-unpaid mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .quota-exceeded-banner .or-text {
      font-size: 0.75rem; color: #991b1b; font-style: italic;
    }

    .date-error-banner {
      display: flex; align-items: center; gap: 8px;
      background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px;
      padding: 8px 12px; font-size: 13px; color: #b91c1c;
    }
    .date-error-banner mat-icon { font-size: 18px; width: 18px; height: 18px; color: #ef4444; flex-shrink: 0; }

    /* Smart Holiday & Week-Off Reminder Banner */
    .holiday-reminder-card {
      background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%);
      border: 1px solid #a7f3d0;
      border-radius: 10px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 1px 3px rgba(16, 185, 129, 0.08);
    }
    .reminder-header {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .reminder-icon-box {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: #059669;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 2px 4px rgba(5, 150, 105, 0.25);
    }
    .reminder-icon-box mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .reminder-text-group { flex: 1; }
    .reminder-heading {
      font-size: 0.85rem;
      font-weight: 700;
      color: #065f46;
    }
    .reminder-subheading {
      font-size: 0.74rem;
      color: #047857;
      margin-top: 1px;
    }
    .reminder-dates-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .date-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #ffffff;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 0.76rem;
      border: 1px solid #d1fae5;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
    }
    .pill-badge {
      font-size: 0.68rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.2px;
    }
    .pill-holiday {
      background: #fef3c7;
      color: #92400e;
    }
    .pill-sunday {
      background: #e0f2fe;
      color: #0369a1;
    }
    .pill-date {
      color: #374151;
      font-weight: 600;
    }
    .pill-name {
      color: #0f172a;
    }
    .breakdown-strip {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 12px;
      background: rgba(255, 255, 255, 0.85);
      border: 1px solid #a7f3d0;
      border-radius: 8px;
      flex-wrap: wrap;
    }
    .b-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .b-lbl {
      font-size: 0.68rem;
      color: #64748b;
      text-transform: uppercase;
      font-weight: 600;
    }
    .b-val {
      font-size: 0.88rem;
      font-weight: 700;
      color: #1e293b;
    }
    .b-val.text-exempt {
      color: #059669;
    }
    .b-val.text-primary {
      color: #2563eb;
      font-size: 0.95rem;
    }
    .b-math {
      font-size: 1.1rem;
      font-weight: 700;
      color: #94a3b8;
    }
    .b-item.b-final {
      margin-left: auto;
    }
    .cal-span-sub {
      font-size: 0.75rem;
      color: #64748b;
      margin-left: 2px;
    }
    .zero-deductible-notice {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 0.8rem;
      color: #1e40af;
    }
    .zero-deductible-notice mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; flex-shrink: 0; }

    @media (max-width: 520px) {
      .fd-dialog-header { padding: 14px 16px 12px; }
      .fd-dialog-body { padding: 14px 16px; gap: 10px; }
      .form-row { flex-direction: column; gap: 8px; }
      .form-col { min-width: 100%; }
      .fd-dialog-footer { padding: 10px 16px; }
      .fd-dialog-footer button { flex: 1; }
    }
  `]
})
export class ApplyTeacherLeaveDialogComponent implements OnInit {
  form!: FormGroup;
  saving = false;
  totalDays = 0;
  calendarDays = 0;
  deductibleDays = 0;
  holidays: HolidayDto[] = [];
  holidaysInRange: { date: string; title: string; type: string }[] = [];
  sundaysInRange: string[] = [];
  isTeacherSelf = false;
  hasLinkedProfile = false;
  applyMode: 'self' | 'behalf' = 'self';
  teachers: TeacherDto[] = [];
  myProfile: any = null;
  leaveBalances: TeacherLeaveBalancesSummaryDto | null = null;
  loadingBalances = false;
  backendError = '';

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<ApplyTeacherLeaveDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { isTeacher: boolean; teachers: TeacherDto[]; myProfile: any },
    private http: HttpClient
  ) {
    this.isTeacherSelf = data.isTeacher;
    this.teachers = data.teachers || [];
    this.myProfile = data.myProfile;
  }

  get userEmployeeCode(): string {
    return this.myProfile?.employeeCode 
      || this.leaveBalances?.employeeCode 
      || this.teachers?.find(t => t.id === this.myProfile?.id)?.employeeCode 
      || '—';
  }

  get otherTeachers(): TeacherDto[] {
    if (!this.myProfile?.id) return this.teachers;
    return this.teachers.filter(t => t.id !== this.myProfile.id);
  }

  get dialogTitle(): string {
    if (this.isTeacherSelf || this.applyMode === 'self') {
      return 'Apply for Leave';
    }
    return 'Submit Faculty Leave Application';
  }

  get dialogSub(): string {
    if (this.isTeacherSelf || this.applyMode === 'self') {
      return 'Application will be submitted to School Administration / Principal for approval';
    }
    return 'Submit leave on behalf of a faculty member';
  }

  get currentAvailableBalance(): number | null {
    const currentType = this.form?.get('leaveType')?.value;
    if (!currentType || currentType === 'UnpaidLeave') return null;
    if (!this.leaveBalances?.balances) return null;
    const b = this.leaveBalances.balances.find(x => x.leaveType.toLowerCase() === currentType.toLowerCase());
    return b !== undefined ? b.availableBalance : null;
  }

  get isInsufficientBalance(): boolean {
    if (this.form?.get('leaveType')?.value === 'UnpaidLeave') return false;
    const bal = this.currentAvailableBalance;
    if (bal === null) return false;
    return this.totalDays > bal;
  }

  get balanceShortfall(): number {
    const bal = this.currentAvailableBalance;
    if (bal === null) return 0;
    return Number((this.totalDays - bal).toFixed(1));
  }

  get selectedLeaveTypeName(): string {
    const type = this.form?.get('leaveType')?.value;
    if (type === 'SickLeave') return 'Sick Leave';
    if (type === 'CasualLeave') return 'Casual Leave';
    if (type === 'EarnedLeave') return 'Earned Leave';
    if (type === 'EmergencyLeave') return 'Emergency Leave';
    return 'Leave';
  }

  switchToUnpaid() {
    this.form.patchValue({ leaveType: 'UnpaidLeave' });
  }

  teacherWeeklyOffPattern = 'SundayOnly';

  ngOnInit() {
    this.hasLinkedProfile = !!(this.myProfile?.id);
    this.http.get<AttendanceSettingsDto>(`${API_BASE}/attendance/settings`).subscribe({
      next: s => {
        this.teacherWeeklyOffPattern = s?.teacherWeeklyOffPattern || 'SundayOnly';
        this.calcDays();
      },
      error: () => {}
    });

    if (this.isTeacherSelf || this.hasLinkedProfile) {
      this.applyMode = 'self';
    } else {
      this.applyMode = 'behalf';
    }

    const defaultTeacherId = this.applyMode === 'self' ? (this.myProfile?.id || '') : '';

    this.form = this.fb.group({
      teacherId: [defaultTeacherId, Validators.required],
      leaveType: ['CasualLeave', Validators.required],
      fromDate: [null, Validators.required],
      toDate: [null, Validators.required],
      reason: ['', Validators.required]
    }, {
      validators: [this.dateRangeValidator]
    });

    this.form.valueChanges.subscribe(() => {
      this.calcDays();
    });

    if (defaultTeacherId) {
      this.loadBalances(defaultTeacherId);
    }

    this.form.get('teacherId')?.valueChanges.subscribe(val => {
      if (val) this.loadBalances(val);
    });

    // Fetch active holidays for holiday reminder & smart deductible calculation
    this.http.get<HolidayDto[]>(`${API_BASE}/holidays?activeOnly=true`).subscribe({
      next: h => {
        this.holidays = h || [];
        this.calcDays();
      },
      error: () => {}
    });

    // If myProfile was not yet loaded from parent, fetch it dynamically
    if (!this.myProfile) {
      this.http.get<any>(`${API_BASE}/teachers/my-profile`).subscribe({
        next: p => {
          if (p?.isLinked) {
            this.myProfile = p;
            this.hasLinkedProfile = true;
            if (this.applyMode === 'self') {
              this.form.patchValue({ teacherId: p.id });
              this.loadBalances(p.id);
            }
          }
        },
        error: () => {}
      });
    }
  }

  loadBalances(teacherId: string) {
    if (!teacherId) {
      this.leaveBalances = null;
      return;
    }
    this.loadingBalances = true;
    this.http.get<TeacherLeaveBalancesSummaryDto>(`${API_BASE}/teachers/${teacherId}/leave-balances`).subscribe({
      next: res => {
        this.leaveBalances = res;
        this.loadingBalances = false;
        if (this.myProfile && !this.myProfile.employeeCode && res?.employeeCode) {
          this.myProfile.employeeCode = res.employeeCode;
        }
      },
      error: () => {
        this.loadingBalances = false;
      }
    });
  }

  selectLeaveType(type: string) {
    this.form.patchValue({ leaveType: type });
  }

  get minSelectableDate(): Date {
    const now = new Date();
    // Hard lower boundary: First day of current calendar month (e.g. 01-Nov-2026)
    // Completely blocks navigating to October 2026 or any previous month in the calendar!
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    
    // For regular teachers applying for self: minimum is today
    let minDate = this.isTeacherSelf ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : currentMonthStart;

    const teacherId = this.form?.get('teacherId')?.value;
    const t = this.teachers.find(x => x.id === teacherId) || (this.myProfile?.id === teacherId ? this.myProfile : null);
    if (t?.joiningDate) {
      const jd = this.parseDate(t.joiningDate);
      if (jd && jd > minDate) {
        minDate = jd;
      }
    }
    return minDate;
  }

  get isPastMonthSelected(): boolean {
    const fromVal = this.form?.get('fromDate')?.value;
    if (!fromVal) return false;
    const d1 = this.parseDate(fromVal);
    if (!d1) return false;
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return d1 < currentMonthStart;
  }

  get selectedMonthName(): string {
    const fromVal = this.form?.get('fromDate')?.value;
    const d1 = this.parseDate(fromVal);
    if (!d1) return '';
    return d1.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }

  formatDateYmd(val: any): string {
    if (!val) return '';
    if (val instanceof Date) {
      if (isNaN(val.getTime())) return '';
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (typeof val === 'string') {
      return val.split('T')[0];
    }
    return '';
  }

  parseDate(val: any): Date | null {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    if (typeof val === 'string') {
      const datePart = val.split('T')[0];
      const parts = datePart.split('-');
      if (parts.length === 3) {
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      }
      const d = new Date(val);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  setPreset(preset: 'today' | 'tomorrow' | 'next2days' | 'next3days' | 'thisWeek') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let from = new Date(today);
    let to = new Date(today);

    if (preset === 'today') {
      from = new Date(today);
      to = new Date(today);
    } else if (preset === 'tomorrow') {
      from = new Date(today);
      from.setDate(today.getDate() + 1);
      to = new Date(from);
    } else if (preset === 'next2days') {
      from = new Date(today);
      to = new Date(today);
      to.setDate(today.getDate() + 1);
    } else if (preset === 'next3days') {
      from = new Date(today);
      to = new Date(today);
      to.setDate(today.getDate() + 2);
    } else if (preset === 'thisWeek') {
      from = new Date(today);
      to = new Date(today);
      const day = today.getDay(); // 0 is Sun, 6 is Sat
      const diff = day === 0 ? 6 : (6 - day);
      to.setDate(today.getDate() + Math.max(0, diff));
    }

    this.form.patchValue({
      fromDate: from,
      toDate: to
    });
    this.calcDays();
  }

  dateRangeValidator = (control: AbstractControl): ValidationErrors | null => {
    const from = control.get('fromDate')?.value;
    const to = control.get('toDate')?.value;
    if (from && to) {
      const t1 = from instanceof Date ? from.getTime() : new Date(from).getTime();
      const t2 = to instanceof Date ? to.getTime() : new Date(to).getTime();
      if (!isNaN(t1) && !isNaN(t2) && t2 < t1) {
        return { dateRangeInvalid: true };
      }
    }
    if (from) {
      const d1 = this.parseDate(from);
      if (d1) {
        const now = new Date();
        const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        if (d1 < currentMonthStart) {
          return { pastMonthInvalid: true };
        }
      }
    }
    return null;
  };

  setMode(mode: 'self' | 'behalf') {
    this.applyMode = mode;
    if (mode === 'self') {
      const id = this.myProfile?.id || '';
      this.form.patchValue({ teacherId: id });
      if (id) this.loadBalances(id);
    } else {
      this.form.patchValue({ teacherId: '' });
      this.leaveBalances = null;
    }
  }

  calcDays() {
    const fromVal = this.form.get('fromDate')?.value;
    const toVal = this.form.get('toDate')?.value;

    const d1 = this.parseDate(fromVal);
    const d2 = this.parseDate(toVal);

    if (!d1 || !d2 || d2 < d1) {
      this.totalDays = 0;
      this.calendarDays = 0;
      this.deductibleDays = 0;
      this.holidaysInRange = [];
      this.sundaysInRange = [];
      return;
    }

    let count = 0;
    const hList: { date: string; title: string; type: string }[] = [];
    const sList: string[] = [];

    const cur = new Date(d1);
    while (cur <= d2) {
      count++;
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const d = String(cur.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${d}`;

      const isSunday = isWeeklyOffDate(cur, this.teacherWeeklyOffPattern);
      const matched = this.holidays.find(h => {
        const hStart = (h.startDate || '').split('T')[0];
        const hEnd = (h.endDate || '').split('T')[0] || hStart;
        return dateStr >= hStart && dateStr <= hEnd;
      });

      if (isSunday) {
        sList.push(dateStr);
      } else if (matched) {
        hList.push({
          date: dateStr,
          title: matched.title,
          type: matched.holidayType || 'Holiday'
        });
      }
      cur.setDate(cur.getDate() + 1);
    }

    this.calendarDays = count;
    this.holidaysInRange = hList;
    this.sundaysInRange = sList;
    this.deductibleDays = Math.max(0, count - hList.length - sList.length);
    this.totalDays = this.deductibleDays; // Deductible days used for live balance quota match & validation
  }

  submit() {
    if (this.form.invalid) return;
    this.saving = true;
    this.backendError = '';

    const payload = {
      ...this.form.value,
      fromDate: this.formatDateYmd(this.form.get('fromDate')?.value),
      toDate: this.formatDateYmd(this.form.get('toDate')?.value)
    };

    this.http.post(`${API_BASE}/teachers/leaves`, payload).subscribe({
      next: () => {
        this.saving = false;
        this.dialogRef.close(true);
      },
      error: err => {
        this.saving = false;
        this.backendError = err.error?.message || 'Failed to submit leave application. Please check details.';
      }
    });
  }

  cancel() { this.dialogRef.close(false); }
}

// ═══════════════════════════════════════════════════════════════════
// MAIN TEACHER LEAVES COMPONENT
// ═══════════════════════════════════════════════════════════════════
@Component({
  selector: 'app-teacher-leaves',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatDialogModule
],
  template: `
    <div class="fd-page">
    
      <!-- ── Page Header ── -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>beach_access</mat-icon>
          </div>
          <div>
            <h1 class="page-title">Faculty Leave Management</h1>
            <p class="page-subtitle">
              {{ isTeacher
              ? 'Apply for leave, track application status, and view your sanctioned leave records'
              : 'Review and approve faculty leave requests, track attendance linkage, and manage leave records' }}
            </p>
          </div>
        </div>
    
        <div class="header-actions">
          <button class="refresh-btn" (click)="loadAll()" [disabled]="loading" matButton="filled">
            <mat-icon [class.spin]="loading">refresh</mat-icon>
            <span>Refresh</span>
          </button>
          @if (canApproveLeave) {
            <button class="policy-btn" (click)="openPolicySettingsDialog()" matTooltip="Configure institutional leave quotas, monthly accruals & conflict rules" matButton="filled">
              <mat-icon>tune</mat-icon>
              <span>Policy & Quotas</span>
            </button>
            <button class="accrual-btn" (click)="triggerMonthlyLeaveAccrual()" matTooltip="Execute automated monthly leave credit engine (+1 CL, +0.83 SL, +1.25 EL)" matButton="filled">
              <mat-icon>auto_mode</mat-icon>
              <span>Monthly Accrual</span>
            </button>
          }
          <button class="reg-btn" (click)="openRegularizationDialog()" matButton="filled">
            <mat-icon>build_circle</mat-icon>
            <span>Request Regularization</span>
          </button>
          <button class="btn-primary" (click)="openApplyDialog()" matButton="filled">
            <mat-icon>add</mat-icon>
            <span>Apply Leave</span>
          </button>
        </div>
      </div>
    
      @if (loading || loadingRegs) {
        <mat-progress-bar mode="indeterminate" class="fd-loader"></mat-progress-bar>
      }
    
      <!-- ── Sub Navigation Tabs (Segmented Control Bar) ── -->
      <div class="tabs-nav-strip">
        <button
          type="button"
          class="tab-pill"
          [class.active]="activeTab === 'leaves'"
          (click)="activeTab = 'leaves'">
          <div class="tab-icon-wrap">
            <mat-icon>beach_access</mat-icon>
          </div>
          <span class="tab-label">Leave Applications</span>
          <span class="tab-counter">{{leaves.length}}</span>
          @if (stats.pending > 0) {
            <span class="tab-badge-pending">
              <span class="pulse-dot"></span>
              {{stats.pending}} Pending
            </span>
          }
        </button>

        <button
          type="button"
          class="tab-pill"
          [class.active]="activeTab === 'regularizations'"
          (click)="activeTab = 'regularizations'; loadRegularizations()">
          <div class="tab-icon-wrap">
            <mat-icon>published_with_changes</mat-icon>
          </div>
          <span class="tab-label">Attendance Regularizations</span>
          <span class="tab-counter">{{regularizations.length}}</span>
          @if (pendingRegCount > 0) {
            <span class="tab-badge-pending warn">
              <span class="pulse-dot"></span>
              {{pendingRegCount}} Action Required
            </span>
          }
        </button>

        <button
          type="button"
          class="tab-pill"
          [class.active]="activeTab === 'accruals'"
          (click)="activeTab = 'accruals'; loadAccrualLogs()">
          <div class="tab-icon-wrap">
            <mat-icon>history_edu</mat-icon>
          </div>
          <span class="tab-label">Monthly Accrual History</span>
          <span class="tab-counter">{{accrualLogs.length}}</span>
        </button>
      </div>
    
      <!-- ── Teacher Scope Notice Banner ── -->
      @if (isTeacher) {
        <div class="role-scope-notice teacher">
          <mat-icon>account_circle</mat-icon>
          <span>
            <strong>Faculty Portal View:</strong> Displaying records for <strong>{{myProfile?.fullName || 'Your Account'}}</strong>{{(myProfile?.employeeCode || currentEmployeeCode) ? ' (Code: ' + (myProfile?.employeeCode || currentEmployeeCode) + ')' : ''}}. Applications are forwarded to School Administration / Principal for review.
          </span>
        </div>
      }
    
      <!-- ── Stats Cards (Full Width Edge to Edge) ── -->
      @if (activeTab === 'leaves') {
        <div class="stats-grid" [class.stats-teacher]="isTeacher">
          <div class="stat-card stat-amber">
            <mat-icon class="stat-icon">pending_actions</mat-icon>
            <div class="stat-body">
              <div class="stat-num">{{stats.pending}}</div>
              <div class="stat-label">Pending Review</div>
            </div>
            @if (stats.pending > 0 && canApproveLeave) {
              <div class="pulse-badge">Action Required</div>
            }
          </div>
          <div class="stat-card stat-green">
            <mat-icon class="stat-icon">check_circle</mat-icon>
            <div class="stat-body">
              <div class="stat-num">{{stats.approvedThisMonth}}</div>
              <div class="stat-label">Approved (This Month)</div>
            </div>
          </div>
          @if (!isTeacher) {
            <div class="stat-card stat-slate">
              <mat-icon class="stat-icon">person_off</mat-icon>
              <div class="stat-body">
                <div class="stat-num">{{stats.onLeaveToday}}</div>
                <div class="stat-label">On Leave Today</div>
              </div>
            </div>
          }
          <div class="stat-card stat-blue">
            <mat-icon class="stat-icon">event_note</mat-icon>
            <div class="stat-body">
              <div class="stat-num">{{stats.totalThisYear}}</div>
              <div class="stat-label">Total Applications (Year)</div>
            </div>
          </div>
        </div>
      }
    
      <!-- ── Live Leave Quota & Balances Ledger ── -->
      @if (activeTab === 'leaves') {
        <div class="leave-balance-ledger-card">
          <div class="ledger-header">
            <div class="ledger-header-left">
              <div class="ledger-icon-box">
                <mat-icon>account_balance_wallet</mat-icon>
              </div>
              <div>
                <div class="ledger-title-line">
                  <h3 class="ledger-title">Live Leave Balance & Quota Ledger</h3>
                  @if (currentTeacherBalances) {
                    <span class="ledger-tag faculty-tag">
                      {{currentTeacherBalances.teacherName}} ({{currentTeacherBalances.employeeCode}})
                    </span>
                  }
                  @if (!isTeacher && !filterTeacherId && !currentTeacherBalances) {
                    <span class="ledger-tag admin-hint-tag">
                      Select a faculty member below to inspect individual quota
                    </span>
                  }
                </div>
                @if (currentTeacherBalances) {
                  <p class="ledger-sub">
                    Real-time session quota, leaves consumed, and available balance (auto-credited upon leave cancellation).
                  </p>
                }
                @if (!currentTeacherBalances) {
                  <p class="ledger-sub">
                    Track sanctioned leave entitlements, casual leave, sick leave, earned leave & attendance regularizations.
                  </p>
                }
              </div>
            </div>
            @if (currentTeacherBalances) {
              <div class="ledger-header-right">
                <button class="ledger-refresh-btn" (click)="loadTeacherBalances()" [disabled]="loadingBalances" matTooltip="Refresh Balance" matButton="filled">
                  <mat-icon [class.spin-icon]="loadingBalances">sync</mat-icon>
                  <span>Refresh Balance</span>
                </button>
              </div>
            }
          </div>
          <!-- Balances Grid -->
          @if (currentTeacherBalances) {
            <div class="ledger-grid">
              @for (b of currentTeacherBalances.balances; track b) {
                <div
                  class="ledger-chip-card"
                  [class.card-cl]="b.leaveType === 'CasualLeave'"
                  [class.card-sl]="b.leaveType === 'SickLeave'"
                  [class.card-el]="b.leaveType === 'EarnedLeave'"
                  [class.card-lwp]="b.leaveType === 'UnpaidLeave'">
                  <div class="chip-card-top">
                    <div class="chip-type-badge">
                      <mat-icon>{{getLeaveIcon(b.leaveType)}}</mat-icon>
                      <span>{{formatBalanceLeaveType(b.leaveType)}}</span>
                    </div>
                    @if (b.leaveType !== 'UnpaidLeave') {
                      <span class="chip-avail-pill" [class.pill-zero]="b.availableBalance <= 0" [class.pill-low]="b.availableBalance > 0 && b.availableBalance <= 2">
                        {{b.availableBalance > 0 ? (b.availableBalance + ' Days Left') : 'Quota Exhausted'}}
                      </span>
                    }
                    @if (b.leaveType === 'UnpaidLeave') {
                      <span class="chip-avail-pill pill-lwp">
                        Loss of Pay
                      </span>
                    }
                  </div>
                  <div class="chip-card-center">
                    @if (b.leaveType !== 'UnpaidLeave') {
                      <div class="chip-big-num">
                        {{b.availableBalance}} <span class="chip-unit">Days</span>
                      </div>
                    }
                    @if (b.leaveType === 'UnpaidLeave') {
                      <div class="chip-big-num">
                        {{b.usedDays}} <span class="chip-unit">Days Taken</span>
                      </div>
                    }
                    <div class="chip-caption">
                      {{b.leaveType === 'UnpaidLeave' ? 'Total Unpaid Leave Availed' : 'Available for Application'}}
                    </div>
                  </div>
                  <!-- Progress Meter & Ledger stats -->
                  @if (b.leaveType !== 'UnpaidLeave') {
                    <div class="chip-card-footer">
                      <div class="chip-meter">
                        <div class="chip-meter-fill" [style.width.%]="getBalMeterPercent(b)"></div>
                      </div>
                      <div class="chip-stats-row">
                        <span class="stat-item">Used: <strong>{{b.usedDays}}d</strong></span>
                        @if (b.pendingDays > 0) {
                          <span class="stat-item" style="color:#d97706;">Pending: <strong>{{b.pendingDays}}d</strong></span>
                        }
                        <span class="stat-item">Total: <strong>{{b.allocatedDays}}d</strong></span>
                      </div>
                    </div>
                  }
                  @if (b.leaveType === 'UnpaidLeave') {
                    <div class="chip-card-footer lwp-footer">
                      <div class="lwp-hint-text">
                        <mat-icon>monetization_on</mat-icon>
                        <span>Salary deduction calculated in Monthly Payroll</span>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
          <!-- Monthly Regularization Summary Strip -->
          @if (currentTeacherBalances && currentTeacherBalances.maxRegularizationsAllowedPerMonth > 0) {
            <div class="regularization-quota-strip">
              <div class="rq-left">
                <mat-icon>fact_check</mat-icon>
                <span>
                  <strong>Attendance Regularization Policy:</strong>
                  Monthly Quota: <strong>{{currentTeacherBalances.maxRegularizationsAllowedPerMonth}} requests/month</strong>.
                  Consumed: <strong>{{currentTeacherBalances.regularizationsUsedThisMonth}}</strong>.
                  Available: <strong>{{currentTeacherBalances.maxRegularizationsAllowedPerMonth - currentTeacherBalances.regularizationsUsedThisMonth}}</strong>.
                </span>
              </div>
              <button class="rq-action-btn" (click)="openRegularizationDialog()" matButton="filled">
                <mat-icon>build_circle</mat-icon> Request Regularization
              </button>
            </div>
          }
        </div>
      }
    
      <!-- ── Regularization Stats (When regularizations tab active) ── -->
      @if (activeTab === 'regularizations') {
        <div class="stats-grid" [class.stats-teacher]="isTeacher">
          <div class="stat-card stat-amber">
            <mat-icon class="stat-icon">hourglass_top</mat-icon>
            <div class="stat-body">
              <div class="stat-num">{{pendingRegCount}}</div>
              <div class="stat-label">Pending Regularizations</div>
            </div>
            @if (pendingRegCount > 0 && canApproveLeave) {
              <div class="pulse-badge">Action Required</div>
            }
          </div>
          <div class="stat-card stat-green">
            <mat-icon class="stat-icon">task_alt</mat-icon>
            <div class="stat-body">
              <div class="stat-num">{{approvedRegCount}}</div>
              <div class="stat-label">Approved (Total)</div>
            </div>
          </div>
          <div class="stat-card stat-blue">
            <mat-icon class="stat-icon">history</mat-icon>
            <div class="stat-body">
              <div class="stat-num">{{regularizations.length}}</div>
              <div class="stat-label">Total Requests</div>
            </div>
          </div>
        </div>
      }
    
      <!-- ── Main Card for Leave Applications ── -->
      @if (activeTab === 'leaves') {
        <div class="content-card">
          <!-- ── Filter Bar ── -->
          <div class="filter-bar">
            <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
              <mat-label>Status</mat-label>
              <mat-select [(ngModel)]="filterStatus" (selectionChange)="loadLeaves()">
                <mat-option value="All">All Statuses</mat-option>
                <mat-option value="Pending">⏳ Pending Review</mat-option>
                <mat-option value="Approved">✅ Approved</mat-option>
                <mat-option value="Rejected">❌ Rejected</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
              <mat-label>Leave Type</mat-label>
              <mat-select [(ngModel)]="filterLeaveType" (selectionChange)="loadLeaves()">
                <mat-option value="All">All Types</mat-option>
                <mat-option value="CasualLeave">Casual Leave</mat-option>
                <mat-option value="SickLeave">Sick Leave</mat-option>
                <mat-option value="EarnedLeave">Earned Leave</mat-option>
                <mat-option value="UnpaidLeave">Unpaid Leave</mat-option>
                <mat-option value="EmergencyLeave">Emergency Leave</mat-option>
              </mat-select>
            </mat-form-field>
            @if (!isTeacher) {
              <mat-form-field appearance="outline" class="filter-field filter-field-full-mobile" subscriptSizing="dynamic">
                <mat-label>Faculty Member</mat-label>
                <mat-select [(ngModel)]="filterTeacherId" (selectionChange)="onTeacherFilterChange()">
                  <mat-option value="">All Faculty</mat-option>
                  @for (t of teachers; track t) {
                    <mat-option [value]="t.id">{{t.fullName}} ({{t.employeeCode}})</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" class="filter-field-search" subscriptSizing="dynamic">
              <mat-icon matPrefix class="filter-icon">search</mat-icon>
              <input matInput [(ngModel)]="searchQuery" (input)="loadLeaves()" placeholder="Search faculty name, code, reason..." />
              @if (searchQuery) {
                <button matSuffix (click)="searchQuery=''; loadLeaves()" style="color:#94a3b8;" mat-icon-button>
                  <mat-icon style="font-size:18px;">close</mat-icon>
                </button>
              }
            </mat-form-field>
          </div>
          <!-- ── Leaves Table ── -->
          @if (filteredLeaves.length > 0) {
            <div class="fd-table-wrap">
              <table class="fd-table">
                <thead>
                  <tr>
                    @if (!isTeacher) {
                      <th>Faculty Member</th>
                    }
                    <th>Leave Type</th>
                    <th>Duration & Dates</th>
                    <th>Days</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Reviewed By</th>
                    <th>Applied On</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of filteredLeaves; track l) {
                    <tr [class.row-pending]="l.status === 'Pending'">
                      <!-- Faculty Member (Admin View) -->
                      @if (!isTeacher) {
                        <td>
                          <div class="teacher-info-cell">
                            <div class="teacher-avatar"><mat-icon>person</mat-icon></div>
                            <div>
                              <div class="teacher-name">{{l.teacherName}}</div>
                              <div class="teacher-code">{{l.employeeCode}}</div>
                            </div>
                          </div>
                        </td>
                      }
                      <!-- Leave Type -->
                      <td>
                        <span class="leave-type-chip type-{{l.leaveType.toLowerCase()}}">
                          {{formatLeaveType(l.leaveType)}}
                        </span>
                      </td>
                      <!-- Dates -->
                      <td>
                        <div class="date-range-text">
                          <span class="date-bold">{{l.fromDate | date:'dd MMM yyyy'}}</span>
                          <span class="date-sep">to</span>
                          <span class="date-bold">{{l.toDate | date:'dd MMM yyyy'}}</span>
                        </div>
                      </td>
                      <!-- Days -->
                      <td>
                        <span class="days-badge">{{l.totalDays}} Day{{l.totalDays > 1 ? 's' : ''}}</span>
                      </td>
                      <!-- Reason -->
                      <td>
                        <div class="reason-cell">
                          <span class="reason-text">{{l.reason || '—'}}</span>
                        </div>
                      </td>
                      <!-- Status -->
                      <td>
                        @if (l.status === 'CancellationRequested' || l.isCancellationRequested) {
                          <span class="status-badge status-cancel-req"
                            matTooltip="Cancellation requested: awaiting Admin review">
                            <mat-icon>hourglass_top</mat-icon> Cancel Pending
                          </span>
                        }
                        @if (l.status === 'PartiallyCancelled') {
                          <span class="status-badge status-partially-cancelled">
                            <mat-icon>event_repeat</mat-icon> Partially Cancelled
                          </span>
                        }
                        @if (l.status !== 'CancellationRequested' && !l.isCancellationRequested && l.status !== 'PartiallyCancelled') {
                          <span class="status-badge status-{{l.status.toLowerCase()}}">
                            <mat-icon>{{getStatusIcon(l.status)}}</mat-icon>
                            {{l.status}}
                          </span>
                        }
                      </td>
                      <!-- Approver / Rejection Reason -->
                      <td>
                        @if (l.status === 'Approved' || l.status === 'PartiallyCancelled') {
                          <div class="approver-info">
                            <div class="approver-name">✅ {{l.approvedBy || 'Admin'}}</div>
                            @if (l.approvedAt) {
                              <div class="approver-date">{{toUtc(l.approvedAt) | date:'dd MMM, hh:mm a'}}</div>
                            }
                            @if (l.isCancellationRequested) {
                              <div class="rejection-reason-text" style="color:#c2410c;">
                                Cancel Requested: {{l.cancellationReason}}
                              </div>
                            }
                            @if (l.status === 'PartiallyCancelled' && l.cancellationReviewedBy) {
                              <div class="cancel-partial-sub">
                                <mat-icon style="font-size:12px;width:12px;height:12px;vertical-align:middle;color:#ea580c;">event_repeat</mat-icon>
                                Partially Revoked by {{l.cancellationReviewedBy}}
                                @if (l.cancellationReviewedAt) {
                                  <span>({{toUtc(l.cancellationReviewedAt) | date:'dd MMM, hh:mm a'}})</span>
                                }
                              </div>
                            }
                          </div>
                        }
                        @if (l.status === 'Rejected') {
                          <div class="rejection-info">
                            <div class="rejection-name">❌ {{l.approvedBy || 'Admin'}}</div>
                            @if (l.rejectionReason) {
                              <div class="rejection-reason-text" [matTooltip]="l.rejectionReason">
                                {{l.rejectionReason | slice:0:30}}{{l.rejectionReason.length > 30 ? '...' : ''}}
                              </div>
                            }
                          </div>
                        }
                        @if (l.status === 'Pending') {
                          <span class="na-text">⏳ Awaiting Review</span>
                        }
                        @if (l.status === 'Cancelled') {
                          <div class="approver-info cancel-info">
                            <div class="approver-name cancel-name">
                              <mat-icon class="cancel-icon-inline">event_busy</mat-icon>
                              <span>Revoked by {{l.cancellationReviewedBy || l.approvedBy || 'Admin'}}</span>
                            </div>
                            @if (l.cancellationReviewedAt || l.approvedAt) {
                              <div class="approver-date">
                                {{toUtc(l.cancellationReviewedAt || l.approvedAt) | date:'dd MMM, hh:mm a'}}
                              </div>
                            }
                            @if (l.cancellationReviewRemarks) {
                              <div class="rejection-reason-text cancel-remarks-text" [matTooltip]="l.cancellationReviewRemarks">
                                "{{l.cancellationReviewRemarks}}"
                              </div>
                            }
                          </div>
                        }
                      </td>
                      <!-- Applied Date -->
                      <td>
                        <div class="applied-date">{{toUtc(l.createdAt) | date:'dd MMM yyyy'}}</div>
                      </td>
                      <!-- Actions -->
                      <td>
                        <div class="action-btns">
                          <!-- ADMIN / HR ACTIONS (Approving other staff's leaves) -->
                          @if (canApproveLeave && !isSelfLeave(l)) {
                            @if (l.status === 'Pending') {
                              <button class="btn-approve"
                                (click)="quickApprove(l)" matTooltip="Approve Leave (Syncs Attendance)" mat-icon-button>
                                <mat-icon>check_circle</mat-icon>
                              </button>
                            }
                            @if (l.status === 'Pending') {
                              <button class="btn-reject"
                                (click)="openRejectDialog(l)" matTooltip="Reject Leave Application" mat-icon-button>
                                <mat-icon>cancel</mat-icon>
                              </button>
                            }
                            @if (l.status === 'Pending') {
                              <button color="warn" (click)="deleteLeave(l)" matTooltip="Delete Application" mat-icon-button>
                                <mat-icon>delete</mat-icon>
                              </button>
                            }
                            <!-- Review Cancellation Request (Admin/HR for other staff) -->
                            @if (l.status === 'CancellationRequested' || l.isCancellationRequested) {
                              <button class="btn-review-cancel"
                                (click)="openReviewCancellationDialog(l)" matTooltip="Review cancellation request submitted by employee" matButton="filled">
                                <mat-icon>fact_check</mat-icon> Review Cancel
                              </button>
                            }
                          }
                          <!-- Request Cancellation Button (Available for approved leaves) -->
                          @if ((l.status === 'Approved' || l.status === 'PartiallyCancelled') && !l.isCancellationRequested) {
                            <button class="btn-cancel-req"
                              (click)="openRequestCancellationDialog(l)" matTooltip="Request Full or Partial Cancellation for this Leave" mat-icon-button>
                              <mat-icon>event_busy</mat-icon>
                            </button>
                          }
                          <!-- SELF ACTIONS (Staff or HR viewing their OWN application) -->
                          @if (isSelfLeave(l)) {
                            @if (l.status === 'Pending') {
                              <span class="self-tag" matTooltip="Self-approval not permitted. Awaiting Admin / Director sanction.">
                                <mat-icon>hourglass_top</mat-icon> Awaiting Admin
                              </span>
                            }
                            @if (l.status === 'CancellationRequested' || l.isCancellationRequested) {
                              <span class="self-tag" matTooltip="Self-approval not permitted. Cancellation request awaiting Admin sanction.">
                                <mat-icon>hourglass_top</mat-icon> Cancel Awaiting Admin
                              </span>
                            }
                            @if (l.status === 'Pending') {
                              <button color="warn"
                                (click)="deleteLeave(l)" matTooltip="Cancel My Application" mat-icon-button>
                                <mat-icon>close</mat-icon>
                              </button>
                            }
                          }
                          <!-- TEACHER ACTIONS -->
                          @if (isTeacher && !isSelfLeave(l) && l.status === 'Pending') {
                            <button color="warn"
                              (click)="deleteLeave(l)" matTooltip="Cancel Leave Application" mat-icon-button>
                              <mat-icon>close</mat-icon>
                            </button>
                          }
                          <!-- Completed / Finalized Status -->
                          @if (l.status !== 'Pending' && !l.isCancellationRequested && l.status !== 'Approved' && l.status !== 'PartiallyCancelled') {
                            <span class="na-text">—</span>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty-state">
              <mat-icon>beach_access</mat-icon>
              <p>No faculty leave records found for the selected criteria.</p>
              <button (click)="openApplyDialog()" matButton="filled">
                <mat-icon>add</mat-icon> Apply First Leave
              </button>
            </div>
          }
        </div>
      }
    
      <!-- ── Main Card for Attendance Regularizations ── -->
      @if (activeTab === 'regularizations') {
        <div class="content-card">
          <!-- Filter Bar -->
          <div class="filter-bar">
            <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
              <mat-label>Status</mat-label>
              <mat-select [(ngModel)]="filterRegStatus" (selectionChange)="loadRegularizations()">
                <mat-option value="All">All Statuses</mat-option>
                <mat-option value="Pending">⏳ Pending Review</mat-option>
                <mat-option value="Approved">✅ Approved</mat-option>
                <mat-option value="Rejected">❌ Rejected</mat-option>
              </mat-select>
            </mat-form-field>
            @if (!isTeacher) {
              <mat-form-field appearance="outline" class="filter-field filter-field-full-mobile" subscriptSizing="dynamic">
                <mat-label>Faculty Member</mat-label>
                <mat-select [(ngModel)]="filterRegTeacherId" (selectionChange)="loadRegularizations()">
                  <mat-option value="">All Faculty</mat-option>
                  @for (t of teachers; track t) {
                    <mat-option [value]="t.id">{{t.fullName}} ({{t.employeeCode}})</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" class="filter-field-search" subscriptSizing="dynamic">
              <mat-icon matPrefix class="filter-icon">search</mat-icon>
              <input matInput [(ngModel)]="regSearchQuery" placeholder="Search teacher, employee code, reason..." />
              @if (regSearchQuery) {
                <button matSuffix (click)="regSearchQuery=''" style="color:#94a3b8;" mat-icon-button>
                  <mat-icon style="font-size:18px;">close</mat-icon>
                </button>
              }
            </mat-form-field>
          </div>
          <!-- Regularizations Table -->
          @if (filteredRegularizations.length > 0) {
            <div class="fd-table-wrap">
              <table class="fd-table">
                <thead>
                  <tr>
                    @if (!isTeacher) {
                      <th>Faculty Member</th>
                    }
                    <th>Occurrence Date</th>
                    <th>Target Mark</th>
                    <th>Timestamps</th>
                    <th>Reason / Justification</th>
                    <th>Attachment</th>
                    <th>Status</th>
                    <th>Reviewed By</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of filteredRegularizations; track r) {
                    <tr [class.row-pending]="r.status === 'Pending'">
                      <!-- Faculty Member -->
                      @if (!isTeacher) {
                        <td>
                          <div class="teacher-info-cell">
                            <div class="teacher-avatar"><mat-icon>person</mat-icon></div>
                            <div>
                              <div class="teacher-name">{{r.teacherName}}</div>
                              <div class="teacher-code">{{r.employeeCode}}</div>
                            </div>
                          </div>
                        </td>
                      }
                      <!-- Occurrence Date -->
                      <td>
                        <span class="date-bold">{{r.attendanceDate | date:'dd MMM yyyy'}}</span>
                      </td>
                      <!-- Target Mark -->
                      <td>
                        <span class="reg-status-chip" [class.chip-present]="r.requestedStatus === 'Present'" [class.chip-halfday]="r.requestedStatus === 'HalfDay'">
                          {{r.requestedStatus}}
                        </span>
                      </td>
                      <!-- Timestamps -->
                      <td>
                        <div class="time-text">
                          {{r.requestedCheckIn || '—'}} to {{r.requestedCheckOut || '—'}}
                        </div>
                      </td>
                      <!-- Reason -->
                      <td>
                        <div class="reason-cell">
                          <span class="reason-text">{{r.reason}}</span>
                        </div>
                      </td>
                      <!-- Attachment -->
                      <td>
                        @if (r.attachmentUrl) {
                          <a [href]="r.attachmentUrl" target="_blank" rel="noopener noreferrer" class="doc-link">
                            <mat-icon>attach_file</mat-icon> Doc
                          </a>
                        }
                        @if (!r.attachmentUrl) {
                          <span class="na-text">—</span>
                        }
                      </td>
                      <!-- Status -->
                      <td>
                        <span class="status-badge status-{{r.status.toLowerCase()}}">
                          <mat-icon>{{getStatusIcon(r.status)}}</mat-icon>
                          {{r.status}}
                        </span>
                      </td>
                      <!-- Reviewed By -->
                      <td>
                        @if (r.status === 'Approved') {
                          <div class="approver-info">
                            <div class="approver-name">✅ {{r.reviewedBy || 'Admin'}}</div>
                            @if (r.reviewedAt) {
                              <div class="approver-date">{{toUtc(r.reviewedAt) | date:'dd MMM, hh:mm a'}}</div>
                            }
                          </div>
                        }
                        @if (r.status === 'Rejected') {
                          <div class="rejection-info">
                            <div class="rejection-name">❌ {{r.reviewedBy || 'Admin'}}</div>
                            @if (r.reviewRemarks) {
                              <div class="rejection-reason-text" [matTooltip]="r.reviewRemarks">
                                {{r.reviewRemarks}}
                              </div>
                            }
                          </div>
                        }
                        @if (r.status === 'Pending') {
                          <span class="na-text">⏳ Awaiting Review</span>
                        }
                      </td>
                      <!-- Actions -->
                      <td>
                        <div class="action-btns">
                          <!-- Admin / HR Review Actions -->
                          @if (canApproveLeave && !isSelfReg(r)) {
                            @if (r.status === 'Pending') {
                              <button class="btn-approve"
                                (click)="openReviewRegularizationDialog(r, true)" matTooltip="Approve Regularization" mat-icon-button>
                                <mat-icon>check_circle</mat-icon>
                              </button>
                            }
                            @if (r.status === 'Pending') {
                              <button class="btn-reject"
                                (click)="openReviewRegularizationDialog(r, false)" matTooltip="Reject Regularization" mat-icon-button>
                                <mat-icon>cancel</mat-icon>
                              </button>
                            }
                          }
                          @if (isSelfReg(r) && r.status === 'Pending') {
                            <span class="self-tag" matTooltip="Self-approval not permitted. Awaiting Admin sanction.">
                              <mat-icon>hourglass_top</mat-icon> Awaiting Admin
                            </span>
                          }
                          @if (r.status !== 'Pending') {
                            <span class="na-text">—</span>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty-state">
              <mat-icon>build_circle</mat-icon>
              <p>No attendance regularization records found.</p>
              <button (click)="openRegularizationDialog()" matButton="filled">
                <mat-icon>add</mat-icon> Request Regularization
              </button>
            </div>
          }
        </div>
      }

      <!-- ── Main Card for Monthly Accrual History ── -->
      @if (activeTab === 'accruals') {
        <div class="content-card">
          <!-- Filter Bar -->
          <div class="filter-bar">
            <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
              <mat-label>Month</mat-label>
              <mat-select [(ngModel)]="filterAccrualMonth" (selectionChange)="loadAccrualLogs()">
                <mat-option [value]="0">All Months</mat-option>
                <mat-option [value]="1">January</mat-option>
                <mat-option [value]="2">February</mat-option>
                <mat-option [value]="3">March</mat-option>
                <mat-option [value]="4">April</mat-option>
                <mat-option [value]="5">May</mat-option>
                <mat-option [value]="6">June</mat-option>
                <mat-option [value]="7">July</mat-option>
                <mat-option [value]="8">August</mat-option>
                <mat-option [value]="9">September</mat-option>
                <mat-option [value]="10">October</mat-option>
                <mat-option [value]="11">November</mat-option>
                <mat-option [value]="12">December</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
              <mat-label>Year</mat-label>
              <mat-select [(ngModel)]="filterAccrualYear" (selectionChange)="loadAccrualLogs()">
                <mat-option [value]="2025">2025</mat-option>
                <mat-option [value]="2026">2026</mat-option>
                <mat-option [value]="2027">2027</mat-option>
              </mat-select>
            </mat-form-field>
            @if (!isTeacher) {
              <mat-form-field appearance="outline" class="filter-field filter-field-teacher" subscriptSizing="dynamic">
                <mat-label>Faculty Member</mat-label>
                <mat-select [(ngModel)]="filterAccrualTeacherId" (selectionChange)="loadAccrualLogs()">
                  <mat-option value="">All Faculty</mat-option>
                  @for (t of teachers; track t) {
                    <mat-option [value]="t.id">{{t.fullName}} ({{t.employeeCode}})</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" class="filter-field-search" subscriptSizing="dynamic">
              <mat-icon matPrefix class="filter-icon">search</mat-icon>
              <input matInput [(ngModel)]="accrualSearchQuery" placeholder="Search teacher, employee code, remarks..." />
              @if (accrualSearchQuery) {
                <button matSuffix (click)="accrualSearchQuery=''" style="color:#94a3b8;" mat-icon-button>
                  <mat-icon style="font-size:18px;">close</mat-icon>
                </button>
              }
            </mat-form-field>
            @if (canApproveLeave) {
              <button class="accrual-btn" (click)="triggerMonthlyLeaveAccrual()" matTooltip="Execute automated monthly leave credit engine" matButton="filled">
                <mat-icon>auto_mode</mat-icon>
                <span>Run Accrual Engine</span>
              </button>
            }
          </div>

          <!-- Accrual History Table -->
          @if (filteredAccrualLogs.length > 0) {
            <div class="fd-table-wrap">
              <table class="fd-table">
                <thead>
                  <tr>
                    <th>Faculty Member</th>
                    <th>Accrual Cycle</th>
                    <th>Casual Leave (CL)</th>
                    <th>Sick Leave (SL)</th>
                    <th>Earned Leave (EL)</th>
                    <th>Total Credited</th>
                    <th>Accrued On (IST)</th>
                    <th>Audit Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  @for (log of filteredAccrualLogs; track log.id) {
                    <tr>
                      <td>
                        <div class="teacher-info-cell">
                          <div class="teacher-avatar"><mat-icon>person</mat-icon></div>
                          <div>
                            <div class="teacher-name">{{log.teacherName}}</div>
                            <div class="teacher-code">{{log.employeeCode}}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span class="days-badge">{{getMonthName(log.month)}} {{log.year}}</span>
                      </td>
                      <td>
                        <span class="quota-add-chip cl">+{{log.casualLeaveAdded}} CL</span>
                      </td>
                      <td>
                        <span class="quota-add-chip sl">+{{log.sickLeaveAdded}} SL</span>
                      </td>
                      <td>
                        <span class="quota-add-chip el">+{{log.earnedLeaveAdded}} EL</span>
                      </td>
                      <td>
                        <strong style="color:#1e3a8a;">+{{(log.casualLeaveAdded + log.sickLeaveAdded + log.earnedLeaveAdded) | number:'1.2-2'}} Days</strong>
                      </td>
                      <td>
                        <span style="font-weight:600; color:#475569;">{{log.accruedAt | date:'dd MMM yyyy, hh:mm a'}}</span>
                      </td>
                      <td>
                        <span style="font-size:0.8rem; color:#64748b;">{{log.remarks || 'Monthly auto-accrual'}}</span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty-state">
              <mat-icon>history_edu</mat-icon>
              <p>No monthly leave accrual records found for the selected cycle.</p>
              <button (click)="triggerMonthlyLeaveAccrual()" matButton="filled">
                <mat-icon>auto_mode</mat-icon> Run Monthly Accrual Engine
              </button>
            </div>
          }
        </div>
      }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

    .fd-page {
      font-family: 'Inter', sans-serif;
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding-bottom: 40px;
    }

    /* ── Page Header ── */
    .page-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 20px 24px; background: #fff;
      border: 1px solid #e2e8f0; border-radius: 12px;
      box-shadow: 0 1px 3px rgba(0,0,0,.05);
      flex-wrap: wrap; gap: 16px;
    }
    .header-left { display: flex; align-items: center; gap: 16px; }
    .header-icon-box {
      width: 48px; height: 48px; border-radius: 12px;
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 10px rgba(37,99,235,.28); color: #fff;
    }
    .page-title { font-size: 1.25rem; font-weight: 700; color: #0f172a; margin: 0; }
    .page-subtitle { font-size: 0.82rem; color: #64748b; margin: 2px 0 0; }
    .header-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .refresh-btn { color: #64748b !important; border-color: #e2e8f0 !important; }
    .btn-primary { background: linear-gradient(135deg, #2563eb, #1d4ed8) !important; color: #fff !important; }

    .fd-loader { margin: 0; border-radius: 4px; }

    /* ── Role Scope Notice ── */
    .role-scope-notice {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 18px; border-radius: 10px; font-size: 0.84rem; line-height: 1.4;
    }
    .role-scope-notice.teacher {
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      border: 1px solid #bbf7d0; color: #166534;
    }
    .role-scope-notice.teacher mat-icon { color: #16a34a; font-size: 20px; width: 20px; height: 20px; flex-shrink: 0; }

    /* ── Stats Grid ── */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      width: 100%;
    }
    .stats-grid.stats-teacher {
      grid-template-columns: repeat(3, 1fr);
    }
    @media (max-width: 1024px) {
      .stats-grid, .stats-grid.stats-teacher {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (max-width: 600px) {
      .stats-grid, .stats-grid.stats-teacher {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 8px !important;
      }
      .stat-card {
        padding: 10px 10px !important;
        gap: 8px !important;
        border-radius: 12px !important;
        min-width: 0 !important;
        overflow: hidden !important;
      }
      .stat-icon {
        font-size: 22px !important;
        width: 24px !important;
        height: 24px !important;
        line-height: 24px !important;
      }
      .stat-body {
        min-width: 0 !important;
        flex: 1 !important;
      }
      .stat-num {
        font-size: 1.3rem !important;
      }
      .stat-label {
        font-size: 0.64rem !important;
        white-space: normal !important;
        line-height: 1.2 !important;
        text-transform: none !important;
        letter-spacing: 0 !important;
        word-break: normal !important;
        margin-top: 2px !important;
      }
      .stats-grid.stats-teacher .stat-card:last-child {
        grid-column: span 2;
      }
    }

    .stat-card {
      background: #fff; border-radius: 12px; padding: 18px 20px;
      display: flex; align-items: center; gap: 14px;
      box-shadow: 0 1px 4px rgba(0,0,0,.05); border: 1px solid #e2e8f0;
      position: relative; transition: transform .2s, box-shadow .2s;
      min-width: 0;
    }
    .stat-card:hover { transform: translateY(-2px); box-shadow: 0 4px 14px rgba(0,0,0,.08); }
    .stat-body { min-width: 0; flex: 1; }
    .stat-icon {
      font-size: 30px; width: 36px; height: 36px; line-height: 36px;
      display: inline-flex; align-items: center; justify-content: center;
      overflow: visible !important; flex-shrink: 0;
    }
    .stat-num { font-size: 1.8rem; font-weight: 700; line-height: 1; }
    .stat-label { font-size: 0.72rem; color: #64748b; margin-top: 4px; text-transform: uppercase; letter-spacing: .3px; font-weight: 600; }
    .stat-blue .stat-icon  { color: #2563eb; }  .stat-blue .stat-num  { color: #2563eb; }
    .stat-green .stat-icon { color: #16a34a; }  .stat-green .stat-num { color: #16a34a; }
    .stat-slate .stat-icon { color: #475569; }  .stat-slate .stat-num { color: #475569; }
    .stat-amber .stat-icon  { color: #d97706; } .stat-amber .stat-num  { color: #d97706; }

    .pulse-badge {
      position: absolute; top: 12px; right: 14px;
      background: #f59e0b; color: #fff; font-size: 10px; font-weight: 800;
      padding: 2px 7px; border-radius: 10px; letter-spacing: 0.3px;
    }

    /* ── Main Content Card ── */
    .content-card {
      background: #fff; border-radius: 12px; border: 1px solid #e2e8f0;
      box-shadow: 0 1px 4px rgba(0,0,0,.05); overflow: hidden; width: 100%;
    }

    /* ── Filter Bar ── */
    .filter-bar {
      display: flex; gap: 12px; align-items: center;
      padding: 16px 20px 10px; flex-wrap: wrap;
    }
    .filter-field { flex: 0 0 195px; min-width: 170px; }
    .filter-field.filter-field-teacher { flex: 0 0 240px; min-width: 200px; }
    .filter-field-search { flex: 1 1 240px; min-width: 200px; }
    .filter-icon {
      color: #64748b; margin-right: 8px; margin-left: 2px;
      font-size: 20px; width: 20px; height: 20px;
      display: inline-flex; align-items: center; justify-content: center;
    }

    @media (max-width: 768px) {
      .filter-bar { padding: 12px 14px 6px; gap: 8px; }
      .filter-field { flex: 1 1 calc(50% - 4px); min-width: 140px; width: auto; }
      .filter-field.filter-field-full-mobile { flex: 1 1 100%; min-width: 100%; }
      .filter-field-search { flex: 1 1 100%; min-width: 100%; }
      .page-header { padding: 14px 16px; flex-direction: column; align-items: flex-start; gap: 12px; }
      .header-actions { width: 100%; justify-content: flex-start; }
    }

    /* ── Table ── */
    .fd-table-wrap { padding: 0 20px 20px; overflow-x: auto; }
    .fd-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; }
    .fd-table th {
      padding: 10px 12px; text-align: left; background: #f1f5f9; color: #475569;
      font-weight: 600; font-size: 0.75rem; text-transform: uppercase; letter-spacing: .3px;
      border-bottom: 2px solid #e2e8f0; white-space: nowrap;
    }
    .fd-table td { padding: 12px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .fd-table tr:hover td { background: #f8fafc; }
    .fd-table tr.row-pending td { background: #fffdf5; }

    .teacher-info-cell { display: flex; align-items: center; gap: 10px; }
    .teacher-avatar {
      width: 32px; height: 32px; border-radius: 8px; background: #eff6ff; color: #2563eb;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .teacher-avatar mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .teacher-name { font-weight: 600; color: #0f172a; font-size: 0.84rem; }
    .teacher-code { font-size: 0.72rem; color: #64748b; font-family: monospace; }

    .leave-type-chip {
      display: inline-block; font-size: 0.7rem; font-weight: 600; padding: 2px 8px;
      border-radius: 8px; white-space: nowrap; text-transform: capitalize;
    }
    .type-casualleave    { background: #e0e7ff; color: #3730a3; }
    .type-sickleave      { background: #fee2e2; color: #991b1b; }
    .type-earnedleave    { background: #fef3c7; color: #92400e; }
    .type-unpaidleave    { background: #f1f5f9; color: #475569; }
    .type-emergencyleave { background: #ffedd5; color: #9a3412; }

    .quota-add-chip {
      padding: 3px 8px; border-radius: 6px; font-size: 0.76rem; font-weight: 700; display: inline-block;
    }
    .quota-add-chip.cl { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .quota-add-chip.sl { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
    .quota-add-chip.el { background: #fdf4ff; color: #9333ea; border: 1px solid #f0abfc; }

    .date-range-text { display: flex; align-items: center; gap: 4px; font-size: 0.8rem; }
    .date-bold { font-weight: 600; color: #0f172a; }
    .date-sep { color: #94a3b8; font-size: 0.75rem; }

    .days-badge {
      display: inline-block; background: #f1f5f9; color: #334155; font-size: 0.72rem;
      font-weight: 700; padding: 2px 7px; border-radius: 6px; border: 1px solid #cbd5e1;
    }

    .reason-cell { max-width: 220px; }
    .reason-text { font-size: 0.78rem; color: #475569; word-break: break-word; }

    .status-badge {
      display: inline-flex; align-items: center; gap: 3px; font-size: 0.72rem;
      font-weight: 600; padding: 3px 8px; border-radius: 20px; white-space: nowrap;
    }
    .status-badge mat-icon { font-size: 13px; width: 13px; height: 13px; }
    .status-pending  { background: #fef3c7; color: #92400e; }
    .status-approved { background: #d1fae5; color: #065f46; }
    .status-rejected { background: #fee2e2; color: #991b1b; }

    .approver-info { font-size: 0.76rem; }
    .approver-name { font-weight: 600; color: #166534; }
    .approver-date { font-size: 0.7rem; color: #64748b; }
    .rejection-info { font-size: 0.76rem; }
    .rejection-name { font-weight: 600; color: #991b1b; }
    .rejection-reason-text { font-size: 0.7rem; color: #b91c1c; font-style: italic; }
    .na-text { color: #94a3b8; font-size: 0.76rem; }
    .applied-date { font-size: 0.76rem; color: #64748b; }

    .action-btns { display: flex; align-items: center; gap: 4px; }
    .btn-approve { color: #16a34a !important; }
    .btn-reject { color: #dc2626 !important; }
    .self-tag {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 3px 8px; border-radius: 6px; font-size: 0.72rem; font-weight: 600;
      background: #fef3c7; color: #92400e; border: 1px solid #fde68a;
    }
    .status-cancel-req { background: #fff7ed; color: #c2410c; border: 1px solid #fed7aa; }
    .status-partially-cancelled { background: #f5f3ff; color: #6d28d9; border: 1px solid #ddd6fe; }
    .btn-cancel-req { color: #d97706 !important; }
    .btn-review-cancel {
      font-size: 0.74rem !important; padding: 2px 8px !important; line-height: 24px !important;
      color: #c2410c !important; border-color: #fdba74 !important; background: #fff7ed !important;
    }
    .btn-review-cancel mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 4px; }

    .empty-state {
      display: flex; flex-direction: column; align-items: center;
      padding: 40px; color: #94a3b8; background: #fff;
    }
    .empty-state mat-icon { font-size: 40px; width: 40px; height: 40px; margin-bottom: 8px; color: #cbd5e1; }
    .empty-state p { margin: 0 0 14px; font-size: 0.88rem; }

    /* Modern Enterprise Segmented Tabs Navigation Strip */
    .tabs-nav-strip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.04);
      margin-bottom: 12px;
      max-width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    .tab-pill {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      padding: 8px 16px;
      border-radius: 10px;
      border: 1px solid transparent;
      background: transparent;
      color: #64748b;
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      position: relative;
      user-select: none;
      outline: none;
    }
    .tab-icon-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: rgba(100, 116, 139, 0.08);
      transition: all 0.2s ease;
    }
    .tab-pill mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #64748b;
      transition: color 0.2s ease;
    }
    .tab-label {
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .tab-counter {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 22px;
      padding: 0 7px;
      border-radius: 11px;
      background: #e2e8f0;
      color: #475569;
      font-size: 0.72rem;
      font-weight: 700;
      transition: all 0.2s ease;
    }
    .tab-badge-pending {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 12px;
      background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
      color: #92400e;
      border: 1px solid #fcd34d;
      font-size: 0.72rem;
      font-weight: 700;
      box-shadow: 0 1px 2px rgba(217, 119, 6, 0.15);
    }
    .tab-badge-pending.warn {
      background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
      color: #991b1b;
      border-color: #fca5a5;
    }
    .pulse-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #d97706;
      animation: pulseDot 1.6s infinite ease-in-out;
    }
    .tab-badge-pending.warn .pulse-dot {
      background: #dc2626;
    }
    @keyframes pulseDot {
      0% { transform: scale(0.9); opacity: 0.7; }
      50% { transform: scale(1.3); opacity: 1; }
      100% { transform: scale(0.9); opacity: 0.7; }
    }

    /* Active & Hover States */
    .tab-pill:hover:not(.active) {
      background: rgba(255, 255, 255, 0.75);
      color: #1e293b;
      border-color: rgba(203, 213, 225, 0.6);
    }
    .tab-pill:hover:not(.active) .tab-icon-wrap {
      background: rgba(37, 99, 235, 0.1);
    }
    .tab-pill:hover:not(.active) mat-icon {
      color: #2563eb;
    }

    .tab-pill.active {
      background: #ffffff;
      color: #1e3a8a;
      border-color: #bfdbfe;
      box-shadow: 0 4px 12px -2px rgba(37, 99, 235, 0.15), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
    }
    .tab-pill.active .tab-label {
      font-weight: 700;
      color: #1e3a8a;
    }
    .tab-pill.active .tab-icon-wrap {
      background: #2563eb;
      box-shadow: 0 2px 6px -1px rgba(37, 99, 235, 0.35);
    }
    .tab-pill.active mat-icon {
      color: #ffffff;
    }
    .tab-pill.active .tab-counter {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #dbeafe;
    }

    @media (max-width: 768px) {
      .tabs-nav-strip {
        display: flex;
        width: 100%;
        overflow-x: auto;
        padding: 4px;
        border-radius: 12px;
      }
      .tab-pill {
        flex: 1 0 auto;
        padding: 8px 12px;
        font-size: 0.8rem;
        gap: 6px;
      }
      .tab-label {
        font-size: 0.78rem;
      }
    }

    .policy-btn { color: #475569 !important; border-color: #cbd5e1 !important; }
    .policy-btn:hover { background: #f1f5f9 !important; color: #1e293b !important; }
    .reg-btn { color: #2563eb !important; border-color: #bfdbfe !important; background: #eff6ff !important; }
    .reg-btn:hover { background: #dbeafe !important; }

    .reg-status-chip {
      display: inline-block; font-size: 0.72rem; font-weight: 700; padding: 2px 8px;
      border-radius: 6px; background: #f1f5f9; color: #475569;
    }
    .reg-status-chip.chip-present { background: #dcfce7; color: #15803d; }
    .reg-status-chip.chip-halfday { background: #fef3c7; color: #b45309; }

    .time-text { font-size: 0.78rem; font-family: monospace; color: #334155; font-weight: 600; }
    .doc-link {
      display: inline-flex; align-items: center; gap: 4px; font-size: 0.76rem;
      color: #2563eb; text-decoration: none; font-weight: 600;
    }
    .cancel-info { font-size: 0.76rem; }
    .cancel-name { font-weight: 600; color: #c2410c; display: flex; align-items: center; gap: 4px; }
    .cancel-icon-inline { font-size: 14px; width: 14px; height: 14px; color: #ea580c; vertical-align: middle; }
    .cancel-remarks-text { font-size: 0.7rem; color: #9a3412; font-style: italic; margin-top: 1px; }
    .cancel-partial-sub { font-size: 0.69rem; color: #7c2d12; margin-top: 2px; font-weight: 500; }

    /* ── Live Leave Balance & Quota Ledger ── */
    .leave-balance-ledger-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px 20px;
      margin-bottom: 20px;
      box-shadow: 0 2px 6px -1px rgba(0, 0, 0, 0.05);
    }
    .ledger-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
    .ledger-header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .ledger-icon-box {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .ledger-icon-box mat-icon { font-size: 22px; width: 22px; height: 22px; }
    .ledger-title-line {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .ledger-title {
      margin: 0;
      font-size: 1.02rem;
      font-weight: 700;
      color: #0f172a;
    }
    .ledger-tag {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 2px 10px;
      border-radius: 9999px;
    }
    .ledger-tag.faculty-tag {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
    }
    .ledger-tag.admin-hint-tag {
      background: #f8fafc;
      color: #64748b;
      border: 1px dashed #cbd5e1;
    }
    .ledger-sub {
      margin: 2px 0 0 0;
      font-size: 0.78rem;
      color: #64748b;
    }
    .ledger-refresh-btn {
      font-size: 0.78rem !important;
      border-color: #cbd5e1 !important;
      color: #334155 !important;
    }
    .ledger-refresh-btn mat-icon { font-size: 16px; width: 16px; height: 16px; margin-right: 4px; }
    .spin-icon { animation: spin 1s infinite linear; }
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

    /* Balances Grid */
    .ledger-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
    }
    @media (max-width: 1024px) {
      .ledger-grid { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 640px) {
      .ledger-grid { grid-template-columns: 1fr; }
    }

    .ledger-chip-card {
      border-radius: 12px;
      padding: 14px 16px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .ledger-chip-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.06);
    }
    .chip-card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 10px;
    }
    .chip-type-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.8rem;
      font-weight: 700;
      color: #1e293b;
    }
    .chip-type-badge mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .chip-avail-pill {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      background: #dcfce7;
      color: #15803d;
    }
    .chip-avail-pill.pill-low {
      background: #fef3c7;
      color: #b45309;
    }
    .chip-avail-pill.pill-zero {
      background: #fee2e2;
      color: #b91c1c;
    }
    .chip-avail-pill.pill-lwp {
      background: #f1f5f9;
      color: #475569;
    }

    .chip-card-center {
      margin-bottom: 12px;
    }
    .chip-big-num {
      font-size: 1.6rem;
      font-weight: 800;
      line-height: 1.1;
      letter-spacing: -0.02em;
    }
    .chip-unit {
      font-size: 0.85rem;
      font-weight: 600;
      color: #64748b;
      margin-left: 2px;
    }
    .chip-caption {
      font-size: 0.72rem;
      color: #64748b;
      margin-top: 2px;
    }

    /* Color variations */
    .card-cl {
      background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%);
      border-color: #bbf7d0;
    }
    .card-cl .chip-big-num { color: #15803d; }
    .card-cl .chip-type-badge mat-icon { color: #16a34a; }
    .card-cl .chip-meter-fill { background: #22c55e; }

    .card-sl {
      background: linear-gradient(180deg, #eff6ff 0%, #ffffff 100%);
      border-color: #bfdbfe;
    }
    .card-sl .chip-big-num { color: #1d4ed8; }
    .card-sl .chip-type-badge mat-icon { color: #2563eb; }
    .card-sl .chip-meter-fill { background: #3b82f6; }

    .card-el {
      background: linear-gradient(180deg, #faf5ff 0%, #ffffff 100%);
      border-color: #e9d5ff;
    }
    .card-el .chip-big-num { color: #7e22ce; }
    .card-el .chip-type-badge mat-icon { color: #9333ea; }
    .card-el .chip-meter-fill { background: #a855f7; }

    .card-lwp {
      background: linear-gradient(180deg, #fff7ed 0%, #ffffff 100%);
      border-color: #fed7aa;
    }
    .card-lwp .chip-big-num { color: #c2410c; }
    .card-lwp .chip-type-badge mat-icon { color: #ea580c; }

    .chip-card-footer {
      border-top: 1px solid rgba(0, 0, 0, 0.06);
      padding-top: 8px;
    }
    .chip-meter {
      height: 5px;
      background: #e2e8f0;
      border-radius: 9999px;
      overflow: hidden;
      margin-bottom: 6px;
    }
    .chip-meter-fill {
      height: 100%;
      border-radius: 9999px;
      transition: width 0.3s ease;
    }
    .chip-stats-row {
      display: flex;
      justify-content: space-between;
      font-size: 0.72rem;
      color: #64748b;
    }
    .chip-stats-row strong { color: #1e293b; }
    .lwp-hint-text {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 0.72rem;
      color: #9a3412;
      font-weight: 500;
    }
    .lwp-hint-text mat-icon { font-size: 15px; width: 15px; height: 15px; color: #ea580c; }

    .regularization-quota-strip {
      margin-top: 14px;
      padding: 10px 14px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .rq-left {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.78rem;
      color: #1e40af;
    }
    .rq-left mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    .rq-left strong { color: #1e3a8a; }
    .rq-action-btn {
      font-size: 0.76rem !important;
      font-weight: 600 !important;
      color: #2563eb !important;
      padding: 0 10px !important;
    }
    .rq-action-btn mat-icon { font-size: 16px; width: 16px; height: 16px; margin-right: 4px; }
  `]
})
export class TeacherLeavesComponent implements OnInit {
  private readonly secureRoute = inject(SecureRouteStateService);
  private authService = inject(AuthService);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private dialog = inject(MatDialog);
  private confirm = inject(ConfirmDialogService);

  activeTab: 'leaves' | 'regularizations' | 'accruals' = 'leaves';
  leaves: LeaveDto[] = [];
  regularizations: TeacherAttendanceRegularizationDto[] = [];
  accrualLogs: any[] = [];
  teachers: TeacherDto[] = [];
  myProfile: any = null;
  currentTeacherBalances: TeacherLeaveBalancesSummaryDto | null = null;
  loading = false;
  loadingRegs = false;
  loadingBalances = false;
  loadingAccruals = false;

  // Filters (Leaves)
  filterStatus = 'All';
  filterLeaveType = 'All';
  filterTeacherId = '';
  searchQuery = '';

  // Filters (Regularizations)
  filterRegStatus = 'All';
  filterRegTeacherId = '';
  regSearchQuery = '';

  // Filters (Accruals)
  filterAccrualMonth = 0;
  filterAccrualYear = new Date().getFullYear();
  filterAccrualTeacherId = '';
  accrualSearchQuery = '';

  // Stats
  stats = {
    pending: 0,
    approvedThisMonth: 0,
    onLeaveToday: 0,
    totalThisYear: 0
  };

  get isTeacher(): boolean {
    return !this.authService.canManageStaff();
  }

  get canApproveLeave(): boolean {
    return this.authService.isAdmin() || this.authService.isHR();
  }

  isSelfLeave(l: LeaveDto): boolean {
    return !!(this.myProfile?.id && l.teacherId === this.myProfile.id);
  }

  isSelfReg(r: TeacherAttendanceRegularizationDto): boolean {
    return !!(this.myProfile?.id && r.teacherId === this.myProfile.id);
  }

  get pendingRegCount(): number {
    return this.regularizations.filter(r => r.status === 'Pending').length;
  }

  get approvedRegCount(): number {
    return this.regularizations.filter(r => r.status === 'Approved').length;
  }

  get filteredLeaves(): LeaveDto[] {
    return this.leaves.filter(l => {
      // Status filter
      if (this.filterStatus !== 'All' && l.status !== this.filterStatus) return false;
      // Leave Type filter
      if (this.filterLeaveType !== 'All' && l.leaveType !== this.filterLeaveType) return false;
      // Search query
      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        const matchName = l.teacherName?.toLowerCase().includes(q);
        const matchCode = l.employeeCode?.toLowerCase().includes(q);
        const matchReason = l.reason?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchReason) return false;
      }
      return true;
    });
  }

  get filteredRegularizations(): TeacherAttendanceRegularizationDto[] {
    return this.regularizations.filter(r => {
      if (this.filterRegStatus !== 'All' && r.status !== this.filterRegStatus) return false;
      if (this.filterRegTeacherId && r.teacherId !== this.filterRegTeacherId) return false;
      if (this.regSearchQuery) {
        const q = this.regSearchQuery.toLowerCase();
        const mTeacher = r.teacherName?.toLowerCase().includes(q);
        const mCode = r.employeeCode?.toLowerCase().includes(q);
        const mReason = r.reason?.toLowerCase().includes(q);
        if (!mTeacher && !mCode && !mReason) return false;
      }
      return true;
    });
  }

  ngOnInit() {
    this.route.queryParams.subscribe(p => {
      const decoded = this.secureRoute.readParams<{ teacherId?: string }>(p, this.route, ['teacherId']);
      if (decoded?.teacherId) this.filterTeacherId = decoded.teacherId;
    });
    this.loadAll();
  }

  loadAll() {
    this.loadStats();
    this.loadLeaves();
    this.loadRegularizations();
    this.loadAccrualLogs();
    this.loadMyProfile();
    this.loadTeachers();
    this.loadTeacherBalances();
  }

  loadAccrualLogs() {
    this.loadingAccruals = true;
    const params: any = {};
    if (this.filterAccrualMonth > 0) params.month = this.filterAccrualMonth;
    if (this.filterAccrualYear > 0) params.year = this.filterAccrualYear;
    if (this.filterAccrualTeacherId) params.teacherId = this.filterAccrualTeacherId;

    this.http.get<any[]>(`${API_BASE}/teachers/leaves/accrual-logs`, { params }).subscribe({
      next: logs => {
        this.accrualLogs = logs || [];
        this.loadingAccruals = false;
      },
      error: () => {
        this.loadingAccruals = false;
      }
    });
  }

  get filteredAccrualLogs(): any[] {
    return this.accrualLogs.filter(l => {
      if (this.filterAccrualMonth > 0 && l.month !== this.filterAccrualMonth) return false;
      if (this.filterAccrualYear > 0 && l.year !== this.filterAccrualYear) return false;
      if (this.filterAccrualTeacherId && l.teacherId !== this.filterAccrualTeacherId) return false;
      if (this.accrualSearchQuery) {
        const q = this.accrualSearchQuery.toLowerCase();
        const matchName = l.teacherName?.toLowerCase().includes(q);
        const matchCode = l.employeeCode?.toLowerCase().includes(q);
        const matchRemarks = l.remarks?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchRemarks) return false;
      }
      return true;
    });
  }

  getMonthName(m: number): string {
    const names = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return names[m] || `Month ${m}`;
  }

  loadMyProfile() {
    this.http.get<any>(`${API_BASE}/teachers/my-profile`).subscribe({
      next: p => {
        if (p?.isLinked) {
          this.myProfile = p;
          this.loadTeacherBalances();
        }
      },
      error: () => {}
    });
  }

  loadTeachers() {
    this.http.get<TeacherDto[]>(`${API_BASE}/teachers?activeOnly=true`).subscribe({
      next: t => this.teachers = t.filter(x => x.isActive !== false && !x.leavingDate),
      error: () => {}
    });
  }

  loadStats() {
    this.http.get<any>(`${API_BASE}/teachers/leaves/stats`).subscribe({
      next: s => {
        this.stats.pending = s.pending || 0;
        this.stats.approvedThisMonth = s.approvedThisMonth || 0;
        this.stats.onLeaveToday = s.onLeaveToday || 0;
        this.stats.totalThisYear = s.totalThisYear || 0;
        if (s.isTeacher && s.teacherName) {
          this.myProfile = {
            ...this.myProfile,
            fullName: s.teacherName,
            id: s.teacherId,
            employeeCode: s.employeeCode || this.myProfile?.employeeCode
          };
          this.loadTeacherBalances();
        }
      },
      error: () => {}
    });
  }

  loadTeacherBalances() {
    let targetId = '';
    if (this.isTeacher) {
      targetId = this.myProfile?.id || (this.stats as any)?.teacherId || '';
    } else {
      targetId = this.filterTeacherId || this.myProfile?.id || '';
    }

    if (!targetId) {
      this.currentTeacherBalances = null;
      return;
    }

    this.loadingBalances = true;
    this.http.get<TeacherLeaveBalancesSummaryDto>(`${API_BASE}/teachers/${targetId}/leave-balances`).subscribe({
      next: res => {
        this.currentTeacherBalances = res;
        this.loadingBalances = false;
        if (!this.myProfile?.employeeCode && res?.employeeCode) {
          if (this.myProfile) this.myProfile.employeeCode = res.employeeCode;
        }
      },
      error: () => {
        this.loadingBalances = false;
      }
    });
  }

  onTeacherFilterChange() {
    this.loadLeaves();
    this.loadTeacherBalances();
  }

  loadLeaves() {
    this.loading = true;
    const params: any = {};
    if (this.filterStatus && this.filterStatus !== 'All') params.status = this.filterStatus;
    if (this.filterTeacherId) params.teacherId = this.filterTeacherId;
    if (this.searchQuery) params.search = this.searchQuery;

    this.http.get<LeaveDto[]>(`${API_BASE}/teachers/all-leaves`, { params }).subscribe({
      next: r => {
        this.leaves = r;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  get currentEmployeeCode(): string {
    return this.myProfile?.employeeCode || this.teachers?.find(t => t.id === this.myProfile?.id)?.employeeCode || '';
  }

  openApplyDialog() {
    if (this.myProfile?.id && !this.myProfile.employeeCode) {
      const match = this.teachers.find(t => t.id === this.myProfile.id);
      if (match?.employeeCode) {
        this.myProfile.employeeCode = match.employeeCode;
      }
    }
    const ref = this.dialog.open(ApplyTeacherLeaveDialogComponent, {
      data: {
        isTeacher: this.isTeacher,
        teachers: this.teachers,
        myProfile: this.myProfile
      },
      disableClose: true,
      maxWidth: '94vw',
      width: '680px'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadAll();
      }
    });
  }

  quickApprove(l: LeaveDto) {
    this.confirm.confirm(
      'Approve Faculty Leave',
      `Approve <strong>${l.leaveType}</strong> application for <strong>${l.teacherName}</strong> (${l.totalDays} days: ${l.fromDate.substring(0, 10)} to ${l.toDate.substring(0, 10)})?<br><br><span style="color:#16a34a; font-size:12px;">Attendance for these days will automatically be synchronized as "Leave".</span>`,
      'Approve & Sync', 'cancel'
    ).subscribe(ok => {
      if (!ok) return;
      this.http.put(`${API_BASE}/teachers/leaves/${l.id}/approve`, {
        approve: true
      }).subscribe({
        next: () => {
          this.loadAll();
        },
        error: () => {}
      });
    });
  }

  openRejectDialog(l: LeaveDto) {
    const ref = this.dialog.open(RejectTeacherLeaveDialogComponent, {
      data: {
        id: l.id,
        teacherName: l.teacherName,
        employeeCode: l.employeeCode,
        leaveType: l.leaveType
      },
      disableClose: true,
      maxWidth: '92vw',
      width: '460px'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadAll();
      }
    });
  }

  deleteLeave(l: LeaveDto) {
    const isSelfCancel = this.isTeacher && l.status === 'Pending';
    const title = isSelfCancel ? 'Cancel Leave Application' : 'Delete Leave Record';
    const msg = isSelfCancel 
      ? `Are you sure you want to cancel your leave application for <strong>${l.fromDate.substring(0, 10)}</strong>?`
      : `Delete leave record for <strong>${l.teacherName}</strong>?`;

    this.confirm.confirm(title, msg, isSelfCancel ? 'Cancel Leave' : 'Delete', 'Dismiss').subscribe(ok => {
      if (!ok) return;
      this.http.delete(`${API_BASE}/teachers/leaves/${l.id}`).subscribe({
        next: () => {
          this.loadAll();
        },
        error: () => {}
      });
    });
  }

  loadRegularizations() {
    this.loadingRegs = true;
    const params: any = {};
    if (this.filterRegStatus && this.filterRegStatus !== 'All') params.status = this.filterRegStatus;
    if (this.filterRegTeacherId) params.teacherId = this.filterRegTeacherId;

    this.http.get<TeacherAttendanceRegularizationDto[]>(`${API_BASE}/teachers/regularizations`, { params }).subscribe({
      next: res => {
        this.regularizations = res;
        this.loadingRegs = false;
      },
      error: () => {
        this.loadingRegs = false;
      }
    });
  }

  openRegularizationDialog(teacherId?: string, targetDate?: string) {
    if (this.myProfile?.id && !this.myProfile.employeeCode) {
      const match = this.teachers.find(t => t.id === this.myProfile.id);
      if (match?.employeeCode) {
        this.myProfile.employeeCode = match.employeeCode;
      }
    }
    const ref = this.dialog.open(ApplyTeacherRegularizationDialogComponent, {
      data: {
        isTeacherSelf: this.isTeacher,
        isTeacher: this.isTeacher,
        teachers: this.teachers.filter(t => t.isActive !== false && !t.leavingDate),
        myProfile: this.myProfile,
        preSelectTeacherId: teacherId || this.myProfile?.id,
        targetTeacherId: teacherId || this.myProfile?.id,
        preSelectDate: targetDate,
        targetDate: targetDate,
        existingRegularizations: this.regularizations
      },
      disableClose: true,
      maxWidth: '92vw',
      width: '560px'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadRegularizations();
        const count = typeof res === 'object' && res.count ? res.count : 1;
        const tName = (typeof res === 'object' && res.teacherName) || 'Faculty Member';
        this.confirm.alert(
          'Attendance Regularization Requested',
          `Successfully submitted ${count} attendance regularization request(s) for ${tName}.\n\nThe request(s) are now sent for Admin review and approval.`,
          'success'
        );
      }
    });
  }

  openReviewRegularizationDialog(r: TeacherAttendanceRegularizationDto, isApproved: boolean) {
    const ref = this.dialog.open(ReviewTeacherRegularizationDialogComponent, {
      data: {
        regularization: r,
        approve: isApproved,
        isApproved: isApproved
      },
      disableClose: true,
      maxWidth: '92vw',
      width: '480px'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadRegularizations();
      }
    });
  }

  openPolicySettingsDialog() {
    const ref = this.dialog.open(LeavePolicySettingsDialogComponent, {
      disableClose: true,
      width: '850px',
      maxWidth: '96vw',
      panelClass: 'no-overflow-dialog'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadAll();
      }
    });
  }

  openRequestCancellationDialog(l: LeaveDto) {
    const ref = this.dialog.open(RequestLeaveCancellationDialogComponent, {
      data: { leave: l },
      disableClose: true,
      maxWidth: '95vw',
      width: '640px',
      panelClass: 'no-overflow-dialog'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadAll();
      }
    });
  }

  openReviewCancellationDialog(l: LeaveDto) {
    const ref = this.dialog.open(ReviewLeaveCancellationDialogComponent, {
      data: { leave: l },
      disableClose: true,
      maxWidth: '94vw',
      width: '600px'
    });
    ref.afterClosed().subscribe(res => {
      if (res) {
        this.loadAll();
      }
    });
  }

  formatLeaveType(type: string): string {
    if (!type) return 'Leave';
    return type.replace(/([A-Z])/g, ' $1').trim();
  }

  formatBalanceLeaveType(type: string): string {
    switch (type) {
      case 'CasualLeave': return 'Casual Leave (CL)';
      case 'SickLeave': return 'Sick Leave (SL)';
      case 'EarnedLeave': return 'Earned Leave (EL)';
      case 'UnpaidLeave': return 'Unpaid Leave (LWP)';
      default: return this.formatLeaveType(type);
    }
  }

  getLeaveIcon(type: string): string {
    switch (type) {
      case 'CasualLeave': return 'beach_access';
      case 'SickLeave': return 'medical_services';
      case 'EarnedLeave': return 'flight_takeoff';
      case 'UnpaidLeave': return 'money_off';
      default: return 'event_note';
    }
  }

  getBalMeterPercent(b: any): number {
    if (!b || !b.allocatedDays || b.allocatedDays <= 0) return 0;
    const pct = Math.round((b.availableBalance / b.allocatedDays) * 100);
    return Math.max(0, Math.min(100, pct));
  }

  toUtc(val: any): Date | null {
    if (!val) return null;
    if (val instanceof Date) return val;
    let str = String(val).trim();
    if (!str) return null;
    // Pure date without time (e.g. 2026-09-27)
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return new Date(str + 'T00:00:00');
    }
    // Standardize space separator to ISO 'T'
    str = str.replace(' ', 'T');
    // If timestamp string lacks timezone indicator (no 'Z' and no offset +/-HH:mm), mark as UTC ('Z')
    if (!str.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(str)) {
      str = str + 'Z';
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'Approved': return 'check_circle';
      case 'Rejected': return 'cancel';
      default: return 'hourglass_top';
    }
  }

  triggerMonthlyLeaveAccrual() {
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const monthName = new Date(currentYear, currentMonth - 1, 1).toLocaleString('default', { month: 'long' });

    this.confirm.confirm(
      'Run Monthly Leave Accrual Engine',
      `Run automated corporate-style monthly leave credit for <strong>${monthName} ${currentYear}</strong>?<br><br>` +
      `<div style="font-size:12px; color:#475569; background:#f1f5f9; padding:10px; border-radius:8px; border:1px solid #cbd5e1;">` +
      `• Credits <strong>+1.00 CL</strong>, <strong>+0.83 SL</strong>, <strong>+1.25 EL</strong> to all active faculty.<br>` +
      `• Pro-rata calculation for new joiners based on joining date.<br>` +
      `• Safe & Idempotent: Skips employees already credited for this month.<br>` +
      `• Immutable audit trail logged in database.</div>`,
      'Execute Leave Accrual', 'Cancel'
    ).subscribe(ok => {
      if (!ok) return;
      this.loading = true;
      this.http.post<any>(`${API_BASE}/teachers/leaves/accrue-monthly`, {
        month: currentMonth,
        year: currentYear
      }).subscribe({
        next: (res) => {
          this.loading = false;
          const staffCount = res?.totalStaffProcessed ?? res?.accruedCount ?? res?.totalEligible ?? 0;
          const cl = res?.totalClAccrued ?? res?.totalCLCredited ?? 0;
          const sl = res?.totalSlAccrued ?? res?.totalSLCredited ?? 0;
          const el = res?.totalElAccrued ?? res?.totalELCredited ?? 0;

          this.confirm.alert(
            'Leave Accrual Completed',
            `<strong>Accrual Processed Successfully!</strong><br><br>` +
            (res?.message ? `<div style="background:#eff6ff; color:#1e40af; padding:8px 12px; border-radius:6px; border:1px solid #bfdbfe; margin-bottom:12px; font-weight:600;">${res.message}</div>` : '') +
            `• Eligible Employees: <strong>${staffCount}</strong><br>` +
            `• Successfully Credited: <strong>${staffCount}</strong><br>` +
            `• Total Leave Quota Added:<br>` +
            `  &nbsp;&nbsp;<b>CL:</b> +${cl} | <b>SL:</b> +${sl} | <b>EL:</b> +${el}`
          );
          this.loadAll();
        },
        error: (err) => {
          this.loading = false;
          this.confirm.alert('Error', err?.error?.message || 'Failed to process monthly leave accrual.');
        }
      });
    });
  }
}
