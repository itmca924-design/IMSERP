import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule, ReactiveFormsModule, FormGroup, FormControl, FormArray, FormBuilder, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { SchoolService, ExamSettingDto, UpdateExamSettingDto } from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';

@Component({
  selector: 'app-academic-workflow-settings',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatChipsModule
],
  template: `
    <div class="academic-workflow-container">
      <!-- Page Header with Standard Project Light Blue Styling -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>tune</mat-icon>
          </div>
          <div>
            <h1 class="page-title">Academic Session & Exam Workflow Master</h1>
            <p class="page-subtitle">Centralized master control for active academic year, upcoming promotion sessions, exam term types, evaluation turnaround SLA, and board certification rules.</p>
          </div>
        </div>
        <div class="header-actions">
          <button color="primary" class="save-master-btn app-button-save" (click)="saveSettings()" [disabled]="saving || loading" matButton="filled">
            @if (saving) {
              <mat-spinner diameter="18"></mat-spinner>
            }
            @if (!saving) {
              <mat-icon class="btn-icon">save</mat-icon>
            }
            <span>Save Configurations</span>
          </button>
        </div>
      </div>
    
    
      @if (!loading) {
        <div class="content-body">
          <!-- Live Status Bar -->
          <div class="live-status-bar">
            <div class="status-item active-session-item">
              <div class="status-label">ACTIVE ACADEMIC SESSION</div>
              <div class="status-value">
                <span class="active-pulse-dot"></span>
                <strong>{{ activeAcademicYear }}</strong>
              </div>
            </div>
            <div class="status-item">
              <div class="status-label">NEXT PROMOTION TARGET</div>
              <div class="status-value text-secondary">
                <mat-icon>trending_up</mat-icon> {{ nextAcademicYear }}
              </div>
            </div>
            <div class="status-item">
              <div class="status-label">CONFIGURED SESSIONS</div>
              <div class="status-value text-secondary">
                <mat-icon>calendar_month</mat-icon> {{ sessionsList.length }} Years
              </div>
            </div>
            <div class="status-item">
              <div class="status-label">EXAM TYPES & TERMS</div>
              <div class="status-value text-secondary">
                <mat-icon>assignment</mat-icon> {{ examTypesList.length }} Workflows
              </div>
            </div>
            <div class="status-item">
              <div class="status-label">EVALUATION SLA</div>
              <div class="status-value text-secondary">
                <mat-icon>timelapse</mat-icon> {{ evaluationDueDays }} Days Due
              </div>
            </div>
          </div>
          <!-- Scope Switcher: School vs Coaching Workflows -->
          <div class="scope-nav-container">
            <div class="scope-pills">
              <button type="button" class="scope-pill-btn" [class.active]="activeWorkflowScope === 'school'" (click)="setWorkflowScope('school')" matButton="filled">
                <mat-icon>school</mat-icon>
                <span>School Examination Workflows (CBSE / State Board)</span>
              </button>
              @if (authService.hasCoachingModule()) {
                <button type="button" class="scope-pill-btn" [class.active]="activeWorkflowScope === 'coaching'" (click)="setWorkflowScope('coaching')" matButton="filled">
                  <mat-icon>groups</mat-icon>
                  <span>Coaching Test Workflows (JEE / NEET / Foundation)</span>
                </button>
              }
            </div>
          </div>
          <div class="settings-grid">
            <!-- CARD 1: Academic Sessions Master -->
            <mat-card class="setting-card">
              <div class="card-header-strip">
                <div class="card-title-group">
                  <mat-icon class="card-icon session-icon">event_repeat</mat-icon>
                  <div>
                    <h3 class="card-title">Academic Sessions Master (सत्र प्रबंधन)</h3>
                    <p class="card-desc">Control active year across ERP. When new year starts, switch active session here in one click without modifying any code.</p>
                  </div>
                </div>
              </div>
              <div class="card-content">
                <div class="form-row-two">
                  <mat-form-field appearance="outline">
                    <mat-label>Current Active Session (सभी मॉड्यूल्स में एक्टिव)</mat-label>
                    <mat-select [(ngModel)]="activeAcademicYear">
                      @for (s of sessionsList; track s) {
                        <mat-option [value]="s">
                          ⭐ {{ s }} (Active)
                        </mat-option>
                      }
                    </mat-select>
                    <mat-hint>Used as default session in examinations, attendance & marks</mat-hint>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Next / Promotion Target Session</mat-label>
                    <mat-select [(ngModel)]="nextAcademicYear">
                      @for (s of sessionsList; track s) {
                        <mat-option [value]="s">
                          🚀 {{ s }}
                        </mat-option>
                      }
                    </mat-select>
                    <mat-hint>Target session for student upgrades and class promotion</mat-hint>
                  </mat-form-field>
                </div>
                <!-- Catalog of Configured Sessions -->
                <div class="catalog-section">
                  <div class="catalog-title">Available Sessions Catalog</div>
                  <div class="chips-container">
                    @for (s of sessionsList; track s) {
                      <div class="session-chip" [class.is-active]="s === activeAcademicYear">
                        <span class="chip-text">{{ s }}</span>
                        @if (s === activeAcademicYear) {
                          <span class="active-badge">ACTIVE</span>
                        }
                        @if (s !== activeAcademicYear) {
                          <button type="button" class="chip-del-btn" (click)="removeSession(s)" matTooltip="Remove Session" mat-icon-button>
                            <mat-icon>close</mat-icon>
                          </button>
                        }
                      </div>
                    }
                  </div>
                  <div class="add-inline-row">
                    <mat-form-field appearance="outline" class="inline-input-field" subscriptSizing="dynamic">
                      <mat-label>Add New Session (e.g. 2026-2027, 2027-2028)</mat-label>
                      <input matInput [(ngModel)]="newSessionInput" placeholder="YYYY-YYYY" (keyup.enter)="addSession()">
                    </mat-form-field>
                    <button color="primary" class="inline-add-btn" (click)="addSession()" [disabled]="!newSessionInput" matButton="filled">
                      <mat-icon>add</mat-icon> Add Session
                    </button>
                  </div>
                </div>
              </div>
            </mat-card>
            <!-- SCHOOL SPECIFIC WORKFLOWS -->
            @if (activeWorkflowScope === 'school') {
              <!-- CARD 2: School Exam Types & Terms Master -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon exam-icon">assignment</mat-icon>
                    <div>
                      <h3 class="card-title">School Exam Types & Term Master (परीक्षा प्रकार)</h3>
                      <p class="card-desc">Define standard examination workflows available across bulk schedulers, admit cards, and evaluation matrices.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content">
                  <div class="catalog-section">
                    <div class="catalog-title">Active Exam Types Catalog</div>
                    <div class="chips-container">
                      @for (t of examTypesList; track t) {
                        <div class="type-chip">
                          <mat-icon class="type-icon">task_alt</mat-icon>
                          <span class="chip-text">{{ t }}</span>
                          @if (examTypesList.length > 1) {
                            <button type="button" class="chip-del-btn" (click)="removeExamType(t)" matTooltip="Remove Exam Type" mat-icon-button>
                              <mat-icon>close</mat-icon>
                            </button>
                          }
                        </div>
                      }
                    </div>
                    <div class="add-inline-row">
                      <mat-form-field appearance="outline" class="inline-input-field" subscriptSizing="dynamic">
                        <mat-label>Add Custom Exam Type (e.g. Pre-Board 2, Periodic Test 3)</mat-label>
                        <input matInput [(ngModel)]="newExamTypeInput" placeholder="Exam Type Name" (keyup.enter)="addExamType()">
                      </mat-form-field>
                      <button color="primary" class="inline-add-btn" (click)="addExamType()" [disabled]="!newExamTypeInput" matButton="filled">
                        <mat-icon>add</mat-icon> Add Exam Type
                      </button>
                    </div>
                  </div>
                </div>
              </mat-card>
              <!-- CARD 3: Evaluation SLA & Benchmark Rules -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon rules-icon">speed</mat-icon>
                    <div>
                      <h3 class="card-title">Evaluation Turnaround & Pass Benchmarks</h3>
                      <p class="card-desc">Automate answer sheet evaluation due dates, passing criteria, and promotion eligibility formulas.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content">
                  <div class="form-row-three">
                    <mat-form-field appearance="outline">
                      <mat-label>Evaluation Due Turnaround (Days)</mat-label>
                      <input matInput type="number" [(ngModel)]="evaluationDueDays" min="1" max="60">
                      <mat-hint>Auto sets teacher checking deadline: Exam Date + N days</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Passing Benchmark (%)</mat-label>
                      <input matInput type="number" [(ngModel)]="passingPercentage" min="1" max="100">
                      <mat-hint>Default passing percentage (Standard: 33%)</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Max Compartment Subjects</mat-label>
                      <input matInput type="number" [(ngModel)]="maxCompartmentSubjects" min="0" max="6">
                      <mat-hint>Subjects allowed before student is detained</mat-hint>
                    </mat-form-field>
                  </div>
                  <div class="grace-marks-box">
                    <div class="grace-left">
                      <mat-slide-toggle color="primary" [(ngModel)]="allowGraceMarks">
                        <strong>Allow Grace Marks for Borderline Promotion</strong>
                      </mat-slide-toggle>
                      <p class="grace-desc">When enabled, students failing by small margin can receive up to max grace marks to achieve passing criteria.</p>
                    </div>
                    @if (allowGraceMarks) {
                      <div class="grace-right">
                        <mat-form-field appearance="outline" class="grace-input" subscriptSizing="dynamic">
                          <mat-label>Max Grace Marks</mat-label>
                          <input matInput type="number" [(ngModel)]="maxGraceMarks" min="1" max="15">
                        </mat-form-field>
                      </div>
                    }
                  </div>
                </div>
              </mat-card>
              <!-- CARD 3B: Admit Card & Hall Ticket Fee Clearance Policy -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon rules-icon">confirmation_number</mat-icon>
                    <div>
                      <h3 class="card-title">Admit Card &amp; Fee Clearance Policy (प्रवेश पत्र एवं शुल्क नियम)</h3>
                      <p class="card-desc">Control whether students with overdue fees can generate, print, or download exam admit cards.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content" [formGroup]="admitCardPolicyForm">
                  <div class="form-row-three">
                    <mat-form-field appearance="outline">
                      <mat-label>Admit Card Fee Enforcement</mat-label>
                      <mat-select formControlName="admitCardFeePolicy">
                        <mat-option value="StrictBlock">Strict Block (Hold Admit Card if Dues Pending)</mat-option>
                        <mat-option value="ProvisionalWithNotice">Provisional Entry (Allow with Due Stamp)</mat-option>
                        <mat-option value="AllowAll">Allow All (No Fee Check)</mat-option>
                      </mat-select>
                      <mat-hint>Applies across School Exams, Tests &amp; Student Portal</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Max Allowed Due Tolerance (₹)</mat-label>
                      <input matInput type="number" formControlName="admitCardMaxAllowedDue" min="0">
                      <mat-hint>Dues up to this amount are treated as cleared (Default: ₹0)</mat-hint>
                    </mat-form-field>
                    <div class="grace-marks-box" style="margin-top:0;align-items:center;">
                      <div class="grace-left">
                        <mat-slide-toggle color="primary" formControlName="includeFutureInvoicesInAdmitCardDue">
                          <strong>Include Future Advance Month Dues</strong>
                        </mat-slide-toggle>
                        <p class="grace-desc">Keep OFF so pre-generated next-month invoices do not block current exams.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </mat-card>
              <!-- CARD 3C: Monthly Performance Index & Grade Scale Rules -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon rules-icon">analytics</mat-icon>
                    <div>
                      <h3 class="card-title">Monthly Student Performance Weights &amp; Grade Cutoffs</h3>
                      <p class="card-desc">Configure component weights (must sum to 100%), zero-data policy for unrecorded tests/HW, and dynamic grade cutoffs used in Monthly Performance &amp; Marksheets.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content" [formGroup]="monthlyPerformanceForm">
                  <div class="form-row-three">
                    <mat-form-field appearance="outline">
                      <mat-label>Unit / Monthly Tests Weight (%)</mat-label>
                      <input matInput type="number" formControlName="monthlyTestWeightPercent" min="0" max="100">
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Daily Attendance Weight (%)</mat-label>
                      <input matInput type="number" formControlName="monthlyAttendanceWeightPercent" min="0" max="100">
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Homework Diary Weight (%)</mat-label>
                      <input matInput type="number" formControlName="monthlyHomeworkWeightPercent" min="0" max="100">
                    </mat-form-field>
                  </div>
                  <div class="form-row-three" style="margin-top: 8px;">
                    <mat-form-field appearance="outline">
                      <mat-label>Good Manners &amp; Conduct Weight (%)</mat-label>
                      <input matInput type="number" formControlName="monthlyBehaviourWeightPercent" min="0" max="100">
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Missing / Unrecorded Component Policy</mat-label>
                      <mat-select formControlName="monthlyZeroDataPolicy">
                        <mat-option value="ExcludeAndNormalize">Exclude Unrecorded Metrics &amp; Re-Normalize (Recommended)</mat-option>
                        <mat-option value="ZeroForMissing">Count Missing Tests / HW / Conduct as 0%</mat-option>
                      </mat-select>
                      <mat-hint>Prevents fake 80% / 100% scores when tests or HW are not yet conducted</mat-hint>
                    </mat-form-field>
                    <div class="grace-marks-box" style="margin-top:0;align-items:center;justify-content:space-between;">
                      <div class="grace-left">
                        <strong>Total Formula Weight: {{ monthlyWeightsTotal }}%</strong>
                        <p class="grace-desc" [style.color]="monthlyWeightsTotal === 100 ? '#15803d' : '#dc2626'">
                          {{ monthlyWeightsTotal === 100 ? 'Balanced 100% weight configuration ready.' : 'Weights should total exactly 100% before saving.' }}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div class="catalog-section" style="margin-top: 14px;">
                    <div class="catalog-title" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                      <span>Dynamic Grade Scale Cutoffs (Applied across Results, Marksheets &amp; Monthly Scorecards)</span>
                      <div style="display:flex;gap:8px;">
                        <button type="button" color="primary" (click)="resetDefaultGradeBands()" matButton="filled">
                          <mat-icon>restart_alt</mat-icon> Reset Default Scale
                        </button>
                        <button type="button" color="primary" (click)="addGradeBand()" matButton="filled">
                          <mat-icon>add</mat-icon> Add Grade Band
                        </button>
                      </div>
                    </div>
                    <div formArrayName="gradeBands" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin-top:10px;">
                      @for (band of gradeBands.controls; track band; let i = $index) {
                        <div [formGroupName]="i" style="display:flex;align-items:center;gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;">
                          <mat-form-field appearance="outline" subscriptSizing="dynamic" style="width:74px;">
                            <mat-label>Grade</mat-label>
                            <input matInput formControlName="grade" placeholder="A+">
                          </mat-form-field>
                          <mat-form-field appearance="outline" subscriptSizing="dynamic" style="width:84px;">
                            <mat-label>Min %</mat-label>
                            <input matInput type="number" formControlName="minPct" min="0" max="100">
                          </mat-form-field>
                          <mat-form-field appearance="outline" subscriptSizing="dynamic" style="flex:1;min-width:90px;">
                            <mat-label>Remark</mat-label>
                            <input matInput formControlName="label" placeholder="Outstanding">
                          </mat-form-field>
                          @if (gradeBands.length > 1) {
                            <button type="button" (click)="removeGradeBand(i)" matTooltip="Remove grade band" mat-icon-button>
                              <mat-icon>close</mat-icon>
                            </button>
                          }
                        </div>
                      }
                    </div>
                  </div>
                </div>
              </mat-card>
              <!-- CARD 4: Board Affiliation & Official Signatures -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon cert-icon">verified</mat-icon>
                    <div>
                      <h3 class="card-title">Board Affiliation & Official Verification</h3>
                      <p class="card-desc">Header credentials and signatory titles printed on Blank Award Sheets, Board Pattern Marksheets, and Report Cards.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content">
                  <div class="form-row-three">
                    <mat-form-field appearance="outline">
                      <mat-label>School Affiliation / Roll Code</mat-label>
                      <input matInput [(ngModel)]="schoolAffiliationNumber" placeholder="e.g. CBSE/AFF-11025">
                      <mat-hint>Printed in header of marksheets</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Principal Signature Title</mat-label>
                      <input matInput [(ngModel)]="principalSignTitle" placeholder="Principal / Headmaster">
                      <mat-hint>Authority signature designation</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Class Teacher Signature Title</mat-label>
                      <input matInput [(ngModel)]="classTeacherSignTitle" placeholder="Class Teacher">
                      <mat-hint>Scrutinizer / Teacher designation</mat-hint>
                    </mat-form-field>
                  </div>
                  <mat-form-field appearance="outline" class="form-full">
                    <mat-label>Result Declaration Statement / Continuous Policy Note</mat-label>
                    <textarea matInput [(ngModel)]="resultDeclarationNote" rows="2" placeholder="Official statement printed at bottom of result cards..."></textarea>
                    <mat-hint>Legal disclaimer and examination certification declaration</mat-hint>
                  </mat-form-field>
                </div>
              </mat-card>
            }
            <!-- COACHING SPECIFIC WORKFLOWS -->
            @if (activeWorkflowScope === 'coaching' && authService.hasCoachingModule()) {
              <!-- CARD 2 (COACHING): Coaching Test Types & Assessment Catalog -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon exam-icon">quiz</mat-icon>
                    <div>
                      <h3 class="card-title">Coaching Test Types & Assessment Catalog (कोचिंग टेस्ट प्रकार)</h3>
                      <p class="card-desc">Standard competitive exam workflows (DPP, Unit Test, Cumulative, All-India Mock Test) for batches.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content">
                  <div class="catalog-section">
                    <div class="catalog-title">Active Coaching Test Types Catalog</div>
                    <div class="chips-container">
                      @for (t of coachingExamTypesList; track t) {
                        <div class="type-chip">
                          <mat-icon class="type-icon">task_alt</mat-icon>
                          <span class="chip-text">{{ t }}</span>
                          @if (coachingExamTypesList.length > 1) {
                            <button type="button" class="chip-del-btn" (click)="removeCoachingExamType(t)" matTooltip="Remove Test Type" mat-icon-button>
                              <mat-icon>close</mat-icon>
                            </button>
                          }
                        </div>
                      }
                    </div>
                    <div class="add-inline-row">
                      <mat-form-field appearance="outline" class="inline-input-field" subscriptSizing="dynamic">
                        <mat-label>Add Custom Coaching Test Type (e.g. JEE Advanced Full Mock, NEET Booster)</mat-label>
                        <input matInput [(ngModel)]="newCoachingExamTypeInput" placeholder="Test Type Name" (keyup.enter)="addCoachingExamType()">
                      </mat-form-field>
                      <button color="primary" class="inline-add-btn" (click)="addCoachingExamType()" [disabled]="!newCoachingExamTypeInput" matButton="filled">
                        <mat-icon>add</mat-icon> Add Test Type
                      </button>
                    </div>
                  </div>
                </div>
              </mat-card>
              <!-- CARD 3 (COACHING): Negative Marking Scheme & Evaluation SLA -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon rules-icon">calculate</mat-icon>
                    <div>
                      <h3 class="card-title">Negative Marking Scheme & OMR SLA (नेगेटिव मार्किंग व नियम)</h3>
                      <p class="card-desc">Configure competitive exam deduction formulas, OMR checking turnaround, and percentile ranking.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content">
                  <div class="form-row-three">
                    <mat-form-field appearance="outline">
                      <mat-label>OMR Evaluation Turnaround (Days)</mat-label>
                      <input matInput type="number" [(ngModel)]="coachingEvaluationDueDays" min="1" max="15">
                      <mat-hint>Deadline for uploading test marks / OMR scores</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Negative Mark Deduction Penalty</mat-label>
                      <input matInput type="number" step="0.25" [(ngModel)]="negativeMarkPenalty" min="0" max="5">
                      <mat-hint>Marks deducted per wrong answer (Default: -1.0 or -0.25)</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Passing Benchmark (%)</mat-label>
                      <input matInput type="number" [(ngModel)]="passingPercentage" min="1" max="100">
                      <mat-hint>Qualifying cut-off benchmark for batches</mat-hint>
                    </mat-form-field>
                  </div>
                  <div class="grace-marks-box">
                    <div class="grace-left">
                      <mat-slide-toggle color="primary" [(ngModel)]="enableNegativeMarking">
                        <strong>Enable Negative Marking Scheme by Default</strong>
                      </mat-slide-toggle>
                      <p class="grace-desc">When enabled, coaching tests will apply negative penalty on wrong responses automatically in scorecards.</p>
                    </div>
                  </div>
                  <div class="grace-marks-box" style="margin-top: 12px;">
                    <div class="grace-left">
                      <mat-slide-toggle color="primary" [(ngModel)]="enablePercentileRanking">
                        <strong>Auto-Calculate Batch Rank &amp; Percentile Matrix</strong>
                      </mat-slide-toggle>
                      <p class="grace-desc">Computes batch topper percentile and student standing against peer competitors on result sheets.</p>
                    </div>
                  </div>
                </div>
              </mat-card>
              <!-- CARD 4 (COACHING): Coaching Center Signatures & Test Notes -->
              <mat-card class="setting-card">
                <div class="card-header-strip">
                  <div class="card-title-group">
                    <mat-icon class="card-icon cert-icon">badge</mat-icon>
                    <div>
                      <h3 class="card-title">Coaching Center Credentials & Mentor Verification</h3>
                      <p class="card-desc">Center registration, mentor designations, and test declaration notes on coaching rank cards.</p>
                    </div>
                  </div>
                </div>
                <div class="card-content">
                  <div class="form-row-three">
                    <mat-form-field appearance="outline">
                      <mat-label>Center Registration Code</mat-label>
                      <input matInput [(ngModel)]="coachingRegistrationCode" placeholder="e.g. COACH-PAT-2026">
                      <mat-hint>Institute coaching division code</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Center Director Signature Title</mat-label>
                      <input matInput [(ngModel)]="centerHeadSignTitle" placeholder="Center Director / Academic Head">
                      <mat-hint>Authority signature title</mat-hint>
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                      <mat-label>Batch Mentor Signature Title</mat-label>
                      <input matInput [(ngModel)]="batchMentorSignTitle" placeholder="Batch Mentor / Faculty">
                      <mat-hint>Faculty evaluator designation</mat-hint>
                    </mat-form-field>
                  </div>
                  <mat-form-field appearance="outline" class="form-full">
                    <mat-label>Coaching Test Declaration & Evaluation Policy Note</mat-label>
                    <textarea matInput [(ngModel)]="coachingResultNote" rows="2" placeholder="Policy note printed at bottom of test scorecards..."></textarea>
                    <mat-hint>Competitive evaluation guideline statement</mat-hint>
                  </mat-form-field>
                </div>
              </mat-card>
            }
          </div>
          <!-- Bottom Advisory Note -->
          <div class="bottom-advisory-bar">
            <mat-icon class="advisory-icon">info</mat-icon>
            <span>Changes made here take immediate effect across all Examination, Promotion, and Result modules without requiring server restarts or code changes.</span>
          </div>
        </div>
      }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .academic-workflow-container {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    /* Scope Switcher */
    .scope-nav-container {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      margin-bottom: 4px;
    }
    .scope-pills {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .scope-pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 20px;
      border-radius: 10px;
      font-size: 13.5px;
      font-weight: 600;
      border: 1px solid #bfdbfe;
      background: #ffffff;
      color: #3b82f6;
      cursor: pointer;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      transition: all 0.2s ease;
    }
    .scope-pill-btn:hover {
      background: #eff6ff;
      color: #1d4ed8;
    }
    .scope-pill-btn.active {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-color: #2563eb;
      color: #1e3a8a;
      box-shadow: 0 2px 6px rgba(37, 99, 235, 0.18);
    }

    /* Page Header */
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      padding: 20px 24px;
      margin-bottom: 24px;
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.05);

      .header-left {
        display: flex;
        align-items: center;
        gap: 16px;

        .header-icon-box {
          background: #2563eb;
          color: #ffffff;
          width: 48px;
          height: 48px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);

          mat-icon {
            font-size: 26px;
            width: 26px;
            height: 26px;
          }
        }

        .page-title {
          font-size: 20px;
          font-weight: 700;
          color: #1e3a8a;
          margin: 0 0 4px 0;
        }

        .page-subtitle {
          font-size: 13px;
          color: #3b82f6;
          margin: 0;
          max-width: 800px;
          line-height: 1.4;
        }
      }

      .save-master-btn {
        background: #2563eb !important;
        color: #ffffff !important;
        font-weight: 600;
        padding: 0 24px !important;
        height: 44px !important;
        border-radius: 8px !important;
        box-shadow: 0 4px 10px rgba(37, 99, 235, 0.25);
        overflow: visible !important;

        ::ng-deep .mdc-button__label,
        .mdc-button__label {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 8px !important;
          overflow: visible !important;
          line-height: 1 !important;
        }

        .btn-icon,
        mat-icon {
          font-size: 20px !important;
          width: 20px !important;
          height: 20px !important;
          line-height: 20px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          margin: 0 !important;
          overflow: visible !important;
          vertical-align: middle !important;
          flex-shrink: 0 !important;
        }
      }
    }

    /* Live Status Bar */
    .live-status-bar {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 24px;

      .status-item {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 14px 18px;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
        display: flex;
        flex-direction: column;
        justify-content: center;

        .status-label {
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.5px;
          color: #64748b;
          margin-bottom: 6px;
        }

        .status-value {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 16px;
          font-weight: 700;
          color: #0f172a;

          mat-icon {
            font-size: 18px;
            width: 18px;
            height: 18px;
            color: #3b82f6;
          }

          &.text-secondary {
            color: #334155;
          }
        }

        &.active-session-item {
          background: #f0fdf4;
          border-color: #bbf7d0;

          .status-label {
            color: #166534;
          }

          .status-value {
            color: #15803d;
          }

          .active-pulse-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: #22c55e;
            box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.25);
            animation: pulse 1.8s infinite;
          }
        }
      }
    }

    @keyframes pulse {
      0% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.4); }
      70% { box-shadow: 0 0 0 8px rgba(34, 197, 94, 0); }
      100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); }
    }

    /* Grid Layout */
    .settings-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 20px;
      margin-bottom: 24px;
    }

    .setting-card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      background: #ffffff;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.03);

      .card-header-strip {
        padding: 16px 20px;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;

        .card-title-group {
          display: flex;
          align-items: center;
          gap: 12px;

          .card-icon {
            font-size: 24px;
            width: 24px;
            height: 24px;

            &.session-icon { color: #2563eb; }
            &.exam-icon { color: #8b5cf6; }
            &.rules-icon { color: #0284c7; }
            &.cert-icon { color: #10b981; }
          }

          .card-title {
            font-size: 15px;
            font-weight: 700;
            color: #0f172a;
            margin: 0 0 2px 0;
          }

          .card-desc {
            font-size: 12px;
            color: #64748b;
            margin: 0;
          }
        }
      }

      .card-content {
        padding: 20px;
      }
    }

    .form-row-two {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }

    .form-row-three {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }

    .form-full {
      width: 100%;
    }

    /* Catalog Section */
    .catalog-section {
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 16px;

      .catalog-title {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: #475569;
        margin-bottom: 12px;
      }

      .chips-container {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 16px;
      }

      .session-chip, .type-chip {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 12px;
        border-radius: 20px;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        font-size: 13px;
        font-weight: 600;
        color: #1e293b;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
        transition: all 0.15s ease;

        &.is-active {
          background: #eff6ff;
          border-color: #2563eb;
          color: #1e40af;

          .active-badge {
            background: #2563eb;
            color: #ffffff;
            font-size: 9.5px;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 10px;
          }
        }

        .type-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
          color: #8b5cf6;
        }

        .chip-del-btn {
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 0;
          display: flex;
          align-items: center;
          color: #94a3b8;

          mat-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
          }

          &:hover {
            color: #ef4444;
          }
        }
      }

      .add-inline-row {
        display: flex;
        gap: 12px;
        align-items: center;

        .inline-input-field {
          flex: 1;
        }

        .inline-add-btn {
          height: 48px;
          border-radius: 8px;
          font-weight: 600;
        }
      }
    }

    /* Grace Marks Box */
    .grace-marks-box {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 16px 20px;

      .grace-desc {
        font-size: 12px;
        color: #64748b;
        margin: 4px 0 0 0;
      }

      .grace-input {
        width: 150px;
      }
    }

    /* Bottom Advisory Bar */
    .bottom-advisory-bar {
      display: flex;
      align-items: center;
      gap: 12px;
      background: linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%);
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      padding: 14px 20px;
      font-size: 13px;
      color: #1e3a8a;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);

      .advisory-icon {
        color: #2563eb;
        font-size: 20px;
        width: 20px;
        height: 20px;
        flex-shrink: 0;
      }
    }

    .loading-state {
      text-align: center;
      padding: 60px 0;
      color: #64748b;

      mat-spinner {
        margin: 0 auto 16px;
      }
    }

    @media (max-width: 1200px) {
      .live-status-bar {
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 12px;
      }
    }

    @media (max-width: 900px) {
      .live-status-bar {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 18px;
      }
      .form-row-two, .form-row-three {
        grid-template-columns: 1fr;
      }
      .page-header {
        flex-direction: column;
        align-items: stretch;
        gap: 14px;
        padding: 16px;

        .header-actions {
          width: 100%;
          .save-master-btn {
            width: 100%;
            justify-content: center;
          }
        }
      }
      .scope-pills {
        width: 100%;
        flex-direction: column;
        .scope-pill-btn {
          width: 100%;
          justify-content: center;
        }
      }
      .sticky-footer-bar {
        flex-direction: column;
        gap: 12px;
        align-items: stretch;
      }
    }

    @media (max-width: 640px) {
      .live-status-bar {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        margin-bottom: 16px;

        .status-item {
          padding: 10px 12px;
          border-radius: 8px;

          .status-label {
            font-size: 9px;
            letter-spacing: 0.3px;
            margin-bottom: 4px;
            line-height: 1.25;
          }

          .status-value {
            font-size: 13.5px;
            gap: 6px;

            mat-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
            }
          }

          &.active-session-item {
            grid-column: 1 / -1;
            padding: 12px 14px;

            .status-label {
              font-size: 10px;
            }

            .status-value {
              font-size: 15px;
            }
          }
        }
      }

      .page-header {
        padding: 14px;
        margin-bottom: 14px;

        .header-left {
          gap: 10px;
          .header-icon-box {
            width: 38px;
            height: 38px;
            mat-icon { font-size: 20px; width: 20px; height: 20px; }
          }
          .page-title { font-size: 16px; }
          .page-subtitle { font-size: 11.5px; }
        }
      }

      .setting-card {
        .card-header-strip {
          padding: 12px 14px;
        }
        .card-content {
          padding: 14px 12px;
        }
      }

      .catalog-section {
        padding: 12px;
      }

      .chips-container {
        gap: 6px;
        .session-chip {
          padding: 4px 10px;
          font-size: 12px;
        }
      }

      .grace-marks-box {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
        padding: 12px;
        .grace-input {
          width: 100%;
        }
      }
    }
  `]
})
export class AcademicWorkflowSettingsComponent implements OnInit {
  loading = false;
  saving = false;

