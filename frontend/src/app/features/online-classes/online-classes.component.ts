import { Component, OnDestroy, OnInit, TemplateRef, ViewChild, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { Subscription } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import {
  OnlineClassAttachmentItemDto,
  OnlineClassAttendanceReportDto,
  OnlineClassSessionDto,
  OnlineClassTimetableSlotDto,
  OnlineClassesService,
  OnlineRoomChatMsg
} from '../../core/services/online-classes.service';
import { environment } from '../../../environments/environment';
import { SchoolClassDto, SchoolSectionDto, SchoolService } from '../../core/services/school.service';
import { BatchDto, BatchesService } from '../../core/services/batches.service';
import { SubjectDto, SubjectsService } from '../../core/services/subjects.service';
import { AuthService } from '../../core/services/auth.service';
import { MenuService } from '../../core/services/menu.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { OnlineVideoRoomComponent } from './online-video-room.component';

@Component({
  selector: 'app-online-classes',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatSlideToggleModule,
    MatCheckboxModule,
    MatTooltipModule,
    MatSortModule,
    MatPaginatorModule,
    MatDialogModule,
    LocalDatetimePipe
  ],
  template: `
<div class="page-container">
  <!-- Header -->
  <div class="page-header">
    <div class="ph-left">
      <div class="ph-icon-box">
        <mat-icon>ondemand_video</mat-icon>
      </div>
      <div>
        <h1>Online Live Classes &amp; Virtual Classroom</h1>
        <p>
          {{ isStudentOrParent
             ? 'Join live classes directly from your portal with automatic online attendance & recordings.'
             : 'Conduct built-in live video classes from timetable periods or custom schedules for WFH / Winter / Remote learning.' }}
        </p>
      </div>
    </div>

    <div class="ph-actions">
      <button type="button" color="primary" matButton="filled" class="action-btn" (click)="loadAll()">
        <mat-icon>refresh</mat-icon>
        <span>Refresh</span>
      </button>
      @if (canCreateClass) {
        <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openScheduleModal()">
          <mat-icon>add_circle</mat-icon>
          <span>Schedule / Start Live Class</span>
        </button>
      }
    </div>
  </div>

  @if (loading()) {
    <mat-progress-bar mode="indeterminate"></mat-progress-bar>
  }

  <!-- KPI Summary Strip -->
  <div class="kpi-grid">
    <mat-card class="kpi-card live">
      <div class="kpi-icon"><mat-icon>sensors</mat-icon></div>
      <div>
        <strong>{{ liveCount() }}</strong>
        <span>Live Now</span>
      </div>
    </mat-card>
    <mat-card class="kpi-card scheduled">
      <div class="kpi-icon"><mat-icon>event</mat-icon></div>
      <div>
        <strong>{{ scheduledCount() }}</strong>
        <span>Scheduled</span>
      </div>
    </mat-card>
    <mat-card class="kpi-card completed">
      <div class="kpi-icon"><mat-icon>task_alt</mat-icon></div>
      <div>
        <strong>{{ completedCount() }}</strong>
        <span>Completed</span>
      </div>
    </mat-card>
    <mat-card class="kpi-card participants">
      <div class="kpi-icon"><mat-icon>groups</mat-icon></div>
      <div>
        <strong>{{ totalJoinedCount() }}</strong>
        <span>Total Joins Logged</span>
      </div>
    </mat-card>
  </div>

  <!-- Highlighted LIVE NOW Banner (Especially for Students & Parents) -->
  @if (liveSessions().length > 0) {
    <mat-card class="live-spotlight-card">
      <div class="lsc-header">
        <span class="live-pill"><span class="live-dot"></span> HAPPENING LIVE NOW</span>
        <span>{{ liveSessions().length }} active classroom(s) · Click Join to enter Built-in Video Room</span>
      </div>
      <div class="lsc-grid">
        @for (s of liveSessions(); track s.id) {
          <div class="lsc-item">
            <div class="lsc-info">
              <div class="lsc-badges">
                <span class="scope-badge" [class.coaching]="s.academicScope === 'Coaching'">{{ s.academicScope }}</span>
                <span class="audience-badge">
                  {{ s.batchName ? (s.className + ' · ' + s.batchName) : ((s.className || 'All Classes') + (s.sectionName ? ' - ' + s.sectionName : '')) }}
                </span>
              </div>
              <h3>{{ s.title }}</h3>
              <p>
                <strong>{{ s.subjectName }}</strong> · By {{ s.teacherName }} · {{ s.startTime }} – {{ s.endTime }} IST
                @if (s.topic) { · Topic: {{ s.topic }} }
              </p>
            </div>
            <div class="lsc-actions">
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="joinClassroom(s)">
                <mat-icon>video_call</mat-icon>
                <span>{{ isStudentOrParent ? 'Join Live Class' : 'Enter Classroom' }}</span>
              </button>
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openNotesModal(s)">
                <mat-icon>folder_open</mat-icon>
                <span>Notes{{ (s.attachmentCount || 0) > 0 ? ' (' + s.attachmentCount + ')' : '' }}</span>
              </button>
              @if (canEditClass) {
                <button type="button" color="warn" matButton="filled" class="action-btn" (click)="openEndModal(s)">
                  <mat-icon>stop_circle</mat-icon>
                  <span>End</span>
                </button>
              }
            </div>
          </div>
        }
      </div>
    </mat-card>
  }

  <!-- Teacher / Admin: Today's Timetable 1-Click Go Live -->
  @if (canCreateClass && timetableSlots().length > 0) {
    <mat-card class="timetable-card">
      <div class="section-head">
        <div>
          <h3><mat-icon>schedule</mat-icon> Today's Timetable — 1-Click Go Live</h3>
          <p>Start an online class directly from scheduled periods without manually re-entering details.</p>
        </div>
      </div>

      <div class="slots-grid">
        @for (slot of timetableSlots(); track slot.assignmentId) {
          <div class="slot-tile" [class.already-live]="slot.existingSessionStatus === 'Live'">
            <div class="slot-top">
              <span class="slot-time">{{ slot.startTime }} – {{ slot.endTime }}</span>
              <span class="scope-badge" [class.coaching]="slot.academicScope === 'Coaching'">{{ slot.academicScope }}</span>
            </div>
            <strong>{{ slot.subjectName }}</strong>
            <small>
              {{ slot.batchName ? (slot.className + ' · ' + slot.batchName) : ((slot.className || 'Class') + (slot.sectionName ? ' - ' + slot.sectionName : '')) }}
              · {{ slot.teacherName }}
            </small>
            <div class="slot-action">
              @if (slot.existingSessionStatus === 'Live') {
                <button type="button" color="primary" matButton="filled" class="action-btn"
                  (click)="enterExistingSession(slot.existingSessionId!)">
                  <mat-icon>video_call</mat-icon>
                  <span>Re-Enter Live</span>
                </button>
              } @else if (slot.existingSessionStatus === 'Completed') {
                <span class="done-tag"><mat-icon>check_circle</mat-icon> Completed Today</span>
              } @else {
                <button type="button" color="primary" matButton="filled" class="action-btn"
                  [disabled]="startingSlotId() === slot.assignmentId"
                  (click)="goLiveFromSlot(slot)">
                  <mat-icon>{{ startingSlotId() === slot.assignmentId ? 'hourglass_empty' : 'podcasts' }}</mat-icon>
                  <span>{{ startingSlotId() === slot.assignmentId ? 'Starting...' : 'Go Live Now' }}</span>
                </button>
              }
            </div>
          </div>
        }
      </div>
    </mat-card>
  }

  <!-- Filter Deck (Reactive Forms Only) -->
  <mat-card class="filter-card">
    <form [formGroup]="filterForm" class="filter-row">
      @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-scope">
          <mat-label>Division Scope</mat-label>
          <mat-select formControlName="academicScope">
            <mat-option value="All">All Divisions (Hybrid)</mat-option>
            <mat-option value="School">School Only</mat-option>
            <mat-option value="Coaching">Coaching Only</mat-option>
          </mat-select>
        </mat-form-field>
      }

      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-date">
        <mat-label>Class Date (IST)</mat-label>
        <input matInput type="date" formControlName="date" />
      </mat-form-field>

      @if (viewMode() === 'schedule') {
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-status">
          <mat-label>Status</mat-label>
          <mat-select formControlName="status">
            <mat-option value="All">All Statuses</mat-option>
            <mat-option value="Live">Live Now</mat-option>
            <mat-option value="Scheduled">Scheduled</mat-option>
            <mat-option value="Completed">Completed</mat-option>
          </mat-select>
        </mat-form-field>
      } @else {
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-status">
          <mat-label>File Type</mat-label>
          <mat-select formControlName="messageType">
            <mat-option value="All">All Files</mat-option>
            <mat-option value="Image">Images Only</mat-option>
            <mat-option value="File">PDF / Documents</mat-option>
          </mat-select>
        </mat-form-field>
      }

      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="f-search">
        <mat-label>{{ viewMode() === 'files' ? 'Search File / Class / Sender' : 'Search Subject / Teacher / Class' }}</mat-label>
        <input matInput formControlName="search" placeholder="Type to filter..." />
        <mat-icon matIconPrefix>search</mat-icon>
      </mat-form-field>

      <button type="button" color="primary" matButton="filled" class="action-btn" (click)="clearFilters()">
        <mat-icon>filter_alt_off</mat-icon>
        <span>Reset</span>
      </button>
    </form>
  </mat-card>

  <!-- Sessions Directory & Shared Files Toggle Desk -->
  <mat-card class="sessions-card">
    <div class="section-head">
      <div>
        <h3>
          <mat-icon>{{ viewMode() === 'schedule' ? 'video_library' : 'folder_shared' }}</mat-icon>
          <span>{{ viewMode() === 'schedule' ? 'Online Class Schedule & History' : 'Shared Class Notes & Attachments' }}</span>
        </h3>
        <p>
          @if (viewMode() === 'schedule') {
            Showing {{ filteredSessions().length }} session(s) in IST.
          } @else {
            Showing {{ attachments().length }} of {{ attachmentsTotalCount() }} uploaded file(s) ({{ formatFileSize(attachmentsTotalBytes()) }} total) · Managed by Admin &amp; Teacher.
          }
        </p>
      </div>

      <div class="view-toggle-bar">
        <button type="button" class="vtb-btn" [class.active]="viewMode() === 'schedule'" (click)="switchViewMode('schedule')">
          <mat-icon>calendar_view_day</mat-icon>
          <span>Class Schedule ({{ filteredSessions().length }})</span>
        </button>
        <button type="button" class="vtb-btn" [class.active]="viewMode() === 'files'" (click)="switchViewMode('files')">
          <mat-icon>attach_file</mat-icon>
          <span>Shared Files Grid ({{ totalAttachmentsBadgeCount() }})</span>
        </button>
      </div>
    </div>

    @if (viewMode() === 'schedule') {
      <div class="table-responsive">
        <table class="sessions-table">
        <thead>
          <tr>
            <th>Class &amp; Subject</th>
            <th>Audience</th>
            <th>Date &amp; Time (IST)</th>
            <th>Teacher</th>
            <th>Mode &amp; Status</th>
            <th>Attendance</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (s of filteredSessions(); track s.id) {
            <tr>
              <td>
                <div class="cell-title">
                  <strong>{{ s.title }}</strong>
                  <small>{{ s.subjectName }}@if (s.topic) { · {{ s.topic }} }</small>
                </div>
              </td>
              <td>
                <span class="scope-badge" [class.coaching]="s.academicScope === 'Coaching'">{{ s.academicScope }}</span>
                <div class="aud-sub">
                  {{ s.batchName ? (s.className + ' · ' + s.batchName) : ((s.className || 'All Classes') + (s.sectionName ? ' - ' + s.sectionName : '')) }}
                </div>
              </td>
              <td class="nowrap">
                <div>{{ s.scheduledDate | localDatetime:'date' }}</div>
                <small>{{ s.startTime }} – {{ s.endTime }} IST</small>
              </td>
              <td>{{ s.teacherName }}</td>
              <td>
                <span class="status-pill"
                  [class.live]="s.status === 'Live'"
                  [class.completed]="s.status === 'Completed'"
                  [class.scheduled]="s.status === 'Scheduled'">
                  {{ s.status }}
                </span>
                <div class="mode-sub">
                  {{ s.providerType === 'ExternalLink' ? 'External Meet/Zoom' : 'Built-In Video Room' }}
                </div>
              </td>
              <td class="nowrap">
                <strong>{{ s.joinedCount }}</strong> joined
                @if (isStudentOrParent && s.currentUserJoined) {
                  <div class="you-joined"><mat-icon>check_circle</mat-icon> Attended</div>
                }
              </td>
              <td>
                <div class="row-actions">
                  @if (s.status === 'Live') {
                    <button type="button" color="primary" matButton="filled" class="action-btn sm" (click)="joinClassroom(s)">
                      <mat-icon>video_call</mat-icon>
                      <span>Join</span>
                    </button>
                  } @else if (s.status === 'Scheduled' && canEditClass) {
                    <button type="button" color="primary" matButton="filled" class="action-btn sm" (click)="startAndJoin(s)">
                      <mat-icon>play_arrow</mat-icon>
                      <span>Start Live</span>
                    </button>
                  }

                  @if (s.recordingUrl) {
                    <a [href]="s.recordingUrl" target="_blank" rel="noopener" matButton="filled" color="primary" class="action-btn sm">
                      <mat-icon>play_circle</mat-icon>
                      <span>Recording</span>
                    </a>
                  }

                  <button type="button" color="primary" matButton="filled" class="action-btn sm"
                    (click)="openNotesModal(s)" matTooltip="View Shared Notes & Chat History">
                    <mat-icon>folder_open</mat-icon>
                    <span>Notes{{ (s.attachmentCount || 0) > 0 ? ' (' + s.attachmentCount + ')' : '' }}</span>
                  </button>

                  @if (canManageAttendanceReport) {
                    <button type="button" color="primary" matButton="filled" class="action-btn sm"
                      (click)="openAttendanceReport(s)" matTooltip="View Joined & Absent Students">
                      <mat-icon>fact_check</mat-icon>
                      <span>Report</span>
                    </button>
                  }
                  @if (canEditClass && s.status === 'Live') {
                    <button type="button" color="warn" matButton="filled" class="action-btn sm" (click)="openEndModal(s)">
                      <mat-icon>stop_circle</mat-icon>
                      <span>End</span>
                    </button>
                  } @else if (canDeleteClass && s.status === 'Scheduled') {
                    <button type="button" mat-icon-button color="warn" (click)="deleteSession(s)" matTooltip="Cancel / Delete Class">
                      <mat-icon>delete_outline</mat-icon>
                    </button>
                  }
                </div>
              </td>
            </tr>
          }
          @if (!filteredSessions().length) {
            <tr>
              <td colspan="7" class="empty-td">
                <mat-icon>ondemand_video</mat-icon>
                <div>No online class sessions found for selected filters.</div>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    } @else {
      @if (!isStudentOrParent && !canDeleteClass) {
        <div class="perm-notice-bar">
          <mat-icon>lock_outline</mat-icon>
          <span>Bulk &amp; Row Delete is disabled for your role. Admin can enable <strong>Delete</strong> under <strong>Roles &amp; Permissions &rarr; Online Live Classes</strong>.</span>
        </div>
      }

      @if (canDeleteClass && selectedAttachmentCount() > 0) {
        <div class="bulk-cleanup-bar">
          <div class="bcb-left">
            <mat-icon>delete_sweep</mat-icon>
            <span>
              <strong>{{ selectedAttachmentCount() }}</strong> file(s) selected
              ({{ formatFileSize(selectedAttachmentBytes()) }} to free)
            </span>
          </div>
          <div class="bcb-actions">
            <button type="button" class="action-btn sm" matButton="filled" color="primary" (click)="clearAttachmentSelection()">
              <mat-icon>clear</mat-icon>
              <span>Clear</span>
            </button>
            <button type="button" class="action-btn sm" matButton="filled" color="warn" [disabled]="saving()" (click)="bulkDeleteSelectedAttachments()">
              <mat-icon>delete_forever</mat-icon>
              <span>Delete Selected</span>
            </button>
          </div>
        </div>
      }

      <div class="files-grid-wrap" [class.is-loading]="loading()">
        <div class="table-responsive">
          <table class="sessions-table files-grid-table"
            matSort
            (matSortChange)="onAttachmentSort($event)"
            [matSortActive]="attachmentSortBy()"
            [matSortDirection]="attachmentSortDesc() ? 'desc' : 'asc'">
            <thead>
              <tr>
                @if (canDeleteClass) {
                  <th class="col-check">
                    <mat-checkbox
                      [checked]="isAllAttachmentsSelected()"
                      [indeterminate]="isSomeAttachmentsSelected()"
                      (change)="toggleAllAttachments($event.checked)"
                      matTooltip="Select all visible files on this page">
                    </mat-checkbox>
                  </th>
                }
                <th mat-sort-header="fileName">File &amp; Preview</th>
                <th mat-sort-header="classSubject">Class &amp; Subject</th>
                <th mat-sort-header="senderName">Shared By</th>
                <th mat-sort-header="fileSizeBytes">Size</th>
                <th mat-sort-header="sentAtUtc">Uploaded At (IST)</th>
                <th>Actions</th>
              </tr>
              <tr class="header-filter-row">
                @if (canDeleteClass) {
                  <th class="col-check">
                    <mat-icon class="hdr-filter-ico" matTooltip="Column Filters">filter_list</mat-icon>
                  </th>
                }
                <th>
                  <div class="hdr-input-wrap">
                    <mat-icon class="hdr-search-ico">search</mat-icon>
                    <input type="text" class="hdr-filter-input" [formControl]="attachmentHeaderForm.controls.fileFilter"
                      placeholder="Filter file or note..." />
                    @if (attachmentHeaderForm.controls.fileFilter.value) {
                      <button type="button" class="hdr-x-btn" (click)="attachmentHeaderForm.controls.fileFilter.setValue('')" title="Clear">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </div>
                </th>
                <th>
                  <div class="hdr-input-wrap">
                    <mat-icon class="hdr-search-ico">search</mat-icon>
                    <input type="text" class="hdr-filter-input" [formControl]="attachmentHeaderForm.controls.classFilter"
                      placeholder="Filter class / subject..." />
                    @if (attachmentHeaderForm.controls.classFilter.value) {
                      <button type="button" class="hdr-x-btn" (click)="attachmentHeaderForm.controls.classFilter.setValue('')" title="Clear">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </div>
                </th>
                <th>
                  <div class="hdr-input-wrap">
                    <mat-icon class="hdr-search-ico">search</mat-icon>
                    <input type="text" class="hdr-filter-input" [formControl]="attachmentHeaderForm.controls.senderFilter"
                      placeholder="Filter sender / role..." />
                    @if (attachmentHeaderForm.controls.senderFilter.value) {
                      <button type="button" class="hdr-x-btn" (click)="attachmentHeaderForm.controls.senderFilter.setValue('')" title="Clear">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </div>
                </th>
                <th>
                  <span class="hdr-meta-tag">{{ formatFileSize(attachmentsTotalBytes()) }}</span>
                </th>
                <th>
                  <span class="hdr-meta-tag">{{ filterForm.controls.date.value || 'All Dates (IST)' }}</span>
                </th>
                <th>
                  @if (hasActiveAttachmentFilters()) {
                    <button type="button" matButton="filled" color="primary" class="action-btn sm" (click)="clearFilters()">
                      <mat-icon>filter_alt_off</mat-icon>
                      <span>Clear</span>
                    </button>
                  }
                </th>
              </tr>
            </thead>
            <tbody>
              @for (item of attachments(); track item.id) {
                <tr>
                  @if (canDeleteClass) {
                    <td class="col-check">
                      <mat-checkbox
                        [checked]="isAttachmentSelected(item.id)"
                        (change)="toggleAttachmentSelection(item.id, $event.checked)">
                      </mat-checkbox>
                    </td>
                  }
                  <td>
                    <div class="file-cell">
                      @if (item.messageType === 'Image') {
                        <img [src]="getAttachmentFullUrl(item.attachmentUrl)" [alt]="item.attachmentFileName" class="file-thumb" loading="lazy" />
                      } @else {
                        <div class="file-doc-ico"><mat-icon>description</mat-icon></div>
                      }
                      <div class="cell-title">
                        <strong>{{ item.attachmentFileName }}</strong>
                        @if (item.message) {
                          <small>{{ item.message }}</small>
                        }
                      </div>
                    </div>
                  </td>
                  <td>
                    <span class="scope-badge" [class.coaching]="item.academicScope === 'Coaching'">{{ item.academicScope }}</span>
                    <div class="cell-title">
                      <strong>{{ item.sessionTitle }}</strong>
                      <small>{{ item.subjectName }} &middot; {{ item.audienceLabel }}</small>
                    </div>
                  </td>
                  <td>
                    <strong>{{ item.senderName }}</strong>
                    <small class="code-sub">{{ item.senderRole }}</small>
                  </td>
                  <td class="nowrap"><strong>{{ formatFileSize(item.fileSizeBytes) }}</strong></td>
                  <td class="nowrap">{{ item.sentAtUtc | localDatetime:'shortDatetime' }}</td>
                  <td>
                    <div class="row-actions">
                      <a [href]="getAttachmentFullUrl(item.attachmentUrl)" target="_blank" rel="noopener"
                        [attr.download]="item.attachmentFileName" matButton="filled" color="primary" class="action-btn sm">
                        <mat-icon>download</mat-icon>
                        <span>Download</span>
                      </a>
                      @if (canDeleteClass) {
                        <button type="button" mat-icon-button color="warn" (click)="deleteSingleAttachment(item)" matTooltip="Delete File (DB + Disk)">
                          <mat-icon>delete_outline</mat-icon>
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
              @if (!attachments().length) {
                <tr>
                  <td [attr.colspan]="canDeleteClass ? 7 : 6" class="empty-td">
                    <mat-icon>folder_off</mat-icon>
                    <div>{{ loading() ? 'Loading shared class files...' : 'No shared class files or attachments match the current filters.' }}</div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <mat-paginator
          [length]="attachmentsTotalCount()"
          [pageIndex]="attachmentPage() - 1"
          [pageSize]="attachmentPageSize()"
          [pageSizeOptions]="[10, 25, 50, 100]"
          showFirstLastButtons
          (page)="onAttachmentPage($event)">
        </mat-paginator>
      </div>
    }
  </mat-card>

  <!-- Schedule / Create Online Class Dialog Template (MatDialog at root viewport) -->
  <ng-template #createDialogTpl>
      <div class="modal-card">
        <div class="modal-header">
          <div class="mh-left">
            <div class="mh-icon-box"><mat-icon>video_call</mat-icon></div>
            <div>
              <h2>Schedule or Start Live Class</h2>
              <p>Create a Built-in Video Classroom or attach Google Meet / Zoom for students &amp; parents.</p>
            </div>
          </div>
          <button type="button" mat-icon-button class="mh-close" (click)="closeCreateModal()">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <form [formGroup]="createForm" (ngSubmit)="submitCreateSession()" class="modal-body">
          <div class="form-grid-2">
            @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Division Scope</mat-label>
                <mat-select formControlName="academicScope">
                  <mat-option value="School">School Division</mat-option>
                  <mat-option value="Coaching">Coaching Division</mat-option>
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Class Title</mat-label>
              <input matInput formControlName="title" placeholder="e.g. Class 6-A Science — Force & Pressure" />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Subject</mat-label>
              <mat-select formControlName="subjectName">
                @for (sub of subjects(); track sub.id) {
                  <mat-option [value]="sub.name">{{ sub.name }}</mat-option>
                }
                <mat-option value="General / Doubt Session">General / Doubt Session</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Topic / Chapter</mat-label>
              <input matInput formControlName="topic" placeholder="Optional chapter or topic name" />
            </mat-form-field>

            <!-- Strict Class -> Section (School) OR Class -> Batch (Coaching) Cascade -->
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Academic Class</mat-label>
              <mat-select formControlName="classId">
                <mat-option [value]="''">All Classes / Common</mat-option>
                @for (cls of filteredModalClasses(); track cls.id) {
                  <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            @if (createForm.controls.academicScope.value === 'School') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Section (Optional)</mat-label>
                <mat-select formControlName="sectionId">
                  <mat-option [value]="''">All Sections</mat-option>
                  @for (sec of filteredModalSections(); track sec.id) {
                    <mat-option [value]="sec.id">{{ sec.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            } @else {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Coaching Batch</mat-label>
                <mat-select formControlName="batchId">
                  <mat-option [value]="''">Select Batch</mat-option>
                  @for (b of filteredModalBatches(); track b.id) {
                    <mat-option [value]="b.id">{{ b.name }} ({{ b.className }})</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Date (IST)</mat-label>
              <input matInput type="date" formControlName="scheduledDate" />
            </mat-form-field>

            <div class="time-pair">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Start Time</mat-label>
                <input matInput type="time" formControlName="startTime" />
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>End Time</mat-label>
                <input matInput type="time" formControlName="endTime" />
              </mat-form-field>
            </div>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Classroom Video Mode</mat-label>
              <mat-select formControlName="providerType">
                <mat-option value="BuiltInVideoRoom">Built-in IMSERP Video Room (Recommended)</mat-option>
                <mat-option value="ExternalLink">External Link (Google Meet / Zoom / YouTube)</mat-option>
              </mat-select>
            </mat-form-field>

            @if (createForm.controls.providerType.value === 'ExternalLink') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Meeting / Stream URL</mat-label>
                <input matInput formControlName="meetingUrl" placeholder="https://meet.google.com/..." />
              </mat-form-field>
            }
          </div>

          <div class="toggles-strip">
            <mat-slide-toggle formControlName="startImmediately">Go Live Immediately</mat-slide-toggle>
            <mat-slide-toggle formControlName="autoMarkAttendance">Auto-Mark Online Attendance</mat-slide-toggle>
            <mat-slide-toggle formControlName="allowStudentChat">Allow Live Doubt Chat</mat-slide-toggle>
            <mat-slide-toggle formControlName="allowStudentMic">Students Can Unmute Anytime</mat-slide-toggle>
          </div>

          <div class="modal-actions">
            <button type="button" mat-stroked-button class="pill-btn" (click)="closeCreateModal()">Cancel</button>
            <button type="submit" color="primary" matButton="filled" class="action-btn"
              [disabled]="saving() || createForm.invalid">
              <mat-icon>{{ createForm.controls.startImmediately.value ? 'podcasts' : 'save' }}</mat-icon>
              <span>{{ createForm.controls.startImmediately.value ? 'Create & Go Live' : 'Schedule Class' }}</span>
            </button>
          </div>
        </form>
      </div>
  </ng-template>

  <!-- End Class & Recording Dialog Template -->
  <ng-template #endDialogTpl>
    @if (endingSession(); as endTarget) {
      <div class="modal-card sm">
        <div class="modal-header">
          <div class="mh-left">
            <div class="mh-icon-box"><mat-icon>stop_circle</mat-icon></div>
            <div>
              <h2>End Live Class Session</h2>
              <p><strong>{{ endTarget.title }}</strong></p>
            </div>
          </div>
          <button type="button" mat-icon-button class="mh-close" (click)="closeEndModal()">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <form [formGroup]="endForm" (ngSubmit)="confirmEndSession()" class="modal-body">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Recording / Uploaded Notes URL (Optional)</mat-label>
            <input matInput formControlName="recordingUrl" placeholder="https://drive.google.com/... or YouTube Unlisted URL" />
            <mat-icon matIconPrefix>link</mat-icon>
          </mat-form-field>

          <div class="modal-actions">
            <button type="button" mat-stroked-button class="pill-btn" (click)="closeEndModal()">Cancel</button>
            <button type="submit" color="warn" matButton="filled" class="action-btn" [disabled]="saving()">
              <mat-icon>stop_circle</mat-icon>
              <span>End Class &amp; Save Attendance</span>
            </button>
          </div>
        </form>
      </div>
    }
  </ng-template>

  <!-- Online Attendance Report Dialog Template -->
  <ng-template #reportDialogTpl>
    @if (attendanceReport(); as rep) {
      <div class="modal-card lg">
        <div class="modal-header">
          <div class="mh-left">
            <div class="mh-icon-box"><mat-icon>fact_check</mat-icon></div>
            <div>
              <h2>Online Class Attendance Report</h2>
              <p><strong>{{ rep.title }}</strong> · Joined: <strong>{{ rep.joinedStudentsCount }}</strong> / {{ rep.totalEligibleStudents }}</p>
            </div>
          </div>
          <button type="button" mat-icon-button class="mh-close" (click)="closeReportModal()">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <div class="modal-body">
          <div class="report-split">
            <div>
              <h4>Joined Participants ({{ rep.participants.length }})</h4>
              <div class="table-responsive">
                <table class="sessions-table compact">
                  <thead>
                    <tr>
                      <th>Participant</th>
                      <th>Role</th>
                      <th>Joined At (IST)</th>
                      <th>Duration</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of rep.participants; track p.id) {
                      <tr>
                        <td><strong>{{ p.participantName }}</strong><small class="code-sub">{{ p.studentCode }}</small></td>
                        <td>{{ p.participantRole }}</td>
                        <td class="nowrap">{{ p.joinedAt | localDatetime:'shortDatetime' }}</td>
                        <td>{{ p.durationMinutes }} min ({{ p.joinCount }}x)</td>
                        <td>
                          <span class="status-pill completed">{{ p.isAutoMarkedPresent ? 'Auto Present' : 'Joined' }}</span>
                        </td>
                      </tr>
                    }
                    @if (!rep.participants.length) {
                      <tr><td colspan="5" class="empty-td">No joins recorded yet.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            @if (rep.absentStudents.length > 0) {
              <div>
                <h4>Not Joined / Absent ({{ rep.absentStudents.length }})</h4>
                <div class="absent-chips">
                  @for (ab of rep.absentStudents; track ab.studentId) {
                    <span class="absent-chip">{{ ab.studentName }} ({{ ab.rollNumber || ab.admissionNumber || 'No ID' }})</span>
                  }
                </div>
              </div>
            }
          </div>

          <div class="modal-actions">
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="closeReportModal()">Close</button>
          </div>
        </div>
      </div>
    }
  </ng-template>

  <!-- Class Shared Notes & Chat History Popup (Light Blue Gradient Header) -->
  <ng-template #notesDialogTpl>
    @if (notesSession(); as ns) {
      <div class="modal-card lg">
        <div class="modal-header">
          <div class="mh-left">
            <div class="mh-icon-box"><mat-icon>folder_open</mat-icon></div>
            <div>
              <h2>Class Shared Notes &amp; Chat History</h2>
              <p>
                <strong>{{ ns.title }}</strong> · {{ ns.subjectName }} ·
                <span>{{ ns.scheduledDate | localDatetime:'date' }}</span>
              </p>
            </div>
          </div>
          <button type="button" mat-icon-button class="mh-close" (click)="closeNotesModal()">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <div class="modal-body">
          <div class="notes-msg-list">
            @for (m of notesMessages(); track m.id) {
              <div class="notes-msg-item" [class.host]="m.isHost">
                <div class="nmi-head">
                  <strong>{{ m.senderName }}</strong>
                  <span class="scope-badge">{{ m.isHost ? 'Teacher/Host' : m.senderRole }}</span>
                  <span class="nmi-time">{{ m.sentAtUtc | localDatetime:'shortDatetime' }}</span>
                  @if (m.attachmentUrl && canDeleteClass) {
                    <button type="button" mat-icon-button color="warn" class="nmi-del-btn"
                      (click)="deleteNoteMessageAttachment(m)" matTooltip="Delete attachment from DB & Server">
                      <mat-icon>delete_outline</mat-icon>
                    </button>
                  }
                </div>
                @if (m.attachmentUrl) {
                  <div class="nmi-attach">
                    @if (m.messageType === 'Image') {
                      <a [href]="getAttachmentFullUrl(m.attachmentUrl)" target="_blank" rel="noopener">
                        <img [src]="getAttachmentFullUrl(m.attachmentUrl)" [alt]="m.attachmentFileName || 'Image'" class="nmi-img" loading="lazy" />
                      </a>
                    } @else {
                      <a [href]="getAttachmentFullUrl(m.attachmentUrl)" target="_blank" rel="noopener"
                        [attr.download]="m.attachmentFileName || 'file'" class="nmi-file-link">
                        <mat-icon>description</mat-icon>
                        <span>{{ m.attachmentFileName || 'Download File' }}</span>
                        @if (m.fileSizeBytes) {
                          <small>({{ formatFileSize(m.fileSizeBytes) }})</small>
                        }
                        <mat-icon>download</mat-icon>
                      </a>
                    }
                  </div>
                }
                @if (m.message) {
                  <p class="nmi-text">{{ m.message }}</p>
                }
              </div>
            }
            @if (!notesMessages().length) {
              <div class="empty-td">
                <mat-icon>forum</mat-icon>
                <div>No notes, attachments, or chat messages recorded for this class yet.</div>
              </div>
            }
          </div>

          <div class="modal-actions">
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="closeNotesModal()">Close</button>
          </div>
        </div>
      </div>
    }
  </ng-template>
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
    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .ph-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
      flex: 1 1 320px;
    }
    .ph-icon-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 10px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .ph-icon-box mat-icon {
      font-size: 26px;
      width: 26px;
      height: 26px;
    }
    .page-header h1 {
      margin: 0;
      font-size: 1.45rem;
      font-weight: 800;
      color: #0f172a;
    }
    .page-header p {
      margin: 3px 0 0;
      font-size: 0.86rem;
      color: #64748b;
    }
    .ph-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .action-btn {
      border-radius: 999px !important;
      font-weight: 700 !important;
      height: 40px !important;
      padding: 0 18px !important;
      flex-shrink: 0;
    }
    .action-btn.sm {
      height: 32px !important;
      padding: 0 12px !important;
      font-size: 0.76rem !important;
    }
    .pill-btn {
      border-radius: 999px !important;
      height: 40px !important;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }
    .kpi-card {
      padding: 16px 18px;
      border-radius: 12px;
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 14px;
      border: 1px solid #e2e8f0;
    }
    .kpi-icon {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .kpi-card.live .kpi-icon { background: #fee2e2; color: #dc2626; }
    .kpi-card.scheduled .kpi-icon { background: #dbeafe; color: #2563eb; }
    .kpi-card.completed .kpi-icon { background: #dcfce7; color: #16a34a; }
    .kpi-card.participants .kpi-icon { background: #f3e8ff; color: #7e22ce; }
    .kpi-card strong {
      display: block;
      font-size: 1.4rem;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.1;
    }
    .kpi-card span {
      font-size: 0.8rem;
      color: #64748b;
    }
    .live-spotlight-card {
      padding: 18px 20px;
      border-radius: 14px;
      border: 1px solid #fca5a5;
      background: linear-gradient(135deg, #fff1f2 0%, #eff6ff 100%);
    }
    .lsc-header {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 14px;
      font-size: 0.84rem;
      color: #334155;
      font-weight: 600;
    }
    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 999px;
      background: #dc2626;
      color: #ffffff;
      font-size: 0.74rem;
      font-weight: 800;
    }
    .live-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #ffffff;
    }
    .lsc-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 12px;
    }
    .lsc-item {
      background: #ffffff;
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .lsc-info {
      min-width: 0;
      flex: 1 1 200px;
    }
    .lsc-badges {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 5px;
    }
    .lsc-info h3 {
      margin: 0 0 3px;
      font-size: 1rem;
      font-weight: 700;
      color: #1e3a8a;
    }
    .lsc-info p {
      margin: 0;
      font-size: 0.8rem;
      color: #475569;
    }
    .lsc-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .timetable-card, .filter-card, .sessions-card {
      padding: 18px 20px;
      border-radius: 12px;
    }
    .section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }
    .section-head h3 {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .section-head h3 mat-icon {
      color: #2563eb;
    }
    .section-head p {
      margin: 3px 0 0;
      font-size: 0.82rem;
      color: #64748b;
    }
    .slots-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 12px;
    }
    .slot-tile {
      padding: 14px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .slot-tile.already-live {
      background: #eff6ff;
      border-color: #93c5fd;
    }
    .slot-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .slot-time {
      font-size: 0.76rem;
      font-weight: 700;
      color: #1e40af;
    }
    .slot-tile strong {
      font-size: 0.95rem;
      color: #0f172a;
    }
    .slot-tile small {
      font-size: 0.78rem;
      color: #64748b;
    }
    .slot-action {
      margin-top: 8px;
    }
    .done-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: #15803d;
      font-size: 0.78rem;
      font-weight: 700;
    }
    .done-tag mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }
    .filter-row {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .f-scope, .f-date, .f-status {
      min-width: 170px;
      flex: 0 1 200px;
    }
    .f-search {
      flex: 1 1 240px;
      min-width: 220px;
    }
    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    .sessions-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 780px;
    }
    .sessions-table th {
      text-align: left;
      padding: 10px 12px;
      font-size: 0.78rem;
      font-weight: 700;
      color: #475569;
      border-bottom: 2px solid #e2e8f0;
      white-space: nowrap;
    }
    .sessions-table td {
      padding: 11px 12px;
      border-bottom: 1px solid #f1f5f9;
      font-size: 0.84rem;
      color: #1e293b;
      vertical-align: middle;
    }
    .sessions-table.compact {
      min-width: 520px;
    }
    .nowrap { white-space: nowrap; }
    .cell-title strong { display: block; color: #0f172a; }
    .cell-title small, .aud-sub, .mode-sub, .code-sub {
      display: block;
      font-size: 0.75rem;
      color: #64748b;
    }
    .scope-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1e40af;
      font-size: 0.7rem;
      font-weight: 700;
    }
    .scope-badge.coaching {
      background: #fef3c7;
      color: #92400e;
    }
    .audience-badge {
      font-size: 0.74rem;
      font-weight: 700;
      color: #334155;
    }
    .status-pill {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
    }
    .status-pill.live { background: #fee2e2; color: #dc2626; }
    .status-pill.scheduled { background: #dbeafe; color: #1d4ed8; }
    .status-pill.completed { background: #dcfce7; color: #15803d; }
    .you-joined {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 0.72rem;
      color: #15803d;
      font-weight: 700;
    }
    .you-joined mat-icon { font-size: 14px; width: 14px; height: 14px; }
    .row-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: nowrap;
    }
    .empty-td {
      text-align: center;
      padding: 32px 16px !important;
      color: #94a3b8;
    }
    .empty-td mat-icon {
      font-size: 32px;
      width: 32px;
      height: 32px;
    }
    .modal-card {
      width: 100%;
      background: #ffffff;
      overflow-y: auto;
      max-height: 90vh;
    }
    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 20px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
    }
    .mh-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .mh-icon-box {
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
    .modal-header h2 {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 700;
      color: #1e3a8a;
    }
    .modal-header p {
      margin: 2px 0 0;
      font-size: 0.8rem;
      color: #3b82f6;
    }
    .modal-header strong { color: #1e40af; }
    .mh-close { color: #64748b; }
    .mh-close:hover { color: #1e293b; }
    .modal-body {
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .form-grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .time-pair {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .toggles-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      padding: 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
    }
    .report-split {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .report-split h4 {
      margin: 0 0 8px;
      font-size: 0.92rem;
      color: #1e3a8a;
    }
    .absent-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .absent-chip {
      padding: 4px 10px;
      border-radius: 999px;
      background: #fee2e2;
      color: #991b1b;
      font-size: 0.76rem;
      font-weight: 600;
    }
    @media (max-width: 1024px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .view-toggle-bar {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      flex-wrap: wrap;
    }
    .vtb-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: none;
      background: transparent;
      color: #475569;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
    }
    .vtb-btn mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
    }
    .vtb-btn.active {
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
    }
    .perm-notice-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 9px 14px;
      margin-bottom: 12px;
      border-radius: 10px;
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      font-size: 0.82rem;
    }
    .perm-notice-bar mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      flex-shrink: 0;
    }
    .files-grid-wrap.is-loading {
      opacity: 0.6;
      pointer-events: none;
      transition: opacity 0.15s ease;
    }
    .header-filter-row th {
      background: #f1f5f9 !important;
      padding: 6px 8px !important;
      border-bottom: 2px solid #cbd5e1 !important;
      vertical-align: middle;
    }
    .hdr-filter-ico {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #64748b;
    }
    .hdr-input-wrap {
      display: flex;
      align-items: center;
      gap: 4px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 3px 8px;
      min-width: 140px;
    }
    .hdr-input-wrap:focus-within {
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.12);
    }
    .hdr-search-ico {
      font-size: 15px;
      width: 15px;
      height: 15px;
      color: #94a3b8;
      flex-shrink: 0;
    }
    .hdr-filter-input {
      border: none;
      outline: none;
      background: transparent;
      width: 100%;
      font-size: 0.78rem;
      color: #0f172a;
      min-width: 0;
    }
    .hdr-x-btn {
      border: none;
      background: transparent;
      color: #94a3b8;
      cursor: pointer;
      padding: 0;
      display: inline-flex;
      align-items: center;
    }
    .hdr-x-btn mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }
    .hdr-meta-tag {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 999px;
      background: #e2e8f0;
      color: #334155;
      font-size: 0.72rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .bulk-cleanup-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding: 10px 14px;
      margin-bottom: 12px;
      border-radius: 10px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
    }
    .bcb-left {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.86rem;
    }
    .bcb-actions {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .col-check {
      width: 44px;
      text-align: center;
    }
    .file-cell {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 180px;
    }
    .file-thumb {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      object-fit: cover;
      border: 1px solid #cbd5e1;
      flex-shrink: 0;
    }
    .file-doc-ico {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      background: #eff6ff;
      color: #2563eb;
      border: 1px solid #bfdbfe;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .notes-msg-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 55vh;
      overflow-y: auto;
    }
    .notes-msg-item {
      padding: 10px 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
    }
    .notes-msg-item.host {
      background: #eff6ff;
      border-color: #bfdbfe;
    }
    .nmi-head {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 5px;
      font-size: 0.82rem;
    }
    .nmi-time {
      margin-left: auto;
      color: #64748b;
      font-size: 0.74rem;
    }
    .nmi-del-btn {
      width: 28px !important;
      height: 28px !important;
      padding: 2px !important;
    }
    .nmi-attach {
      margin: 6px 0;
    }
    .nmi-img {
      max-width: 240px;
      max-height: 160px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      display: block;
    }
    .nmi-file-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 8px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      color: #1e3a8a;
      font-weight: 600;
      font-size: 0.82rem;
      text-decoration: none;
    }
    .nmi-text {
      margin: 2px 0 0;
      font-size: 0.85rem;
      color: #1e293b;
    }
    @media (max-width: 640px) {
      .kpi-grid { grid-template-columns: 1fr; }
      .form-grid-2 { grid-template-columns: 1fr; }
    }
  `]
})
export class OnlineClassesComponent implements OnInit, OnDestroy {
  @ViewChild('createDialogTpl') createDialogTpl?: TemplateRef<any>;
  @ViewChild('endDialogTpl') endDialogTpl?: TemplateRef<any>;
  @ViewChild('reportDialogTpl') reportDialogTpl?: TemplateRef<any>;
  @ViewChild('notesDialogTpl') notesDialogTpl?: TemplateRef<any>;

