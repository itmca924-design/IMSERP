import { Component, Inject, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { CoachingService, ExamAdmitCardDto, StudentAdmitCardItemDto } from '../../core/services/coaching.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';

export interface ExamAdmitCardDialogData {
  testId: string;
  testTitle?: string;
}

@Component({
  selector: 'app-exam-admit-card-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    MatChipsModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatSlideToggleModule
  ],
  template: `
    <div class="admit-modal-container">
      <!-- Modal Top Action Header -->
      <div class="modal-actions no-print">
        <div class="modal-title">
          <div class="title-badge">
            <mat-icon>confirmation_number</mat-icon>
          </div>
          <div class="title-text-group">
            <div class="title-row">
              <span class="main-title">Exam Admit Cards &amp; Hall Tickets</span>
              @if (data.testTitle) {
                <span class="exam-title-badge">{{ data.testTitle }}</span>
              }
            </div>
            <span class="sub-title">परीक्षा प्रवेश पत्र &bull; Official Examination Controller</span>
          </div>
        </div>
    
        <div class="btn-group">
          <!-- Policy Switch (Routine / General vs Strict Fee Policy) -->
          <div class="sharp-toggle-chip"
            [class.chip-weekly]="allowAllStudents"
            [class.chip-strict]="!allowAllStudents"
            (click)="allowAllStudents = !allowAllStudents"
            [matTooltip]="allowAllStudents ? 'General Exam Mode: All students can appear in exam (Click for Strict Mode)' : 'Strict Mode: Dues pending flagged (Click for General Exam Mode)'">
            <span class="indicator-dot"></span>
            <span class="chip-text">{{ allowAllStudents ? 'General Exam (Allow All)' : 'Strict Fee Check' }}</span>
            <mat-icon class="toggle-icon">swap_horiz</mat-icon>
          </div>
    
          <!-- Dues on Print Switch -->
          @if (allowAllStudents) {
            <div class="sharp-toggle-chip"
              [class.chip-due-on]="showDueNoticeOnPrint"
              [class.chip-due-off]="!showDueNoticeOnPrint"
              (click)="showDueNoticeOnPrint = !showDueNoticeOnPrint"
              [matTooltip]="showDueNoticeOnPrint ? 'Fee due printed on card (Click to hide)' : 'Fee due hidden from card (Click to show)'">
              <mat-icon class="chip-icon">{{ showDueNoticeOnPrint ? 'receipt_long' : 'visibility_off' }}</mat-icon>
              <span class="chip-text">{{ showDueNoticeOnPrint ? 'Fee on Card: Show' : 'Fee on Card: Hide' }}</span>
            </div>
          }
    
          <div class="header-divider"></div>
    
          <button class="header-action-btn wa-btn" (click)="shareWhatsApp()" [disabled]="!activeStudent" matTooltip="Send Admit Card on Parent WhatsApp" matButton="filled">
            <mat-icon class="wa-mat-icon">
              <svg class="wa-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
              </svg>
            </mat-icon>
            <span>WhatsApp</span>
          </button>
    
          <button class="header-action-btn print-btn" (click)="printAdmitCard()" [disabled]="(printAllBatchMode ? printableBatchStudents.length : filteredStudents.length) === 0" matTooltip="Print Hall Ticket" matButton="filled">
            <mat-icon>print</mat-icon>
            <span>{{ printAllBatchMode ? 'Print Eligible (' + printableBatchStudents.length + ')' : 'Print Current' }}</span>
          </button>
    
          <button class="header-close-btn" (click)="dialogRef.close()" matTooltip="Close (Esc)" mat-icon-button>
            <mat-icon>close</mat-icon>
          </button>
        </div>
      </div>
    
      <!-- Controls & Candidate Switcher Strip -->
      @if (!loading && admitCardData) {
        <div class="controls-strip no-print">
          <div class="strip-left">
            <!-- Student Selector -->
            <mat-form-field appearance="outline" class="student-select-field" subscriptSizing="dynamic">
              <mat-label>Select Candidate</mat-label>
              <mat-select [(ngModel)]="selectedStudentId" (selectionChange)="onStudentSelect($event.value)">
                @for (s of filteredStudents; track s) {
                  <mat-option [value]="s.studentId">
                    {{ s.rollNumber }} &bull; {{ s.studentName }} {{ s.isSuspended ? '[SUSPENDED - HOLD]' : (!s.isFeeCleared ? '(Due: ₹' + s.outstandingDue + ')' : '') }}
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>
            <!-- Search Filter -->
            <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
              <mat-label>Quick Search...</mat-label>
              <input matInput [(ngModel)]="searchQuery" (input)="applyFilter()" placeholder="Name / Roll No">
              <mat-icon matPrefix>search</mat-icon>
            </mat-form-field>
          </div>
          <div class="strip-right">
            <!-- Fee Filter Pills -->
            <div class="fee-filter-group">
              <button class="filter-pill" [class.active]="feeFilter === 'ALL'" (click)="setFeeFilter('ALL')" matButton="filled">
                All ({{ admitCardData.students.length }})
              </button>
              <button class="filter-pill cleared" [class.active]="feeFilter === 'CLEARED'" (click)="setFeeFilter('CLEARED')" matButton="filled">
                Fee Cleared ({{ countCleared }})
              </button>
              <button class="filter-pill dues" [class.active]="feeFilter === 'DUES'" (click)="setFeeFilter('DUES')" matButton="filled">
                Dues Pending ({{ countDues }})
              </button>
            </div>
            <!-- Print Mode Selector -->
            <button class="print-mode-btn" [class.active]="printAllBatchMode" (click)="togglePrintAllMode()" matTooltip="Switch between printing single student or all batch hall tickets" matButton="filled">
              <mat-icon>{{ printAllBatchMode ? 'layers' : 'person' }}</mat-icon>
              <span>{{ printAllBatchMode ? 'Mode: All Batch' : 'Mode: Single' }}</span>
            </button>
          </div>
        </div>
      }
    
      <!-- Empty State -->
      @if (!loading && filteredStudents.length === 0) {
        <div class="empty-box no-print">
          <mat-icon class="empty-icon">person_off</mat-icon>
          <h4>No Candidates Found</h4>
          <p>No active students match your selected search or fee status filter.</p>
          <button color="primary" (click)="resetFilters()" matButton="filled">Reset Filter</button>
        </div>
      }
    
      <!-- Printable Area -->
      @if (!loading && admitCardData && filteredStudents.length > 0) {
        <div class="admit-paper-scroll" id="admit-paper-container">
          <!-- When in Single Mode: Render activeStudent -->
          @if (!printAllBatchMode && activeStudent) {
            <div class="hall-ticket-paper" id="hall-ticket-paper">
              <ng-container *ngTemplateOutlet="admitCardCardTpl; context: { student: activeStudent }"></ng-container>
            </div>
          }
          <!-- When in Batch Mode: Render eligible non-suspended (and fee-cleared under Strict mode) filtered students with page-break-after -->
          @if (printAllBatchMode) {
            <div class="batch-print-wrapper" id="hall-ticket-paper">
              @if (suspendedBatchCount > 0 || feeHeldBatchCount > 0) {
                <div class="suspended-bulk-skip-note no-print">
                  <mat-icon>info</mat-icon>
                  <span>
                    Excluded from Batch Print:
                    @if (suspendedBatchCount > 0) { <strong>{{ suspendedBatchCount }} Suspended</strong> }
                    @if (suspendedBatchCount > 0 && feeHeldBatchCount > 0) { &bull; }
                    @if (feeHeldBatchCount > 0) { <strong>{{ feeHeldBatchCount }} Pending Fee Dues (Strict Check)</strong> }
                  </span>
                </div>
              }
              @for (st of printableBatchStudents; track st; let last = $last) {
                <div class="hall-ticket-paper" [class.page-break]="!last">
                  <ng-container *ngTemplateOutlet="admitCardCardTpl; context: { student: st }"></ng-container>
                </div>
              }
            </div>
          }
        </div>
      }
    
      <!-- Reusable Single Admit Card Template -->
      <ng-template #admitCardCardTpl let-student="student">
        <div class="ticket-border">
          <div class="watermark">{{ instituteName }}</div>
          <!-- Header -->
          <div class="ticket-header">
            <div class="inst-info">
              <div class="logo-mark transparent-logo-mark" [class.has-img]="logoUrl && !logoFailed">
                @if (logoUrl && !logoFailed) {
                  <img [src]="logoUrl" (error)="logoFailed = true" alt="Logo" class="inst-logo-img">
                }
                @if (!logoUrl || logoFailed) {
                  <img src="/assets/logo.png" alt="Logo" class="inst-logo-img">
                }
              </div>
              <div class="inst-details">
                <h2 class="inst-name">{{ instituteName }}</h2>
                <p class="inst-sub">Center for Academic Excellence & Competitive Coaching</p>
                @if (admitCardData?.branchName; as branchName) {
                  <p class="inst-branch">
                    Center / Campus: <strong>{{ branchName }}</strong> &bull; Examination Division
                  </p>
                }
              </div>
            </div>
    
            <div class="admit-badge-block">
              <span class="badge-title">EXAM ADMIT CARD</span>
              <span class="badge-sub">परीक्षा प्रवेश पत्र (हॉल टिकट)</span>
              <span class="copy-tag">STUDENT ORIGINAL COPY</span>
            </div>
          </div>
    
          <!-- Exam Details Strip -->
          <div class="exam-strip">
            <div class="strip-item">
              <span class="lbl">Examination:</span>
              <span class="val highlight">{{ admitCardData?.examTitle }}</span>
            </div>
            <div class="strip-item">
              <span class="lbl">Subject:</span>
              <span class="val">{{ admitCardData?.subject }}</span>
            </div>
            <div class="strip-item">
              <span class="lbl">Exam Date &amp; Time:</span>
              <span class="val highlight">{{ formatToIST($safeNavigationMigration(admitCardData?.examDate)) }}, {{ getExamTimeIST($safeNavigationMigration(admitCardData?.examDate)) }}</span>
            </div>
            <div class="strip-item">
              <span class="lbl">Reporting Time (IST):</span>
              <span class="val text-danger">{{ getReportingTimeIST($safeNavigationMigration(admitCardData?.examDate), student.reportingTime) }} <small class="prior-hint">(15m prior)</small></span>
            </div>
            <div class="strip-item">
              <span class="lbl">Duration / Max:</span>
              <span class="val">{{ student.examDuration }} &bull; {{ admitCardData?.maxMarks }} Marks</span>
            </div>
          </div>
    
          <!-- Candidate Details & Photo Area -->
          <div class="candidate-box">
            <div class="candidate-info-grid">
              <div class="info-row">
                <span class="k">Candidate Name:</span>
                <span class="v name-highlight">{{ student.studentName }}</span>
              </div>
              <div class="info-row">
                <span class="k">Exam Roll No:</span>
                <span class="v roll-highlight">{{ student.examRollNumber }}</span>
              </div>
              <div class="info-row">
                <span class="k">Class / Batch:</span>
                <span class="v">{{ student.batchName }}</span>
              </div>
              <div class="info-row">
                <span class="k">Admission Roll No:</span>
                <span class="v">{{ student.rollNumber }}</span>
              </div>
              <div class="info-row">
                <span class="k">Father / Guardian:</span>
                <span class="v">{{ student.parentName }}</span>
              </div>
              <div class="info-row">
                <span class="k">Emergency Contact:</span>
                <span class="v">{{ student.parentWhatsAppPhone }}</span>
              </div>
              <div class="info-row">
                <span class="k">Exam Center:</span>
                <span class="v">{{ student.centerName }}</span>
              </div>
    
              <!-- Fee Clearance & Suspension Notice -->
              @if (student.isSuspended) {
                <div class="suspended-admit-banner">
                  <mat-icon>pause_circle</mat-icon>
                  <div>
                    <strong>ADMIT CARD ON HOLD — TEMPORARY SUSPENSION</strong>
                    <span>{{ student.suspensionReason || 'Administrative / Fee Hold' }} &bull; Resume student from Students Master or clear pending dues first.</span>
                  </div>
                </div>
              } @else if (!allowAllStudents && !student.isFeeCleared) {
                <div class="suspended-admit-banner">
                  <mat-icon>lock_clock</mat-icon>
                  <div style="flex:1;">
                    <strong>ADMIT CARD HELD — FEE DUES PENDING (₹{{ student.outstandingDue | number:'1.2-2' }})</strong>
                    <span>Clear overdue fee dues at Fee Counter or grant Principal Undertaking Override before exam appearance.</span>
                  </div>
                  <div class="banner-hold-actions no-print" style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" mat-stroked-button color="primary" (click)="openFeeCollectionForStudent(student)" style="height:28px;font-size:0.72rem;background:#fff;">
                      <mat-icon style="font-size:15px;width:15px;height:15px;">payments</mat-icon> Collect Fee
                    </button>
                    <button type="button" mat-flat-button color="primary" (click)="grantUndertakingOverride(student)" style="height:28px;font-size:0.72rem;">
                      <mat-icon style="font-size:15px;width:15px;height:15px;">verified_user</mat-icon> Allow Undertaking
                    </button>
                  </div>
                </div>
              }
              <div class="info-row fee-status-row">
                <span class="k">Fee Status:</span>
                <span class="v">
                  @if (student.isSuspended) {
                    <span class="fee-pill suspended-hold">
                      <mat-icon>pause_circle</mat-icon> SUSPENDED &bull; EXAM ACCESS HELD
                    </span>
                  }
                  @if (!student.isSuspended && student.hasFeeOverride) {
                    <span class="fee-pill undertaking-override">
                      <mat-icon>verified_user</mat-icon> UNDERTAKING OVERRIDE (Due: ₹{{ student.outstandingDue | number:'1.2-2' }} &bull; Till {{ formatToIST(student.feeOverrideUntilDate || '') }})
                    </span>
                  }
                  @if (!student.isSuspended && !student.hasFeeOverride && student.isFeeCleared) {
                    <span class="fee-pill cleared">
                      <mat-icon>verified</mat-icon> CLEARED &bull; VERIFIED
                    </span>
                  }
                  @if (!student.isSuspended && !student.isFeeCleared && allowAllStudents && showDueNoticeOnPrint) {
                    <span class="fee-pill dues">
                      <mat-icon>info</mat-icon> PROVISIONAL (Due: ₹{{ student.outstandingDue | number:'1.2-2' }} &bull; Clear before Result)
                    </span>
                  }
                  @if (!student.isSuspended && !student.isFeeCleared && allowAllStudents && !showDueNoticeOnPrint) {
                    <span class="fee-pill cleared">
                      <mat-icon>verified</mat-icon> ELIGIBLE &bull; EXAM PASS
                    </span>
                  }
                  @if (!student.isSuspended && !student.isFeeCleared && !allowAllStudents) {
                    <span class="fee-pill dues-blocked">
                      <mat-icon>warning</mat-icon> HELD &bull; FEE PENDING (Due: ₹{{ student.outstandingDue | number:'1.2-2' }})
                    </span>
                  }
                </span>
              </div>
            </div>
    
            <!-- Student Photo Frame -->
            <div class="photo-frame">
              @if (student.photoUrl) {
                <img [src]="getPhotoUrl(student.photoUrl)" alt="Candidate Photo" class="photo-img">
              }
              @if (!student.photoUrl) {
                <div class="photo-placeholder">
                  <mat-icon>person</mat-icon>
                  <span>AFFIX PASSPORT<br>PHOTO HERE</span>
                </div>
              }
              <span class="photo-label">CANDIDATE</span>
            </div>
          </div>
    
          <!-- Official Candidate Instructions -->
          <div class="instructions-box">
            <span class="inst-heading">Important Instructions for Candidates / महत्वपूर्ण निर्देश:</span>
            <ol>
              <li>Candidate must be seated in the examination hall at least <strong>15 minutes</strong> prior to the reporting time.</li>
              <li>This Admit Card and Institute Student ID Card must be placed on the desk during the entire examination.</li>
              <li>Electronic devices (smartphones, smartwatches, calculators) and unauthorized study notes are <strong>strictly prohibited</strong>.</li>
              <li>Use of unfair means will result in immediate disqualification and disciplinary cancellation of registration.</li>
            </ol>
          </div>
    
          <!-- Signatures & Verification Strip -->
          <div class="signatures-strip">
            <div class="sig-box">
              <div class="sig-line"></div>
              <span class="sig-title">Candidate's Signature</span>
              <small class="sig-sub">(परीक्षार्थी के हस्ताक्षर)</small>
            </div>
    
            <div class="sig-box center-seal">
              @if (officialSealUrl) {
                <img [src]="officialSealUrl" alt="Official Seal" class="uploaded-official-seal-img" />
              }
              @if (!officialSealUrl) {
                <div class="seal-stamp">
                  <mat-icon>verified</mat-icon>
                  <span>{{ instituteName | uppercase }}</span>
                  <small>AUTHORIZED &bull; VERIFIED</small>
                </div>
              }
            </div>
    
            <div class="sig-box">
              @if (digitalSignatureUrl) {
                <div class="digital-sign-wrapper">
                  <img [src]="digitalSignatureUrl" alt="Authorized Signature" class="digital-sign-img" />
                </div>
              }
              <div class="sig-line"></div>
              <span class="sig-title">Principal / Center Superintendent</span>
              <small class="sig-sub">Signature &amp; Official Stamp</small>
            </div>
          </div>
    
          <!-- Ticket Footer -->
          <div class="ticket-footer">
            <span>Computer-generated examination hall ticket issued via IMSERP Enterprise Coaching Management System.</span>
          </div>
        </div>
      </ng-template>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
      margin: 0;
      padding: 0;
    }

    .admit-modal-container {
      width: 100%;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      overflow: hidden;
    }

    /* ── Modal Actions Header (Consistent Light Blue Gradient Header) ── */
    .modal-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 16px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      color: #0f172a;
      border-bottom: 1px solid #bfdbfe;
      flex-shrink: 0;
      gap: 12px;
      min-height: 58px;
      box-sizing: border-box;

      .modal-title {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-shrink: 0;

        .title-badge {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: #2563eb;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          flex-shrink: 0;
          mat-icon { font-size: 22px; width: 22px; height: 22px; }
        }

        .title-text-group {
          display: flex;
          flex-direction: column;
          gap: 2px;
          flex-shrink: 0;

          .title-row {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: nowrap;
          }

          .main-title {
            font-weight: 700;
            font-size: 1.1rem;
            color: #1e3a8a;
            letter-spacing: -0.015em;
            white-space: nowrap;
          }

          .exam-title-badge {
            display: inline-block;
            font-size: 0.72rem;
            font-weight: 700;
            color: #1d4ed8;
            background: #ffffff;
            border: 1px solid #bfdbfe;
            padding: 2px 8px;
            border-radius: 5px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 240px;
          }

          .sub-title {
            font-size: 0.76rem;
            color: #3b82f6;
            font-weight: 500;
            white-space: nowrap;
          }
        }
      }

      .btn-group {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;

        .sharp-toggle-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 32px;
          padding: 0 9px;
          border-radius: 6px;
          font-size: 0.74rem;
          font-weight: 600;
          cursor: pointer;
          user-select: none;
          transition: all 0.15s ease;
          border: 1px solid transparent;
          white-space: nowrap;

          .indicator-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            flex-shrink: 0;
          }

          .toggle-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
            opacity: 0.75;
          }

          .chip-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
          }

          &.chip-weekly {
            background: #ecfdf5;
            border-color: #a7f3d0;
            color: #065f46;
            .indicator-dot {
              background: #10b981;
              box-shadow: 0 0 6px rgba(16, 185, 129, 0.6);
            }
            &:hover {
              background: #d1fae5;
              border-color: #6ee7b7;
            }
          }

          &.chip-strict {
            background: #fffbeb;
            border-color: #fde68a;
            color: #92400e;
            .indicator-dot {
              background: #f59e0b;
              box-shadow: 0 0 6px rgba(245, 158, 11, 0.6);
            }
            &:hover {
              background: #fef3c7;
              border-color: #fcd34d;
            }
          }

          &.chip-due-on {
            background: #eff6ff;
            border-color: #bfdbfe;
            color: #1e40af;
            &:hover {
              background: #dbeafe;
              border-color: #93c5fd;
            }
          }

          &.chip-due-off {
            background: #f1f5f9;
            border-color: #cbd5e1;
            color: #475569;
            &:hover {
              background: #e2e8f0;
            }
          }
        }

        .header-divider {
          width: 1px;
          height: 24px;
          background: #e2e8f0;
          margin: 0 2px;
          flex-shrink: 0;
        }

        .header-action-btn {
          height: 32px !important;
          padding: 0 11px !important;
          border-radius: 6px !important;
          font-size: 0.76rem !important;
          font-weight: 600 !important;
          display: inline-flex !important;
          align-items: center !important;
          gap: 5px !important;
          letter-spacing: 0.01em !important;
          flex-shrink: 0 !important;
          transition: all 0.15s ease !important;

          mat-icon { font-size: 16px; width: 16px; height: 16px; }

          &.wa-btn {
            background: #16a34a !important;
            border: 1px solid #16a34a !important;
            color: #ffffff !important;
            box-shadow: 0 1px 4px rgba(22, 163, 74, 0.25);
            .wa-icon { width: 15px; height: 15px; fill: #ffffff; }
            &:hover:not(:disabled) {
              background: #15803d !important;
              box-shadow: 0 2px 8px rgba(22, 163, 74, 0.35);
            }
          }

          &.print-btn {
            background: #0284c7 !important;
            border: 1px solid #0284c7 !important;
            color: #ffffff !important;
            box-shadow: 0 1px 4px rgba(2, 132, 199, 0.25);
            &:hover:not(:disabled) {
              background: #0369a1 !important;
              box-shadow: 0 2px 8px rgba(2, 132, 199, 0.35);
            }
          }
        }

        .header-close-btn {
          color: #64748b !important;
          width: 32px !important;
          height: 32px !important;
          min-width: 32px !important;
          padding: 0 !important;
          border-radius: 6px !important;
          border: 1px solid #bfdbfe !important;
          background: #ffffff !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          flex-shrink: 0 !important;
          transition: all 0.15s ease !important;

          mat-icon { font-size: 18px; width: 18px; height: 18px; }

          &:hover {
            color: #dc2626 !important;
            background: #fee2e2 !important;
            border-color: #fca5a5 !important;
          }
        }
      }
    }

    /* ── Controls & Filter Strip ── */
    .controls-strip {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 16px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      flex-wrap: wrap;
      gap: 10px;

      .strip-left {
        display: flex;
        align-items: center;
        gap: 12px;
        flex: 1 1 480px;

        .student-select-field {
          width: 250px;
          font-size: 0.84rem;
        }
        .search-field {
          width: 280px;
          flex: 1 1 240px;
          max-width: 340px;
          font-size: 0.84rem;
        }
      }

      .strip-right {
        display: flex;
        align-items: center;
        gap: 10px;

        .fee-filter-group {
          display: flex;
          background: #e2e8f0;
          padding: 2px;
          border-radius: 6px;

          .filter-pill {
            background: transparent;
            border: none;
            padding: 4px 10px;
            font-size: 0.74rem;
            font-weight: 600;
            color: #475569;
            border-radius: 4px;
            cursor: pointer;
            transition: all 0.15s ease;

            &.active {
              background: #ffffff;
              color: #0f172a;
              box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
            }
            &.cleared.active { color: #16a34a; font-weight: 700; }
            &.dues.active { color: #dc2626; font-weight: 700; }
          }
        }

        .print-mode-btn {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 5px 12px;
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          font-size: 0.74rem;
          font-weight: 600;
          color: #334155;
          cursor: pointer;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }

          &.active {
            background: #eff6ff;
            border-color: #3b82f6;
            color: #2563eb;
            font-weight: 700;
          }
        }
      }
    }

    /* ── Printable Paper Container ── */
    .admit-paper-scroll {
      padding: 16px 20px;
      max-height: calc(88vh - 110px);
      overflow-y: auto;
      background: #f1f5f9;

      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 #f1f5f9;
      &::-webkit-scrollbar { width: 6px; }
      &::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
    }

    .hall-ticket-paper {
      max-width: 880px;
      margin: 0 auto 16px auto;
      background: #ffffff;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
      border-radius: 6px;
      padding: 18px 24px;
      box-sizing: border-box;
      font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.4;
    }

    .ticket-border {
      position: relative;
      overflow: hidden;
      border: 2px solid #0284c7;
      border-radius: 6px;
      padding: 16px 18px;
      background: #ffffff;

      .watermark {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) rotate(-25deg);
        font-size: 42px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.12em;
        color: rgba(2, 132, 199, 0.045);
        white-space: nowrap;
        pointer-events: none;
        z-index: 0;
        user-select: none;
      }
    }

    /* ── Ticket Header ── */
    .ticket-header {
      position: relative;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding-bottom: 12px;
      border-bottom: 2px solid #0284c7;

      .inst-info {
        display: flex;
        align-items: center;
        gap: 14px;

        .logo-mark {
          width: 58px;
          height: 58px;
          border-radius: 0;
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: visible;
          flex-shrink: 0;

          &.has-img,
          &.transparent-logo-mark {
            background: transparent !important;
            border: none !important;
            padding: 0 !important;
          }

          .inst-logo-img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            background: transparent !important;
            border: none !important;
            filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.15));
          }

          mat-icon { font-size: 28px; width: 28px; height: 28px; }
        }

        .inst-details {
          .inst-name {
            margin: 0;
            font-size: 1.35rem;
            font-weight: 800;
            color: #0f172a;
            letter-spacing: -0.01em;
          }
          .inst-sub {
            margin: 2px 0 0 0;
            font-size: 0.8rem;
            color: #475569;
          }
          .inst-branch {
            margin: 2px 0 0 0;
            font-size: 0.74rem;
            color: #0284c7;
            font-weight: 600;
          }
        }
      }

      .admit-badge-block {
        display: flex;
        flex-direction: column;
        align-items: flex-end;

        .badge-title {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0284c7;
          letter-spacing: 0.04em;
        }
        .badge-sub {
          font-size: 0.78rem;
          color: #64748b;
          font-weight: 600;
        }
        .copy-tag {
          margin-top: 3px;
          font-size: 0.65rem;
          font-weight: 700;
          background: #e0f2fe;
          color: #0369a1;
          padding: 2px 6px;
          border-radius: 3px;
          letter-spacing: 0.04em;
        }
      }
    }

    /* ── Exam Strip ── */
    .exam-strip {
      display: grid;
      grid-template-columns: 1.3fr 0.9fr 1.35fr 1.15fr 1fr;
      gap: 10px;
      padding: 8px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      margin: 12px 0;

      .strip-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
        .lbl { font-size: 0.68rem; color: #64748b; font-weight: 600; text-transform: uppercase; }
        .val {
          font-size: 0.84rem;
          font-weight: 700;
          color: #0f172a;
          &.highlight { color: #0284c7; }
          .prior-hint {
            font-size: 0.72rem;
            color: #b91c1c;
            font-weight: 600;
            margin-left: 2px;
          }
        }
      }
    }

    /* ── Candidate Box ── */
    .candidate-box {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 10px 14px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      margin-bottom: 12px;

      .candidate-info-grid {
        flex: 1;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px 16px;

        .info-row {
          display: flex;
          font-size: 0.84rem;
          .k { width: 140px; color: #64748b; font-weight: 500; flex-shrink: 0; }
          .v {
            color: #0f172a;
            font-weight: 600;
            &.name-highlight { font-size: 0.95rem; font-weight: 800; color: #0f172a; }
            &.roll-highlight { font-size: 0.95rem; font-weight: 800; color: #0284c7; }
          }

          &.fee-status-row {
            grid-column: 1 / -1;
            align-items: center;
          }
        }
      }

      .fee-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 4px;
        font-size: 0.72rem;
        font-weight: 700;
        mat-icon { font-size: 14px; width: 14px; height: 14px; }

        &.cleared {
          background: #dcfce7;
          color: #15803d;
          border: 1px solid #bbf7d0;
        }
        &.dues {
          background: #fef3c7;
          color: #b45309;
          border: 1px solid #fde68a;
        }
        &.dues-blocked {
          background: #fee2e2;
          color: #b91c1c;
          border: 1px solid #fecaca;
        }
        &.suspended-hold {
          background: #fff1f2;
          color: #be123c;
          border: 1px solid #fecdd3;
        }
        &.undertaking-override {
          background: #eff6ff;
          color: #1d4ed8;
          border: 1px solid #bfdbfe;
        }
      }

      .suspended-bulk-skip-note {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #fff7ed;
        border: 1px solid #fed7aa;
        color: #9a3412;
        padding: 10px 14px;
        border-radius: 8px;
        margin-bottom: 12px;
        font-size: 0.84rem;
        font-weight: 600;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #ea580c; }
      }

      .suspended-admit-banner {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        background: #fff1f2;
        border: 1px solid #fecdd3;
        color: #9f1239;
        padding: 8px 10px;
        border-radius: 6px;
        margin-bottom: 6px;
        font-size: 0.74rem;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #e11d48; flex-shrink: 0; margin-top: 1px; }
        div { display: flex; flex-direction: column; gap: 1px; }
        strong { font-weight: 800; letter-spacing: 0.02em; }
        span { font-weight: 500; color: #be123c; }
      }

      .photo-frame {
        width: 105px;
        height: 125px;
        border: 1.5px dashed #94a3b8;
        border-radius: 6px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: #f8fafc;
        flex-shrink: 0;
        position: relative;
        overflow: hidden;

        .photo-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .photo-placeholder {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          color: #94a3b8;
          mat-icon { font-size: 32px; width: 32px; height: 32px; margin-bottom: 4px; }
          span { font-size: 0.58rem; font-weight: 700; line-height: 1.2; }
        }

        .photo-label {
          position: absolute;
          bottom: 0;
          width: 100%;
          background: rgba(15, 23, 42, 0.75);
          color: #ffffff;
          font-size: 0.58rem;
          font-weight: 700;
          text-align: center;
          padding: 2px 0;
          letter-spacing: 0.05em;
        }
      }
    }

    /* ── Instructions ── */
    .instructions-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 12px;

      .inst-heading {
        font-size: 0.74rem;
        font-weight: 700;
        color: #334155;
        display: block;
        margin-bottom: 4px;
      }
      ol {
        margin: 0 0 0 16px;
        padding: 0;
        font-size: 0.72rem;
        color: #475569;
        li { margin-bottom: 2px; }
      }
    }

    /* ── Signatures ── */
    .signatures-strip {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-top: 18px;
      margin-bottom: 8px;

      .sig-box {
        width: 175px;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;

        .sig-line {
          width: 100%;
          height: 1px;
          background: #475569;
          margin-bottom: 4px;
        }
        .sig-title {
          font-size: 0.75rem;
          font-weight: 700;
          color: #334155;
        }
        .sig-sub {
          font-size: 0.65rem;
          color: #64748b;
        }

        &.center-seal {
          width: 220px;
          min-height: 56px;
          display: flex;
          align-items: center;
          justify-content: center;

          .uploaded-official-seal-img {
            max-width: 68px;
            max-height: 68px;
            object-fit: contain;
            display: block;
            opacity: 0.95;
            filter: drop-shadow(0 1px 2px rgba(2, 132, 199, 0.25));
          }

          .seal-stamp {
            border: 1.5px dashed #0284c7;
            border-radius: 6px;
            padding: 4px 10px;
            background: #f0f9ff;
            color: #0284c7;
            font-size: 0.68rem;
            font-weight: 800;
            display: flex;
            flex-direction: column;
            align-items: center;
            mat-icon { font-size: 16px; width: 16px; height: 16px; margin-bottom: 2px; }
            small { font-size: 0.6rem; color: #0369a1; font-weight: 600; }
          }
        }

        .digital-sign-wrapper {
          display: flex;
          align-items: flex-end;
          justify-content: center;
          height: 38px;
          margin-bottom: 2px;
          overflow: visible;

          .digital-sign-img {
            max-height: 38px;
            max-width: 130px;
            object-fit: contain;
            display: block;
            mix-blend-mode: multiply;
            filter: contrast(1.15);
          }
        }
      }
    }

    /* ── Ticket Footer ── */
    .ticket-footer {
      text-align: center;
      font-size: 0.66rem;
      color: #94a3b8;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
    }

    .empty-box {
      text-align: center;
      padding: 40px 20px;
      color: #64748b;
      .empty-icon { font-size: 48px; width: 48px; height: 48px; color: #94a3b8; }
      h4 { margin: 8px 0 4px 0; color: #0f172a; }
      p { margin: 0 0 14px 0; font-size: 0.85rem; }
    }

    /* ── Responsive & Print Media ── */
    @media (max-width: 768px) {
      .modal-actions {
        padding: 8px 12px;
        .policy-toggle-pill { display: none; }
      }
      .controls-strip {
        flex-direction: column;
        align-items: stretch;
        .strip-left, .strip-right {
          width: 100%;
          flex-wrap: wrap;
        }
        .student-select-field, .search-field {
          width: 100%;
        }
      }
      .exam-strip {
        grid-template-columns: 1fr 1fr;
      }
      .candidate-box {
        flex-direction: column-reverse;
        align-items: center;
        .candidate-info-grid {
          grid-template-columns: 1fr;
        }
      }
      .signatures-strip {
        flex-direction: column;
        gap: 14px;
        align-items: center;
        .sig-box { width: 100%; }
      }
    }

    @media print {
      .no-print { display: none !important; }
      .admit-paper-scroll {
        padding: 0 !important;
        max-height: none !important;
        overflow: visible !important;
        background: #ffffff !important;
      }
      .hall-ticket-paper {
        max-width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
      }
      .ticket-border {
        border: 2px solid #000000 !important;
      }
      .page-break {
        page-break-after: always !important;
        break-after: page !important;
      }
      @page {
        margin: 10mm;
        size: A4 portrait;
      }
    }
  `]
})
export class ExamAdmitCardDialogComponent implements OnInit {
  private readonly secureRoute = inject(SecureRouteStateService);
  loading = true;
  admitCardData?: ExamAdmitCardDto;