  activeWorkflowScope: 'school' | 'coaching' = 'school';

  // Active & Available Sessions
  activeAcademicYear = '2025-2026';
  nextAcademicYear = '2026-2027';
  sessionsList: string[] = ['2024-2025', '2025-2026', '2026-2027', '2027-2028'];
  newSessionInput = '';

  // School Exam Types
  examTypesList: string[] = [
    'Unit Test 1',
    'Unit Test 2',
    'Quarterly Exam',
    'Half Yearly Exam',
    'Pre-Board Exam',
    'Annual Exam'
  ];
  newExamTypeInput = '';

  // Coaching Exam Types
  coachingExamTypesList: string[] = [
    'Daily Practice Problem (DPP)',
    'Weekly Unit Test',
    'Chapter Minor Test',
    'Monthly Cumulative Test',
    'All-India Major Mock Test'
  ];
  newCoachingExamTypeInput = '';

  // Coaching SLA & Negative Marking Rules
  coachingEvaluationDueDays = 3;
  enableNegativeMarking = true;
  negativeMarkPenalty = 1.0;
  enablePercentileRanking = true;
  coachingRegistrationCode = 'COACH/REG-2026';
  centerHeadSignTitle = 'Center Director / Academic Head';
  batchMentorSignTitle = 'Batch Mentor / Senior Faculty';
  coachingResultNote = 'Performance evaluated as per All-India competitive examination pattern.';

