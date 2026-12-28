import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { forkJoin } from 'rxjs';
import { TeacherSelectorComponent } from './teacher-selector.component';
import { TeacherQuickAssignDialogComponent } from './teacher-quick-assign-dialog.component';
import { QuickClassTeacherDialogComponent } from '../school/quick-class-teacher-dialog.component';
import { SectionRoutineDialogComponent } from '../school/section-routine-dialog.component';
import {
  API_BASE, TeacherDto, BatchAssignmentDto, BatchDto, SubjectDto, TeacherBatchCoverageReportDto
} from './teacher.models';
import { SchoolClassDto, SchoolSectionDto, ClassTeacherMatrixItemDto, SchoolService } from '../../core/services/school.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { AuthService } from '../../core/services/auth.service';
import { getWorkingSchedulePresets, getWorkingRangeLabel, getWorkingShortDays, WorkingSchedulePresets } from '../../shared/utils/weekly-off.util';

export interface AssignmentSlot {
  id: string;
  assignmentType: 'coaching' | 'school';
  batchId: string;
  classId?: string;
  sectionId?: string;
  subject: string;
  selectedSubjects?: string[];
  selectedDays: string[];
  timeSlotMode: 'preset' | 'custom';
  presetSlot: string;
  startTime: string;
  endTime: string;
  clashWarning: string | null;
  allowClashOverride: boolean;
}