  public authService = inject(AuthService);
  private menuService = inject(MenuService);
  private onlineService = inject(OnlineClassesService);
  private schoolService = inject(SchoolService);
  private batchesService = inject(BatchesService);
  private subjectsService = inject(SubjectsService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);

  loading = signal<boolean>(false);
  saving = signal<boolean>(false);
  startingSlotId = signal<string>('');
  viewMode = signal<'schedule' | 'files'>('schedule');
  sessions = signal<OnlineClassSessionDto[]>([]);
  attachments = signal<OnlineClassAttachmentItemDto[]>([]);
  attachmentsTotalCount = signal<number>(0);
  attachmentsTotalBytes = signal<number>(0);
  attachmentPage = signal<number>(1);
  attachmentPageSize = signal<number>(10);
  attachmentSortBy = signal<string>('sentAtUtc');
  attachmentSortDesc = signal<boolean>(true);
  selectedAttachmentIds = signal<Set<string>>(new Set());
  private filterSubs = new Subscription();
  timetableSlots = signal<OnlineClassTimetableSlotDto[]>([]);
  classes = signal<SchoolClassDto[]>([]);
  batches = signal<BatchDto[]>([]);
  subjects = signal<SubjectDto[]>([]);

  endingSession = signal<OnlineClassSessionDto | null>(null);
  attendanceReport = signal<OnlineClassAttendanceReportDto | null>(null);
  notesSession = signal<OnlineClassSessionDto | null>(null);
  notesMessages = signal<OnlineRoomChatMsg[]>([]);

