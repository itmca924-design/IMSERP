import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup, FormControl } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import {
  SchoolService,
  StudentMyExamsDto,
  StudentMyExamItemDto,
  ConsolidatedStudentResultDto,
  SchoolExamDto
} from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SchoolReportCardDialogComponent } from './school-report-card-dialog.component';

@Component({
  selector: 'app-my-exams',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTabsModule,
    MatTableModule,
    MatTooltipModule,
    MatChipsModule,
    MatDialogModule,
    MatSelectModule,
    MatFormFieldModule
  ],
  template: `
    <div class="my-exams-page">
      <!-- Standardized Dialog/Page Top Header (Strict IMSERP UI Rule: Light blue gradient header) -->
      <div class="page-top-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>{{ isCoachingOnly ? 'groups' : 'event_available' }}</mat-icon>
          </div>
          <div class="header-text-group">
            <h2 class="main-title">
              {{ isCoachingOnly ? 'My Coaching Tests, Schedule & Results' : (isDualStudent ? 'My Exams, Tests & Results' : 'My Exams, Datesheet & Results') }}
            </h2>
            <p class="subtitle">
              Comprehensive {{ isCoachingOnly ? 'test schedules, batch timetables, and performance scorecards' : 'exam datesheet, subject timetables, marksheet, and admit card' }} for
              <strong>{{ myData?.student?.studentName || 'Student' }}</strong>.
            </p>
          </div>
        </div>
    
        <div class="header-action-buttons">
          <button
            class="datesheet-slip-btn"
            (click)="printDatesheet()"
            matTooltip="Print or download exam datesheet timetable as PDF" matButton="filled">
            <mat-icon>print</mat-icon>
            <span>Print Datesheet</span>
          </button>
    
          <button
            class="admit-card-btn"
            (click)="openAdmitCardDialog()"
            matTooltip="View and print candidate admit card / hall ticket" matButton="filled">
            <mat-icon>badge</mat-icon>
            <span>Admit Card (प्रवेश पत्र)</span>
          </button>
    
          <button
            class="report-card-btn"
            (click)="openReportCardDialog()"
            matTooltip="View full formal marksheet / report card" matButton="filled">
            <mat-icon>assessment</mat-icon>
            <span>{{ isCoachingOnly ? 'View Scorecard (अंक-तालिका)' : 'View Marksheet (अंक-तालिका)' }}</span>
          </button>
        </div>
      </div>
    
      @if (myData && !loading) {
        <div class="page-content-wrap">
          <!-- Student Information Card & Academic Performance Metrics Row -->
          <mat-card class="student-kpi-card mat-elevation-z1">
            <div class="card-inner-grid">
              <!-- Student Meta Details -->
              <div class="student-profile-summary">
                <div class="student-avatar-box" [ngClass]="{'coaching-avatar': isCoachingOnly, 'dual-avatar': isDualStudent}">
                  <mat-icon>{{ isCoachingOnly ? 'groups' : 'school' }}</mat-icon>
                </div>
                <div class="student-details">
                  <div class="st-name-row">
                    <h3 class="st-name">{{ myData.student.studentName }}</h3>
                    <span class="st-status-chip" [style.background]="myData.student.isSuspended ? '#fee2e2' : null" [style.color]="myData.student.isSuspended ? '#b91c1c' : null">
                      {{ myData.student.isSuspended ? 'Suspended (Hold)' : 'Enrolled' }}
                    </span>
                    <!-- Dynamic Stream Pills -->
                    @if (isDualStudent) {
                      <span class="st-stream-chip dual">
                        <mat-icon>verified</mat-icon> School + Coaching
                      </span>
                    }
                    @if (isCoachingOnly) {
                      <span class="st-stream-chip coaching">
                        <mat-icon>groups</mat-icon> Coaching Student
                      </span>
                    }
                    @if (isSchoolOnly) {
                      <span class="st-stream-chip school">
                        <mat-icon>domain</mat-icon> School Student
                      </span>
                    }
                  </div>
                  <div class="st-tags-row">
                    <!-- Roll numbers according to stream -->
                    @if (isDualStudent) {
                      <span class="st-tag">School Roll: <strong>{{ myData.student.schoolRollNumber || myData.student.rollNumber || 'N/A' }}</strong></span>
                      <span class="dot">•</span>
                      @if (myData.student.coachingRollNumber) {
                        <span class="st-tag">Coaching Roll: <strong>{{ myData.student.coachingRollNumber }}</strong></span>
                      }
                      @if (myData.student.coachingRollNumber) {
                        <span class="dot">•</span>
                      }
                    }
                    @if (isCoachingOnly) {
                      <span class="st-tag">Coaching Roll: <strong>{{ myData.student.coachingRollNumber || myData.student.rollNumber || 'N/A' }}</strong></span>
                      <span class="dot">•</span>
                    }
                    @if (isSchoolOnly) {
                      <span class="st-tag">Roll: <strong>{{ myData.student.schoolRollNumber || myData.student.rollNumber || 'N/A' }}</strong></span>
                      <span class="dot">•</span>
                    }
                    <!-- Class and Section -->
                    @if (!isCoachingOnly || myData.student.className) {
                      <span class="st-tag">
                        Class: <strong>{{ myData.student.className }}</strong>
                        @if (myData.student.sectionName) {
                          <span> - {{ myData.student.sectionName }}</span>
                        }
                      </span>
                    }
                    <!-- Batch details -->
                    @if (myData.student.batchName) {
                      <span class="dot">•</span>
                    }
                    @if (myData.student.batchName) {
                      <span class="st-tag batch-tag">
                        Batch: <strong>{{ myData.student.batchName }}</strong>
                        @if (myData.student.batchSubject) {
                          <span> ({{ myData.student.batchSubject }})</span>
                        }
                      </span>
                    }
                    @if (myData.student.branchName) {
                      <span class="dot">•</span>
                    }
                    @if (myData.student.branchName) {
                      <span class="st-tag branch">🏛️ {{ myData.student.branchName }}</span>
                    }
                  </div>
                  @if (myData.student.parentName || myData.student.parentWhatsAppPhone) {
                    <div class="parent-contact-row">
                      <mat-icon class="contact-icon">family_restroom</mat-icon>
                      <span>Parent / Guardian: <strong>{{ myData.student.parentName || 'Guardian' }}</strong></span>
                      @if (myData.student.parentWhatsAppPhone) {
                        <span class="wa-num">(WA: {{ myData.student.parentWhatsAppPhone }})</span>
                      }
                    </div>
                  }
                </div>
              </div>
              <!-- 4 Academic Performance Metrics -->
              <div class="financial-kpis-grid">
                <div class="kpi-box total">
                  <span class="kpi-label">{{ isCoachingOnly ? 'Total Tests' : 'Total Exams' }}</span>
                  <strong class="kpi-value">{{ myData.summary.totalExams }}</strong>
                  <span class="kpi-sub">In selected session</span>
                </div>
                <div class="kpi-box upcoming">
                  <span class="kpi-label">Upcoming {{ isCoachingOnly ? 'Tests' : 'Exams' }}</span>
                  <strong class="kpi-value text-primary">{{ myData.summary.upcomingExams }}</strong>
                  <span class="kpi-sub text-primary">Pending to be conducted</span>
                </div>
                <div class="kpi-box evaluated">
                  <span class="kpi-label">Evaluated / Result</span>
                  <strong class="kpi-value text-info">{{ myData.summary.evaluatedExams }}</strong>
                  <span class="kpi-sub text-info">Papers marked</span>
                </div>
                <div class="kpi-box balance" [class.has-due]="myData.summary.failedExamsCount > 0">
                  <span class="kpi-label">Overall Score &amp; Grade</span>
                  <strong class="kpi-value" [class.text-danger]="myData.summary.failedExamsCount > 0" [class.text-success]="myData.summary.failedExamsCount === 0 && myData.summary.evaluatedExams > 0">
                    {{ myData.summary.evaluatedExams > 0 ? (myData.summary.overallPercentage + '% (' + myData.summary.overallGrade + ')') : 'Awaiting Results' }}
                  </strong>
                  @if (myData.summary.evaluatedExams > 0 && myData.summary.failedExamsCount === 0) {
                    <span class="kpi-sub text-success">Passed 🎉</span>
                  }
                  @if (myData.summary.failedExamsCount > 0) {
                    <span class="kpi-sub text-danger">Need improvement in {{ myData.summary.failedExamsCount }} paper(s)</span>
                  }
                  @if (myData.summary.evaluatedExams === 0) {
                    <span class="kpi-sub">Datesheet active</span>
                  }
                </div>
              </div>
            </div>
          </mat-card>
          <!-- Filters Bar: Stream, Session & Exam Type Selection -->
          <mat-card class="filters-card mat-elevation-z1">
            <div class="filters-wrap">
              <!-- Category Toggle: All, School Exams, Coaching Tests (When hybrid or mixed) -->
              @if (showCategoryFilter) {
                <div class="category-toggle-group">
                  <button
                    type="button"
                    class="cat-pill-btn"
                    [class.active]="selectedCategory === 'all'"
                    (click)="setCategory('all')" matButton="filled">
                    <mat-icon>dashboard</mat-icon>
                    <span>All Papers</span>
                  </button>
                  <button
                    type="button"
                    class="cat-pill-btn"
                    [class.active]="selectedCategory === 'school'"
                    (click)="setCategory('school')" matButton="filled">
                    <mat-icon>domain</mat-icon>
                    <span>School Exams</span>
                  </button>
                  <button
                    type="button"
                    class="cat-pill-btn"
                    [class.active]="selectedCategory === 'coaching'"
                    (click)="setCategory('coaching')" matButton="filled">
                    <mat-icon>groups</mat-icon>
                    <span>Coaching Tests</span>
                  </button>
                </div>
              }
              <div class="filter-item">
                <mat-form-field appearance="outline" class="dense-field" [formGroup]="filterForm">
                  <mat-label>Academic Session</mat-label>
                  <mat-select formControlName="session" (selectionChange)="onFilterChanged()">
                    @for (s of myData.availableSessions; track s) {
                      <mat-option [value]="s">{{ s }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
              <div class="filter-item">
                <mat-form-field appearance="outline" class="dense-field" [formGroup]="filterForm">
                  <mat-label>Exam Type</mat-label>
                  <mat-select formControlName="examType" (selectionChange)="onFilterChanged()">
                    <mat-option value="All">All Exam Types</mat-option>
                    @for (t of myData.availableExamTypes; track t) {
                      <mat-option [value]="t">{{ t }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
              <div class="filter-item search-box">
                <span class="filter-count-chip">
                  <mat-icon>playlist_add_check</mat-icon>
                  <span>Showing {{ filteredExams.length }} of {{ myData.exams.length }} papers</span>
                </span>
              </div>
            </div>
          </mat-card>
          <!-- Exam Tabs: 1. Datesheet & Timetable, 2. Results & Marksheet, 3. Admit Card Hall Ticket -->
          <mat-card class="statement-card mat-elevation-z1">
            <mat-tab-group class="statement-tabs" animationDuration="0ms">
              <!-- Tab 1: Datesheet & Exam Timetable -->
              <mat-tab>
                <ng-template mat-tab-label>
                  <mat-icon class="tab-label-icon">calendar_month</mat-icon>
                  <span>Exam Datesheet &amp; Schedule ({{ myData.exams.length }})</span>
                </ng-template>
                <div class="tab-body-wrap">
                  <div class="datesheet-intro-banner">
                    <div class="banner-badge">
                      <mat-icon>notification_important</mat-icon>
                    </div>
                    <div class="banner-content">
                      <h4>Official Examination Timetable &amp; Schedule</h4>
                      <p>All exams are scheduled according to Indian Standard Time (IST). Please arrive at the examination hall at least 15 minutes before paper commencement with your official Admit Card.</p>
                    </div>
                    <button color="primary" class="datesheet-action-btn" (click)="printDatesheet()" matButton="filled">
                      <mat-icon>print</mat-icon>
                      <span>Print Datesheet</span>
                    </button>
                  </div>
                  @if (filteredExams.length > 0) {
                    <div class="table-responsive">
                      <table class="passbook-table datesheet-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Subject</th>
                            <th>Exam Title / Paper</th>
                            <th>Exam Date &amp; Day (IST)</th>
                            <th>Max Marks</th>
                            <th>Pass Marks</th>
                            <th>Status</th>
                            <th>Days Status</th>
                            <th>Invigilator / Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (ex of filteredExams; track ex; let i = $index) {
                            <tr [class.today-row]="ex.daysRemaining === 0" [class.past-row]="ex.daysRemaining < 0">
                              <td class="bold-num">{{ i + 1 }}</td>
                              <td>
                                <div class="subject-box">
                                  <div class="sub-name-row">
                                    <span class="sub-name">{{ ex.subject }}</span>
                                    <span class="cat-badge-pill" [ngClass]="ex.category?.toLowerCase() === 'coaching' ? 'coaching' : 'school'">
                                      {{ ex.category === 'Coaching' ? '🎯 Coaching' : '🏛️ School' }}
                                    </span>
                                  </div>
                                  <div class="sub-meta-tags">
                                    <small class="exam-type-tag">{{ ex.examType }}</small>
                                    @if (ex.batchName) {
                                      <small class="batch-name-tag">• Batch: {{ ex.batchName }}</small>
                                    }
                                  </div>
                                </div>
                              </td>
                              <td>
                                <div class="title-cell">
                                  <strong>{{ ex.title }}</strong>
                                </div>
                              </td>
                              <td>
                                <div class="date-cell">
                                  <span class="d-date">{{ ex.testDate | date:'dd MMM yyyy':'Asia/Kolkata' }}</span>
                                  <small class="d-day">{{ ex.testDate | date:'EEEE':'Asia/Kolkata' }}</small>
                                </div>
                              </td>
                              <td class="num-cell"><strong>{{ ex.maxMarks }}</strong></td>
                              <td class="num-cell">{{ ex.passingMarks }}</td>
                              <td>
                                <span class="status-badge" [ngClass]="getExamStatusClass(ex)">
                                  {{ getExamStatusLabel(ex) }}
                                </span>
                              </td>
                              <td>
                                <span class="countdown-chip" [ngClass]="getCountdownClass(ex)">
                                  {{ getCountdownLabel(ex) }}
                                </span>
                              </td>
                              <td>
                                <span class="remarks-text">{{ ex.remarks || ex.evaluatorTeacherName || 'Standard Syllabus' }}</span>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                  @if (filteredExams.length === 0) {
                    <div class="empty-state-card">
                      <mat-icon class="large-icon">event_busy</mat-icon>
                      <h3>No Exams Found</h3>
                      <p>No exams match the selected session or exam type filter.</p>
                    </div>
                  }
                </div>
              </mat-tab>
              <!-- Tab 2: Marksheet & Results -->
              <mat-tab>
                <ng-template mat-tab-label>
                  <mat-icon class="tab-label-icon">assessment</mat-icon>
                  <span>Marksheet &amp; Results</span>
                </ng-template>
                <div class="tab-body-wrap">
                  @if (myData.student.isSuspended) {
                    <div class="admit-hold-gate-card" style="margin-bottom: 16px;">
                      <mat-icon class="hold-gate-icon">pause_circle</mat-icon>
                      <h3>Marksheet &amp; Results On Hold (Temporary Suspension)</h3>
                      <p>
                        Your enrollment is currently under temporary suspension ({{ myData.student.suspensionReason || 'Administrative / Fee Hold' }}).
                        Examination results, rank cards, and formal marksheet printing are withheld until status is resumed by the school office.
                      </p>
                    </div>
                  }
                  @if (!myData.student.isSuspended) {
                  <div class="results-header-bar">
                    <div class="res-summary-box">
                      <span class="res-label">Overall Result Status:</span>
                      <strong class="res-badge" [ngClass]="myData.summary.resultStatus.toLowerCase()">
                        {{ myData.summary.resultStatus }}
                      </strong>
                      <span class="res-divider">•</span>
                      <span class="res-label">Total Marks:</span>
                      <strong class="res-val">{{ myData.summary.totalMarksObtained }} / {{ myData.summary.totalMaxMarks }}</strong>
                      <span class="res-divider">•</span>
                      <span class="res-label">Percentage:</span>
                      <strong class="res-val">{{ myData.summary.overallPercentage }}%</strong>
                      <span class="res-divider">•</span>
                      <span class="res-label">Grade:</span>
                      <strong class="grade-chip">{{ myData.summary.overallGrade }}</strong>
                    </div>
                    <button color="primary" class="print-result-btn" (click)="openReportCardDialog()" matButton="filled">
                      <mat-icon>print</mat-icon>
                      <span>Print Formal Marksheet</span>
                    </button>
                  </div>
                  @if (filteredExams.length > 0) {
                    <div class="table-responsive">
                      <table class="passbook-table marks-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Subject</th>
                            <th>Exam Type</th>
                            <th>Date (IST)</th>
                            <th>Max Marks</th>
                            <th>Pass Marks</th>
                            <th>Marks Obtained</th>
                            <th>Percentage</th>
                            <th>Grade</th>
                            <th>Result</th>
                            <th>Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (ex of filteredExams; track ex; let i = $index) {
                            <tr>
                              <td class="bold-num">{{ i + 1 }}</td>
                              <td>
                                <div class="sub-name-row">
                                  <strong class="sub-name">{{ ex.subject }}</strong>
                                  <span class="cat-badge-pill" [ngClass]="ex.category?.toLowerCase() === 'coaching' ? 'coaching' : 'school'">
                                    {{ ex.category === 'Coaching' ? 'Coaching' : 'School' }}
                                  </span>
                                </div>
                                @if (ex.batchName) {
                                  <small class="batch-name-tag">Batch: {{ ex.batchName }}</small>
                                }
                              </td>
                              <td>{{ ex.examType }}</td>
                              <td>
                                <span>{{ ex.testDate | date:'dd MMM yyyy':'Asia/Kolkata' }}</span>
                              </td>
                              <td class="num-cell">{{ ex.maxMarks }}</td>
                              <td class="num-cell">{{ ex.passingMarks }}</td>
                              <td class="num-cell marks-cell">
                                @if (ex.marksObtained !== null && !ex.isAbsent) {
                                  <strong [class.text-danger]="ex.isPassed === false" [class.text-success]="ex.isPassed === true">
                                    {{ ex.marksObtained }}
                                  </strong>
                                }
                                @if (ex.isAbsent) {
                                  <span class="text-danger bold">ABSENT</span>
                                }
                                @if (ex.marksObtained === null && !ex.isAbsent) {
                                  <span class="text-muted italic">Under Evaluation</span>
                                }
                              </td>
                              <td class="num-cell">
                                @if (ex.percentage !== null) {
                                  <span>{{ ex.percentage }}%</span>
                                }
                                @if (ex.percentage === null) {
                                  <span class="text-muted">-</span>
                                }
                              </td>
                              <td>
                                @if (ex.grade) {
                                  <span class="grade-pill"
                                    [class.grade-a-plus]="ex.grade === 'A+'"
                                    [class.grade-a]="ex.grade === 'A'"
                                    [class.grade-b-plus]="ex.grade === 'B+'"
                                    [class.grade-b]="ex.grade === 'B'"
                                    [class.grade-c]="ex.grade === 'C'"
                                    [class.grade-d]="ex.grade === 'D'"
                                    [class.grade-f]="ex.grade === 'F'"
                                    [class.grade-abs]="ex.grade === 'ABS'">
                                    {{ ex.grade }}
                                  </span>
                                }
                                @if (!ex.grade) {
                                  <span class="text-muted">-</span>
                                }
                              </td>
                              <td>
                                @if (ex.isPassed !== null) {
                                  <span class="result-pill" [ngClass]="ex.isPassed ? 'pass' : 'fail'">
                                    {{ ex.isPassed ? 'Passed' : 'Needs Re-Exam' }}
                                  </span>
                                }
                                @if (ex.isPassed === null) {
                                  <span class="text-muted italic">Pending</span>
                                }
                              </td>
                              <td>
                                <small class="feedback-text">{{ ex.remarks || '-' }}</small>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                  @if (filteredExams.length === 0) {
                    <div class="empty-state-card">
                      <mat-icon class="large-icon">hourglass_empty</mat-icon>
                      <h3>No Results Available</h3>
                      <p>Examination evaluation is currently in progress or no exams were found for this criteria.</p>
                    </div>
                  }
                  }
                </div>
              </mat-tab>
              <!-- Tab 3: Admit Card Preview & Hall Ticket -->
              <mat-tab>
                <ng-template mat-tab-label>
                  <mat-icon class="tab-label-icon">badge</mat-icon>
                  <span>Admit Card &amp; Hall Ticket</span>
                </ng-template>
                <div class="tab-body-wrap">
                  @if (isStudentAdmitCardHeld) {
                    <div class="admit-hold-gate-card">
                      <mat-icon class="hold-gate-icon">lock_clock</mat-icon>
                      <h3>{{ myData.student.isSuspended ? 'Admit Card On Hold (Temporary Suspension)' : 'Admit Card On Hold (Pending Fee Dues)' }}</h3>
                      @if (myData.student.isSuspended) {
                        <p>
                          Your enrollment is currently under temporary suspension ({{ myData.student.suspensionReason || 'Administrative / Fee Hold' }}).
                          Please contact the school office to resume status before downloading your Admit Card.
                        </p>
                      } @else {
                        <p>
                          Outstanding Fee Due: <strong>₹{{ (myData.student.outstandingDue ?? 0) | number:'1.2-2' }}</strong>.<br>
                          As per school examination policy, clear your pending fee dues at the Accounts Office (or obtain Principal Undertaking approval) to unlock and print your official Admit Card.
                        </p>
                      }
                      <button color="warn" class="print-admit-btn" (click)="openAdmitCardDialog()" matButton="filled">
                        <mat-icon>info</mat-icon>
                        <span>View Hold Details (Eng / हिन्दी)</span>
                      </button>
                    </div>
                  } @else {
                  <div class="admit-card-preview-shell" id="admitCardPrintSection">
                    <div class="admit-card-paper">
                      <!-- Institute Header -->
                      <div class="hall-ticket-header">
                        <div class="inst-brand">
                          <h2>{{ myData.student.branchName || authService.getInstituteName() }}</h2>
                          <p class="inst-sub">Official Examination Admit Card &amp; Hall Ticket</p>
                          <span class="session-badge">ACADEMIC SESSION: {{ selectedSession }}</span>
                        </div>
                        <div class="hall-ticket-badge">
                          @if (instituteLogo && !logoImgFailed) {
                            <img [src]="instituteLogo" alt="Institute Logo" class="hall-logo-img" (error)="onLogoImgError()" />
                          }
                          @if (!instituteLogo || logoImgFailed) {
                            <mat-icon>school</mat-icon>
                          }
                        </div>
                      </div>
                      <div class="admit-meta-grid">
                        <div class="meta-col">
                          <div class="meta-row"><span class="m-lbl">Candidate Name:</span> <strong class="m-val">{{ myData.student.studentName }}</strong></div>
                          @if (!isCoachingOnly && myData.student.className) {
                            <div class="meta-row"><span class="m-lbl">Class &amp; Section:</span> <strong class="m-val">{{ myData.student.className }} @if (myData.student.sectionName) {
                            <span>({{ myData.student.sectionName }})</span>
                          }</strong></div>
                        }
                        @if (myData.student.batchName) {
                          <div class="meta-row"><span class="m-lbl">Coaching Batch:</span> <strong class="m-val">{{ myData.student.batchName }} @if (myData.student.batchSubject) {
                          <span>({{ myData.student.batchSubject }})</span>
                        }</strong></div>
                      }
                      @if (isCoachingOnly && myData.student.className) {
                        <div class="meta-row"><span class="m-lbl">Academic Class:</span> <strong class="m-val">{{ myData.student.className }}</strong></div>
                      }
                      <div class="meta-row"><span class="m-lbl">Roll Number:</span> <strong class="m-val">{{ (isCoachingOnly ? myData.student.coachingRollNumber : myData.student.schoolRollNumber) || myData.student.rollNumber || 'N/A' }}</strong></div>
                      @if (myData.student.admissionNumber) {
                        <div class="meta-row"><span class="m-lbl">Admission No:</span> <strong class="m-val">{{ myData.student.admissionNumber }}</strong></div>
                      }
                    </div>
                    <div class="meta-col">
                      <div class="meta-row"><span class="m-lbl">Father's Name:</span> <strong class="m-val">{{ myData.student.fatherName || myData.student.parentName || 'N/A' }}</strong></div>
                      <div class="meta-row"><span class="m-lbl">Examination Center:</span> <strong class="m-val">{{ myData.student.branchName || 'Main Campus Hall' }}</strong></div>
                      <div class="meta-row"><span class="m-lbl">Contact Phone:</span> <strong class="m-val">{{ myData.student.parentWhatsAppPhone || 'N/A' }}</strong></div>
                      <div class="meta-row"><span class="m-lbl">Gender / DOB:</span> <strong class="m-val">{{ myData.student.gender || 'N/A' }} @if (myData.student.dateOfBirth) {
                      <span>| {{ myData.student.dateOfBirth | date:'dd-MMM-yyyy' }}</span>
                    }</strong></div>
                  </div>
                  <div class="photo-placeholder-box" [class.has-img]="candidatePhotoUrl && !candidatePhotoFailed">
                    @if (candidatePhotoUrl && !candidatePhotoFailed) {
                      <img [src]="candidatePhotoUrl" alt="Candidate Photo" class="candidate-photo-img" (error)="onCandidatePhotoError()" />
                    } @else {
                      <div class="photo-inner">
                        <mat-icon>person</mat-icon>
                        <span>Candidate Photo</span>
                      </div>
                    }
                  </div>
                </div>
                <!-- Scheduled Papers Table on Admit Card -->
                <div class="admit-papers-section">
                  <h5 class="papers-title">Schedule of Examinations &amp; Subject Papers</h5>
                  <div class="table-responsive">
                    <table class="admit-table">
                      <thead>
                        <tr>
                          <th>Sl No</th>
                          <th>Subject Name</th>
                          <th>Date (IST)</th>
                          <th>Exam Day</th>
                          <th>Max Marks</th>
                          <th>Candidate Sign</th>
                          <th>Invigilator Sign</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (ex of filteredExams; track ex; let i = $index) {
                          <tr>
                            <td>{{ i + 1 }}</td>
                            <td><strong>{{ ex.subject }}</strong> ({{ ex.examType }})</td>
                            <td><span>{{ ex.testDate | date:'dd-MM-yyyy':'Asia/Kolkata' }}</span></td>
                            <td><span>{{ ex.testDate | date:'EEEE':'Asia/Kolkata' }}</span></td>
                            <td>{{ ex.maxMarks }}</td>
                            <td class="sign-space"></td>
                            <td class="sign-space"></td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
                <!-- Instructions & Signatures -->
                <div class="admit-instructions-block">
                  <h6>Candidate Guidelines &amp; Hall Instructions:</h6>
                  <ol>
                    <li>Candidate must carry this Admit Card to every examination session. Entry without Admit Card will strictly be prohibited.</li>
                    <li>Possession of calculators, smartphones, electronic devices, or unauthorized papers inside the examination hall is treated as unfair means.</li>
                    <li>Candidate should report to the allotted examination hall at least 15 minutes before paper commencement.</li>
                  </ol>
                </div>
                <div class="signatures-row">
                  <div class="sign-box">
                    <div class="sig-space"></div>
                    <div class="sign-line"></div>
                    <span>Candidate Signature</span>
                  </div>
                  <div class="sign-box">
                    <div class="sig-space">
                      @if (classTeacherSignatureUrl) {
                        <img [src]="classTeacherSignatureUrl" alt="Class Teacher Signature" class="digital-sign-img" />
                      }
                    </div>
                    <div class="sign-line"></div>
                    <span>Class Teacher Signature</span>
                  </div>
                  <div class="sign-box">
                    <div class="sig-space">
                      @if (digitalSignatureUrl) {
                        <img [src]="digitalSignatureUrl" alt="Principal / Exam Controller Signature" class="digital-sign-img" />
                      }
                    </div>
                    <div class="sign-line"></div>
                    <span>Principal / Exam Controller</span>
                  </div>
                </div>
              </div>
            </div>
            <div class="admit-bottom-actions">
              <button color="primary" class="print-admit-btn" (click)="openAdmitCardDialog()" matButton="filled">
                <mat-icon>print</mat-icon>
                <span>Print Official Admit Card</span>
              </button>
            </div>
                  }
          </div>
        </mat-tab>
      </mat-tab-group>
    </mat-card>
    </div>
    }
    
    <!-- Error / Empty State if no student record mapped -->
    @if (!myData && !loading) {
      <div class="empty-profile-box">
        <mat-icon class="large-icon">contact_support</mat-icon>
        <h3>No Student Examination Record Linked</h3>
        <p>This parent account is not currently linked to an active student examination profile. Please contact the school or coaching administration office.</p>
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

    .my-exams-page {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
      padding: 0 0 40px;
      box-sizing: border-box;
    }

    /* Strict IMSERP UI Header Guideline */
    .page-top-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;
      border-radius: 14px;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      box-shadow: 0 2px 8px -2px rgba(37, 99, 235, 0.1);
      flex-wrap: wrap;

      @media (max-width: 992px) {
        flex-direction: column;
        align-items: stretch;
        gap: 14px;
        padding: 14px 16px;
      }

      .header-left {
        display: flex;
        align-items: center;
        gap: 14px;

        @media (max-width: 640px) {
          gap: 10px;
        }

        .header-icon-box {
          background: #2563eb;
          color: #ffffff;
          border-radius: 10px;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          @media (max-width: 640px) {
            width: 40px;
            height: 40px;
            border-radius: 8px;
          }

          mat-icon {
            font-size: 24px;
            width: 24px;
            height: 24px;
            @media (max-width: 640px) {
              font-size: 20px;
              width: 20px;
              height: 20px;
            }
          }
        }

        .header-text-group {
          .main-title {
            color: #1e3a8a;
            font-weight: 700;
            font-size: 1.25rem;
            margin: 0 0 2px 0;

            @media (max-width: 640px) {
              font-size: 1.1rem;
            }
          }

          .subtitle {
            color: #3b82f6;
            margin: 0;
            font-size: 0.85rem;

            @media (max-width: 640px) {
              font-size: 0.78rem;
              line-height: 1.4;
            }

            strong {
              color: #1e40af;
            }
          }
        }
      }

      .header-action-buttons {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;

        @media (max-width: 992px) {
          width: 100%;
        }

        @media (max-width: 640px) {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;

          button {
            width: 100%;
            min-width: 0;
            height: 36px;
            padding: 0 8px;
            font-size: 0.76rem;
            justify-content: center;
          }

          .report-card-btn {
            grid-column: 1 / -1;
          }
        }

        .datesheet-slip-btn {
          border-color: #93c5fd;
          color: #1d4ed8;
          background: #f0fdf4;
          font-weight: 600;
          height: 38px;

          mat-icon {
            color: #16a34a;
            margin-right: 4px;
          }
        }

        .admit-card-btn {
          border-color: #cbd5e1;
          color: #334155;
          background: #ffffff;
          font-weight: 600;
          height: 38px;

          mat-icon {
            color: #475569;
            margin-right: 4px;
          }
        }

        .report-card-btn {
          background: #2563eb;
          color: #ffffff;
          font-weight: 600;
          height: 38px;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.3);

          mat-icon {
            margin-right: 4px;
          }
        }
      }
    }

    .page-content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
    }

    .student-kpi-card {
      border-radius: 14px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      padding: 18px 20px;

      @media (max-width: 640px) {
        padding: 14px 12px;
      }

      .card-inner-grid {
        display: grid;
        grid-template-columns: 1fr 1.6fr;
        gap: 24px;
        align-items: center;

        @media (max-width: 1024px) {
          grid-template-columns: 1fr;
          gap: 18px;
        }
      }

      .student-profile-summary {
        display: flex;
        align-items: center;
        gap: 16px;

        @media (max-width: 640px) {
          gap: 12px;
          align-items: flex-start;
        }

        .student-avatar-box {
          width: 56px;
          height: 56px;
          border-radius: 12px;
          background: #eff6ff;
          color: #2563eb;
          border: 1px solid #bfdbfe;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          @media (max-width: 640px) {
            width: 44px;
            height: 44px;
            border-radius: 10px;
            mat-icon {
              font-size: 24px;
              width: 24px;
              height: 24px;
            }
          }

          mat-icon {
            font-size: 32px;
            width: 32px;
            height: 32px;
          }

          &.coaching-avatar {
            background: #fff7ed;
            color: #ea580c;
            border-color: #fed7aa;
          }

          &.dual-avatar {
            background: #fdf4ff;
            color: #9333ea;
            border-color: #f0abfc;
          }
        }

        .student-details {
          min-width: 0;
          flex: 1;

          .st-name-row {
            display: flex;
            align-items: center;
            gap: 10px;
            margin-bottom: 4px;
            flex-wrap: wrap;

            .st-name {
              margin: 0;
              font-size: 1.15rem;
              font-weight: 700;
              color: #0f172a;

              @media (max-width: 640px) {
                font-size: 1.05rem;
              }
            }

            .st-status-chip {
              background: #dcfce7;
              color: #166534;
              font-size: 0.72rem;
              font-weight: 700;
              padding: 2px 8px;
              border-radius: 999px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }

            .st-stream-chip {
              font-size: 0.72rem;
              font-weight: 700;
              padding: 2px 8px;
              border-radius: 999px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
              display: inline-flex;
              align-items: center;
              gap: 4px;

              mat-icon {
                font-size: 13px;
                width: 13px;
                height: 13px;
              }

              &.dual {
                background: #fdf4ff;
                color: #9333ea;
                border: 1px solid #f0abfc;
              }

              &.coaching {
                background: #fff7ed;
                color: #c2410c;
                border: 1px solid #fed7aa;
              }

              &.school {
                background: #eff6ff;
                color: #2563eb;
                border: 1px solid #bfdbfe;
              }
            }
          }

          .st-tags-row {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
            font-size: 0.83rem;
            color: #475569;
            margin-bottom: 6px;

            @media (max-width: 640px) {
              font-size: 0.78rem;
              gap: 4px;
            }

            strong {
              color: #0f172a;
            }

            .dot {
              color: #94a3b8;
            }

            .branch {
              color: #1d4ed8;
              font-weight: 600;
            }
          }

          .parent-contact-row {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 0.8rem;
            color: #64748b;
            flex-wrap: wrap;

            @media (max-width: 640px) {
              font-size: 0.75rem;
            }

            .contact-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
              color: #94a3b8;
            }

            strong {
              color: #1e293b;
            }

            .wa-num {
              color: #16a34a;
              font-weight: 600;
            }
          }
        }
      }

      .financial-kpis-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;

        @media (max-width: 1024px) {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        @media (max-width: 640px) {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }

        @media (max-width: 340px) {
          grid-template-columns: 1fr;
        }

        .kpi-box {
          border-radius: 10px;
          padding: 12px 14px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
          box-sizing: border-box;

          @media (max-width: 640px) {
            padding: 10px 11px;
          }

          .kpi-label {
            font-size: 0.75rem;
            color: #64748b;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.4px;

            @media (max-width: 640px) {
              font-size: 0.64rem;
              letter-spacing: 0.25px;
              line-height: 1.2;
            }
          }

          .kpi-value {
            font-size: 1.15rem;
            font-weight: 800;
            color: #0f172a;
            word-break: break-word;

            @media (max-width: 640px) {
              font-size: 0.98rem;
              line-height: 1.2;
            }
          }

          .kpi-sub {
            font-size: 0.72rem;
            color: #94a3b8;

            @media (max-width: 640px) {
              font-size: 0.66rem;
              line-height: 1.25;
            }
          }

          &.upcoming {
            background: #eff6ff;
            border-color: #bfdbfe;
            .kpi-value { color: #1d4ed8; }
          }

          &.evaluated {
            background: #f0fdf4;
            border-color: #bbf7d0;
            .kpi-value { color: #15803d; }
          }

          &.balance {
            background: #f8fafc;
            border-color: #cbd5e1;

            &.has-due {
              background: #fef2f2;
              border-color: #fecaca;
              .kpi-value { color: #dc2626; }
            }
          }
        }
      }
    }

    .filters-card {
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      padding: 12px 16px;

      .filters-wrap {
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;

        @media (max-width: 640px) {
          flex-direction: column;
          align-items: stretch;
          gap: 12px;
        }

        .category-toggle-group {
          display: flex;
          align-items: center;
          gap: 4px;
          background: #f1f5f9;
          padding: 3px;
          border-radius: 10px;
          border: 1px solid #e2e8f0;

          @media (max-width: 640px) {
            width: 100%;
            justify-content: space-between;
          }

          .cat-pill-btn {
            border: none;
            background: transparent;
            padding: 6px 12px;
            border-radius: 7px;
            font-size: 0.8rem;
            font-weight: 600;
            color: #475569;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            transition: all 0.2s ease;

            @media (max-width: 640px) {
              flex: 1;
              justify-content: center;
              padding: 6px 8px;
              font-size: 0.75rem;
            }

            mat-icon {
              font-size: 16px;
              width: 16px;
              height: 16px;
            }

            &:hover {
              color: #1e293b;
              background: rgba(255, 255, 255, 0.6);
            }

            &.active {
              background: #ffffff;
              color: #2563eb;
              font-weight: 700;
              box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
            }
          }
        }

        .filter-item {
          @media (max-width: 640px) {
            width: 100%;
          }
        }

        .dense-field {
          width: 220px;
          @media (max-width: 640px) {
            width: 100%;
          }

          ::ng-deep .mat-mdc-form-field-subscript-wrapper {
            display: none;
          }

          ::ng-deep .mat-mdc-text-field-wrapper {
            height: 44px !important;
            background: #f8fafc;
            box-sizing: border-box !important;
            padding-top: 0 !important;
            padding-bottom: 0 !important;
          }

          ::ng-deep .mat-mdc-form-field-flex {
            height: 44px !important;
            align-items: center !important;
            box-sizing: border-box !important;
          }

          ::ng-deep .mat-mdc-form-field-infix {
            min-height: unset !important;
            height: 44px !important;
            padding-top: 0 !important;
            padding-bottom: 0 !important;
            display: flex !important;
            align-items: center !important;
            box-sizing: border-box !important;
          }

          ::ng-deep .mat-mdc-floating-label {
            top: 22px !important;
            transform: translateY(-50%) !important;
          }

          ::ng-deep .mat-mdc-floating-label.mdc-floating-label--float-above {
            top: 0 !important;
            transform: translateY(-50%) scale(0.75) !important;
          }

          ::ng-deep .mat-mdc-select-trigger {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            height: 100% !important;
            min-height: unset !important;
            box-sizing: border-box !important;
            width: 100% !important;
          }

          ::ng-deep .mat-mdc-select-value {
            flex: 1 1 auto !important;
            min-width: 0 !important;
            display: flex !important;
            align-items: center !important;
            font-size: 0.88rem !important;
            line-height: normal !important;
            color: #0f172a !important;
          }

          ::ng-deep .mat-mdc-select-arrow-wrapper {
            flex-shrink: 0 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            width: 20px !important;
            height: 20px !important;
            transform: none !important;
          }
        }

        .search-box {
          margin-left: auto;
          @media (max-width: 640px) {
            margin-left: 0;
            width: 100%;
          }

          .filter-count-chip {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 0.85rem;
            font-weight: 600;
            color: #475569;
            background: #f1f5f9;
            padding: 6px 12px;
            border-radius: 8px;

            @media (max-width: 640px) {
              width: 100%;
              justify-content: center;
              box-sizing: border-box;
            }

            mat-icon {
              font-size: 18px;
              width: 18px;
              height: 18px;
              color: #2563eb;
            }
          }
        }
      }
    }

    .statement-card {
      border-radius: 14px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      overflow: hidden;

      .statement-tabs {
        ::ng-deep .mat-mdc-tab-header {
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;
        }

        .tab-label-icon {
          margin-right: 6px;
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
      }

      .tab-body-wrap {
        padding: 18px 20px;

        @media (max-width: 768px) {
          padding: 14px 10px;
        }
      }
    }

    .datesheet-intro-banner {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 14px;

      @media (max-width: 640px) {
        flex-direction: column;
        align-items: stretch;
        text-align: center;
        gap: 12px;

        .banner-badge {
          margin: 0 auto;
        }

        .datesheet-action-btn {
          width: 100%;
          justify-content: center;
        }
      }

      .banner-badge {
        width: 38px;
        height: 38px;
        border-radius: 8px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        mat-icon { font-size: 20px; width: 20px; height: 20px; }
      }

      .banner-content {
        flex: 1;
        h4 { margin: 0 0 2px 0; font-size: 0.95rem; color: #1e3a8a; font-weight: 700; }
        p { margin: 0; font-size: 0.8rem; color: #3b82f6; }
      }

      .datesheet-action-btn {
        background: #2563eb;
        color: #ffffff;
        font-weight: 600;
        height: 36px;
        flex-shrink: 0;
      }
    }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      width: 100%;
    }

    .passbook-table {
      width: 100%;
      min-width: 680px;
      border-collapse: collapse;
      font-size: 0.85rem;

      thead th {
        background: #f1f5f9;
        color: #334155;
        font-weight: 700;
        padding: 10px 14px;
        text-align: left;
        border-bottom: 2px solid #cbd5e1;
        white-space: nowrap;
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      tbody td {
        padding: 12px 14px;
        border-bottom: 1px solid #e2e8f0;
        color: #1e293b;
        vertical-align: middle;
      }

      tbody tr:hover {
        background: #f8fafc;
      }

      tbody tr.today-row {
        background: #fefce8;
        border-left: 4px solid #eab308;
      }

      tbody tr.past-row {
        opacity: 0.88;
      }

      .bold-num {
        font-weight: 700;
        color: #64748b;
      }

      .num-cell {
        text-align: right;
      }

      .subject-box {
        .sub-name-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .sub-name {
          font-weight: 700;
          color: #0f172a;
          font-size: 0.9rem;
          display: inline-block;
        }

        .sub-meta-tags {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .exam-type-tag {
          color: #64748b;
          font-size: 0.75rem;
        }

        .batch-name-tag {
          color: #7c3aed;
          font-size: 0.75rem;
          font-weight: 600;
        }
      }

      .cat-badge-pill {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 4px;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        display: inline-flex;
        align-items: center;

        &.coaching {
          background: #fff7ed;
          color: #c2410c;
          border: 1px solid #ffedd5;
        }

        &.school {
          background: #eff6ff;
          color: #2563eb;
          border: 1px solid #dbeafe;
        }
      }

      .date-cell {
        display: flex;
        flex-direction: column;
        .d-date { font-weight: 700; color: #0f172a; white-space: nowrap; }
        .d-day { color: #64748b; font-size: 0.75rem; white-space: nowrap; }
      }

      .status-badge {
        display: inline-block;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 0.73rem;
        font-weight: 700;
        white-space: nowrap;

        &.scheduled { background: #e0f2fe; color: #0369a1; }
        &.evaluated { background: #dcfce7; color: #15803d; }
        &.today { background: #fef08a; color: #854d0e; }
        &.completed { background: #f1f5f9; color: #475569; }
      }

      .countdown-chip {
        display: inline-block;
        padding: 2px 6px;
        border-radius: 4px;
        font-size: 0.72rem;
        font-weight: 600;
        white-space: nowrap;

        &.urgent { background: #fee2e2; color: #b91c1c; font-weight: 700; }
        &.soon { background: #fef3c7; color: #b45309; }
        &.normal { background: #f1f5f9; color: #64748b; }
      }

      .grade-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-weight: 800;
        font-size: 0.75rem;
        background: #f1f5f9;
        color: #334155;
        white-space: nowrap;

        &.grade-a, &.grade-a-plus { background: #dcfce7; color: #166534; }
        &.grade-b, &.grade-b-plus { background: #e0f2fe; color: #0369a1; }
        &.grade-c { background: #fef9c3; color: #854d0e; }
        &.grade-d { background: #ffedd5; color: #c2410c; }
        &.grade-f, &.grade-abs { background: #fee2e2; color: #b91c1c; }
      }

      .result-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 6px;
        font-weight: 700;
        font-size: 0.73rem;
        white-space: nowrap;

        &.pass { background: #dcfce7; color: #15803d; }
        &.fail { background: #fee2e2; color: #b91c1c; }
      }
    }

    .results-header-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 16px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      gap: 12px;

      @media (max-width: 640px) {
        flex-direction: column;
        align-items: stretch;

        .res-summary-box {
          justify-content: center;
        }

        .print-result-btn {
          width: 100%;
          justify-content: center;
        }
      }

      .res-summary-box {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 0.85rem;

        .res-label { color: #64748b; font-weight: 600; }
        .res-val { color: #0f172a; }
        .res-divider { color: #cbd5e1; }
        .grade-chip {
          background: #dcfce7;
          color: #15803d;
          padding: 2px 8px;
          border-radius: 4px;
        }

        .res-badge {
          padding: 2px 8px;
          border-radius: 4px;
          font-weight: 700;

          &.passed { background: #dcfce7; color: #166534; }
          &.compartment { background: #fef3c7; color: #92400e; }
          &.failed { background: #fee2e2; color: #991b1b; }
          &.scheduled { background: #e0f2fe; color: #075985; }
        }
      }

      .print-result-btn {
        background: #2563eb;
        color: #ffffff;
        font-weight: 600;
      }
    }

    /* Admit Card Hall Ticket Styling */
    .admit-card-preview-shell {
      background: #f1f5f9;
      padding: 20px;
      border-radius: 12px;
      display: flex;
      justify-content: center;

      @media (max-width: 640px) {
        padding: 8px;
      }

      .admit-card-paper {
        background: #ffffff;
        width: 100%;
        max-width: 900px;
        border: 2px solid #0f172a;
        padding: 24px;
        box-shadow: 0 4px 14px rgba(0,0,0,0.08);
        box-sizing: border-box;

        @media (max-width: 640px) {
          padding: 12px;
          border-width: 1px;
        }
      }

      .hall-ticket-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 2px solid #0f172a;
        padding-bottom: 12px;
        margin-bottom: 16px;

        @media (max-width: 640px) {
          flex-direction: column;
          text-align: center;
          gap: 10px;
        }

        .inst-brand {
          h2 {
            margin: 0;
            font-size: 1.4rem;
            color: #0f172a;
            font-weight: 800;
            text-transform: uppercase;
            @media (max-width: 640px) {
              font-size: 1.15rem;
            }
          }
          .inst-sub { margin: 2px 0 6px 0; color: #475569; font-size: 0.85rem; font-weight: 600; }
          .session-badge {
            display: inline-block;
            background: #0f172a;
            color: #ffffff;
            font-size: 0.72rem;
            font-weight: 700;
            padding: 2px 8px;
            border-radius: 4px;
            letter-spacing: 0.5px;
          }
        }

        .hall-ticket-badge {
          width: 52px;
          height: 52px;
          background: transparent;
          border: none;
          box-shadow: none;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          mat-icon { font-size: 36px; width: 36px; height: 36px; color: #2563eb; }
          .hall-logo-img { width: 100%; height: 100%; object-fit: contain; }
        }
      }

      .admit-meta-grid {
        display: grid;
        grid-template-columns: 1fr 1fr 140px;
        gap: 16px;
        border-bottom: 1px solid #cbd5e1;
        padding-bottom: 16px;
        margin-bottom: 16px;

        @media (max-width: 768px) {
          grid-template-columns: 1fr;
          gap: 12px;
        }

        .meta-col {
          display: flex;
          flex-direction: column;
          gap: 6px;

          .meta-row {
            font-size: 0.82rem;
            .m-lbl { color: #64748b; display: inline-block; min-width: 110px; }
            .m-val { color: #0f172a; font-weight: 700; }
          }
        }

        .photo-placeholder-box {
          border: 1px dashed #94a3b8;
          border-radius: 8px;
          height: 140px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f8fafc;
          overflow: hidden;

          &.has-img {
            border: 1.5px solid #cbd5e1;
            background: #ffffff;
            padding: 2px;
          }

          .candidate-photo-img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            border-radius: 6px;
            display: block;
          }

          @media (max-width: 768px) {
            height: 120px;
            max-width: 140px;
            margin: 0 auto;
          }

          .photo-inner {
            display: flex;
            flex-direction: column;
            align-items: center;
            color: #94a3b8;
            font-size: 0.72rem;
            gap: 4px;

            mat-icon { font-size: 36px; width: 36px; height: 36px; }
          }
        }
      }

      .admit-papers-section {
        margin-bottom: 16px;

        .papers-title {
          font-size: 0.9rem;
          color: #0f172a;
          margin: 0 0 8px 0;
          font-weight: 700;
        }

        .admit-table {
          width: 100%;
          min-width: 550px;
          border-collapse: collapse;
          font-size: 0.8rem;

          th, td {
            border: 1px solid #cbd5e1;
            padding: 8px 10px;
            text-align: left;
            white-space: nowrap;
          }

          th { background: #f1f5f9; font-weight: 700; }
          .sign-space { width: 90px; }
        }
      }

      .admit-instructions-block {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 10px 14px;
        margin-bottom: 24px;

        h6 { margin: 0 0 4px 0; font-size: 0.78rem; font-weight: 700; color: #334155; }
        ol {
          margin: 0;
          padding-left: 18px;
          font-size: 0.75rem;
          color: #475569;
          li { margin-bottom: 2px; }
        }
      }

      .signatures-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        padding-top: 10px;

        @media (max-width: 640px) {
          flex-direction: column;
          gap: 20px;
          align-items: center;
        }

        .sign-box {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
          min-width: 160px;

          .sig-space {
            height: 42px;
            min-height: 42px;
            display: flex;
            align-items: flex-end;
            justify-content: center;
            width: 100%;
          }

          .digital-sign-img {
            max-height: 40px;
            max-width: 130px;
            object-fit: contain;
            display: block;
            margin: 0 auto;
            mix-blend-mode: multiply;
            filter: contrast(1.1);
          }

          .sign-line {
            width: 160px;
            border-bottom: 1px solid #475569;
            margin-top: 2px;
          }

          span {
            font-size: 0.75rem;
            font-weight: 600;
            color: #334155;
          }
        }
      }
    }

    .admit-bottom-actions {
      display: flex;
      justify-content: center;
      margin-top: 16px;

      @media (max-width: 640px) {
        width: 100%;
        .print-admit-btn {
          width: 100%;
          justify-content: center;
        }
      }

      .print-admit-btn {
        background: #2563eb;
        color: #ffffff;
        font-weight: 700;
        height: 42px;
        padding: 0 24px;
      }
    }

    .admit-hold-gate-card {
      text-align: center;
      background: #fff1f2;
      border: 1.5px solid #fecdd3;
      border-radius: 14px;
      padding: 36px 24px;
      max-width: 640px;
      margin: 16px auto;
      color: #9f1239;

      .hold-gate-icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
        color: #e11d48;
        margin-bottom: 10px;
      }

      h3 {
        margin: 0 0 8px 0;
        font-size: 1.15rem;
        font-weight: 800;
        color: #881337;
      }

      p {
        margin: 0 auto 18px auto;
        font-size: 0.9rem;
        line-height: 1.55;
        color: #9f1239;
        max-width: 500px;
      }
    }

    .empty-state-card, .empty-profile-box {
      text-align: center;
      padding: 48px 24px;
      color: #64748b;

      .large-icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
        color: #94a3b8;
        margin-bottom: 12px;
      }

      h3 { margin: 0 0 8px 0; color: #1e293b; font-size: 1.15rem; font-weight: 700; }
      p { margin: 0 auto; max-width: 480px; font-size: 0.88rem; line-height: 1.5; }
    }
  `]
})
export class MyExamsComponent implements OnInit {
  myData: StudentMyExamsDto | null = null;
  filteredExams: StudentMyExamItemDto[] = [];
  loading = false;

