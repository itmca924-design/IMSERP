import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import {
  SchoolService,
  SchoolClassDto,
  SchoolSectionDto,
  PromotionCandidateDto,
  PromotionCandidatesPagedResultDto,
  ClassExamDto,
  StudentPromotionItemDto,
  ExecutePromotionRequestDto,
  StudentPromotionHistoryDto,
  ConsolidatedStudentResultDto
} from '../../core/services/school.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SchoolReportCardDialogComponent } from '../school/school-report-card-dialog.component';

interface CandidateRow extends PromotionCandidateDto {
  selected: boolean;
  resultStatus: 'Promoted' | 'Detained' | 'Passed with Grace' | 'Double Promoted' | 'Migrated' | 'Compartment Hold' | 'Graduated';
  newRollNumber: string;
  remarks: string;
}

@Component({
  selector: 'app-student-promotion',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatCheckboxModule,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatTabsModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatMenuModule,
    MatChipsModule,
    MatDialogModule
  ],
  template: `
    <div class="promotion-container">
      <!-- Top Page Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>trending_up</mat-icon>
          </div>
          <div>
            <h1 class="page-title">Student Promotion &amp; Academic Transition</h1>
            <p class="page-subtitle">
              {{ showCoachingMode
                ? 'Year-end class promotion, coaching cohort roll-over, detentions, roll numbers & transition audit logs.'
                : 'Year-end class promotion for next academic session, detentions, roll numbers & transition audit logs.' }}
            </p>
          </div>
        </div>
        <div class="header-actions">
          @if (cameFromExams) {
            <button
              type="button"
              matButton="filled"
              color="primary"
              (click)="goBackToSchoolExams()"
              class="action-btn">
              <mat-icon>arrow_back</mat-icon>
              <span>Back to School Exams</span>
            </button>
          } @else {
            <a matButton="filled" color="primary" routerLink="/students" class="action-btn">
              <mat-icon>arrow_back</mat-icon>
              <span>Back to Students</span>
            </a>
          }
        </div>
      </div>
    
      <!-- Main Tabs -->
      <mat-tab-group animationDuration="200ms" class="styled-tab-group" (selectedTabChange)="onTabChange($event.index)">
    
        <!-- TAB 1: BULK PROMOTION / MIGRATION WORKFLOW -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">upgrade</mat-icon>
            <span>Transition Matrix</span>
          </ng-template>
    
          <div class="tab-body">
            <!-- Dynamic Module-Aware Scope Switcher -->
            @if (showDualScopeSwitcher || showSchoolMode || showCoachingMode) {
              <div class="scope-nav-container">
                <div class="scope-pills">
                  @if (showSchoolMode) {
                    <button type="button" class="scope-pill-btn" [class.active]="currentScope === 'school'" (click)="setScope('school')">
                      <mat-icon>school</mat-icon>
                      <span>School Class Promotion</span>
                    </button>
                  }
                  @if (showCoachingMode) {
                    <button type="button" class="scope-pill-btn" [class.active]="currentScope === 'coaching'" (click)="setScope('coaching')">
                      <mat-icon>menu_book</mat-icon>
                      <span>Coaching Batch Migration / Roll-over</span>
                    </button>
                  }
                </div>
                @if (currentScope === 'school') {
                  <div class="scope-meta-badge">
                    <mat-icon>auto_awesome</mat-icon>
                    <span>Academic Grade Advancement (Class &rarr; Next Higher Class)</span>
                  </div>
                }
                @if (currentScope === 'coaching') {
                  <div class="scope-meta-badge">
                    <mat-icon>swap_horiz</mat-icon>
                    <span>Coaching Cohort Roll-over (Batch &rarr; Target Batch)</span>
                  </div>
                }
              </div>
            }
    
            <!-- Source & Target Selector Card -->
            <mat-card class="matrix-card mat-elevation-z2">
              <div class="matrix-grid">
    
                <!-- Left: Source (Promote/Migrate FROM) -->
                <div class="matrix-panel source-panel">
                  <div class="panel-badge source-badge">
                    <mat-icon>{{ currentScope === 'school' ? 'school' : 'menu_book' }}</mat-icon>
                    <span>SOURCE ({{ currentScope === 'school' ? 'Current Grade' : 'Current Coaching Batch' }})</span>
                  </div>
    
                  <!-- School Class Selectors -->
                  @if (currentScope === 'school') {
                    <div class="form-row">
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Promote From Class</mat-label>
                        <mat-select [(ngModel)]="fromClassId" (selectionChange)="onFromClassChange($event.value)">
                          @for (c of classes; track c) {
                            <mat-option [value]="c.id">
                              {{ c.name }} ({{ c.sectionCount || 0 }} Sections)
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Section (Optional)</mat-label>
                        <mat-select [(ngModel)]="fromSectionId" (selectionChange)="onFromSectionChange()">
                          <mat-option [value]="''">All Sections</mat-option>
                          @for (s of fromSections; track s) {
                            <mat-option [value]="s.id">
                              {{ s.name }}
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Current Academic Session</mat-label>
                        <input matInput [(ngModel)]="fromAcademicYear" (change)="loadClassExams()" placeholder="e.g. 2025-2026" />
                      </mat-form-field>
                    </div>
                  }
    
                  <!-- Coaching Batch Selectors -->
                  @if (currentScope === 'coaching') {
                    <div class="form-row">
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Source Class (कक्षा)</mat-label>
                        <mat-select [(ngModel)]="fromCoachingClassId" (selectionChange)="onFromCoachingClassChange()">
                          <mat-option value="">All Classes (सभी कक्षाएं)</mat-option>
                          @for (c of classes; track c) {
                            <mat-option [value]="c.id">{{ c.name }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Source Coaching Batch</mat-label>
                        <mat-select [(ngModel)]="fromBatchId" (selectionChange)="onFromBatchChange($event.value)">
                          @if (filteredFromBatches.length === 0) {
                            <mat-option disabled value="">
                              No Batches in this Class
                            </mat-option>
                          }
                          @for (b of filteredFromBatches; track b) {
                            <mat-option [value]="b.id">
                              {{ b.name }} ({{ b.subject || 'All Subjects' }} &bull; {{ b.studentCount || 0 }} Students)
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Current Academic Session</mat-label>
                        <input matInput [(ngModel)]="fromAcademicYear" (change)="loadClassExams()" placeholder="e.g. 2025-2026" />
                      </mat-form-field>
                    </div>
                  }
    
                  <!-- Row 2: Exam Selection (Full Term / Subject) & Passing Benchmark -->
                  <div class="form-row exam-config-row">
                    <mat-form-field appearance="outline" class="panel-field exam-select-field">
                      <mat-label>{{ currentScope === 'school' ? 'Evaluation Exam Term / Paper' : 'Batch Test / Assessment' }}</mat-label>
                      <mat-select [(ngModel)]="selectedExamScopeKey">
                        <mat-option value="all">All Session Exams (Full Aggregate)</mat-option>
                        @for (et of uniqueExamTypes; track et) {
                          <mat-option [value]="'term:' + et">
                            Term Aggregate: {{ et }} (All Subjects)
                          </mat-option>
                        }
                        @for (ex of availableExams; track ex) {
                          <mat-option [value]="'exam:' + ex.id">
                            Single Paper: {{ ex.title }} ({{ ex.subject }} - {{ ex.maxMarks }} Marks)
                          </mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
    
                    <mat-form-field appearance="outline" class="panel-field benchmark-field">
                      <mat-label>Pass Benchmark (%)</mat-label>
                      <input matInput type="number" [(ngModel)]="passingPercentage" min="1" max="100" />
                    </mat-form-field>
                  </div>
    
                  <div class="source-hint">
                    <mat-icon>auto_awesome</mat-icon>
                    <span>Passed &rarr; <strong>Promote</strong> &bull; Grace &rarr; <strong>Pass w/ Grace</strong> &bull; 1–2 Subj &rarr; <strong>Compartment Hold</strong> &bull; &lt;{{ passingPercentage }}%/Absent/Pending &rarr; <strong>Detained</strong>.</span>
                  </div>
                </div>
    
                <!-- Center Divider Arrow -->
                <div class="matrix-arrow-box">
                  <div class="arrow-circle">
                    <mat-icon>double_arrow</mat-icon>
                  </div>
                </div>
    
                <!-- Right: Target (Promote/Migrate TO) -->
                <div class="matrix-panel target-panel">
                  <div class="panel-badge target-badge">
                    <mat-icon>arrow_forward</mat-icon>
                    <span>DESTINATION ({{ currentScope === 'school' ? 'New Grade' : 'Target Coaching Batch' }})</span>
                  </div>
    
                  <!-- School Destination Fields -->
                  @if (currentScope === 'school') {
                    <div class="form-row">
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Promote Into Class</mat-label>
                        <mat-select [(ngModel)]="toClassId" (selectionChange)="onToClassChange($event.value)" [disabled]="graduateTerminalMode">
                          @if (destinationClasses.length === 0) {
                            <mat-option disabled value="">
                              No Higher Grade Available (Terminal / Pass-Out Class)
                            </mat-option>
                          }
                          @for (c of destinationClasses; track c) {
                            <mat-option [value]="c.id">
                              {{ c.name }} ({{ c.studentCount || 0 }} Active)
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Target Section</mat-label>
                        <mat-select [(ngModel)]="toSectionId" [disabled]="graduateTerminalMode">
                          <mat-option [value]="''">
                            Auto-Match Current Section (Sec A &rarr; Sec A, Sec B &rarr; Sec B)
                          </mat-option>
                          @for (s of toSections; track s) {
                            <mat-option [value]="s.id">
                              {{ s.name }} ({{ s.studentCount || 0 }}/{{ s.maxCapacity || 45 }} Seated)
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>New Academic Session</mat-label>
                        <input matInput [(ngModel)]="toAcademicYear" placeholder="e.g. 2027-2028" />
                      </mat-form-field>
                    </div>
                    @if (destinationClasses.length === 0 && fromClassId) {
                      <div class="terminal-graduate-box">
                        <mat-checkbox [(ngModel)]="graduateTerminalMode" (change)="onTerminalGraduateToggle($event.checked)" color="primary">
                          <strong>Highest / Terminal Class Pass-Out Mode (Graduation / Alumni &amp; TC Ready)</strong>
                        </mat-checkbox>
                      </div>
                    }
                    @if (!graduateTerminalMode && isTargetSectionNearCapacity) {
                      <div class="cap-warn-box">
                        <mat-icon>warning_amber</mat-icon>
                        <span>Target section capacity alert: {{ targetSectionOccupancyLabel }}. Check another section if overcrowded.</span>
                      </div>
                    }
                  }
    
                  <!-- Coaching Destination Fields -->
                  @if (currentScope === 'coaching') {
                    <div class="form-row">
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Target Class (कक्षा)</mat-label>
                        <mat-select [(ngModel)]="toCoachingClassId" (selectionChange)="onToCoachingClassChange()">
                          <mat-option value="">All Classes (सभी कक्षाएं)</mat-option>
                          @for (c of classes; track c) {
                            <mat-option [value]="c.id">{{ c.name }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>Migrate Into Target Batch</mat-label>
                        <mat-select [(ngModel)]="toBatchId">
                          @if (destinationBatches.length === 0) {
                            <mat-option disabled value="">
                              No other coaching batches available
                            </mat-option>
                          }
                          @for (b of destinationBatches; track b) {
                            <mat-option [value]="b.id">
                              {{ b.name }} ({{ b.subject || 'Coaching' }})
                            </mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="panel-field">
                        <mat-label>New Academic Session</mat-label>
                        <input matInput [(ngModel)]="toAcademicYear" placeholder="e.g. 2026-2027" />
                      </mat-form-field>
                    </div>
                  }
    
                  @if (currentScope === 'school' && !graduateTerminalMode) {
                    <div class="dest-hint-box">
                      <mat-icon>verified</mat-icon>
                      <span>Promoted students will roll over to <strong>{{ getToClassName() }}</strong> for session <strong>{{ toAcademicYear }}</strong>.</span>
                    </div>
                  }
                  @if (currentScope === 'school' && graduateTerminalMode) {
                    <div class="dest-hint-box">
                      <mat-icon>workspace_premium</mat-icon>
                      <span>Passed terminal students will be marked <strong>Graduated / Alumni (TC Ready)</strong> for session <strong>{{ fromAcademicYear }}</strong>.</span>
                    </div>
                  }
                  @if (currentScope === 'coaching') {
                    <div class="dest-hint-box">
                      <mat-icon>verified</mat-icon>
                      <span>Migrated students will roll over to <strong>{{ getToBatchName() }}</strong> for session <strong>{{ toAcademicYear }}</strong>.</span>
                    </div>
                  }
                </div>
              </div>
    
              <div class="matrix-footer">
                <button color="primary" class="load-candidates-btn action-btn" (click)="loadCandidates(true)" [disabled]="(currentScope === 'school' && !fromClassId) || (currentScope === 'coaching' && !fromBatchId) || loadingCandidates" matButton="filled">
                  <mat-icon>people_alt</mat-icon>
                  <span>{{ loadingCandidates ? 'Evaluating Students...' : 'Evaluate & Load Students' }}</span>
                </button>
              </div>
            </mat-card>

            @if (loadingCandidates && !candidatesLoaded) {
              <mat-progress-bar mode="indeterminate" color="primary" class="grid-loader"></mat-progress-bar>
            }
    
            <!-- Candidates Workspace -->
            @if (candidatesLoaded) {
              <div class="candidates-workspace">
                @if (allSelectablePendingEvaluation && currentScope === 'school') {
                  <div class="session-stage-banner">
                    <div class="stage-left">
                      <div class="stage-icon">
                        <mat-icon>event_note</mat-icon>
                      </div>
                      <div class="stage-copy">
                        <strong>Mid-Session / Annual Result Awaited</strong>
                        <span>
                          Only mid-term / unfinished marks exist for this class right now — actual promotion happens at <strong>session year-end</strong> after Annual Exam marks are entered &amp; locked. All students safely default to <em>Detained / Hold</em> until marks are finalized.
                        </span>
                      </div>
                    </div>
                    <button type="button" matButton="filled" color="primary" class="action-btn stage-action-btn" (click)="goToMarksEntry()">
                      <mat-icon>edit_note</mat-icon>
                      <span>Enter Marks in School Exams</span>
                    </button>
                  </div>
                }
                @if (hasUnlockedMarksWarning || pendingEvaluationCount > 0 || suspendedHoldCount > 0 || alreadyPromotedCount > 0) {
                  <div class="promo-guards-strip">
                    @if (hasUnlockedMarksWarning) {
                      <div class="guard-pill warn-pill">
                        <mat-icon>lock_open</mat-icon>
                        <span>Some exam marks are still unlocked in School Exams — finalize &amp; lock marks before final promotion.</span>
                      </div>
                    }
                    @if (pendingEvaluationCount > 0) {
                      <div class="guard-pill info-pill">
                        <mat-icon>hourglass_empty</mat-icon>
                        <span>
                          <strong>{{ pendingEvaluationCount }}</strong> of {{ candidateSummary?.totalClassCount ?? candidates.length }} Pending Exam Marks
                          @if (suspendedHoldCount > 0) {
                            <span>({{ candidateSummary?.evaluableCount ?? getSelectableCandidates().length }} evaluable, {{ suspendedHoldCount }} suspended)</span>
                          }
                        </span>
                      </div>
                    }
                    @if (suspendedHoldCount > 0) {
                      <div class="guard-pill hold-pill">
                        <mat-icon>pause_circle</mat-icon>
                        <span><strong>{{ suspendedHoldCount }}</strong> Suspended student(s) locked from promotion until resumed.</span>
                      </div>
                    }
                    @if (alreadyPromotedCount > 0) {
                      <div class="guard-pill done-pill">
                        <mat-icon>verified_user</mat-icon>
                        <span><strong>{{ alreadyPromotedCount }}</strong> student(s) already promoted for {{ toAcademicYear }} (Duplicate Shield locked).</span>
                      </div>
                    }
                  </div>
                }
                <!-- Toolbar -->
                <mat-card class="toolbar-card mat-elevation-z1">
                  <div class="tb-top-row">
                    <div class="tb-left">
                      <mat-checkbox [checked]="isAllSelected()" [indeterminate]="isPartiallySelected()" (change)="toggleSelectAll($event.checked)" color="primary">
                        <strong>Select Page Eligible ({{ getSelectableCandidates().length }})</strong>
                      </mat-checkbox>
                      <span class="class-scope-chip">
                        Showing {{ filteredCandidates.length }} of {{ candidateSummary?.totalCount ?? candidates.length }} matching
                      </span>
                    </div>
                    <div class="tb-right">
                      <!-- Roll number automation menu -->
                      <button color="primary" [matMenuTriggerFor]="rollMenu" class="tool-btn action-btn" matButton="filled">
                        <mat-icon>format_list_numbered</mat-icon>
                        <span>Auto-Assign Roll No</span>
                        <mat-icon>arrow_drop_down</mat-icon>
                      </button>
                    <mat-menu #rollMenu="matMenu">
                      <button mat-menu-item (click)="autoAssignRollNumbers('alphabetical')">
                        <mat-icon>sort_by_alpha</mat-icon>
                        <span>Alphabetical (A to Z Name Order: 1, 2, 3...)</span>
                      </button>
                      <button mat-menu-item (click)="autoAssignRollNumbers('retain')">
                        <mat-icon>history</mat-icon>
                        <span>Retain Current Section Roll Numbers</span>
                      </button>
                      <button mat-menu-item (click)="autoAssignRollNumbers('sequential')">
                        <mat-icon>format_list_numbered</mat-icon>
                        <span>Sequential from 1 based on Table Order</span>
                      </button>
                    </mat-menu>
                    <!-- Set all status menu -->
                    <button color="primary" [matMenuTriggerFor]="statusMenu" class="tool-btn action-btn" matButton="filled">
                      <mat-icon>checklist</mat-icon>
                      <span>Bulk Status</span>
                      <mat-icon>arrow_drop_down</mat-icon>
                    </button>
                    <mat-menu #statusMenu="matMenu">
                      <button mat-menu-item (click)="setBulkStatus(currentScope === 'coaching' ? 'Migrated' : 'Promoted')">
                        <mat-icon style="color:#16a34a">check_circle</mat-icon>
                        <span>Set All Selected as "{{ currentScope === 'coaching' ? 'Migrated' : 'Promoted' }}"</span>
                      </button>
                      <button mat-menu-item (click)="setBulkStatus('Detained')">
                        <mat-icon style="color:#dc2626">highlight_off</mat-icon>
                        <span>Set All Selected as "{{ currentScope === 'school' ? 'Detained (Repeat)' : 'Retained in Batch' }}"</span>
                      </button>
                      <button mat-menu-item (click)="setBulkStatus('Passed with Grace')">
                        <mat-icon style="color:#2563eb">verified</mat-icon>
                        <span>Set All Selected as "Passed with Grace"</span>
                      </button>
                      <button mat-menu-item (click)="setBulkStatus('Compartment Hold')">
                        <mat-icon style="color:#d97706">pending</mat-icon>
                        <span>Set All Selected as "Compartment Hold"</span>
                      </button>
                      @if (graduateTerminalMode) {
                        <button mat-menu-item (click)="setBulkStatus('Graduated')">
                          <mat-icon style="color:#7c3aed">workspace_premium</mat-icon>
                          <span>Set All Selected as "Graduated / Pass-Out"</span>
                        </button>
                      }
                    </mat-menu>
                    </div>
                  </div>

                  <!-- Server-Side Reactive Filter Deck -->
                  <form [formGroup]="filterForm" class="promo-filter-deck">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="pf-search-field">
                      <mat-label>Search Student, SR No, Roll, Parent or Mobile</mat-label>
                      <mat-icon matPrefix>search</mat-icon>
                      <input matInput formControlName="search" placeholder="Name, SR, Roll, Parent Name or Mobile..." />
                      @if (filterForm.get('search')?.value) {
                        <button type="button" matSuffix mat-icon-button (click)="filterForm.get('search')?.setValue('')" matTooltip="Clear search">
                          <mat-icon>close</mat-icon>
                        </button>
                      }
                    </mat-form-field>

                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="pf-select-field">
                      <mat-label>Exam Result Filter</mat-label>
                      <mat-select formControlName="examResultFilter">
                        <mat-option value="">All Exam Results ({{ candidateSummary?.totalClassCount ?? 0 }})</mat-option>
                        <mat-option value="Passed">Passed</mat-option>
                        <mat-option value="Passed with Grace">Passed with Grace</mat-option>
                        <mat-option value="Compartment">Compartment ({{ candidateSummary?.compartmentCount ?? 0 }})</mat-option>
                        <mat-option value="Failed">Failed / Detained ({{ candidateSummary?.failedCount ?? 0 }})</mat-option>
                        <mat-option value="Absent">Absent</mat-option>
                        <mat-option value="Pending Evaluation">Pending Evaluation ({{ candidateSummary?.pendingEvaluationCount ?? 0 }})</mat-option>
                      </mat-select>
                    </mat-form-field>

                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="pf-select-field">
                      <mat-label>Eligibility / Clearance</mat-label>
                      <mat-select formControlName="eligibilityFilter">
                        <mat-option value="">All Candidates</mat-option>
                        <mat-option value="eligible">Eligible / Evaluable ({{ candidateSummary?.evaluableCount ?? 0 }})</mat-option>
                        <mat-option value="hasdues">Pending Fee Dues</mat-option>
                        <mat-option value="cleareddues">Fees Cleared</mat-option>
                        <mat-option value="lowattendance">Low Attendance (&lt;75%)</mat-option>
                        <mat-option value="suspended">Suspended / Held ({{ candidateSummary?.suspendedHoldCount ?? 0 }})</mat-option>
                        <mat-option value="alreadypromoted">Already Promoted ({{ candidateSummary?.alreadyPromotedCount ?? 0 }})</mat-option>
                      </mat-select>
                    </mat-form-field>

                    @if (hasActiveGridFilters) {
                      <button type="button" color="primary" matButton="filled" class="action-btn pf-reset-btn" (click)="resetGridFilters()">
                        <mat-icon>restart_alt</mat-icon>
                        <span>Reset</span>
                      </button>
                    }
                  </form>
                </mat-card>
                <!-- Table -->
                <mat-card class="table-card mat-elevation-z2">
                  @if (loadingCandidates) {
                    <mat-progress-bar mode="indeterminate" color="primary" class="grid-loader"></mat-progress-bar>
                  }
                  <div class="table-responsive" [class.is-refreshing]="loadingCandidates">
                    <table class="styled-table" matSort (matSortChange)="onCandidateSortChange($event)">
                      <thead>
                        <tr>
                          <th class="col-chk"></th>
                          <th class="col-student" mat-sort-header="name">Student Information</th>
                          <th class="col-current" mat-sort-header="grade">{{ currentScope === 'school' ? 'Current Grade' : 'Current Batch' }}</th>
                          <th class="col-exam" mat-sort-header="exam">{{ currentScope === 'school' ? 'Annual Exam Performance' : 'Assessment Performance' }}</th>
                          <th class="col-metrics" mat-sort-header="attendance">Attendance &amp; Fees</th>
                          <th class="col-status" mat-sort-header="status">{{ currentScope === 'school' ? 'Promotion Decision' : 'Migration Decision' }}</th>
                          <th class="col-dest">{{ currentScope === 'school' ? 'Target Grade' : 'Target Batch' }}</th>
                          <th class="col-newroll">{{ currentScope === 'school' ? 'New Sec Roll No' : 'New Batch Roll No' }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (s of filteredCandidates; track s.studentId) {
                          <tr [class.row-selected]="s.selected" [class.row-detained]="s.resultStatus === 'Detained' || s.resultStatus === 'Compartment Hold'" [class.row-exam-failed]="s.examResultStatus === 'Failed' || s.examResultStatus === 'Absent'" [class.row-locked]="isLockedCandidate(s)">
                            <!-- Checkbox -->
                            <td class="col-chk">
                              <mat-checkbox [(ngModel)]="s.selected" (ngModelChange)="onRowModified(s)" [disabled]="isLockedCandidate(s)" color="primary"></mat-checkbox>
                            </td>
                            <!-- Student Info -->
                            <td class="col-student">
                              <div class="student-cell">
                                <div class="avatar-box">
                                  @if (!s.profilePhoto) {
                                    <span>{{ getInitials(s.studentName) }}</span>
                                  }
                                  @if (s.profilePhoto) {
                                    <img [src]="s.profilePhoto" alt="{{ s.studentName }}" />
                                  }
                                </div>
                                <div class="student-meta">
                                  <span class="st-name">{{ s.studentName }}</span>
                                  <div class="st-sub">
                                    <span class="sr-pill">SR: <strong>{{ s.admissionNumber }}</strong></span>
                                    <span class="dot">&bull;</span>
                                    <span class="gender-txt">{{ s.gender || 'Student' }}</span>
                                  </div>
                                  @if (s.parentName || s.parentWhatsAppPhone) {
                                    <div class="st-parent">
                                      @if (s.parentName) {
                                        <span class="parent-name-wrap">
                                          <mat-icon>person_outline</mat-icon>
                                          <span>{{ s.parentName }}</span>
                                        </span>
                                      }
                                      @if (s.parentWhatsAppPhone) {
                                        <span class="parent-phone-pill">
                                          <mat-icon>call</mat-icon>
                                          <span>{{ s.parentWhatsAppPhone }}</span>
                                        </span>
                                      }
                                    </div>
                                  }
                                </div>
                              </div>
                            </td>
                            <!-- Current Grade / Batch -->
                            <td class="col-current">
                              @if (currentScope === 'school') {
                                <div class="grade-badge current-grade">
                                  <span class="grade-name">{{ s.currentClassName }}</span>
                                  @if (s.currentSectionName) {
                                    <span class="grade-sec">{{ formatSectionName(s.currentSectionName) }}</span>
                                  }
                                  <span class="grade-roll">Roll: <strong>{{ s.schoolRollNumber || s.currentRollNumber }}</strong></span>
                                </div>
                              }
                              @if (currentScope === 'coaching') {
                                <div class="grade-badge current-grade coaching-badge">
                                  <span class="grade-name">{{ s.coachingBatchName || 'Batch' }}</span>
                                  <span class="grade-sec">Coaching Cohort</span>
                                  <span class="grade-roll">Roll: <strong>{{ s.coachingRollNumber || s.currentRollNumber }}</strong></span>
                                </div>
                              }
                            </td>
                            <!-- Exam / Assessment Performance -->
                            <td class="col-exam">
                              @if (s.examResultStatus && s.examResultStatus !== 'No Exam Record' && s.examResultStatus !== 'Pending Evaluation' && s.examMaxMarks != null && s.examMaxMarks > 0) {
                                <div class="exam-perf-box">
                                  <div class="exam-top-row">
                                    <span class="exam-score">Marks: <strong>{{ s.examMarksObtained }}</strong> / {{ s.examMaxMarks }}</span>
                                    <span class="exam-pct-badge" [class.pct-pass]="(s.examPercentage || 0) >= passingPercentage" [class.pct-fail]="(s.examPercentage || 0) < passingPercentage">
                                      {{ s.examPercentage }}%
                                    </span>
                                  </div>
                                  <div class="exam-bottom-row">
                                    @if (s.examGrade) {
                                      <span class="grade-chip">Grade: <strong>{{ s.examGrade }}</strong></span>
                                    }
                                    <span class="status-result-badge" [class.badge-passed]="s.examResultStatus === 'Passed' || s.examResultStatus === 'Passed with Grace'" [class.badge-comp]="s.examResultStatus === 'Compartment'" [class.badge-failed]="s.examResultStatus === 'Failed'" [class.badge-absent]="s.examResultStatus === 'Absent'">
                                      <mat-icon class="badge-icon">{{ (s.examResultStatus === 'Passed' || s.examResultStatus === 'Passed with Grace') ? 'check_circle' : (s.examResultStatus === 'Compartment' ? 'warning' : 'cancel') }}</mat-icon>
                                      <span>{{ s.examResultStatus }}</span>
                                    </span>
                                  </div>
                                </div>
                              } @else {
                                <div class="no-exam-box">
                                  <span class="no-exam-chip" [class.pending-chip]="s.examResultStatus === 'Pending Evaluation' || !s.examResultStatus">
                                    <mat-icon>{{ s.examResultStatus === 'No Exam Record' ? 'remove_circle_outline' : 'hourglass_top' }}</mat-icon>
                                    <span>{{ s.examResultStatus || 'Pending Evaluation' }}</span>
                                  </span>
                                </div>
                              }
                            </td>
                            <!-- Metrics -->
                            <td class="col-metrics">
                              <div class="metrics-stack">
                                <div class="metric-item">
                                  <span class="lbl">Attendance:</span>
                                  <span class="val-att" [class.att-low]="s.attendancePercentage < 75">
                                    {{ s.attendancePercentage }}%
                                  </span>
                                </div>
                                <div class="metric-item">
                                  <span class="lbl">Dues:</span>
                                  <span class="val-dues" [class.has-dues]="s.pendingDues > 0">
                                    {{ s.pendingDues > 0 ? ('₹' + (s.pendingDues | number:'1.0-0')) : 'Clear' }}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <!-- Status Decision -->
                            <td class="col-status">
                              @if (s.isSuspended) {
                                <span class="lock-badge suspended-lock">
                                  <mat-icon>pause_circle</mat-icon> Held (Suspended)
                                </span>
                              } @else if (s.alreadyPromotedInSession) {
                                <span class="lock-badge already-lock">
                                  <mat-icon>verified</mat-icon> Promoted ({{ s.previousPromotedTo }})
                                </span>
                              } @else {
                                <select class="custom-select status-select" [(ngModel)]="s.resultStatus" (ngModelChange)="onRowModified(s)" [class.status-promoted]="s.resultStatus === 'Promoted' || s.resultStatus === 'Migrated' || s.resultStatus === 'Graduated'" [class.status-detained]="s.resultStatus === 'Detained'" [class.status-grace]="s.resultStatus === 'Passed with Grace'" [class.status-comp]="s.resultStatus === 'Compartment Hold'">
                                  @if (currentScope === 'school' && !graduateTerminalMode) {
                                    <option value="Promoted">Promoted (Pass)</option>
                                  }
                                  @if (currentScope === 'school' && graduateTerminalMode) {
                                    <option value="Graduated">Graduated (Pass-Out)</option>
                                  }
                                  @if (currentScope === 'coaching') {
                                    <option value="Migrated">Migrated (Roll-over)</option>
                                  }
                                  <option value="Passed with Grace">Passed with Grace</option>
                                  @if (currentScope === 'school' && !graduateTerminalMode) {
                                    <option value="Double Promoted">Double Promoted</option>
                                  }
                                  <option value="Compartment Hold">Compartment Hold</option>
                                  <option value="Detained">{{ currentScope === 'school' ? 'Detained (Repeat)' : 'Retained in Batch' }}</option>
                                </select>
                              }
                            </td>
                            <!-- Target Grade / Batch -->
                            <td class="col-dest">
                              @if (isLockedCandidate(s)) {
                                <div class="grade-badge detained-grade">
                                  <span>Locked (No Move)</span>
                                </div>
                              } @else if (s.resultStatus === 'Graduated') {
                                <div class="grade-badge target-grade">
                                  <span class="grade-name">Graduated / Alumni</span>
                                  <span class="grade-sec">TC &amp; Pass-Out Ready</span>
                                </div>
                              } @else if (s.resultStatus !== 'Detained' && s.resultStatus !== 'Compartment Hold' && currentScope === 'school') {
                                <div class="grade-badge target-grade">
                                  <span class="grade-name">{{ getToClassName() }}</span>
                                  <span class="grade-sec">{{ getToSectionName(s) }}</span>
                                </div>
                              } @else if (s.resultStatus !== 'Detained' && s.resultStatus !== 'Compartment Hold' && currentScope === 'coaching') {
                                <div class="grade-badge target-grade coaching-target">
                                  <span class="grade-name">{{ getToBatchName() }}</span>
                                  <span class="grade-sec">Target Cohort</span>
                                </div>
                              } @else {
                                <div class="grade-badge detained-grade">
                                  <span>Retain in {{ currentScope === 'school' ? s.currentClassName : (s.coachingBatchName || 'Batch') }}</span>
                                </div>
                              }
                            </td>
                            <!-- New Roll -->
                            <td class="col-newroll">
                              <input
                                type="text"
                                class="roll-input"
                                [(ngModel)]="s.newRollNumber"
                                (ngModelChange)="onRowModified(s)"
                                [placeholder]="currentScope === 'school' ? 'Roll No' : 'Batch Roll'"
                                [disabled]="isLockedCandidate(s) || s.resultStatus === 'Detained' || s.resultStatus === 'Compartment Hold' || s.resultStatus === 'Graduated'"
                                [class.input-disabled]="isLockedCandidate(s) || s.resultStatus === 'Detained' || s.resultStatus === 'Compartment Hold' || s.resultStatus === 'Graduated'"
                                />
                            </td>
                          </tr>
                        }
                        @if (filteredCandidates.length === 0) {
                          <tr>
                            <td colspan="8" class="empty-state">
                              <mat-icon>search_off</mat-icon>
                              <p>No matching students found.</p>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <mat-paginator
                    [length]="candidateSummary?.totalCount ?? candidates.length"
                    [pageIndex]="pageIndex"
                    [pageSize]="pageSize"
                    [pageSizeOptions]="pageSizeOptions"
                    (page)="onCandidatePageChange($event)"
                    showFirstLastButtons
                    aria-label="Promotion candidates pagination">
                  </mat-paginator>
                  <!-- Sticky Bottom Action Bar -->
                  <div class="action-dock">
                    <div class="dock-summary">
                      <span class="dock-stat total">Class Total: <strong>{{ candidateSummary?.totalClassCount ?? candidates.length }}</strong></span>
                      <span class="dock-stat selected">Selected: <strong>{{ getSelectedCount() }}</strong></span>
                      <span class="dock-stat promoted">{{ graduateTerminalMode ? 'Graduated' : (currentScope === 'school' ? 'Promoted' : 'Migrated') }}: <strong>{{ getPromotedCount() }}</strong></span>
                      <span class="dock-stat detained">{{ currentScope === 'school' ? 'Detained / Hold' : 'Retained' }}: <strong>{{ getDetainedCount() }}</strong></span>
                    </div>
                    <div class="dock-btns">
                      <button type="button" (click)="resetCandidateSelection()" [disabled]="executing" matButton="filled" class="action-btn dock-reset-btn">Reset Selection</button>
                      <button color="primary" class="execute-btn" (click)="confirmAndExecutePromotion()" [disabled]="getSelectedCount() === 0 || (currentScope === 'school' ? (!toClassId && !graduateTerminalMode) : !toBatchId) || executing" matButton="filled">
                        @if (executing) {
                          <mat-spinner diameter="18" class="inline-spinner"></mat-spinner>
                        }
                        @if (!executing) {
                          <mat-icon>{{ graduateTerminalMode ? 'workspace_premium' : 'rocket_launch' }}</mat-icon>
                        }
                        <span>Execute {{ graduateTerminalMode ? 'Graduation (Pass-Out)' : (currentScope === 'school' ? 'Class Promotion' : 'Batch Migration') }} ({{ getSelectedCount() }})</span>
                      </button>
                    </div>
                  </div>
                </mat-card>
              </div>
            }
    
            <!-- Initial State Card -->
            @if (!candidatesLoaded && !loadingCandidates) {
              <mat-card class="empty-guide-card mat-elevation-z1">
                <div class="guide-content">
                  <mat-icon class="guide-icon">school</mat-icon>
                  <h3>Select Source &amp; Destination Class to Begin</h3>
                  <p>Choose the current grade and target promotion grade above, then click <strong>"Evaluate &amp; Load Students"</strong>.</p>
                </div>
              </mat-card>
            }
          </div>
        </mat-tab>
    
        <!-- TAB 2: PROMOTION AUDIT HISTORY & REVERT -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">history</mat-icon>
            <span>Transition History &amp; Audit Logs</span>
          </ng-template>
    
          <div class="tab-body">
            <mat-card class="history-card mat-elevation-z2">
              <div class="history-filter-bar">
                <div class="hf-left">
                  @if (showDualScopeSwitcher) {
                    <mat-form-field appearance="outline" class="filter-field">
                      <mat-label>Scope</mat-label>
                      <mat-select [(ngModel)]="historyFilterScope" (selectionChange)="loadHistory()">
                        <mat-option [value]="''">All Transitions</mat-option>
                        <mat-option value="School">School Class Promotions</mat-option>
                        <mat-option value="Coaching">Coaching Batch Migrations</mat-option>
                      </mat-select>
                    </mat-form-field>
                  }
    
                  @if (historyFilterScope !== 'Coaching' && showSchoolMode) {
                    <mat-form-field appearance="outline" class="filter-field">
                      <mat-label>Filter by Class</mat-label>
                      <mat-select [(ngModel)]="historyFilterClassId" (selectionChange)="loadHistory()">
                        <mat-option [value]="''">All Classes</mat-option>
                        @for (c of classes; track c) {
                          <mat-option [value]="c.id">{{ c.name }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  }
    
                  @if (showCoachingMode && (historyFilterScope === 'Coaching' || !showSchoolMode)) {
                    <mat-form-field appearance="outline" class="filter-field">
                      <mat-label>Filter by Class</mat-label>
                      <mat-select [(ngModel)]="historyFilterCoachingClassId" (selectionChange)="onHistoryCoachingClassChange()">
                        <mat-option [value]="''">All Classes</mat-option>
                        @for (c of classes; track c) {
                          <mat-option [value]="c.id">{{ c.name }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="filter-field">
                      <mat-label>Filter by Batch</mat-label>
                      <mat-select [(ngModel)]="historyFilterBatchId" (selectionChange)="loadHistory()">
                        <mat-option [value]="''">All Batches</mat-option>
                        @for (b of filteredHistoryBatches; track b) {
                          <mat-option [value]="b.id">{{ b.name }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  }
    
                  <mat-form-field appearance="outline" class="filter-field">
                    <mat-label>Academic Session</mat-label>
                    <input matInput [(ngModel)]="historyFilterYear" (keyup.enter)="loadHistory()" placeholder="e.g. 2026-2027" />
                  </mat-form-field>
    
                  <button color="primary" (click)="loadHistory()" class="refresh-btn" matButton="filled">
                    <mat-icon>refresh</mat-icon>
                    <span>Filter Logs</span>
                  </button>
                </div>
              </div>
    
              <div class="table-responsive">
                <table class="styled-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Student</th>
                      <th>Transition Route</th>
                      <th>Academic Sessions</th>
                      <th>Exam Performance</th>
                      <th>Result Status</th>
                      <th>Promoted By</th>
                      <th class="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (h of historyItems; track h) {
                      <tr>
                        <td>
                          <span class="date-txt">{{ h.promotionDate | date:'dd MMM yyyy, hh:mm a':'Asia/Kolkata' }}</span>
                        </td>
                        <td>
                          <div class="st-hist-cell">
                            <strong>{{ h.studentName }}</strong>
                            <span class="sub">SR: {{ h.admissionNumber }}</span>
                          </div>
                        </td>
                        <td>
                          @if (h.scope === 'Coaching' || h.fromBatchName) {
                            <div class="route-badge">
                              <span class="from batch-route">{{ h.fromBatchName || 'Batch' }} [Roll: {{ h.fromRollNumber || '-' }}]</span>
                              <mat-icon class="arrow">arrow_forward</mat-icon>
                              <span class="to batch-route">{{ h.toBatchName || 'Batch' }} [Roll: {{ h.toRollNumber || '-' }}]</span>
                            </div>
                          }
                          @if (h.scope !== 'Coaching' && !h.fromBatchName) {
                            <div class="route-badge">
                              <span class="from">{{ h.fromClassName }} {{ h.fromSectionName ? '(' + h.fromSectionName + ')' : '' }} [Roll: {{ h.fromRollNumber || '-' }}]</span>
                              <mat-icon class="arrow">arrow_forward</mat-icon>
                              @if (h.resultStatus === 'Graduated') {
                                <span class="to">Graduated / Alumni</span>
                              } @else {
                                <span class="to">{{ h.toClassName }} {{ h.toSectionName ? '(' + h.toSectionName + ')' : '' }} [Roll: {{ h.toRollNumber || '-' }}]</span>
                              }
                            </div>
                          }
                        </td>
                        <td>
                          <span class="year-pill">{{ h.fromAcademicYear }} &rarr; {{ h.toAcademicYear }}</span>
                        </td>
                        <td>
                          @if (h.examPercentage != null) {
                            <div class="exam-hist-badge">
                              <strong>{{ h.examPercentage }}%</strong>
                              @if (h.examGrade) {
                                <span class="sub-grade">({{ h.examGrade }})</span>
                              }
                              @if (h.examTotalMarks) {
                                <span class="sub-marks">{{ h.examTotalMarks }}</span>
                              }
                            </div>
                          }
                          @if (h.examPercentage == null) {
                            <span class="text-muted">-</span>
                          }
                        </td>
                        <td>
                          <span class="status-chip" [class.chip-promoted]="h.resultStatus === 'Promoted' || h.resultStatus === 'Migrated'" [class.chip-detained]="h.resultStatus === 'Detained'">
                            {{ h.resultStatus }}
                          </span>
                        </td>
                        <td>
                          <span class="user-txt">{{ h.promotedBy || 'Admin' }}</span>
                        </td>
                        <td class="text-right">
                          @if (h.scope !== 'Coaching' && (h.resultStatus === 'Promoted' || h.resultStatus === 'Passed with Grace' || h.resultStatus === 'Double Promoted' || h.resultStatus === 'Graduated')) {
                            <button color="primary" (click)="printPromotionCertificate(h)" matTooltip="Print Official Promotion Certificate" mat-icon-button>
                              <mat-icon>workspace_premium</mat-icon>
                            </button>
                          }
                          <button color="warn" (click)="revertSingleHistory(h)" [matTooltip]="h.scope === 'Coaching' ? 'Rollback this batch migration' : 'Rollback this promotion'" mat-icon-button>
                            <mat-icon>undo</mat-icon>
                          </button>
                        </td>
                      </tr>
                    }
    
                    @if (historyItems.length === 0 && !loadingHistory) {
                      <tr>
                        <td colspan="8" class="empty-state">
                          <mat-icon>assignment</mat-icon>
                          <p>No promotion transition records found.</p>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </mat-card>
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .promotion-container {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding: 0 0 40px;
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
      white-space: nowrap;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;

      .header-left {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;

        .header-icon-box {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          background: #2563eb;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 4px 10px rgba(37, 99, 235, 0.28);
          mat-icon { font-size: 28px; width: 28px; height: 28px; }
        }

        .page-title {
          margin: 0;
          font-size: 1.5rem;
          font-weight: 700;
          color: #1e3a8a;
        }
        .page-subtitle {
          margin: 4px 0 0;
          font-size: 0.88rem;
          color: #64748b;
          max-width: 820px;
        }
      }
    }

    .styled-tab-group {
      background: transparent;
      ::ng-deep .mat-mdc-tab-header {
        background: #ffffff;
        border-radius: 12px;
        border: 1px solid #e2e8f0;
        margin-bottom: 16px;
      }
      .tab-icon { margin-right: 8px; font-size: 20px; width: 20px; height: 20px; }
    }

    .tab-body {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Matrix Card */
    .matrix-card {
      border-radius: 14px;
      padding: 20px 24px;
      background: #ffffff;
      border: 1px solid #e2e8f0;

      .matrix-grid {
        display: grid;
        grid-template-columns: 1fr 60px 1fr;
        align-items: center;
        gap: 20px;

        @media (max-width: 900px) {
          grid-template-columns: 1fr;
        }
      }

      .matrix-panel {
        padding: 16px 20px;
        border-radius: 12px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;

        &.source-panel {
          border-left: 4px solid #f59e0b;
        }
        &.target-panel {
          border-left: 4px solid #10b981;
        }

        .panel-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.76rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 12px;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }

          &.source-badge { color: #b45309; }
          &.target-badge { color: #047857; }
        }

        .form-row {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
          gap: 12px;
          &.exam-config-row {
            grid-template-columns: 2fr 1fr;
            margin-top: 10px;
          }
        }
        .panel-field { width: 100%; margin-bottom: -1.2em; }

        .source-hint {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 14px;
          font-size: 0.78rem;
          color: #b45309;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }

        .dest-hint-box {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 14px;
          font-size: 0.78rem;
          color: #047857;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }
      }

      .matrix-arrow-box {
        display: flex;
        align-items: center;
        justify-content: center;
        .arrow-circle {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
          border: 1px solid #bfdbfe;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #2563eb;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.15);
        }
      }

      .matrix-footer {
        display: flex;
        justify-content: flex-end;
        margin-top: 20px;
        padding-top: 14px;
        border-top: 1px solid #f1f5f9;

        .load-candidates-btn {
          height: 44px;
          padding: 0 24px;
          border-radius: 8px;
          font-weight: 600;
          font-size: 0.94rem;
          mat-icon { margin-right: 6px; }
        }
      }
    }

    /* Candidates Workspace */
    .candidates-workspace {
      display: flex;
      flex-direction: column;
      gap: 16px;
      margin-top: 18px;
    }

    /* Toolbar Card */
    .toolbar-card {
      padding: 14px 18px;
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #ffffff;
      border: 1px solid #e2e8f0;

      .tb-top-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
      }

      .tb-left {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;

        .class-scope-chip {
          font-size: 0.78rem;
          font-weight: 600;
          color: #475569;
          background: #f1f5f9;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid #e2e8f0;
        }
      }

      .tb-right {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        .tool-btn {
          height: 38px;
          padding: 0 16px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }

      .promo-filter-deck {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        padding-top: 10px;
        border-top: 1px dashed #e2e8f0;

        .pf-search-field {
          flex: 1 1 280px;
          min-width: 220px;
        }

        .pf-select-field {
          flex: 0 1 220px;
          min-width: 185px;
        }

        .pf-reset-btn {
          height: 40px;
          flex-shrink: 0;
        }
      }
    }

    .grid-loader {
      height: 3px;
      width: 100%;
    }

    .session-stage-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;
      padding: 14px 18px;
      border-radius: 12px;
      background: linear-gradient(135deg, #eff6ff 0%, #f0f9ff 100%);
      border: 1px solid #bfdbfe;

      .stage-left {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        flex: 1 1 360px;
        min-width: 0;

        .stage-icon {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: #2563eb;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          mat-icon { font-size: 20px; width: 20px; height: 20px; }
        }

        .stage-copy {
          display: flex;
          flex-direction: column;
          gap: 3px;
          strong { font-size: 0.9rem; color: #1e3a8a; }
          span { font-size: 0.8rem; color: #334155; line-height: 1.45; }
        }
      }

      .stage-action-btn {
        flex-shrink: 0;
      }
    }

    /* Table Card */
    .table-card {
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
      background: #ffffff;
    }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      transition: opacity 0.15s ease;
      &.is-refreshing {
        opacity: 0.6;
        pointer-events: none;
      }
    }

    .styled-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.86rem;

      thead th {
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        font-size: 0.74rem;
        text-transform: uppercase;
        letter-spacing: 0.45px;
        padding: 12px 10px;
        border-bottom: 2px solid #e2e8f0;
        text-align: left;
        white-space: nowrap;
      }

      tbody tr {
        border-bottom: 1px solid #f1f5f9;
        transition: background 0.15s ease;
        &:hover { background: #f8fafc; }
        &.row-selected { background: #eff6ff; }
        &.row-detained { background: #fffbeb; }
        &.row-exam-failed {
          background: #fef2f2 !important;
          border-left: 4px solid #ef4444;
        }

        td {
          padding: 10px 10px;
          vertical-align: middle;
        }
      }

      .col-chk { width: 42px; text-align: center; }
      .col-student { min-width: 235px; }
      .col-current { min-width: 112px; white-space: nowrap; }
      .col-exam { min-width: 148px; white-space: nowrap; }
      .col-metrics { min-width: 145px; white-space: nowrap; }
      .col-status { min-width: 162px; }
      .col-dest { min-width: 130px; white-space: nowrap; }
      .col-newroll { min-width: 92px; text-align: center; white-space: nowrap; }
    }

    /* Table Elements */
    .student-cell {
      display: flex;
      align-items: center;
      gap: 10px;

      .avatar-box {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: #dbeafe;
        color: #1e40af;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.82rem;
        overflow: hidden;
        flex-shrink: 0;
        img { width: 100%; height: 100%; object-fit: cover; }
      }

      .student-meta {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
        .st-name { font-weight: 700; color: #0f172a; font-size: 0.9rem; line-height: 1.25; }
        .st-sub {
          display: flex;
          align-items: center;
          flex-wrap: nowrap;
          gap: 6px;
          font-size: 0.75rem;
          color: #64748b;
          white-space: nowrap;
          .sr-pill {
            background: #eff6ff;
            border: 1px solid #dbeafe;
            padding: 1px 6px;
            border-radius: 4px;
            color: #1e40af;
          }
          .dot { color: #cbd5e1; }
        }
        .st-parent {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          font-size: 0.74rem;
          color: #475569;
          .parent-name-wrap {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            mat-icon { font-size: 13px; width: 13px; height: 13px; color: #94a3b8; flex-shrink: 0; }
          }
          .parent-phone-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            color: #166534;
            padding: 1px 6px;
            border-radius: 4px;
            font-weight: 600;
            white-space: nowrap;
            mat-icon { font-size: 12px; width: 12px; height: 12px; color: #16a34a; flex-shrink: 0; }
          }
        }
      }
    }

    .grade-badge {
      display: inline-flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 10px;
      border-radius: 6px;
      font-size: 0.8rem;

      &.current-grade {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        .grade-name { font-weight: 700; color: #334155; }
        .grade-sec { color: #64748b; }
        .grade-roll { color: #2563eb; }
      }

      &.target-grade {
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        .grade-name { font-weight: 700; color: #065f46; }
        .grade-sec { color: #047857; }
      }

      &.detained-grade {
        background: #fff1f2;
        border: 1px solid #fecdd3;
        color: #9f1239;
        font-weight: 600;
      }
    }

    .exam-perf-box {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.78rem;

      .exam-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;

        .exam-score {
          color: #334155;
          strong { color: #0f172a; font-weight: 700; }
        }

        .exam-pct-badge {
          padding: 1px 6px;
          border-radius: 4px;
          font-weight: 700;
          font-size: 0.76rem;
          &.pct-pass { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
          &.pct-fail { background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; }
        }
      }

      .exam-bottom-row {
        display: flex;
        align-items: center;
        gap: 6px;

        .grade-chip {
          background: #f1f5f9;
          border: 1px solid #e2e8f0;
          padding: 1px 6px;
          border-radius: 4px;
          color: #475569;
          font-size: 0.72rem;
          strong { color: #1e293b; }
        }

        .status-result-badge {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 1px 6px;
          border-radius: 4px;
          font-weight: 600;
          font-size: 0.72rem;

          .badge-icon {
            font-size: 13px;
            width: 13px;
            height: 13px;
          }

          &.badge-passed {
            background: #f0fdf4;
            color: #166534;
            border: 1px solid #bbf7d0;
          }
          &.badge-failed {
            background: #fef2f2;
            color: #991b1b;
            border: 1px solid #fecaca;
          }
          &.badge-absent {
            background: #fff7ed;
            color: #c2410c;
            border: 1px solid #ffedd5;
          }
        }
      }
    }

    .no-exam-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      background: #f1f5f9;
      color: #475569;
      font-size: 0.74rem;
      font-weight: 600;
      border: 1px solid #cbd5e1;
      mat-icon { font-size: 14px; width: 14px; height: 14px; color: #64748b; }
      &.pending-chip {
        background: #fffbeb;
        color: #92400e;
        border-color: #fde68a;
        mat-icon { color: #d97706; }
      }
    }

    .exam-hist-badge {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 0.8rem;
      strong { color: #1e3a8a; }
      .sub-grade { font-size: 0.74rem; color: #475569; }
      .sub-marks { font-size: 0.72rem; color: #64748b; }
    }

    .metrics-stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.78rem;

      .metric-item {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        .lbl { color: #64748b; }
        .val-att { font-weight: 700; color: #16a34a; &.att-low { color: #dc2626; } }
        .val-dues { font-weight: 600; color: #16a34a; &.has-dues { color: #b91c1c; font-weight: 700; } }
      }
    }

    .status-select {
      padding: 6px 10px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      font-size: 0.85rem;
      font-weight: 600;
      outline: none;
      cursor: pointer;

      &.status-promoted { background: #f0fdf4; color: #166534; border-color: #86efac; }
      &.status-detained { background: #fef2f2; color: #991b1b; border-color: #fca5a5; }
      &.status-grace { background: #eff6ff; color: #1e40af; border-color: #93c5fd; }
      &.status-comp { background: #fffbeb; color: #92400e; border-color: #fcd34d; }
    }

    .lock-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 700;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
      &.suspended-lock { background: #fff1f2; border: 1px solid #fda4af; color: #9f1239; }
      &.already-lock { background: #f0fdf4; border: 1px solid #86efac; color: #166534; }
    }

    .terminal-graduate-box {
      margin-top: 10px;
      padding: 8px 12px;
      border-radius: 8px;
      background: #f5f3ff;
      border: 1px solid #ddd6fe;
      color: #5b21b6;
      font-size: 0.8rem;
    }

    .cap-warn-box {
      margin-top: 10px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: 8px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      font-size: 0.76rem;
      font-weight: 600;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #d97706; }
    }

    .promo-guards-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 4px;
      .guard-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 8px;
        font-size: 0.78rem;
        font-weight: 600;
        mat-icon { font-size: 16px; width: 16px; height: 16px; }
        &.warn-pill { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
        &.info-pill { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; }
        &.hold-pill { background: #fff1f2; border: 1px solid #fda4af; color: #9f1239; }
        &.done-pill { background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; }
      }
    }

    tr.row-locked {
      opacity: 0.76;
      background: #f8fafc !important;
    }

    .badge-comp {
      background: #fffbeb !important;
      color: #92400e !important;
      border: 1px solid #fde68a !important;
    }

    .roll-input {
      width: 64px;
      padding: 6px 6px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      font-size: 0.88rem;
      font-weight: 700;
      text-align: center;
      color: #1e3a8a;
      outline: none;
      &:focus { border-color: #2563eb; }
      &.input-disabled { background: #f1f5f9; color: #94a3b8; }
    }

    /* Sticky Bottom Action Dock */
    .action-dock {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;
      padding: 16px 24px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-top: 1px solid #bfdbfe;

      .dock-summary {
        display: flex;
        gap: 16px;
        flex-wrap: wrap;

        .dock-stat {
          font-size: 0.9rem;
          padding: 4px 10px;
          border-radius: 6px;
          background: #ffffff;
          border: 1px solid #bfdbfe;
          color: #1e3a8a;
          strong { color: #1e40af; }
          &.promoted { border-color: #86efac; color: #166534; strong { color: #15803d; } }
          &.detained { border-color: #fca5a5; color: #991b1b; strong { color: #b91c1c; } }
        }
      }

      .dock-btns {
        display: flex;
        align-items: center;
        gap: 12px;

        .execute-btn {
          height: 44px;
          padding: 0 24px;
          border-radius: 8px;
          font-weight: 700;
          font-size: 0.95rem;
          mat-icon { margin-right: 6px; }
        }
      }
    }

    /* Guide & History Cards */
    .empty-guide-card {
      padding: 48px;
      text-align: center;
      border-radius: 14px;
      background: #ffffff;
      border: 2px dashed #cbd5e1;

      .guide-content {
        max-width: 440px;
        margin: 0 auto;
        .guide-icon { font-size: 54px; width: 54px; height: 54px; color: #94a3b8; margin-bottom: 12px; }
        h3 { margin: 0; font-size: 1.2rem; color: #334155; font-weight: 700; }
        p { margin: 8px 0 0; color: #64748b; font-size: 0.9rem; line-height: 1.5; }
      }
    }

    .history-card {
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
      background: #ffffff;

      .history-filter-bar {
        padding: 16px 20px 4px;
        .hf-left {
          display: flex;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
          .filter-field { width: 220px; margin-bottom: -1.2em; }
          .refresh-btn { height: 42px; }
        }
      }
    }

    /* Dual-Mode Scope Switcher */
    .scope-nav-container {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
      background: #ffffff;
      padding: 10px 16px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;

      .scope-pills {
        display: inline-flex;
        background: #f1f5f9;
        padding: 4px;
        border-radius: 10px;
        gap: 6px;

        .scope-pill-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          border: none;
          background: transparent;
          color: #64748b;
          padding: 8px 18px;
          border-radius: 8px;
          font-weight: 600;
          font-size: 0.88rem;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

          mat-icon { font-size: 20px; width: 20px; height: 20px; }

          &:hover {
            color: #1e3a8a;
            background: rgba(255, 255, 255, 0.6);
          }

          &.active {
            background: #ffffff;
            color: #2563eb;
            box-shadow: 0 2px 8px rgba(37, 99, 235, 0.16);
            font-weight: 700;
          }
        }
      }

      .scope-meta-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.82rem;
        color: #1e40af;
        background: #eff6ff;
        padding: 6px 14px;
        border-radius: 20px;
        border: 1px solid #bfdbfe;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
      }
    }

    .grade-badge.coaching-badge {
      background: #eff6ff !important;
      border-color: #bfdbfe !important;
      .grade-name { color: #1e40af !important; }
      .grade-sec { color: #3b82f6 !important; font-size: 0.72rem !important; }
    }

    .grade-badge.coaching-target {
      background: #f0fdf4 !important;
      border-color: #bbf7d0 !important;
      .grade-name { color: #15803d !important; }
      .grade-sec { color: #22c55e !important; }
    }

    .batch-route {
      color: #2563eb !important;
      font-weight: 700 !important;
    }

    .route-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      .from { font-weight: 600; color: #b45309; }
      .arrow { font-size: 16px; width: 16px; height: 16px; color: #94a3b8; }
      .to { font-weight: 700; color: #047857; }
    }

    .year-pill {
      font-size: 0.8rem;
      font-weight: 600;
      background: #f1f5f9;
      padding: 3px 8px;
      border-radius: 12px;
      color: #334155;
    }

    .status-chip {
      font-size: 0.78rem;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 12px;
      &.chip-promoted { background: #dcfce7; color: #166534; }
      &.chip-detained { background: #fee2e2; color: #991b1b; }
    }

    .inline-spinner { display: inline-block; margin-right: 6px; }
    .empty-state {
      text-align: center;
      padding: 36px !important;
      color: #94a3b8;
      mat-icon { font-size: 36px; width: 36px; height: 36px; }
      p { margin: 6px 0 0; }
    }
  `]
})
export class StudentPromotionComponent implements OnInit {
  // Scope switcher
  currentScope: 'school' | 'coaching' = 'school';