  filteredStudents: StudentAdmitCardItemDto[] = [];
  selectedStudentId = '';
  searchQuery = '';
  feeFilter: 'ALL' | 'CLEARED' | 'DUES' = 'ALL';

  // Policy Switch: Allow all students (Weekly/Routine Mode) vs Strict Fee Check
  allowAllStudents = true;
  showDueNoticeOnPrint = true;
  printAllBatchMode = false;

  private router = inject(Router);

  constructor(
    public dialogRef: MatDialogRef<ExamAdmitCardDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ExamAdmitCardDialogData,
    private coachingService: CoachingService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService
  ) {}

  get printableBatchStudents(): StudentAdmitCardItemDto[] {
    return this.filteredStudents.filter(s => !s.isSuspended && (this.allowAllStudents || s.isFeeCleared));
  }

  get suspendedBatchCount(): number {
    return this.filteredStudents.filter(s => s.isSuspended).length;
  }

  get feeHeldBatchCount(): number {
    if (this.allowAllStudents) return 0;
    return this.filteredStudents.filter(s => !s.isSuspended && !s.isFeeCleared).length;
  }

  ngOnInit(): void {
    this.loadAdmitCards();
  }

  logoFailed = false;

  get logoUrl(): string | null {
    return this.authService.getInstituteLogoUrl();
  }