  filterForm = new FormGroup({
    session: new FormControl<string>('', { nonNullable: true }),
    examType: new FormControl<string>('All', { nonNullable: true })
  });
  get selectedSession(): string { return this.filterForm.controls.session.value; }
  set selectedSession(val: string) { this.filterForm.controls.session.setValue(val || ''); }
  get selectedExamType(): string { return this.filterForm.controls.examType.value; }
  set selectedExamType(val: string) { this.filterForm.controls.examType.setValue(val || 'All'); }
  selectedCategory: 'all' | 'school' | 'coaching' = 'all';
  logoImgFailed = false;
  candidatePhotoFailed = false;

  get candidatePhotoUrl(): string | null {
    const raw = this.myData?.student?.profilePhoto || this.myData?.consolidatedResult?.photoUrl;
    if (!raw) return null;
    return this.authService.resolveLogoUrl(raw);
  }

  onCandidatePhotoError(): void {
    this.candidatePhotoFailed = true;
  }

  get instituteLogo(): string | null {
    return this.authService.getInstituteLogoUrl();
  }

  get isDualStudent(): boolean {
    return !!(this.myData?.student?.isSchoolStudent && this.myData?.student?.isCoachingStudent);
  }

  get isCoachingOnly(): boolean {
    return !!(!this.myData?.student?.isSchoolStudent && this.myData?.student?.isCoachingStudent);
  }

