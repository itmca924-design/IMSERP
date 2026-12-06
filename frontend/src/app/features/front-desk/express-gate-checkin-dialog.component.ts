import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { environment } from '../../../environments/environment';

interface ExpressStudentRef {
  id: string;
  studentName: string;
  parentName: string;
  motherName: string;
  parentPhone: string;
  className: string;
  sectionName: string;
  rollNumber: string;
  admissionNumber: string;
}

interface ActiveVisitorRow {
  id: string;
  visitorNumber: string;
  visitorType: string;
  visitorName: string;
  contactNumber?: string;
  studentName?: string;
  studentClass?: string;
  personToMeet?: string;
  purpose: string;
  checkInTime: string;
  status: string;
}

interface PurposePreset {
  id: string;
  label: string;
  icon: string;
  personToMeet: string;
  department: string;
  isSafety?: boolean;
}

@Component({
  selector: 'app-express-gate-checkin-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatTabsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule,
    MatProgressBarModule
  ],
  template: `
    <div class="express-gate-shell">
      <!-- AGENTS.md Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>bolt</mat-icon>
          </div>
          <div class="header-text">
            <h2 class="dialog-title">Express Parent Gate Check-In</h2>
            <p class="dialog-subtitle">
              <strong>{{ instituteName }}</strong>
              <span> • 3-Click Paperless Gate Pass &amp; Live Campus Desk</span>
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()" matTooltip="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Strict Single Loader -->
      <div class="loader-slot">
        @if (busy) {
          <mat-progress-bar mode="indeterminate" color="primary"></mat-progress-bar>
        }
      </div>

      <div class="dialog-body">
        <mat-tab-group [(selectedIndex)]="activeTabIndex" class="gate-tabs" animationDuration="160ms">
          <!-- TAB 1: 3-Click Express Check-In -->
          <mat-tab>
            <ng-template mat-tab-label>
              <mat-icon class="tab-ic">how_to_reg</mat-icon>
              <span>Express Check-In</span>
            </ng-template>

            <div class="tab-pane">
              @if (issuedPass) {
                <!-- Instant Digital Pass Confirmation -->
                <div class="pass-success-card">
                  <div class="pass-top-badge">
                    <mat-icon>verified</mat-icon>
                    <span>CHECKED IN • PAPERLESS DIGITAL PASS</span>
                  </div>
                  <div class="pass-code">{{ issuedPass.visitorNumber || 'PASS ISSUED' }}</div>
                  <div class="pass-grid">
                    <div class="pass-kv">
                      <span class="k">Visitor</span>
                      <strong>{{ issuedPass.visitorName }}</strong>
                    </div>
                    <div class="pass-kv">
                      <span class="k">Mobile</span>
                      <strong>{{ issuedPass.contactNumber || '—' }}</strong>
                    </div>
                    @if (issuedPass.studentName) {
                      <div class="pass-kv">
                        <span class="k">Student</span>
                        <strong>{{ issuedPass.studentName }} ({{ issuedPass.studentClass || '—' }})</strong>
                      </div>
                    }
                    <div class="pass-kv">
                      <span class="k">Purpose</span>
                      <strong>{{ issuedPass.purpose }}</strong>
                    </div>
                    <div class="pass-kv">
                      <span class="k">Entry Time (IST)</span>
                      <strong>{{ toUtcIso(issuedPass.checkInTime) | date:'dd MMM yyyy, hh:mm a':'Asia/Kolkata' }}</strong>
                    </div>
                  </div>

                  <div class="pass-actions">
                    @if (issuedPass.contactNumber) {
                      <button type="button" mat-stroked-button class="wa-alert-btn" (click)="sendWhatsAppPass(issuedPass)">
                        <mat-icon>chat</mat-icon>
                        <span>Send WhatsApp Alert</span>
                      </button>
                    }
                    <button type="button" mat-stroked-button (click)="printMiniSlip(issuedPass)">
                      <mat-icon>print</mat-icon>
                      <span>Print Mini Slip</span>
                    </button>
                    <button type="button" mat-flat-button color="primary" (click)="resetForNextEntry()">
                      <mat-icon>add</mat-icon>
                      <span>Next Check-In</span>
                    </button>
                  </div>
                </div>
              } @else {
                <form [formGroup]="form" (ngSubmit)="submitCheckIn()" class="express-form">
                  <!-- Mode Switcher: Parent vs Walk-In Visitor -->
                  <div class="mode-pills">
                    <button type="button" class="mode-pill" [class.active]="entryMode === 'parent'" (click)="setEntryMode('parent')">
                      <mat-icon>family_restroom</mat-icon>
                      <span>Parent / Guardian (Auto-Fill)</span>
                    </button>
                    <button type="button" class="mode-pill" [class.active]="entryMode === 'guest'" (click)="setEntryMode('guest')">
                      <mat-icon>person_outline</mat-icon>
                      <span>Walk-In Guest / Delivery</span>
                    </button>
                  </div>

                  <!-- STEP 1: 1-Box Student / Parent Lookup -->
                  @if (entryMode === 'parent') {
                    <div class="step-block">
                      <div class="step-label">
                        <span class="step-num">1</span>
                        <span>Search by Parent Mobile Number or Student Name</span>
                      </div>

                      <mat-form-field appearance="outline" class="full-w search-field" subscriptSizing="dynamic">
                        <mat-icon matPrefix color="primary">search</mat-icon>
                        <input
                          matInput
                          formControlName="lookupQuery"
                          placeholder="Type mobile (e.g. 98765...) or student name..."
                          autocomplete="off">
                        @if (form.get('lookupQuery')?.value) {
                          <button type="button" mat-icon-button matSuffix (click)="clearSelectedStudent()">
                            <mat-icon>close</mat-icon>
                          </button>
                        }
                      </mat-form-field>

                      @if (!selectedStudent && filteredStudents.length > 0) {
                        <div class="lookup-results">
                          @for (s of filteredStudents; track s.id) {
                            <button type="button" class="lookup-row" (click)="selectStudent(s)">
                              <div class="lr-main">
                                <strong>{{ s.studentName }}</strong>
                                <span class="lr-cls">{{ s.className }}{{ s.sectionName ? '-' + s.sectionName : '' }}</span>
                              </div>
                              <div class="lr-sub">
                                <span>F: {{ s.parentName || '—' }}</span>
                                @if (s.parentPhone) {
                                  <span class="lr-phone">📱 {{ s.parentPhone }}</span>
                                }
                              </div>
                            </button>
                          }
                        </div>
                      }

                      @if (selectedStudent) {
                        <div class="selected-student-card">
                          <div class="ss-left">
                            <div class="ss-title">
                              <mat-icon>check_circle</mat-icon>
                              <strong>{{ selectedStudent.studentName }}</strong>
                              <span class="ss-cls">{{ selectedStudent.className }}{{ selectedStudent.sectionName ? '-' + selectedStudent.sectionName : '' }}</span>
                            </div>
                            <div class="ss-meta">
                              <span>Father: <strong>{{ selectedStudent.parentName || '—' }}</strong></span>
                              @if (selectedStudent.motherName) {
                                <span> • Mother: <strong>{{ selectedStudent.motherName }}</strong></span>
                              }
                              @if (selectedStudent.parentPhone) {
                                <span> • 📱 <strong>{{ selectedStudent.parentPhone }}</strong></span>
                              }
                            </div>
                          </div>
                          <button type="button" mat-icon-button (click)="clearSelectedStudent()" matTooltip="Change Student">
                            <mat-icon>edit</mat-icon>
                          </button>
                        </div>

                        <!-- 1-Tap Who Came Chips -->
                        <div class="relation-row">
                          <span class="rel-lbl">Who arrived?</span>
                          <button type="button" class="rel-chip" [class.active]="selectedRelation === 'Father'" (click)="pickRelation('Father')">
                            👨 Father {{ selectedStudent.parentName ? '(' + selectedStudent.parentName + ')' : '' }}
                          </button>
                          <button type="button" class="rel-chip" [class.active]="selectedRelation === 'Mother'" (click)="pickRelation('Mother')">
                            👩 Mother {{ selectedStudent.motherName ? '(' + selectedStudent.motherName + ')' : '' }}
                          </button>
                          <button type="button" class="rel-chip" [class.active]="selectedRelation === 'Guardian'" (click)="pickRelation('Guardian')">
                            🧑 Other Guardian
                          </button>
                        </div>
                      }
                    </div>
                  }

                  <!-- Visitor Name & Contact (Auto-filled for Parent, manual for Guest/Guardian) -->
                  @if (entryMode === 'guest' || selectedRelation === 'Guardian' || !selectedStudent) {
                    <div class="two-col-grid">
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Visitor Name *</mat-label>
                        <mat-icon matPrefix>person</mat-icon>
                        <input matInput formControlName="visitorName" placeholder="Full name">
                      </mat-form-field>
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Mobile Number</mat-label>
                        <mat-icon matPrefix>phone</mat-icon>
                        <input matInput formControlName="contactNumber" placeholder="10-digit mobile">
                      </mat-form-field>
                    </div>
                  }

                  <!-- STEP 2: 1-Tap Purpose Chips -->
                  <div class="step-block">
                    <div class="step-label">
                      <span class="step-num">2</span>
                      <span>Select Purpose (1 Tap)</span>
                    </div>
                    <div class="purpose-chips">
                      @for (p of purposePresets; track p.id) {
                        <button
                          type="button"
                          class="purpose-chip"
                          [class.active]="selectedPurposeId === p.id"
                          [class.safety]="p.isSafety"
                          (click)="selectPurpose(p)">
                          <mat-icon>{{ p.icon }}</mat-icon>
                          <span>{{ p.label }}</span>
                        </button>
                      }
                    </div>

                    @if (selectedPurposeId === 'early_pickup') {
                      <div class="safety-banner">
                        <mat-icon>shield</mat-icon>
                        <span><strong>Child Safety Mode:</strong> Early pickup logged with IST timestamp. After check-in, use 1-click <strong>WhatsApp Alert</strong> to notify the registered parent immediately.</span>
                      </div>
                    }

                    @if (selectedPurposeId === 'other') {
                      <mat-form-field appearance="outline" class="full-w" style="margin-top: 8px;" subscriptSizing="dynamic">
                        <mat-label>Specify Purpose *</mat-label>
                        <input matInput formControlName="customPurpose" placeholder="e.g. Document submission / Courier">
                      </mat-form-field>
                    }
                  </div>

                  <!-- STEP 3: Submit -->
                  <div class="submit-bar">
                    <button
                      type="submit"
                      mat-flat-button
                      color="primary"
                      class="checkin-submit-btn"
                      [disabled]="busy || !canSubmit()">
                      <mat-icon>check_circle</mat-icon>
                      <span>Check-In &amp; Generate Express Pass</span>
                    </button>
                  </div>
                </form>
              }
            </div>
          </mat-tab>

          <!-- TAB 2: Live Inside Campus + 1-Tap Check-Out -->
          <mat-tab>
            <ng-template mat-tab-label>
              <mat-icon class="tab-ic">sensors</mat-icon>
              <span>Inside Campus ({{ activeVisitors.length }})</span>
            </ng-template>

            <div class="tab-pane">
              <div class="inside-header-row">
                <span class="inside-status-pill">
                  <span class="live-dot"></span>
                  <strong>{{ activeVisitors.length }}</strong> Currently Inside Campus
                </span>
                <button type="button" mat-stroked-button (click)="loadActiveVisitors()" [disabled]="busy">
                  <mat-icon>refresh</mat-icon>
                  Refresh
                </button>
              </div>

              @if (activeVisitors.length === 0) {
                <div class="empty-inside">
                  <mat-icon>check_circle_outline</mat-icon>
                  <p>No visitors currently inside campus.</p>
                </div>
              } @else {
                <div class="inside-list">
                  @for (v of activeVisitors; track v.id) {
                    <div class="inside-card">
                      <div class="ic-info">
                        <div class="ic-top">
                          <strong>{{ v.visitorName }}</strong>
                          <span class="ic-pass">{{ v.visitorNumber }}</span>
                          <span class="ic-dur">{{ getMinutesInside(v.checkInTime) }}</span>
                        </div>
                        <div class="ic-meta">
                          @if (v.studentName) {
                            <span>👨‍🎓 {{ v.studentName }} ({{ v.studentClass || '—' }})</span>
                            <span>•</span>
                          }
                          <span>{{ v.purpose }}</span>
                          <span>•</span>
                          <span>In: {{ toUtcIso(v.checkInTime) | date:'hh:mm a':'Asia/Kolkata' }} IST</span>
                        </div>
                      </div>
                      <div class="ic-actions">
                        <button type="button" mat-flat-button color="primary" class="checkout-btn"
                          (click)="quickCheckOut(v)" [disabled]="busy">
                          <mat-icon>logout</mat-icon>
                          Check-Out
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </mat-tab>
        </mat-tab-group>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; }
    .express-gate-shell { display: flex; flex-direction: column; height: 100%; background: #ffffff; overflow: hidden; }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 14px 20px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0;
    }
    .header-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .header-icon-box {
      width: 42px; height: 42px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25); flex-shrink: 0;
    }
    .dialog-title { margin: 0; font-size: 1.1rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
    .dialog-subtitle { margin: 2px 0 0; font-size: 0.79rem; color: #3b82f6; strong { color: #1e40af; } }
    .close-btn { color: #64748b; &:hover { color: #1e293b; } }

    .loader-slot { height: 3px; background: #f1f5f9; flex-shrink: 0; mat-progress-bar { height: 3px; } }
    .dialog-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }

    .gate-tabs {
      flex: 1; min-height: 0; display: flex; flex-direction: column;
      ::ng-deep .mat-mdc-tab-body-wrapper { flex: 1; min-height: 0; }
      ::ng-deep .mat-mdc-tab-body-content { height: 100%; overflow-y: auto; }
    }
    .tab-ic { font-size: 18px; width: 18px; height: 18px; margin-right: 6px; }
    .tab-pane { padding: 16px 20px 20px; display: flex; flex-direction: column; gap: 14px; }

    .mode-pills { display: flex; gap: 8px; flex-wrap: wrap; }
    .mode-pill {
      flex: 1 1 180px; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      padding: 9px 14px; border-radius: 10px; border: 1.5px solid #e2e8f0; background: #f8fafc;
      color: #475569; font-weight: 600; font-size: 0.84rem; cursor: pointer; transition: all 0.15s ease;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &.active { background: #eff6ff; border-color: #2563eb; color: #1e3a8a; }
    }

    .express-form { display: flex; flex-direction: column; gap: 14px; }
    .step-block { display: flex; flex-direction: column; gap: 8px; }
    .step-label {
      display: flex; align-items: center; gap: 8px; font-size: 0.84rem; font-weight: 700; color: #1e293b;
      .step-num {
        width: 22px; height: 22px; border-radius: 50%; background: #2563eb; color: #ffffff;
        font-size: 0.75rem; font-weight: 800; display: inline-flex; align-items: center; justify-content: center;
      }
    }
    .full-w { width: 100%; }

    .lookup-results {
      border: 1px solid #cbd5e1; border-radius: 10px; max-height: 195px; overflow-y: auto;
      background: #ffffff; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
    }
    .lookup-row {
      width: 100%; text-align: left; padding: 9px 14px; border: none; border-bottom: 1px solid #f1f5f9;
      background: #ffffff; cursor: pointer; display: flex; flex-direction: column; gap: 2px;
      &:last-child { border-bottom: none; }
      &:hover { background: #eff6ff; }
      .lr-main { display: flex; align-items: center; gap: 8px; font-size: 0.86rem; color: #0f172a; }
      .lr-cls { font-size: 0.72rem; font-weight: 700; background: #dbeafe; color: #1e40af; padding: 1px 7px; border-radius: 999px; }
      .lr-sub { font-size: 0.75rem; color: #64748b; display: flex; gap: 10px; flex-wrap: wrap; }
      .lr-phone { color: #047857; font-weight: 600; }
    }

    .selected-student-card {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 14px; border-radius: 10px; background: #ecfdf5; border: 1.5px solid #6ee7b7;
      .ss-title { display: flex; align-items: center; gap: 7px; color: #065f46; font-size: 0.9rem; mat-icon { font-size: 18px; width: 18px; height: 18px; color: #059669; } }
      .ss-cls { font-size: 0.73rem; font-weight: 700; background: #ffffff; color: #047857; padding: 2px 8px; border-radius: 999px; border: 1px solid #a7f3d0; }
      .ss-meta { margin-top: 3px; font-size: 0.77rem; color: #334155; }
    }

    .relation-row { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 2px; }
    .rel-lbl { font-size: 0.76rem; font-weight: 700; color: #475569; }
    .rel-chip {
      padding: 6px 11px; border-radius: 999px; border: 1px solid #cbd5e1; background: #f8fafc;
      color: #334155; font-size: 0.78rem; font-weight: 600; cursor: pointer;
      &.active { background: #2563eb; border-color: #1d4ed8; color: #ffffff; }
    }

    .two-col-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
      @media (max-width: 580px) { grid-template-columns: 1fr; }
    }

    .purpose-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .purpose-chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 10px;
      border: 1.5px solid #e2e8f0; background: #f8fafc; color: #334155; font-size: 0.81rem; font-weight: 600;
      cursor: pointer; transition: all 0.14s ease;
      mat-icon { font-size: 17px; width: 17px; height: 17px; }
      &:hover { border-color: #93c5fd; background: #eff6ff; }
      &.active { background: #2563eb; border-color: #1d4ed8; color: #ffffff; }
      &.safety.active { background: #dc2626; border-color: #b91c1c; color: #ffffff; }
    }

    .safety-banner {
      display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 8px;
      background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 0.78rem;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #dc2626; flex-shrink: 0; }
    }

    .submit-bar { padding-top: 4px; }
    .checkin-submit-btn { width: 100%; height: 44px; font-size: 0.92rem; font-weight: 700; border-radius: 10px; }

    /* Pass Confirmation */
    .pass-success-card {
      border: 1.5px solid #86efac; background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%);
      border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 14px; align-items: center; text-align: center;
    }
    .pass-top-badge {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px;
      background: #dcfce7; color: #166534; font-size: 0.74rem; font-weight: 800;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .pass-code { font-size: 1.45rem; font-weight: 800; color: #1e3a8a; letter-spacing: 0.04em; }
    .pass-grid {
      width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; text-align: left;
      background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;
      @media (max-width: 540px) { grid-template-columns: 1fr; }
    }
    .pass-kv { display: flex; flex-direction: column; gap: 2px; .k { font-size: 0.72rem; color: #64748b; } strong { font-size: 0.85rem; color: #0f172a; } }
    .pass-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; width: 100%; }
    .wa-alert-btn { color: #15803d !important; border-color: #86efac !important; }

    /* Inside Campus Tab */
    .inside-header-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .inside-status-pill {
      display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border-radius: 999px;
      background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; font-size: 0.82rem;
      .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; display: inline-block; }
    }
    .empty-inside { text-align: center; padding: 36px 16px; color: #64748b; mat-icon { font-size: 40px; width: 40px; height: 40px; color: #10b981; } }
    .inside-list { display: flex; flex-direction: column; gap: 10px; }
    .inside-card {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      padding: 12px 14px; border-radius: 10px; border: 1px solid #e2e8f0; background: #f8fafc;
      .ic-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.9rem; color: #0f172a; }
      .ic-pass { font-size: 0.72rem; font-weight: 700; background: #eff6ff; color: #1e40af; padding: 2px 7px; border-radius: 6px; }
      .ic-dur { font-size: 0.72rem; font-weight: 700; color: #d97706; }
      .ic-meta { margin-top: 3px; font-size: 0.76rem; color: #64748b; display: flex; gap: 6px; flex-wrap: wrap; }
      .checkout-btn { height: 34px; border-radius: 8px; font-size: 0.8rem; }
    }
  `]
})
export class ExpressGateCheckInDialogComponent implements OnInit {
  private http = inject(HttpClient);
  private fb = inject(FormBuilder);
  private dialogRef = inject(MatDialogRef<ExpressGateCheckInDialogComponent>);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private cdr = inject(ChangeDetectorRef);