  private createDialogRef?: MatDialogRef<any>;
  private endDialogRef?: MatDialogRef<any>;
  private reportDialogRef?: MatDialogRef<any>;
  private notesDialogRef?: MatDialogRef<any>;

  filterForm = new FormGroup({
    academicScope: new FormControl<string>('All', { nonNullable: true }),
    date: new FormControl<string>('', { nonNullable: true }),
    status: new FormControl<string>('All', { nonNullable: true }),
    messageType: new FormControl<string>('All', { nonNullable: true }),
    search: new FormControl<string>('', { nonNullable: true })
  });

  attachmentHeaderForm = new FormGroup({
    fileFilter: new FormControl<string>('', { nonNullable: true }),
    classFilter: new FormControl<string>('', { nonNullable: true }),
    senderFilter: new FormControl<string>('', { nonNullable: true })
  });

  createForm = new FormGroup({
    academicScope: new FormControl<string>(this.defaultScope(), { nonNullable: true }),
    title: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    subjectName: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    topic: new FormControl<string>('', { nonNullable: true }),
    classId: new FormControl<string>('', { nonNullable: true }),
    sectionId: new FormControl<string>('', { nonNullable: true }),
    batchId: new FormControl<string>('', { nonNullable: true }),
    scheduledDate: new FormControl<string>(this.computeIstTodayStr(), { nonNullable: true, validators: [Validators.required] }),
    startTime: new FormControl<string>('09:00', { nonNullable: true, validators: [Validators.required] }),
    endTime: new FormControl<string>('09:45', { nonNullable: true, validators: [Validators.required] }),
    providerType: new FormControl<'BuiltInVideoRoom' | 'ExternalLink'>('BuiltInVideoRoom', { nonNullable: true }),
    meetingUrl: new FormControl<string>('', { nonNullable: true }),
    startImmediately: new FormControl<boolean>(true, { nonNullable: true }),
    autoMarkAttendance: new FormControl<boolean>(true, { nonNullable: true }),
    allowStudentChat: new FormControl<boolean>(true, { nonNullable: true }),
    allowStudentMic: new FormControl<boolean>(false, { nonNullable: true })
  });