  get isSchoolOnly(): boolean {
    return !!(this.myData?.student?.isSchoolStudent && !this.myData?.student?.isCoachingStudent);
  }

  get hasCoachingPapers(): boolean {
    return !!this.myData?.exams.some(e => e.category === 'Coaching');
  }

  get hasSchoolPapers(): boolean {
    return !!this.myData?.exams.some(e => e.category === 'School');
  }

  get showCategoryFilter(): boolean {
    if (!this.authService.hasCoachingModule()) return false;
    return this.isDualStudent || (this.hasCoachingPapers && this.hasSchoolPapers);
  }

  onLogoImgError(): void {
    this.logoImgFailed = true;
  }

  get digitalSignatureUrl(): string | null {
    return this.authService.getDigitalSignatureUrl();
  }

  get officialSealUrl(): string | null {
    return this.authService.getOfficialSealUrl();
  }

  get classTeacherSignatureUrl(): string | null {
    const sigs = this.authService.getDigitalSignatures();
    const teacherSig = sigs.find(s =>
      s.title?.toLowerCase().includes('teacher') ||
      s.name?.toLowerCase().includes('teacher')
    );
    if (teacherSig?.url) return this.authService.resolveLogoUrl(teacherSig.url);

    const secondarySig = sigs.find(s => !s.isDefault);
    if (secondarySig?.url) return this.authService.resolveLogoUrl(secondarySig.url);

    return this.digitalSignatureUrl;
  }