  busy = false;
  activeTabIndex = 0;
  entryMode: 'parent' | 'guest' = 'parent';
  selectedRelation: 'Father' | 'Mother' | 'Guardian' = 'Father';
  selectedPurposeId = 'meet_principal';

  students: ExpressStudentRef[] = [];
  selectedStudent: ExpressStudentRef | null = null;
  activeVisitors: ActiveVisitorRow[] = [];
  issuedPass: ActiveVisitorRow | null = null;
  hasAnyChange = false;

  purposePresets: PurposePreset[] = [
    { id: 'meet_principal', label: 'Meet Principal / Office', icon: 'business_center', personToMeet: 'Principal / Office', department: 'Administration' },
    { id: 'meet_teacher', label: 'Meet Class Teacher', icon: 'school', personToMeet: 'Class Teacher', department: 'Academics' },
    { id: 'fee_counter', label: 'Fee Counter / Accounts', icon: 'payments', personToMeet: 'Accounts Desk', department: 'Fees & Accounts' },
    { id: 'early_pickup', label: 'Early Child Pickup', icon: 'directions_run', personToMeet: 'Class Teacher / Gate', department: 'Student Safety', isSafety: true },
    { id: 'admission', label: 'Admission / Enquiry', icon: 'person_add', personToMeet: 'Admission Desk', department: 'Admissions' },
    { id: 'other', label: 'Other', icon: 'more_horiz', personToMeet: 'Front Desk', department: 'General' }
  ];