  endForm = new FormGroup({
    recordingUrl: new FormControl<string>('', { nonNullable: true })
  });

  get isStudentOrParent(): boolean {
    return this.authService.isStudentOrParent();
  }

  get canCreateClass(): boolean {
    if (this.isStudentOrParent) return false;
    if (this.authService.isSuperAdmin()) return true;
    const perm = this.menuService.routePermissions()['/online-classes'];
    return perm ? !!perm.canCreate : true;
  }

  get canEditClass(): boolean {
    if (this.isStudentOrParent) return false;
    if (this.authService.isSuperAdmin()) return true;
    const perm = this.menuService.routePermissions()['/online-classes'];
    return perm ? !!perm.canEdit : true;
  }

  get canDeleteClass(): boolean {
    if (this.isStudentOrParent) return false;
    if (this.authService.isSuperAdmin()) return true;
    const perm = this.menuService.routePermissions()['/online-classes'];
    return perm ? !!perm.canDelete : true;
  }

  get canManageAttendanceReport(): boolean {
    return this.canCreateClass || this.canEditClass;
  }

  liveSessions = computed(() => this.sessions().filter(s => s.status === 'Live'));
  liveCount = computed(() => this.liveSessions().length);
  scheduledCount = computed(() => this.sessions().filter(s => s.status === 'Scheduled').length);
  completedCount = computed(() => this.sessions().filter(s => s.status === 'Completed').length);
  totalJoinedCount = computed(() => this.sessions().reduce((acc, s) => acc + (s.joinedCount || 0), 0));