  // Workflow SLA & Benchmarks
  evaluationDueDays = 7;
  passingPercentage = 33;
  maxCompartmentSubjects = 2;
  allowGraceMarks = true;
  maxGraceMarks = 5;

  // Certification Details
  schoolAffiliationNumber = 'CBSE/STATE-AFF-2025';
  principalSignTitle = 'Principal / Headmaster';
  classTeacherSignTitle = 'Class Teacher';
  resultDeclarationNote = 'Continuous and Comprehensive Evaluation Scheme';

  // Reactive Admit Card Fee Policy Form
  admitCardPolicyForm = new FormGroup({
    admitCardFeePolicy: new FormControl<string>('StrictBlock', { nonNullable: true }),
    admitCardMaxAllowedDue: new FormControl<number>(0, { nonNullable: true }),
    includeFutureInvoicesInAdmitCardDue: new FormControl<boolean>(false, { nonNullable: true })
  });

  // Reactive Monthly Performance Weights & Grade Scale Form
  monthlyPerformanceForm: FormGroup;

  constructor(
    private schoolService: SchoolService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private fb: FormBuilder
  ) {
    this.monthlyPerformanceForm = this.fb.group({
      monthlyTestWeightPercent: [40, [Validators.required, Validators.min(0), Validators.max(100)]],
      monthlyAttendanceWeightPercent: [25, [Validators.required, Validators.min(0), Validators.max(100)]],
      monthlyHomeworkWeightPercent: [20, [Validators.required, Validators.min(0), Validators.max(100)]],
      monthlyBehaviourWeightPercent: [15, [Validators.required, Validators.min(0), Validators.max(100)]],
      monthlyZeroDataPolicy: ['ExcludeAndNormalize', Validators.required],
      gradeBands: this.fb.array([])
    });
    this.resetDefaultGradeBands();
  }