  constructor(
    private schoolService: SchoolService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.loadMyExams();
  }

  loadMyExams(): void {
    this.loading = true;
    this.candidatePhotoFailed = false;
    this.schoolService.getMyExams(this.selectedSession || undefined, this.selectedExamType, this.selectedCategory).subscribe({
      next: (data) => {
        this.loading = false;
        this.myData = data;
        if (!this.selectedSession && data.student?.academicYear) {
          this.selectedSession = data.student.academicYear;
        } else if (!this.selectedSession && data.availableSessions?.length) {
          this.selectedSession = data.availableSessions[0];
        }
        this.filterExams();
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to load my-exams:', err);
      }
    });
  }

  onFilterChanged(): void {
    this.loadMyExams();
  }

  setCategory(cat: 'all' | 'school' | 'coaching'): void {
    if (this.selectedCategory === cat) return;
    this.selectedCategory = cat;
    this.loadMyExams();
  }

  private filterExams(): void {
    if (!this.myData) {
      this.filteredExams = [];
      return;
    }
    let list = this.myData.exams || [];
    if (this.selectedExamType && this.selectedExamType !== 'All') {
      list = list.filter(e => e.examType === this.selectedExamType);
    }
    this.filteredExams = list;
  }

  getExamStatusClass(ex: StudentMyExamItemDto): string {
    if (ex.isAbsent || ex.marksObtained !== null) return 'evaluated';
    if (ex.daysRemaining === 0) return 'today';
    if (ex.daysRemaining < 0) return 'completed';
    return 'scheduled';
  }