  // School entities
  classes: SchoolClassDto[] = [];
  fromSections: SchoolSectionDto[] = [];
  toSections: SchoolSectionDto[] = [];

  // Coaching entities
  batches: BatchDto[] = [];

  // Matrix selections
  fromClassId: string = '';
  fromSectionId: string = '';
  fromCoachingClassId: string = '';
  fromBatchId: string = '';
  fromAcademicYear: string = '2025-2026';

  toClassId: string = '';
  toSectionId: string = '';
  toCoachingClassId: string = '';
  toBatchId: string = '';
  toAcademicYear: string = '2026-2027';

  // Exam configuration
  availableExams: ClassExamDto[] = [];
  selectedExamId: string = '';
  selectedExamScopeKey: string = 'all';
  preferredExamTypeFromRoute: string = '';
  routeExamType: string = '';
  cameFromExams: boolean = false;
  private routeHasPassingPercentage = false;
  passingPercentage: number = 33;
  graduateTerminalMode: boolean = false;
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly filterForm: FormGroup = this.fb.nonNullable.group({
    search: [''],
    examResultFilter: [''],
    eligibilityFilter: ['']
  });
  public readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly secureRoute = inject(SecureRouteStateService);

  // Server-side Grid State
  pageIndex = 0;
  pageSize = 10;
  readonly pageSizeOptions = [10, 25, 50, 100];
  sortBy: string | null = null;
  sortDir: 'asc' | 'desc' = 'asc';
  candidateSummary: Omit<PromotionCandidatesPagedResultDto, 'items'> | null = null;
  private candidatesLoadSequence = 0;
  private rowOverridesMap = new Map<string, CandidateRow>();