  get officialSealUrl(): string | null {
    return this.authService.getOfficialSealUrl();
  }

  get digitalSignatureUrl(): string | null {
    return this.authService.getDigitalSignatureUrl();
  }

  get instituteName(): string {
    return this.authService.currentUser()?.instituteName || this.authService.getInstituteName() || 'Institution';
  }

  getPhotoUrl(photo?: string | null): string {
    return this.authService.resolveLogoUrl(photo) || '';
  }

  get activeStudent(): StudentAdmitCardItemDto | undefined {
    return this.filteredStudents.find(s => s.studentId === this.selectedStudentId) || this.filteredStudents[0];
  }

  get countCleared(): number {
    return this.admitCardData?.students.filter(s => s.isFeeCleared).length || 0;
  }

  get countDues(): number {
    return this.admitCardData?.students.filter(s => !s.isFeeCleared).length || 0;
  }

  loadAdmitCards(): void {
    this.loading = true;
    this.coachingService.getTestAdmitCards(this.data.testId).subscribe({
      next: (res) => {
        this.admitCardData = res;
        const policy = res.admitCardFeePolicy || 'StrictBlock';
        if (policy === 'AllowAll') {
          this.allowAllStudents = true;
          this.showDueNoticeOnPrint = false;
        } else if (policy === 'ProvisionalWithNotice') {
          this.allowAllStudents = true;
          this.showDueNoticeOnPrint = true;
        } else {
          this.allowAllStudents = false;
          this.showDueNoticeOnPrint = true;
        }
        this.applyFilter();
        if (this.filteredStudents.length > 0) {
          this.selectedStudentId = this.filteredStudents[0].studentId;
        }
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load admit cards:', err);
        this.loading = false;
      }
    });
  }