  getExamStatusLabel(ex: StudentMyExamItemDto): string {
    if (ex.isAbsent) return 'Absent Recorded';
    if (ex.marksObtained !== null) return 'Marks Published';
    if (ex.daysRemaining === 0) return 'Today\'s Exam';
    if (ex.daysRemaining < 0) return 'Conducted';
    return 'Upcoming Scheduled';
  }

  getCountdownClass(ex: StudentMyExamItemDto): string {
    if (ex.daysRemaining === 0) return 'urgent';
    if (ex.daysRemaining > 0 && ex.daysRemaining <= 3) return 'soon';
    return 'normal';
  }

  getCountdownLabel(ex: StudentMyExamItemDto): string {
    if (ex.daysRemaining < 0) return `${Math.abs(ex.daysRemaining)} day(s) ago`;
    if (ex.daysRemaining === 0) return 'Happening Today';
    if (ex.daysRemaining === 1) return 'Tomorrow';
    return `In ${ex.daysRemaining} days`;
  }

  get isStudentAdmitCardHeld(): boolean {
    const st = this.myData?.student;
    if (!st) return false;
    if (st.isSuspended) return true;
    const policy = st.admitCardFeePolicy || 'StrictBlock';
    return policy === 'StrictBlock' && st.isFeeCleared === false;
  }