  get showSchoolMode(): boolean {
    return this.authService.hasSchoolModule();
  }

  get showCoachingMode(): boolean {
    return this.authService.hasCoachingModule();
  }

  get showDualScopeSwitcher(): boolean {
    return this.showSchoolMode && this.showCoachingMode;
  }

  // Candidates
  candidates: CandidateRow[] = [];
  candidatesLoaded = false;
  loadingCandidates = false;
  executing = false;

  // History Tab
  historyItems: StudentPromotionHistoryDto[] = [];
  loadingHistory = false;
  historyFilterScope = '';
  historyFilterClassId = '';
  historyFilterCoachingClassId = '';
  historyFilterBatchId = '';
  historyFilterYear = '';

  constructor(
    private schoolService: SchoolService,
    private batchesService: BatchesService,
    private confirmDialog: ConfirmDialogService,
    private route: ActivatedRoute,
    private dialog: MatDialog
  ) {
    let lastBranch: string | null | undefined = undefined;
    effect(() => {
      const b = this.authService.selectedBranchId();
      if (lastBranch === undefined) {
        lastBranch = b;
        return;
      }
      if (lastBranch !== b) {
        lastBranch = b;
        this.candidatesLoaded = false;
        this.loadClasses();
      }
    });
  }

  private deriveNextAcademicSession(session: string): string {
    const m = (session || '').trim().match(/^(\d{4})-(\d{4})$/);
    if (m) {
      const start = parseInt(m[1], 10) + 1;
      return `${start}-${start + 1}`;
    }
    const yr = new Date().getFullYear();
    return `${yr}-${yr + 1}`;
  }