@Component({
  selector: 'app-teacher-assignments',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterModule, MatCardModule, MatButtonModule, MatIconModule,
    MatInputModule, MatFormFieldModule, MatSelectModule, MatTooltipModule,
    MatDialogModule, MatProgressBarModule, MatProgressSpinnerModule, MatCheckboxModule,
    TeacherSelectorComponent
  ],
  template: `
<div class="page-container">
  <!-- Page Header -->
  <div class="page-header">
    <div class="page-header-text">
      <h1 class="page-title"><mat-icon>class</mat-icon> Teacher Assignments & Timetable</h1>
      @if (authService.hasSchoolModule()) {
        <p class="page-subtitle">School Faculty Assignments: Manage Class Teachers (कक्षा अध्यापक), Sections, Subject Allocations, and Period Timetable routines.</p>
      }
      @if (!authService.hasSchoolModule() && authService.hasCoachingModule()) {
        <p class="page-subtitle">Coaching Faculty Assignments: Manage batch schedules, weekly routines, and period clash detection.</p>
      }
    </div>
  </div>

  <!-- Top Primary Hub Navigation: School Class Teachers vs School Subject Allocation -->
  @if (authService.hasSchoolModule() && canManage) {
    <div class="primary-nav-bar mat-elevation-z1">
      <button type="button" class="primary-nav-btn" [class.active]="mainTab === 'CLASS_TEACHER'" (click)="setMainTab('CLASS_TEACHER')">
        <div class="nav-icon-box teachers-box">
          <mat-icon>supervisor_account</mat-icon>
        </div>
        <div class="nav-btn-info">
          <div class="nav-title-row">
            <span class="nav-title">School Class Teachers (कक्षा अध्यापक)</span>
            @if (mainTab === 'CLASS_TEACHER') {
              <span class="active-dot-pill teacher-dot"><span class="pulse-dot"></span> Active View</span>
            }
          </div>
          <span class="nav-sub">Section Incharge allocation &amp; roll-call coverage</span>
        </div>
        @if (unassignedClassTeachersCount > 0) {
          <span class="nav-badge alert">
            <mat-icon>error_outline</mat-icon>
            <span>{{ unassignedClassTeachersCount }} Pending</span>
          </span>
        }
        @if (classTeachersMatrix.length > 0 && unassignedClassTeachersCount === 0) {
          <span class="nav-badge success">
            <mat-icon>verified</mat-icon>
            <span>100% Assigned</span>
          </span>
        }
      </button>

      <button type="button" class="primary-nav-btn" [class.active]="mainTab === 'TIMETABLE'" (click)="setMainTab('TIMETABLE')">
        <div class="nav-icon-box timetable-box">
          <mat-icon>calendar_view_week</mat-icon>
        </div>
        <div class="nav-btn-info">
          <div class="nav-title-row">
            <span class="nav-title">School Subject Allocation &amp; Routine</span>
            @if (mainTab === 'TIMETABLE') {
              <span class="active-dot-pill"><span class="pulse-dot"></span> Active View</span>
            }
          </div>
          <span class="nav-sub">Class teaching periods, weekly routine &amp; subject teachers</span>
        </div>
      </button>
    </div>
  }

  @if (mainTab === 'TIMETABLE') {
    <!-- Batch & Class Coverage Overview Banner -->
    @if (canManage && batchCoverage) {
      <div class="coverage-alert-banner">
        <div class="coverage-info">
          <div class="coverage-icon-badge" [class.badge-warning]="scopeCoverageData.unassigned > 0">
            <mat-icon>{{scopeCoverageData.unassigned > 0 ? 'warning_amber' : 'verified'}}</mat-icon>
          </div>
          <div>
            <div class="coverage-title">
              <span>{{scopeCoverageData.title}}: <strong>{{scopeCoverageData.percentage}}%</strong></span>
              <span class="coverage-counts">({{scopeCoverageData.assigned}} / {{scopeCoverageData.total}} Assigned)</span>
            </div>
            @if (scopeCoverageData.unassigned > 0) {
              <p class="coverage-desc">
                {{scopeCoverageData.unassigned}} teaching {{scopeCoverageData.unassigned === 1 ? 'unit has' : 'units have'}} no faculty assigned yet.
              </p>
            }
            @if (scopeCoverageData.unassigned === 0) {
              <p class="coverage-desc success">
                All {{scopeCoverageData.total}} teaching units in this scope have assigned teachers!
              </p>
            }
          </div>
        </div>
        @if (scopeCoverageData.unassigned > 0) {
          <div class="coverage-actions">
            <button class="toggle-unassigned-btn" (click)="showUnassigned = !showUnassigned" matButton="filled">
              <mat-icon>{{showUnassigned ? 'expand_less' : 'expand_more'}}</mat-icon>
              {{showUnassigned ? 'Hide' : 'View ' + scopeCoverageData.unassigned + ' Unassigned'}}
            </button>
          </div>
        }
      </div>
    }
    <!-- Smart Unassigned Batches Hub -->
    @if (canManage && showUnassigned && batchCoverage && batchCoverage.unassignedBatches.length > 0) {
      <div class="unassigned-hub">
        <!-- Hub Header -->
        <div class="hub-header">
          <div class="hub-header-left">
            <div class="hub-icon-badge">
              <mat-icon>pending_actions</mat-icon>
            </div>
            <div class="hub-title-group">
              <div class="hub-title-row">
                <h3 class="hub-title">{{ isCoachingScope ? 'Batches Awaiting Teacher Assignment' : 'Classes & Sections Awaiting Teacher Assignment' }}</h3>
                <span class="hub-count-badge">{{filteredUnassignedBatches.length}} of {{scopedUnassignedSource.length}} {{ unitPluralLabel }}</span>
                @if (totalUnassignedStudents > 0) {
                  <span class="hub-students-badge">
                    <mat-icon>groups</mat-icon> {{totalUnassignedStudents}} Students Impacted
                  </span>
                }
              </div>
              <p class="hub-subtitle">Filter, search, and instantly assign {{ isCoachingScope ? 'batches' : 'classes & sections' }} to teachers with automatic timetable slot loading.</p>
            </div>
          </div>
          <div class="hub-header-controls">
            <!-- View Mode: Cards vs Table -->
            <div class="view-mode-toggles">
              <button type="button" class="mode-btn" [class.active]="unassignedViewMode === 'cards'" (click)="unassignedViewMode = 'cards'" matTooltip="Card Grid View" matButton="filled">
                <mat-icon>grid_view</mat-icon>
                <span class="mode-text">Cards</span>
              </button>
              <button type="button" class="mode-btn" [class.active]="unassignedViewMode === 'table'" (click)="unassignedViewMode = 'table'" matTooltip="Compact Table View" matButton="filled">
                <mat-icon>view_list</mat-icon>
                <span class="mode-text">Table</span>
              </button>
            </div>
            <button class="hub-close-btn" (click)="showUnassigned = false" matTooltip="Hide this tray" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>
        <!-- Smart Filter & Search Toolbar -->
        <div class="hub-toolbar">
          <div class="search-box">
            <mat-icon class="search-icon">search</mat-icon>
            <input type="text" [(ngModel)]="unassignedSearch" (ngModelChange)="onUnassignedFilterChange()" [placeholder]="isCoachingScope ? 'Search by batch name, code, or subject (e.g. NEET, 12, Physics)...' : 'Search by class, section, or subject (e.g. LKG, UKG, Maths)...'" />
            @if (unassignedSearch) {
              <button type="button" class="clear-search-btn" (click)="unassignedSearch = ''; onUnassignedFilterChange()" mat-icon-button>
                <mat-icon>close</mat-icon>
              </button>
            }
          </div>
          <div class="toolbar-dropdowns">
            <!-- Class Filter -->
            <div class="filter-select-wrapper">
              <label class="dropdown-label"><mat-icon>school</mat-icon> Class:</label>
              <select [(ngModel)]="unassignedClassFilter" (change)="onUnassignedFilterChange()" class="clean-select">
                @for (opt of classFilterOptions; track opt) {
                  <option [value]="opt.id">{{opt.label}}</option>
                }
              </select>
            </div>
            <!-- Sort By -->
            <div class="filter-select-wrapper">
              <label class="dropdown-label"><mat-icon>sort</mat-icon> Sort:</label>
              <select [(ngModel)]="unassignedSortBy" (change)="onUnassignedFilterChange()" class="clean-select">
                <option value="name-asc">Name (A → Z)</option>
                <option value="name-desc">Name (Z → A)</option>
                <option value="subject">Subject</option>
                <option value="students-desc">Students (High to Low)</option>
              </select>
            </div>
            <!-- Reset Button -->
            @if (isFilterActive) {
              <button type="button" class="reset-filter-btn app-button-cancel" (click)="resetUnassignedFilters()" matButton="filled">
                <mat-icon>filter_alt_off</mat-icon> Reset
              </button>
            }
          </div>
        </div>
        <!-- Subject Filter Tabs / Chips Bar -->
        @if (unassignedSubjectTabs.length > 1) {
          <div class="subject-chips-bar">
            <div class="chips-scroll-container">
              @for (tab of unassignedSubjectTabs; track tab) {
                <button type="button"
                  class="subject-chip-btn"
                  [class.active]="unassignedSubjectFilter === tab.name"
                  (click)="setSubjectFilter(tab.name)" matButton="filled">
                  <span class="chip-name">{{tab.name}}</span>
                  <span class="chip-count">{{tab.count}}</span>
                </button>
              }
            </div>
          </div>
        }
        <!-- Active Faculty Context Hint -->
        @if (selectedTeacher) {
          <div class="active-teacher-context">
            <div class="context-content">
              <mat-icon class="context-icon">person</mat-icon>
              <span>Selected Faculty: <strong>{{selectedTeacher.fullName}}</strong> ({{selectedTeacher.employeeCode}}). Click <em>"Assign to {{selectedTeacher.fullName}}"</em> to load this {{ unitLabel | lowercase }} into the assignment schedule builder below.</span>
            </div>
          </div>
        }
        @if (!selectedTeacher) {
          <div class="active-teacher-context hint">
            <div class="context-content">
              <mat-icon class="context-icon">lightbulb</mat-icon>
              <span>No faculty selected yet. Click <strong>"Assign Faculty"</strong> on any {{ unitLabel | lowercase }} to choose a teacher, or pick one from the teacher selector below.</span>
            </div>
          </div>
        }
        <!-- Body View 1: Cards Grid -->
        @if (unassignedViewMode === 'cards' && pagedUnassignedBatches.length > 0) {
          <div class="cards-grid-container">
            @for (ub of pagedUnassignedBatches; track ub) {
              <div class="smart-batch-card">
                <div class="card-top">
                  <div class="card-badges-left">
                    <span class="scope-category-tag" [class.school]="ub.category === 'School'" [class.coaching]="ub.category !== 'School'">
                      <mat-icon>{{ub.category === 'School' ? 'account_balance' : 'biotech'}}</mat-icon>
                      {{ub.category === 'School' ? 'School Class' : 'Coaching Batch'}}
                    </span>
                    <span class="subject-badge" [ngStyle]="{ 'background-color': getSubjectBadgeStyle(ub.subject).bg, 'color': getSubjectBadgeStyle(ub.subject).color, 'border': '1px solid ' + getSubjectBadgeStyle(ub.subject).border }">
                      {{ub.subject || 'General'}}
                    </span>
                  </div>
                  <span class="status-pill"><mat-icon>schedule</mat-icon> Unassigned</span>
                </div>
                <div class="card-mid">
                  <h4 class="batch-name" [matTooltip]="ub.name">{{ub.name}}</h4>
                  <div class="batch-meta">
                    <span class="meta-item students-tag" [class.zero-students]="!ub.studentCount">
                      <mat-icon>groups</mat-icon> {{ub.studentCount || 0}} Students
                    </span>
                    @if (ub.academicYear) {
                      <span class="meta-item year-tag">
                        <mat-icon>calendar_today</mat-icon> {{ub.academicYear}}
                      </span>
                    }
                  </div>
                </div>
                <div class="card-bottom">
                  @if (selectedTeacher) {
                    <button color="primary" class="assign-action-btn" (click)="quickAssignBatch(ub)" matTooltip="Assign this batch to {{selectedTeacher.fullName}}" matButton="filled">
                      <mat-icon>add</mat-icon> Assign to {{selectedTeacher.fullName | slice:0:14}}
                    </button>
                  }
                  @if (!selectedTeacher) {
                    <button color="primary" class="assign-action-btn" (click)="openQuickAssignModal(ub)" matTooltip="Choose a teacher to assign this batch" matButton="filled">
                      <mat-icon>person_add</mat-icon> Assign Faculty
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        }
        <!-- Body View 2: Compact Table -->
        @if (unassignedViewMode === 'table' && pagedUnassignedBatches.length > 0) {
          <div class="table-container">
            <table class="compact-unassigned-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>{{ isCoachingScope ? 'Batch / Class Name' : 'Class / Section Name' }}</th>
                  <th>Subject</th>
                  <th>Enrolled Students</th>
                  <th>Academic Year</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (ub of pagedUnassignedBatches; track ub) {
                  <tr>
                    <td>
                      <span class="scope-category-tag" [class.school]="ub.category === 'School'" [class.coaching]="ub.category !== 'School'">
                        <mat-icon>{{ub.category === 'School' ? 'account_balance' : 'biotech'}}</mat-icon>
                        {{ub.category === 'School' ? 'School' : 'Coaching'}}
                      </span>
                    </td>
                    <td class="batch-col">
                      <strong>{{ub.name}}</strong>
                    </td>
                    <td>
                      <span class="subject-badge" [ngStyle]="{ 'background-color': getSubjectBadgeStyle(ub.subject).bg, 'color': getSubjectBadgeStyle(ub.subject).color, 'border': '1px solid ' + getSubjectBadgeStyle(ub.subject).border }">
                        {{ub.subject || 'General'}}
                      </span>
                    </td>
                    <td>
                      <span class="students-tag" [class.zero-students]="!ub.studentCount">
                        <mat-icon>groups</mat-icon> {{ub.studentCount || 0}} students
                      </span>
                    </td>
                    <td>
                      <span class="year-text">{{ub.academicYear || 'Current'}}</span>
                    </td>
                    <td class="action-col">
                      @if (selectedTeacher) {
                        <button color="primary" class="table-assign-btn" (click)="quickAssignBatch(ub)" matButton="filled">
                          <mat-icon>add</mat-icon> Assign
                        </button>
                      }
                      @if (!selectedTeacher) {
                        <button color="primary" class="table-assign-btn" (click)="openQuickAssignModal(ub)" matButton="filled">
                          <mat-icon>person_add</mat-icon> Assign
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <!-- Empty State when filter yields 0 -->
        @if (filteredUnassignedBatches.length === 0) {
          <div class="hub-empty-state">
            <mat-icon class="empty-icon">search_off</mat-icon>
            <h4>No Unassigned {{ unitPluralLabel }} Found</h4>
            <p>No {{ unitPluralLabel | lowercase }} match the search term "{{unassignedSearch}}" or the selected filters.</p>
            <button color="primary" (click)="resetUnassignedFilters()" matButton="filled">
              <mat-icon>refresh</mat-icon> Reset Filters
            </button>
          </div>
        }
        <!-- Hub Footer Pagination -->
        @if (filteredUnassignedBatches.length > 0) {
          <div class="hub-footer">
            <div class="footer-left">
              <span class="page-info">
                Showing <strong>{{unassignedStartIndex + 1}} – {{unassignedEndIndex}}</strong> of <strong>{{filteredUnassignedBatches.length}}</strong> {{ unitPluralLabel | lowercase }}
              </span>
              <div class="page-size-selector">
                <label>Page Size:</label>
                <button type="button" class="size-btn" [class.active]="unassignedPageSize === 9" (click)="setPageSize(9)" matButton="filled">9</button>
                <button type="button" class="size-btn" [class.active]="unassignedPageSize === 18" (click)="setPageSize(18)" matButton="filled">18</button>
                <button type="button" class="size-btn" [class.active]="unassignedPageSize === 0" (click)="setPageSize(0)" matButton="filled">All ({{filteredUnassignedBatches.length}})</button>
              </div>
            </div>
            @if (unassignedPageSize > 0 && totalUnassignedPages > 1) {
              <div class="pagination-controls">
                <button [disabled]="unassignedPage === 1" (click)="setUnassignedPage(unassignedPage - 1)" matTooltip="Previous page" mat-icon-button>
                  <mat-icon>chevron_left</mat-icon>
                </button>
                <span class="page-current">Page {{unassignedPage}} of {{totalUnassignedPages}}</span>
                <button [disabled]="unassignedPage>= totalUnassignedPages" (click)="setUnassignedPage(unassignedPage + 1)" matTooltip="Next page" mat-icon-button>
                  <mat-icon>chevron_right</mat-icon>
                </button>
              </div>
            }
          </div>
        }
      </div>
    }
    <!-- Teacher Selector (Teaching Faculty only) -->
    <app-teacher-selector [preSelectId]="preSelectId" [staffTypeFilter]="'Teaching'" [selfOnly]="!canManage" [preloadedTeachers]="allTeachers" (teacherSelected)="onTeacherSelected($event)"></app-teacher-selector>
    @if (loading) {
      <mat-progress-bar mode="indeterminate"></mat-progress-bar>
    }
    @if (!selectedTeacher) {
      <div class="no-selection">
        <mat-icon>person_search</mat-icon>
        <p>Select a teacher above to view existing {{ isCoachingScope ? 'batch assignments' : 'class & subject allocations' }} or configure weekly timetable.</p>
      </div>
    }
    @if (selectedTeacher) {
      <div class="teacher-view-wrapper">
        <!-- Header with Action Button & View Toggles -->
        <div class="section-header">
          <div class="teacher-title-box">
            <h3>{{selectedTeacher.fullName}}'s Schedule</h3>
            @if (assignments.length > 0) {
              <span class="badge-count">
                {{assignments.length}} {{assignments.length === 1 ? 'Allocation' : 'Allocations'}} Active
              </span>
            }
            @if (assignments.length > 0) {
              <span class="badge-workload">
                {{totalClassesPerWeek}} Classes / Wk
              </span>
            }
          </div>
          <div class="header-action-group">
            <!-- View Switcher -->
            <div class="view-toggle-bar">
              <button type="button" class="view-toggle-btn" [class.active]="activeView === 'cards'" (click)="activeView = 'cards'" matButton="filled">
                <mat-icon>grid_view</mat-icon>
                <span>Class Allocations ({{assignments.length}})</span>
              </button>
              <button type="button" class="view-toggle-btn" [class.active]="activeView === 'timetable'" (click)="activeView = 'timetable'" matButton="filled">
                <mat-icon>calendar_view_week</mat-icon>
                <span>Weekly Timetable</span>
              </button>
            </div>
            <button class="print-btn" (click)="printTimetable()" [disabled]="assignments.length === 0" matTooltip="Print or Export Faculty Weekly Routine" matButton="filled">
              <mat-icon>print</mat-icon>
              <span class="btn-text">Print Routine</span>
            </button>
            @if (canManage) {
              <button color="primary" class="toggle-btn" (click)="toggleForm()" matButton="filled">
                <mat-icon>{{showForm ? 'close' : 'add'}}</mat-icon>
                <span class="btn-text">{{showForm ? 'Cancel' : 'Assign Class & Subject'}}</span>
              </button>
            }
          </div>
        </div>
        <!-- Dynamic Multi-Row Assignment Builder Form -->
        @if (showForm) {
          <div class="assign-form-container mat-elevation-z2" id="assignBuilder">
            <div class="form-banner">
              <div class="banner-title">
                <mat-icon color="primary">tune</mat-icon>
                <div>
                  <strong>Smart Class & Subject Allocation Builder</strong>
                  <p>Configure weekly teaching periods, routines, and subjects for this teacher.</p>
                </div>
              </div>
              @if (formClassesPerWeek > 0) {
                <div class="workload-live-badge">
                  <mat-icon>insights</mat-icon>
                  <span>Load: <strong>{{formClassesPerWeek}} classes / week</strong> (~{{formHoursPerWeek}} hrs)</span>
                </div>
              }
            </div>
            <!-- Slots List -->
            <div class="slots-list">
              @for (slot of slots; track slot; let i = $index) {
                <div class="slot-card">
                  <div class="slot-card-header">
                    <div class="slot-tag">
                      <span class="slot-index">Slot #{{i + 1}}</span>
                      <span class="slot-scope-tag">
                        <mat-icon>school</mat-icon> School Class
                      </span>
                      <span class="slot-summary-text">
                        {{getSlotSummary(slot)}}
                      </span>
                    </div>
                    @if (slots.length > 1) {
                      <button color="warn" (click)="removeSlot(i)" matTooltip="Remove this slot" mat-icon-button>
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    }
                  </div>
                  <div class="slot-body">
                    <!-- School Class + Section + Subject Allocation -->
                    <div class="slot-row">
                      <mat-form-field appearance="outline" class="field-class">
                        <mat-label>Select School Class *</mat-label>
                        <mat-select [(ngModel)]="slot.classId" (selectionChange)="onClassChanged(slot)">
                          @for (c of schoolClasses; track c) {
                            <mat-option [value]="c.id">
                              <strong>{{c.name}}</strong> @if (c.code) {
                              <span class="opt-subject">({{c.code}})</span>
                            }
                          </mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="field-section">
                      <mat-label>Select Section *</mat-label>
                      <mat-select [(ngModel)]="slot.sectionId" (selectionChange)="onSectionChanged(slot)">
                        @for (sec of getSectionsForClass(slot.classId); track sec) {
                          <mat-option [value]="sec.id">
                            <strong>{{sec.name}}</strong> <span class="opt-subject">({{sec.studentCount || 0}} students)</span>
                          </mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="field-subject">
                      <mat-label>Teaching Subject *</mat-label>
                      <mat-select [(ngModel)]="slot.subject" (selectionChange)="onSubjectChanged(slot)" placeholder="Select Subject">
                        @for (sub of subjects; track sub) {
                          <mat-option [value]="sub.name">
                            <span class="sub-name">{{sub.name}}</span>
                            @if (sub.code) {
                              <span class="sub-code">[{{sub.code}}]</span>
                            }
                          </mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  </div>
                <!-- Row 2: Days of Week (Quick Presets + Day Pills) -->
                <div class="slot-section material-schedule-section">
                  <div class="section-label-bar">
                    <div class="section-title-wrap">
                      <div class="section-icon-box">
                        <mat-icon>calendar_month</mat-icon>
                      </div>
                      <label class="section-label">Routine Days <span class="required-star">*</span></label>
                    </div>
                    @if (slot.selectedDays.length > 0) {
                      <span class="days-preview-badge">
                        <mat-icon>event_available</mat-icon>
                        <span>Selected: <strong>{{slot.selectedDays.join(', ')}}</strong> ({{slot.selectedDays.length}} days/wk)</span>
                      </span>
                    }
                    @if (slot.selectedDays.length === 0) {
                      <span class="days-preview-badge empty">
                        <mat-icon>event_busy</mat-icon>
                        <span>No days selected yet</span>
                      </span>
                    }
                  </div>

                  <!-- Quick Presets -->
                  <div class="presets-row">
                    <span class="preset-title"><mat-icon>bolt</mat-icon> Quick Presets:</span>
                    <button type="button" class="preset-pill" (click)="applyDayPreset(slot, 'MWF')"
                      [class.preset-active]="isPresetActive(slot,'MWF')">
                      {{ activeSchedulePresets.oddLabel }}
                    </button>
                    <button type="button" class="preset-pill" (click)="applyDayPreset(slot, 'TTS')"
                      [class.preset-active]="isPresetActive(slot,'TTS')">
                      {{ activeSchedulePresets.evenLabel }}
                    </button>
                    <button type="button" class="preset-pill" (click)="applyDayPreset(slot, 'DAILY')"
                      [class.preset-active]="isPresetActive(slot, 'DAILY')">
                      Daily ({{ activeWorkingRangeLabel }})
                    </button>
                    <button type="button" class="preset-pill" (click)="applyDayPreset(slot, 'WEEKEND')"
                      [class.preset-active]="isPresetActive(slot, 'WEEKEND')">
                      {{ activeSchedulePresets.fiveDayLabel }}
                    </button>
                    <button type="button" class="preset-pill" (click)="applyDayPreset(slot, 'ALL')"
                      [class.preset-active]="isPresetActive(slot,'ALL')">
                      {{ allDays.length === 7 ? 'All 7 Days' : ('All ' + allDays.length + ' Working Days') }}
                    </button>
                    @if (slot.selectedDays.length > 0) {
                      <button type="button" class="preset-pill clear-pill" (click)="clearDays(slot)">
                        <mat-icon>close</mat-icon> Clear
                      </button>
                    }
                  </div>

                  <!-- Interactive Day Pills -->
                  <div class="day-pills-row">
                    @for (day of allDays; track day) {
                      <button type="button"
                        class="day-circle"
                        [class.day-selected]="isDaySelected(slot, day)"
                        (click)="toggleDay(slot, day)">
                        <span class="day-text">{{day}}</span>
                        @if (isDaySelected(slot, day)) {
                          <mat-icon class="day-check">check</mat-icon>
                        }
                      </button>
                    }
                  </div>
                </div>

                <!-- Row 3: Time Slot Selector (Popular Slots + Custom Start/End) -->
                <div class="slot-section material-schedule-section">
                  <div class="section-label-bar">
                    <div class="section-title-wrap">
                      <div class="section-icon-box time-icon-box">
                        <mat-icon>schedule</mat-icon>
                      </div>
                      <label class="section-label">Teaching Time Slot <span class="required-star">*</span></label>
                    </div>
                    <div class="mode-toggles">
                      <button type="button" class="mode-btn"
                        [class.mode-btn-active]="slot.timeSlotMode === 'preset'"
                        (click)="setTimeSlotMode(slot, 'preset')">
                        <mat-icon>view_module</mat-icon> Standard Presets
                      </button>
                      <button type="button" class="mode-btn"
                        [class.mode-btn-active]="slot.timeSlotMode === 'custom'"
                        (click)="setTimeSlotMode(slot, 'custom')">
                        <mat-icon>tune</mat-icon> Custom Time
                      </button>
                    </div>
                  </div>

                  <!-- Mode A: Common Shift Chips -->
                  @if (slot.timeSlotMode === 'preset') {
                    <div class="preset-slots-grid">
                      @for (ps of popularTimeSlots; track ps) {
                        <button type="button"
                          class="time-chip"
                          [class.time-chip-selected]="slot.presetSlot === ps.value"
                          [class.time-chip-busy]="!!getPresetBusyReason(slot, ps.value)"
                          [matTooltip]="getPresetBusyReason(slot, ps.value) || 'Available teaching time slot'"
                          (click)="selectPresetSlot(slot, ps.value)">
                          <div class="chip-icon-wrap">
                            <mat-icon class="chip-icon">access_time</mat-icon>
                          </div>
                          <div class="chip-info">
                            <span class="chip-label">{{ps.value}}</span>
                            <span class="chip-duration">
                              {{ps.duration}}
                              @if (getPresetBusyReason(slot, ps.value)) {
                                &bull; <strong class="busy-tag-txt">Assigned</strong>
                              }
                            </span>
                          </div>
                          @if (slot.presetSlot === ps.value) {
                            <mat-icon class="chip-check">check_circle</mat-icon>
                          }
                        </button>
                      }
                    </div>
                  }

                  <!-- Mode B: Custom Start & End Time Picker -->
                  @if (slot.timeSlotMode === 'custom') {
                    <div class="custom-time-row">
                      <div class="time-input-group">
                        <label>Start Time (शुरुआती समय)</label>
                        <input type="time" class="time-native-input" [(ngModel)]="slot.startTime" (change)="onCustomTimeChange(slot)">
                      </div>
                      <span class="time-sep"><mat-icon>arrow_forward</mat-icon></span>
                      <div class="time-input-group">
                        <label>End Time (समाप्ति समय)</label>
                        <input type="time" class="time-native-input" [(ngModel)]="slot.endTime" (change)="onCustomTimeChange(slot)">
                      </div>
                      <div class="duration-badge">
                        <mat-icon>timelapse</mat-icon>
                        <span>Duration: <strong>{{getCustomDuration(slot)}}</strong></span>
                      </div>
                    </div>
                  }
                </div>
                <!-- Clash Warning Alert Box -->
                @if (slot.clashWarning) {
                  <div class="clash-alert-box">
                    <div class="alert-content">
                      <mat-icon color="warn">warning</mat-icon>
                      <div>
                        <strong>Schedule Clash Detected:</strong>
                        <p>{{slot.clashWarning}}</p>
                      </div>
                    </div>
                    <div class="clash-override-action">
                      <mat-checkbox [(ngModel)]="slot.allowClashOverride" color="primary">
                        This is a <strong>Combined / Merged {{ unitLabel }}</strong> (Assign anyway)
                      </mat-checkbox>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
        <!-- Add Another Slot Button & Form Actions -->
        <div class="form-footer">
          <button color="primary" class="add-slot-btn" (click)="addSlot()" matButton="filled">
            <mat-icon>add_circle_outline</mat-icon>
            {{ isCoachingScope ? 'Add Another Batch Slot' : 'Add Another Class Period' }}
          </button>
          <div class="action-buttons">
            <button (click)="showForm = false" matButton="filled" class="app-button-cancel">Cancel</button>
            <button color="primary" class="save-all-btn app-button-save" (click)="saveAllSlots()" [disabled]="saving || !isFormValid()" matButton="filled">
              <mat-icon>{{saving ? 'hourglass_empty' : 'save'}}</mat-icon>
              {{slots.length > 1 ? ('Save All ' + slots.length + ' ' + (isCoachingScope ? 'Batches' : 'Periods')) : assignActionLabel}}
            </button>
          </div>
        </div>
      </div>
    }
    <!-- VIEW 1: Assigned Batches Cards Grid -->
    @if (activeView === 'cards') {
      <div class="assignments-section">
        @if (filteredActiveAssignments.length > 0) {
          <div class="assignments-grid">
            @for (a of filteredActiveAssignments; track a.id; let idx = $index) {
              <mat-card class="assign-card mat-elevation-z2">
                <div class="card-status-strip"></div>
                <div class="card-content-wrap">
                  <div class="period-sequence-bar">
                    <div class="psb-left">
                      <span class="period-num-pill">P{{ idx + 1 }}</span>
                      @if (a.timeSlot) {
                        <span class="period-time-pill">
                          <mat-icon>schedule</mat-icon>
                          <span>{{ a.timeSlot }}</span>
                        </span>
                      }
                    </div>
                    @if (canManage) {
                      <button color="warn" class="remove-btn" (click)="removeAssignment(a.id)"
                        matTooltip="Remove this class allocation" mat-icon-button>
                        <mat-icon>delete_outline</mat-icon>
                      </button>
                    }
                  </div>
                  <div class="assign-header">
                    <div class="batch-title-row">
                      <mat-icon class="batch-icon">{{a.classId ? 'account_balance' : 'biotech'}}</mat-icon>
                      <div>
                        <div class="title-with-tag">
                          <strong class="batch-name">{{a.batchName}}</strong>
                          <span class="scope-mini-pill" [class.school]="a.classId" [class.coaching]="!a.classId">
                            {{a.classId ? 'School' : 'Coaching'}}
                          </span>
                        </div>
                        <div class="subject-chips-list">
                          @for (sub of splitSubjects(a.subject); track sub) {
                            <span class="subj-badge">
                              {{sub}}
                            </span>
                          }
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="assign-details-grid">
                    @if (a.daysOfWeek) {
                      <div class="detail-item">
                        <mat-icon>date_range</mat-icon>
                        <span><strong>Days:</strong> {{a.daysOfWeek}}</span>
                      </div>
                    }
                    <div class="detail-item">
                      <mat-icon>event_available</mat-icon>
                      <span><strong>Assigned:</strong> {{a.assignedAt | date:'dd MMM yyyy'}}</span>
                    </div>
                  </div>
                </div>
              </mat-card>
            }
          </div>
        }
        <!-- Empty State -->
        @if (assignments.length === 0 && !loading && !showForm) {
          <div class="empty-state">
            <mat-icon class="empty-icon">calendar_month</mat-icon>
            <h3>No {{ isCoachingScope ? 'Batches' : 'Classes & Subjects' }} Assigned Yet</h3>
            <p>{{selectedTeacher.fullName}} currently has no active {{ isCoachingScope ? 'batch assignments' : 'class & subject allocations' }}. Click "{{ assignActionLabel }}" above to configure routine schedule.</p>
            @if (canManage) {
              <button color="primary" (click)="showForm = true" matButton="filled">
                <mat-icon>add</mat-icon> {{ assignActionLabel }}
              </button>
            }
          </div>
        }
      </div>
    }
    <!-- VIEW 2: Interactive Weekly Timetable Grid -->
    @if (activeView === 'timetable') {
      <div class="timetable-section">
        <div class="timetable-header-card">
          <div class="tt-header-left">
            <mat-icon>event_note</mat-icon>
            <div>
              <h4>{{selectedTeacher.fullName}} - Weekly Schedule Routine</h4>
              <span class="tt-sub">{{totalClassesPerWeek}} Classes / Week • Approx {{totalHoursPerWeek}} Teaching Hours</span>
            </div>
          </div>
          <button class="print-inner-btn" (click)="printTimetable()" matButton="filled">
            <mat-icon>print</mat-icon> Print Routine
          </button>
        </div>
        <div class="timetable-table-container">
          <table class="timetable-table">
            <thead>
              <tr>
                <th class="time-header-col">Time Slot</th>
                @for (day of allDays; track day) {
                  <th [class.today-col]="isToday(day)">
                    <div class="th-day-name">{{day}}</div>
                    <div class="th-day-count">{{getDayClassesCount(day)}} Classes</div>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (slot of activeTimetableSlots; track slot) {
                <tr>
                  <td class="time-cell">
                    <div class="time-slot-label">{{slot}}</div>
                  </td>
                  @for (day of allDays; track day) {
                    <td class="schedule-cell" [class.today-cell]="isToday(day)">
                      @for (a of getAssignmentsForCell(day, slot); track a) {
                        <div class="tt-class-chip" [class.school-tt-chip]="a.classId" [class.coaching-tt-chip]="!a.classId">
                          <div class="tt-scope-tag">{{a.classId ? '🏫 School' : '🎯 Coaching'}}</div>
                          <div class="tt-batch-name">{{a.batchName}}</div>
                          <div class="tt-subject-name">{{a.subject}}</div>
                        </div>
                      }
                      @if (getAssignmentsForCell(day, slot).length === 0) {
                        <div class="tt-empty-slot">
                          -
                        </div>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  </div>
}
<!-- PRINTABLE ONLY CONTAINER -->
@if (selectedTeacher) {
  <div class="printable-timetable-sheet" id="printable-routine">
    <div class="print-header">
      <div class="print-institute">
        <h2>{{ authService.getInstituteName() }}</h2>
        <p>Faculty Weekly Routine &amp; Timetable ({{ activeWorkingRangeLabel }})</p>
      </div>
      <div class="print-teacher-info">
        <h3>{{selectedTeacher.fullName}} ({{selectedTeacher.employeeCode}})</h3>
        <p><strong>Specialization:</strong> {{selectedTeacher.specialization || 'General'}} | <strong>Phone:</strong> {{selectedTeacher.phoneNumber}}</p>
        <p><strong>Total Weekly Load:</strong> {{totalClassesPerWeek}} Classes / Week (~{{totalHoursPerWeek}} Hours)</p>
      </div>
    </div>
    <table class="print-table">
      <thead>
        <tr>
          <th>Time Slot</th>
          @for (day of allDays; track day) {
            <th>{{day}}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (slot of activeTimetableSlots; track slot) {
          <tr>
            <td class="print-time-col">{{slot}}</td>
            @for (day of allDays; track day) {
              <td class="print-cell">
                @for (a of getAssignmentsForCell(day, slot); track a) {
                  <div class="print-class-card">
                    <strong>{{a.batchName}}</strong>
                    <span>{{a.subject}}</span>
                  </div>
                }
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
    <div class="print-footer">
      <p>Generated via {{ authService.getInstituteName() }} ERP on {{todayDate | date:'dd MMM yyyy, hh:mm a'}}</p>
    </div>
  </div>
}
}

<!-- ================= TAB 2: SCHOOL CLASS TEACHERS (कक्षा अध्यापक) ================= -->
@if (mainTab === 'CLASS_TEACHER') {
  <!-- Coverage Overview Stat Cards -->
  <div class="ct-stats-grid">
    <div class="ct-stat-card">
      <div class="stat-icon-wrap icon-blue">
        <mat-icon>school</mat-icon>
      </div>
      <div class="stat-content">
        <span class="stat-val">{{ matrixUniqueClasses.length }}</span>
        <span class="stat-lbl">School Classes</span>
      </div>
    </div>
    <div class="ct-stat-card">
      <div class="stat-icon-wrap icon-purple">
        <mat-icon>meeting_room</mat-icon>
      </div>
      <div class="stat-content">
        <span class="stat-val">{{ classTeachersMatrix.length }}</span>
        <span class="stat-lbl">Total Sections</span>
      </div>
    </div>
    <div class="ct-stat-card">
      <div class="stat-icon-wrap icon-green">
        <mat-icon>verified_user</mat-icon>
      </div>
      <div class="stat-content">
        <div class="stat-val-row">
          <span class="stat-val">{{ assignedClassTeachersCount }}</span>
          <span class="coverage-pct-pill">{{ classTeachersCoveragePercent }}%</span>
        </div>
        <span class="stat-lbl">Sections with Faculty</span>
      </div>
    </div>
    <div class="ct-stat-card" [class.highlight-warn]="unassignedClassTeachersCount > 0">
      <div class="stat-icon-wrap icon-amber">
        <mat-icon>{{ unassignedClassTeachersCount > 0 ? 'warning_amber' : 'check_circle' }}</mat-icon>
      </div>
      <div class="stat-content">
        <span class="stat-val">{{ unassignedClassTeachersCount }}</span>
        <span class="stat-lbl">{{ unassignedClassTeachersCount > 0 ? 'Unassigned (Needs Action)' : 'All Covered!' }}</span>
      </div>
    </div>
    <div class="ct-stat-card">
      <div class="stat-icon-wrap icon-teal">
        <mat-icon>groups</mat-icon>
      </div>
      <div class="stat-content">
        <span class="stat-val">{{ totalSchoolStudentsCount }}</span>
        <span class="stat-lbl">School Students</span>
      </div>
    </div>
  </div>
  <!-- Filter & Toolbar -->
  <div class="ct-toolbar-card mat-elevation-z1">
    <div class="ct-search-box">
      <mat-icon class="search-icon">search</mat-icon>
      <input type="text" [(ngModel)]="matrixSearch" (ngModelChange)="applyMatrixFilters()" placeholder="Search class, section, teacher name or code (e.g. 10th, Sharma, EMP001)..." />
      @if (matrixSearch) {
        <button type="button" class="clear-btn" (click)="matrixSearch = ''; applyMatrixFilters()" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      }
    </div>
    <div class="ct-filters">
      <!-- Class Filter -->
      <div class="filter-group">
        <label><mat-icon>school</mat-icon> Class:</label>
        <select [(ngModel)]="matrixClassFilter" (ngModelChange)="applyMatrixFilters()" class="ct-select">
          <option value="ALL">All Classes ({{ matrixUniqueClasses.length }})</option>
          @for (c of matrixUniqueClasses; track c) {
            <option [value]="c.id">{{ c.name }}</option>
          }
        </select>
      </div>
      <!-- Status Filter -->
      <div class="filter-group">
        <label><mat-icon>filter_list</mat-icon> Status:</label>
        <select [(ngModel)]="matrixStatusFilter" (ngModelChange)="applyMatrixFilters()" class="ct-select">
          <option value="ALL">All Sections ({{ classTeachersMatrix.length }})</option>
          <option value="ASSIGNED">Assigned Only ({{ assignedClassTeachersCount }})</option>
          <option value="UNASSIGNED">Unassigned Only ({{ unassignedClassTeachersCount }})</option>
        </select>
      </div>
      <!-- View Mode Switcher -->
      <div class="view-mode-buttons">
        <button type="button" class="v-btn" [class.active]="matrixViewMode === 'cards'" (click)="matrixViewMode = 'cards'" matTooltip="3-Column All Sections Grid" matButton="filled">
          <mat-icon>grid_view</mat-icon>
          <span class="v-btn-text">3 Columns</span>
        </button>
        <button type="button" class="v-btn" [class.active]="matrixViewMode === 'grouped'" (click)="matrixViewMode = 'grouped'" matTooltip="Grouped by Class" matButton="filled">
          <mat-icon>view_agenda</mat-icon>
          <span class="v-btn-text">By Class</span>
        </button>
        <button type="button" class="v-btn" [class.active]="matrixViewMode === 'table'" (click)="matrixViewMode = 'table'" matTooltip="Compact Matrix Table" matButton="filled">
          <mat-icon>view_list</mat-icon>
          <span class="v-btn-text">Table</span>
        </button>
      </div>
      <button (click)="loadClassTeachersMatrix()" matTooltip="Refresh Matrix" class="refresh-btn" mat-icon-button>
        <mat-icon>refresh</mat-icon>
      </button>
    </div>
  </div>
  @if (matrixLoading) {
    <mat-progress-bar mode="indeterminate"></mat-progress-bar>
  }
  <!-- 3-COLUMN UNIFIED CARDS VIEW (All Sections) -->
  @if (matrixViewMode === 'cards' && !matrixLoading && filteredMatrix.length > 0) {
    <div class="ct-cards-grid-3col">
      @for (sec of filteredMatrix; track trackBySection($index, sec)) {
        <div class="section-card mat-elevation-z1" [class.is-assigned]="sec.classTeacherId" [class.is-unassigned]="!sec.classTeacherId">
          <!-- Class Tag Header inside Card -->
          <div class="sec-card-header">
            <div class="sec-class-tag">
              <mat-icon>school</mat-icon>
              <span class="class-name-text">{{ sec.className }}</span>
            </div>
            <span class="status-indicator" [class.assigned]="sec.classTeacherId" [class.unassigned]="!sec.classTeacherId">
              <mat-icon>{{ sec.classTeacherId ? 'verified' : 'priority_high' }}</mat-icon>
              {{ sec.classTeacherId ? 'Assigned' : 'Vacant' }}
            </span>
          </div>
          <div class="sec-card-top">
            <div class="sec-pill">
              <span class="sec-badge">{{ sec.sectionName.startsWith('Section') ? sec.sectionName : 'Section ' + sec.sectionName }}</span>
              <span class="sec-strength" matTooltip="Students Enrolled / Capacity">
                <mat-icon>group</mat-icon> {{ sec.studentCount }} / {{ sec.maxCapacity }}
              </span>
            </div>
          </div>
          <!-- Faculty Info Area -->
          @if (sec.classTeacherId) {
            <div class="faculty-info-box">
              <div class="faculty-avatar">
                <mat-icon>person</mat-icon>
              </div>
              <div class="faculty-details">
                <span class="faculty-name">{{ sec.classTeacherName }}</span>
                <div class="faculty-meta">
                  <span class="code-pill">{{ sec.classTeacherEmployeeCode || 'Faculty' }}</span>
                  @if (sec.classTeacherPhone) {
                    <span class="phone-link">📞 {{ sec.classTeacherPhone }}</span>
                  }
                </div>
              </div>
            </div>
          }
          @if (!sec.classTeacherId) {
            <div class="unassigned-notice-box">
              <mat-icon>person_off</mat-icon>
              <span>No Class Teacher assigned. Pick a teacher below.</span>
            </div>
          }
          <!-- Faculty Action Controls -->
          @if (canManage) {
            <div class="ct-action-row">
              @if (!sec.classTeacherId) {
                <button color="primary" class="ct-assign-btn" (click)="openAssignDialog(sec)" matButton="filled">
                  <mat-icon>person_add</mat-icon> Assign Class Teacher
                </button>
              }
              @if (sec.classTeacherId) {
                <div class="ct-assigned-actions">
                  <button color="primary" class="ct-change-btn" (click)="openAssignDialog(sec)" matButton="filled">
                    <mat-icon>edit</mat-icon> Change Faculty
                  </button>
                  <button color="warn" class="ct-remove-btn" (click)="confirmUnassign(sec)" matTooltip="Remove Class Teacher" mat-icon-button>
                    <mat-icon>person_remove</mat-icon>
                  </button>
                </div>
              }
            </div>
          }
          <!-- Weekly Routine & Subject Coverage Strip -->
          <div class="sec-routine-strip" (click)="openSectionRoutineDialog(sec)" matTooltip="Click to configure weekly routine & period timetable">
            <div class="routine-strip-left">
              <mat-icon class="routine-icon">calendar_month</mat-icon>
              <div class="routine-text-box">
                @if (sec.assignedSubjects && sec.assignedSubjects.length > 0) {
                  <span class="routine-subj-text">
                    <strong>{{ sec.assignedSubjects.length }} Subjects:</strong> {{ sec.assignedSubjects.slice(0, 3).join(', ') }}{{ sec.assignedSubjects.length > 3 ? '...' : '' }}
                  </span>
                }
                @if (!sec.assignedSubjects || sec.assignedSubjects.length === 0) {
                  <span class="routine-subj-text not-set">
                    Routine not scheduled yet
                  </span>
                }
              </div>
            </div>
            @if (sec.totalPeriodsCount && sec.totalPeriodsCount > 0) {
              <span class="routine-badge-pill">
                {{ sec.totalPeriodsCount }} Periods/wk
              </span>
            }
            @if (!sec.totalPeriodsCount || sec.totalPeriodsCount === 0) {
              <span class="routine-badge-pill setup">
                + Set Routine
              </span>
            }
          </div>
          <!-- Card Bottom Shortcuts -->
          <div class="sec-card-actions">
            <button type="button" matButton="filled" class="sec-act-btn" (click)="openSectionStudents(sec.classId, sec.sectionId)" matTooltip="View students enrolled in this section">
              <mat-icon>groups</mat-icon> Students
            </button>
            <button type="button" matButton="filled" class="sec-act-btn" (click)="openSectionRollCall(sec.classId, sec.sectionId)" matTooltip="Take roll call attendance for this section">
              <mat-icon>event_available</mat-icon> Roll Call
            </button>
            <button class="sec-act-btn routine-btn" (click)="openSectionRoutineDialog(sec)" matTooltip="Configure subjects, weekly routine & period timing" matButton="filled">
              <mat-icon>calendar_view_week</mat-icon> Routine
            </button>
          </div>
        </div>
      }
    </div>
  }
  <!-- CARDS VIEW (Grouped by Class) -->
  @if (matrixViewMode === 'grouped' && !matrixLoading) {
    <div class="ct-cards-view">
      @for (grp of groupedMatrixByClass; track grp) {
        <div class="class-group-card mat-elevation-z1">
          <div class="class-group-header">
            <div class="class-group-title">
              <div class="class-icon-circle">
                <mat-icon>school</mat-icon>
              </div>
              <div>
                <h3>{{ grp.className }}</h3>
                <span class="class-subtitle">{{ grp.sections.length }} Section{{ grp.sections.length > 1 ? 's' : '' }}</span>
              </div>
            </div>
            <div class="class-group-summary">
              <a matButton="filled" class="classes-link" routerLink="/school/classes" matTooltip="Manage Class & Sections in Master Settings">
                <mat-icon>settings</mat-icon> Manage Class
              </a>
            </div>
          </div>
          <div class="sections-grid">
            @for (sec of grp.sections; track trackBySection($index, sec)) {
              <div class="section-card mat-elevation-z1" [class.is-assigned]="sec.classTeacherId" [class.is-unassigned]="!sec.classTeacherId">
                <div class="sec-card-top">
                  <div class="sec-pill">
                    <span class="sec-badge">{{ sec.sectionName.startsWith('Section') ? sec.sectionName : 'Section ' + sec.sectionName }}</span>
                    <span class="sec-strength" matTooltip="Students Enrolled / Capacity">
                      <mat-icon>group</mat-icon> {{ sec.studentCount }} / {{ sec.maxCapacity }}
                    </span>
                  </div>
                  <span class="status-indicator" [class.assigned]="sec.classTeacherId" [class.unassigned]="!sec.classTeacherId">
                    <mat-icon>{{ sec.classTeacherId ? 'verified' : 'priority_high' }}</mat-icon>
                    {{ sec.classTeacherId ? 'Assigned' : 'Vacant' }}
                  </span>
                </div>
                <!-- Faculty Info Area -->
                @if (sec.classTeacherId) {
                  <div class="faculty-info-box">
                    <div class="faculty-avatar">
                      <mat-icon>person</mat-icon>
                    </div>
                    <div class="faculty-details">
                      <span class="faculty-name">{{ sec.classTeacherName }}</span>
                      <div class="faculty-meta">
                        <span class="code-pill">{{ sec.classTeacherEmployeeCode || 'Faculty' }}</span>
                        @if (sec.classTeacherPhone) {
                          <span class="phone-link">📞 {{ sec.classTeacherPhone }}</span>
                        }
                      </div>
                    </div>
                  </div>
                }
                @if (!sec.classTeacherId) {
                  <div class="unassigned-notice-box">
                    <mat-icon>person_off</mat-icon>
                    <span>No Class Teacher assigned. Pick a teacher below.</span>
                  </div>
                }
                <!-- Faculty Action Controls -->
                @if (canManage) {
                  <div class="ct-action-row">
                    @if (!sec.classTeacherId) {
                      <button color="primary" class="ct-assign-btn" (click)="openAssignDialog(sec)" matButton="filled">
                        <mat-icon>person_add</mat-icon> Assign Class Teacher
                      </button>
                    }
                    @if (sec.classTeacherId) {
                      <div class="ct-assigned-actions">
                        <button color="primary" class="ct-change-btn" (click)="openAssignDialog(sec)" matButton="filled">
                          <mat-icon>edit</mat-icon> Change Faculty
                        </button>
                        <button color="warn" class="ct-remove-btn" (click)="confirmUnassign(sec)" matTooltip="Remove Class Teacher" mat-icon-button>
                          <mat-icon>person_remove</mat-icon>
                        </button>
                      </div>
                    }
                  </div>
                }
                <!-- Weekly Routine & Subject Coverage Strip -->
                <div class="sec-routine-strip" (click)="openSectionRoutineDialog(sec)" matTooltip="Click to configure weekly routine & period timetable">
                  <div class="routine-strip-left">
                    <mat-icon class="routine-icon">calendar_month</mat-icon>
                    <div class="routine-text-box">
                      @if (sec.assignedSubjects && sec.assignedSubjects.length > 0) {
                        <span class="routine-subj-text">
                          <strong>{{ sec.assignedSubjects.length }} Subjects:</strong> {{ sec.assignedSubjects.slice(0, 3).join(', ') }}{{ sec.assignedSubjects.length > 3 ? '...' : '' }}
                        </span>
                      }
                      @if (!sec.assignedSubjects || sec.assignedSubjects.length === 0) {
                        <span class="routine-subj-text not-set">
                          Routine not scheduled yet
                        </span>
                      }
                    </div>
                  </div>
                  @if (sec.totalPeriodsCount && sec.totalPeriodsCount > 0) {
                    <span class="routine-badge-pill">
                      {{ sec.totalPeriodsCount }} Periods/wk
                    </span>
                  }
                  @if (!sec.totalPeriodsCount || sec.totalPeriodsCount === 0) {
                    <span class="routine-badge-pill setup">
                      + Set Routine
                    </span>
                  }
                </div>
                <!-- Card Bottom Shortcuts -->
                <div class="sec-card-actions">
                  <button type="button" matButton="filled" class="sec-act-btn" (click)="openSectionStudents(sec.classId, sec.sectionId)" matTooltip="View students enrolled in this section">
                    <mat-icon>groups</mat-icon> Students
                  </button>
                  <button type="button" matButton="filled" class="sec-act-btn" (click)="openSectionRollCall(sec.classId, sec.sectionId)" matTooltip="Take roll call attendance for this section">
                    <mat-icon>event_available</mat-icon> Roll Call
                  </button>
                  <button class="sec-act-btn routine-btn" (click)="openSectionRoutineDialog(sec)" matTooltip="Configure subjects, weekly routine & period timing" matButton="filled">
                    <mat-icon>calendar_view_week</mat-icon> Routine
                  </button>
                </div>
              </div>
            }
          </div>
        </div>
      }
    </div>
  }
  <!-- Empty Filter State -->
  @if (!matrixLoading && ((matrixViewMode === 'cards' && filteredMatrix.length === 0) || (matrixViewMode === 'grouped' && groupedMatrixByClass.length === 0))) {
    <div class="empty-matrix-state">
      <mat-icon>search_off</mat-icon>
      <h3>No sections match your filter</h3>
      <p>Try resetting your search query or changing the class/status filters.</p>
      <button (click)="matrixSearch = ''; matrixClassFilter = 'ALL'; matrixStatusFilter = 'ALL'; applyMatrixFilters()" matButton="filled">
        <mat-icon>restart_alt</mat-icon> Reset Filters
      </button>
    </div>
  }
  <!-- TABLE VIEW (Compact Matrix Table) -->
  @if (matrixViewMode === 'table' && !matrixLoading) {
    <div class="ct-table-card mat-elevation-z1">
      <div class="table-responsive">
        <table class="matrix-table">
          <thead>
            <tr>
              <th>Class</th>
              <th>Section</th>
              <th>Enrolled / Seats</th>
              <th>Current Class Teacher</th>
              <th>Routine & Subjects</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (sec of filteredMatrix; track sec) {
              <tr [class.row-unassigned]="!sec.classTeacherId">
                <td class="col-class"><strong>{{ sec.className }}</strong></td>
                <td class="col-section">
                  <span class="table-sec-pill">{{ sec.sectionName }}</span>
                </td>
                <td class="col-strength">
                  <span class="strength-tag">{{ sec.studentCount }} / {{ sec.maxCapacity }}</span>
                </td>
                <td class="col-teacher">
                  @if (sec.classTeacherId) {
                    <div class="table-teacher-cell">
                      <mat-icon class="t-ico">supervisor_account</mat-icon>
                      <div>
                        <div class="t-name">{{ sec.classTeacherName }}</div>
                        <small class="t-code">{{ sec.classTeacherEmployeeCode }}{{ sec.classTeacherPhone ? ' • ' + sec.classTeacherPhone : '' }}</small>
                      </div>
                    </div>
                  }
                  @if (!sec.classTeacherId) {
                    <div class="table-unassigned-cell">
                      <mat-icon>warning</mat-icon>
                      <span>Unassigned</span>
                    </div>
                  }
                </td>
                <td class="col-routine">
                  <div class="table-routine-cell" (click)="openSectionRoutineDialog(sec)" style="cursor: pointer;" matTooltip="Click to open Section Routine">
                    @if (sec.assignedSubjects && sec.assignedSubjects.length > 0) {
                      <span class="table-routine-badge">
                        {{ sec.assignedSubjects.length }} Subjects ({{ sec.totalPeriodsCount }} P/wk)
                      </span>
                    }
                    @if (!sec.assignedSubjects || sec.assignedSubjects.length === 0) {
                      <span class="table-routine-badge empty">
                        + Set Routine
                      </span>
                    }
                  </div>
                </td>
                <td class="col-actions">
                  <div class="table-action-btns">
                    @if (canManage) {
                      <button color="primary" class="table-assign-btn" (click)="openAssignDialog(sec)" matButton="filled">
                        <mat-icon>{{ sec.classTeacherId ? 'edit' : 'person_add' }}</mat-icon>
                        {{ sec.classTeacherId ? 'Change' : 'Assign' }}
                      </button>
                    }
                    @if (canManage && sec.classTeacherId) {
                      <button color="warn" (click)="confirmUnassign(sec)" matTooltip="Remove Class Teacher" mat-icon-button>
                        <mat-icon>person_remove</mat-icon>
                      </button>
                    }
                    <button color="primary" (click)="openSectionRoutineDialog(sec)" matTooltip="Class Routine & Period Timetable" mat-icon-button>
                      <mat-icon>calendar_view_week</mat-icon>
                    </button>
                    <button type="button" mat-icon-button color="primary" (click)="openSectionStudents(sec.classId, sec.sectionId)" matTooltip="View Students">
                      <mat-icon>people</mat-icon>
                    </button>
                    <button type="button" mat-icon-button color="primary" (click)="openSectionRollCall(sec.classId, sec.sectionId)" matTooltip="Take Roll Call">
                      <mat-icon>event_available</mat-icon>
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  }
}
</div>
`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display:block; width:100%; max-width:100%; overflow-x:clip; }
    .page-container { display:flex; flex-direction:column; gap:20px; width:100%; max-width:100%; min-width:0; box-sizing:border-box; }
    .page-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }
    .page-title { font-size:1.5rem; font-weight:700; margin:0; color:#1976d2; display:flex; align-items:center; gap:8px;
      mat-icon{font-size:1.6rem;width:1.6rem;height:1.6rem;} }
    .page-subtitle { color:#64748b; margin:4px 0 0; font-size:.9rem; }

    /* Top Primary Nav Bar - Smart Executive Tab Deck */
    .primary-nav-bar {
      display: flex;
      gap: 16px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      padding: 8px;
      box-shadow: 0 4px 20px -2px rgba(15, 23, 42, 0.05), 0 2px 6px -1px rgba(15, 23, 42, 0.03);
      flex-wrap: wrap;
    }

    .primary-nav-btn {
      flex: 1;
      min-width: 280px;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 20px;
      border-radius: 14px;
      border: 1.5px solid #e2e8f0;
      background: #f8fafc;
      cursor: pointer;
      text-align: left;
      position: relative;
      overflow: hidden;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);

      .nav-icon-box {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        color: #64748b;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.04);
        flex-shrink: 0;
        transition: all 0.25s ease;

        mat-icon {
          font-size: 26px;
          width: 26px;
          height: 26px;
        }
      }

      .nav-btn-info {
        display: flex;
        flex-direction: column;
        gap: 3px;
        flex: 1;
        min-width: 0;
      }

      .nav-title-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .nav-title {
        font-size: 0.98rem;
        font-weight: 700;
        color: #334155;
        transition: color 0.2s;
        letter-spacing: -0.01em;
      }

      .nav-sub {
        font-size: 0.78rem;
        color: #64748b;
        line-height: 1.35;
        transition: color 0.2s;
      }

      .active-dot-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 20px;
        background: #dbeafe;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;

        .pulse-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.25);
          animation: pulseDot 2s infinite;
        }

        &.teacher-dot {
          background: #e0f2fe;
          color: #0369a1;
          border-color: #bae6fd;

          .pulse-dot {
            background: #0284c7;
            box-shadow: 0 0 0 2px rgba(2, 132, 199, 0.25);
          }
        }
      }

      &:hover:not(.active) {
        background: #ffffff;
        border-color: #cbd5e1;
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);

        .nav-icon-box {
          border-color: #cbd5e1;
          color: #334155;
          transform: scale(1.04);
        }

        .nav-title {
          color: #0f172a;
        }
      }

      &.active {
        background: linear-gradient(135deg, #eff6ff 0%, #f0f7ff 50%, #e0edff 100%);
        border-color: #3b82f6;
        box-shadow: 0 6px 20px -2px rgba(37, 99, 235, 0.18), 0 2px 6px -1px rgba(37, 99, 235, 0.08);

        &::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3.5px;
          background: linear-gradient(90deg, #2563eb 0%, #3b82f6 50%, #60a5fa 100%);
          border-radius: 4px 4px 0 0;
        }

        .nav-icon-box.timetable-box {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff;
          border-color: #1e40af;
          box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);
        }

        .nav-icon-box.teachers-box {
          background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
          color: #ffffff;
          border-color: #075985;
          box-shadow: 0 4px 12px rgba(2, 132, 199, 0.35);
        }

        .nav-title {
          color: #1e3a8a;
          font-weight: 800;
        }

        .nav-sub {
          color: #2563eb;
          font-weight: 500;
        }
      }
    }

    @keyframes pulseDot {
      0%, 100% {
        opacity: 1;
        transform: scale(1);
      }
      50% {
        opacity: 0.5;
        transform: scale(1.2);
      }
    }

    .nav-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 700;
      padding: 5px 12px;
      border-radius: 30px;
      margin-left: auto;
      flex-shrink: 0;
      letter-spacing: -0.01em;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }

      &.alert {
        background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
        color: #b45309;
        border: 1px solid #fde68a;
        box-shadow: 0 2px 8px rgba(217, 119, 6, 0.15);

        mat-icon {
          color: #d97706;
        }
      }

      &.success {
        background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
        color: #15803d;
        border: 1px solid #bbf7d0;
        box-shadow: 0 2px 8px rgba(22, 163, 74, 0.15);

        mat-icon {
          color: #16a34a;
        }
      }
    }

    /* Class Teacher Stats Grid */
    .ct-stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 14px;
      width: 100%;
    }

    .ct-stat-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
      box-sizing: border-box;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      transition: transform 0.2s;

      &:hover {
        transform: translateY(-2px);
      }

      &.highlight-warn {
        border-color: #fde68a;
        background: #fffbeb;
      }
    }

    .stat-icon-wrap {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;

      mat-icon {
        font-size: 24px;
        width: 24px;
        height: 24px;
        color: #ffffff;
      }

      &.icon-blue { background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%); }
      &.icon-purple { background: linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%); }
      &.icon-green { background: linear-gradient(135deg, #10b981 0%, #059669 100%); }
      &.icon-amber { background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); }
      &.icon-teal { background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); }
    }

    .stat-content {
      display: flex;
      flex-direction: column;
    }

    .stat-val-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .stat-val {
      font-size: 1.5rem;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.1;
    }

    .stat-lbl {
      font-size: 0.76rem;
      font-weight: 600;
      color: #64748b;
      margin-top: 2px;
    }

    .coverage-pct-pill {
      font-size: 0.72rem;
      font-weight: 700;
      background: #dcfce7;
      color: #15803d;
      padding: 1px 6px;
      border-radius: 10px;
    }

    /* Toolbar */
    .ct-toolbar-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 12px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }

    .ct-search-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 6px 12px;
      flex: 1;
      min-width: 260px;

      .search-icon {
        color: #94a3b8;
        font-size: 20px;
        width: 20px;
        height: 20px;
      }

      input {
        border: none;
        background: transparent;
        outline: none;
        width: 100%;
        font-size: 0.88rem;
        color: #0f172a;
      }

      .clear-btn {
        border: none;
        background: transparent;
        cursor: pointer;
        padding: 0;
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: #94a3b8; }
      }
    }

    .ct-filters {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .filter-group {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.82rem;
      color: #475569;

      label {
        display: flex;
        align-items: center;
        gap: 4px;
        font-weight: 600;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #64748b; }
      }
    }

    .ct-select {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 0.84rem;
      background: #f8fafc;
      color: #1e293b;
      outline: none;
      cursor: pointer;
      &:focus { border-color: #2563eb; }
    }

    .view-mode-buttons {
      display: flex;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;

      .v-btn {
        border: none;
        background: #f8fafc;
        color: #64748b;
        padding: 6px 10px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s;

        mat-icon { font-size: 20px; width: 20px; height: 20px; }

        &.active {
          background: #2563eb;
          color: #ffffff;
        }

        &:hover:not(.active) {
          background: #e2e8f0;
          color: #1e293b;
        }
      }
    }

    .v-btn-text {
      font-size: 0.8rem;
      font-weight: 600;
    }

    /* 3-Column Unified Grid */
    .ct-cards-grid-3col {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }

    @media (max-width: 1200px) {
      .ct-cards-grid-3col {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 768px) {
      .ct-cards-grid-3col {
        grid-template-columns: 1fr;
      }
    }

    .sec-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 8px;
      border-bottom: 1px dashed #e2e8f0;
      margin-bottom: 2px;
    }

    .sec-class-tag {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.84rem;
      font-weight: 700;
      color: #1e3a8a;
      background: #eff6ff;
      padding: 3px 8px;
      border-radius: 6px;
      border: 1px solid #bfdbfe;

      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #2563eb;
      }
    }

    /* Section Routine Strip */
    .sec-routine-strip {
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 7px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        background: #eff6ff;
        border-color: #93c5fd;
      }
    }

    .routine-strip-left {
      display: flex;
      align-items: center;
      gap: 6px;
      overflow: hidden;
    }

    .routine-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: #2563eb;
      flex-shrink: 0;
    }

    .routine-text-box {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .routine-subj-text {
      font-size: 0.74rem;
      color: #334155;
      strong { color: #1e3a8a; }
      &.not-set { color: #94a3b8; font-style: italic; }
    }

    .routine-badge-pill {
      font-size: 0.68rem;
      font-weight: 700;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 2px 7px;
      border-radius: 10px;
      white-space: nowrap;
      flex-shrink: 0;

      &.setup {
        background: #f0fdf4;
        color: #15803d;
        border-color: #bbf7d0;
      }
    }

    .routine-btn {
      color: #2563eb !important;
      font-weight: 600;
      mat-icon { color: #2563eb; font-size: 15px; width: 15px; height: 15px; }
    }

    .table-routine-badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 700;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 2px 8px;
      border-radius: 6px;

      &.empty {
        background: #f0fdf4;
        color: #15803d;
        border-color: #bbf7d0;
      }
    }

    /* Cards Group View */
    .ct-cards-view {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .class-group-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .class-group-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 12px;
    }

    .class-group-title {
      display: flex;
      align-items: center;
      gap: 12px;

      .class-icon-circle {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: #eff6ff;
        color: #2563eb;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 22px; width: 22px; height: 22px; }
      }

      h3 {
        margin: 0;
        font-size: 1.1rem;
        font-weight: 700;
        color: #0f172a;
      }

      .class-subtitle {
        font-size: 0.8rem;
        color: #64748b;
      }
    }

    .classes-link {
      color: #64748b;
      font-size: 0.82rem;
      mat-icon { font-size: 16px; width: 16px; height: 16px; margin-right: 4px; }
      &:hover { color: #1e293b; }
    }

    .sections-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 14px;
    }

    .section-card {
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      &:hover {
        border-color: #cbd5e1;
        box-shadow: 0 6px 16px -2px rgba(15, 23, 42, 0.08);
      }

      &.is-assigned {
        border-color: #bfdbfe;
        background: #ffffff;
      }

      &.is-unassigned {
        border-color: #fed7aa;
        background: #fffbf5;
      }
    }

    .sec-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .sec-pill {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .sec-badge {
      font-size: 0.92rem;
      font-weight: 700;
      color: #0f172a;
    }

    .sec-strength {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 0.74rem;
      color: #64748b;
      background: #f1f5f9;
      padding: 2px 7px;
      border-radius: 6px;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .status-indicator {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 12px;

      mat-icon { font-size: 13px; width: 13px; height: 13px; }

      &.assigned {
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
      }

      &.unassigned {
        background: #fff7ed;
        color: #c2410c;
        border: 1px solid #ffedd5;
      }
    }

    .faculty-info-box {
      background: #f0f7ff;
      border: 1px solid #dbeafe;
      border-radius: 8px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 10px;

      .faculty-avatar {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 20px; width: 20px; height: 20px; }
      }

      .faculty-details {
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }

      .faculty-name {
        font-size: 0.9rem;
        font-weight: 700;
        color: #1e3a8a;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .faculty-meta {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.75rem;
        color: #64748b;
        margin-top: 1px;
      }

      .code-pill {
        background: #ffffff;
        border: 1px solid #bfdbfe;
        color: #1d4ed8;
        padding: 0 5px;
        border-radius: 4px;
        font-weight: 600;
      }

      .phone-link {
        color: #2563eb;
      }
    }

    .unassigned-notice-box {
      background: #fefce8;
      border: 1px solid #fef08a;
      border-radius: 8px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.78rem;
      color: #854d0e;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #d97706;
      }
    }

    .ct-action-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .ct-assign-btn {
      width: 100%;
      height: 38px;
      font-size: 0.84rem;
      font-weight: 600;
      background: #2563eb !important;
      color: #ffffff !important;
      border-radius: 8px;
      mat-icon { font-size: 18px; width: 18px; height: 18px; margin-right: 4px; }
    }

    .ct-assigned-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
    }

    .ct-change-btn {
      flex: 1;
      height: 36px;
      font-size: 0.82rem;
      font-weight: 600;
      border-color: #bfdbfe !important;
      color: #1d4ed8 !important;
      border-radius: 8px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; margin-right: 4px; }
      &:hover { background: #eff6ff !important; }
    }

    .table-assign-btn {
      font-size: 0.78rem !important;
      font-weight: 600 !important;
      height: 32px !important;
      line-height: 32px !important;
      padding: 0 10px !important;
      border-radius: 6px !important;
      border-color: #bfdbfe !important;
      color: #1d4ed8 !important;
      mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 3px; }
    }

    .sec-card-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      border-top: 1px solid #f1f5f9;
      padding-top: 10px;
      margin-top: auto;

      .sec-act-btn {
        flex: 1;
        font-size: 0.78rem !important;
        font-weight: 600 !important;
        color: #3b82f6 !important;
        padding: 0 6px !important;
        height: 30px !important;
        line-height: 30px !important;
        border: 1px solid #e2e8f0;
        border-radius: 6px;
        background: #ffffff;

        mat-icon {
          font-size: 15px !important;
          width: 15px !important;
          height: 15px !important;
          margin-right: 4px;
        }

        &:hover {
          background: #eff6ff;
          border-color: #bfdbfe;
        }
      }
    }

    /* Table View */
    .ct-table-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
    }

    .matrix-table {
      width: 100%;
      border-collapse: collapse;

      th {
        background: #f8fafc;
        border-bottom: 2px solid #e2e8f0;
        padding: 12px 14px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #475569;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        text-align: left;
      }

      td {
        padding: 12px 14px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 0.88rem;
        vertical-align: middle;
      }

      tr:hover {
        background: #f8fafc;
      }

      tr.row-unassigned {
        background: #fffcf7;
      }
    }

    .table-sec-pill {
      font-weight: 700;
      color: #0f172a;
    }

    .strength-tag {
      font-size: 0.8rem;
      color: #64748b;
      background: #f1f5f9;
      padding: 2px 8px;
      border-radius: 6px;
    }

    .table-teacher-cell {
      display: flex;
      align-items: center;
      gap: 10px;

      .t-ico {
        font-size: 20px;
        width: 20px;
        height: 20px;
        color: #2563eb;
      }

      .t-name {
        font-weight: 600;
        color: #1e3a8a;
      }

      .t-code {
        color: #64748b;
      }
    }

    .table-unassigned-cell {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.8rem;
      font-weight: 600;
      color: #d97706;

      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    .table-teacher-select {
      width: 100%;
      min-width: 220px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 0.84rem;
      background: #ffffff;
      outline: none;
    }

    .table-action-btns {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    /* Scope Switcher Bar */
    .scope-switcher-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .scope-label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: .84rem;
      font-weight: 700;
      color: #334155;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #64748b; }
    }
    .scope-buttons { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .scope-btn {
      border: 1.5px solid #e2e8f0;
      background: #f8fafc;
      color: #475569;
      border-radius: 20px;
      padding: 6px 14px;
      font-size: .84rem;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: all .2s;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &:hover { border-color: #94a3b8; background: #f1f5f9; }
      &.active {
        background: #1e3a8a;
        color: #ffffff;
        border-color: #1e3a8a;
        box-shadow: 0 2px 8px rgba(30,58,138,0.25);
        .scope-pill { background: rgba(255,255,255,0.25); color: #ffffff; }
      }
      &.school-btn.active {
        background: #0284c7;
        border-color: #0284c7;
        box-shadow: 0 2px 8px rgba(2,132,199,0.25);
      }
      &.coaching-btn.active {
        background: #059669;
        border-color: #059669;
        box-shadow: 0 2px 8px rgba(5,150,105,0.25);
      }
    }
    .scope-pill {
      background: #e2e8f0;
      color: #1e293b;
      font-size: .72rem;
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 12px;
    }

    .card-badges-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .scope-category-tag {
      font-size: .7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      gap: 3px;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
      &.school { background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; }
      &.coaching { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    }

    .slot-type-pills { display: flex; gap: 6px; }
    .type-pill-btn {
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #64748b;
      font-size: .76rem;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 14px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      transition: all .15s;
      mat-icon { font-size: 14px; width: 14px; height: 14px; }
      &.active { background: #eff6ff; color: #2563eb; border-color: #93c5fd; font-weight: 700; }
    }

    .field-class { flex: 1.2; min-width: 220px; }
    .field-section { flex: 1; min-width: 180px; }

    .title-with-tag { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .scope-mini-pill {
      font-size: .68rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      &.school { background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; }
      &.coaching { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    }

    .tt-class-chip.school-tt-chip { background: #e0f2fe; border: 1.5px solid #7dd3fc; }
    .tt-class-chip.coaching-tt-chip { background: #f0fdf4; border: 1.5px solid #86efac; }
    .tt-scope-tag { font-size: .68rem; font-weight: 700; color: #475569; margin-bottom: 2px; }

    /* Batch Coverage Banner */
    .coverage-alert-banner { display:flex; justify-content:space-between; align-items:center; background:#ffffff; border-radius:12px; border:1px solid #e2e8f0; padding:14px 18px; box-shadow:0 2px 8px rgba(0,0,0,0.04); flex-wrap:wrap; gap:12px; }
    .coverage-info { display:flex; align-items:center; gap:14px; }
    .coverage-icon-badge { width:40px; height:40px; border-radius:10px; background:#f0fdf4; color:#16a34a; display:flex; align-items:center; justify-content:center;
      mat-icon{font-size:24px;width:24px;height:24px;} }
    .coverage-icon-badge.badge-warning { background:#fffbeb; color:#d97706; }
    .coverage-title { font-size:.95rem; color:#1e293b; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
    .coverage-counts { font-size:.82rem; color:#64748b; font-weight:500; }
    .coverage-desc { margin:2px 0 0; font-size:.84rem; color:#b45309; }
    .coverage-desc.success { color:#166534; }
    .toggle-unassigned-btn { font-weight:600; font-size:.84rem; color:#1976d2; }

    /* ================= Smart Unassigned Batches Hub Styles ================= */
    .unassigned-hub {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-top: 4px solid #f59e0b;
      border-radius: 14px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      box-shadow: 0 4px 16px -2px rgba(0,0,0,0.06);
      animation: fadeIn .2s ease-in;
    }

    /* Hub Header */
    .hub-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 14px;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 14px;
    }
    .hub-header-left { display: flex; align-items: flex-start; gap: 14px; }
    .hub-icon-badge {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: #fffbeb;
      color: #d97706;
      border: 1px solid #fde68a;
      display: flex;
      align-items: center;
      justify-content: center;
      mat-icon { font-size: 26px; width: 26px; height: 26px; }
    }
    .hub-title-group { display: flex; flex-direction: column; gap: 4px; }
    .hub-title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .hub-title { margin: 0; font-size: 1.12rem; font-weight: 700; color: #0f172a; }
    .hub-count-badge {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
      font-size: .78rem;
      font-weight: 700;
      padding: 2px 10px;
      border-radius: 20px;
    }
    .hub-students-badge {
      display: flex;
      align-items: center;
      gap: 4px;
      background: #f1f5f9;
      color: #475569;
      font-size: .76rem;
      font-weight: 600;
      padding: 2px 10px;
      border-radius: 20px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .hub-subtitle { margin: 0; font-size: .84rem; color: #64748b; }

    .hub-header-controls { display: flex; align-items: center; gap: 10px; }
    .view-mode-toggles { display: flex; background: #f1f5f9; padding: 3px; border-radius: 8px; }
    .mode-btn {
      border: none;
      background: transparent;
      padding: 6px 10px;
      border-radius: 6px;
      cursor: pointer;
      color: #64748b;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: .8rem;
      font-weight: 600;
      transition: all .15s;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &.active { background: #fff; color: #2563eb; font-weight: 700; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
    }
    .hub-close-btn { color: #94a3b8; &:hover { color: #1e293b; } }

    /* Hub Toolbar (Search & Filter dropdowns) */
    .hub-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }
    .search-box {
      flex: 1;
      min-width: 260px;
      display: flex;
      align-items: center;
      background: #f8fafc;
      border: 1.5px solid #e2e8f0;
      border-radius: 10px;
      padding: 6px 12px;
      gap: 8px;
      transition: all .2s ease;
      &:focus-within { border-color: #3b82f6; background: #fff; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
      .search-icon { color: #94a3b8; font-size: 20px; width: 20px; height: 20px; }
      input {
        border: none;
        outline: none;
        width: 100%;
        background: transparent;
        font-size: .88rem;
        color: #1e293b;
      }
      .clear-search-btn {
        border: none;
        background: transparent;
        color: #94a3b8;
        cursor: pointer;
        padding: 0;
        display: flex;
        align-items: center;
        &:hover { color: #475569; }
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
    }

    .toolbar-dropdowns { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .filter-select-wrapper {
      display: flex;
      align-items: center;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 4px 10px;
      gap: 6px;
    }
    .dropdown-label {
      font-size: .78rem;
      font-weight: 600;
      color: #64748b;
      display: flex;
      align-items: center;
      gap: 4px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .clean-select {
      border: none;
      background: transparent;
      outline: none;
      font-size: .82rem;
      font-weight: 600;
      color: #1e293b;
      cursor: pointer;
    }
    .reset-filter-btn {
      display: flex;
      align-items: center;
      gap: 4px;
      background: #fee2e2;
      color: #991b1b;
      border: 1px solid #fca5a5;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: .78rem;
      font-weight: 600;
      cursor: pointer;
      transition: all .15s;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { background: #fecaca; }
    }

    /* Subject Chips Bar */
    .subject-chips-bar {
      border-top: 1px solid #f1f5f9;
      padding-top: 10px;
      margin-top: -4px;
    }
    .chips-scroll-container {
      display: flex;
      align-items: center;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 4px;
      &::-webkit-scrollbar { height: 4px; }
      &::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
    }
    .subject-chip-btn {
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #475569;
      border-radius: 20px;
      padding: 5px 12px;
      font-size: .8rem;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      transition: all .15s ease;
      &:hover { border-color: #93c5fd; color: #1e40af; background: #eff6ff; }
      &.active {
        background: #2563eb;
        color: #ffffff;
        border-color: #2563eb;
        box-shadow: 0 2px 6px rgba(37,99,235,0.25);
        .chip-count { background: rgba(255,255,255,0.25); color: #fff; }
      }
    }
    .chip-count {
      background: #e2e8f0;
      color: #334155;
      font-size: .72rem;
      padding: 1px 6px;
      border-radius: 10px;
      font-weight: 700;
    }

    /* Active Teacher Context */
    .active-teacher-context {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: .82rem;
      color: #1e40af;
      display: flex;
      align-items: center;
      .context-content {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        .context-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      }
      &.hint {
        background: #f0fdf4;
        border-color: #bbf7d0;
        color: #166534;
        .context-icon { color: #16a34a; }
      }
    }

    /* Cards Grid View */
    .cards-grid-container {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 14px;
    }
    .smart-batch-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.03);
      transition: all .2s ease;
      &:hover {
        transform: translateY(-2px);
        border-color: #93c5fd;
        box-shadow: 0 8px 20px -4px rgba(0,0,0,0.08);
      }
    }
    .card-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .subject-badge {
      font-size: .74rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      display: inline-block;
      letter-spacing: .3px;
    }
    .status-pill {
      font-size: .7rem;
      font-weight: 600;
      color: #d97706;
      background: #fffbeb;
      padding: 2px 7px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      gap: 3px;
      mat-icon { font-size: 12px; width: 12px; height: 12px; }
    }

    .card-mid { display: flex; flex-direction: column; gap: 6px; }
    .batch-name {
      margin: 0;
      font-size: 1.02rem;
      font-weight: 700;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .batch-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .meta-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: .78rem;
      color: #64748b;
      mat-icon { font-size: 15px; width: 15px; height: 15px; color: #94a3b8; }
    }
    .students-tag {
      font-weight: 600;
      color: #0369a1;
      background: #f0f9ff;
      padding: 1px 6px;
      border-radius: 4px;
      mat-icon { color: #0284c7; }
      &.zero-students { color: #94a3b8; background: #f8fafc; mat-icon { color: #cbd5e1; } }
    }

    .card-bottom { margin-top: auto; padding-top: 6px; border-top: 1px dashed #f1f5f9; }
    .assign-action-btn {
      width: 100%;
      border-radius: 8px;
      font-size: .8rem;
      font-weight: 600;
      height: 34px;
      line-height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }

    /* Table View */
    .table-container {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow-x: auto;
    }
    .compact-unassigned-table {
      width: 100%;
      border-collapse: collapse;
      font-size: .84rem;
      th {
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        font-size: .75rem;
        text-transform: uppercase;
        padding: 10px 14px;
        border-bottom: 1.5px solid #e2e8f0;
        text-align: left;
      }
      td {
        padding: 10px 14px;
        border-bottom: 1px solid #f1f5f9;
        color: #1e293b;
        vertical-align: middle;
      }
      tr:hover td { background: #f8fafc; }
      .batch-col strong { color: #0f172a; font-size: .9rem; }
      .action-col { text-align: right; }
      .table-assign-btn {
        border-radius: 6px;
        font-size: .76rem;
        font-weight: 600;
        height: 30px;
        line-height: 30px;
        padding: 0 10px;
        mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 2px; }
      }
    }

    /* Empty State */
    .hub-empty-state {
      text-align: center;
      padding: 40px 20px;
      color: #64748b;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      .empty-icon { font-size: 40px; width: 40px; height: 40px; color: #cbd5e1; }
      h4 { margin: 0; font-size: 1.05rem; font-weight: 700; color: #1e293b; }
      p { margin: 0; font-size: .85rem; max-width: 380px; }
    }

    /* Hub Footer Pagination */
    .hub-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      border-top: 1px solid #f1f5f9;
      padding-top: 12px;
    }
    .footer-left { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .page-info { font-size: .82rem; color: #64748b; strong { color: #1e293b; } }
    .page-size-selector {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: .78rem;
      color: #64748b;
    }
    .size-btn {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: .74rem;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 6px;
      cursor: pointer;
      &.active { background: #2563eb; color: #fff; border-color: #2563eb; }
    }
    .pagination-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      .page-current { font-size: .82rem; font-weight: 600; color: #334155; padding: 0 4px; }
    }

    /* No Selection Empty State */
    .no-selection { display:flex; flex-direction:column; align-items:center; padding:60px 20px; color:#94a3b8; background:#f8fafc; border-radius:12px; border:2px dashed #cbd5e1; text-align:center;
      mat-icon{font-size:48px;width:48px;height:48px;margin-bottom:12px;color:#94a3b8;} p{margin:0;font-size:1rem;font-weight:500;} }

    .teacher-view-wrapper { display:flex; flex-direction:column; gap:16px; }

    /* Section Header */
    .section-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }
    .teacher-title-box { display:flex; align-items:center; gap:10px; flex-wrap:wrap;
      h3 { margin:0; font-weight:700; font-size:1.15rem; color:#0f172a; } }
    .badge-count { background:#e0f2fe; color:#0284c7; padding:4px 10px; border-radius:20px; font-size:.78rem; font-weight:700; }
    .badge-workload { background:#f0fdf4; color:#166534; padding:4px 10px; border-radius:20px; font-size:.78rem; font-weight:700; border:1px solid #bbf7d0; }

    /* Header Action Group */
    .header-action-group { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    .view-toggle-bar { display:flex; background:#f1f5f9; padding:3px; border-radius:8px; }
    .view-toggle-btn { border:none; background:transparent; font-size:.82rem; font-weight:600; color:#64748b; padding:6px 12px; border-radius:6px; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all .15s;
      mat-icon{font-size:18px;width:18px;height:18px;} }
    .view-toggle-btn.active { background:#fff; color:#1976d2; font-weight:700; box-shadow:0 1px 3px rgba(0,0,0,0.1); }
    .print-btn { border-radius:8px; font-weight:600; color:#475569; }
    .toggle-btn { border-radius:8px; font-weight:600; }

    /* Assign Form Container */
    .assign-form-container { background:#ffffff; border-radius:14px; border:1px solid #e2e8f0; padding:20px; display:flex; flex-direction:column; gap:20px; box-shadow:0 4px 20px -2px rgba(0,0,0,0.06); }
    .form-banner { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #f1f5f9; padding-bottom:14px; flex-wrap:wrap; gap:12px; }
    .banner-title { display:flex; align-items:center; gap:12px;
      mat-icon{font-size:26px;width:26px;height:26px;}
      strong{font-size:1.05rem;color:#1e293b;display:block;}
      p{margin:2px 0 0;font-size:.84rem;color:#64748b;} }
    .workload-live-badge { display:flex; align-items:center; gap:6px; background:#f0fdf4; color:#166534; padding:6px 14px; border-radius:20px; font-size:.82rem; border:1px solid #bbf7d0;
      mat-icon{font-size:18px;width:18px;height:18px;color:#16a34a;} }

    /* Slots List */
    .slots-list { display:flex; flex-direction:column; gap:16px; }
    .slot-card { background:#f8fafc; border:1.5px solid #e2e8f0; border-radius:12px; padding:16px; transition:border-color .2s; }
    .slot-card:hover { border-color:#cbd5e1; }
    .slot-card-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; }
    .slot-tag { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    .slot-index { background:#1e293b; color:#fff; font-size:.75rem; font-weight:700; padding:3px 10px; border-radius:6px; letter-spacing:.5px; }
    .slot-scope-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.72rem;
      font-weight: 700;
      color: #1d4ed8;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 3px 8px;
      border-radius: 6px;

      mat-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #2563eb;
      }
    }
    .slot-summary-text { font-size:.92rem; font-weight:600; color:#334155; }

    .slot-body { display:flex; flex-direction:column; gap:16px; }
    .slot-row { display:flex; flex-wrap:wrap; gap:14px; }
    .field-batch { flex:1.2; min-width:240px; }
    .field-subject { flex:1.5; min-width:240px; }
    .opt-subject { color:#64748b; font-size:.85rem; margin-left:6px; }
    .trigger-chip { background:#e0e7ff; color:#3730a3; padding:2px 8px; border-radius:6px; font-size:.78rem; font-weight:600; margin-right:4px; display:inline-block; }
    .placeholder-trigger { color:#94a3b8; font-size:.9rem; }
    .sub-name { font-weight:600; }
    .sub-code { color:#64748b; font-size:.8rem; margin-left:6px; }

    /* Google Material 3 Schedule Section Card */
    .slot-section {
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #ffffff;
      padding: 16px 20px;
      border-radius: 14px;
      border: 1.5px solid #e2e8f0;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
      transition: all 0.2s ease;

      &:focus-within {
        border-color: #bfdbfe;
        box-shadow: 0 4px 14px rgba(37, 99, 235, 0.08);
      }
    }

    .section-label-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    .section-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .section-icon-box {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: #eff6ff;
      color: #2563eb;
      display: flex;
      align-items: center;
      justify-content: center;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }

      &.time-icon-box {
        background: #f0fdf4;
        color: #16a34a;
      }
    }

    .section-label {
      font-size: 0.92rem;
      font-weight: 700;
      color: #1e293b;
      margin: 0;

      .required-star {
        color: #ef4444;
      }
    }

    .days-preview-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 4px 12px;
      border-radius: 20px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;

      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #2563eb;
      }

      strong {
        color: #1e3a8a;
      }

      &.empty {
        background: #f8fafc;
        border-color: #e2e8f0;
        color: #94a3b8;

        mat-icon {
          color: #94a3b8;
        }
      }
    }

    /* Presets Row - Google Material 3 Chips */
    .presets-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding-bottom: 10px;
      border-bottom: 1px dashed #e2e8f0;
    }

    .preset-title {
      font-size: 0.78rem;
      font-weight: 700;
      color: #64748b;
      display: flex;
      align-items: center;
      gap: 4px;
      margin-right: 4px;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: #f59e0b;
      }
    }

    .preset-pill {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #475569;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 5px 12px;
      border-radius: 20px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      &:hover {
        background: #f8fafc;
        border-color: #94a3b8;
        color: #0f172a;
        transform: translateY(-1px);
      }

      &.preset-active {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-color: #3b82f6;
        color: #1d4ed8;
        font-weight: 700;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.16);
      }

      &.clear-pill {
        background: #fef2f2;
        border-color: #fecaca;
        color: #dc2626;

        mat-icon {
          font-size: 14px;
          width: 14px;
          height: 14px;
        }

        &:hover {
          background: #fee2e2;
          border-color: #f87171;
        }
      }
    }

    /* Day Pills Row - Google Material 3 Segmented Days */
    .day-pills-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 4px;
    }

    .day-circle {
      min-width: 54px;
      height: 44px;
      padding: 0 10px;
      border-radius: 12px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      .day-check {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }

      &:hover:not(.day-selected) {
        border-color: #3b82f6;
        color: #1d4ed8;
        background: #eff6ff;
        transform: translateY(-2px);
      }

      &.day-selected {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        border-color: #1e40af;
        color: #ffffff;
        box-shadow: 0 4px 10px rgba(37, 99, 235, 0.3);
        transform: translateY(-1px);
      }
    }

    /* Time Slot Mode Toggles - Material 3 Segmented Control */
    .mode-toggles {
      display: inline-flex;
      gap: 4px;
      background: #f1f5f9;
      padding: 3px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
    }

    .mode-btn {
      border: none;
      background: transparent;
      font-size: 0.78rem;
      font-weight: 600;
      color: #64748b;
      padding: 6px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }

      &.mode-btn-active {
        background: #ffffff;
        color: #1d4ed8;
        font-weight: 700;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);

        mat-icon {
          color: #2563eb;
        }
      }
    }

    /* Preset Slots Grid - Material 3 Interactive Cards */
    .preset-slots-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: 12px;
      margin-top: 4px;
    }

    .time-chip {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 12px;
      border: 1.5px solid #e2e8f0;
      background: #ffffff;
      color: #334155;
      cursor: pointer;
      text-align: left;
      position: relative;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

      .chip-icon-wrap {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: all 0.2s;

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          color: #64748b;
        }
      }

      .chip-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
        flex: 1;
        min-width: 0;
      }

      .chip-label {
        font-size: 0.84rem;
        font-weight: 700;
        color: #1e293b;
        white-space: nowrap;
      }

      .chip-duration {
        font-size: 0.72rem;
        color: #64748b;
        font-weight: 500;
      }

      .chip-check {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #2563eb;
        margin-left: auto;
      }

      &:hover:not(.time-chip-selected) {
        border-color: #93c5fd;
        background: #f8fafc;
        transform: translateY(-2px);
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.05);

        .chip-icon-wrap {
          background: #eff6ff;
          mat-icon {
            color: #2563eb;
          }
        }
      }

      &.time-chip-busy:not(.time-chip-selected) {
        background: #fffbeb;
        border-color: #fcd34d;

        .chip-icon-wrap {
          background: #fef3c7;
          mat-icon { color: #d97706; }
        }
      }
      .busy-tag-txt {
        color: #b45309;
        font-weight: 700;
      }

      &.time-chip-selected {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-color: #3b82f6;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.18);

        .chip-icon-wrap {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          mat-icon {
            color: #ffffff;
          }
        }

        .chip-label {
          color: #1e3a8a;
          font-weight: 800;
        }

        .chip-duration {
          color: #2563eb;
          font-weight: 600;
        }
      }
    }

    /* Custom Time Row */
    .custom-time-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 18px;
    }

    .time-input-group {
      display: flex;
      flex-direction: column;
      gap: 6px;

      label {
        font-size: 0.78rem;
        font-weight: 700;
        color: #475569;
      }
    }

    .time-native-input {
      border: 1.5px solid #cbd5e1;
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 0.95rem;
      font-weight: 700;
      color: #0f172a;
      background: #ffffff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
      transition: all 0.2s;

      &:focus {
        outline: none;
        border-color: #2563eb;
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
      }
    }

    .time-sep {
      color: #64748b;
      margin-top: 20px;
      display: flex;
      align-items: center;

      mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
    }

    .duration-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      color: #15803d;
      padding: 8px 14px;
      border-radius: 10px;
      font-size: 0.85rem;
      border: 1px solid #bbf7d0;
      margin-top: 20px;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: #16a34a;
      }

      strong {
        color: #14532d;
      }
    }

    /* Clash Alert Box */
    .clash-alert-box { background:#fffbeb; border:1.5px solid #fcd34d; border-radius:10px; padding:12px 16px; display:flex; flex-direction:column; gap:8px; }
    .alert-content { display:flex; align-items:flex-start; gap:10px;
      mat-icon{font-size:22px;width:22px;height:22px;color:#d97706;}
      strong{color:#b45309;font-size:.88rem;display:block;}
      p{margin:2px 0 0;font-size:.82rem;color:#92400e;} }
    .clash-override-action { border-top:1px solid #fef3c7; padding-top:6px; font-size:.84rem; }

    /* Form Footer */
    .form-footer { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px; padding-top:10px; border-top:1px solid #f1f5f9; }
    .add-slot-btn { font-weight:600; border-radius:8px; }
    .action-buttons { display:flex; align-items:center; gap:10px; margin-left:auto; }
    .save-all-btn { font-weight:700; border-radius:8px; padding:0 20px; }

    /* Assigned Batches Grid */
    .assignments-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:16px; }
    .assign-card { border-radius:12px; overflow:hidden; border:1px solid #e2e8f0; background:#fff; position:relative; display:flex; flex-direction:column; transition:transform .2s, box-shadow .2s; }
    .assign-card:hover { transform:translateY(-2px); box-shadow:0 8px 24px rgba(0,0,0,0.08); }
    .card-status-strip { height:5px; background:linear-gradient(90deg, #2563eb, #4f46e5); }
    .card-content-wrap { padding:14px 16px; display:flex; flex-direction:column; gap:10px; }
    .period-sequence-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 9px;
      background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%);
      border: 1px solid #dbeafe;
    }
    .psb-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex-wrap: wrap;
    }
    .period-num-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 2px 9px;
      border-radius: 999px;
      background: #2563eb;
      color: #ffffff;
      font-size: 0.74rem;
      font-weight: 800;
      letter-spacing: 0.03em;
      flex-shrink: 0;
    }
    .period-time-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: #1e3a8a;
      font-size: 0.84rem;
      font-weight: 800;
      white-space: nowrap;
    }
    .period-time-pill mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: #2563eb;
    }
    .assign-header { display:flex; justify-content:space-between; align-items:flex-start; }
    .batch-title-row { display:flex; align-items:flex-start; gap:10px;
      .batch-icon{font-size:24px;width:24px;height:24px;color:#1976d2;margin-top:2px;} }
    .batch-name { font-size:1.02rem; color:#0f172a; display:block; line-height:1.3; }
    .subject-chips-list { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
    .subj-badge { background:#e0f2fe; color:#0369a1; font-size:.74rem; font-weight:700; padding:2px 8px; border-radius:6px; }
    .remove-btn { margin-top:-4px; margin-right:-4px; }

    .assign-details-grid { display:flex; flex-direction:column; gap:6px; padding-top:8px; border-top:1px dashed #f1f5f9; }
    .detail-item { display:flex; align-items:center; gap:8px; font-size:.84rem; color:#475569;
      mat-icon{font-size:16px;width:16px;height:16px;color:#94a3b8;} strong{color:#334155;} }

    /* Empty State */
    .empty-state { display:flex; flex-direction:column; align-items:center; text-align:center; padding:50px 20px; color:#64748b; background:#f8fafc; border-radius:14px; border:2px dashed #cbd5e1;
      .empty-icon{font-size:56px;width:56px;height:56px;color:#cbd5e1;margin-bottom:12px;}
      h3{margin:0 0 6px;color:#1e293b;font-size:1.15rem;font-weight:700;}
      p{margin:0 0 20px;font-size:.9rem;max-width:480px;line-height:1.5;} }

    /* Timetable Grid View */
    .timetable-section { display:flex; flex-direction:column; gap:14px; }
    .timetable-header-card { display:flex; justify-content:space-between; align-items:center; background:#ffffff; border-radius:12px; border:1px solid #e2e8f0; padding:14px 18px; flex-wrap:wrap; gap:12px; }
    .tt-header-left { display:flex; align-items:center; gap:12px;
      mat-icon{font-size:28px;width:28px;height:28px;color:#1976d2;}
      h4{margin:0;font-size:1.05rem;font-weight:700;color:#0f172a;}
      .tt-sub{font-size:.82rem;color:#64748b;} }
    .print-inner-btn { border-radius:8px; font-weight:600; color:#475569; }

    .timetable-table-container { background:#fff; border-radius:12px; border:1px solid #e2e8f0; overflow-x:auto; -webkit-overflow-scrolling:touch; box-shadow:0 2px 8px rgba(0,0,0,0.04); }
    .timetable-table { width:100%; border-collapse:collapse; min-width:850px; text-align:center; }
    .timetable-table th, .timetable-table td { border:1px solid #f1f5f9; padding:12px 10px; font-size:.84rem; }
    .timetable-table thead th { background:#f8fafc; color:#334155; font-weight:700; border-bottom:2px solid #e2e8f0; }
    .time-header-col { width:150px; min-width:140px; background:#f1f5f9 !important; font-weight:700; color:#1e293b; }
    .th-day-name { font-size:.92rem; font-weight:700; color:#1e293b; }
    .th-day-count { font-size:.72rem; color:#64748b; font-weight:500; margin-top:2px; }
    .today-col { background:#eff6ff !important; color:#1d4ed8; border-bottom-color:#3b82f6 !important; }

    .time-cell { background:#f8fafc; font-weight:600; color:#475569; }
    .time-slot-label { font-size:.78rem; font-weight:700; color:#1e293b; line-height:1.3; }
    .schedule-cell { vertical-align:top; height:70px; }
    .today-cell { background:#f8faff; }
    .tt-empty-slot { color:#cbd5e1; font-weight:600; font-size:1.1rem; padding-top:14px; }
    .tt-class-chip { background:#e0f2fe; border:1px solid #bae6fd; border-radius:8px; padding:6px 8px; margin-bottom:4px; text-align:left; transition:all .15s; }
    .tt-class-chip:hover { background:#bae6fd; box-shadow:0 2px 6px rgba(2,132,199,0.2); }
    .tt-batch-name { font-weight:700; font-size:.82rem; color:#0369a1; }
    .tt-subject-name { font-size:.74rem; color:#0284c7; margin-top:2px; font-weight:500; }

    /* Printable Routine Sheet (Hidden on Screen) */
    .printable-timetable-sheet { display:none; }

    /* ====================================================================
       MEDIA QUERIES FOR PURE RESPONSIVENESS (DESKTOP, TABLET, MOBILE)
       ==================================================================== */
    @media (max-width: 1024px) {
      .assignments-grid { grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); }
      .field-batch, .field-subject { min-width:200px; }
    }

    @media (max-width: 768px) {
      .page-header { flex-direction:column; align-items:flex-start; }
      .coverage-alert-banner { flex-direction:column; align-items:flex-start; gap:10px; }
      .section-header { flex-direction:column; align-items:stretch; }
      .teacher-title-box { justify-content:space-between; width:100%; }
      .header-action-group { width:100%; justify-content:space-between; }
      .view-toggle-bar { flex:1; }
      .view-toggle-btn { flex:1; justify-content:center; }
      .print-btn, .toggle-btn { flex:none; }

      .slot-row { flex-direction:column; gap:8px; }
      .field-batch, .field-subject { width:100%; min-width:100%; }

      .section-label-bar { flex-direction:column; align-items:flex-start; }
      .presets-row { gap:6px; }
      .preset-pill { font-size:.74rem; padding:4px 8px; }
      .day-pills-row { gap:6px; }
      .day-circle { width:38px; height:34px; font-size:.76rem; }

      .custom-time-row { flex-direction:column; align-items:stretch; }
      .time-sep { display:none; }
      .duration-badge { margin-top:4px; }

      .form-footer { flex-direction:column; align-items:stretch; }
      .add-slot-btn { width:100%; }
      .action-buttons { width:100%; justify-content:space-between; margin-left:0; }
      .save-all-btn { flex:1; }

      .assignments-grid { grid-template-columns:1fr; }
    }

    @media (max-width: 640px) {
      .primary-nav-btn { min-width:0; width:100%; padding:12px 14px; gap:12px; }
      .ct-stats-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .ct-stat-card {
        padding: 10px 11px;
        gap: 10px;
      }
      .ct-stat-card:nth-child(5):last-child {
        grid-column: 1 / -1;
      }
      .stat-icon-wrap {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        flex-shrink: 0;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
      .stat-content { min-width: 0; flex: 1; }
      .stat-val { font-size: 1.15rem; }
      .stat-lbl { font-size: 0.7rem; line-height: 1.25; }
      .ct-toolbar-card { padding: 12px; gap: 10px; }
      .ct-search-box { min-width: 0; width: 100%; }
      .ct-filters {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .filter-group {
        flex-direction: column;
        align-items: stretch;
        gap: 4px;
        min-width: 0;
      }
      .ct-select { width: 100%; min-width: 0; box-sizing: border-box; }
      .view-mode-buttons { grid-column: 1 / -1; width: 100%; .v-btn { flex: 1; } }
      .field-class, .field-section { min-width: 0; width: 100%; }
      .table-teacher-select { min-width: 160px; }
    }

    @media (max-width: 340px) {
      .ct-stats-grid, .ct-filters { grid-template-columns: 1fr; }
    }

    @media (max-width: 480px) {
      .page-title { font-size:1.25rem; }
      .header-action-group { flex-direction:column; align-items:stretch; }
      .print-btn, .toggle-btn { width:100%; justify-content:center; }
      .btn-text { display:inline !important; }
      .preset-slots-grid { grid-template-columns:1fr; }
      .day-circle { width:34px; height:32px; font-size:.72rem; }
    }

    /* Print Stylesheet */
    @media screen {
      .printable-timetable-sheet { display: none !important; }
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 8mm 10mm 10mm 10mm;
      }

      .page-header,
      app-teacher-selector,
      .no-selection,
      .teacher-view-wrapper,
      .coverage-alert-banner,
      .unassigned-hub,
      .unassigned-tray,
      button {
        display: none !important;
      }

      .printable-timetable-sheet {
        display: block !important;
        position: static !important;
        width: 100% !important;
        padding: 0 !important;
        background: #fff !important;
        color: #000 !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
      }
      .print-header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
      .print-institute h2 { margin: 0; font-size: 15pt; font-weight: 800; color: #0f172a; }
      .print-institute p { margin: 2px 0 8px; font-size: 9.5pt; color: #475569; }
      .print-teacher-info h3 { margin: 0 0 4px; font-size: 12pt; color: #0f172a; font-weight: 700; }
      .print-teacher-info p { margin: 2px 0; font-size: 8.5pt; color: #334155; }
      .print-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 8pt; }
      .print-table th, .print-table td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: center; }
      .print-table th { background: #0f172a !important; color: #fff !important; font-weight: 800; text-transform: uppercase; font-size: 7.5pt; -webkit-print-color-adjust: exact; }
      .print-time-col { font-weight: 700; background: #f8fafc !important; width: 110px; color: #1e293b; text-align: left !important; -webkit-print-color-adjust: exact; }
      .print-class-card { background: #e0f2fe !important; border: 1px solid #bae6fd; border-radius: 4px; padding: 4px 6px; margin-bottom: 3px; text-align: left; -webkit-print-color-adjust: exact; }
      .print-class-card strong { display: block; font-size: 8pt; color: #0369a1; }
      .print-class-card span { font-size: 7pt; color: #0284c7; }
      .print-footer { margin-top: 20px; font-size: 7.5pt; color: #64748b; text-align: right; border-top: 1px solid #cbd5e1; padding-top: 6px; }
    }
  `]
})
export class TeacherAssignmentsComponent implements OnInit {
  private readonly secureRoute = inject(SecureRouteStateService);
  private api = API_BASE;

  openSectionStudents(classId: string, sectionId: string): void {
    this.secureRoute.navigate(['/students'], { classId, sectionId });
  }

  openSectionRollCall(classId: string, sectionId: string): void {
    this.secureRoute.navigate(['/students/attendance'], { scope: 'school', classId, sectionId });
  }
  selectedTeacher: TeacherDto | null = null;
  preSelectId: string | null = null;
  assignments: BatchAssignmentDto[] = [];
  batches: BatchDto[] = [];
  schoolClasses: SchoolClassDto[] = [];
  subjects: SubjectDto[] = [];
  batchCoverage: TeacherBatchCoverageReportDto | null = null;

  selectedScope: 'ALL' | 'SCHOOL' | 'COACHING' = 'SCHOOL';

  loading = false;
  saving = false;
  showForm = false;
  showUnassigned = false;
  activeView: 'cards' | 'timetable' = 'cards';
  todayDate = new Date();

  get isCoachingScope(): boolean {
    return !this.authService.hasSchoolModule() || this.selectedScope === 'COACHING';
  }

  get unitLabel(): string {
    return this.isCoachingScope ? 'Batch' : 'Class';
  }

  get unitPluralLabel(): string {
    return this.isCoachingScope ? 'Batches' : 'Classes';
  }

  get assignActionLabel(): string {
    return this.isCoachingScope ? 'Assign Batch' : 'Assign Class & Subject';
  }

  get scopedUnassignedSource(): BatchDto[] {
    if (!this.batchCoverage?.unassignedBatches) return [];
    const raw = this.batchCoverage.unassignedBatches;
    if (this.selectedScope === 'SCHOOL') {
      return raw.filter(b => b.category === 'School');
    }
    if (this.selectedScope === 'COACHING') {
      return raw.filter(b => b.category !== 'School');
    }
    return raw;
  }

  get allDays(): string[] {
    return getWorkingShortDays(this.activeWeeklyOffPattern);
  }

  studentWeeklyOffPattern = 'SundayOnly';
  coachingWeeklyOffPattern = 'SundayOnly';

  get activeWeeklyOffPattern(): string {
    return this.selectedScope === 'COACHING' ? this.coachingWeeklyOffPattern : this.studentWeeklyOffPattern;
  }

  get activeSchedulePresets(): WorkingSchedulePresets {
    return getWorkingSchedulePresets(this.activeWeeklyOffPattern);
  }

  get activeWorkingRangeLabel(): string {
    return getWorkingRangeLabel(this.activeWeeklyOffPattern);
  }

  private readonly defaultSchoolTimeSlots = [
    { value: '08:00 AM - 08:45 AM', duration: '45 mins', start: '08:00', end: '08:45' },
    { value: '08:45 AM - 09:30 AM', duration: '45 mins', start: '08:45', end: '09:30' },
    { value: '09:30 AM - 10:15 AM', duration: '45 mins', start: '09:30', end: '10:15' },
    { value: '10:15 AM - 11:00 AM', duration: '45 mins', start: '10:15', end: '11:00' },
    { value: '11:00 AM - 11:45 AM', duration: '45 mins', start: '11:00', end: '11:45' },
    { value: '11:45 AM - 12:30 PM', duration: '45 mins', start: '11:45', end: '12:30' },
    { value: '12:30 PM - 01:15 PM', duration: '45 mins', start: '12:30', end: '13:15' },
    { value: '01:15 PM - 02:00 PM', duration: '45 mins', start: '13:15', end: '14:00' }
  ];

  private readonly coachingTimeSlots = [
    { value: '07:00 AM - 08:30 AM', duration: '1.5 hrs', start: '07:00', end: '08:30' },
    { value: '08:00 AM - 09:30 AM', duration: '1.5 hrs', start: '08:00', end: '09:30' },
    { value: '09:30 AM - 11:00 AM', duration: '1.5 hrs', start: '09:30', end: '11:00' },
    { value: '11:00 AM - 12:30 PM', duration: '1.5 hrs', start: '11:00', end: '12:30' },
    { value: '03:00 PM - 04:30 PM', duration: '1.5 hrs', start: '15:00', end: '16:30' },
    { value: '04:00 PM - 05:30 PM', duration: '1.5 hrs', start: '16:00', end: '17:30' },
    { value: '05:30 PM - 07:00 PM', duration: '1.5 hrs', start: '17:30', end: '19:00' },
    { value: '07:00 PM - 08:30 PM', duration: '1.5 hrs', start: '19:00', end: '20:30' }
  ];

  schoolConfiguredSlots: { value: string; duration: string; start: string; end: string }[] = [];

  get popularTimeSlots(): { value: string; duration: string; start: string; end: string }[] {
    if (this.isCoachingScope) {
      return this.coachingTimeSlots;
    }
    return this.schoolConfiguredSlots.length > 0 ? this.schoolConfiguredSlots : this.defaultSchoolTimeSlots;
  }

  slots: AssignmentSlot[] = [];
  allTeachers: TeacherDto[] = [];

  // Class Teachers Matrix Hub State
  mainTab: 'TIMETABLE' | 'CLASS_TEACHER' = 'CLASS_TEACHER';
  classTeachersMatrix: ClassTeacherMatrixItemDto[] = [];
  filteredMatrix: ClassTeacherMatrixItemDto[] = [];
  groupedMatrixByClass: { classId: string; className: string; sections: ClassTeacherMatrixItemDto[] }[] = [];
  matrixLoading = false;
  matrixLoaded = false;
  private timetableDataLoaded = false;
  matrixSearch = '';
  matrixClassFilter = 'ALL';
  matrixStatusFilter: 'ALL' | 'ASSIGNED' | 'UNASSIGNED' = 'ALL';
  matrixViewMode: 'cards' | 'grouped' | 'table' = 'cards';
  updatingSectionId: string | null = null;

  // Unassigned Hub Filter & Pagination State
  unassignedSearch = '';
  unassignedSubjectFilter = 'ALL';
  unassignedClassFilter = 'ALL';
  unassignedSortBy: 'name-asc' | 'name-desc' | 'subject' | 'students-desc' = 'name-asc';
  unassignedViewMode: 'cards' | 'table' = 'cards';
  unassignedPage = 1;
  unassignedPageSize = 9;

  get classFilterOptions(): { id: string; label: string }[] {
    if (!this.isCoachingScope && this.schoolClasses.length > 0) {
      return [
        { id: 'ALL', label: 'All Classes' },
        ...this.schoolClasses.map(c => ({ id: c.name, label: c.name }))
      ];
    }
    if (!this.authService.hasCoachingModule()) {
      return [{ id: 'ALL', label: 'All Classes' }];
    }
    return [
      { id: 'ALL', label: 'All Classes/Levels' },
      { id: '09', label: 'Class 9' },
      { id: '10', label: 'Class 10' },
      { id: '11', label: 'Class 11' },
      { id: '12', label: 'Class 12' },
      { id: 'NEET', label: 'NEET' },
      { id: 'JEE', label: 'JEE' },
      { id: 'FND', label: 'Foundation' }
    ];
  }

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    private confirmDialog: ConfirmDialogService,
    private schoolService: SchoolService,
    private dialog: MatDialog,
    public authService: AuthService
  ) {}

  get canManage(): boolean {
    return this.authService.canManageStaff();
  }

  ngOnInit() {
    if (this.authService.hasSchoolModule() && this.canManage) {
      this.mainTab = 'CLASS_TEACHER';
      this.selectedScope = 'SCHOOL';
    } else if (!this.authService.hasSchoolModule()) {
      this.mainTab = 'TIMETABLE';
      this.selectedScope = 'COACHING';
    } else {
      this.mainTab = 'TIMETABLE';
      this.selectedScope = 'SCHOOL';
    }

    this.route.queryParams.subscribe(p => {
      const decoded = this.secureRoute.readParams<{ teacherId?: string; tab?: string }>(p, this.route, ['teacherId', 'tab']);
      if (decoded?.teacherId) this.preSelectId = decoded.teacherId;
      if (decoded?.tab === 'timetable') {
        this.setMainTab('TIMETABLE');
      } else if (decoded?.tab === 'class-teachers' && this.authService.hasSchoolModule() && this.canManage) {
        this.setMainTab('CLASS_TEACHER');
      }
    });

    if (this.mainTab === 'CLASS_TEACHER') {
      this.loadClassTeachersMatrix();
      this.loadAllTeachers();
    } else {
      this.loadTimetableMetadata();
      this.loadAllTeachers();
    }
    this.loadWeeklyOffPolicy();
    this.initSlots();
  }

  private loadTimetableMetadata() {
    if (this.timetableDataLoaded) return;
    this.timetableDataLoaded = true;
    if (this.authService.hasCoachingModule()) {
      this.loadBatches();
    }
    if (this.authService.hasSchoolModule()) {
      this.loadSchoolPeriodSlots();
      if (this.canManage) {
        this.loadSchoolClasses();
      }
    }
    this.loadSubjects();
    if (this.canManage) {
      this.loadBatchCoverage();
    }
  }

  private formatMinutesTo24h(mins: number): string {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h < 10 ? '0' + h : h}:${m < 10 ? '0' + m : m}`;
  }

  loadSchoolPeriodSlots() {
    this.http.get<any[]>(`${this.api}/school/period-slots?activeOnly=true`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: rows => {
        const mapped = (rows || [])
          .filter(r => !r.isBreak && (r.timeSlot || (r.startTime && r.endTime)))
          .map(r => {
            const label = (r.timeSlot || `${r.startTime} - ${r.endTime}`).trim();
            const parsed = this.parseTimeRangeMinutes(label);
            const diffMin = parsed ? (parsed.end - parsed.start) : 45;
            const durationText = diffMin >= 60 && diffMin % 60 === 0
              ? `${diffMin / 60} hr${diffMin > 60 ? 's' : ''}`
              : `${diffMin} mins`;
            return {
              value: label,
              duration: durationText,
              start: parsed ? this.formatMinutesTo24h(parsed.start) : '08:00',
              end: parsed ? this.formatMinutesTo24h(parsed.end) : '08:45'
            };
          });
        if (mapped.length > 0) {
          this.schoolConfiguredSlots = mapped;
          this.syncEmptyBuilderDefaults();
        }
      },
      error: () => {}
    });
  }

  loadWeeklyOffPolicy() {
    this.http.get<any>(`${this.api}/attendance/settings`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: s => {
        if (s?.studentWeeklyOffPattern) this.studentWeeklyOffPattern = s.studentWeeklyOffPattern;
        if (s?.coachingWeeklyOffPattern) this.coachingWeeklyOffPattern = s.coachingWeeklyOffPattern;
        if (!this.showForm && this.slots.length > 0) {
          const workingDays = [...this.activeSchedulePresets.allDays];
          this.slots.forEach(sl => {
            sl.selectedDays = [...workingDays];
          });
        }
      },
      error: () => {}
    });
  }

  setMainTab(tab: 'TIMETABLE' | 'CLASS_TEACHER') {
    if (tab === 'CLASS_TEACHER' && (!this.authService.hasSchoolModule() || !this.canManage)) {
      return;
    }
    this.mainTab = tab;
    if (tab === 'CLASS_TEACHER' && !this.matrixLoaded) {
      this.loadClassTeachersMatrix();
    } else if (tab === 'TIMETABLE') {
      this.loadTimetableMetadata();
    }
  }

  loadClassTeachersMatrix() {
    this.matrixLoading = true;
    this.schoolService.getClassTeachersMatrix().subscribe({
      next: (data) => {
        this.classTeachersMatrix = data || [];
        this.matrixLoading = false;
        this.matrixLoaded = true;
        this.applyMatrixFilters();
      },
      error: () => {
        this.matrixLoading = false;
      }
    });
  }

  applyMatrixFilters() {
    let list = this.classTeachersMatrix || [];
    if (this.matrixClassFilter !== 'ALL') {
      list = list.filter(m => m.classId === this.matrixClassFilter);
    }
    if (this.matrixStatusFilter === 'ASSIGNED') {
      list = list.filter(m => !!m.classTeacherId);
    } else if (this.matrixStatusFilter === 'UNASSIGNED') {
      list = list.filter(m => !m.classTeacherId);
    }
    if (this.matrixSearch && this.matrixSearch.trim()) {
      const q = this.matrixSearch.toLowerCase().trim();
      list = list.filter(m =>
        m.className.toLowerCase().includes(q) ||
        m.sectionName.toLowerCase().includes(q) ||
        (m.classTeacherName && m.classTeacherName.toLowerCase().includes(q)) ||
        (m.classTeacherEmployeeCode && m.classTeacherEmployeeCode.toLowerCase().includes(q))
      );
    }
    this.filteredMatrix = list;

    const groups: { [key: string]: { classId: string; className: string; sections: ClassTeacherMatrixItemDto[] } } = {};
    for (const m of list) {
      if (!groups[m.classId]) {
        groups[m.classId] = {
          classId: m.classId,
          className: m.className,
          sections: []
        };
      }
      groups[m.classId].sections.push(m);
    }
    this.groupedMatrixByClass = Object.values(groups);
  }

  trackBySection(index: number, item: ClassTeacherMatrixItemDto): string {
    return item.sectionId;
  }

  get unassignedClassTeachersCount(): number {
    return this.classTeachersMatrix.filter(m => !m.classTeacherId).length;
  }

  get assignedClassTeachersCount(): number {
    return this.classTeachersMatrix.filter(m => !!m.classTeacherId).length;
  }

  get classTeachersCoveragePercent(): number {
    if (this.classTeachersMatrix.length === 0) return 0;
    return Math.round((this.assignedClassTeachersCount / this.classTeachersMatrix.length) * 100);
  }

  get totalSchoolStudentsCount(): number {
    return this.classTeachersMatrix.reduce((acc, m) => acc + (m.studentCount || 0), 0);
  }

  get matrixUniqueClasses(): { id: string; name: string }[] {
    const map = new Map<string, string>();
    this.classTeachersMatrix.forEach(m => {
      if (!map.has(m.classId)) map.set(m.classId, m.className);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }

  openAssignDialog(sec: ClassTeacherMatrixItemDto) {
    const dialogRef = this.dialog.open(QuickClassTeacherDialogComponent, {
      width: '520px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      autoFocus: false,
      data: {
        sectionId: sec.sectionId,
        sectionName: sec.sectionName,
        className: sec.className,
        currentClassTeacherId: sec.classTeacherId,
        currentClassTeacherName: sec.classTeacherName,
        teachers: this.allTeachers
      }
    });

    dialogRef.afterClosed().subscribe(res => {
      if (res?.success) {
        this.loadClassTeachersMatrix();
      }
    });
  }

  openSectionRoutineDialog(sec: ClassTeacherMatrixItemDto) {
    const dialogRef = this.dialog.open(SectionRoutineDialogComponent, {
      width: '1180px',
      maxWidth: '96vw',
      data: {
        sectionId: sec.sectionId,
        sectionName: sec.sectionName,
        classId: sec.classId,
        className: sec.className,
        classTeacherId: sec.classTeacherId,
        classTeacherName: sec.classTeacherName,
        classTeacherPhone: sec.classTeacherPhone,
        teachers: this.allTeachers
      }
    });

    dialogRef.afterClosed().subscribe(() => {
      this.loadClassTeachersMatrix();
    });
  }

  confirmUnassign(sec: ClassTeacherMatrixItemDto) {
    this.confirmDialog.confirm(
      'Remove Class Teacher',
      `Are you sure you want to remove ${sec.classTeacherName} as Class Teacher for ${sec.className} - ${sec.sectionName}?`,
      'Remove Faculty',
      'Cancel',
      'warning'
    ).subscribe(confirmed => {
      if (confirmed) {
        this.schoolService.quickAssignClassTeacher(sec.sectionId, null, false).subscribe({
          next: () => this.loadClassTeachersMatrix(),
          error: (err) => alert(err.error?.message || 'Failed to remove Class Teacher.')
        });
      }
    });
  }

  loadAllTeachers() {
    this.http.get<any>(`${this.api}/teachers/paged?pageSize=500&sortBy=fullName&isActive=true`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: r => this.allTeachers = (r.items || []).filter((t: TeacherDto) => t.isActive),
      error: () => this.allTeachers = []
    });
  }

  loadBatches() {
    this.http.get<BatchDto[]>(`${this.api}/batches`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: b => this.batches = b,
      error: () => {}
    });
  }

  loadSchoolClasses() {
    this.http.get<SchoolClassDto[]>(`${this.api}/school/classes?activeOnly=true`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: c => {
        this.schoolClasses = c || [];
        this.syncEmptyBuilderDefaults();
      },
      error: () => {}
    });
  }

  loadSubjects() {
    this.http.get<SubjectDto[]>(`${this.api}/Subjects?activeOnly=true`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: s => {
        if (s && s.length > 0) {
          this.subjects = s;
        } else {
          this.fallbackSubjects();
        }
      },
      error: () => this.fallbackSubjects()
    });
  }

  loadBatchCoverage() {
    this.http.get<TeacherBatchCoverageReportDto>(`${this.api}/teachers/reports/batch-coverage`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: res => this.batchCoverage = res,
      error: () => {}
    });
  }

  private fallbackSubjects() {
    const extracted = Array.from(new Set(this.batches.map(b => b.subject).filter(Boolean)));
    if (extracted.length > 0) {
      this.subjects = extracted.map(name => ({ id: name, name, isActive: true }));
    }
  }

  // Scope Switcher & Coverage Getters
  setScope(scope: 'ALL' | 'SCHOOL' | 'COACHING') {
    this.selectedScope = scope;
    this.unassignedPage = 1;
  }

  totalScopeCount(scope: 'ALL' | 'SCHOOL' | 'COACHING'): number {
    if (!this.batchCoverage) return 0;
    const allAssigned = this.batchCoverage.allAssignments || [];
    const allUnassigned = this.batchCoverage.unassignedBatches || [];
    if (scope === 'ALL') return this.batchCoverage.totalBatches;
    if (scope === 'SCHOOL') {
      const assignedSchool = allAssigned.filter((a: BatchAssignmentDto) => !!a.classId).length;
      const unassignedSchool = allUnassigned.filter((b: BatchDto) => b.category === 'School').length;
      return assignedSchool + unassignedSchool;
    }
    const assignedCoaching = allAssigned.filter((a: BatchAssignmentDto) => !a.classId).length;
    const unassignedCoaching = allUnassigned.filter((b: BatchDto) => b.category !== 'School').length;
    return assignedCoaching + unassignedCoaching;
  }

  get scopeCoverageData(): { title: string; assigned: number; total: number; unassigned: number; percentage: number } {
    if (!this.batchCoverage) {
      return { title: 'Batch & Class Coverage', assigned: 0, total: 0, unassigned: 0, percentage: 0 };
    }
    const allAssigned = this.batchCoverage.allAssignments || [];
    const allUnassigned = this.batchCoverage.unassignedBatches || [];

    let assigned = this.batchCoverage.assignedBatchesCount;
    let unassigned = this.batchCoverage.unassignedBatchesCount;
    let title = 'Overall Teaching Coverage';

    if (this.selectedScope === 'SCHOOL') {
      assigned = allAssigned.filter((a: BatchAssignmentDto) => !!a.classId).length;
      unassigned = allUnassigned.filter((b: BatchDto) => b.category === 'School').length;
      title = 'School Classes Coverage';
    } else if (this.selectedScope === 'COACHING') {
      assigned = allAssigned.filter((a: BatchAssignmentDto) => !a.classId).length;
      unassigned = allUnassigned.filter((b: BatchDto) => b.category !== 'School').length;
      title = 'Coaching Batches Coverage';
    }

    const total = assigned + unassigned;
    const percentage = total > 0 ? Math.round((assigned / total) * 100) : 0;
    return { title, assigned, total, unassigned, percentage };
  }

  get filteredActiveAssignments(): BatchAssignmentDto[] {
    if (!this.assignments) return [];
    let list: BatchAssignmentDto[];
    if (this.selectedScope === 'ALL') list = [...this.assignments];
    else if (this.selectedScope === 'SCHOOL') list = this.assignments.filter(a => !!a.classId);
    else list = this.assignments.filter(a => !a.classId);

    return list.sort((a, b) => {
      const ra = this.parseTimeRangeMinutes(a.timeSlot);
      const rb = this.parseTimeRangeMinutes(b.timeSlot);
      const startA = ra ? ra.start : 9999;
      const startB = rb ? rb.start : 9999;
      if (startA !== startB) return startA - startB;
      const endA = ra ? ra.end : 9999;
      const endB = rb ? rb.end : 9999;
      if (endA !== endB) return endA - endB;
      return (a.batchName || '').localeCompare(b.batchName || '');
    });
  }

  onTeacherSelected(t: TeacherDto) {
    this.selectedTeacher = t;
    this.assignments = [];
    this.loadAssignments();
  }

  loadAssignments() {
    if (!this.selectedTeacher) return;
    this.loading = true;
    this.http.get<BatchAssignmentDto[]>(`${this.api}/teachers/${this.selectedTeacher.id}/batch-assignments`, {
      headers: { 'X-Skip-Loader': 'true' }
    }).subscribe({
      next: r => {
        this.assignments = r || [];
        this.loading = false;
        if (!this.showForm) {
          this.initSlots();
        } else {
          this.syncEmptyBuilderDefaults();
        }
        this.checkClashes();
      },
      error: () => this.loading = false
    });
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (this.showForm) {
      if (this.slots.length === 0) {
        this.initSlots();
      } else {
        this.syncEmptyBuilderDefaults();
      }
      this.checkClashes();
    }
  }

  initSlots() {
    this.slots = [this.createNewSlot([])];
  }

  private getTeacherDefaultClassSection(): { classId?: string; sectionId?: string } {
    if (!this.selectedTeacher) return {};

    // 1. Prefer previously allocated School Class/Section for this teacher
    const existingSchoolAssign = (this.assignments || []).find(a => !!a.classId);
    if (existingSchoolAssign?.classId) {
      let secId = existingSchoolAssign.sectionId || '';
      if (!secId) {
        const secs = this.getSectionsForClass(existingSchoolAssign.classId);
        if (secs.length > 0) secId = secs[0].id;
      }
      return { classId: existingSchoolAssign.classId, sectionId: secId || undefined };
    }

    // 2. Fallback to teacher's Class Teacher assignment (if available in matrix)
    const ctMatch = (this.classTeachersMatrix || []).find(m => m.classTeacherId === this.selectedTeacher!.id);
    if (ctMatch?.classId) {
      return { classId: ctMatch.classId, sectionId: ctMatch.sectionId || undefined };
    }

    return {};
  }

  private parseTimeMinutes(timeToken: string): number | null {
    const m = timeToken.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const mer = (m[3] || '').toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + min;
  }

  private parseTimeRangeMinutes(rangeStr?: string | null): { start: number; end: number } | null {
    if (!rangeStr) return null;
    const parts = rangeStr.split('-');
    if (parts.length !== 2) return null;
    const start = this.parseTimeMinutes(parts[0]);
    const end = this.parseTimeMinutes(parts[1]);
    if (start === null || end === null || end <= start) return null;
    return { start, end };
  }

  private timeRangesOverlap(aStr: string, bStr: string): boolean {
    if (aStr.trim().toLowerCase() === bStr.trim().toLowerCase()) return true;
    const a = this.parseTimeRangeMinutes(aStr);
    const b = this.parseTimeRangeMinutes(bStr);
    if (!a || !b) return false;
    return a.start < b.end && b.start < a.end;
  }

  getPresetBusyReason(slot: AssignmentSlot, presetValue: string): string | null {
    const days = slot.selectedDays && slot.selectedDays.length > 0 ? slot.selectedDays : this.activeSchedulePresets.allDays;

    for (const existing of (this.assignments || [])) {
      if (!existing.daysOfWeek || !existing.timeSlot) continue;
      const existingDays = existing.daysOfWeek.split(',').map(d => d.trim());
      if (!days.some(d => existingDays.includes(d))) continue;
      if (this.timeRangesOverlap(existing.timeSlot, presetValue)) {
        return `Already assigned to ${existing.batchName || existing.className || 'another class'} (${existing.subject})`;
      }
    }

    for (const other of (this.slots || [])) {
      if (other === slot) continue;
      const otherTime = this.getFormattedTimeSlot(other);
      const otherDays = other.selectedDays || [];
      if (days.some(d => otherDays.includes(d)) && this.timeRangesOverlap(otherTime, presetValue)) {
        return 'Already selected in another slot above';
      }
    }

    return null;
  }

  private pickNextAvailablePresetSlot(days: string[], pendingSlots: AssignmentSlot[]): { value: string; start: string; end: string } {
    for (const ps of this.popularTimeSlots) {
      let busy = false;

      for (const existing of (this.assignments || [])) {
        if (!existing.daysOfWeek || !existing.timeSlot) continue;
        const existingDays = existing.daysOfWeek.split(',').map(d => d.trim());
        if (days.some(d => existingDays.includes(d)) && this.timeRangesOverlap(existing.timeSlot, ps.value)) {
          busy = true;
          break;
        }
      }

      if (!busy) {
        for (const other of pendingSlots) {
          const otherTime = this.getFormattedTimeSlot(other);
          const otherDays = other.selectedDays || [];
          if (days.some(d => otherDays.includes(d)) && this.timeRangesOverlap(otherTime, ps.value)) {
            busy = true;
            break;
          }
        }
      }

      if (!busy) {
        return ps;
      }
    }
    return this.popularTimeSlots[1] || this.popularTimeSlots[0];
  }

  private syncEmptyBuilderDefaults() {
    if (!this.selectedTeacher || this.slots.length === 0) return;
    const defaults = this.getTeacherDefaultClassSection();
    const fallbackPreset = this.pickNextAvailablePresetSlot(
      this.slots[0].selectedDays?.length ? this.slots[0].selectedDays : this.activeSchedulePresets.allDays,
      []
    );

    this.slots.forEach((slot, idx) => {
      if (slot.assignmentType === 'school' && !slot.classId && defaults.classId) {
        slot.classId = defaults.classId;
        slot.sectionId = defaults.sectionId;
      }
      if (!slot.subject && this.selectedTeacher?.specialization) {
        const match = this.subjects.find(s => s.name.toLowerCase() === this.selectedTeacher!.specialization!.toLowerCase());
        if (match) {
          slot.subject = match.name;
          slot.selectedSubjects = [match.name];
        }
      }
      if (idx === 0 && slot.timeSlotMode === 'preset') {
        const presetExists = this.popularTimeSlots.some(p => p.value === slot.presetSlot);
        const currentBusy = this.getPresetBusyReason(slot, slot.presetSlot);
        if (currentBusy || !presetExists) {
          slot.presetSlot = fallbackPreset.value;
          slot.startTime = fallbackPreset.start;
          slot.endTime = fallbackPreset.end;
        }
      }
    });
    this.checkClashes();
  }

  createNewSlot(existingBuilderSlots?: AssignmentSlot[]): AssignmentSlot {
    let defaultSubject = '';
    if (this.selectedTeacher?.specialization) {
      const match = this.subjects.find(s => s.name.toLowerCase() === this.selectedTeacher!.specialization!.toLowerCase());
      if (match) {
        defaultSubject = match.name;
      }
    }

    const defaults = this.getTeacherDefaultClassSection();
    const defaultDays = [...this.activeSchedulePresets.allDays];
    const pending = existingBuilderSlots ?? this.slots;
    const nextPreset = this.pickNextAvailablePresetSlot(defaultDays, pending);

    return {
      id: Math.random().toString(36).substring(2, 9),
      assignmentType: this.selectedScope === 'SCHOOL' ? 'school' : 'coaching',
      batchId: '',
      classId: defaults.classId,
      sectionId: defaults.sectionId,
      subject: defaultSubject,
      selectedSubjects: defaultSubject ? [defaultSubject] : [],
      selectedDays: defaultDays,
      timeSlotMode: 'preset',
      presetSlot: nextPreset.value,
      startTime: nextPreset.start,
      endTime: nextPreset.end,
      clashWarning: null,
      allowClashOverride: false
    };
  }

  addSlot() {
    this.slots.push(this.createNewSlot(this.slots));
    this.checkClashes();
  }

  removeSlot(index: number) {
    if (this.slots.length > 1) {
      this.slots.splice(index, 1);
      this.checkClashes();
    }
  }

  getBatchName(batchId: string): string {
    const b = this.batches.find(x => x.id === batchId);
    return b ? b.name : '';
  }

  getSectionsForClass(classId: string | undefined): SchoolSectionDto[] {
    if (!classId) return [];
    const cls = this.schoolClasses.find(c => c.id === classId);
    return cls?.sections || [];
  }

  onClassChanged(slot: AssignmentSlot) {
    const cls = this.schoolClasses.find(c => c.id === slot.classId);
    slot.sectionId = '';
    if (cls && cls.sections && cls.sections.length > 0) {
      slot.sectionId = cls.sections[0].id;
    }
    this.checkClashes();
  }

  onSectionChanged(slot: AssignmentSlot) {
    this.checkClashes();
  }

  setSlotType(slot: AssignmentSlot, type: 'coaching' | 'school') {
    slot.assignmentType = type;
    if (type === 'school') {
      slot.batchId = '';
      if (!slot.classId && this.schoolClasses.length > 0) {
        slot.classId = this.schoolClasses[0].id;
        this.onClassChanged(slot);
      }
    } else {
      slot.classId = undefined;
      slot.sectionId = undefined;
    }
    this.checkClashes();
  }

  getSlotSummary(slot: AssignmentSlot): string {
    const subjTag = slot.subject ? ` • ${slot.subject}` : '';
    if (slot.assignmentType === 'school') {
      const cls = this.schoolClasses.find(c => c.id === slot.classId);
      const sec = this.getSectionsForClass(slot.classId).find(s => s.id === slot.sectionId);
      if (cls && sec) return `School: ${cls.name} - Sec ${sec.name}${subjTag}`;
      if (cls) return `School: ${cls.name}${subjTag}`;
      return `School Class (Not selected)${subjTag}`;
    } else {
      const b = this.batches.find(x => x.id === slot.batchId);
      return b ? `Coaching: ${b.name}${subjTag}` : `Coaching Batch (Not selected)${subjTag}`;
    }
  }

  getSlotDisplayName(slot: AssignmentSlot): string {
    if (slot.assignmentType === 'school') {
      const cls = this.schoolClasses.find(c => c.id === slot.classId);
      const sec = this.getSectionsForClass(slot.classId).find(s => s.id === slot.sectionId);
      return cls ? `${cls.name} (${sec ? sec.name : 'All'})` : 'School Class';
    }
    return this.getBatchName(slot.batchId) || 'Coaching Batch';
  }

  isSlotTargetSelected(s: AssignmentSlot): boolean {
    return s.assignmentType === 'school' ? !!s.classId : !!s.batchId;
  }

  onSubjectChanged(slot: AssignmentSlot) {
    slot.selectedSubjects = slot.subject ? [slot.subject] : [];
    this.checkClashes();
  }

  onBatchChanged(slot: AssignmentSlot) {
    const batch = this.batches.find(b => b.id === slot.batchId);
    if (batch && batch.subject) {
      if (!slot.subject) {
        const found = this.subjects.find(s => s.name.toLowerCase() === batch.subject.toLowerCase());
        slot.subject = found ? found.name : batch.subject;
        slot.selectedSubjects = [slot.subject];
      }
    }
    this.checkClashes();
  }

  // Smart Unassigned Filtering & Pagination Methods
  get isFilterActive(): boolean {
    return !!this.unassignedSearch.trim() || this.unassignedSubjectFilter !== 'ALL' || this.unassignedClassFilter !== 'ALL' || this.unassignedSortBy !== 'name-asc';
  }

  get unassignedSubjectTabs(): { name: string; count: number }[] {
    if (!this.batchCoverage?.unassignedBatches) return [];
    let source = this.batchCoverage.unassignedBatches;
    if (this.selectedScope === 'SCHOOL') {
      source = source.filter(b => b.category === 'School');
    } else if (this.selectedScope === 'COACHING') {
      source = source.filter(b => b.category !== 'School');
    }
    const map = new Map<string, number>();
    let total = 0;
    for (const b of source) {
      total++;
      const s = (b.subject || 'General').trim();
      map.set(s, (map.get(s) || 0) + 1);
    }
    const list = Array.from(map.entries()).map(([name, count]) => ({ name, count }));
    list.sort((a, b) => b.count - a.count);
    return [{ name: 'ALL', count: total }, ...list];
  }

  get totalUnassignedStudents(): number {
    if (!this.batchCoverage?.unassignedBatches) return 0;
    let source = this.batchCoverage.unassignedBatches;
    if (this.selectedScope === 'SCHOOL') {
      source = source.filter(b => b.category === 'School');
    } else if (this.selectedScope === 'COACHING') {
      source = source.filter(b => b.category !== 'School');
    }
    return source.reduce((acc, b) => acc + (b.studentCount || 0), 0);
  }

  get filteredUnassignedBatches(): BatchDto[] {
    if (!this.batchCoverage?.unassignedBatches) return [];
    let list = [...this.batchCoverage.unassignedBatches];

    // Scope filter (ALL vs SCHOOL vs COACHING)
    if (this.selectedScope === 'SCHOOL') {
      list = list.filter(b => b.category === 'School');
    } else if (this.selectedScope === 'COACHING') {
      list = list.filter(b => b.category !== 'School');
    }

    // Search query filter
    if (this.unassignedSearch.trim()) {
      const q = this.unassignedSearch.toLowerCase().trim();
      list = list.filter(b =>
        (b.name && b.name.toLowerCase().includes(q)) ||
        (b.subject && b.subject.toLowerCase().includes(q)) ||
        (b.academicYear && b.academicYear.toLowerCase().includes(q))
      );
    }

    // Subject tab filter
    if (this.unassignedSubjectFilter !== 'ALL') {
      list = list.filter(b => (b.subject || 'General').toLowerCase() === this.unassignedSubjectFilter.toLowerCase());
    }

    // Class / Level filter
    if (this.unassignedClassFilter !== 'ALL') {
      const cf = this.unassignedClassFilter.toLowerCase();
      list = list.filter(b => b.name && b.name.toLowerCase().includes(cf));
    }

    // Sort order
    switch (this.unassignedSortBy) {
      case 'name-asc':
        list.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'name-desc':
        list.sort((a, b) => b.name.localeCompare(a.name));
        break;
      case 'subject':
        list.sort((a, b) => (a.subject || '').localeCompare(b.subject || '') || a.name.localeCompare(b.name));
        break;
      case 'students-desc':
        list.sort((a, b) => (b.studentCount || 0) - (a.studentCount || 0) || a.name.localeCompare(b.name));
        break;
    }

    return list;
  }

  get totalUnassignedPages(): number {
    if (this.unassignedPageSize <= 0) return 1;
    return Math.ceil(this.filteredUnassignedBatches.length / this.unassignedPageSize) || 1;
  }

  get pagedUnassignedBatches(): BatchDto[] {
    if (this.unassignedPageSize <= 0) return this.filteredUnassignedBatches;
    const start = (this.unassignedPage - 1) * this.unassignedPageSize;
    return this.filteredUnassignedBatches.slice(start, start + this.unassignedPageSize);
  }

  get unassignedStartIndex(): number {
    if (this.filteredUnassignedBatches.length === 0) return 0;
    return (this.unassignedPage - 1) * this.unassignedPageSize;
  }

  get unassignedEndIndex(): number {
    if (this.unassignedPageSize <= 0) return this.filteredUnassignedBatches.length;
    return Math.min(this.unassignedStartIndex + this.unassignedPageSize, this.filteredUnassignedBatches.length);
  }

  onUnassignedFilterChange() {
    this.unassignedPage = 1;
  }

  setSubjectFilter(tabName: string) {
    this.unassignedSubjectFilter = tabName;
    this.unassignedPage = 1;
  }

  setPageSize(size: number) {
    this.unassignedPageSize = size;
    this.unassignedPage = 1;
  }

  setUnassignedPage(page: number) {
    if (page >= 1 && page <= this.totalUnassignedPages) {
      this.unassignedPage = page;
    }
  }

  resetUnassignedFilters() {
    this.unassignedSearch = '';
    this.unassignedSubjectFilter = 'ALL';
    this.unassignedClassFilter = 'ALL';
    this.unassignedSortBy = 'name-asc';
    this.unassignedPage = 1;
  }

  getSubjectBadgeStyle(subject: string | undefined): { bg: string; color: string; border: string } {
    const sub = (subject || '').toLowerCase();
    if (sub.includes('bio')) {
      return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
    } else if (sub.includes('chem')) {
      return { bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' };
    } else if (sub.includes('math') || sub.includes('mth')) {
      return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
    } else if (sub.includes('phy')) {
      return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
    } else if (sub.includes('acc') || sub.includes('eco') || sub.includes('comm')) {
      return { bg: '#fdf2f8', color: '#be185d', border: '#fbcfe8' };
    } else if (sub.includes('eng')) {
      return { bg: '#f0fdfa', color: '#0f766e', border: '#99f6e4' };
    }
    return { bg: '#f1f5f9', color: '#475569', border: '#e2e8f0' };
  }

  openQuickAssignModal(batch: BatchDto) {
    const dialogRef = this.dialog.open(TeacherQuickAssignDialogComponent, {
      width: '580px',
      data: {
        batch,
        teachers: this.allTeachers
      }
    });

    dialogRef.afterClosed().subscribe((res: { teacher: TeacherDto } | undefined) => {
      if (res && res.teacher) {
        this.selectedTeacher = res.teacher;
        this.preSelectId = res.teacher.id;
        this.loadAssignments();
        this.quickAssignBatch(batch);
      }
    });
  }

  quickAssignBatch(batch: BatchDto) {
    if (!this.selectedTeacher) {
      this.openQuickAssignModal(batch);
      return;
    }
    this.showForm = true;
    const newSlot = this.createNewSlot();
    if (batch.category === 'School') {
      newSlot.assignmentType = 'school';
      newSlot.classId = batch.classId;
      newSlot.sectionId = batch.sectionId;
    } else {
      newSlot.assignmentType = 'coaching';
      newSlot.batchId = batch.id;
    }
    if (batch.subject) {
      const found = this.subjects.find(s => s.name.toLowerCase() === batch.subject.toLowerCase());
      newSlot.subject = found ? found.name : batch.subject;
      newSlot.selectedSubjects = [newSlot.subject];
    }
    this.slots = [newSlot];
    this.checkClashes();
    setTimeout(() => {
      document.getElementById('assignBuilder')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  }

  // Days Selection Helpers (100% dynamic from Weekly Off Policy)
  applyDayPreset(slot: AssignmentSlot, preset: 'MWF' | 'TTS' | 'DAILY' | 'WEEKEND' | 'ALL') {
    const presets = this.activeSchedulePresets;
    switch (preset) {
      case 'MWF':
        slot.selectedDays = [...presets.oddDays];
        break;
      case 'TTS':
        slot.selectedDays = [...presets.evenDays];
        break;
      case 'DAILY':
        slot.selectedDays = [...presets.allDays];
        break;
      case 'WEEKEND':
        slot.selectedDays = [...presets.fiveDayDays];
        break;
      case 'ALL':
        slot.selectedDays = [...this.allDays];
        break;
    }
    this.checkClashes();
  }

  isPresetActive(slot: AssignmentSlot, preset: 'MWF' | 'TTS' | 'DAILY' | 'WEEKEND' | 'ALL'): boolean {
    const presets = this.activeSchedulePresets;
    const targetMap = {
      MWF: presets.oddDays,
      TTS: presets.evenDays,
      DAILY: presets.allDays,
      WEEKEND: presets.fiveDayDays,
      ALL: [...this.allDays]
    };
    const target = targetMap[preset];
    if (slot.selectedDays.length !== target.length) return false;
    return target.every(d => slot.selectedDays.includes(d));
  }

  toggleDay(slot: AssignmentSlot, day: string) {
    const idx = slot.selectedDays.indexOf(day);
    if (idx > -1) {
      slot.selectedDays.splice(idx, 1);
    } else {
      slot.selectedDays.push(day);
      slot.selectedDays.sort((a, b) => this.allDays.indexOf(a) - this.allDays.indexOf(b));
    }
    this.checkClashes();
  }

  isDaySelected(slot: AssignmentSlot, day: string): boolean {
    return slot.selectedDays.includes(day);
  }

  clearDays(slot: AssignmentSlot) {
    slot.selectedDays = [];
    this.checkClashes();
  }

  // Time Slot Helpers
  setTimeSlotMode(slot: AssignmentSlot, mode: 'preset' | 'custom') {
    slot.timeSlotMode = mode;
    this.checkClashes();
  }

  selectPresetSlot(slot: AssignmentSlot, presetValue: string) {
    slot.presetSlot = presetValue;
    this.checkClashes();
  }

  onCustomTimeChange(slot: AssignmentSlot) {
    this.checkClashes();
  }

  getCustomDuration(slot: AssignmentSlot): string {
    if (!slot.startTime || !slot.endTime) return '0 mins';
    const [sh, sm] = slot.startTime.split(':').map(Number);
    const [eh, em] = slot.endTime.split(':').map(Number);
    let diff = (eh * 60 + em) - (sh * 60 + sm);
    if (diff <= 0) return 'Invalid time range';
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hours > 0 && mins > 0) return `${hours} hr ${mins} mins`;
    if (hours > 0) return `${hours} hr`;
    return `${mins} mins`;
  }

  getFormattedTimeSlot(slot: AssignmentSlot): string {
    if (slot.timeSlotMode === 'preset') {
      return slot.presetSlot;
    }
    const formatTime = (t: string) => {
      if (!t) return '';
      const [h, m] = t.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hr = h % 12 || 12;
      return `${hr < 10 ? '0' + hr : hr}:${m < 10 ? '0' + m : m} ${ampm}`;
    };
    return `${formatTime(slot.startTime)} - ${formatTime(slot.endTime)}`;
  }

  // Form Workload Calculations
  get formClassesPerWeek(): number {
    return this.slots.reduce((sum, s) => this.isSlotTargetSelected(s) ? sum + s.selectedDays.length : sum, 0);
  }

  get formHoursPerWeek(): string {
    let totalMinutes = 0;
    for (const slot of this.slots) {
      if (!this.isSlotTargetSelected(slot) || slot.selectedDays.length === 0) continue;
      let slotDurationMin = this.isCoachingScope ? 90 : 45;
      if (slot.timeSlotMode === 'custom' && slot.startTime && slot.endTime) {
        const [sh, sm] = slot.startTime.split(':').map(Number);
        const [eh, em] = slot.endTime.split(':').map(Number);
        const diff = (eh * 60 + em) - (sh * 60 + sm);
        if (diff > 0) slotDurationMin = diff;
      } else {
        const parsed = this.parseTimeRangeMinutes(slot.presetSlot);
        if (parsed && parsed.end > parsed.start) {
          slotDurationMin = parsed.end - parsed.start;
        }
      }
      totalMinutes += (slotDurationMin * slot.selectedDays.length);
    }
    return (totalMinutes / 60).toFixed(1);
  }

  // Saved Workload KPIs
  get totalClassesPerWeek(): number {
    return this.assignments.reduce((sum, a) => {
      if (!a.daysOfWeek) return sum;
      return sum + a.daysOfWeek.split(',').map(d => d.trim()).filter(Boolean).length;
    }, 0);
  }

  get totalHoursPerWeek(): string {
    let totalHours = 0;
    for (const a of this.assignments) {
      if (!a.daysOfWeek) continue;
      const daysCount = a.daysOfWeek.split(',').map(d => d.trim()).filter(Boolean).length;
      let hoursPerClass = 1.5;
      if (a.timeSlot) {
        const parts = a.timeSlot.split('-');
        if (parts.length === 2) {
          const parseTime = (str: string) => {
            const m = str.trim().match(/(\d+):(\d+)\s*(AM|PM)/i);
            if (!m) return null;
            let hr = parseInt(m[1], 10);
            const min = parseInt(m[2], 10);
            const isPM = m[3].toUpperCase() === 'PM';
            if (isPM && hr < 12) hr += 12;
            if (!isPM && hr === 12) hr = 0;
            return hr * 60 + min;
          };
          const startM = parseTime(parts[0]);
          const endM = parseTime(parts[1]);
          if (startM !== null && endM !== null && endM > startM) {
            hoursPerClass = (endM - startM) / 60;
          }
        }
      }
      totalHours += (daysCount * hoursPerClass);
    }
    return totalHours.toFixed(1);
  }

  // Schedule Clash Detection
  checkClashes() {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.clashWarning = null;
      if (!this.isSlotTargetSelected(slot) || slot.selectedDays.length === 0) continue;

      const currentSlotTime = this.getFormattedTimeSlot(slot);

      // 1. Check against existing saved assignments
      for (const existing of this.assignments) {
        if (!existing.daysOfWeek || !existing.timeSlot) continue;
        const existingDays = existing.daysOfWeek.split(',').map(d => d.trim());
        const hasDayOverlap = slot.selectedDays.some(d => existingDays.includes(d));

        if (hasDayOverlap && existing.timeSlot.trim().toLowerCase() === currentSlotTime.trim().toLowerCase()) {
          slot.clashWarning = `Overlaps with previously assigned batch "${existing.batchName}" on (${slot.selectedDays.filter(d => existingDays.includes(d)).join(', ')}) at (${existing.timeSlot}).`;
          break;
        }
      }

      // 2. Check against other slots in the current form
      if (!slot.clashWarning) {
        for (let j = 0; j < this.slots.length; j++) {
          if (i === j) continue;
          const other = this.slots[j];
          if (!this.isSlotTargetSelected(other) || other.selectedDays.length === 0) continue;

          const otherSlotTime = this.getFormattedTimeSlot(other);
          const hasDayOverlap = slot.selectedDays.some(d => other.selectedDays.includes(d));

          if (hasDayOverlap && currentSlotTime.trim().toLowerCase() === otherSlotTime.trim().toLowerCase()) {
            slot.clashWarning = `Overlaps with Slot #${j + 1} ("${this.getSlotDisplayName(other)}") at the same time (${currentSlotTime}).`;
            break;
          }
        }
      }
    }
  }

  isFormValid(): boolean {
    if (!this.selectedTeacher || this.slots.length === 0) return false;
    for (const slot of this.slots) {
      if (slot.assignmentType === 'school') {
        if (!slot.classId) return false;
      } else {
        if (!slot.batchId) return false;
      }
      const subj = (slot.subject || (slot.selectedSubjects && slot.selectedSubjects[0]) || '').trim();
      if (!subj) return false;
      if (!slot.selectedDays || slot.selectedDays.length === 0) return false;
      if (slot.timeSlotMode === 'custom' && (!slot.startTime || !slot.endTime)) return false;
      if (slot.clashWarning && !slot.allowClashOverride) return false;
    }
    return true;
  }

  saveAllSlots() {
    if (!this.selectedTeacher || !this.isFormValid()) return;

    this.saving = true;
    const payloadSlots = this.slots.map(s => {
      const subjectName = (s.subject || (s.selectedSubjects && s.selectedSubjects[0]) || '').trim();
      return {
        batchId: s.assignmentType === 'coaching' ? s.batchId : null,
        classId: s.assignmentType === 'school' ? s.classId : null,
        sectionId: s.assignmentType === 'school' ? (s.sectionId || null) : null,
        subject: subjectName,
        daysOfWeek: s.selectedDays.join(','),
        timeSlot: this.getFormattedTimeSlot(s)
      };
    });

    this.http.post<BatchAssignmentDto[]>(`${this.api}/teachers/batch-assignments/bulk`, {
      teacherId: this.selectedTeacher.id,
      slots: payloadSlots
    }).subscribe({
      next: () => {
        this.saving = false;
        this.showForm = false;
        this.initSlots();
        this.loadAssignments();
        this.loadBatchCoverage();
        this.confirmDialog.alert(
          'Assignment Saved',
          `${payloadSlots.length} assignment(s) saved successfully for ${this.selectedTeacher?.fullName || 'the teacher'}!`,
          'success'
        );
      },
      error: () => {
        const reqs = payloadSlots.map(slot =>
          this.http.post<BatchAssignmentDto>(`${this.api}/teachers/batch-assignments`, {
            teacherId: this.selectedTeacher!.id,
            ...slot
          })
        );
        forkJoin(reqs).subscribe({
          next: () => {
            this.saving = false;
            this.showForm = false;
            this.initSlots();
            this.loadAssignments();
            this.loadBatchCoverage();
            this.confirmDialog.alert(
              'Assignment Saved',
              `${payloadSlots.length} assignment(s) saved successfully for ${this.selectedTeacher?.fullName || 'the teacher'}!`,
              'success'
            );
          },
          error: err => {
            this.saving = false;
            this.confirmDialog.alert(
              'Assignment Failed',
              err?.error?.message || 'Error assigning slots. Please try again.',
              'danger'
            );
          }
        });
      }
    });
  }

  removeAssignment(id: string) {
    const assignment = this.assignments.find(a => a.id === id);
    const targetName = assignment ? `"${assignment.batchName || assignment.className || 'this teaching unit'}"` : 'this assignment';

    this.confirmDialog.danger(
      'Remove Assignment',
      `Are you sure you want to remove ${targetName} assignment from ${this.selectedTeacher?.fullName || 'this teacher'}? This action cannot be undone.`,
      'Remove Assignment'
    ).subscribe(confirmed => {
      if (confirmed) {
        this.http.delete(`${this.api}/teachers/batch-assignments/${id}`).subscribe({
          next: () => {
            this.loadAssignments();
            this.loadBatchCoverage();
            this.confirmDialog.alert('Assignment Removed', 'Assignment removed successfully.', 'success');
          },
          error: err => {
            this.confirmDialog.alert('Remove Failed', err?.error?.message || 'Failed to remove assignment.', 'danger');
          }
        });
      }
    });
  }

  splitSubjects(sub: string): string[] {
    if (!sub) return [];
    return sub.split(',').map(s => s.trim()).filter(Boolean);
  }

  // Timetable Grid Helpers
  get activeTimetableSlots(): string[] {
    const defaultSlots = this.popularTimeSlots.map(ps => ps.value);
    const assignedSlots = this.assignments.map(a => a.timeSlot).filter(Boolean) as string[];
    const set = new Set([...defaultSlots, ...assignedSlots]);
    return Array.from(set).sort((a, b) => {
      const sa = this.parseTimeRangeMinutes(a)?.start ?? 9999;
      const sb = this.parseTimeRangeMinutes(b)?.start ?? 9999;
      return sa - sb;
    });
  }

  isToday(day: string): boolean {
    const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const currentDay = map[new Date().getDay()];
    return currentDay === day;
  }

  getDayClassesCount(day: string): number {
    return this.assignments.filter(a => {
      if (!a.daysOfWeek) return false;
      const days = a.daysOfWeek.split(',').map(d => d.trim());
      return days.includes(day);
    }).length;
  }

  getAssignmentsForCell(day: string, slot: string): BatchAssignmentDto[] {
    return this.assignments.filter(a => {
      if (!a.daysOfWeek || !a.timeSlot) return false;
      const days = a.daysOfWeek.split(',').map(d => d.trim());
      return days.includes(day) && a.timeSlot.trim().toLowerCase() === slot.trim().toLowerCase();
    });
  }

  printTimetable() {
    window.print();
  }
}
