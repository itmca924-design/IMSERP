import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  ViewChild,
  ElementRef,
  inject,
  effect
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  FormArray,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { DragDropModule, CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatChipsModule } from '@angular/material/chips';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { environment } from '../../../environments/environment';
import {
  CoCurricularService,
  CoCurricularSummaryDto,
  SchoolHouseDto,
  CoCurricularActivityDto,
  ActivityParticipantDto,
  ActivityAttendanceRowDto,
  HouseStudentRowDto,
  CoScholasticMatrixDto,
  CoScholasticExamOptionDto
} from '../../core/services/co-curricular.service';
import { SchoolService, SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { BranchService, BranchDto } from '../../core/services/branch.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';

interface TeacherOption {
  id: string;
  fullName: string;
}

interface EventOption {
  id: string;
  title: string;
  category: string;
  startDate: string;
  venue?: string;
}

@Component({
  selector: 'app-activities',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    DragDropModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTabsModule,
    MatChipsModule,
    MatCheckboxModule,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    LocalDatetimePipe,
    ResizableTableDirective
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-container">
      <!-- Page Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>sports_kabaddi</mat-icon>
          </div>
          <div>
            <h2 class="page-title">{{ isCoachingMode ? 'Coaching Batch Activities, Clubs &amp; Teams' : 'Clubs, Houses &amp; Extra-Curricular Activities' }}</h2>
            <p class="page-subtitle">
              {{ isCoachingMode
                ? 'Manage coaching division teams, batch activities, participant rosters &amp; practice attendance'
                : 'Manage campus houses, activity clubs, participant rosters, practice attendance &amp; report card co-scholastic grades' }}
            </p>
          </div>
        </div>
        <div class="header-actions" [formGroup]="headerFilterForm">
          @if (branches.length > 0) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="branch-select">
              <mat-label>Campus / Branch</mat-label>
              <mat-select formControlName="branchId">
                <mat-option value="">All Campuses Consolidated</mat-option>
                @for (b of branches; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }} ({{ b.code }})</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openHouseModal()">
            <mat-icon>shield</mat-icon>
            <span>New {{ unitLabel }}</span>
          </button>
          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openActivityModal()">
            <mat-icon>add_circle</mat-icon>
            <span>New Club / Activity</span>
          </button>
        </div>
      </div>

      <!-- KPI Summary Deck -->
      <div class="kpi-grid">
        <mat-card class="kpi-card blue">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Active {{ isCoachingMode ? 'Teams' : 'Houses' }}</span>
              <span class="kpi-val">{{ summary?.totalHouses || 0 }}</span>
            </div>
            <div class="kpi-icon"><mat-icon>shield</mat-icon></div>
          </div>
        </mat-card>
        <mat-card class="kpi-card emerald">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Clubs &amp; Activities</span>
              <span class="kpi-val">{{ summary?.activeActivities || 0 }}</span>
            </div>
            <div class="kpi-icon"><mat-icon>sports_soccer</mat-icon></div>
          </div>
        </mat-card>
        <mat-card class="kpi-card violet">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">Active Participants</span>
              <span class="kpi-val">{{ summary?.totalEnrollments || 0 }}</span>
            </div>
            <div class="kpi-icon"><mat-icon>groups</mat-icon></div>
          </div>
        </mat-card>
        <mat-card class="kpi-card amber">
          <div class="kpi-inner">
            <div>
              <span class="kpi-label">{{ isCoachingMode ? 'Practice Attendance' : 'Practice Attendance / Assessed' }}</span>
              <span class="kpi-val">{{ summary?.overallAttendancePct || 0 }}%@if (!isCoachingMode) { <small>({{ summary?.coScholasticAssessmentsCount || 0 }})</small> }</span>
            </div>
            <div class="kpi-icon"><mat-icon>fact_check</mat-icon></div>
          </div>
        </mat-card>
      </div>

      <!-- Single Page Loader -->
      @if (loading) {
        <div class="single-loader-card">
          <mat-spinner diameter="36"></mat-spinner>
          <span>Loading extra-curricular records...</span>
        </div>
      }

      <!-- Main Tabs -->
      @if (!loading) {
        <mat-card class="main-tabs-card">
          <mat-tab-group [selectedIndex]="selectedTabIndex" (selectedIndexChange)="onTabChange($event)">
            <!-- TAB 1: CLUBS & EXTRA ACTIVITIES -->
            <mat-tab label="Clubs &amp; Activities ({{ activities.length }})">
              <div class="tab-body">
                <div class="filter-bar" [formGroup]="activityFilterForm">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                    <mat-label>Search activity, coach or venue...</mat-label>
                    <mat-icon matPrefix>search</mat-icon>
                    <input matInput formControlName="searchTerm" placeholder="Cricket, Dance, Robotics..." />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Category</mat-label>
                    <mat-select formControlName="category">
                      <mat-option value="All">All Categories</mat-option>
                      @for (cat of activityCategories; track cat) {
                        <mat-option [value]="cat">{{ cat }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </div>

                @if (activities.length === 0) {
                  <div class="empty-state">
                    <mat-icon class="empty-hero-icon">sports_kabaddi</mat-icon>
                    <h3>No Clubs or Activities Created Yet</h3>
                    <p>Create Sports teams, Cultural clubs, STEM groups, or Event competitions to enroll students and track attendance.</p>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openActivityModal()">
                      <mat-icon>add_circle</mat-icon>
                      <span>Create First Activity</span>
                    </button>
                  </div>
                } @else {
                  <div class="cards-grid">
                    @for (act of activities; track act.id) {
                      <div class="activity-card">
                        <div class="act-card-head">
                          <div class="act-badges">
                            <span class="cat-badge">{{ act.category }}</span>
                            <span class="type-badge">{{ act.activityType }}</span>
                          </div>
                          <div class="act-actions">
                            <button type="button" mat-icon-button matTooltip="Edit Activity" (click)="openActivityModal(act)">
                              <mat-icon>edit</mat-icon>
                            </button>
                            <button type="button" mat-icon-button color="warn" matTooltip="Delete Activity" (click)="deleteActivity(act)">
                              <mat-icon>delete</mat-icon>
                            </button>
                          </div>
                        </div>
                        <h3 class="act-title">{{ act.title }}</h3>
                        @if (act.schoolEventTitle) {
                          <div class="linked-event-chip">
                            <mat-icon>celebration</mat-icon>
                            <span>Event: {{ act.schoolEventTitle }}</span>
                          </div>
                        }
                        <div class="act-meta">
                          @if (act.coachName) {
                            <div><mat-icon>person</mat-icon> Coach: <strong>{{ act.coachName }}</strong></div>
                          }
                          @if (act.scheduleText) {
                            <div><mat-icon>schedule</mat-icon> {{ act.scheduleText }}</div>
                          }
                          @if (act.venue) {
                            <div><mat-icon>location_on</mat-icon> {{ act.venue }}</div>
                          }
                          <div>
                            <mat-icon>groups</mat-icon>
                            <strong>{{ act.participantCount }}</strong>{{ act.maxCapacity ? ' / ' + act.maxCapacity : '' }} Participants
                            &bull; <strong>{{ act.sessionDatesCount }}</strong> Sessions
                          </div>
                        </div>
                        <div class="act-card-footer">
                          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="goToRoster(act, 'roster')">
                            <mat-icon>group_add</mat-icon>
                            <span>Roster</span>
                          </button>
                          <button type="button" color="primary" matButton="filled" class="action-btn" (click)="goToRoster(act, 'attendance')">
                            <mat-icon>fact_check</mat-icon>
                            <span>Attendance</span>
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>
            </mat-tab>

            <!-- TAB 2: PARTICIPANT ROSTER & PRACTICE ATTENDANCE -->
            <mat-tab label="Participant Roster &amp; Attendance">
              <div class="tab-body">
                <div class="filter-bar" [formGroup]="rosterControlForm">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="wide-field">
                    <mat-label>Select Club / Activity</mat-label>
                    <mat-select formControlName="activityId">
                      @for (act of activities; track act.id) {
                        <mat-option [value]="act.id">{{ act.title }} ({{ act.category }})</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <div class="mode-switch-group">
                    <button
                      type="button"
                      matButton="filled"
                      class="action-btn mode-pill-btn"
                      [class.is-active]="rosterMode === 'roster'"
                      (click)="setRosterMode('roster')">
                      <mat-icon>groups</mat-icon>
                      <span>Participants ({{ participantTotalCount }})</span>
                    </button>
                    <button
                      type="button"
                      matButton="filled"
                      class="action-btn mode-pill-btn"
                      [class.is-active]="rosterMode === 'attendance'"
                      (click)="setRosterMode('attendance')">
                      <mat-icon>fact_check</mat-icon>
                      <span>Practice Attendance</span>
                    </button>
                  </div>

                  @if (rosterMode === 'roster' && selectedActivity) {
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openEnrollModal()">
                      <mat-icon>person_add</mat-icon>
                      <span>Enroll Students</span>
                    </button>
                  }

                  @if (rosterMode === 'attendance' && selectedActivity) {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                      <mat-label>Session Date</mat-label>
                      <input matInput type="date" formControlName="attendanceDate" />
                    </mat-form-field>
                    <button type="button" color="primary" matButton="outlined" class="action-btn" (click)="markAllAttendance('Present')">
                      <mat-icon>done_all</mat-icon>
                      <span>All Present</span>
                    </button>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="saveAttendance()">
                      <mat-icon>save</mat-icon>
                      <span>Save Attendance</span>
                    </button>
                  }
                </div>

                @if (selectedActivity) {
                  <div class="filter-bar" [formGroup]="rosterFilterForm">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                      <mat-label>Search participant by name, roll, adm no or role...</mat-label>
                      <mat-icon matPrefix>search</mat-icon>
                      <input matInput formControlName="searchTerm" placeholder="Type to search..." />
                    </mat-form-field>
                    @if (rosterMode === 'roster') {
                      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                        <mat-label>Role</mat-label>
                        <mat-select formControlName="roleFilter">
                          <mat-option value="All">All Roles</mat-option>
                          <mat-option value="Participant">Participant</mat-option>
                          <mat-option value="Captain">Captain</mat-option>
                          <mat-option value="Vice-Captain">Vice-Captain</mat-option>
                          <mat-option value="Winner">Winner</mat-option>
                          <mat-option value="Coordinator">Coordinator</mat-option>
                        </mat-select>
                      </mat-form-field>
                      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                        <mat-label>Status</mat-label>
                        <mat-select formControlName="statusFilter">
                          <mat-option value="All">All Statuses</mat-option>
                          <mat-option value="Active">Active</mat-option>
                          <mat-option value="Completed">Completed</mat-option>
                          <mat-option value="Withdrawn">Withdrawn</mat-option>
                        </mat-select>
                      </mat-form-field>
                    }
                  </div>
                }

                @if (!selectedActivity) {
                  <div class="empty-state">
                    <mat-icon class="empty-hero-icon">touch_app</mat-icon>
                    <h3>Select a Club / Activity Above</h3>
                    <p>Choose an activity to enroll students, update performance grades &amp; house points, or mark daily practice attendance.</p>
                  </div>
                } @else if (rosterMode === 'roster') {
                  @if (participants.length === 0) {
                    <div class="empty-state">
                      <mat-icon class="empty-hero-icon">group_add</mat-icon>
                      <h3>No Matching Participants Found</h3>
                      <p>Enroll students or clear search filters for <strong>{{ selectedActivity.title }}</strong>.</p>
                      <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openEnrollModal()">
                        <mat-icon>person_add</mat-icon>
                        <span>Enroll Students</span>
                      </button>
                    </div>
                  } @else {
                    <div class="grid-hint-bar">
                      <span><mat-icon>drag_indicator</mat-icon> Drag column headers to reorder &bull; Drag column borders to resize &bull; Click header to sort</span>
                    </div>
                    <div class="table-responsive">
                      <table
                        mat-table
                        appResizableTable
                        [dataSource]="participants"
                        matSort
                        (matSortChange)="onParticipantSort($event)"
                        cdkDropList
                        cdkDropListOrientation="horizontal"
                        (cdkDropListDropped)="dropParticipantColumn($event)"
                        class="erp-mat-table">

                        <ng-container matColumnDef="studentName">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Student</span>
                          </th>
                          <td mat-cell *matCellDef="let p">
                            <div class="student-cell">
                              <strong>{{ p.studentName }}</strong>
                              <span class="sub-line">Roll: {{ p.rollNumber || 'N/A' }} &bull; Adm: {{ p.admissionNumber || 'N/A' }}</span>
                              <span class="sub-line parent-line">Parent: {{ p.parentName || '-' }} &bull; {{ p.parentWhatsAppPhone || '-' }}</span>
                            </div>
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="className">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="className" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> {{ isCoachingMode ? 'Class / Batch' : 'Class / Section' }}</span>
                          </th>
                          <td mat-cell *matCellDef="let p">
                            {{ p.className || '-' }}
                            @if (!isCoachingMode && p.sectionName) { <span>({{ p.sectionName }})</span> }
                            @if (isCoachingMode && p.batchName) { <span class="batch-pill">{{ p.batchName }}</span> }
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="houseName">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="houseName" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> {{ unitLabel }}</span>
                          </th>
                          <td mat-cell *matCellDef="let p">
                            @if (p.houseName) {
                              <span class="house-pill" [style.border-color]="p.houseColorHex || '#2563eb'" [style.color]="p.houseColorHex || '#1e3a8a'">
                                <span class="dot" [style.background]="p.houseColorHex || '#2563eb'"></span>
                                {{ p.houseName }}
                              </span>
                            } @else { <span class="muted">-</span> }
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="roleTitle">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="roleTitle" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Role</span>
                          </th>
                          <td mat-cell *matCellDef="let p"><span class="role-badge">{{ p.roleTitle }}</span></td>
                        </ng-container>

                        <ng-container matColumnDef="performanceGrade">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="performanceGrade" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Grade</span>
                          </th>
                          <td mat-cell *matCellDef="let p">
                            @if (p.performanceGrade) { <span class="grade-badge">{{ p.performanceGrade }}</span> }
                            @else { <span class="muted">-</span> }
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="housePointsEarned">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="housePointsEarned" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> House Points</span>
                          </th>
                          <td mat-cell *matCellDef="let p"><strong>{{ p.housePointsEarned }}</strong> pts</td>
                        </ng-container>

                        <ng-container matColumnDef="attendance">
                          <th mat-header-cell *matHeaderCellDef cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Attendance</span>
                          </th>
                          <td mat-cell *matCellDef="let p">{{ p.presentSessions }} / {{ p.totalSessions }}</td>
                        </ng-container>

                        <ng-container matColumnDef="enrolledAt">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="enrolledAt" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Enrolled (IST)</span>
                          </th>
                          <td mat-cell *matCellDef="let p">{{ p.enrolledAt | localDatetime:'date' }}</td>
                        </ng-container>

                        <ng-container matColumnDef="actions">
                          <th mat-header-cell *matHeaderCellDef class="col-actions">Actions</th>
                          <td mat-cell *matCellDef="let p" class="col-actions">
                            <button type="button" mat-icon-button matTooltip="Edit Role / Points / Grade" (click)="openEditParticipantModal(p)">
                              <mat-icon>edit</mat-icon>
                            </button>
                            <button type="button" mat-icon-button color="warn" matTooltip="Remove" (click)="removeParticipant(p)">
                              <mat-icon>person_remove</mat-icon>
                            </button>
                          </td>
                        </ng-container>

                        <tr mat-header-row *matHeaderRowDef="participantDisplayedColumns"></tr>
                        <tr mat-row *matRowDef="let row; columns: participantDisplayedColumns;"></tr>
                      </table>
                    </div>
                    <mat-paginator
                      [length]="participantTotalCount"
                      [pageIndex]="participantPage - 1"
                      [pageSize]="participantPageSize"
                      [pageSizeOptions]="pageSizeOptions"
                      showFirstLastButtons
                      (page)="onParticipantPageChange($event)">
                    </mat-paginator>
                  }
                } @else {
                  @if (attendanceRows.length === 0) {
                    <div class="empty-state">
                      <mat-icon class="empty-hero-icon">fact_check</mat-icon>
                      <h3>No Enrolled Participants for Attendance</h3>
                      <p>Enroll students in the Participants tab first or clear your search filter.</p>
                    </div>
                  } @else {
                    <div class="table-responsive" [formGroup]="attendanceForm">
                      <table
                        mat-table
                        appResizableTable
                        [dataSource]="attendanceRows"
                        matSort
                        (matSortChange)="onAttendanceSort($event)"
                        cdkDropList
                        cdkDropListOrientation="horizontal"
                        (cdkDropListDropped)="dropAttendanceColumn($event)"
                        formArrayName="rows"
                        class="erp-mat-table">

                        <ng-container matColumnDef="studentName">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Student</span>
                          </th>
                          <td mat-cell *matCellDef="let row">
                            <div class="student-cell">
                              <strong>{{ row.studentName }}</strong>
                              <span class="sub-line">Roll: {{ row.rollNumber || 'N/A' }}</span>
                              <span class="sub-line parent-line">Parent: {{ row.parentName || '-' }} &bull; {{ row.parentWhatsAppPhone || '-' }}</span>
                            </div>
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="className">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="className" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> {{ isCoachingMode ? 'Class / Batch' : 'Class / Section' }}</span>
                          </th>
                          <td mat-cell *matCellDef="let row">
                            {{ row.className || '-' }}
                            @if (!isCoachingMode && row.sectionName) { <span>({{ row.sectionName }})</span> }
                            @if (isCoachingMode && row.batchName) { <span class="batch-pill">{{ row.batchName }}</span> }
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="houseName">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="houseName" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> {{ unitLabel }}</span>
                          </th>
                          <td mat-cell *matCellDef="let row">
                            @if (row.houseName) {
                              <span class="house-pill" [style.border-color]="row.houseColorHex || '#2563eb'" [style.color]="row.houseColorHex || '#1e3a8a'">
                                <span class="dot" [style.background]="row.houseColorHex || '#2563eb'"></span>
                                {{ row.houseName }}
                              </span>
                            } @else { <span class="muted">-</span> }
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="roleTitle">
                          <th mat-header-cell *matHeaderCellDef mat-sort-header="roleTitle" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Role</span>
                          </th>
                          <td mat-cell *matCellDef="let row">{{ row.roleTitle }}</td>
                        </ng-container>

                        <ng-container matColumnDef="history">
                          <th mat-header-cell *matHeaderCellDef cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                            <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Session History</span>
                          </th>
                          <td mat-cell *matCellDef="let row">{{ row.presentSessions }} / {{ row.totalSessions }}</td>
                        </ng-container>

                        <ng-container matColumnDef="status">
                          <th mat-header-cell *matHeaderCellDef class="col-actions">Attendance Status</th>
                          <td mat-cell *matCellDef="let row; let i = index" [formGroupName]="i" class="col-actions att-control-td">
                            <div class="att-status-cell">
                              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="inline-select compact-att-field">
                                <mat-select formControlName="status">
                                  <mat-option value="Present">Present</mat-option>
                                  <mat-option value="Late">Late</mat-option>
                                  <mat-option value="HalfDay">Half Day</mat-option>
                                  <mat-option value="Absent">Absent</mat-option>
                                  <mat-option value="Leave">Leave</mat-option>
                                  <mat-option value="Excused">Excused</mat-option>
                                </mat-select>
                              </mat-form-field>
                              @if (row.attendanceSource) {
                                <span
                                  class="att-source-pill"
                                  [class.bio]="row.attendanceSource === 'Biometric'"
                                  [class.manual]="row.attendanceSource === 'Manual'"
                                  [class.practice]="row.attendanceSource === 'Practice'">
                                  {{ row.attendanceSource }}@if (row.checkInTime) { • {{ row.checkInTime }} }
                                </span>
                              }
                            </div>
                          </td>
                        </ng-container>

                        <ng-container matColumnDef="remarks">
                          <th mat-header-cell *matHeaderCellDef class="col-actions">Remarks</th>
                          <td mat-cell *matCellDef="let row; let i = index" [formGroupName]="i" class="col-actions att-control-td">
                            <div class="att-remarks-cell">
                              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="inline-input compact-att-field">
                                <input matInput formControlName="remarks" placeholder="Optional note..." />
                              </mat-form-field>
                            </div>
                          </td>
                        </ng-container>

                        <tr mat-header-row *matHeaderRowDef="attendanceDisplayedColumns"></tr>
                        <tr mat-row *matRowDef="let row; columns: attendanceDisplayedColumns;"></tr>
                      </table>
                    </div>
                    <mat-paginator
                      [length]="attendanceTotalCount"
                      [pageIndex]="attendancePage - 1"
                      [pageSize]="attendancePageSize"
                      [pageSizeOptions]="pageSizeOptions"
                      showFirstLastButtons
                      (page)="onAttendancePageChange($event)">
                    </mat-paginator>
                  }
                }
              </div>
            </mat-tab>

            <!-- TAB 3: HOUSES / TEAMS & STUDENT ALLOCATION -->
            <mat-tab [label]="(isCoachingMode ? 'Teams & Leaderboard' : 'Houses & Leaderboard') + ' (' + houses.length + ')'">
              <div class="tab-body">
                @if (houses.length === 0) {
                  <div class="empty-state">
                    <mat-icon class="empty-hero-icon">shield</mat-icon>
                    <h3>No {{ isCoachingMode ? 'Coaching Teams' : 'Campus Houses' }} Defined Yet</h3>
                    <p>Create {{ isCoachingMode ? 'coaching teams/squads' : 'campus houses (e.g. Vivekananda, Tagore, Red, Blue)' }} with colors, coordinators, and points tracking.</p>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openHouseModal()">
                      <mat-icon>add</mat-icon>
                      <span>Create First {{ unitLabel }}</span>
                    </button>
                  </div>
                } @else {
                  <div class="houses-grid">
                    @for (h of houses; track h.id; let idx = $index) {
                      <div class="house-card" [style.border-top]="'4px solid ' + (h.colorHex || '#2563eb')">
                        <div class="house-top">
                          <span class="rank-chip">#{{ idx + 1 }}</span>
                          <div class="house-actions">
                            <button type="button" mat-icon-button matTooltip="Edit House" (click)="openHouseModal(h)">
                              <mat-icon>edit</mat-icon>
                            </button>
                            <button type="button" mat-icon-button color="warn" matTooltip="Delete House" (click)="deleteHouse(h)">
                              <mat-icon>delete</mat-icon>
                            </button>
                          </div>
                        </div>
                        <div class="house-title-row">
                          <span class="house-color-swatch" [style.background]="h.colorHex || '#2563eb'"></span>
                          <h3>{{ h.name }}</h3>
                        </div>
                        @if (h.motto) {
                          <p class="house-motto">"{{ h.motto }}"</p>
                        }
                        <div class="house-metrics">
                          <div>
                            <span class="m-lbl">Members</span>
                            <strong class="m-val">{{ h.memberCount }}</strong>
                          </div>
                          <div>
                            <span class="m-lbl">Activity Pts</span>
                            <strong class="m-val">{{ h.earnedActivityPoints }}</strong>
                          </div>
                          <div>
                            <span class="m-lbl">Total Points</span>
                            <strong class="m-val highlight">{{ h.totalPoints }}</strong>
                          </div>
                        </div>
                        @if (h.coordinatorName) {
                          <div class="house-coord">
                            <mat-icon>person</mat-icon> In-Charge: {{ h.coordinatorName }}
                          </div>
                        }
                      </div>
                    }
                  </div>
                }

                <!-- Bulk House Assignment Deck (Interactive Grid + Server-Side Paging/Sorting/Filtering) -->
                <div class="section-divider"></div>
                <div class="sub-section-header">
                  <div>
                    <h3>Bulk Student {{ unitLabel }} Allocation</h3>
                    <p>Filter {{ isCoachingMode ? 'coaching' : 'school' }} students by {{ isCoachingMode ? 'Class & Batch' : 'Class & Section' }}, {{ unitLabel }} status; sort headers, drag columns to reorder, resize smoothly &amp; paginate.</p>
                  </div>
                </div>

                <div class="filter-bar" [formGroup]="houseFilterForm">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Academic Class</mat-label>
                    <mat-select formControlName="classId">
                      <mat-option value="">All Classes</mat-option>
                      @for (c of classes; track c.id) {
                        <mat-option [value]="c.id">{{ c.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  @if (!isCoachingMode && houseSections.length > 0) {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                      <mat-label>Section</mat-label>
                      <mat-select formControlName="sectionId">
                        <mat-option value="">All Sections</mat-option>
                        @for (s of houseSections; track s.id) {
                          <mat-option [value]="s.id">{{ s.name }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  }
                  @if (isCoachingMode && houseBatches.length > 0) {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                      <mat-label>Coaching Batch</mat-label>
                      <mat-select formControlName="batchId">
                        <mat-option value="">All Batches</mat-option>
                        @for (b of houseBatches; track b.id) {
                          <mat-option [value]="b.id">{{ b.name }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  }
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Assignment Status</mat-label>
                    <mat-select formControlName="houseStatus">
                      <mat-option value="all">All Students</mat-option>
                      <mat-option value="assigned">{{ unitLabel }} Assigned</mat-option>
                      <mat-option value="unassigned">Unassigned Only</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Filter by {{ unitLabel }}</mat-label>
                    <mat-select formControlName="houseId">
                      <mat-option value="">All {{ unitLabel }}s</mat-option>
                      @for (h of houses; track h.id) {
                        <mat-option [value]="h.id">{{ h.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                    <mat-label>Search student, roll, adm or {{ unitLabel.toLowerCase() }}...</mat-label>
                    <mat-icon matPrefix>search</mat-icon>
                    <input matInput formControlName="searchTerm" placeholder="Name, roll or admission no." />
                  </mat-form-field>
                </div>

                <div class="bulk-assign-strip" [formGroup]="houseAssignForm">
                  <span class="selected-badge">{{ selectedHouseStudentIds.size }} Student(s) Selected</span>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Target {{ unitLabel }}</mat-label>
                    <mat-select formControlName="targetHouseId">
                      <mat-option value="">-- Select {{ unitLabel }} --</mat-option>
                      @for (h of houses; track h.id) {
                        <mat-option [value]="h.id">{{ h.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <button
                    type="button"
                    color="primary"
                    matButton="filled"
                    class="action-btn"
                    [disabled]="selectedHouseStudentIds.size === 0 || !houseAssignForm.get('targetHouseId')?.value"
                    (click)="assignSelectedStudentsToHouse()">
                    <mat-icon>how_to_reg</mat-icon>
                    <span>Assign {{ unitLabel }}</span>
                  </button>
                  @if (anySelectedStudentHasHouse) {
                    <button
                      type="button"
                      color="primary"
                      matButton="filled"
                      class="action-btn"
                      (click)="unassignSelectedStudentsFromHouse()">
                      <mat-icon>person_remove</mat-icon>
                      <span>Unassign {{ unitLabel }}</span>
                    </button>
                  }
                </div>

                <div class="grid-hint-bar">
                  <span><mat-icon>drag_indicator</mat-icon> Drag column headers to reorder &bull; Drag column borders to resize &bull; Click header to sort server-side</span>
                </div>

                <div class="table-responsive">
                  <table
                    mat-table
                    appResizableTable
                    [dataSource]="houseStudents"
                    matSort
                    (matSortChange)="onHouseSort($event)"
                    cdkDropList
                    cdkDropListOrientation="horizontal"
                    (cdkDropListDropped)="dropHouseColumn($event)"
                    class="erp-mat-table">

                    <ng-container matColumnDef="select">
                      <th mat-header-cell *matHeaderCellDef class="select-col">
                        <mat-checkbox [checked]="anyHouseStudentSelected" (change)="toggleAllHouseStudents($event.checked)" color="primary"></mat-checkbox>
                      </th>
                      <td mat-cell *matCellDef="let st" class="select-col">
                        <mat-checkbox [checked]="selectedHouseStudentIds.has(st.studentId)" (change)="toggleHouseStudent(st.studentId, $event.checked)" color="primary"></mat-checkbox>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="studentName">
                      <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                        <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Student Name</span>
                      </th>
                      <td mat-cell *matCellDef="let st">
                        <div class="student-cell">
                          <strong>{{ st.studentName }}</strong>
                          <span class="sub-line parent-line">Parent: {{ st.parentName || '-' }} &bull; {{ st.parentWhatsAppPhone || '-' }}</span>
                        </div>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="rollNumber">
                      <th mat-header-cell *matHeaderCellDef mat-sort-header="rollNumber" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                        <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Roll / Adm No</span>
                      </th>
                      <td mat-cell *matCellDef="let st">{{ st.rollNumber || '-' }} / {{ st.admissionNumber || '-' }}</td>
                    </ng-container>

                    <ng-container matColumnDef="className">
                      <th mat-header-cell *matHeaderCellDef mat-sort-header="className" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                        <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> {{ isCoachingMode ? 'Class / Batch' : 'Class / Section' }}</span>
                      </th>
                      <td mat-cell *matCellDef="let st">
                        {{ st.className || '-' }}
                        @if (!isCoachingMode && st.sectionName) { <span>({{ st.sectionName }})</span> }
                        @if (isCoachingMode && st.batchName) { <span class="batch-pill">{{ st.batchName }}</span> }
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="houseName">
                      <th mat-header-cell *matHeaderCellDef mat-sort-header="houseName" cdkDrag [cdkDragStartDelay]="{ mouse: 120, touch: 200 }">
                        <span class="drag-col-title"><mat-icon class="col-grip">drag_indicator</mat-icon> Assigned {{ unitLabel }}</span>
                      </th>
                      <td mat-cell *matCellDef="let st">
                        @if (st.houseName) {
                          <span class="house-pill" [style.border-color]="st.houseColorHex || '#2563eb'" [style.color]="st.houseColorHex || '#1e3a8a'">
                            <span class="dot" [style.background]="st.houseColorHex || '#2563eb'"></span>
                            {{ st.houseName }}
                          </span>
                        } @else {
                          <span class="muted">Not Assigned</span>
                        }
                      </td>
                    </ng-container>

                    <tr mat-header-row *matHeaderRowDef="houseDisplayedColumns"></tr>
                    <tr mat-row *matRowDef="let row; columns: houseDisplayedColumns;"></tr>
                  </table>
                  @if (houseStudents.length === 0) {
                    <div class="empty-cell">No matching active students found.</div>
                  }
                </div>

                <mat-paginator
                  [length]="houseTotalCount"
                  [pageIndex]="housePage - 1"
                  [pageSize]="housePageSize"
                  [pageSizeOptions]="pageSizeOptions"
                  showFirstLastButtons
                  (page)="onHousePageChange($event)">
                </mat-paginator>
              </div>
            </mat-tab>

            <!-- TAB 4: REPORT CARD CO-SCHOLASTIC GRADES (School Only) -->
            @if (!isCoachingMode) {
              <mat-tab label="Report Card Co-Scholastic Grades">
              <div class="tab-body">
                <div class="filter-bar" [formGroup]="coScholasticFilterForm">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Class *</mat-label>
                    <mat-select formControlName="classId">
                      @for (c of classes; track c.id) {
                        <mat-option [value]="c.id">{{ c.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  @if (coScholasticSections.length > 0) {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                      <mat-label>Section</mat-label>
                      <mat-select formControlName="sectionId">
                        <mat-option value="">All Sections</mat-option>
                        @for (s of coScholasticSections; track s.id) {
                          <mat-option [value]="s.id">{{ s.name }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  }
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Academic Year</mat-label>
                    <mat-select formControlName="academicYear">
                      @for (yr of availableAcademicYears; track yr) {
                        <mat-option [value]="yr">{{ yr }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="exam-term-field">
                    <mat-label>Exam / Term</mat-label>
                    <mat-select formControlName="examType">
                      @for (opt of coScholasticExamOptions; track opt.examType) {
                        <mat-option [value]="opt.examType">
                          {{ opt.examType }}@if (opt.monthLabel) { ({{ opt.monthLabel }}) }
                        </mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="loadCoScholasticMatrix()">
                    <mat-icon>sync</mat-icon>
                    <span>Load Sheet</span>
                  </button>
                  @if (coScholasticMatrix && coScholasticMatrix.students.length > 0) {
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="saveCoScholasticMatrix()">
                      <mat-icon>save</mat-icon>
                      <span>Save Report Card Grades</span>
                    </button>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="printCoScholasticRegister()">
                      <mat-icon>print</mat-icon>
                      <span>Print Co-Scholastic Sheet</span>
                    </button>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openFinalReportCards()">
                      <mat-icon>workspace_premium</mat-icon>
                      <span>View Final Report Cards</span>
                    </button>
                  }
                </div>

                <!-- Dynamic Add Area Strip (Pick Created Activity OR Type Custom) -->
                  <div class="area-add-strip" [formGroup]="newAreaForm">
                    @if (pickableActivityAreas.length > 0) {
                      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="pick-area-field">
                        <mat-label>Add from Activities / Clubs</mat-label>
                        <mat-select formControlName="pickedArea" (selectionChange)="onPickActivityArea($event.value)">
                          <mat-option value="">-- Select Activity / Club --</mat-option>
                          @for (pa of pickableActivityAreas; track pa) {
                            <mat-option [value]="pa">{{ pa }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                    }
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="area-input-field">
                      <mat-label>Add Custom Co-Scholastic Area</mat-label>
                      <input matInput formControlName="areaName" placeholder="e.g. Robotics, Debate, Music..." />
                    </mat-form-field>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="addCoScholasticArea()">
                      <mat-icon>add</mat-icon>
                      <span>Add Area Column</span>
                    </button>
                  </div>

                @if (coScholasticMatrix && coScholasticMatrix.students.length > 0) {
                  <div class="quick-grade-bar">
                    <span class="quick-grade-label">
                      <mat-icon>bolt</mat-icon>
                      Quick Fill Entire Sheet:
                    </span>
                    <div class="quick-grade-pills">
                      @for (g of coScholasticGradeScale; track g) {
                        <button type="button" class="grade-pill-btn sheet-fill-btn" [attr.data-grade]="g" (click)="fillAllCoScholasticGrades(g)">
                          All {{ g }}
                        </button>
                      }
                      <button type="button" class="grade-pill-btn clear-pill-btn" (click)="fillAllCoScholasticGrades('')">
                        Clear All
                      </button>
                    </div>
                  </div>
                }

                @if (!coScholasticMatrix) {
                  <div class="empty-state">
                    <mat-icon class="empty-hero-icon">grading</mat-icon>
                    <h3>Load Class Co-Scholastic Matrix</h3>
                    <p>Select Class, Academic Year &amp; Exam Term to assign Co-Scholastic grades directly printed on student Report Cards.</p>
                  </div>
                } @else if (coScholasticMatrix.students.length === 0) {
                  <div class="empty-state">
                    <mat-icon class="empty-hero-icon">school</mat-icon>
                    <h3>No School Students Found</h3>
                    <p>No active school students match the selected Class/Section filter.</p>
                  </div>
                } @else {
                  <div #coScholasticTableWrap class="table-responsive" [formGroup]="coScholasticForm">
                    <table appResizableTable class="erp-table" formArrayName="rows">
                      <thead>
                        <tr>
                          <th>Student &amp; House</th>
                          @for (area of coScholasticMatrix.areas; track area; let aIdx = $index) {
                            <th>
                              <div class="area-th-wrap">
                                <span>{{ area }}</span>
                                <div class="col-fill-pills">
                                  @for (g of coScholasticGradeScale; track g) {
                                    <button type="button" class="mini-fill-btn" [title]="'Fill entire ' + area + ' column with ' + g" (click)="fillColumnCoScholasticGrades(aIdx, g)">{{ g }}</button>
                                  }
                                </div>
                              </div>
                            </th>
                          }
                        </tr>
                      </thead>
                      <tbody>
                        @for (st of coScholasticMatrix.students; track st.studentId; let sIdx = $index) {
                          <tr [formGroupName]="sIdx">
                            <td>
                              <div class="student-cell">
                                <strong>{{ st.studentName }}</strong>
                                <span class="sub-line">
                                  Roll: {{ st.rollNumber || '-' }}
                                  @if (st.houseName) { &bull; {{ st.houseName }} }
                                </span>
                                <div class="row-fill-pills">
                                  <span class="row-fill-caption">Row:</span>
                                  @for (g of coScholasticGradeScale; track g) {
                                    <button type="button" class="mini-fill-btn" [title]="'Set all areas for ' + st.studentName + ' to ' + g" (click)="fillRowCoScholasticGrades(sIdx, g)">{{ g }}</button>
                                  }
                                </div>
                              </div>
                            </td>
                            @for (area of coScholasticMatrix.areas; track area; let aIdx = $index) {
                              <td>
                                <div class="grade-pill-group">
                                  @for (g of coScholasticGradeScale; track g) {
                                    <button
                                      type="button"
                                      class="grade-pill-btn"
                                      [class.active]="getCoScholasticGrade(sIdx, aIdx) === g"
                                      [attr.data-grade]="g"
                                      (click)="toggleCoScholasticGrade(sIdx, aIdx, g)">
                                      {{ g }}
                                    </button>
                                  }
                                </div>
                              </td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              </div>
            </mat-tab>
            }
          </mat-tab-group>
        </mat-card>
      }

      <!-- MODAL 1: CREATE / EDIT HOUSE (Strict Light-Blue Gradient Header) -->
      @if (showHouseModal) {
        <div class="modal-backdrop" (click)="closeHouseModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>shield</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ editingHouseId ? ('Edit ' + (isCoachingMode ? 'Coaching Team' : 'Campus House')) : ('Create ' + (isCoachingMode ? 'Coaching Team' : 'Campus House')) }}</h2>
                  <p class="dialog-subtitle">Configure student {{ unitLabel.toLowerCase() }} identity, color &amp; teacher coordinator</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="closeHouseModal()">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <form [formGroup]="houseForm" (ngSubmit)="saveHouse()" class="dialog-body">
              <div class="form-grid-2">
                <mat-form-field appearance="outline">
                  <mat-label>{{ unitLabel }} Name *</mat-label>
                  <input matInput formControlName="name" [placeholder]="isCoachingMode ? 'e.g. Alpha Squad / Falcons' : 'e.g. Tagore House / Red House'" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ unitLabel }} Color (Hex)</mat-label>
                  <input matInput formControlName="colorHex" placeholder="#2563eb" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>{{ unitLabel }} Motto / Slogan</mat-label>
                  <input matInput formControlName="motto" placeholder="e.g. Excellence Through Unity" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>In-Charge Teacher</mat-label>
                  <mat-select formControlName="coordinatorTeacherId">
                    <mat-option value="">None / Select Teacher</mat-option>
                    @for (t of teachers; track t.id) {
                      <mat-option [value]="t.id">{{ t.fullName }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Bonus / Base Points</mat-label>
                  <input matInput type="number" formControlName="bonusPoints" />
                </mat-form-field>
              </div>
              <div class="dialog-footer">
                <button type="button" matButton="outlined" (click)="closeHouseModal()">Cancel</button>
                <button type="submit" color="primary" matButton="filled" [disabled]="savingModal">
                  {{ savingModal ? 'Saving...' : (editingHouseId ? ('Update ' + unitLabel) : ('Create ' + unitLabel)) }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- MODAL 2: CREATE / EDIT CLUB / ACTIVITY (Strict Light-Blue Gradient Header) -->
      @if (showActivityModal) {
        <div class="modal-backdrop" (click)="closeActivityModal()">
          <div class="modal-card modal-lg" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>sports_kabaddi</mat-icon></div>
                <div>
                  <h2 class="dialog-title">{{ editingActivityId ? 'Edit Club / Activity' : 'Create Club / Activity' }}</h2>
                  <p class="dialog-subtitle">Define club schedule, coach, linked school event &amp; capacity</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="closeActivityModal()">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <form [formGroup]="activityForm" (ngSubmit)="saveActivity()" class="dialog-body">
              <div class="form-grid-2">
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Club / Activity Title *</mat-label>
                  <input matInput formControlName="title" placeholder="e.g. Junior Cricket Team, Classical Dance Club" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Category *</mat-label>
                  <mat-select formControlName="category">
                    @for (cat of activityCategories; track cat) {
                      <mat-option [value]="cat">{{ cat }}</mat-option>
                    }
                  </mat-select>
                  <button
                    matSuffix
                    type="button"
                    mat-icon-button
                    color="primary"
                    matTooltip="Add New Category to Master"
                    (click)="$event.stopPropagation(); showNewCategoryInput = !showNewCategoryInput">
                    <mat-icon>{{ showNewCategoryInput ? 'close' : 'add_circle' }}</mat-icon>
                  </button>
                </mat-form-field>
                @if (showNewCategoryInput) {
                  <div class="inline-cat-adder span-2" [formGroup]="newCategoryForm">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="cat-input-field">
                      <mat-label>New Activity Category Name</mat-label>
                      <input matInput formControlName="name" placeholder="e.g. Robotics, Yoga, Swimming..." />
                    </mat-form-field>
                    <button type="button" color="primary" matButton="filled" class="action-btn" (click)="saveNewActivityCategory()">
                      <mat-icon>check</mat-icon>
                      <span>Save Category</span>
                    </button>
                  </div>
                }
                <mat-form-field appearance="outline">
                  <mat-label>Activity Type *</mat-label>
                  <mat-select formControlName="activityType">
                    <mat-option value="Club">Ongoing Club</mat-option>
                    <mat-option value="Sport">Sports Squad</mat-option>
                    <mat-option value="EventActivity">Event Competition</mat-option>
                    <mat-option value="Workshop">Workshop / Camp</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Link to School Event (Optional)</mat-label>
                  <mat-select formControlName="schoolEventId">
                    <mat-option value="">Standalone Club / Not Linked</mat-option>
                    @for (ev of eventOptions; track ev.id) {
                      <mat-option [value]="ev.id">{{ ev.title }} ({{ ev.category }})</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Coach / Mentor Teacher</mat-label>
                  <mat-select formControlName="coachTeacherId">
                    <mat-option value="">Select Teacher</mat-option>
                    @for (t of teachers; track t.id) {
                      <mat-option [value]="t.id">{{ t.fullName }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Practice Days</mat-label>
                  <mat-select formControlName="scheduleDays" multiple placeholder="Select days">
                    @for (day of practiceDayOptions; track day) {
                      <mat-option [value]="day">{{ day }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Practice Time</mat-label>
                  <input matInput type="time" formControlName="scheduleTime" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Practice Schedule</mat-label>
                  <input matInput formControlName="scheduleText" placeholder="e.g. Mon & Wed • 03:30 PM" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Venue / Ground</mat-label>
                  <input matInput formControlName="venue" placeholder="e.g. School Playground / Auditorium" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Max Capacity (Optional)</mat-label>
                  <input matInput type="number" formControlName="maxCapacity" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Academic Session</mat-label>
                  <input matInput formControlName="academicSession" placeholder="e.g. 2026-2027" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Description / Selection Criteria</mat-label>
                  <textarea matInput rows="2" formControlName="description"></textarea>
                </mat-form-field>
              </div>
              <div class="dialog-footer">
                <button type="button" matButton="outlined" (click)="closeActivityModal()">Cancel</button>
                <button type="submit" color="primary" matButton="filled" [disabled]="savingModal">
                  {{ savingModal ? 'Saving...' : (editingActivityId ? 'Update Activity' : 'Create Activity') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- MODAL 3: ENROLL STUDENTS IN ACTIVITY (Server Paging + Sorting + Cascade) -->
      @if (showEnrollModal && selectedActivity) {
        <div class="modal-backdrop" (click)="closeEnrollModal()">
          <div class="modal-card modal-lg" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>group_add</mat-icon></div>
                <div>
                  <h2 class="dialog-title">Enroll Students in {{ selectedActivity.title }}</h2>
                  <p class="dialog-subtitle">Filter by {{ isCoachingMode ? 'academic class and coaching batch' : 'class and section' }} and assign role</p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="closeEnrollModal()">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <div class="dialog-body">
              <div class="filter-bar" [formGroup]="enrollFilterForm">
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Academic Class</mat-label>
                  <mat-select formControlName="classId">
                    <mat-option value="">All Classes</mat-option>
                    @for (c of classes; track c.id) {
                      <mat-option [value]="c.id">{{ c.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                @if (!isCoachingMode && enrollSections.length > 0) {
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Section</mat-label>
                    <mat-select formControlName="sectionId">
                      <mat-option value="">All Sections</mat-option>
                      @for (s of enrollSections; track s.id) {
                        <mat-option [value]="s.id">{{ s.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }
                @if (isCoachingMode && enrollBatches.length > 0) {
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                    <mat-label>Coaching Batch</mat-label>
                    <mat-select formControlName="batchId">
                      <mat-option value="">All Batches</mat-option>
                      @for (b of enrollBatches; track b.id) {
                        <mat-option [value]="b.id">{{ b.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="compact-field">
                  <mat-label>Role in Activity</mat-label>
                  <mat-select formControlName="roleTitle">
                    <mat-option value="Participant">Participant</mat-option>
                    <mat-option value="Captain">Captain / Lead</mat-option>
                    <mat-option value="Vice-Captain">Vice-Captain</mat-option>
                    <mat-option value="Coordinator">Coordinator / Volunteer</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search-field">
                  <mat-label>Search student...</mat-label>
                  <mat-icon matPrefix>search</mat-icon>
                  <input matInput formControlName="searchTerm" placeholder="Name or roll..." />
                </mat-form-field>
              </div>

              <div class="table-responsive" style="max-height: 300px;">
                <table mat-table appResizableTable [dataSource]="eligibleStudents" matSort (matSortChange)="onEligibleSort($event)" class="erp-mat-table">
                  <ng-container matColumnDef="select">
                    <th mat-header-cell *matHeaderCellDef class="select-col">
                      <mat-checkbox [checked]="anyEligibleSelected" (change)="toggleAllEligible($event.checked)" color="primary"></mat-checkbox>
                    </th>
                    <td mat-cell *matCellDef="let st" class="select-col">
                      <mat-checkbox [checked]="selectedEnrollIds.has(st.studentId)" (change)="toggleEligibleStudent(st.studentId, $event.checked)" color="primary"></mat-checkbox>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="studentName">
                    <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName">Student</th>
                    <td mat-cell *matCellDef="let st">
                      <div class="student-cell">
                        <strong>{{ st.studentName }}</strong>
                        <span class="sub-line">Roll/Adm: {{ st.rollNumber || st.admissionNumber || '-' }}</span>
                        <span class="sub-line parent-line">Parent: {{ st.parentName || '-' }} &bull; {{ st.parentWhatsAppPhone || '-' }}</span>
                      </div>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="className">
                    <th mat-header-cell *matHeaderCellDef mat-sort-header="className">{{ isCoachingMode ? 'Class / Batch' : 'Class / Section' }}</th>
                    <td mat-cell *matCellDef="let st">
                      {{ st.className || '-' }}
                      @if (!isCoachingMode && st.sectionName) { <span>({{ st.sectionName }})</span> }
                      @if (isCoachingMode && st.batchName) { <span class="batch-pill">{{ st.batchName }}</span> }
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="houseName">
                    <th mat-header-cell *matHeaderCellDef mat-sort-header="houseName">{{ unitLabel }}</th>
                    <td mat-cell *matCellDef="let st">{{ st.houseName || '-' }}</td>
                  </ng-container>
                  <tr mat-header-row *matHeaderRowDef="['select', 'studentName', 'className', 'houseName']"></tr>
                  <tr mat-row *matRowDef="let row; columns: ['select', 'studentName', 'className', 'houseName'];"></tr>
                </table>
                @if (eligibleStudents.length === 0) {
                  <div class="empty-cell">No eligible students found for this filter.</div>
                }
              </div>

              <mat-paginator
                [length]="eligibleTotalCount"
                [pageIndex]="eligiblePage - 1"
                [pageSize]="eligiblePageSize"
                [pageSizeOptions]="pageSizeOptions"
                showFirstLastButtons
                (page)="onEligiblePageChange($event)">
              </mat-paginator>

              <div class="dialog-footer">
                <span class="selected-badge">{{ selectedEnrollIds.size }} Selected</span>
                <div style="display:flex; gap:10px;">
                  <button type="button" matButton="outlined" (click)="closeEnrollModal()">Cancel</button>
                  <button type="button" color="primary" matButton="filled" [disabled]="selectedEnrollIds.size === 0 || savingModal" (click)="confirmEnrollStudents()">
                    {{ savingModal ? 'Enrolling...' : 'Enroll Selected' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- MODAL 4: EDIT PARTICIPANT ROLE / GRADE / HOUSE POINTS -->
      @if (editingParticipant) {
        <div class="modal-backdrop" (click)="editingParticipant = null">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="dialog-header-left">
                <div class="dialog-icon-box"><mat-icon>military_tech</mat-icon></div>
                <div>
                  <h2 class="dialog-title">Update Participant Assessment</h2>
                  <p class="dialog-subtitle">{{ editingParticipant.studentName }} &bull; <strong>{{ selectedActivity?.title }}</strong></p>
                </div>
              </div>
              <button type="button" mat-icon-button class="dialog-close-btn" (click)="editingParticipant = null">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <form [formGroup]="participantForm" (ngSubmit)="saveParticipantUpdate()" class="dialog-body">
              <div class="form-grid-2">
                <mat-form-field appearance="outline">
                  <mat-label>Role Title</mat-label>
                  <mat-select formControlName="roleTitle">
                    <mat-option value="Participant">Participant</mat-option>
                    <mat-option value="Captain">Captain / Lead</mat-option>
                    <mat-option value="Vice-Captain">Vice-Captain</mat-option>
                    <mat-option value="Winner">Winner / Medalist</mat-option>
                    <mat-option value="Coordinator">Coordinator</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Status</mat-label>
                  <mat-select formControlName="status">
                    <mat-option value="Active">Active</mat-option>
                    <mat-option value="Completed">Completed</mat-option>
                    <mat-option value="Withdrawn">Withdrawn</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>Performance Grade</mat-label>
                  <mat-select formControlName="performanceGrade">
                    <mat-option value="">Not Graded</mat-option>
                    @for (g of coScholasticGradeScale; track g) {
                      <mat-option [value]="g">{{ g }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>House Points Earned</mat-label>
                  <input matInput type="number" formControlName="housePointsEarned" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Remarks</mat-label>
                  <input matInput formControlName="remarks" placeholder="Performance remarks..." />
                </mat-form-field>
              </div>
              <div class="dialog-footer">
                <button type="button" matButton="outlined" (click)="editingParticipant = null">Cancel</button>
                <button type="submit" color="primary" matButton="filled" [disabled]="savingModal">
                  {{ savingModal ? 'Updating...' : 'Save Assessment' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }
    .page-container {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .action-btn {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 6px;
      white-space: nowrap;
      mat-icon {
        font-size: 18px !important;
        width: 18px !important;
        height: 18px !important;
        line-height: 18px !important;
        margin: 0 !important;
      }
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;
      @media (max-width: 640px) {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .header-icon-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 6px 14px rgba(37, 99, 235, 0.25);
      mat-icon { font-size: 26px; width: 26px; height: 26px; }
    }
    .page-title {
      margin: 0;
      font-size: 1.45rem;
      font-weight: 800;
      color: #1e3a8a;
      @media (max-width: 640px) { font-size: 1.2rem; line-height: 1.25; }
    }
    .page-subtitle {
      margin: 2px 0 0 0;
      font-size: 0.88rem;
      color: #64748b;
      @media (max-width: 640px) { font-size: 0.78rem; }
    }
    .header-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      @media (max-width: 640px) {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        width: 100%;
        .action-btn {
          width: 100%;
          min-width: 0;
          padding: 0 10px !important;
          font-size: 0.78rem !important;
        }
      }
      @media (max-width: 340px) {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .branch-select {
      min-width: 295px;
      width: 295px;
      @media (max-width: 640px) {
        grid-column: 1 / -1;
        width: 100%;
        min-width: 0;
      }
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
      @media (max-width: 1024px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      @media (max-width: 640px) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      @media (max-width: 340px) { grid-template-columns: minmax(0, 1fr); }
    }
    .kpi-card {
      border-radius: 12px;
      padding: 16px 18px;
      border: 1px solid #e2e8f0;
      min-width: 0;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05) !important;
      .kpi-inner {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        > div:first-child { min-width: 0; }
      }
      .kpi-label {
        font-size: 0.76rem;
        font-weight: 700;
        text-transform: uppercase;
        color: #64748b;
        display: block;
        line-height: 1.25;
      }
      .kpi-val {
        display: block;
        margin-top: 4px;
        font-size: 1.65rem;
        font-weight: 800;
        color: #0f172a;
        small { font-size: 0.85rem; color: #64748b; font-weight: 600; }
      }
      .kpi-icon {
        width: 42px;
        height: 42px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      &.blue .kpi-icon { background: #eff6ff; color: #2563eb; }
      &.emerald .kpi-icon { background: #ecfdf5; color: #059669; }
      &.violet .kpi-icon { background: #f5f3ff; color: #7c3aed; }
      &.amber .kpi-icon { background: #fffbeb; color: #d97706; }
      @media (max-width: 640px) {
        padding: 11px 12px;
        .kpi-label { font-size: 0.65rem; }
        .kpi-val { font-size: 1.28rem; small { font-size: 0.74rem; } }
        .kpi-icon {
          width: 34px;
          height: 34px;
          border-radius: 8px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }
    }
    .single-loader-card {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 40px;
      background: #ffffff;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      color: #475569;
      font-weight: 600;
    }
    .main-tabs-card {
      border-radius: 14px;
      border: 1px solid #e2e8f0;
      overflow: hidden;
    }
    .tab-body {
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      @media (max-width: 640px) {
        padding: 12px;
        gap: 12px;
      }
    }
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .search-field { flex: 1; min-width: 220px; @media (max-width: 640px) { width: 100%; min-width: 100%; } }
    .compact-field { min-width: 175px; @media (max-width: 640px) { flex: 1 1 140px; min-width: 0; } }
    .exam-term-field {
      min-width: 270px;
      flex: 1 1 270px;
      max-width: 380px;
      @media (max-width: 640px) {
        width: 100%;
        min-width: 100%;
        max-width: 100%;
      }
    }
    .pick-area-field {
      min-width: 245px;
      @media (max-width: 640px) {
        width: 100%;
        min-width: 100%;
      }
    }
    .wide-field { min-width: 260px; flex: 1; }
    .mode-switch-group {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      align-items: center;
    }
    .mode-pill-btn {
      height: 40px !important;
      padding: 0 18px !important;
      border-radius: 9999px !important;
      font-weight: 600 !important;
      background-color: #eff6ff !important;
      color: #1e40af !important;
      border: 1.5px solid #93c5fd !important;
      box-shadow: none !important;
      transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
      &:hover {
        background-color: #dbeafe !important;
        border-color: #3b82f6 !important;
      }
      &.is-active {
        background-color: #2c43a8 !important;
        color: #ffffff !important;
        border-color: #2c43a8 !important;
        box-shadow: 0 4px 10px rgba(44, 67, 168, 0.25) !important;
      }
      &.is-active:hover {
        background-color: #1e3a8a !important;
        border-color: #1e3a8a !important;
      }
    }
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      @media (max-width: 1100px) { grid-template-columns: repeat(2, 1fr); }
      @media (max-width: 680px) { grid-template-columns: 1fr; }
    }
    .activity-card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: box-shadow 0.2s;
      &:hover { box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08); }
    }
    .act-card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .act-badges { display: flex; gap: 6px; flex-wrap: wrap; }
    .cat-badge {
      background: #dbeafe;
      color: #1e40af;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
    }
    .type-badge {
      background: #f1f5f9;
      color: #475569;
      font-size: 0.72rem;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
    }
    .act-title {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #0f172a;
    }
    .linked-event-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #fef3c7;
      color: #92400e;
      font-size: 0.75rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 6px;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
    }
    .act-meta {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 0.83rem;
      color: #475569;
      div {
        display: flex;
        align-items: center;
        gap: 6px;
        mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
      }
    }
    .act-card-footer {
      display: flex;
      gap: 8px;
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px dashed #e2e8f0;
      button { flex: 1; }
    }
    .houses-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      @media (max-width: 1100px) { grid-template-columns: repeat(2, 1fr); }
      @media (max-width: 640px) { grid-template-columns: 1fr; }
    }
    .house-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .house-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .rank-chip {
      background: #eff6ff;
      color: #1e40af;
      font-weight: 800;
      font-size: 0.78rem;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .house-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      h3 { margin: 0; font-size: 1rem; font-weight: 700; color: #0f172a; }
    }
    .house-color-swatch {
      width: 14px;
      height: 14px;
      border-radius: 4px;
      flex-shrink: 0;
    }
    .house-motto {
      margin: 0;
      font-size: 0.8rem;
      color: #64748b;
      font-style: italic;
    }
    .house-metrics {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      background: #f8fafc;
      border-radius: 8px;
      padding: 8px;
      text-align: center;
      .m-lbl { display: block; font-size: 0.7rem; color: #64748b; }
      .m-val { font-size: 1rem; color: #0f172a; &.highlight { color: #2563eb; } }
    }
    .house-coord {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 0.78rem;
      color: #475569;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
    }
    .section-divider {
      height: 1px;
      background: #e2e8f0;
      margin: 8px 0;
    }
    .sub-section-header {
      h3 { margin: 0; font-size: 1.08rem; font-weight: 700; color: #1e3a8a; }
      p { margin: 2px 0 0; font-size: 0.84rem; color: #64748b; }
    }
    .bulk-assign-strip, .area-add-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      .area-input-field {
        flex: 1;
        min-width: 240px;
        @media (max-width: 640px) {
          width: 100%;
          min-width: 100%;
        }
      }
    }
    .inline-cat-adder {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      background: #eff6ff;
      border: 1px dashed #93c5fd;
      .cat-input-field {
        flex: 1;
        min-width: 200px;
      }
    }
    .selected-badge {
      background: #dbeafe;
      color: #1e40af;
      font-weight: 700;
      font-size: 0.82rem;
      padding: 6px 14px;
      border-radius: 999px;
    }
    .grid-hint-bar {
      display: flex;
      align-items: center;
      font-size: 0.76rem;
      color: #64748b;
      padding: 0 2px;
      span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #2563eb;
      }
    }
    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
    }
    .erp-mat-table {
      width: 100%;
      min-width: 720px;
      background: #ffffff;
      .mat-mdc-cell, .mat-mdc-header-cell {
        padding: 10px 14px !important;
        vertical-align: middle !important;
      }
      .att-control-td {
        padding-top: 12px !important;
        padding-bottom: 12px !important;
      }
      tr.mat-mdc-row {
        transition: background-color 0.16s ease;
        &:hover td {
          background-color: #eff6ff !important;
        }
      }
    }
    .drag-col-title {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: grab;
      .col-grip {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #94a3b8;
      }
      &:active { cursor: grabbing; }
    }
    .cdk-drag-preview {
      box-sizing: border-box;
      border-radius: 6px;
      box-shadow: 0 5px 15px rgba(37, 99, 235, 0.25);
      background: #eff6ff !important;
      color: #1e3a8a !important;
      padding: 8px 12px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
      background: #dbeafe !important;
    }
    .erp-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 720px;
      th, td {
        padding: 10px 12px;
        border-bottom: 1px solid #e2e8f0;
        text-align: left;
        font-size: 0.85rem;
        vertical-align: middle;
      }
      th {
        background: #f8fafc;
        color: #1e3a8a;
        font-weight: 700;
        white-space: nowrap;
      }
      tbody tr {
        transition: background-color 0.16s ease;
        &:hover { background: #eff6ff; }
      }
    }
    .student-cell {
      display: flex;
      flex-direction: column;
      gap: 1px;
      .sub-line { font-size: 0.74rem; color: #64748b; }
      .parent-line { color: #334155; font-weight: 500; }
    }
    .house-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border: 1px solid #2563eb;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      .dot { width: 8px; height: 8px; border-radius: 50%; }
    }
    .batch-pill {
      background: #ede9fe;
      color: #5b21b6;
      font-size: 0.72rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 4px;
      margin-left: 4px;
    }
    .role-badge {
      background: #e0f2fe;
      color: #0369a1;
      font-size: 0.74rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .grade-badge {
      background: #dcfce7;
      color: #166534;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .inline-select { width: 138px; }
    .att-status-cell, .att-remarks-cell {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 5px;
      margin: 2px 0;
    }
    ::ng-deep .compact-att-field {
      --mat-form-field-container-height: 40px;
      --mat-form-field-container-vertical-padding: 8px;
      .mat-mdc-text-field-wrapper {
        border-radius: 8px !important;
        background: #ffffff;
      }
    }
    .att-source-pill {
      font-size: 0.68rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 9999px;
      background: #f1f5f9;
      color: #64748b;
      white-space: nowrap;
      &.bio { background: #dcfce7; color: #166534; }
      &.manual { background: #dbeafe; color: #1e40af; }
      &.practice { background: #ede9fe; color: #5b21b6; }
    }
    .inline-input { width: 195px; }
    .grade-select-field { width: 86px; }
    .quick-grade-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 10px;
      background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%);
      border: 1px solid #bfdbfe;
    }
    .quick-grade-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.82rem;
      font-weight: 700;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }
    .quick-grade-pills {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .area-th-wrap {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .col-fill-pills, .row-fill-pills {
      display: flex;
      align-items: center;
      gap: 3px;
      flex-wrap: nowrap;
      margin-top: 2px;
    }
    .row-fill-caption {
      font-size: 0.68rem;
      font-weight: 600;
      color: #64748b;
      margin-right: 2px;
    }
    .mini-fill-btn {
      padding: 1px 6px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.68rem;
      font-weight: 700;
      cursor: pointer;
      line-height: 1.35;
      transition: all 0.14s ease;
      &:hover {
        background: #2563eb;
        color: #ffffff;
        border-color: #2563eb;
      }
    }
    .grade-pill-group {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-wrap: nowrap;
    }
    .grade-pill-btn {
      min-width: 30px;
      height: 28px;
      padding: 0 7px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #475569;
      font-size: 0.76rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.14s ease;
      &:hover {
        border-color: #3b82f6;
        background: #eff6ff;
        color: #1d4ed8;
      }
      &.active[data-grade="A+"] { background: #16a34a; border-color: #16a34a; color: #ffffff; box-shadow: 0 2px 6px rgba(22, 163, 74, 0.25); }
      &.active[data-grade="A"]  { background: #2563eb; border-color: #2563eb; color: #ffffff; box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25); }
      &.active[data-grade="B"]  { background: #0284c7; border-color: #0284c7; color: #ffffff; box-shadow: 0 2px 6px rgba(2, 132, 199, 0.25); }
      &.active[data-grade="C"]  { background: #d97706; border-color: #d97706; color: #ffffff; box-shadow: 0 2px 6px rgba(217, 119, 6, 0.25); }
      &.active[data-grade="D"]  { background: #dc2626; border-color: #dc2626; color: #ffffff; box-shadow: 0 2px 6px rgba(220, 38, 38, 0.25); }
      &.sheet-fill-btn {
        padding: 0 11px;
        border-radius: 9999px;
        color: #1e3a8a;
        border-color: #93c5fd;
        background: #ffffff;
        &:hover { background: #2563eb; color: #ffffff; border-color: #2563eb; }
      }
      &.clear-pill-btn {
        padding: 0 10px;
        border-radius: 9999px;
        color: #dc2626;
        border-color: #fecaca;
        background: #fef2f2;
        &:hover { background: #dc2626; color: #ffffff; border-color: #dc2626; }
      }
    }
    .muted { color: #94a3b8; }
    .empty-state {
      text-align: center;
      padding: 40px 20px;
      color: #64748b;
      .empty-hero-icon {
        font-size: 46px;
        width: 46px;
        height: 46px;
        color: #94a3b8;
        margin-bottom: 8px;
      }
      h3 { margin: 4px 0; color: #1e293b; font-weight: 700; }
      p { margin: 0 0 16px; font-size: 0.88rem; }
    }
    .empty-cell {
      text-align: center;
      color: #64748b;
      padding: 24px;
      font-size: 0.86rem;
    }
    /* Strict Light-Blue Gradient Dialogs */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(3px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1050;
      padding: 16px;
    }
    .modal-card {
      background: #ffffff;
      border-radius: 16px;
      width: 100%;
      max-width: 600px;
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 24px 48px rgba(15, 23, 42, 0.25);
      &.modal-lg { max-width: 820px; }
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
    .dialog-header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .dialog-icon-box {
      width: 42px;
      height: 42px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
    }
    .dialog-title {
      margin: 0;
      font-size: 1.12rem;
      font-weight: 700;
      color: #1e3a8a;
    }
    .dialog-subtitle {
      margin: 2px 0 0;
      font-size: 0.8rem;
      color: #3b82f6;
      strong { color: #1e40af; }
    }
    .dialog-close-btn {
      color: #64748b;
      &:hover { color: #1e293b; }
    }
    .dialog-body {
      padding: 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .form-grid-2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      @media (max-width: 600px) { grid-template-columns: 1fr; }
      .span-2 { grid-column: span 2; @media (max-width: 600px) { grid-column: span 1; } }
    }
    .dialog-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
    }
  `]
})
export class ActivitiesComponent implements OnInit {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private coService = inject(CoCurricularService);
  private schoolService = inject(SchoolService);
  private batchesService = inject(BatchesService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('coScholasticTableWrap') coScholasticTableWrap?: ElementRef<HTMLDivElement>;
  readonly divisionMode: 'School' | 'Coaching' =
    this.route.snapshot.data['divisionMode'] === 'coaching' ? 'Coaching' : 'School';
  pickableActivityAreas: string[] = [];

  activityCategories: string[] = ['Sports', 'Cultural', 'Arts', 'Club', 'Literary', 'STEM', 'NCC / Scouts', 'Other'];
  readonly practiceDayOptions = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  readonly coScholasticGradeScale = ['A+', 'A', 'B', 'C', 'D'];
  readonly pageSizeOptions = [10, 25, 50, 100, 150, 200, 500, 1000];

  availableAcademicYears: string[] = [];
  coScholasticExamOptions: CoScholasticExamOptionDto[] = [
    { examType: 'Unit Test', monthLabel: 'Exam Workflow', source: 'Workflow Settings' },
    { examType: 'Half-Yearly', monthLabel: 'Exam Workflow', source: 'Workflow Settings' },
    { examType: 'Annual Exam', monthLabel: 'Exam Workflow', source: 'Workflow Settings' },
    { examType: 'Final Exam', monthLabel: 'Exam Workflow', source: 'Workflow Settings' }
  ];
  showNewCategoryInput = false;
  newCategoryForm!: FormGroup;

  branches: BranchDto[] = [];
  classes: SchoolClassDto[] = [];
  allSections: SchoolSectionDto[] = [];
  allBatches: BatchDto[] = [];
  teachers: TeacherOption[] = [];
  eventOptions: EventOption[] = [];

  summary: CoCurricularSummaryDto | null = null;
  houses: SchoolHouseDto[] = [];
  activities: CoCurricularActivityDto[] = [];
  selectedActivity: CoCurricularActivityDto | null = null;
  participants: ActivityParticipantDto[] = [];
  attendanceRows: ActivityAttendanceRowDto[] = [];
  houseStudents: HouseStudentRowDto[] = [];
  eligibleStudents: HouseStudentRowDto[] = [];
  coScholasticMatrix: CoScholasticMatrixDto | null = null;

  // Dynamic Draggable Column Order
  houseDisplayedColumns: string[] = ['select', 'studentName', 'rollNumber', 'className', 'houseName'];
  participantDisplayedColumns: string[] = ['studentName', 'className', 'houseName', 'roleTitle', 'performanceGrade', 'housePointsEarned', 'attendance', 'enrolledAt', 'actions'];
  attendanceDisplayedColumns: string[] = ['studentName', 'className', 'houseName', 'roleTitle', 'history', 'status', 'remarks'];

  // Server-Side Pagination & Sorting State
  housePage = 1;
  housePageSize = 10;
  houseTotalCount = 0;
  houseSortBy = 'studentName';
  houseSortDesc = false;

  participantPage = 1;
  participantPageSize = 10;
  participantTotalCount = 0;
  participantSortBy = 'studentName';
  participantSortDesc = false;

  attendancePage = 1;
  attendancePageSize = 25;
  attendanceTotalCount = 0;
  attendanceSortBy = 'studentName';
  attendanceSortDesc = false;

  eligiblePage = 1;
  eligiblePageSize = 10;
  eligibleTotalCount = 0;
  eligibleSortBy = 'studentName';
  eligibleSortDesc = false;

  selectedTabIndex = 0;
  rosterMode: 'roster' | 'attendance' = 'roster';
  loading = false;
  savingModal = false;

  showHouseModal = false;
  editingHouseId: string | null = null;
  showActivityModal = false;
  editingActivityId: string | null = null;
  showEnrollModal = false;
  editingParticipant: ActivityParticipantDto | null = null;

  selectedHouseStudentIds = new Set<string>();
  selectedEnrollIds = new Set<string>();

  headerFilterForm: FormGroup;
  activityFilterForm: FormGroup;
  rosterControlForm: FormGroup;
  rosterFilterForm: FormGroup;
  houseFilterForm: FormGroup;
  houseAssignForm: FormGroup;
  coScholasticFilterForm: FormGroup;
  newAreaForm: FormGroup;
  coScholasticForm: FormGroup;
  attendanceForm: FormGroup;
  houseForm: FormGroup;
  activityForm: FormGroup;
  enrollFilterForm: FormGroup;
  participantForm: FormGroup;

  get hasSchoolModule(): boolean {
    return this.authService.hasSchoolModule();
  }

  get hasCoachingModule(): boolean {
    return this.authService.hasCoachingModule();
  }

  get isCoachingMode(): boolean {
    return this.divisionMode === 'Coaching';
  }

  get unitLabel(): string {
    return this.isCoachingMode ? 'Team' : 'House';
  }

  get showDivisionSelector(): boolean {
    return false;
  }

  private dedupeSections(list: SchoolSectionDto[]): SchoolSectionDto[] {
    const seen = new Set<string>();
    return (list || []).filter(s => {
      const key = `${s.classId || ''}::${(s.name || '').trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  get houseSections(): SchoolSectionDto[] {
    const cid = this.houseFilterForm.get('classId')?.value;
    if (!cid) return [];
    return this.dedupeSections(this.allSections.filter(s => s.classId === cid));
  }

  get houseBatches(): BatchDto[] {
    const cid = this.houseFilterForm.get('classId')?.value;
    if (!cid) return [];
    return this.allBatches.filter(b => b.classId === cid);
  }

  get enrollSections(): SchoolSectionDto[] {
    const cid = this.enrollFilterForm.get('classId')?.value;
    if (!cid) return [];
    return this.dedupeSections(this.allSections.filter(s => s.classId === cid));
  }

  get enrollBatches(): BatchDto[] {
    const cid = this.enrollFilterForm.get('classId')?.value;
    if (!cid) return [];
    return this.allBatches.filter(b => b.classId === cid);
  }

  get coScholasticSections(): SchoolSectionDto[] {
    const cid = this.coScholasticFilterForm.get('classId')?.value;
    if (!cid) return [];
    return this.dedupeSections(this.allSections.filter(s => s.classId === cid));
  }

  private refreshPickableActivityAreas(): void {
    const existing = new Set((this.coScholasticMatrix?.areas || []).map(a => a.trim().toLowerCase()));
    const pool = [
      ...this.activities.map(a => a.title),
      ...this.activityCategories.filter(c => c !== 'Other'),
      'Work Education',
      'Art & Cultural Craft',
      'Health & Physical Education',
      'Sports & Games',
      'Discipline & Conduct'
    ];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of pool) {
      const clean = (raw || '').trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key) && !existing.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
    this.pickableActivityAreas = result;
  }

  get allHouseStudentsSelected(): boolean {
    return this.houseStudents.length > 0 && this.houseStudents.every(s => this.selectedHouseStudentIds.has(s.studentId));
  }

  get anyHouseStudentSelected(): boolean {
    return this.houseStudents.some(s => this.selectedHouseStudentIds.has(s.studentId));
  }

  get anySelectedStudentHasHouse(): boolean {
    return this.houseStudents.some(s => this.selectedHouseStudentIds.has(s.studentId) && !!s.houseId);
  }

  get allEligibleSelected(): boolean {
    return this.eligibleStudents.length > 0 && this.eligibleStudents.every(s => this.selectedEnrollIds.has(s.studentId));
  }

  get anyEligibleSelected(): boolean {
    return this.eligibleStudents.some(s => this.selectedEnrollIds.has(s.studentId));
  }

  constructor() {
    const istToday = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());

    const activeBranch = this.authService.selectedBranchId() || '';
    const defaultDivision = this.divisionMode;

    this.headerFilterForm = this.fb.group({
      branchId: [activeBranch]
    });

    this.activityFilterForm = this.fb.group({
      searchTerm: [''],
      category: ['All']
    });

    this.rosterControlForm = this.fb.group({
      activityId: [''],
      attendanceDate: [istToday]
    });

    this.rosterFilterForm = this.fb.group({
      searchTerm: [''],
      roleFilter: ['All'],
      statusFilter: ['All']
    });

    this.houseFilterForm = this.fb.group({
      divisionScope: [defaultDivision],
      classId: [''],
      sectionId: [''],
      batchId: [''],
      houseId: [''],
      houseStatus: ['all'],
      searchTerm: ['']
    });

    this.houseAssignForm = this.fb.group({
      targetHouseId: ['']
    });

    const curYear = new Date().getFullYear();
    this.availableAcademicYears = [
      `${curYear - 1}-${curYear}`,
      `${curYear}-${curYear + 1}`,
      `${curYear + 1}-${curYear + 2}`
    ];

    this.coScholasticFilterForm = this.fb.group({
      classId: [''],
      sectionId: [''],
      academicYear: [`${curYear}-${curYear + 1}`],
      examType: ['Annual Exam']
    });

    this.newAreaForm = this.fb.group({
      pickedArea: [''],
      areaName: ['']
    });

    this.newCategoryForm = this.fb.group({
      name: ['']
    });

    this.coScholasticForm = this.fb.group({
      rows: this.fb.array([])
    });

    this.attendanceForm = this.fb.group({
      rows: this.fb.array([])
    });

    this.houseForm = this.fb.group({
      name: ['', Validators.required],
      colorHex: ['#2563eb', Validators.required],
      motto: [''],
      coordinatorTeacherId: [''],
      bonusPoints: [0]
    });

    this.activityForm = this.fb.group({
      title: ['', Validators.required],
      category: ['Sports', Validators.required],
      activityType: ['Club', Validators.required],
      schoolEventId: [''],
      coachTeacherId: [''],
      scheduleDays: [[] as string[]],
      scheduleTime: [''],
      scheduleText: [''],
      venue: [''],
      maxCapacity: [null],
      academicSession: [`${curYear}-${curYear + 1}`],
      description: ['']
    });

    this.enrollFilterForm = this.fb.group({
      divisionScope: [defaultDivision],
      classId: [''],
      sectionId: [''],
      batchId: [''],
      roleTitle: ['Participant'],
      searchTerm: ['']
    });

    this.participantForm = this.fb.group({
      roleTitle: ['Participant', Validators.required],
      status: ['Active', Validators.required],
      performanceGrade: [''],
      housePointsEarned: [0],
      remarks: ['']
    });

    effect(() => {
      const globalBranch = this.authService.selectedBranchId() || '';
      if (this.headerFilterForm.get('branchId')?.value !== globalBranch) {
        this.headerFilterForm.patchValue({ branchId: globalBranch }, { emitEvent: true });
      }
    });
  }

  ngOnInit(): void {
    this.setupReactiveFilters();
    this.loadMasters();
    this.loadAllData();
  }

  private setupReactiveFilters(): void {
    this.headerFilterForm.get('branchId')?.valueChanges.subscribe(() => {
      this.housePage = 1;
      this.loadAllData();
    });

    this.activityFilterForm.valueChanges.pipe(debounceTime(250)).subscribe(() => {
      this.loadActivities();
    });

    this.rosterControlForm.get('activityId')?.valueChanges.subscribe((actId) => {
      this.selectedActivity = this.activities.find(a => a.id === actId) || null;
      this.participantPage = 1;
      this.attendancePage = 1;
      if (this.selectedActivity) {
        if (this.rosterMode === 'roster') this.loadParticipants();
        else this.loadAttendance();
      }
    });

    this.rosterControlForm.get('attendanceDate')?.valueChanges.subscribe(() => {
      this.attendancePage = 1;
      if (this.selectedActivity && this.rosterMode === 'attendance') {
        this.loadAttendance();
      }
    });

    this.rosterFilterForm.get('searchTerm')?.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => {
        this.participantPage = 1;
        this.attendancePage = 1;
        if (this.selectedActivity) {
          if (this.rosterMode === 'roster') this.loadParticipants();
          else this.loadAttendance();
        }
      });

    this.rosterFilterForm.get('roleFilter')?.valueChanges.subscribe(() => {
      this.participantPage = 1;
      if (this.selectedActivity && this.rosterMode === 'roster') this.loadParticipants();
    });

    this.rosterFilterForm.get('statusFilter')?.valueChanges.subscribe(() => {
      this.participantPage = 1;
      if (this.selectedActivity && this.rosterMode === 'roster') this.loadParticipants();
    });

    this.houseFilterForm.get('classId')?.valueChanges.subscribe(() => {
      this.houseFilterForm.patchValue({ sectionId: '', batchId: '' }, { emitEvent: false });
      this.housePage = 1;
      this.loadHouseStudents();
    });

    this.houseFilterForm.get('searchTerm')?.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => {
        this.housePage = 1;
        this.loadHouseStudents();
      });

    ['divisionScope', 'sectionId', 'batchId', 'houseId', 'houseStatus'].forEach(ctrl => {
      this.houseFilterForm.get(ctrl)?.valueChanges.subscribe(() => {
        this.housePage = 1;
        this.loadHouseStudents();
      });
    });

    this.enrollFilterForm.get('classId')?.valueChanges.subscribe(() => {
      this.enrollFilterForm.patchValue({ sectionId: '', batchId: '' }, { emitEvent: false });
      this.eligiblePage = 1;
      if (this.showEnrollModal) this.loadEligibleStudents();
    });

    this.enrollFilterForm.get('searchTerm')?.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(() => {
        this.eligiblePage = 1;
        if (this.showEnrollModal) this.loadEligibleStudents();
      });

    ['divisionScope', 'sectionId', 'batchId'].forEach(ctrl => {
      this.enrollFilterForm.get(ctrl)?.valueChanges.subscribe(() => {
        this.eligiblePage = 1;
        if (this.showEnrollModal) this.loadEligibleStudents();
      });
    });

    const syncScheduleText = () => {
      const days = (this.activityForm.get('scheduleDays')?.value || []) as string[];
      const time = (this.activityForm.get('scheduleTime')?.value || '') as string;
      const formatted = this.formatPracticeSchedule(days, time);
      this.activityForm.patchValue({ scheduleText: formatted }, { emitEvent: false });
    };
    this.activityForm.get('scheduleDays')?.valueChanges.subscribe(syncScheduleText);
    this.activityForm.get('scheduleTime')?.valueChanges.subscribe(syncScheduleText);

    this.coScholasticFilterForm.get('classId')?.valueChanges.subscribe(() => {
      this.coScholasticFilterForm.patchValue({ sectionId: '' }, { emitEvent: false });
      this.loadCoScholasticExamOptions();
    });

    this.coScholasticFilterForm.get('academicYear')?.valueChanges.subscribe(() => {
      this.loadCoScholasticExamOptions();
    });
  }

  private get branchFilter(): string | null {
    return this.headerFilterForm.get('branchId')?.value || null;
  }

  private loadMasters(): void {
    this.branchService.getBranches().subscribe({
      next: (list) => { this.branches = list || []; },
      error: () => {}
    });

    this.schoolService.getClasses(true).subscribe({
      next: (list) => {
        this.classes = list || [];
        if (!this.isCoachingMode) {
          if (this.classes.length > 0 && !this.coScholasticFilterForm.get('classId')?.value) {
            this.coScholasticFilterForm.patchValue({ classId: this.classes[0].id }, { emitEvent: false });
          }
          this.loadCoScholasticExamOptions();
        }
      },
      error: () => {
        if (!this.isCoachingMode) {
          this.loadCoScholasticExamOptions();
        }
      }
    });

    if (!this.isCoachingMode) {
      this.schoolService.getSections().subscribe({
        next: (list) => { this.allSections = list || []; },
        error: () => {}
      });
    }

    if (this.isCoachingMode && this.hasCoachingModule) {
      this.batchesService.getBatches().subscribe({
        next: (list) => { this.allBatches = list || []; },
        error: () => {}
      });
    }

    if (!this.isCoachingMode) {
      this.schoolService.getExamSettings().subscribe({
        next: (cfg) => {
          if (cfg?.availableAcademicYears) {
            const parsed = cfg.availableAcademicYears.split(',').map(x => x.trim()).filter(Boolean);
            if (parsed.length > 0) this.availableAcademicYears = parsed;
          }
          if (cfg?.activeAcademicYear) {
            this.coScholasticFilterForm.patchValue({ academicYear: cfg.activeAcademicYear }, { emitEvent: false });
          }
          this.loadCoScholasticExamOptions();
        },
        error: () => {}
      });
    }

    this.http.get<any[]>(`${environment.apiUrl}/teachers`).subscribe({
      next: (list) => {
        this.teachers = (list || []).map(t => ({ id: t.id, fullName: t.fullName || t.name }));
      },
      error: () => {}
    });
  }

  loadAllData(): void {
    this.loading = true;
    this.coService.getActivityCategories(this.branchFilter, this.divisionMode).subscribe({
      next: (cats) => {
        if (cats && cats.length > 0) {
          this.activityCategories = cats;
        }
        this.refreshPickableActivityAreas();
      },
      error: () => {
        this.refreshPickableActivityAreas();
      }
    });
    this.coService.getSummary(this.branchFilter, this.divisionMode).subscribe({
      next: (s) => { this.summary = s; },
      error: () => {}
    });
    this.coService.getEventOptions(this.branchFilter, this.divisionMode).subscribe({
      next: (evs) => { this.eventOptions = evs || []; },
      error: () => {}
    });
    this.coService.getHouses(this.branchFilter, this.divisionMode).subscribe({
      next: (h) => { this.houses = h || []; },
      error: () => {}
    });
    this.loadActivities(true);
    this.loadHouseStudents();
    if (!this.isCoachingMode) {
      this.loadCoScholasticExamOptions();
    }
  }

  loadActivities(clearLoader = false): void {
    const val = this.activityFilterForm.value;
    this.coService.getActivities({
      branchId: this.branchFilter,
      divisionScope: this.divisionMode,
      category: val.category,
      searchTerm: val.searchTerm
    }).subscribe({
      next: (list) => {
        this.activities = list || [];
        this.refreshPickableActivityAreas();
        if (clearLoader) this.loading = false;
        const currentActId = this.rosterControlForm.get('activityId')?.value;
        if (currentActId) {
          this.selectedActivity = this.activities.find(a => a.id === currentActId) || null;
        } else if (this.activities.length > 0) {
          this.selectedActivity = this.activities[0];
          this.rosterControlForm.patchValue({ activityId: this.activities[0].id }, { emitEvent: false });
          this.loadParticipants();
        }
        this.cdr.markForCheck();
      },
      error: () => {
        if (clearLoader) this.loading = false;
      }
    });
  }

  onTabChange(index: number): void {
    this.selectedTabIndex = index;
    if (index === 1 && this.selectedActivity) {
      if (this.rosterMode === 'roster') this.loadParticipants();
      else this.loadAttendance();
    } else if (index === 3 && this.coScholasticFilterForm.get('classId')?.value && !this.coScholasticMatrix) {
      this.loadCoScholasticMatrix();
    }
  }

  goToRoster(act: CoCurricularActivityDto, mode: 'roster' | 'attendance'): void {
    this.selectedActivity = act;
    this.rosterMode = mode;
    this.participantPage = 1;
    this.attendancePage = 1;
    this.rosterControlForm.patchValue({ activityId: act.id }, { emitEvent: false });
    this.selectedTabIndex = 1;
    if (mode === 'roster') this.loadParticipants();
    else this.loadAttendance();
  }

  setRosterMode(mode: 'roster' | 'attendance'): void {
    this.rosterMode = mode;
    if (!this.selectedActivity) return;
    if (mode === 'roster') this.loadParticipants();
    else this.loadAttendance();
  }

  // ── Participant Roster (Server Paging + Sorting + Column Drag) ───────────
  loadParticipants(): void {
    if (!this.selectedActivity) return;
    const rf = this.rosterFilterForm.value;
    this.coService.getParticipants(this.selectedActivity.id, {
      searchTerm: rf.searchTerm || null,
      roleFilter: rf.roleFilter || 'All',
      statusFilter: rf.statusFilter || 'All',
      sortBy: this.participantSortBy,
      sortDescending: this.participantSortDesc,
      pageNumber: this.participantPage,
      pageSize: this.participantPageSize
    }).subscribe({
      next: (res) => {
        this.participants = res?.items || [];
        this.participantTotalCount = res?.totalCount ?? this.participants.length;
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  onParticipantSort(sort: Sort): void {
    this.participantSortBy = sort.active || 'studentName';
    this.participantSortDesc = sort.direction === 'desc';
    this.participantPage = 1;
    this.loadParticipants();
  }

  onParticipantPageChange(ev: PageEvent): void {
    this.participantPage = ev.pageIndex + 1;
    this.participantPageSize = ev.pageSize;
    this.loadParticipants();
  }

  dropParticipantColumn(event: CdkDragDrop<string[]>): void {
    const fixedTail = 1; // keep 'actions' column pinned at the end
    const maxMovable = this.participantDisplayedColumns.length - 1 - fixedTail;
    if (event.previousIndex > maxMovable || event.currentIndex > maxMovable) return;
    moveItemInArray(this.participantDisplayedColumns, event.previousIndex, event.currentIndex);
  }

  // ── Practice Attendance (Server Paging + Sorting + Column Drag) ──────────
  loadAttendance(): void {
    if (!this.selectedActivity) return;
    const dateStr = this.rosterControlForm.get('attendanceDate')?.value;
    if (!dateStr) return;
    const rf = this.rosterFilterForm.value;
    this.coService.getActivityAttendance(this.selectedActivity.id, dateStr, {
      searchTerm: rf.searchTerm || null,
      sortBy: this.attendanceSortBy,
      sortDescending: this.attendanceSortDesc,
      pageNumber: this.attendancePage,
      pageSize: this.attendancePageSize
    }).subscribe({
      next: (res) => {
        this.attendanceRows = res?.items || [];
        this.attendanceTotalCount = res?.totalCount ?? this.attendanceRows.length;
        const arr = this.fb.array(
          this.attendanceRows.map(r => this.fb.group({
            studentId: [r.studentId],
            status: [r.status || 'Present'],
            remarks: [r.remarks || '']
          }))
        );
        this.attendanceForm.setControl('rows', arr);
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  onAttendanceSort(sort: Sort): void {
    this.attendanceSortBy = sort.active || 'studentName';
    this.attendanceSortDesc = sort.direction === 'desc';
    this.attendancePage = 1;
    this.loadAttendance();
  }

  onAttendancePageChange(ev: PageEvent): void {
    this.attendancePage = ev.pageIndex + 1;
    this.attendancePageSize = ev.pageSize;
    this.loadAttendance();
  }

  dropAttendanceColumn(event: CdkDragDrop<string[]>): void {
    const fixedTail = 2; // status + remarks controls
    const maxMovable = this.attendanceDisplayedColumns.length - 1 - fixedTail;
    if (event.previousIndex > maxMovable || event.currentIndex > maxMovable) return;
    moveItemInArray(this.attendanceDisplayedColumns, event.previousIndex, event.currentIndex);
  }

  get attendanceFormRows(): FormArray {
    return this.attendanceForm.get('rows') as FormArray;
  }

  markAllAttendance(status: 'Present' | 'Absent' | 'Excused'): void {
    this.attendanceFormRows.controls.forEach(ctrl => ctrl.patchValue({ status }));
  }

  saveAttendance(): void {
    if (!this.selectedActivity) return;
    const dateStr = this.rosterControlForm.get('attendanceDate')?.value;
    const items = this.attendanceFormRows.getRawValue();
    this.coService.saveActivityAttendance(this.selectedActivity.id, dateStr, items).subscribe({
      next: (res) => {
        this.confirmDialog.alert('Attendance Saved', res?.message || 'Practice attendance saved successfully.', 'success');
        this.loadAttendance();
        this.loadAllData();
      },
      error: (err) => {
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not save attendance.', 'danger');
      }
    });
  }

  // ── Houses Grid (Server Paging + Sorting + Column Drag + Filtering) ──────
  loadHouseStudents(): void {
    const val = this.houseFilterForm.value;
    this.coService.getHouseStudents({
      branchId: this.branchFilter,
      divisionScope: this.divisionMode,
      classId: val.classId || null,
      sectionId: this.isCoachingMode ? null : (val.sectionId || null),
      batchId: this.isCoachingMode ? (val.batchId || null) : null,
      houseId: val.houseId || null,
      houseStatus: val.houseStatus || 'all',
      searchTerm: val.searchTerm || null,
      sortBy: this.houseSortBy,
      sortDescending: this.houseSortDesc,
      pageNumber: this.housePage,
      pageSize: this.housePageSize
    }).subscribe({
      next: (res) => {
        this.houseStudents = res?.items || [];
        this.houseTotalCount = res?.totalCount ?? this.houseStudents.length;
        this.selectedHouseStudentIds.clear();
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  onHouseSort(sort: Sort): void {
    this.houseSortBy = sort.active || 'studentName';
    this.houseSortDesc = sort.direction === 'desc';
    this.housePage = 1;
    this.loadHouseStudents();
  }

  onHousePageChange(ev: PageEvent): void {
    this.housePage = ev.pageIndex + 1;
    this.housePageSize = ev.pageSize;
    this.loadHouseStudents();
  }

  dropHouseColumn(event: CdkDragDrop<string[]>): void {
    // Keep 'select' pinned at index 0
    if (event.previousIndex === 0 || event.currentIndex === 0) return;
    moveItemInArray(this.houseDisplayedColumns, event.previousIndex, event.currentIndex);
  }

  toggleAllHouseStudents(checked: boolean): void {
    if (checked) {
      this.houseStudents.forEach(s => this.selectedHouseStudentIds.add(s.studentId));
    } else {
      this.selectedHouseStudentIds.clear();
    }
  }

  toggleHouseStudent(studentId: string, checked: boolean): void {
    if (checked) this.selectedHouseStudentIds.add(studentId);
    else this.selectedHouseStudentIds.delete(studentId);
  }

  assignSelectedStudentsToHouse(): void {
    if (this.selectedHouseStudentIds.size === 0) return;
    const targetHouseId = this.houseAssignForm.get('targetHouseId')?.value;
    if (!targetHouseId) {
      this.confirmDialog.alert(`Select ${this.unitLabel}`, `Please select a ${this.unitLabel.toLowerCase()} first.`, 'warning');
      return;
    }
    this.coService.assignStudentsToHouse(Array.from(this.selectedHouseStudentIds), targetHouseId, this.divisionMode).subscribe({
      next: (res) => {
        this.confirmDialog.alert(`${this.unitLabel} Updated`, res?.message || `${this.unitLabel} assignments updated successfully.`, 'success');
        this.selectedHouseStudentIds.clear();
        this.loadAllData();
      },
      error: (err) => {
        this.confirmDialog.alert('Error', err?.error?.message || `Failed to assign ${this.unitLabel.toLowerCase()}.`, 'danger');
      }
    });
  }

  unassignSelectedStudentsFromHouse(): void {
    if (!this.anySelectedStudentHasHouse) return;
    const count = this.selectedHouseStudentIds.size;
    this.confirmDialog.danger(
      `Unassign ${this.unitLabel}`,
      `Remove assigned ${this.unitLabel.toLowerCase()} from the selected ${count} student(s)?`,
      'Unassign'
    ).subscribe(ok => {
      if (!ok) return;
      this.coService.assignStudentsToHouse(Array.from(this.selectedHouseStudentIds), null, this.divisionMode).subscribe({
        next: (res) => {
          this.confirmDialog.alert(`${this.unitLabel} Removed`, res?.message || `${this.unitLabel} removed from selected students.`, 'success');
          this.selectedHouseStudentIds.clear();
          this.loadAllData();
        },
        error: (err) => {
          this.confirmDialog.alert('Error', err?.error?.message || `Failed to unassign ${this.unitLabel.toLowerCase()}.`, 'danger');
        }
      });
    });
  }

  openHouseModal(house?: SchoolHouseDto): void {
    this.editingHouseId = house?.id || null;
    this.houseForm.reset({
      name: house?.name || '',
      colorHex: house?.colorHex || '#2563eb',
      motto: house?.motto || '',
      coordinatorTeacherId: house?.coordinatorTeacherId || '',
      bonusPoints: house?.bonusPoints || 0
    });
    this.showHouseModal = true;
  }

  closeHouseModal(): void {
    this.showHouseModal = false;
    this.editingHouseId = null;
  }

  saveHouse(): void {
    if (this.houseForm.invalid) {
      this.confirmDialog.alert('Validation', `${this.unitLabel} name and color are required.`, 'warning');
      return;
    }
    this.savingModal = true;
    const v = this.houseForm.getRawValue();
    const coord = this.teachers.find(t => t.id === v.coordinatorTeacherId);
    const payload = {
      name: v.name.trim(),
      colorHex: v.colorHex.trim() || '#2563eb',
      motto: v.motto?.trim() || null,
      coordinatorTeacherId: v.coordinatorTeacherId || null,
      coordinatorName: coord?.fullName || null,
      bonusPoints: Number(v.bonusPoints || 0),
      branchId: this.branchFilter,
      divisionScope: this.divisionMode,
      isActive: true
    };

    const req$ = this.editingHouseId
      ? this.coService.updateHouse(this.editingHouseId, payload)
      : this.coService.createHouse(payload);

    req$.subscribe({
      next: () => {
        this.savingModal = false;
        this.closeHouseModal();
        this.loadAllData();
        this.confirmDialog.alert(`${this.unitLabel} Saved`, `${this.isCoachingMode ? 'Coaching team' : 'Campus house'} saved successfully.`, 'success');
      },
      error: (err) => {
        this.savingModal = false;
        this.confirmDialog.alert('Error', err?.error?.message || `Failed to save ${this.unitLabel.toLowerCase()}.`, 'danger');
      }
    });
  }

  deleteHouse(house: SchoolHouseDto): void {
    this.confirmDialog.danger(
      `Delete ${this.unitLabel}`,
      `Are you sure you want to delete "${house.name}"? Assigned students will become unassigned.`,
      'Delete'
    ).subscribe(ok => {
      if (!ok) return;
      this.coService.deleteHouse(house.id).subscribe({
        next: () => {
          this.loadAllData();
          this.confirmDialog.alert('Deleted', `${this.unitLabel} removed successfully.`, 'success');
        },
        error: (err) => this.confirmDialog.alert('Error', err?.error?.message || 'Delete failed.', 'danger')
      });
    });
  }

  // ── Activities CRUD ──────────────────────────────────────────────────────
  private formatPracticeSchedule(days: string[], time24: string): string {
    const ordered = this.practiceDayOptions.filter(d => days.includes(d));
    let daysText = '';
    if (ordered.length === 7) {
      daysText = 'Daily';
    } else if (ordered.length === 6 && !ordered.includes('Sun')) {
      daysText = 'Mon - Sat';
    } else if (ordered.length === 5 && !ordered.includes('Sat') && !ordered.includes('Sun')) {
      daysText = 'Mon - Fri';
    } else if (ordered.length === 2) {
      daysText = `${ordered[0]} & ${ordered[1]}`;
    } else if (ordered.length > 2) {
      daysText = `${ordered.slice(0, -1).join(', ')} & ${ordered[ordered.length - 1]}`;
    } else if (ordered.length === 1) {
      daysText = ordered[0];
    }

    let timeText = '';
    if (time24 && /^\d{2}:\d{2}$/.test(time24)) {
      const [hStr, mStr] = time24.split(':');
      let h = Number(hStr);
      const period = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      timeText = `${h.toString().padStart(2, '0')}:${mStr} ${period}`;
    }

    if (daysText && timeText) return `${daysText} • ${timeText}`;
    return daysText || timeText;
  }

  private parsePracticeSchedule(text?: string | null): { days: string[]; time: string } {
    const raw = (text || '').trim();
    if (!raw) return { days: [], time: '' };

    let days: string[] = [];
    if (/\bDaily\b/i.test(raw)) {
      days = [...this.practiceDayOptions];
    } else if (/Mon\s*-\s*Sat/i.test(raw)) {
      days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    } else if (/Mon\s*-\s*Fri/i.test(raw)) {
      days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    } else {
      days = this.practiceDayOptions.filter(d => new RegExp(`\\b${d}\\b`, 'i').test(raw));
    }

    let time = '';
    const ampmMatch = raw.match(/\b(\d{1,2}):(\d{2})\s*(AM|PM)\b/i);
    if (ampmMatch) {
      let h = Number(ampmMatch[1]);
      const m = ampmMatch[2];
      const period = ampmMatch[3].toUpperCase();
      if (period === 'PM' && h < 12) h += 12;
      if (period === 'AM' && h === 12) h = 0;
      time = `${h.toString().padStart(2, '0')}:${m}`;
    } else {
      const h24Match = raw.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
      if (h24Match) {
        time = `${h24Match[1].padStart(2, '0')}:${h24Match[2]}`;
      }
    }

    return { days, time };
  }

  openActivityModal(act?: CoCurricularActivityDto): void {
    this.editingActivityId = act?.id || null;
    this.showNewCategoryInput = false;
    this.newCategoryForm.reset({ name: '' });
    if (act?.category && !this.activityCategories.some(c => c.toLowerCase() === act.category.toLowerCase())) {
      this.activityCategories = [act.category, ...this.activityCategories];
    }
    const defaultCategory = act?.category || (this.activityCategories.includes('Sports') ? 'Sports' : (this.activityCategories[0] || 'Sports'));
    const parsedSchedule = this.parsePracticeSchedule(act?.scheduleText);
    this.activityForm.reset({
      title: act?.title || '',
      category: defaultCategory,
      activityType: act?.activityType || 'Club',
      schoolEventId: act?.schoolEventId || '',
      coachTeacherId: act?.coachTeacherId || '',
      scheduleDays: parsedSchedule.days,
      scheduleTime: parsedSchedule.time,
      scheduleText: act?.scheduleText || '',
      venue: act?.venue || '',
      maxCapacity: act?.maxCapacity ?? null,
      academicSession: act?.academicSession || this.availableAcademicYears[1] || '',
      description: act?.description || ''
    }, { emitEvent: false });
    this.showActivityModal = true;
  }

  closeActivityModal(): void {
    this.showActivityModal = false;
    this.editingActivityId = null;
  }

  saveActivity(): void {
    if (this.activityForm.invalid) {
      this.confirmDialog.alert('Validation', 'Please enter Activity / Club title and category.', 'warning');
      return;
    }
    this.savingModal = true;
    const v = this.activityForm.getRawValue();
    const coach = this.teachers.find(t => t.id === v.coachTeacherId);
    const payload = {
      title: v.title.trim(),
      category: v.category,
      activityType: v.activityType,
      schoolEventId: v.schoolEventId || null,
      coachTeacherId: v.coachTeacherId || null,
      coachName: coach?.fullName || null,
      scheduleText: v.scheduleText?.trim() || null,
      venue: v.venue?.trim() || null,
      maxCapacity: v.maxCapacity ? Number(v.maxCapacity) : null,
      academicSession: v.academicSession?.trim() || null,
      description: v.description?.trim() || null,
      branchId: this.branchFilter,
      divisionScope: this.divisionMode,
      isActive: true
    };

    const req$ = this.editingActivityId
      ? this.coService.updateActivity(this.editingActivityId, payload)
      : this.coService.createActivity(payload);

    req$.subscribe({
      next: () => {
        this.savingModal = false;
        this.closeActivityModal();
        this.loadAllData();
        this.confirmDialog.alert('Saved', 'Club / Activity saved successfully.', 'success');
      },
      error: (err) => {
        this.savingModal = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to save activity.', 'danger');
      }
    });
  }

  deleteActivity(act: CoCurricularActivityDto): void {
    this.confirmDialog.danger(
      'Delete Activity',
      `Delete "${act.title}" and all enrolled roster/attendance records?`,
      'Delete'
    ).subscribe(ok => {
      if (!ok) return;
      this.coService.deleteActivity(act.id).subscribe({
        next: () => {
          if (this.selectedActivity?.id === act.id) {
            this.selectedActivity = null;
            this.participants = [];
            this.attendanceRows = [];
            this.rosterControlForm.patchValue({ activityId: '' }, { emitEvent: false });
          }
          this.loadAllData();
          this.confirmDialog.alert('Deleted', 'Activity removed successfully.', 'success');
        },
        error: (err) => this.confirmDialog.alert('Error', err?.error?.message || 'Could not delete activity.', 'danger')
      });
    });
  }

  // ── Enroll & Participant Assessment ──────────────────────────────────────
  openEnrollModal(): void {
    if (!this.selectedActivity) return;
    this.selectedEnrollIds.clear();
    this.eligiblePage = 1;
    this.showEnrollModal = true;
    this.loadEligibleStudents();
  }

  closeEnrollModal(): void {
    this.showEnrollModal = false;
    this.selectedEnrollIds.clear();
  }

  loadEligibleStudents(): void {
    if (!this.selectedActivity) return;
    const val = this.enrollFilterForm.value;
    this.coService.getEligibleStudents(this.selectedActivity.id, {
      divisionScope: this.divisionMode,
      classId: val.classId || null,
      sectionId: this.isCoachingMode ? null : (val.sectionId || null),
      batchId: this.isCoachingMode ? (val.batchId || null) : null,
      searchTerm: val.searchTerm || null,
      sortBy: this.eligibleSortBy,
      sortDescending: this.eligibleSortDesc,
      pageNumber: this.eligiblePage,
      pageSize: this.eligiblePageSize
    }).subscribe({
      next: (res) => {
        this.eligibleStudents = res?.items || [];
        this.eligibleTotalCount = res?.totalCount ?? this.eligibleStudents.length;
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  onEligibleSort(sort: Sort): void {
    this.eligibleSortBy = sort.active || 'studentName';
    this.eligibleSortDesc = sort.direction === 'desc';
    this.eligiblePage = 1;
    this.loadEligibleStudents();
  }

  onEligiblePageChange(ev: PageEvent): void {
    this.eligiblePage = ev.pageIndex + 1;
    this.eligiblePageSize = ev.pageSize;
    this.loadEligibleStudents();
  }

  toggleAllEligible(checked: boolean): void {
    if (checked) {
      this.eligibleStudents.forEach(s => this.selectedEnrollIds.add(s.studentId));
    } else {
      this.selectedEnrollIds.clear();
    }
  }

  toggleEligibleStudent(studentId: string, checked: boolean): void {
    if (checked) this.selectedEnrollIds.add(studentId);
    else this.selectedEnrollIds.delete(studentId);
  }

  confirmEnrollStudents(): void {
    if (!this.selectedActivity || this.selectedEnrollIds.size === 0) return;
    this.savingModal = true;
    const roleTitle = this.enrollFilterForm.get('roleTitle')?.value || 'Participant';
    this.coService.enrollStudents(this.selectedActivity.id, Array.from(this.selectedEnrollIds), roleTitle).subscribe({
      next: (res) => {
        this.savingModal = false;
        this.closeEnrollModal();
        this.loadParticipants();
        this.loadAllData();
        this.confirmDialog.alert('Enrolled', res?.message || 'Students enrolled successfully.', 'success');
      },
      error: (err) => {
        this.savingModal = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to enroll students.', 'danger');
      }
    });
  }

  openEditParticipantModal(p: ActivityParticipantDto): void {
    this.editingParticipant = p;
    this.participantForm.reset({
      roleTitle: p.roleTitle || 'Participant',
      status: p.status || 'Active',
      performanceGrade: p.performanceGrade || '',
      housePointsEarned: p.housePointsEarned || 0,
      remarks: p.remarks || ''
    });
  }

  saveParticipantUpdate(): void {
    if (!this.selectedActivity || !this.editingParticipant) return;
    this.savingModal = true;
    const v = this.participantForm.getRawValue();
    this.coService.updateParticipant(this.selectedActivity.id, this.editingParticipant.enrollmentId, {
      roleTitle: v.roleTitle,
      status: v.status,
      performanceGrade: v.performanceGrade || null,
      housePointsEarned: Number(v.housePointsEarned || 0),
      remarks: v.remarks?.trim() || null
    }).subscribe({
      next: () => {
        this.savingModal = false;
        this.editingParticipant = null;
        this.loadParticipants();
        this.loadAllData();
        this.confirmDialog.alert('Updated', 'Participant assessment updated.', 'success');
      },
      error: (err) => {
        this.savingModal = false;
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to update participant.', 'danger');
      }
    });
  }

  removeParticipant(p: ActivityParticipantDto): void {
    if (!this.selectedActivity) return;
    this.confirmDialog.danger(
      'Remove Participant',
      `Remove "${p.studentName}" from "${this.selectedActivity.title}"?`,
      'Remove'
    ).subscribe(ok => {
      if (!ok || !this.selectedActivity) return;
      this.coService.removeParticipant(this.selectedActivity.id, p.enrollmentId).subscribe({
        next: () => {
          this.loadParticipants();
          this.loadAllData();
        },
        error: (err) => this.confirmDialog.alert('Error', err?.error?.message || 'Failed to remove participant.', 'danger')
      });
    });
  }

  loadCoScholasticExamOptions(): void {
    const v = this.coScholasticFilterForm?.getRawValue();
    this.coService.getCoScholasticExamOptions(
      v?.classId || null,
      v?.academicYear || null,
      this.branchFilter
    ).subscribe({
      next: (opts) => {
        if (opts && opts.length > 0) {
          this.coScholasticExamOptions = opts;
          const cur = (v?.examType || '').trim();
          const exists = opts.some(o => o.examType.toLowerCase() === cur.toLowerCase());
          if (!exists) {
            this.coScholasticFilterForm.patchValue({ examType: opts[0].examType }, { emitEvent: false });
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  saveNewActivityCategory(): void {
    const name = (this.newCategoryForm.get('name')?.value || '').trim();
    if (!name) {
      this.confirmDialog.alert('Category Required', 'Please enter a category name first.', 'warning');
      return;
    }
    this.coService.createActivityCategory(name, this.branchFilter, this.divisionMode).subscribe({
      next: (res) => {
        const savedName = res?.name || name;
        if (!this.activityCategories.some(c => c.toLowerCase() === savedName.toLowerCase())) {
          this.activityCategories = [savedName, ...this.activityCategories];
        }
        this.activityForm.patchValue({ category: savedName });
        this.newCategoryForm.reset({ name: '' });
        this.showNewCategoryInput = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not create category.', 'danger');
      }
    });
  }

  onPickActivityArea(areaName: string): void {
    const clean = (areaName || '').trim();
    this.newAreaForm.patchValue({ pickedArea: clean, areaName: clean }, { emitEvent: false });
    this.cdr.markForCheck();
  }

  // ── Report Card Co-Scholastic Assessment Matrix ──────────────────────────
  loadCoScholasticMatrix(): void {
    const v = this.coScholasticFilterForm.value;
    if (!v.classId) {
      this.confirmDialog.alert('Select Class', 'Please select a Class first.', 'warning');
      return;
    }
    this.coService.getCoScholasticMatrix(v.classId, v.academicYear, v.examType, v.sectionId || null, this.branchFilter).subscribe({
      next: (res) => {
        this.coScholasticMatrix = res;
        this.rebuildCoScholasticForm();
        this.refreshPickableActivityAreas();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.confirmDialog.alert('Error', err?.error?.message || 'Could not load co-scholastic sheet.', 'danger');
      }
    });
  }

  private rebuildCoScholasticForm(): void {
    if (!this.coScholasticMatrix) return;
    const areas = this.coScholasticMatrix.areas;
    const rowGroups = this.coScholasticMatrix.students.map(st => {
      const groupObj: Record<string, FormControl> = {};
      areas.forEach((area, aIdx) => {
        const cell = st.grades.find(g => g.areaName.toLowerCase() === area.toLowerCase());
        groupObj[`area_${aIdx}`] = this.fb.control(cell?.grade || '');
      });
      return this.fb.group(groupObj);
    });
    this.coScholasticForm.setControl('rows', this.fb.array(rowGroups));
  }

  getCoScholasticGrade(rowIndex: number, areaIndex: number): string {
    const rowsArr = this.coScholasticForm.get('rows') as FormArray;
    return rowsArr.at(rowIndex)?.get(`area_${areaIndex}`)?.value || '';
  }

  toggleCoScholasticGrade(rowIndex: number, areaIndex: number, grade: string): void {
    const rowsArr = this.coScholasticForm.get('rows') as FormArray;
    const ctrl = rowsArr.at(rowIndex)?.get(`area_${areaIndex}`);
    if (!ctrl) return;
    ctrl.setValue(ctrl.value === grade ? '' : grade);
    ctrl.markAsDirty();
  }

  fillColumnCoScholasticGrades(areaIndex: number, grade: string): void {
    const rowsArr = this.coScholasticForm.get('rows') as FormArray;
    rowsArr.controls.forEach(row => {
      const ctrl = row.get(`area_${areaIndex}`);
      if (ctrl) {
        ctrl.setValue(grade);
        ctrl.markAsDirty();
      }
    });
  }

  fillRowCoScholasticGrades(rowIndex: number, grade: string): void {
    if (!this.coScholasticMatrix) return;
    const rowsArr = this.coScholasticForm.get('rows') as FormArray;
    const rowGroup = rowsArr.at(rowIndex) as FormGroup | undefined;
    if (!rowGroup) return;
    this.coScholasticMatrix.areas.forEach((_, aIdx) => {
      const ctrl = rowGroup.get(`area_${aIdx}`);
      if (ctrl) {
        ctrl.setValue(grade);
        ctrl.markAsDirty();
      }
    });
  }

  fillAllCoScholasticGrades(grade: string): void {
    if (!this.coScholasticMatrix) return;
    const rowsArr = this.coScholasticForm.get('rows') as FormArray;
    rowsArr.controls.forEach(row => {
      this.coScholasticMatrix!.areas.forEach((_, aIdx) => {
        const ctrl = row.get(`area_${aIdx}`);
        if (ctrl) {
          ctrl.setValue(grade);
          ctrl.markAsDirty();
        }
      });
    });
  }

  addCoScholasticArea(): void {
    const name = (this.newAreaForm.get('areaName')?.value || '').trim();
    if (!this.coScholasticMatrix) {
      this.confirmDialog.alert('Load Sheet First', 'Please select Class, Academic Year & Exam Term and click "Load Sheet" first.', 'warning');
      return;
    }
    if (!name) {
      this.confirmDialog.alert('Area Name Required', 'Please enter a custom Co-Scholastic area name (e.g. Robotics, Music, Debate) in the textbox first, then click "Add Area Column".', 'warning');
      return;
    }
    if (this.coScholasticMatrix.areas.some(a => a.toLowerCase() === name.toLowerCase())) {
      this.confirmDialog.alert('Duplicate Area', 'This co-scholastic area column already exists.', 'warning');
      return;
    }
    const newIdx = this.coScholasticMatrix.areas.length;
    this.coScholasticMatrix.areas.push(name);
    const rowsArr = this.coScholasticForm.get('rows') as FormArray;
    rowsArr.controls.forEach(ctrl => {
      (ctrl as FormGroup).addControl(`area_${newIdx}`, this.fb.control(''));
    });
    this.newAreaForm.reset({ pickedArea: '', areaName: '' });
    this.refreshPickableActivityAreas();
    this.cdr.markForCheck();
    setTimeout(() => {
      const wrap = this.coScholasticTableWrap?.nativeElement;
      if (wrap) {
        wrap.scrollTo({ left: wrap.scrollWidth, behavior: 'smooth' });
      }
    }, 60);
  }

  openFinalReportCards(): void {
    this.router.navigate(['/school/exams']);
  }

  printCoScholasticRegister(): void {
    if (!this.coScholasticMatrix || this.coScholasticMatrix.students.length === 0) {
      this.confirmDialog.alert('Nothing to Print', 'Please load a Co-Scholastic sheet with students first.', 'warning');
      return;
    }

    const filterVal = this.coScholasticFilterForm.getRawValue();
    const classObj = this.classes.find(c => c.id === filterVal.classId);
    const sectionObj = this.allSections.find(s => s.id === filterVal.sectionId);
    const activeBranchId = this.branchFilter || this.authService.selectedBranchId();
    const activeBranch = this.branches.find(b => b.id === activeBranchId);
    const user = this.authService.currentUser();

    const escapeHtml = (val?: string | null): string =>
      (val || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const instName = escapeHtml(this.authService.getInstituteName() || 'Institute Co-Scholastic Register');
    const logoUrl = this.authService.getInstituteLogoUrl();
    const sealUrl = this.authService.getOfficialSealUrl();
    const signUrl = this.authService.getDigitalSignatureUrl();
    const userBranch = user?.branches?.find(b => b.id === (activeBranchId || user?.branchId));
    const branchLabel = activeBranch ? escapeHtml(activeBranch.name) : escapeHtml(userBranch?.name || '');
    const branchAddress = escapeHtml(
      activeBranch?.address ||
      userBranch?.address ||
      ''
    );

    const istGeneratedAt = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date());

    const rowsArr = (this.coScholasticForm.get('rows') as FormArray).getRawValue();
    const areas = this.coScholasticMatrix.areas;

    const areaHeadersHtml = areas.map(a => `<th>${escapeHtml(a)}</th>`).join('');
    const bodyRowsHtml = this.coScholasticMatrix.students.map((st, sIdx) => {
      const rowData = rowsArr[sIdx] || {};
      const gradeCells = areas.map((_, aIdx) => {
        const g = rowData[`area_${aIdx}`] || '-';
        return `<td style="text-align:center;font-weight:700;">${escapeHtml(g)}</td>`;
      }).join('');
      return `
        <tr>
          <td style="text-align:center;">${sIdx + 1}</td>
          <td style="text-align:center;">${escapeHtml(st.rollNumber || '-')}</td>
          <td><strong>${escapeHtml(st.studentName)}</strong></td>
          <td>${escapeHtml(st.houseName || '-')}</td>
          ${gradeCells}
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Co-Scholastic Register - ${escapeHtml(classObj?.name || '')}</title>
        <style>
          body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 20px; font-size: 12px; }
          .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 14px; gap: 14px; }
          .header-left { display: flex; align-items: center; gap: 12px; }
          .logo { width: 58px; height: 58px; object-fit: contain; border-radius: 8px; }
          .inst-name { font-size: 18px; font-weight: 800; color: #1e3a8a; margin: 0; }
          .inst-sub { font-size: 11px; color: #475569; margin: 2px 0 0; }
          .doc-title { text-align: right; }
          .doc-title h2 { margin: 0; font-size: 14px; color: #1e40af; text-transform: uppercase; letter-spacing: 0.4px; }
          .doc-title p { margin: 3px 0 0; font-size: 11px; color: #64748b; }
          .meta-bar { display: flex; flex-wrap: wrap; gap: 16px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 8px 12px; margin-bottom: 14px; font-size: 11.5px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
          th { background: #f1f5f9; color: #1e3a8a; font-weight: 700; text-align: center; }
          tr:nth-child(even) td { background: #f8fafc; }
          .footer-sign { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px; padding-top: 12px; }
          .sign-box { text-align: center; min-width: 170px; }
          .sign-img { max-height: 44px; max-width: 120px; object-fit: contain; display: block; margin: 0 auto 4px; }
          .sign-line { border-top: 1px solid #475569; padding-top: 4px; font-size: 11px; font-weight: 700; color: #1e293b; }
          @media print { body { margin: 10mm; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="header-left">
            ${logoUrl ? `<img src="${logoUrl}" class="logo" alt="Logo" />` : ''}
            <div>
              <h1 class="inst-name">${instName}</h1>
              ${branchLabel ? `<p class="inst-sub"><strong>Campus:</strong> ${branchLabel}</p>` : ''}
              ${branchAddress ? `<p class="inst-sub">${branchAddress}</p>` : ''}
            </div>
          </div>
          <div class="doc-title">
            <h2>Co-Scholastic Grade Sheet</h2>
            <p>Printed: ${escapeHtml(istGeneratedAt)} IST</p>
          </div>
        </div>
        <div class="meta-bar">
          <div><strong>Class:</strong> ${escapeHtml(classObj?.name || 'All')}</div>
          <div><strong>Section:</strong> ${escapeHtml(sectionObj?.name || 'All Sections')}</div>
          <div><strong>Academic Year:</strong> ${escapeHtml(filterVal.academicYear || '')}</div>
          <div><strong>Exam / Term:</strong> ${escapeHtml(filterVal.examType || '')}</div>
          <div><strong>Total Students:</strong> ${this.coScholasticMatrix.students.length}</div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:40px;">#</th>
              <th style="width:70px;">Roll No</th>
              <th style="text-align:left;">Student Name</th>
              <th>Campus House</th>
              ${areaHeadersHtml}
            </tr>
          </thead>
          <tbody>
            ${bodyRowsHtml}
          </tbody>
        </table>
        <div class="footer-sign">
          <div class="sign-box">
            <div class="sign-line">Class Teacher / Coordinator</div>
          </div>
          ${sealUrl ? `<div class="sign-box"><img src="${sealUrl}" class="sign-img" alt="Official Seal" /><div class="sign-line">Official Seal</div></div>` : ''}
          <div class="sign-box">
            ${signUrl ? `<img src="${signUrl}" class="sign-img" alt="Authorized Signature" />` : ''}
            <div class="sign-line">${escapeHtml(user?.fullName || 'Principal / Authorized Signatory')}</div>
          </div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `;

    const win = window.open('', '_blank', 'width=1024,height=740');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  }

  saveCoScholasticMatrix(): void {
    if (!this.coScholasticMatrix) return;
    const filterVal = this.coScholasticFilterForm.value;
    const rowsArr = (this.coScholasticForm.get('rows') as FormArray).getRawValue();
    const items: Array<{ studentId: string; areaName: string; grade: string; remarks?: string | null }> = [];

    this.coScholasticMatrix.students.forEach((st, sIdx) => {
      const rowData = rowsArr[sIdx] || {};
      this.coScholasticMatrix!.areas.forEach((area, aIdx) => {
        items.push({
          studentId: st.studentId,
          areaName: area,
          grade: rowData[`area_${aIdx}`] || '',
          remarks: null
        });
      });
    });

    this.coService.saveCoScholasticMatrix({
      classId: filterVal.classId,
      sectionId: filterVal.sectionId || null,
      academicYear: filterVal.academicYear,
      examType: filterVal.examType,
      items
    }).subscribe({
      next: (res) => {
        this.confirmDialog.alert(
          'Co-Scholastic Grades Saved',
          `${res?.message || 'Saved successfully!'} These grades & Campus House will automatically appear on Student Report Cards.`,
          'success'
        );
        this.loadAllData();
      },
      error: (err) => {
        this.confirmDialog.alert('Error', err?.error?.message || 'Failed to save grades.', 'danger');
      }
    });
  }
}