  get gradeBands(): FormArray<FormGroup> {
    return this.monthlyPerformanceForm.get('gradeBands') as FormArray<FormGroup>;
  }

  get monthlyWeightsTotal(): number {
    const v = this.monthlyPerformanceForm.getRawValue();
    return Number(v.monthlyTestWeightPercent || 0)
      + Number(v.monthlyAttendanceWeightPercent || 0)
      + Number(v.monthlyHomeworkWeightPercent || 0)
      + Number(v.monthlyBehaviourWeightPercent || 0);
  }

  private createGradeBandGroup(grade: string, minPct: number, label: string): FormGroup {
    return this.fb.group({
      grade: [grade, Validators.required],
      minPct: [minPct, [Validators.required, Validators.min(0), Validators.max(100)]],
      label: [label]
    });
  }

  addGradeBand(): void {
    this.gradeBands.push(this.createGradeBandGroup('', 40, ''));
  }

  removeGradeBand(index: number): void {
    if (this.gradeBands.length > 1) {
      this.gradeBands.removeAt(index);
    }
  }

  resetDefaultGradeBands(): void {
    this.gradeBands.clear();
    const defaults = [
      { grade: 'A+', minPct: 90, label: 'Outstanding' },
      { grade: 'A', minPct: 80, label: 'Very Good' },
      { grade: 'B+', minPct: 70, label: 'Good' },
      { grade: 'B', minPct: 60, label: 'Above Average' },
      { grade: 'C', minPct: 50, label: 'Average' },
      { grade: 'D', minPct: 33, label: 'Pass' }
    ];
    for (const d of defaults) {
      this.gradeBands.push(this.createGradeBandGroup(d.grade, d.minPct, d.label));
    }
  }