  applyFilter(): void {
    if (!this.admitCardData) return;

    let list = [...this.admitCardData.students];

    // Filter by fee status
    if (this.feeFilter === 'CLEARED') {
      list = list.filter(s => s.isFeeCleared);
    } else if (this.feeFilter === 'DUES') {
      list = list.filter(s => !s.isFeeCleared);
    }

    // Filter by search term
    if (this.searchQuery.trim()) {
      const q = this.searchQuery.trim().toLowerCase();
      list = list.filter(s =>
        s.studentName.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        s.examRollNumber.toLowerCase().includes(q)
      );
    }

    this.filteredStudents = list;
    if (this.filteredStudents.length > 0 && !this.filteredStudents.some(s => s.studentId === this.selectedStudentId)) {
      this.selectedStudentId = this.filteredStudents[0].studentId;
    }
  }

  setFeeFilter(filter: 'ALL' | 'CLEARED' | 'DUES'): void {
    this.feeFilter = filter;
    this.applyFilter();
  }

  onStudentSelect(studentId: string): void {
    this.selectedStudentId = studentId;
  }

  togglePrintAllMode(): void {
    this.printAllBatchMode = !this.printAllBatchMode;
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.feeFilter = 'ALL';
    this.applyFilter();
  }

  formatToIST(dateVal?: string | Date): string {
    if (!dateVal) return '-';
    let str = String(dateVal).trim();
    if (!str.endsWith('Z') && !str.includes('+') && str.includes('T')) {
      str += 'Z';
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return String(dateVal);

    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(d);
  }

  getReportingTimeIST(dateVal?: string | Date, fallback?: string): string {
    if (!dateVal) return fallback || '15 Mins Prior';
    let str = String(dateVal).trim();
    if (!str.endsWith('Z') && !str.includes('+') && str.includes('T')) {
      str += 'Z';
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return fallback || '15 Mins Prior';

    // 15 minutes before the exam time in Indian Standard Time (IST)
    const repDate = new Date(d.getTime() - 15 * 60 * 1000);
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(repDate).toUpperCase();
  }

  getExamTimeIST(dateVal?: string | Date): string {
    if (!dateVal) return '-';
    let str = String(dateVal).trim();
    if (!str.endsWith('Z') && !str.includes('+') && str.includes('T')) {
      str += 'Z';
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return '-';

    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(d).toUpperCase();
  }

  openFeeCollectionForStudent(student: StudentAdmitCardItemDto): void {
    this.dialogRef.close();
    this.secureRoute.navigate(['/fees'], {
      studentId: student.studentId,
      studentName: student.studentName
    });
  }

  grantUndertakingOverride(student: StudentAdmitCardItemDto): void {
    this.confirmDialog.bilingualConfirm({
      titleEn: 'Grant Principal Fee Undertaking?',
      titleHi: 'क्या शुल्क अंडरटेकिंग अनुमति (Override) देनी है?',
      messageEn: `${student.studentName} has ₹${Number(student.outstandingDue ?? 0).toFixed(2)} pending fee dues. Granting Principal Undertaking will unlock Admit Card issuance for 3 days while keeping dues active in Fee Ledger.`,
      messageHi: `${student.studentName} का ₹${Number(student.outstandingDue ?? 0).toFixed(2)} शुल्क बकाया है। प्रधानाचार्य अंडरटेकिंग देने पर केवल 3 दिनों के लिए प्रवेश पत्र प्रिंट की अनुमति मिल जाएगी, और बकाया राशि शुल्क खाते में पहले की तरह दिखती रहेगी।`,
      confirmTextEn: 'Allow for 3 Days',
      confirmTextHi: '3 दिन की अनुमति दें',
      cancelTextEn: 'Cancel',
      cancelTextHi: 'रद्द करें',
      type: 'warning'
    }).subscribe(ok => {
      if (!ok) return;
      this.coachingService.grantExamFeeOverride(student.studentId, {
        remarks: `Principal Undertaking approved for ${this.admitCardData?.examTitle || 'Exam'}`
      }).subscribe({
        next: (res) => {
          this.loadAdmitCards();
          this.confirmDialog.bilingualAlert({
            titleEn: 'Undertaking Approved',
            titleHi: 'अंडरटेकिंग अनुमति स्वीकृत',
            messageEn: res?.message || `Admit Card unlocked for ${student.studentName} for 3 days.`,
            messageHi: `${student.studentName} के लिए 3 दिनों की अस्थायी प्रवेश पत्र अनुमति सक्रिय हो गई है।`,
            type: 'success'
          });
        },
        error: (err) => {
          this.confirmDialog.bilingualAlert({
            titleEn: 'Approval Failed',
            titleHi: 'अनुमति असफल रही',
            messageEn: err?.error?.message || 'Unable to grant undertaking override. Check edit permissions.',
            messageHi: err?.error?.message || 'अंडरटेकिंग अनुमति देने में समस्या आई। कृपया अनुमति जांचें।',
            type: 'danger'
          });
        }
      });
    });
  }

  printAdmitCard(): void {
    if (!this.printAllBatchMode && this.activeStudent?.isSuspended) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'Admit Card Held (Student Suspended)',
        titleHi: 'प्रवेश पत्र रोका गया (अस्थायी निलंबन)',
        messageEn: `${this.activeStudent.studentName} is currently under Temporary Suspension (${this.activeStudent.suspensionReason || 'Hold'}). Exam access and admit card issuance are held until the student is resumed.`,
        messageHi: `${this.activeStudent.studentName} अभी अस्थायी निलंबन (${this.activeStudent.suspensionReason || 'होल्ड'}) में हैं। छात्र को सक्रिय (Resume) किए बिना प्रवेश पत्र जारी नहीं किया जा सकता।`,
        type: 'warning'
      });
      return;
    }

    if (!this.printAllBatchMode && !this.allowAllStudents && this.activeStudent && !this.activeStudent.isFeeCleared) {
      const dueStr = Number(this.activeStudent.outstandingDue ?? 0).toFixed(2);
      this.confirmDialog.bilingualAlert({
        titleEn: 'Admit Card Blocked — Pending Fee Dues',
        titleHi: 'प्रवेश पत्र रोका गया — बकाया शुल्क लंबित',
        messageEn: `${this.activeStudent.studentName} has ₹${dueStr} overdue fee balance. Under Strict Fee Check policy, clear the fee dues or click "Allow Undertaking" before printing this Admit Card.`,
        messageHi: `${this.activeStudent.studentName} पर ₹${dueStr} शुल्क बकाया है। सख्त शुल्क नीति (Strict Fee Check) के तहत प्रवेश पत्र प्रिंट करने से पहले बकाया शुल्क जमा करें या प्रधानाचार्य अंडरटेकिंग अनुमति दें।`,
        type: 'warning'
      });
      return;
    }

    if (this.printAllBatchMode && this.printableBatchStudents.length === 0) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'No Eligible Admit Cards',
        titleHi: 'कोई योग्य प्रवेश पत्र उपलब्ध नहीं',
        messageEn: 'All filtered candidates are currently suspended or have pending fee dues under Strict Fee Check.',
        messageHi: 'फ़िल्टर किए गए सभी छात्र अभी निलंबित हैं या सख्त शुल्क जांच के कारण उनका प्रवेश पत्र रुका हुआ है।',
        type: 'warning'
      });
      return;
    }

    const el = document.getElementById('hall-ticket-paper');
    if (!el) {
      window.print();
      return;
    }

    const printWindow = window.open('', '_blank', 'width=950,height=750');
    if (!printWindow) {
      window.print();
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Admit Card - ${this.admitCardData?.examTitle || 'Exam Hall Ticket'}</title>
          <style>
            body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 12px; color: #0f172a; }
            .hall-ticket-paper { max-width: 800px; margin: 0 auto 20px auto; }
            .ticket-border { position: relative; overflow: hidden; border: 2px solid #0284c7; border-radius: 6px; padding: 16px 18px; background: #ffffff; }
            .watermark {
              position: absolute;
              top: 50%;
              left: 50%;
              transform: translate(-50%, -50%) rotate(-25deg);
              font-size: 42px;
              font-weight: 900;
              text-transform: uppercase;
              letter-spacing: 0.12em;
              color: rgba(2, 132, 199, 0.045);
              white-space: nowrap;
              pointer-events: none;
              z-index: 0;
              user-select: none;
            }
            .ticket-header, .exam-strip, .candidate-box, .instructions-box, .signatures-strip, .ticket-footer { position: relative; z-index: 1; }
            .ticket-header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 12px; border-bottom: 2px solid #0284c7; }
            .inst-info { display: flex; align-items: center; gap: 14px; }
            .logo-mark { width: 50px; height: 50px; background: transparent !important; border: none !important; display: flex; align-items: center; justify-content: center; overflow: visible; flex-shrink: 0; }
            .logo-mark.has-img { background: transparent !important; border: none !important; padding: 0 !important; }
            .inst-logo-img { width: 100%; height: 100%; object-fit: contain; background: transparent !important; border: none !important; }
            .inst-name { margin: 0; font-size: 1.35rem; font-weight: 800; color: #0f172a; }
            .inst-sub { margin: 2px 0 0 0; font-size: 0.8rem; color: #475569; }
            .inst-branch { margin: 2px 0 0 0; font-size: 0.74rem; color: #0284c7; font-weight: 600; }
            .admit-badge-block { display: flex; flex-direction: column; align-items: flex-end; }
            .badge-title { font-size: 1.15rem; font-weight: 800; color: #0284c7; }
            .badge-sub { font-size: 0.78rem; color: #64748b; font-weight: 600; }
            .copy-tag { margin-top: 3px; font-size: 0.65rem; font-weight: 700; background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 3px; }
            .exam-strip { display: grid; grid-template-columns: 1.3fr 0.9fr 1.35fr 1.15fr 1fr; gap: 8px; padding: 8px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; margin: 12px 0; }
            .strip-item .lbl { font-size: 0.68rem; color: #64748b; font-weight: 600; text-transform: uppercase; }
            .strip-item .val { font-size: 0.85rem; font-weight: 700; color: #0f172a; }
            .candidate-box { display: flex; justify-content: space-between; gap: 16px; padding: 10px 14px; border: 1px solid #e2e8f0; border-radius: 6px; margin-bottom: 12px; }
            .candidate-info-grid { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; }
            .info-row { display: flex; font-size: 0.84rem; }
            .info-row .k { width: 140px; color: #64748b; font-weight: 500; }
            .info-row .v { color: #0f172a; font-weight: 600; }
            .photo-frame { width: 100px; height: 120px; border: 1.5px dashed #94a3b8; border-radius: 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f8fafc; font-size: 0.6rem; color: #94a3b8; text-align: center; }
            .instructions-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; margin-bottom: 12px; font-size: 0.72rem; }
            .instructions-box ol { margin: 4px 0 0 16px; padding: 0; }
            .signatures-strip { display: flex; justify-content: space-between; align-items: flex-end; padding-top: 18px; margin-bottom: 8px; }
            .sig-box { width: 175px; text-align: center; font-size: 0.75rem; font-weight: 700; }
            .sig-line { width: 100%; height: 1px; background: #475569; margin-bottom: 4px; }
            .uploaded-official-seal-img { max-width: 68px; max-height: 68px; object-fit: contain; display: block; margin: 0 auto; }
            .digital-sign-wrapper { display: flex; align-items: flex-end; justify-content: center; height: 38px; margin-bottom: 2px; }
            .digital-sign-img { max-height: 38px; max-width: 130px; object-fit: contain; display: block; mix-blend-mode: multiply; }
            .seal-stamp { border: 1.5px dashed #0284c7; border-radius: 6px; padding: 4px 10px; background: #f0f9ff; color: #0284c7; font-size: 0.68rem; font-weight: 800; text-align: center; }
            .ticket-footer { text-align: center; font-size: 0.66rem; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 6px; }
            .fee-pill { padding: 2px 8px; border-radius: 4px; font-size: 0.72rem; font-weight: 700; }
            .fee-pill.cleared { background: #dcfce7; color: #15803d; }
            .fee-pill.dues { background: #fef3c7; color: #b45309; }
            .fee-pill.dues-blocked { background: #fee2e2; color: #b91c1c; }
            .fee-pill.suspended-hold { background: #fff1f2; color: #be123c; border: 1px solid #fecdd3; }
            .fee-pill.undertaking-override { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
            .page-break { page-break-after: always; break-after: page; }
            @page { margin: 6mm 8mm; size: A4 portrait; }
          </style>
        </head>
        <body>
          ${el.outerHTML}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 500);
  }

  shareWhatsApp(): void {
    const st = this.activeStudent;
    if (!st) return;

    if (st.isSuspended) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'WhatsApp Share Held (Suspended)',
        titleHi: 'व्हाट्सएप भेजना रोका गया (निलंबित छात्र)',
        messageEn: `${st.studentName} is temporarily suspended. Resume the student before sending the Admit Card on WhatsApp.`,
        messageHi: `${st.studentName} अस्थायी रूप से निलंबित हैं। व्हाट्सएप पर प्रवेश पत्र भेजने से पहले छात्र को सक्रिय (Resume) करें।`,
        type: 'warning'
      });
      return;
    }

    if (!this.allowAllStudents && !st.isFeeCleared) {
      const dueStr = Number(st.outstandingDue ?? 0).toFixed(2);
      this.confirmDialog.bilingualAlert({
        titleEn: 'WhatsApp Share Blocked — Fee Due',
        titleHi: 'व्हाट्सएप भेजना रोका गया — शुल्क बकाया',
        messageEn: `Cannot send Admit Card on WhatsApp because ₹${dueStr} fee is pending under Strict Fee Check.`,
        messageHi: `सख्त शुल्क जांच के कारण ₹${dueStr} बकाया शुल्क जमा होने तक व्हाट्सएप पर प्रवेश पत्र नहीं भेजा जा सकता।`,
        type: 'warning'
      });
      return;
    }

    if (!st.parentWhatsAppPhone) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'WhatsApp Number Missing',
        titleHi: 'व्हाट्सएप नंबर उपलब्ध नहीं है',
        messageEn: `Parent WhatsApp phone number is not recorded for ${st.studentName}.`,
        messageHi: `${st.studentName} के अभिभावक का व्हाट्सएप मोबाइल नंबर प्रोफ़ाइल में दर्ज नहीं है।`,
        type: 'warning'
      });
      return;
    }

    const rawPhone = st.parentWhatsAppPhone.replace(/\D/g, '');
    const formattedPhone = rawPhone.length === 10 ? '91' + rawPhone : rawPhone;

    const feeNote = st.isFeeCleared
      ? `✅ *Fee Status*: Cleared & Verified`
      : `ℹ️ *Fee Status*: Provisional (Due: ₹${st.outstandingDue} • To be cleared before Result)`;

    const textMsg = `*EXAMINATION ADMIT CARD / HALL TICKET*\n` +
      `*Institute*: ${this.instituteName}\n` +
      `*Exam*: ${this.admitCardData?.examTitle || 'Test'}\n` +
      `*Subject*: ${this.admitCardData?.subject || 'All'}\n` +
      `*Exam Date & Time*: ${this.formatToIST(this.admitCardData?.examDate)}, ${this.getExamTimeIST(this.admitCardData?.examDate)}\n` +
      `*Reporting Time (IST)*: ${this.getReportingTimeIST(this.admitCardData?.examDate, st.reportingTime)} (15 mins prior)\n\n` +
      `*Candidate Name*: ${st.studentName}\n` +
      `*Exam Roll No*: ${st.examRollNumber}\n` +
      `*Class/Batch*: ${st.batchName}\n` +
      `*Center*: ${st.centerName}\n` +
      `${this.allowAllStudents && !st.isFeeCleared ? '' : feeNote + '\n'}\n` +
      `*Instructions*: Please report at least 15 minutes before the exam time with your student ID card. All electronic gadgets are strictly prohibited.\n\n` +
      `Best wishes from *${this.instituteName}*!`;

    const waUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(textMsg)}`;
    window.open(waUrl, '_blank');
  }
}