  form: FormGroup = this.fb.group({
    lookupQuery: [''],
    visitorName: ['', Validators.required],
    contactNumber: [''],
    customPurpose: ['']
  });

  get instituteName(): string { return this.authService.getInstituteName() || 'Institute'; }

  get filteredStudents(): ExpressStudentRef[] {
    const q = (this.form.get('lookupQuery')?.value || '').trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const qDigits = q.replace(/\D/g, '');
    return this.students.filter(s =>
      s.studentName.toLowerCase().includes(q) ||
      s.parentName.toLowerCase().includes(q) ||
      s.rollNumber.toLowerCase().includes(q) ||
      s.admissionNumber.toLowerCase().includes(q) ||
      (qDigits.length >= 3 && s.parentPhone.replace(/\D/g, '').includes(qDigits))
    ).slice(0, 8);
  }

  ngOnInit(): void {
    this.loadStudents();
    this.loadActiveVisitors();
  }

  private loadStudents(): void {
    let params = new HttpParams();
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<any[]>(`${environment.apiUrl}/students`, { params }).subscribe({
      next: (list) => {
        this.students = (list || [])
          .filter(s => s.isActive !== false)
          .map(s => ({
            id: s.id,
            studentName: s.studentName || '',
            parentName: s.parentName || '',
            motherName: s.motherName || '',
            parentPhone: s.parentWhatsAppPhone || s.parentPhone || '',
            className: s.className || s.batchName || '',
            sectionName: s.sectionName || '',
            rollNumber: s.schoolRollNumber || s.rollNumber || '',
            admissionNumber: s.admissionNumber || ''
          }));
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  loadActiveVisitors(): void {
    this.busy = true;
    const params = new HttpParams().set('status', 'Active');
    this.http.get<ActiveVisitorRow[]>(`${environment.apiUrl}/front-desk/visitors`, { params }).subscribe({
      next: (res) => {
        this.activeVisitors = res || [];
        this.busy = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.busy = false;
        this.cdr.markForCheck();
      }
    });
  }

  setEntryMode(mode: 'parent' | 'guest'): void {
    this.entryMode = mode;
    if (mode === 'guest') {
      this.selectedStudent = null;
      this.form.patchValue({ lookupQuery: '', visitorName: '', contactNumber: '' });
    }
  }

  selectStudent(s: ExpressStudentRef): void {
    this.selectedStudent = s;
    this.selectedRelation = 'Father';
    this.form.patchValue({
      lookupQuery: `${s.studentName} (${s.parentPhone || s.className})`,
      visitorName: s.parentName || `${s.studentName}'s Parent`,
      contactNumber: s.parentPhone || ''
    });
  }

  clearSelectedStudent(): void {
    this.selectedStudent = null;
    this.form.patchValue({ lookupQuery: '', visitorName: '', contactNumber: '' });
  }

  pickRelation(rel: 'Father' | 'Mother' | 'Guardian'): void {
    this.selectedRelation = rel;
    if (!this.selectedStudent) return;
    if (rel === 'Father') {
      this.form.patchValue({ visitorName: this.selectedStudent.parentName || `${this.selectedStudent.studentName}'s Father` });
    } else if (rel === 'Mother') {
      this.form.patchValue({ visitorName: this.selectedStudent.motherName || `${this.selectedStudent.studentName}'s Mother` });
    } else {
      this.form.patchValue({ visitorName: '' });
    }
  }

  selectPurpose(p: PurposePreset): void {
    this.selectedPurposeId = p.id;
  }

  canSubmit(): boolean {
    const name = (this.form.get('visitorName')?.value || '').trim();
    if (!name) return false;
    if (this.selectedPurposeId === 'other' && !(this.form.get('customPurpose')?.value || '').trim()) return false;
    return true;
  }

  submitCheckIn(): void {
    if (!this.canSubmit() || this.busy) return;
    const preset = this.purposePresets.find(p => p.id === this.selectedPurposeId) || this.purposePresets[0];
    const purposeText = this.selectedPurposeId === 'other'
      ? (this.form.get('customPurpose')?.value || '').trim()
      : preset.label;

    const payload: any = {
      visitorType: this.entryMode === 'parent' ? 'Parent' : 'Visitor',
      visitorName: (this.form.get('visitorName')?.value || '').trim(),
      contactNumber: (this.form.get('contactNumber')?.value || '').trim(),
      studentId: this.selectedStudent?.id || null,
      studentName: this.selectedStudent?.studentName || '',
      studentClass: this.selectedStudent
        ? `${this.selectedStudent.className}${this.selectedStudent.sectionName ? '-' + this.selectedStudent.sectionName : ''}`
        : '',
      personToMeet: preset.personToMeet,
      departmentToVisit: preset.department,
      purpose: purposeText,
      numberOfVisitors: 1,
      remarks: this.entryMode === 'parent' && this.selectedStudent ? `Express Gate (${this.selectedRelation})` : 'Express Gate'
    };

    this.busy = true;
    this.http.post<ActiveVisitorRow>(`${environment.apiUrl}/front-desk/visitors`, payload).subscribe({
      next: (res) => {
        this.busy = false;
        this.hasAnyChange = true;
        this.issuedPass = res;
        this.loadActiveVisitors();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.busy = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Check-In Failed', err?.error?.message || 'Could not save visitor check-in.', 'danger');
      }
    });
  }

  resetForNextEntry(): void {
    this.issuedPass = null;
    this.selectedStudent = null;
    this.selectedRelation = 'Father';
    this.selectedPurposeId = 'meet_principal';
    this.form.reset({ lookupQuery: '', visitorName: '', contactNumber: '', customPurpose: '' });
  }

  quickCheckOut(v: ActiveVisitorRow): void {
    this.busy = true;
    this.http.put(`${environment.apiUrl}/front-desk/visitors/${v.id}/checkout`, null).subscribe({
      next: () => {
        this.busy = false;
        this.hasAnyChange = true;
        this.loadActiveVisitors();
      },
      error: (err) => {
        this.busy = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Check-Out Failed', err?.error?.message || 'Could not check out visitor.', 'danger');
      }
    });
  }

  toUtcIso(iso?: string): string {
    if (!iso) return '';
    const trimmed = iso.trim();
    if (/[zZ]$|[+\-]\d{2}:?\d{2}$/.test(trimmed)) return trimmed;
    return `${trimmed}Z`;
  }

  getMinutesInside(checkInIso: string): string {
    const dt = new Date(this.toUtcIso(checkInIso));
    if (isNaN(dt.getTime())) return '';
    const mins = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 60000));
    if (mins < 60) return `${mins} min inside`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m inside`;
  }

  sendWhatsAppPass(pass: ActiveVisitorRow): void {
    const digits = (pass.contactNumber || '').replace(/\D/g, '');
    if (!digits) return;
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const timeStr = new Date(this.toUtcIso(pass.checkInTime)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
    const text = `*${this.instituteName} — Gate Entry Alert*\nPass No: *${pass.visitorNumber}*\nVisitor: *${pass.visitorName}*\n${pass.studentName ? `Student: *${pass.studentName}* (${pass.studentClass || ''})\n` : ''}Purpose: *${pass.purpose}*\nTime: ${timeStr} IST`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
  }

  printMiniSlip(pass: ActiveVisitorRow): void {
    const timeStr = new Date(this.toUtcIso(pass.checkInTime)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
    const win = window.open('', '_blank', 'width=360,height=440');
    if (!win) return;
    win.document.write(`
      <html><head><title>Gate Pass - ${pass.visitorNumber}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 14px; font-size: 13px; color: #0f172a; }
        .box { border: 1.5px dashed #334155; padding: 12px; border-radius: 8px; }
        h3 { margin: 0 0 4px; text-align: center; font-size: 15px; }
        .sub { text-align: center; font-size: 11px; color: #475569; margin-bottom: 10px; }
        .row { display: flex; justify-content: space-between; margin: 5px 0; border-bottom: 1px dotted #cbd5e1; padding-bottom: 3px; }
        .sign { margin-top: 22px; display: flex; justify-content: space-between; font-size: 11px; color: #475569; }
      </style></head>
      <body onload="window.print(); window.close();">
        <div class="box">
          <h3>${this.instituteName}</h3>
          <div class="sub">EXPRESS GATE PASS • ${pass.visitorNumber}</div>
          <div class="row"><span>Visitor:</span><strong>${pass.visitorName}</strong></div>
          <div class="row"><span>Mobile:</span><strong>${pass.contactNumber || '—'}</strong></div>
          ${pass.studentName ? `<div class="row"><span>Student:</span><strong>${pass.studentName} (${pass.studentClass || ''})</strong></div>` : ''}
          <div class="row"><span>Purpose:</span><strong>${pass.purpose}</strong></div>
          <div class="row"><span>In Time (IST):</span><strong>${timeStr}</strong></div>
          <div class="sign"><span>Visitor Sign</span><span>Gate / Office Sign</span></div>
        </div>
      </body></html>
    `);
    win.document.close();
  }

  close(): void {
    this.dialogRef.close(this.hasAnyChange);
  }
}