  private applyGradeScaleJson(jsonStr?: string | null): void {
    if (!jsonStr) {
      this.resetDefaultGradeBands();
      return;
    }
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed) && parsed.length > 0) {
        this.gradeBands.clear();
        for (const row of parsed) {
          this.gradeBands.push(this.createGradeBandGroup(
            String(row.grade || row.Grade || '').trim(),
            Number(row.minPct ?? row.MinPct ?? 0),
            String(row.label || row.Label || '').trim()
          ));
        }
        return;
      }
    } catch (_) {}
    this.resetDefaultGradeBands();
  }

  setWorkflowScope(scope: 'school' | 'coaching'): void {
    this.activeWorkflowScope = scope;
  }

  ngOnInit(): void {
    this.loadSettings();
  }

  loadSettings(): void {
    this.loading = true;
    this.schoolService.getExamSettings().subscribe({
      next: (setting) => {
        this.loading = false;
        if (setting) {
          if (setting.activeAcademicYear) this.activeAcademicYear = setting.activeAcademicYear;
          if (setting.nextAcademicYear) this.nextAcademicYear = setting.nextAcademicYear;

          if (setting.availableAcademicYears) {
            this.sessionsList = setting.availableAcademicYears
              .split(',')
              .map(s => s.trim())
              .filter(s => s.length > 0);
          }
          if (!this.sessionsList.includes(this.activeAcademicYear)) {
            this.sessionsList.unshift(this.activeAcademicYear);
          }

          // Load coaching settings from local persistence if available
          try {
            const raw = localStorage.getItem('imserp_coaching_workflow_settings');
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed.coachingEvaluationDueDays) this.coachingEvaluationDueDays = parsed.coachingEvaluationDueDays;
              if (parsed.enableNegativeMarking !== undefined) this.enableNegativeMarking = parsed.enableNegativeMarking;
              if (parsed.negativeMarkPenalty !== undefined) this.negativeMarkPenalty = parsed.negativeMarkPenalty;
              if (parsed.enablePercentileRanking !== undefined) this.enablePercentileRanking = parsed.enablePercentileRanking;
              if (parsed.coachingRegistrationCode) this.coachingRegistrationCode = parsed.coachingRegistrationCode;
              if (parsed.centerHeadSignTitle) this.centerHeadSignTitle = parsed.centerHeadSignTitle;
              if (parsed.batchMentorSignTitle) this.batchMentorSignTitle = parsed.batchMentorSignTitle;
              if (parsed.coachingResultNote) this.coachingResultNote = parsed.coachingResultNote;
            }
          } catch (_) {}

          if (setting.availableExamTypes) {
            const allTypes = setting.availableExamTypes
              .split(',')
              .map(t => t.trim())
              .filter(t => t.length > 0);

            const coachingKeywords = ['dpp', 'mock', 'jee', 'neet', 'minor', 'cumulative', 'coaching'];
            const coaching = allTypes.filter(t => coachingKeywords.some(k => t.toLowerCase().includes(k)));
            const school = allTypes.filter(t => !coachingKeywords.some(k => t.toLowerCase().includes(k)));

            if (school.length > 0) this.examTypesList = school;
            if (coaching.length > 0) {
              this.coachingExamTypesList = Array.from(new Set([...this.coachingExamTypesList, ...coaching]));
            }
          }

          this.evaluationDueDays = setting.evaluationDueDays || 7;
          this.passingPercentage = setting.passingPercentage || 33;
          this.maxCompartmentSubjects = setting.maxCompartmentSubjects ?? 2;
          this.allowGraceMarks = setting.allowGraceMarks ?? true;
          this.maxGraceMarks = setting.maxGraceMarks ?? 5;
          this.schoolAffiliationNumber = setting.schoolAffiliationNumber || 'CBSE/STATE-AFF-2025';
          this.principalSignTitle = setting.principalSignTitle || 'Principal / Headmaster';
          this.classTeacherSignTitle = setting.classTeacherSignTitle || 'Class Teacher';
          this.resultDeclarationNote = setting.resultDeclarationNote || 'Continuous and Comprehensive Evaluation Scheme';
          this.admitCardPolicyForm.patchValue({
            admitCardFeePolicy: setting.admitCardFeePolicy || 'StrictBlock',
            admitCardMaxAllowedDue: Number(setting.admitCardMaxAllowedDue ?? 0),
            includeFutureInvoicesInAdmitCardDue: !!setting.includeFutureInvoicesInAdmitCardDue
          });
          this.monthlyPerformanceForm.patchValue({
            monthlyTestWeightPercent: Number(setting.monthlyTestWeightPercent ?? 40),
            monthlyAttendanceWeightPercent: Number(setting.monthlyAttendanceWeightPercent ?? 25),
            monthlyHomeworkWeightPercent: Number(setting.monthlyHomeworkWeightPercent ?? 20),
            monthlyBehaviourWeightPercent: Number(setting.monthlyBehaviourWeightPercent ?? 15),
            monthlyZeroDataPolicy: setting.monthlyZeroDataPolicy || 'ExcludeAndNormalize'
          });
          this.applyGradeScaleJson(setting.gradeScaleJson);
        }
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  addSession(): void {
    const s = this.newSessionInput.trim();
    if (!s) return;
    if (!this.sessionsList.includes(s)) {
      this.sessionsList.push(s);
      this.sessionsList.sort();
    }
    this.newSessionInput = '';
  }

  removeSession(session: string): void {
    if (session === this.activeAcademicYear) {
      this.confirmDialog.alert('Cannot Remove Active Session', 'The currently active session cannot be removed. Please set another session as active first.', 'warning');
      return;
    }
    this.sessionsList = this.sessionsList.filter(s => s !== session);
    if (this.nextAcademicYear === session) {
      this.nextAcademicYear = this.sessionsList.find(s => s !== this.activeAcademicYear) || this.activeAcademicYear;
    }
  }

  addExamType(): void {
    const t = this.newExamTypeInput.trim();
    if (!t) return;
    if (!this.examTypesList.includes(t)) {
      this.examTypesList.push(t);
    }
    this.newExamTypeInput = '';
  }

  removeExamType(type: string): void {
    if (this.examTypesList.length <= 1) {
      this.confirmDialog.alert('Minimum Limit', 'At least one examination type must be configured.', 'warning');
      return;
    }
    this.examTypesList = this.examTypesList.filter(t => t !== type);
  }

  addCoachingExamType(): void {
    const t = this.newCoachingExamTypeInput.trim();
    if (!t) return;
    if (!this.coachingExamTypesList.includes(t)) {
      this.coachingExamTypesList.push(t);
    }
    this.newCoachingExamTypeInput = '';
  }

  removeCoachingExamType(type: string): void {
    if (this.coachingExamTypesList.length <= 1) {
      this.confirmDialog.alert('Minimum Limit', 'At least one coaching test type must be configured.', 'warning');
      return;
    }
    this.coachingExamTypesList = this.coachingExamTypesList.filter(t => t !== type);
  }

  saveSettings(): void {
    if (!this.activeAcademicYear) {
      this.confirmDialog.alert('Validation Error', 'Active Academic Session is required.', 'warning');
      return;
    }

    if (this.monthlyWeightsTotal !== 100) {
      this.confirmDialog.alert(
        'Monthly Weight Sum Must Equal 100%',
        `Your Monthly Performance component weights currently sum to ${this.monthlyWeightsTotal}%. Please adjust Tests, Attendance, Homework, and Manners weights so they add up to 100%.`,
        'warning'
      );
      return;
    }

    this.saving = true;
    const combinedExamTypes = this.authService.hasCoachingModule()
      ? Array.from(new Set([...this.examTypesList, ...this.coachingExamTypesList])).join(',')
      : Array.from(new Set(this.examTypesList)).join(',');

    const policyVal = this.admitCardPolicyForm.getRawValue();
    const monthlyVal = this.monthlyPerformanceForm.getRawValue();
    const serializedGradeBands = (monthlyVal.gradeBands || [])
      .filter((b: any) => String(b.grade || '').trim().length > 0)
      .map((b: any) => ({
        grade: String(b.grade).trim(),
        minPct: Number(b.minPct ?? 0),
        label: String(b.label || '').trim()
      }))
      .sort((a: any, b: any) => b.minPct - a.minPct);

    const payload: UpdateExamSettingDto = {
      activeAcademicYear: this.activeAcademicYear,
      nextAcademicYear: this.nextAcademicYear,
      availableAcademicYears: this.sessionsList.join(','),
      availableExamTypes: combinedExamTypes,
      evaluationDueDays: this.evaluationDueDays > 0 ? this.evaluationDueDays : 7,
      passingPercentage: this.passingPercentage > 0 ? this.passingPercentage : 33,
      maxCompartmentSubjects: this.maxCompartmentSubjects >= 0 ? this.maxCompartmentSubjects : 2,
      allowGraceMarks: this.allowGraceMarks,
      maxGraceMarks: this.maxGraceMarks >= 0 ? this.maxGraceMarks : 5,
      schoolAffiliationNumber: this.schoolAffiliationNumber,
      principalSignTitle: this.principalSignTitle,
      classTeacherSignTitle: this.classTeacherSignTitle,
      resultDeclarationNote: this.resultDeclarationNote,
      admitCardFeePolicy: policyVal.admitCardFeePolicy,
      admitCardMaxAllowedDue: Number(policyVal.admitCardMaxAllowedDue ?? 0),
      includeFutureInvoicesInAdmitCardDue: !!policyVal.includeFutureInvoicesInAdmitCardDue,
      monthlyTestWeightPercent: Number(monthlyVal.monthlyTestWeightPercent ?? 40),
      monthlyAttendanceWeightPercent: Number(monthlyVal.monthlyAttendanceWeightPercent ?? 25),
      monthlyHomeworkWeightPercent: Number(monthlyVal.monthlyHomeworkWeightPercent ?? 20),
      monthlyBehaviourWeightPercent: Number(monthlyVal.monthlyBehaviourWeightPercent ?? 15),
      monthlyZeroDataPolicy: monthlyVal.monthlyZeroDataPolicy || 'ExcludeAndNormalize',
      gradeScaleJson: serializedGradeBands.length > 0 ? JSON.stringify(serializedGradeBands) : null
    };

    // Store coaching-specific parameters locally for instantaneous recall
    try {
      localStorage.setItem('imserp_coaching_workflow_settings', JSON.stringify({
        coachingEvaluationDueDays: this.coachingEvaluationDueDays,
        enableNegativeMarking: this.enableNegativeMarking,
        negativeMarkPenalty: this.negativeMarkPenalty,
        enablePercentileRanking: this.enablePercentileRanking,
        coachingRegistrationCode: this.coachingRegistrationCode,
        centerHeadSignTitle: this.centerHeadSignTitle,
        batchMentorSignTitle: this.batchMentorSignTitle,
        coachingResultNote: this.coachingResultNote
      }));
    } catch (_) {}

    this.schoolService.updateExamSettings(payload).subscribe({
      next: () => {
        this.saving = false;
        this.confirmDialog.bilingualAlert({
          titleEn: 'Configurations Saved',
          titleHi: 'परीक्षा व प्रवेश पत्र नियम सेव हो गए',
          messageEn: `Academic session [${this.activeAcademicYear}], school/coaching exam rules, and Admit Card fee clearance policy (${policyVal.admitCardFeePolicy}) have been saved across the ERP.`,
          messageHi: `शैक्षणिक सत्र [${this.activeAcademicYear}], परीक्षा नियम तथा प्रवेश पत्र शुल्क नीति (${policyVal.admitCardFeePolicy}) पूरे सिस्टम में सफलतापूर्वक लागू कर दिए गए हैं।`,
          type: 'success'
        });
      },
      error: (err) => {
        this.saving = false;
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Could not save workflow settings.', 'danger');
      }
    });
  }
}