  filteredSessions = computed(() => {
    const q = (this.filterForm.controls.search.value || '').trim().toLowerCase();
    const scope = this.filterForm.controls.academicScope.value;
    const status = this.filterForm.controls.status.value;
    const date = this.filterForm.controls.date.value;

    return this.sessions().filter(s => {
      if (scope !== 'All' && s.academicScope !== scope) return false;
      if (status !== 'All' && s.status !== status) return false;
      if (date && !(s.scheduledDate || '').startsWith(date)) return false;
      if (!q) return true;
      const hay = `${s.title} ${s.subjectName} ${s.teacherName} ${s.className || ''} ${s.sectionName || ''} ${s.batchName || ''} ${s.topic || ''}`.toLowerCase();
      return hay.includes(q);
    });
  });

  private defaultScope(): string {
    if (this.authService.hasSchoolModule()) return 'School';
    if (this.authService.hasCoachingModule()) return 'Coaching';
    return 'School';
  }

  private computeIstTodayStr(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  ngOnInit(): void {
    this.loadAll();
    if (this.canCreateClass || this.canEditClass) {
      this.schoolService.getClasses(true).subscribe({ next: res => this.classes.set(res || []), error: () => {} });
      if (this.authService.hasCoachingModule()) {
        this.batchesService.getBatches().subscribe({ next: res => this.batches.set(res || []), error: () => {} });
      }
      this.subjectsService.getSubjects(true).subscribe({ next: res => this.subjects.set(res || []), error: () => {} });
    }

    // Reset cascading dropdowns cleanly on scope or class change
    this.createForm.controls.academicScope.valueChanges.subscribe(() => {
      this.createForm.patchValue({ sectionId: '', batchId: '' }, { emitEvent: false });
    });
    this.createForm.controls.classId.valueChanges.subscribe(() => {
      this.createForm.patchValue({ sectionId: '', batchId: '' }, { emitEvent: false });
    });

    // Server-side reactive filtering for Shared Files Grid (debounced 320ms)
    this.filterSubs.add(
      this.filterForm.valueChanges.pipe(debounceTime(320)).subscribe(() => {
        if (this.viewMode() === 'files') {
          this.attachmentPage.set(1);
          this.loadAttachments();
        }
      })
    );
    this.filterSubs.add(
      this.attachmentHeaderForm.valueChanges.pipe(debounceTime(320)).subscribe(() => {
        if (this.viewMode() === 'files') {
          this.attachmentPage.set(1);
          this.loadAttachments();
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.filterSubs.unsubscribe();
  }

  loadAll(): void {
    this.loading.set(true);
    this.onlineService.getSessions({ branchId: this.authService.selectedBranchId() }).subscribe({
      next: res => {
        this.sessions.set(res || []);
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.confirmDialog.alert('Error', err?.error?.message || 'Unable to load online classes.', 'danger');
      }
    });

    if (this.canCreateClass || this.canEditClass) {
      this.onlineService.getTimetableSlots(this.computeIstTodayStr()).subscribe({
        next: slots => this.timetableSlots.set(slots || []),
        error: () => {}
      });
    }
  }

  totalAttachmentsBadgeCount = computed(() =>
    this.viewMode() === 'files'
      ? this.attachmentsTotalCount()
      : this.sessions().reduce((acc, s) => acc + (s.attachmentCount || 0), 0)
  );

  selectedAttachmentCount = computed(() => this.selectedAttachmentIds().size);

  selectedAttachmentBytes = computed(() => {
    const sel = this.selectedAttachmentIds();
    return this.attachments()
      .filter(a => sel.has(a.id))
      .reduce((acc, a) => acc + (a.fileSizeBytes || 0), 0);
  });

  hasActiveAttachmentFilters(): boolean {
    const f = this.filterForm.getRawValue();
    const h = this.attachmentHeaderForm.getRawValue();
    return (
      f.academicScope !== 'All' ||
      !!f.date ||
      f.messageType !== 'All' ||
      !!f.search.trim() ||
      !!h.fileFilter.trim() ||
      !!h.classFilter.trim() ||
      !!h.senderFilter.trim()
    );
  }

  clearFilters(): void {
    this.filterForm.reset({ academicScope: 'All', date: '', status: 'All', messageType: 'All', search: '' }, { emitEvent: false });
    this.attachmentHeaderForm.reset({ fileFilter: '', classFilter: '', senderFilter: '' }, { emitEvent: false });
    if (this.viewMode() === 'files') {
      this.attachmentPage.set(1);
      this.loadAttachments();
    }
  }

  switchViewMode(mode: 'schedule' | 'files'): void {
    this.viewMode.set(mode);
    if (mode === 'files') {
      this.attachmentPage.set(1);
      this.loadAttachments();
    }
  }

  onAttachmentSort(sort: Sort): void {
    if (!sort.direction) {
      this.attachmentSortBy.set('sentAtUtc');
      this.attachmentSortDesc.set(true);
    } else {
      this.attachmentSortBy.set(sort.active || 'sentAtUtc');
      this.attachmentSortDesc.set(sort.direction === 'desc');
    }
    this.attachmentPage.set(1);
    this.loadAttachments();
  }

  onAttachmentPage(event: PageEvent): void {
    this.attachmentPage.set(event.pageIndex + 1);
    this.attachmentPageSize.set(event.pageSize);
    this.loadAttachments();
  }

  loadAttachments(): void {
    this.loading.set(true);
    const f = this.filterForm.getRawValue();
    const h = this.attachmentHeaderForm.getRawValue();
    this.onlineService.getAttachments({
      academicScope: f.academicScope,
      messageType: f.messageType,
      date: f.date || null,
      branchId: this.authService.selectedBranchId(),
      search: f.search || null,
      fileFilter: h.fileFilter || null,
      classFilter: h.classFilter || null,
      senderFilter: h.senderFilter || null,
      sortBy: this.attachmentSortBy(),
      sortDescending: this.attachmentSortDesc(),
      pageNumber: this.attachmentPage(),
      pageSize: this.attachmentPageSize()
    }).subscribe({
      next: res => {
        this.attachments.set(res?.items || []);
        this.attachmentsTotalCount.set(res?.totalCount || 0);
        this.attachmentsTotalBytes.set(res?.totalBytes || 0);
        this.selectedAttachmentIds.set(new Set());
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.confirmDialog.alert('Error', err?.error?.message || 'Unable to load shared class files.', 'danger');
      }
    });
  }

  getAttachmentFullUrl(url?: string | null): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${environment.apiBaseUrl}${url.startsWith('/') ? url : '/' + url}`;
  }

  formatFileSize(bytes?: number | null): string {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  isAttachmentSelected(id: string): boolean {
    return this.selectedAttachmentIds().has(id);
  }

  isAllAttachmentsSelected(): boolean {
    const visible = this.attachments();
    return visible.length > 0 && visible.every(a => this.selectedAttachmentIds().has(a.id));
  }

  isSomeAttachmentsSelected(): boolean {
    const visible = this.attachments();
    const count = visible.filter(a => this.selectedAttachmentIds().has(a.id)).length;
    return count > 0 && count < visible.length;
  }

  toggleAttachmentSelection(id: string, checked: boolean): void {
    this.selectedAttachmentIds.update(curr => {
      const next = new Set(curr);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  toggleAllAttachments(checked: boolean): void {
    const visibleIds = this.attachments().map(a => a.id);
    this.selectedAttachmentIds.update(curr => {
      const next = new Set(curr);
      for (const id of visibleIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  clearAttachmentSelection(): void {
    this.selectedAttachmentIds.set(new Set());
  }

  deleteSingleAttachment(item: OnlineClassAttachmentItemDto): void {
    if (!this.canDeleteClass) return;
    this.confirmDialog.confirm(
      'Delete Shared File?',
      `Delete "${item.attachmentFileName}" (${this.formatFileSize(item.fileSizeBytes)}) permanently from Database & Server?`,
      'warning'
    ).subscribe(ok => {
      if (!ok) return;
      this.onlineService.deleteAttachment(item.id).subscribe({
        next: res => {
          this.confirmDialog.alert('Deleted', `${res.message} Freed ${this.formatFileSize(res.freedBytes)}.`, 'success');
          this.loadAttachments();
          this.loadAll();
        },
        error: err => this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Permission denied or error deleting file.', 'danger')
      });
    });
  }

  bulkDeleteSelectedAttachments(): void {
    if (!this.canDeleteClass) return;
    const ids = Array.from(this.selectedAttachmentIds());
    if (ids.length === 0) return;
    const totalLabel = this.formatFileSize(this.selectedAttachmentBytes());
    this.confirmDialog.confirm(
      'Bulk Delete Shared Files?',
      `Permanently delete ${ids.length} selected file(s) (~${totalLabel}) from SQL Database & Server storage? This cannot be undone.`,
      'warning'
    ).subscribe(ok => {
      if (!ok) return;
      this.saving.set(true);
      this.onlineService.bulkDeleteAttachments(ids).subscribe({
        next: res => {
          this.saving.set(false);
          this.selectedAttachmentIds.set(new Set());
          this.confirmDialog.alert('Cleanup Complete', `${res.message} Freed ${this.formatFileSize(res.freedBytes)}.`, 'success');
          this.loadAttachments();
          this.loadAll();
        },
        error: err => {
          this.saving.set(false);
          this.confirmDialog.alert('Bulk Delete Failed', err?.error?.message || 'Unable to delete selected attachments.', 'danger');
        }
      });
    });
  }

  openNotesModal(session: OnlineClassSessionDto): void {
    this.notesSession.set(session);
    this.onlineService.getSessionMessages(session.id).subscribe({
      next: msgs => {
        this.notesMessages.set(msgs || []);
        if (this.notesDialogTpl) {
          this.notesDialogRef = this.dialog.open(this.notesDialogTpl, {
            width: '780px',
            maxWidth: '95vw',
            maxHeight: '92vh'
          });
        }
      },
      error: err => this.confirmDialog.alert('Error', err?.error?.message || 'Unable to load class notes & chat.', 'danger')
    });
  }

  closeNotesModal(): void {
    this.notesDialogRef?.close();
    this.notesDialogRef = undefined;
    this.notesSession.set(null);
    this.notesMessages.set([]);
  }

  deleteNoteMessageAttachment(msg: OnlineRoomChatMsg): void {
    if (!this.canDeleteClass) return;
    this.confirmDialog.confirm(
      'Delete Attachment?',
      `Permanently remove "${msg.attachmentFileName || 'this file'}" from DB & Server?`,
      'warning'
    ).subscribe(ok => {
      if (!ok) return;
      this.onlineService.deleteAttachment(msg.id).subscribe({
        next: res => {
          this.notesMessages.update(list => list.filter(x => x.id !== msg.id));
          this.confirmDialog.alert('Deleted', `${res.message} Freed ${this.formatFileSize(res.freedBytes)}.`, 'success');
          this.loadAll();
          if (this.viewMode() === 'files') {
            this.loadAttachments();
          }
        },
        error: err => this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Unable to delete attachment.', 'danger')
      });
    });
  }

  filteredModalClasses(): SchoolClassDto[] {
    const scope = this.createForm.controls.academicScope.value;
    return this.classes().filter(c => !c.academicScope || c.academicScope === 'Both' || c.academicScope === scope);
  }

  filteredModalSections(): SchoolSectionDto[] {
    const cid = this.createForm.controls.classId.value;
    if (!cid) return [];
    const cls = this.classes().find(c => c.id === cid);
    return cls?.sections || [];
  }

  filteredModalBatches(): BatchDto[] {
    const cid = this.createForm.controls.classId.value;
    if (!cid) return this.batches();
    return this.batches().filter(b => b.classId === cid);
  }

  openScheduleModal(): void {
    this.createForm.reset({
      academicScope: this.defaultScope(),
      title: '',
      subjectName: this.subjects()[0]?.name || '',
      topic: '',
      classId: '',
      sectionId: '',
      batchId: '',
      scheduledDate: this.computeIstTodayStr(),
      startTime: '09:00',
      endTime: '09:45',
      providerType: 'BuiltInVideoRoom',
      meetingUrl: '',
      startImmediately: true,
      autoMarkAttendance: true,
      allowStudentChat: true,
      allowStudentMic: false
    });
    if (this.createDialogTpl) {
      this.createDialogRef = this.dialog.open(this.createDialogTpl, {
        width: '740px',
        maxWidth: '95vw',
        maxHeight: '92vh'
      });
    }
  }

  closeCreateModal(): void {
    this.createDialogRef?.close();
    this.createDialogRef = undefined;
  }

  submitCreateSession(): void {
    if (this.saving() || this.createForm.invalid) return;
    const v = this.createForm.getRawValue();
    if (v.providerType === 'ExternalLink' && !v.meetingUrl.trim()) {
      this.confirmDialog.alert('Missing Link', 'Please enter a valid Google Meet / Zoom / Stream URL.', 'warning');
      return;
    }

    this.saving.set(true);
    this.onlineService.createSession({
      title: v.title,
      subjectName: v.subjectName,
      topic: v.topic || null,
      academicScope: v.academicScope,
      classId: v.classId || null,
      sectionId: v.sectionId || null,
      batchId: v.batchId || null,
      teacherId: null,
      scheduledDate: v.scheduledDate,
      startTime: v.startTime,
      endTime: v.endTime,
      providerType: v.providerType,
      meetingUrl: v.meetingUrl || null,
      allowStudentMic: v.allowStudentMic,
      allowStudentCamera: false,
      allowStudentChat: v.allowStudentChat,
      autoMarkAttendance: v.autoMarkAttendance,
      startImmediately: v.startImmediately
    }).subscribe({
      next: created => {
        this.saving.set(false);
        this.closeCreateModal();
        this.loadAll();
        if (created.status === 'Live') {
          this.joinClassroom(created);
        } else {
          this.confirmDialog.alert('Class Scheduled', `"${created.title}" has been scheduled.`, 'success');
        }
      },
      error: err => {
        this.saving.set(false);
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Unable to create online class.', 'danger');
      }
    });
  }

  goLiveFromSlot(slot: OnlineClassTimetableSlotDto): void {
    if (this.startingSlotId()) return;
    this.startingSlotId.set(slot.assignmentId);
    this.onlineService.goLiveFromSlot({
      assignmentId: slot.assignmentId,
      scheduledDate: this.computeIstTodayStr()
    }).subscribe({
      next: created => {
        this.startingSlotId.set('');
        this.loadAll();
        this.joinClassroom(created);
      },
      error: err => {
        this.startingSlotId.set('');
        this.confirmDialog.alert('Unable to Start', err?.error?.message || 'Could not start live class from slot.', 'danger');
      }
    });
  }

  enterExistingSession(sessionId: string): void {
    const found = this.sessions().find(s => s.id === sessionId);
    if (found) this.joinClassroom(found);
  }

  startAndJoin(session: OnlineClassSessionDto): void {
    this.onlineService.startSession(session.id).subscribe({
      next: started => {
        this.loadAll();
        this.joinClassroom(started);
      },
      error: err => {
        this.confirmDialog.alert('Start Failed', err?.error?.message || 'Unable to start class.', 'danger');
      }
    });
  }

  joinClassroom(session: OnlineClassSessionDto): void {
    if (session.providerType === 'ExternalLink' && session.meetingUrl) {
      this.onlineService.joinSession(session.id).subscribe({ error: () => {} });
      window.open(session.meetingUrl, '_blank', 'noopener');
      return;
    }
    const ref = this.dialog.open(OnlineVideoRoomComponent, {
      panelClass: 'video-room-dialog-panel',
      width: '94vw',
      maxWidth: '100vw',
      height: '90vh',
      maxHeight: '100vh',
      disableClose: true,
      data: { session }
    });
    ref.afterClosed().subscribe((evt: { ended: boolean } | undefined) => {
      this.loadAll();
      if (evt?.ended) {
        this.confirmDialog.alert('Class Completed', 'Live class ended and attendance durations saved.', 'success');
      }
    });
  }

  openEndModal(session: OnlineClassSessionDto): void {
    this.endForm.reset({ recordingUrl: session.recordingUrl || '' });
    this.endingSession.set(session);
    if (this.endDialogTpl) {
      this.endDialogRef = this.dialog.open(this.endDialogTpl, {
        width: '520px',
        maxWidth: '95vw'
      });
    }
  }

  closeEndModal(): void {
    this.endDialogRef?.close();
    this.endDialogRef = undefined;
    this.endingSession.set(null);
  }

  confirmEndSession(): void {
    const target = this.endingSession();
    if (!target || this.saving()) return;
    this.saving.set(true);
    this.onlineService.endSession(target.id, this.endForm.controls.recordingUrl.value.trim() || null).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeEndModal();
        this.loadAll();
        this.confirmDialog.alert('Class Ended', `"${target.title}" marked Completed.`, 'success');
      },
      error: err => {
        this.saving.set(false);
        this.confirmDialog.alert('Failed', err?.error?.message || 'Could not end session.', 'danger');
      }
    });
  }

  openAttendanceReport(session: OnlineClassSessionDto): void {
    this.onlineService.getAttendanceReport(session.id).subscribe({
      next: rep => {
        this.attendanceReport.set(rep);
        if (this.reportDialogTpl) {
          this.reportDialogRef = this.dialog.open(this.reportDialogTpl, {
            width: '900px',
            maxWidth: '95vw',
            maxHeight: '92vh'
          });
        }
      },
      error: err => this.confirmDialog.alert('Error', err?.error?.message || 'Could not load report.', 'danger')
    });
  }

  closeReportModal(): void {
    this.reportDialogRef?.close();
    this.reportDialogRef = undefined;
    this.attendanceReport.set(null);
  }

  deleteSession(session: OnlineClassSessionDto): void {
    this.confirmDialog.confirm('Delete Scheduled Class?', `Delete "${session.title}"?`, 'warning').subscribe(ok => {
      if (!ok) return;
      this.onlineService.deleteSession(session.id).subscribe({
        next: () => this.loadAll(),
        error: err => this.confirmDialog.alert('Delete Failed', err?.error?.message || 'Unable to delete class.', 'danger')
      });
    });
  }
}