  openAdmitCardDialog(): void {
    if (!this.myData || this.filteredExams.length === 0) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'Admit Card Not Available',
        titleHi: 'प्रवेश पत्र उपलब्ध नहीं है',
        messageEn: 'There are currently no scheduled examination papers found for this session.',
        messageHi: 'इस शैक्षणिक सत्र के लिए अभी कोई निर्धारित परीक्षा समय-सारणी उपलब्ध नहीं है।',
        type: 'info'
      });
      return;
    }

    const studentInfo = this.myData.student;
    if (studentInfo.isSuspended) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'Admit Card Held (Temporary Suspension)',
        titleHi: 'प्रवेश पत्र रोका गया है (अस्थायी निलंबन)',
        messageEn: `Your enrollment is currently under Temporary Suspension (${studentInfo.suspensionReason || 'Hold'}). Please contact the School Office to resume admission before downloading your Admit Card.`,
        messageHi: `आपका नामांकन अभी अस्थायी रूप से निलंबित (${studentInfo.suspensionReason || 'होल्ड'}) है। प्रवेश पत्र प्राप्त करने के लिए कृपया विद्यालय कार्यालय से संपर्क कर निलंबन समाप्त करवाएँ।`,
        type: 'warning'
      });
      return;
    }

    const policy = studentInfo.admitCardFeePolicy || 'StrictBlock';
    if (policy === 'StrictBlock' && studentInfo.isFeeCleared === false) {
      const dueAmt = Number(studentInfo.outstandingDue ?? 0).toFixed(2);
      this.confirmDialog.bilingualAlert({
        titleEn: 'Admit Card On Hold — Fee Dues Pending',
        titleHi: 'बकाया शुल्क के कारण प्रवेश पत्र रोका गया है',
        messageEn: `Overdue Fee Balance: ₹${dueAmt}. As per examination rules, please clear your pending dues at the Fee Counter / Accounts Office to unlock your Admit Card.`,
        messageHi: `आपका बकाया शुल्क ₹${dueAmt} लंबित है। विद्यालय परीक्षा नियम के अनुसार, प्रवेश पत्र डाउनलोड व प्रिंट करने के लिए कृपया शुल्क जमा करें या प्रधानाचार्य की अनुमति प्राप्त करें।`,
        type: 'warning'
      });
      return;
    }

    const studentResult: ConsolidatedStudentResultDto = this.myData.consolidatedResult
      ? {
          ...this.myData.consolidatedResult,
          photoUrl: this.myData.consolidatedResult.photoUrl || studentInfo.profilePhoto || null,
          fatherName: this.myData.consolidatedResult.fatherName || studentInfo.fatherName || studentInfo.parentName || undefined,
          motherName: this.myData.consolidatedResult.motherName || studentInfo.motherName || undefined,
          sectionName: this.myData.consolidatedResult.sectionName || studentInfo.sectionName || undefined,
          dateOfBirth: this.myData.consolidatedResult.dateOfBirth || (studentInfo.dateOfBirth ? new Date(studentInfo.dateOfBirth).toLocaleDateString('en-GB') : undefined),
          isSuspended: studentInfo.isSuspended,
          suspensionReason: studentInfo.suspensionReason,
          outstandingDue: studentInfo.outstandingDue,
          isFeeCleared: studentInfo.isFeeCleared,
          hasFeeOverride: studentInfo.hasFeeOverride,
          feeOverrideUntilDate: studentInfo.feeOverrideUntilDate,
          feeOverrideRemarks: studentInfo.feeOverrideRemarks
        }
      : {
          studentId: studentInfo.studentId,
          studentName: studentInfo.studentName,
          rollNumber: studentInfo.schoolRollNumber || studentInfo.rollNumber || '1',
          admissionNumber: studentInfo.admissionNumber || 'ADM-2026-0001',
          subjectMarks: {},
          totalObtained: 0,
          totalMax: 0,
          overallPercentage: 0,
          grade: '-',
          resultStatus: 'Appeared',
          rank: 0,
          failedSubjectCount: 0,
          promotionVerdict: '',
          attendancePercentage: 100,
          presentDays: 0,
          totalAttendanceDays: 0,
          fatherName: studentInfo.fatherName || studentInfo.parentName || undefined,
          motherName: studentInfo.motherName || undefined,
          dateOfBirth: studentInfo.dateOfBirth ? new Date(studentInfo.dateOfBirth).toLocaleDateString('en-GB') : undefined,
          gender: studentInfo.gender || undefined,
          parentWhatsAppPhone: studentInfo.parentWhatsAppPhone || undefined,
          sectionName: studentInfo.sectionName || undefined,
          subjectDetails: [],
          photoUrl: studentInfo.profilePhoto || null,
          isSuspended: studentInfo.isSuspended,
          suspensionReason: studentInfo.suspensionReason,
          outstandingDue: studentInfo.outstandingDue,
          isFeeCleared: studentInfo.isFeeCleared,
          hasFeeOverride: studentInfo.hasFeeOverride,
          feeOverrideUntilDate: studentInfo.feeOverrideUntilDate,
          feeOverrideRemarks: studentInfo.feeOverrideRemarks
        };

    this.dialog.open(SchoolReportCardDialogComponent, {
      width: '96vw',
      maxWidth: '1280px',
      height: '92vh',
      maxHeight: '94vh',
      panelClass: 'custom-dialog-container',
      data: {
        mode: 'single',
        initialView: 'admit_card',
        isStudentPortal: true,
        className: studentInfo.className,
        academicYear: this.selectedSession,
        examType: this.selectedExamType !== 'All' ? this.selectedExamType : 'Annual Exam',
        student: studentResult,
        settings: this.myData.student.admitCardFeePolicy
          ? ({ admitCardFeePolicy: this.myData.student.admitCardFeePolicy, admitCardMaxAllowedDue: this.myData.student.admitCardMaxAllowedDue } as any)
          : undefined,
        subjects: this.myData.exams.map(e => e.subject),
        exams: this.convertToSchoolExamDtos(this.myData.exams)
      }
    });
  }

  openReportCardDialog(): void {
    if (this.myData?.student?.isSuspended) {
      this.confirmDialog.bilingualAlert({
        titleEn: 'Marksheet Held (Temporary Suspension)',
        titleHi: 'अंक-तालिका रोकी गई है (अस्थायी निलंबन)',
        messageEn: `Your enrollment is currently under Temporary Suspension (${this.myData.student.suspensionReason || 'Hold'}). Result viewing and marksheet printing are held until resumed.`,
        messageHi: `आपका नामांकन अभी अस्थायी निलंबन (${this.myData.student.suspensionReason || 'होल्ड'}) में है। निलंबन हटने तक अंक-तालिका और परीक्षाफल रोका गया है।`,
        type: 'warning'
      });
      return;
    }
    if (!this.myData || this.filteredExams.length === 0) {
      this.confirmDialog.alert(
        'Scorecard Not Available',
        'There are currently no evaluated test papers or published results available for the selected session.',
        'info'
      );
      return;
    }

    if (this.myData?.consolidatedResult && this.myData.student.isSchoolStudent) {
      const studentInfo = this.myData.student;
      const studentResult: ConsolidatedStudentResultDto = {
        ...this.myData.consolidatedResult,
        photoUrl: this.myData.consolidatedResult.photoUrl || studentInfo.profilePhoto || null,
        fatherName: this.myData.consolidatedResult.fatherName || studentInfo.fatherName || studentInfo.parentName || undefined,
        motherName: this.myData.consolidatedResult.motherName || studentInfo.motherName || undefined,
        sectionName: this.myData.consolidatedResult.sectionName || studentInfo.sectionName || undefined,
        dateOfBirth: this.myData.consolidatedResult.dateOfBirth || (studentInfo.dateOfBirth ? new Date(studentInfo.dateOfBirth).toLocaleDateString('en-GB') : undefined)
      };

      this.dialog.open(SchoolReportCardDialogComponent, {
        width: '96vw',
        maxWidth: '1280px',
        height: '92vh',
        maxHeight: '94vh',
        panelClass: 'custom-dialog-container',
        data: {
          mode: 'single',
          initialView: 'marksheet',
          className: this.myData.student.className,
          academicYear: this.selectedSession,
          examType: this.selectedExamType !== 'All' ? this.selectedExamType : 'Annual Exam',
          student: studentResult,
          subjects: this.myData.exams.map(e => e.subject),
          exams: this.convertToSchoolExamDtos(this.myData.exams)
        }
      });
    } else {
      this.printCoachingScorecard();
    }
  }

  printDatesheet(): void {
    if (!this.myData || this.filteredExams.length === 0) {
      this.confirmDialog.alert(
        'Datesheet Not Available',
        'No scheduled exams or papers were found for this session to print.',
        'info'
      );
      return;
    }

    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) return;

    const student = this.myData.student;
    const examsHtml = this.filteredExams.map((ex, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1; padding:8px; text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1; padding:8px;"><strong>${ex.subject}</strong><br><small style="color:#64748b;">${ex.examType}</small></td>
        <td style="border:1px solid #cbd5e1; padding:8px;">${ex.title}</td>
        <td style="border:1px solid #cbd5e1; padding:8px;"><strong>${new Date(ex.testDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', weekday: 'short' })}</strong></td>
        <td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">${ex.maxMarks}</td>
        <td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">${ex.passingMarks}</td>
        <td style="border:1px solid #cbd5e1; padding:8px;">${ex.remarks || 'Standard'}</td>
      </tr>
    `).join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Exam Datesheet - ${student.studentName}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; margin: 0; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
          .header h2 { margin: 0; font-size: 22px; text-transform: uppercase; }
          .header p { margin: 4px 0 0; color: #475569; font-size: 14px; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 24px; }
          th { background: #f1f5f9; padding: 10px; border: 1px solid #cbd5e1; text-align: left; }
          .footer { display: flex; justify-content: space-between; margin-top: 40px; font-size: 13px; }
          .sign-box { border-top: 1px solid #0f172a; width: 180px; text-align: center; padding-top: 6px; }
          @media print { button { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>${student.branchName || this.authService.getInstituteName()}</h2>
          <p>Official Examination Datesheet &amp; Schedule (${this.selectedSession})</p>
        </div>
        <div class="meta-grid">
          <div><strong>Candidate Name:</strong> ${student.studentName}</div>
          <div><strong>Class &amp; Section:</strong> ${student.className} ${student.sectionName ? '(' + student.sectionName + ')' : ''}</div>
          <div><strong>Roll Number:</strong> ${student.schoolRollNumber || student.rollNumber || 'N/A'}</div>
          <div><strong>Admission Number:</strong> ${student.admissionNumber || 'N/A'}</div>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Subject</th>
              <th>Exam Title</th>
              <th>Date &amp; Day (IST)</th>
              <th style="text-align:right;">Max</th>
              <th style="text-align:right;">Pass</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            ${examsHtml}
          </tbody>
        </table>
        <div class="footer">
          <div class="sign-box">Candidate Signature</div>
          <div class="sign-box">Class Teacher Signature</div>
          <div class="sign-box">Exam Controller / Principal</div>
        </div>
        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  }

  private printAdmitCardElement(): void {
    const el = document.getElementById('admitCardPrintSection');
    if (!el) return;

    const printWin = window.open('', '_blank', 'width=950,height=750');
    if (!printWin) return;

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Admit Card - ${this.myData?.student.studentName || 'Student'}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 20px; color: #0f172a; margin: 0; background: #fff; }
          .admit-card-preview-shell { background: #fff !important; padding: 0 !important; }
          .admit-card-paper { border: 2px solid #000; padding: 24px; }
          .hall-ticket-header { display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px; }
          .inst-brand h2 { margin: 0; font-size: 20px; font-weight: 800; text-transform: uppercase; }
          .session-badge { background: #000; color: #fff; padding: 2px 8px; font-size: 11px; border-radius: 4px; }
          .admit-meta-grid { display: grid; grid-template-columns: 1fr 1fr 120px; gap: 12px; border-bottom: 1px solid #ccc; padding-bottom: 14px; margin-bottom: 14px; font-size: 12px; }
          .meta-col { display: flex; flex-direction: column; gap: 4px; }
          .photo-placeholder-box { border: 1px dashed #666; height: 120px; display: flex; align-items: center; justify-content: center; font-size: 11px; overflow: hidden; }
          .photo-placeholder-box.has-img { border: 1px solid #000; padding: 2px; }
          .candidate-photo-img { width: 100%; height: 100%; object-fit: cover; display: block; }
          .admit-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
          .admit-table th, .admit-table td { border: 1px solid #999; padding: 6px 8px; }
          .admit-table th { background: #eee; }
          .admit-instructions-block { font-size: 11px; background: #f9f9f9; padding: 8px 12px; border: 1px solid #ddd; margin-bottom: 24px; }
          .signatures-row { display: flex; justify-content: space-between; margin-top: 30px; font-size: 12px; }
          .sign-box { text-align: center; }
          .sign-line { border-bottom: 1px solid #000; width: 150px; margin-bottom: 4px; }
          .digital-sign-img { max-height: 40px; max-width: 130px; object-fit: contain; display: block; margin: 0 auto; mix-blend-mode: multiply; }
          .sig-space { height: 42px; display: flex; align-items: flex-end; justify-content: center; }
        </style>
      </head>
      <body>
        ${el.innerHTML}
        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  }

  printCoachingScorecard(): void {
    if (!this.myData || this.filteredExams.length === 0) return;

    const printWin = window.open('', '_blank', 'width=950,height=750');
    if (!printWin) return;

    const student = this.myData.student;
    const summary = this.myData.summary;
    const rowsHtml = this.filteredExams.map((ex, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1; padding:8px 10px; text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px;">
          <strong>${ex.subject}</strong>
          <span style="font-size:11px; color:#64748b; display:block;">${ex.title}</span>
        </td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px;">${ex.examType}</td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px;">${new Date(ex.testDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px; text-align:right;">${ex.maxMarks}</td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px; text-align:right;">${ex.passingMarks}</td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px; text-align:right; font-weight:700;">
          ${ex.marksObtained !== null && !ex.isAbsent ? ex.marksObtained : (ex.isAbsent ? '<span style="color:#dc2626;">ABS</span>' : '<span style="color:#64748b;">Pending</span>')}
        </td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px; text-align:center;">
          ${ex.grade ? `<span style="background:#f1f5f9; padding:2px 8px; border-radius:4px; font-weight:700;">${ex.grade}</span>` : '-'}
        </td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px; text-align:center;">
          ${ex.isPassed !== null ? (ex.isPassed ? '<span style="color:#16a34a; font-weight:700;">PASS</span>' : '<span style="color:#dc2626; font-weight:700;">FAIL</span>') : '-'}
        </td>
        <td style="border:1px solid #cbd5e1; padding:8px 10px;">${ex.remarks || ex.evaluatorTeacherName || '-'}</td>
      </tr>
    `).join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Scorecard - ${student.studentName}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #0f172a; margin: 0; background: #fff; }
          .scorecard-paper { border: 2px solid #1e3a8a; padding: 24px; border-radius: 8px; }
          .inst-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #2563eb; padding-bottom: 14px; margin-bottom: 16px; }
          .inst-title h2 { margin: 0; font-size: 22px; font-weight: 800; color: #1e3a8a; text-transform: uppercase; }
          .inst-sub { margin: 4px 0 0 0; color: #475569; font-size: 13px; font-weight: 600; }
          .session-tag { background: #2563eb; color: #fff; padding: 4px 10px; font-size: 11px; border-radius: 4px; font-weight: 700; }
          .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 14px; border-radius: 6px; margin-bottom: 16px; font-size: 12px; }
          .meta-item { display: flex; flex-direction: column; gap: 2px; }
          .meta-lbl { color: #64748b; font-size: 10px; font-weight: 700; text-transform: uppercase; }
          .meta-val { color: #0f172a; font-size: 13px; font-weight: 700; }
          .summary-deck { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; text-align: center; }
          .deck-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #fff; }
          .deck-lbl { font-size: 10px; color: #64748b; font-weight: 700; text-transform: uppercase; display: block; margin-bottom: 4px; }
          .deck-val { font-size: 18px; font-weight: 800; color: #1e3a8a; }
          .res-pass { color: #16a34a !important; }
          .marks-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px; }
          .marks-table th { background: #eff6ff; color: #1e3a8a; font-weight: 700; border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          .signatures-row { display: flex; justify-content: space-between; margin-top: 40px; font-size: 12px; }
          .sign-box { text-align: center; width: 180px; }
          .sign-line { border-bottom: 1px solid #0f172a; margin-bottom: 6px; }
        </style>
      </head>
      <body>
        <div class="scorecard-paper">
          <div class="inst-header">
            <div class="inst-title">
              <h2>${student.branchName || this.authService.getInstituteName()}</h2>
              <p class="inst-sub">Official Student Test Performance Scorecard &amp; Results</p>
            </div>
            <div>
              <span class="session-tag">SESSION: ${this.selectedSession}</span>
            </div>
          </div>

          <div class="meta-grid">
            <div class="meta-item"><span class="meta-lbl">Candidate Name</span><span class="meta-val">${student.studentName}</span></div>
            <div class="meta-item"><span class="meta-lbl">Coaching Roll No</span><span class="meta-val">${student.coachingRollNumber || student.rollNumber || 'N/A'}</span></div>
            <div class="meta-item"><span class="meta-lbl">Batch / Stream</span><span class="meta-val">${student.batchName || 'General Batch'} ${student.batchSubject ? '(' + student.batchSubject + ')' : ''}</span></div>
            <div class="meta-item"><span class="meta-lbl">Academic Class</span><span class="meta-val">${student.className || 'General'}</span></div>
            <div class="meta-item"><span class="meta-lbl">Parent / Guardian</span><span class="meta-val">${student.parentName || student.fatherName || 'N/A'}</span></div>
            <div class="meta-item"><span class="meta-lbl">Campus / Center</span><span class="meta-val">${student.branchName || 'Main Branch'}</span></div>
          </div>

          <div class="summary-deck">
            <div class="deck-box"><span class="deck-lbl">Total Papers</span><span class="deck-val">${summary.totalExams}</span></div>
            <div class="deck-box"><span class="deck-lbl">Total Score</span><span class="deck-val">${summary.totalMarksObtained} / ${summary.totalMaxMarks}</span></div>
            <div class="deck-box"><span class="deck-lbl">Overall Percentage</span><span class="deck-val">${summary.overallPercentage}%</span></div>
            <div class="deck-box"><span class="deck-lbl">Result Status</span><span class="deck-val res-pass">${summary.resultStatus} (${summary.overallGrade})</span></div>
          </div>

          <table class="marks-table">
            <thead>
              <tr>
                <th style="text-align:center; width:40px;">#</th>
                <th>Subject Name</th>
                <th>Exam / Paper</th>
                <th>Date</th>
                <th style="text-align:right;">Max</th>
                <th style="text-align:right;">Pass</th>
                <th style="text-align:right;">Obtained</th>
                <th style="text-align:center;">Grade</th>
                <th style="text-align:center;">Result</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="signatures-row">
            <div class="sign-box">
              <div class="sign-line"></div>
              <span>Evaluator / Teacher Signature</span>
            </div>
            <div class="sign-box">
              <div class="sign-line"></div>
              <span>Center Head / Principal Signature</span>
            </div>
          </div>
        </div>
        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  }

  private convertToSchoolExamDtos(exams: StudentMyExamItemDto[]): SchoolExamDto[] {
    return exams.map(e => ({
      id: e.id,
      title: e.title,
      subject: e.subject,
      examType: e.examType,
      academicYear: e.academicYear,
      classId: this.myData?.student.classId || '',
      className: this.myData?.student.className || '',
      sectionId: this.myData?.student.sectionId || undefined,
      sectionName: this.myData?.student.sectionName || undefined,
      maxMarks: e.maxMarks,
      passingMarks: e.passingMarks,
      testDate: e.testDate,
      totalStudents: 1,
      evaluatedStudents: e.marksObtained !== null ? 1 : 0,
      evaluationStatus: e.evaluationStatus,
      isMarksLocked: e.isMarksLocked,
      evaluationRemarks: e.remarks || undefined
    }));
  }
}