  ngOnInit(): void {
    this.initDefaultAcademicYears();
    this.route.queryParams.subscribe(params => {
      if (params['ctx']) {
        const decoded = this.secureRoute.decode<{
          from?: string;
          fromClassId?: string;
          fromBatchId?: string;
          scope?: 'school' | 'coaching';
          academicYear?: string;
          examType?: string;
          passingPercentage?: number;
        }>(params['ctx']);
        if (!decoded) {
          this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
          return;
        }
        this.cameFromExams = !!(
          decoded.from === 'exams' ||
          decoded.fromClassId ||
          decoded.academicYear ||
          decoded.passingPercentage !== undefined
        );
        if (decoded.examType !== undefined) {
          this.routeExamType = decoded.examType;
          this.preferredExamTypeFromRoute = decoded.examType;
        }
        if (decoded.fromClassId) {
          this.fromClassId = decoded.fromClassId;
        }
        if (decoded.fromBatchId && this.showCoachingMode) {
          this.fromBatchId = decoded.fromBatchId;
          this.currentScope = 'coaching';
        }
        if (decoded.scope) {
          if (decoded.scope === 'coaching' && this.showCoachingMode) {
            this.currentScope = 'coaching';
          } else if (this.showSchoolMode) {
            this.currentScope = 'school';
          }
        }
        if (decoded.academicYear) {
          this.fromAcademicYear = decoded.academicYear;
          this.toAcademicYear = this.deriveNextAcademicSession(this.fromAcademicYear);
        }
        if (decoded.passingPercentage !== undefined && !isNaN(Number(decoded.passingPercentage))) {
          this.routeHasPassingPercentage = true;
          this.passingPercentage = Number(decoded.passingPercentage);
        }
      } else if (
        params['from'] ||
        params['fromClassId'] ||
        params['fromBatchId'] ||
        params['academicYear'] ||
        params['passingPercentage'] !== undefined ||
        params['examType'] !== undefined ||
        params['scope']
      ) {
        this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
      }
      if (!this.showCoachingMode && this.showSchoolMode) {
        this.currentScope = 'school';
      } else if (!this.showSchoolMode && this.showCoachingMode) {
        this.currentScope = 'coaching';
      }
    });

    // Load default passing benchmark from institute exam settings
    this.schoolService.getExamSettings().subscribe({
      next: (settings) => {
        if (!this.routeHasPassingPercentage && settings.passingPercentage) {
          this.passingPercentage = settings.passingPercentage;
        }
      }
    });

    this.filterForm.controls['search'].valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.candidatesLoaded) return;
        this.pageIndex = 0;
        this.loadCandidates();
      });

    this.filterForm.controls['examResultFilter'].valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.candidatesLoaded) return;
        this.pageIndex = 0;
        this.loadCandidates();
      });

    this.filterForm.controls['eligibilityFilter'].valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.candidatesLoaded) return;
        this.pageIndex = 0;
        this.loadCandidates();
      });

    this.loadClasses();
    if (this.showCoachingMode) {
      this.loadBatches();
    }
  }

  goBackToSchoolExams(): void {
    const ctx = this.secureRoute.encode({
      classId: this.fromClassId || undefined,
      academicYear: this.fromAcademicYear || undefined,
      examType: this.routeExamType || undefined,
      tab: 'results'
    });
    this.router.navigate(['/school/exams'], { queryParams: { ctx } });
  }

  goToMarksEntry(): void {
    const ctx = this.secureRoute.encode({
      classId: this.fromClassId || undefined,
      academicYear: this.fromAcademicYear || undefined
    });
    this.router.navigate(['/school/exams'], { queryParams: { ctx } });
  }

  setScope(scope: 'school' | 'coaching'): void {
    if (scope === 'coaching' && !this.showCoachingMode) return;
    if (scope === 'school' && !this.showSchoolMode) return;
    if (this.currentScope === scope) return;
    this.currentScope = scope;
    this.graduateTerminalMode = false;
    this.candidatesLoaded = false;
    this.candidates = [];
    this.selectedExamId = '';
    this.selectedExamScopeKey = 'all';
    if (scope === 'coaching') {
      if (this.fromClassId && this.batches.some(b => (b.classId || '').toLowerCase() === this.fromClassId.toLowerCase())) {
        this.fromCoachingClassId = this.fromClassId;
      }
      this.onFromCoachingClassChange();
    }
    this.loadClassExams();
  }

  initDefaultAcademicYears(): void {
    const now = new Date();
    const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    this.fromAcademicYear = `${startYear}-${startYear + 1}`;
    this.toAcademicYear = `${startYear + 1}-${startYear + 2}`;
  }

  getClassRank(cls: SchoolClassDto | undefined): number {
    if (!cls) return 0;
    const name = (cls.name || '').toLowerCase().trim();
    if (name.includes('play') || name.includes('pg')) return -3;
    if (name.includes('nursery')) return -2;
    if (name.includes('lkg')) return -1;
    if (name.includes('ukg') || name.includes('kg')) return 0;
    if (name.includes('10+2') || name.includes('12')) return 12;
    if (name.includes('10+1') || name.includes('11')) return 11;
    const match = name.match(/(\d+)/);
    if (match) {
      return parseInt(match[1], 10);
    }
    return cls.displayOrder || 0;
  }

  get destinationClasses(): SchoolClassDto[] {
    if (!this.fromClassId) return [];
    const fromCls = this.classes.find(c => c.id === this.fromClassId);
    if (!fromCls) return [];
    const fromRank = this.getClassRank(fromCls);
    return this.classes
      .filter(c => this.getClassRank(c) > fromRank)
      .sort((a, b) => this.getClassRank(a) - this.getClassRank(b));
  }

  get filteredFromBatches(): BatchDto[] {
    if (!this.fromCoachingClassId) {
      return this.batches;
    }
    const target = this.fromCoachingClassId.toLowerCase();
    return this.batches.filter(b => (b.classId || '').toLowerCase() === target);
  }

  get destinationBatches(): BatchDto[] {
    let list = this.batches.filter(b => b.id !== this.fromBatchId);
    if (this.toCoachingClassId) {
      const target = this.toCoachingClassId.toLowerCase();
      list = list.filter(b => (b.classId || '').toLowerCase() === target);
    }
    return list;
  }

  get filteredHistoryBatches(): BatchDto[] {
    if (!this.historyFilterCoachingClassId) {
      return this.batches;
    }
    const target = this.historyFilterCoachingClassId.toLowerCase();
    return this.batches.filter(b => (b.classId || '').toLowerCase() === target);
  }

  loadClasses(): void {
    const branchId = this.authService.selectedBranchId();
    this.schoolService.getClasses(true, undefined, branchId).subscribe({
      next: (res) => {
        this.classes = res.sort((a, b) => this.getClassRank(a) - this.getClassRank(b));
        // Auto-select first class as From and next higher as To if available
        if (this.classes.length > 0) {
          if (!this.fromClassId || !this.classes.some(c => c.id === this.fromClassId)) {
            this.fromClassId = this.classes[0].id;
          }
          this.onFromClassChange(this.fromClassId);
        }
      }
    });
  }

  get uniqueExamTypes(): string[] {
    return Array.from(new Set((this.availableExams || []).map(e => (e.examType || '').trim()).filter(Boolean)));
  }

  get hasUnlockedMarksWarning(): boolean {
    if (this.candidateSummary) return this.candidateSummary.hasUnlockedMarks;
    return this.candidates.some(c => !!c.hasUnlockedMarks);
  }

  get pendingEvaluationCount(): number {
    if (this.candidateSummary) return this.candidateSummary.pendingEvaluationCount;
    return this.candidates.filter(c => c.examResultStatus === 'Pending Evaluation' || c.examResultStatus === 'No Exam Record').length;
  }

  get allSelectablePendingEvaluation(): boolean {
    if (this.candidateSummary) {
      return this.candidateSummary.evaluableCount > 0 &&
        this.candidateSummary.passedCount === 0 &&
        this.candidateSummary.failedCount === 0 &&
        this.candidateSummary.compartmentCount === 0;
    }
    const selectable = this.getSelectableCandidates();
    return selectable.length > 0 && selectable.every(c => !c.examResultStatus || c.examResultStatus === 'Pending Evaluation' || c.examResultStatus === 'No Exam Record');
  }

  get suspendedHoldCount(): number {
    if (this.candidateSummary) return this.candidateSummary.suspendedHoldCount;
    return this.candidates.filter(c => !!c.isSuspended).length;
  }

  get alreadyPromotedCount(): number {
    if (this.candidateSummary) return this.candidateSummary.alreadyPromotedCount;
    return this.candidates.filter(c => !!c.alreadyPromotedInSession).length;
  }

  get targetSectionOccupancyLabel(): string {
    const sec = this.toSections.find(s => s.id === this.toSectionId);
    if (!sec) return '';
    return `${sec.name}: ${sec.studentCount || 0} seated / ${sec.maxCapacity || 45} cap (+${this.getPromotedCount()} incoming)`;
  }

  get isTargetSectionNearCapacity(): boolean {
    const sec = this.toSections.find(s => s.id === this.toSectionId);
    if (!sec) return false;
    const cap = sec.maxCapacity || 45;
    return ((sec.studentCount || 0) + this.getPromotedCount()) > cap;
  }

  onTerminalGraduateToggle(enabled: boolean): void {
    this.graduateTerminalMode = enabled;
    if (!this.candidatesLoaded) return;
    this.candidates.forEach(c => {
      if (this.isLockedCandidate(c)) return;
      if (enabled && (c.resultStatus === 'Promoted' || c.examResultStatus === 'Passed' || c.examResultStatus === 'Passed with Grace')) {
        c.resultStatus = 'Graduated';
      } else if (!enabled && c.resultStatus === 'Graduated') {
        c.resultStatus = 'Promoted';
      }
    });
  }

  loadBatches(): void {
    this.batchesService.getBatches().subscribe({
      next: (res) => {
        this.batches = res || [];
        if (this.currentScope === 'coaching') {
          if (!this.fromCoachingClassId && this.fromClassId && this.batches.some(b => (b.classId || '').toLowerCase() === this.fromClassId.toLowerCase())) {
            this.fromCoachingClassId = this.fromClassId;
          }
          this.onFromCoachingClassChange();
        } else if (this.batches.length > 0 && !this.fromBatchId) {
          this.fromBatchId = this.batches[0].id;
          this.onFromBatchChange(this.fromBatchId);
        }
      }
    });
  }

  onFromClassChange(classId: string): void {
    this.candidatesLoaded = false;
    this.fromSectionId = '';
    this.selectedExamId = '';
    this.selectedExamScopeKey = 'all';
    this.graduateTerminalMode = false;
    this.schoolService.getSections(classId).subscribe({
      next: (sections) => {
        this.fromSections = sections;
      }
    });
    this.loadClassExams();

    // Auto suggest immediate next higher class
    const available = this.destinationClasses;
    if (available.length > 0) {
      this.toClassId = available[0].id;
      this.onToClassChange(this.toClassId);
    } else {
      this.toClassId = '';
      this.toSections = [];
      this.toSectionId = '';
      this.graduateTerminalMode = true;
    }
  }

  onFromCoachingClassChange(): void {
    const available = this.filteredFromBatches;
    if (available.length > 0) {
      if (!available.some(b => b.id === this.fromBatchId)) {
        this.fromBatchId = available[0].id;
      }
      this.onFromBatchChange(this.fromBatchId);
    } else {
      this.fromBatchId = '';
      this.candidates = [];
      this.candidatesLoaded = false;
    }

    // Auto-suggest next higher class for destination batch
    if (this.fromCoachingClassId) {
      const fromCls = this.classes.find(c => c.id === this.fromCoachingClassId);
      if (fromCls) {
        const fromRank = this.getClassRank(fromCls);
        const higher = this.classes.find(c => this.getClassRank(c) > fromRank);
        if (higher) {
          this.toCoachingClassId = higher.id;
          this.onToCoachingClassChange();
        }
      }
    }
  }

  onToCoachingClassChange(): void {
    const dests = this.destinationBatches;
    if (dests.length > 0) {
      if (!dests.some(b => b.id === this.toBatchId)) {
        this.toBatchId = dests[0].id;
      }
    } else {
      this.toBatchId = '';
    }
  }

  onHistoryCoachingClassChange(): void {
    const available = this.filteredHistoryBatches;
    if (available.length > 0) {
      if (!available.some(b => b.id === this.historyFilterBatchId)) {
        this.historyFilterBatchId = '';
      }
    } else {
      this.historyFilterBatchId = '';
    }
    this.loadHistory();
  }

  onFromBatchChange(batchId: string): void {
    this.candidatesLoaded = false;
    this.selectedExamId = '';
    const dests = this.destinationBatches;
    if (dests.length > 0) {
      if (!dests.some(b => b.id === this.toBatchId)) {
        this.toBatchId = dests[0].id;
      }
    } else {
      this.toBatchId = '';
    }
    this.loadClassExams();
  }

  loadClassExams(): void {
    if (this.currentScope === 'school' && !this.fromClassId) {
      this.availableExams = [];
      this.selectedExamId = '';
      return;
    }
    if (this.currentScope === 'coaching' && !this.fromBatchId) {
      this.availableExams = [];
      this.selectedExamId = '';
      return;
    }

    const classId = this.currentScope === 'school' ? this.fromClassId : undefined;
    const batchId = this.currentScope === 'coaching' ? this.fromBatchId : undefined;

    this.schoolService.getClassExams(classId, this.fromAcademicYear, batchId).subscribe({
      next: (exams) => {
        this.availableExams = exams;
        const types = Array.from(new Set(exams.map(e => (e.examType || '').trim()).filter(Boolean)));
        if (this.preferredExamTypeFromRoute && types.some(t => t.toLowerCase() === this.preferredExamTypeFromRoute.toLowerCase())) {
          const matched = types.find(t => t.toLowerCase() === this.preferredExamTypeFromRoute.toLowerCase())!;
          this.selectedExamScopeKey = `term:${matched}`;
          this.preferredExamTypeFromRoute = '';
        } else {
          const annualTerm = types.find(t => t.toLowerCase().includes('annual') || t.toLowerCase().includes('final'));
          this.selectedExamScopeKey = annualTerm ? `term:${annualTerm}` : (types.length === 1 ? `term:${types[0]}` : 'all');
        }
        this.selectedExamId = '';
      },
      error: () => {
        this.availableExams = [];
        this.selectedExamId = '';
        this.selectedExamScopeKey = 'all';
      }
    });
  }

  onFromSectionChange(): void {
    this.candidatesLoaded = false;
    if (this.fromSectionId && this.toSections.length > 0) {
      const fromSec = this.fromSections.find(fs => fs.id === this.fromSectionId);
      const match = fromSec
        ? this.toSections.find(ts => (ts.name || '').trim().toLowerCase() === (fromSec.name || '').trim().toLowerCase())
        : undefined;
      if (match) {
        this.toSectionId = match.id;
      }
    } else if (!this.fromSectionId) {
      this.toSectionId = '';
    }
  }

  onToClassChange(classId: string): void {
    this.toSectionId = '';
    this.schoolService.getSections(classId).subscribe({
      next: (sections) => {
        this.toSections = [...(sections || [])].sort((a, b) =>
          (a.name || '').localeCompare(b.name || '', undefined, { numeric: true })
        );
        if (this.fromSectionId && this.toSections.length > 0) {
          const fromSec = this.fromSections.find(fs => fs.id === this.fromSectionId);
          const match = fromSec
            ? this.toSections.find(ts => (ts.name || '').trim().toLowerCase() === (fromSec.name || '').trim().toLowerCase())
            : undefined;
          this.toSectionId = match ? match.id : this.toSections[0].id;
        } else {
          this.toSectionId = '';
        }
      }
    });
  }

  loadCandidates(resetState = false): void {
    if (this.currentScope === 'school' && !this.fromClassId) return;
    if (this.currentScope === 'coaching' && !this.fromBatchId) return;

    if (resetState) {
      this.pageIndex = 0;
      this.rowOverridesMap.clear();
    }

    const seq = ++this.candidatesLoadSequence;
    this.loadingCandidates = true;
    const fromClassId = this.currentScope === 'school' ? this.fromClassId : undefined;
    const fromBatchId = this.currentScope === 'coaching' ? this.fromBatchId : undefined;
    const scope = this.currentScope === 'school' ? 'School' : 'Coaching';
    const branchId = this.authService.selectedBranchId();

    let examIdParam: string | undefined;
    let examTypeParam: string | undefined;
    if (this.selectedExamScopeKey.startsWith('exam:')) {
      examIdParam = this.selectedExamScopeKey.slice(5);
    } else if (this.selectedExamScopeKey.startsWith('term:')) {
      examTypeParam = this.selectedExamScopeKey.slice(5);
    }

    const rawFilters = this.filterForm.getRawValue();

    this.schoolService.getPromotionCandidates(
      fromClassId,
      this.fromSectionId || undefined,
      this.fromAcademicYear,
      examIdParam,
      this.passingPercentage,
      fromBatchId,
      scope,
      examTypeParam,
      this.toAcademicYear,
      branchId,
      {
        page: this.pageIndex + 1,
        pageSize: this.pageSize,
        search: rawFilters.search?.trim() || null,
        examResultFilter: rawFilters.examResultFilter || null,
        eligibilityFilter: rawFilters.eligibilityFilter || null,
        sortBy: this.sortBy,
        sortDir: this.sortDir
      }
    ).subscribe({
      next: (res) => {
        if (seq !== this.candidatesLoadSequence) return;
        this.loadingCandidates = false;
        const { items, ...summary } = res;
        this.candidateSummary = summary;
        this.pageIndex = Math.max(0, (res.page || 1) - 1);

        let rollCounter = ((this.pageIndex) * this.pageSize) + 1;
        this.candidates = (items || []).map((c) => {
          const isLocked = !!c.isSuspended || !!c.alreadyPromotedInSession;
          const preserved = this.rowOverridesMap.get(c.studentId);
          if (preserved) {
            const row: CandidateRow = {
              ...c,
              selected: isLocked ? false : preserved.selected,
              resultStatus: isLocked ? 'Detained' : preserved.resultStatus,
              newRollNumber: preserved.newRollNumber,
              remarks: preserved.remarks
            };
            this.rowOverridesMap.set(c.studentId, { ...row });
            return row;
          }

          let autoStatus: CandidateRow['resultStatus'] = 'Detained';
          if (!isLocked) {
            if (c.suggestedStatus === 'Promoted') {
              autoStatus = this.currentScope === 'coaching'
                ? 'Migrated'
                : (this.graduateTerminalMode ? 'Graduated' : 'Promoted');
            } else if (c.suggestedStatus === 'Passed with Grace') {
              autoStatus = 'Passed with Grace';
            } else if (c.suggestedStatus === 'Compartment Hold') {
              autoStatus = 'Compartment Hold';
            } else {
              autoStatus = 'Detained';
            }
          }

          const shouldSelectByDefault =
            !isLocked &&
            (autoStatus === 'Promoted' || autoStatus === 'Passed with Grace' || autoStatus === 'Migrated' || autoStatus === 'Graduated');

          const defaultRoll = this.currentScope === 'coaching'
            ? (c.coachingRollNumber || c.currentRollNumber || '')
            : (c.schoolRollNumber || c.currentRollNumber || '');
          const isAdvancing = autoStatus === 'Promoted' || autoStatus === 'Passed with Grace' || autoStatus === 'Migrated';
          const roll = isAdvancing && !isLocked ? (rollCounter++).toString() : defaultRoll;

          const row: CandidateRow = {
            ...c,
            selected: shouldSelectByDefault,
            resultStatus: autoStatus,
            newRollNumber: roll,
            remarks: c.examResultStatus && c.examResultStatus !== 'No Exam Record' && c.examResultStatus !== 'Pending Evaluation'
              ? `Assessment: ${c.examResultStatus} (${c.examPercentage || 0}%, Grade: ${c.examGrade || '-'})`
              : (c.examResultStatus || '')
          };
          if (shouldSelectByDefault) {
            this.rowOverridesMap.set(c.studentId, { ...row });
          }
          return row;
        });
        this.candidatesLoaded = true;
      },
      error: (err) => {
        if (seq !== this.candidatesLoadSequence) return;
        this.loadingCandidates = false;
        this.confirmDialog.alert('Load Failed', err?.error?.message || 'Failed to load candidates.', 'danger');
      }
    });
  }

  onCandidatePageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadCandidates();
  }

  onCandidateSortChange(sort: Sort): void {
    if (!sort.direction) {
      this.sortBy = null;
      this.sortDir = 'asc';
    } else {
      this.sortBy = sort.active;
      this.sortDir = sort.direction;
    }
    this.pageIndex = 0;
    this.loadCandidates();
  }

  get hasActiveGridFilters(): boolean {
    const raw = this.filterForm.getRawValue();
    return !!(raw.search?.trim() || raw.examResultFilter || raw.eligibilityFilter || this.sortBy);
  }

  resetGridFilters(): void {
    this.filterForm.setValue({ search: '', examResultFilter: '', eligibilityFilter: '' }, { emitEvent: false });
    this.sortBy = null;
    this.sortDir = 'asc';
    this.pageIndex = 0;
    if (this.candidatesLoaded) {
      this.loadCandidates();
    }
  }

  onRowModified(row: CandidateRow): void {
    this.rowOverridesMap.set(row.studentId, { ...row });
  }

  resetCandidateSelection(): void {
    this.rowOverridesMap.clear();
    this.candidatesLoaded = false;
    this.candidateSummary = null;
  }

  private getEffectiveSelectedRows(): CandidateRow[] {
    const map = new Map<string, CandidateRow>();
    for (const [id, r] of this.rowOverridesMap.entries()) {
      if (r.selected && !this.isLockedCandidate(r)) {
        map.set(id, r);
      }
    }
    for (const c of this.candidates) {
      if (c.selected && !this.isLockedCandidate(c)) {
        map.set(c.studentId, c);
      } else if (!c.selected) {
        map.delete(c.studentId);
      }
    }
    return Array.from(map.values());
  }

  isLockedCandidate(c: CandidateRow): boolean {
    return !!c.isSuspended || !!c.alreadyPromotedInSession;
  }

  getSelectableCandidates(): CandidateRow[] {
    return this.candidates.filter(c => !this.isLockedCandidate(c));
  }

  get filteredCandidates(): CandidateRow[] {
    return this.candidates;
  }

  // Selection helpers
  isAllSelected(): boolean {
    const selectable = this.getSelectableCandidates();
    return selectable.length > 0 && selectable.every(c => c.selected);
  }

  isPartiallySelected(): boolean {
    const selectable = this.getSelectableCandidates();
    return selectable.some(c => c.selected) && !this.isAllSelected();
  }

  toggleSelectAll(checked: boolean): void {
    this.getSelectableCandidates().forEach(c => {
      c.selected = checked;
      this.rowOverridesMap.set(c.studentId, { ...c });
    });
  }

  getSelectedCount(): number {
    return this.getEffectiveSelectedRows().length;
  }

  getPromotedCount(): number {
    return this.getEffectiveSelectedRows().filter(c => c.resultStatus !== 'Detained' && c.resultStatus !== 'Compartment Hold').length;
  }

  getDetainedCount(): number {
    return this.getEffectiveSelectedRows().filter(c => c.resultStatus === 'Detained' || c.resultStatus === 'Compartment Hold').length;
  }

  // Automation
  autoAssignRollNumbers(mode: 'alphabetical' | 'retain' | 'sequential'): void {
    const startOffset = this.pageIndex * this.pageSize;
    if (mode === 'alphabetical') {
      const sorted = [...this.candidates].sort((a, b) => a.studentName.localeCompare(b.studentName));
      let roll = startOffset + 1;
      sorted.forEach(c => {
        if (!this.isLockedCandidate(c) && c.resultStatus !== 'Detained' && c.resultStatus !== 'Compartment Hold' && c.resultStatus !== 'Graduated') {
          c.newRollNumber = (roll++).toString();
          this.rowOverridesMap.set(c.studentId, { ...c });
        }
      });
    } else if (mode === 'retain') {
      this.candidates.forEach(c => {
        if (!this.isLockedCandidate(c) && c.resultStatus !== 'Detained' && c.resultStatus !== 'Compartment Hold' && c.resultStatus !== 'Graduated') {
          c.newRollNumber = this.currentScope === 'coaching'
            ? (c.coachingRollNumber || c.currentRollNumber || '')
            : (c.schoolRollNumber || c.currentRollNumber || '');
          this.rowOverridesMap.set(c.studentId, { ...c });
        }
      });
    } else if (mode === 'sequential') {
      let roll = startOffset + 1;
      this.candidates.forEach(c => {
        if (!this.isLockedCandidate(c) && c.resultStatus !== 'Detained' && c.resultStatus !== 'Compartment Hold' && c.resultStatus !== 'Graduated') {
          c.newRollNumber = (roll++).toString();
          this.rowOverridesMap.set(c.studentId, { ...c });
        }
      });
    }
  }

  setBulkStatus(status: CandidateRow['resultStatus']): void {
    this.candidates.forEach(c => {
      if (c.selected && !this.isLockedCandidate(c)) {
        c.resultStatus = status;
        if (status === 'Detained' || status === 'Compartment Hold' || status === 'Graduated') {
          c.newRollNumber = this.currentScope === 'coaching'
            ? (c.coachingRollNumber || c.currentRollNumber || '')
            : (c.schoolRollNumber || c.currentRollNumber || '');
        }
        this.rowOverridesMap.set(c.studentId, { ...c });
      }
    });
  }

  getToClassName(): string {
    const cls = this.classes.find(c => c.id === this.toClassId);
    return cls ? cls.name : 'Target Class';
  }

  formatSectionName(sec?: string | null): string {
    if (!sec) return '';
    const trimmed = sec.trim();
    return /^sec(tion)?\b/i.test(trimmed) ? trimmed : `Sec ${trimmed}`;
  }

  getToSectionName(s?: CandidateRow): string {
    if (!this.toSectionId) {
      if (s?.currentSectionName) {
        return `${this.formatSectionName(s.currentSectionName)} (Auto)`;
      }
      return 'Auto-Match Section';
    }
    const sec = this.toSections.find(x => x.id === this.toSectionId);
    return sec ? this.formatSectionName(sec.name) : '';
  }

  getToBatchName(): string {
    const b = this.batches.find(x => x.id === this.toBatchId);
    return b ? b.name : 'Target Batch';
  }

  getInitials(name: string): string {
    if (!name) return 'S';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  }

  // Execution
  confirmAndExecutePromotion(): void {
    const selected = this.getEffectiveSelectedRows();
    if (selected.length === 0) {
      this.confirmDialog.alert('No Selection', 'Please select at least one student for promotion / migration.', 'warning');
      return;
    }

    if (this.currentScope === 'coaching') {
      const fromBatch = this.batches.find(b => b.id === this.fromBatchId);
      const toBatch = this.batches.find(b => b.id === this.toBatchId);

      if (!fromBatch || !toBatch) {
        this.confirmDialog.alert('Selection Error', 'Please select both Source Batch and a Destination Batch.', 'warning');
        return;
      }

      if (fromBatch.id === toBatch.id) {
        this.confirmDialog.alert('Invalid Target', 'Destination batch cannot be the same as the source batch.', 'danger');
        return;
      }

      const promotedCnt = this.getPromotedCount();
      const detainedCnt = this.getDetainedCount();

      this.confirmDialog.confirm(
        'Confirm Coaching Batch Migration',
        `Are you sure you want to execute batch migration from "${fromBatch.name}" to "${toBatch.name}"?\n\n` +
        `• Total Selected: ${selected.length} students\n` +
        `• Migrated to ${toBatch.name}: ${promotedCnt} students\n` +
        `• Retained in ${fromBatch.name}: ${detainedCnt} students\n` +
        `• Target Academic Session: ${this.toAcademicYear}\n\n` +
        `This will update the students' coaching batch allocations while archiving full transition history.`,
        'Confirm & Migrate Now',
        'Cancel',
        'info'
      ).subscribe((confirmed) => {
        if (!confirmed) return;

        this.executing = true;
        const payload: ExecutePromotionRequestDto = {
          scope: 'Coaching',
          fromBatchId: this.fromBatchId,
          toBatchId: this.toBatchId,
          fromAcademicYear: this.fromAcademicYear,
          toAcademicYear: this.toAcademicYear,
          promotions: selected.map(c => ({
            studentId: c.studentId,
            resultStatus: c.resultStatus,
            newRollNumber: c.newRollNumber,
            remarks: c.remarks || undefined,
            examPercentage: c.examPercentage,
            examTotalMarks: c.examMarksObtained !== undefined && c.examMaxMarks ? `${c.examMarksObtained}/${c.examMaxMarks}` : undefined,
            examGrade: c.examGrade,
            examResultStatus: c.examResultStatus
          }))
        };

        this.schoolService.executePromotion(payload).subscribe({
          next: (res) => {
            this.executing = false;
            this.confirmDialog.alert('Batch Migration Completed! 🎉', res.message, 'success');
            this.loadCandidates(true);
          },
          error: (err) => {
            this.executing = false;
            this.confirmDialog.alert('Migration Failed', err?.error?.message || 'Failed to execute batch migration.', 'danger');
          }
        });
      });
      return;
    }

    // Standard School Class Promotion & Terminal Graduation
    const fromCls = this.classes.find(c => c.id === this.fromClassId);
    const toCls = this.classes.find(c => c.id === this.toClassId);

    if (!fromCls || (!this.graduateTerminalMode && !toCls)) {
      this.confirmDialog.alert('Selection Error', 'Please select both Source Class and a valid higher Destination Class (or enable Terminal Pass-Out Mode).', 'warning');
      return;
    }

    if (!this.graduateTerminalMode && toCls && this.getClassRank(toCls) <= this.getClassRank(fromCls)) {
      this.confirmDialog.alert(
        'Invalid Promotion Target',
        `Destination class "${toCls.name}" must be a higher grade than source class "${fromCls.name}". Promoting to the same or a lower class is strictly not permitted.`,
        'danger'
      );
      return;
    }

    const fromClsName = fromCls.name;
    const toClsName = this.graduateTerminalMode ? 'Graduated / Alumni' : (toCls?.name || 'Next Class');
    const promotedCnt = this.getPromotedCount();
    const detainedCnt = this.getDetainedCount();
    const duesCount = selected.filter(c => !this.isLockedCandidate(c) && (c.pendingDues || 0) > 0).length;
    const duesTotal = selected.filter(c => !this.isLockedCandidate(c)).reduce((acc, c) => acc + Math.max(0, Number(c.pendingDues || 0)), 0);
    const duesNotice = duesCount > 0
      ? `\n• Fee Carry-Forward Notice: ${duesCount} student(s) have ₹${duesTotal.toFixed(0)} unpaid dues — arrears stay active in Student Ledger.`
      : '';

    this.confirmDialog.confirm(
      this.graduateTerminalMode ? 'Confirm Terminal Class Graduation' : 'Confirm Class Promotion',
      `Are you sure you want to execute ${this.graduateTerminalMode ? 'graduation pass-out' : 'class promotion'} from "${fromClsName}" to "${toClsName}"?\n\n` +
      `• Total Selected: ${selected.length} students\n` +
      `• ${this.graduateTerminalMode ? 'Graduated (TC Ready)' : 'Promoted to ' + toClsName}: ${promotedCnt} students\n` +
      `• Detained / Compartment Hold (Retained in ${fromClsName}): ${detainedCnt} students\n` +
      `• Target Academic Session: ${this.toAcademicYear}${duesNotice}\n\n` +
      `This archives full transition history cleanly.`,
      this.graduateTerminalMode ? 'Confirm Graduation' : 'Confirm & Promote Now',
      'Cancel',
      duesCount > 0 ? 'warning' : 'info'
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.executing = true;
      const payload: ExecutePromotionRequestDto = {
        scope: 'School',
        fromClassId: this.fromClassId,
        fromSectionId: this.fromSectionId || undefined,
        fromAcademicYear: this.fromAcademicYear,
        toClassId: this.graduateTerminalMode ? undefined : this.toClassId,
        toSectionId: this.graduateTerminalMode ? undefined : (this.toSectionId || undefined),
        toAcademicYear: this.toAcademicYear,
        graduateMode: this.graduateTerminalMode,
        promotions: selected.filter(c => !this.isLockedCandidate(c)).map(c => ({
          studentId: c.studentId,
          resultStatus: c.resultStatus,
          newRollNumber: c.newRollNumber,
          remarks: c.remarks || undefined,
          examPercentage: c.examPercentage,
          examTotalMarks: c.examMarksObtained !== undefined && c.examMaxMarks ? `${c.examMarksObtained}/${c.examMaxMarks}` : undefined,
          examGrade: c.examGrade,
          examResultStatus: c.examResultStatus
        }))
      };

      this.schoolService.executePromotion(payload).subscribe({
        next: (res) => {
          this.executing = false;
          this.confirmDialog.alert('Transition Completed! 🎉', res.message, 'success');
          this.loadCandidates(true);
        },
        error: (err) => {
          this.executing = false;
          this.confirmDialog.alert('Transition Failed', err?.error?.message || 'Failed to execute promotion.', 'danger');
        }
      });
    });
  }

  // History Tab
  onTabChange(tabIndex: number): void {
    if (tabIndex === 1 && this.historyItems.length === 0) {
      this.loadHistory();
    }
  }

  loadHistory(): void {
    this.loadingHistory = true;
    this.schoolService.getPromotionHistory(
      this.historyFilterClassId || undefined,
      this.historyFilterYear || undefined,
      1,
      20,
      this.historyFilterBatchId || undefined,
      this.historyFilterScope || undefined
    ).subscribe({
      next: (res) => {
        this.loadingHistory = false;
        this.historyItems = res.items;
      },
      error: () => {
        this.loadingHistory = false;
      }
    });
  }

  revertSingleHistory(h: StudentPromotionHistoryDto): void {
    const fromName = h.scope === 'Coaching' ? (h.fromBatchName || 'Batch') : h.fromClassName;
    const actionName = h.scope === 'Coaching' ? 'Batch Migration' : 'Promotion';

    this.confirmDialog.danger(
      `Rollback ${actionName}`,
      `Are you sure you want to rollback ${actionName.toLowerCase()} for "${h.studentName}" back to "${fromName}"?`
    ).subscribe((confirmed) => {
      if (!confirmed) return;

      this.schoolService.revertPromotion([h.id]).subscribe({
        next: (res) => {
          this.confirmDialog.alert('Rollback Success', res.message, 'success');
          this.loadHistory();
        },
        error: (err) => {
          this.confirmDialog.alert('Rollback Failed', err?.error?.message || 'Failed to revert record.', 'danger');
        }
      });
    });
  }

  printPromotionCertificate(h: StudentPromotionHistoryDto): void {
    const mockStudent: ConsolidatedStudentResultDto = {
      studentId: h.studentId,
      studentName: h.studentName,
      rollNumber: h.fromRollNumber || 'N/A',
      admissionNumber: h.admissionNumber,
      subjectMarks: {},
      totalObtained: 0,
      totalMax: 0,
      overallPercentage: h.examPercentage || 0,
      grade: h.examGrade || 'Passed',
      resultStatus: h.resultStatus,
      rank: 1,
      failedSubjectCount: 0,
      promotionVerdict: `Promoted from ${h.fromClassName} to ${h.toClassName}`,
      attendancePercentage: 100,
      presentDays: 212,
      totalAttendanceDays: 220,
      sectionName: h.fromSectionName,
      subjectDetails: []
    };

    this.dialog.open(SchoolReportCardDialogComponent, {
      width: '92vw',
      maxWidth: '920px',
      maxHeight: '94vh',
      data: {
        mode: 'certificate',
        className: h.fromClassName,
        academicYear: h.fromAcademicYear,
        examType: 'Annual Examination',
        student: mockStudent,
        subjects: []
      }
    });
  }
}
