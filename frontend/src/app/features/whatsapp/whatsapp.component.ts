import { Component, OnInit, OnDestroy, ViewChild, ChangeDetectionStrategy, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSortModule, MatSort, Sort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatTabsModule } from '@angular/material/tabs';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { CoachingService } from '../../core/services/coaching.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { LocalDatetimePipe } from '../../shared/pipes/local-datetime.pipe';
import { environment } from '../../../environments/environment';

interface ClassBreakdownItem {
  classId: string | null;
  className: string;
  messageCount: number;
  uniqueStudents: number;
}

interface ClassOption {
  id: string;
  name: string;
}

@Component({
  selector: 'app-whatsapp',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatChipsModule,
    MatTooltipModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatTabsModule,
    MatSlideToggleModule,
    IstDatetimeDirective,
    LocalDatetimePipe
  ],
  template: `
    <div class="page-container">
      <!-- Page Header -->
      <div class="header-actions">
        <div class="header-title-block">
          <div class="header-icon-box">
            <mat-icon>mark_chat_read</mat-icon>
          </div>
          <div>
            <h2>WhatsApp Parent Notification Audit Logs</h2>
            <p>Track IST delivery timestamps, class-wise reminder coverage, and exact message contents sent to parents.</p>
          </div>
        </div>
        <div class="header-right-actions">
          <button mat-stroked-button color="accent" type="button" (click)="activateLiveWebhook()" [disabled]="loading" matTooltip="Subscribe this institute's WABA to Meta real-time Delivered / Read / Not on WhatsApp callbacks">
            <mat-icon>sensors</mat-icon>
            Sync Live Webhook
          </button>
          <button mat-stroked-button color="primary" type="button" (click)="loadLogs()" [disabled]="loading">
            <mat-icon>refresh</mat-icon>
            Refresh
          </button>
        </div>
      </div>

      <!-- Live KPI Summary Deck -->
      <div class="kpi-grid">
        <mat-card class="kpi-card kpi-total mat-elevation-z1">
          <div class="kpi-icon-wrap total">
            <mat-icon>forum</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Messages Matched</span>
            <strong class="kpi-value">{{ totalCount | number }}</strong>
            <span class="kpi-sub">{{ activeDateLabel }}</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card kpi-delivered mat-elevation-z1">
          <div class="kpi-icon-wrap delivered">
            <mat-icon>done_all</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Delivered</span>
            <strong class="kpi-value">{{ deliveredCount | number }}</strong>
            <span class="kpi-sub">{{ deliveryRate }}% success rate</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card kpi-families mat-elevation-z1">
          <div class="kpi-icon-wrap families">
            <mat-icon>diversity_3</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Unique Parents Reached</span>
            <strong class="kpi-value">{{ uniqueRecipientsCount | number }}</strong>
            <span class="kpi-sub">Distinct WhatsApp numbers</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card kpi-classes mat-elevation-z1">
          <div class="kpi-icon-wrap" [class.failed]="failedCount > 0" [class.classes]="failedCount === 0">
            <mat-icon>{{ failedCount > 0 ? 'error_outline' : 'school' }}</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">{{ failedCount > 0 ? 'Failed / Retry' : 'Classes Covered' }}</span>
            <strong class="kpi-value">{{ (failedCount > 0 ? failedCount : classBreakdown.length) | number }}</strong>
            <span class="kpi-sub">{{ failedCount > 0 ? (classBreakdown.length + ' classes active') : 'Active classes in filter' }}</span>
          </div>
        </mat-card>
      </div>

      <!-- Main Smart Tabbed Console -->
      <mat-card class="table-card mat-elevation-z2">
        @if (loading) {
          <mat-progress-bar mode="indeterminate" class="grid-loader"></mat-progress-bar>
        }

        <mat-tab-group [selectedIndex]="activeTabIndex" (selectedIndexChange)="onTabChange($event)" class="wa-tabs">
          <!-- TAB 1: ALL DISPATCH LOGS -->
          <mat-tab>
            <ng-template mat-tab-label>
              <mat-icon class="tab-icon">forum</mat-icon>
              <span>Dispatch Audit Logs</span>
              <span class="tab-pill">{{ totalCount }}</span>
            </ng-template>

        <!-- Quick IST Date Presets + Active Filter Indicator -->
        <div class="preset-bar">
          <div class="preset-group">
            <span class="preset-label">
              <mat-icon>date_range</mat-icon>
              Quick Period (IST):
            </span>
            <button
              type="button"
              mat-stroked-button
              class="preset-btn"
              [class.active]="activeDatePreset === 'today'"
              (click)="applyDatePreset('today')">
              Today
            </button>
            <button
              type="button"
              mat-stroked-button
              class="preset-btn"
              [class.active]="activeDatePreset === 'yesterday'"
              (click)="applyDatePreset('yesterday')">
              Yesterday
            </button>
            <button
              type="button"
              mat-stroked-button
              class="preset-btn"
              [class.active]="activeDatePreset === 'last7'"
              (click)="applyDatePreset('last7')">
              Last 7 Days
            </button>
            <button
              type="button"
              mat-stroked-button
              class="preset-btn"
              [class.active]="activeDatePreset === 'thisMonth'"
              (click)="applyDatePreset('thisMonth')">
              This Month
            </button>
            <button
              type="button"
              mat-stroked-button
              class="preset-btn"
              [class.active]="activeDatePreset === 'all'"
              (click)="applyDatePreset('all')">
              All Time
            </button>
          </div>

          @if (hasActiveFilters) {
            <button mat-button color="warn" type="button" class="reset-btn" (click)="resetAllFilters()">
              <mat-icon>filter_alt_off</mat-icon>
              Reset Filters
            </button>
          }
        </div>

        <!-- Reactive Material Filter Deck -->
        <form [formGroup]="filterForm" class="filter-toolbar" (ngSubmit)="onSearch()">
          <mat-form-field appearance="outline" class="filter-item search-field" subscriptSizing="dynamic">
            <mat-label>Search Student, Phone or Message...</mat-label>
            <input
              matInput
              formControlName="searchTerm"
              placeholder="Name, phone, invoice #...">
            <mat-icon matSuffix>search</mat-icon>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-item class-filter" subscriptSizing="dynamic">
            <mat-label>Academic Class</mat-label>
            <mat-select formControlName="classId">
              <mat-option value="">All Classes</mat-option>
              @for (cls of availableClasses; track cls.id) {
                <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-item type-filter" subscriptSizing="dynamic">
            <mat-label>Message Type</mat-label>
            <mat-select formControlName="messageType">
              <mat-option value="">All Message Types</mat-option>
              <mat-option value="FeeReminder">Fee Due Reminder</mat-option>
              <mat-option value="FeeReceipt">Fee Payment Receipt</mat-option>
              <mat-option value="Announcement">Absentee / Notice</mat-option>
              <mat-option value="TestMarks">Test Marks Report</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-item status-filter" subscriptSizing="dynamic">
            <mat-label>Delivery Status</mat-label>
            <mat-select formControlName="status">
              <mat-option value="">All Statuses</mat-option>
              <mat-option value="Delivered">Delivered</mat-option>
              <mat-option value="Read">Read (Blue Tick ✓✓)</mat-option>
              <mat-option value="Failed">Failed / Not on WhatsApp</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-item date-field" subscriptSizing="dynamic">
            <mat-label>From Date (IST)</mat-label>
            <input matInput [matDatepicker]="fromPicker" formControlName="fromDate" (dateChange)="onCustomDateChange()">
            <mat-datepicker-toggle matIconSuffix [for]="fromPicker"></mat-datepicker-toggle>
            <mat-datepicker #fromPicker></mat-datepicker>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-item date-field" subscriptSizing="dynamic">
            <mat-label>To Date (IST)</mat-label>
            <input matInput [matDatepicker]="toPicker" formControlName="toDate" (dateChange)="onCustomDateChange()">
            <mat-datepicker-toggle matIconSuffix [for]="toPicker"></mat-datepicker-toggle>
            <mat-datepicker #toPicker></mat-datepicker>
          </mat-form-field>
        </form>

        <!-- Interactive Class-Wise Distribution Strip -->
        @if (classBreakdown.length > 0) {
          <div class="class-breakdown-strip">
            <div class="breakdown-header">
              <mat-icon>insights</mat-icon>
              <span>Class-Wise Dispatch Count (Click to filter):</span>
            </div>
            <div class="breakdown-chips">
              <button
                type="button"
                class="class-count-chip"
                [class.selected]="!filterForm.get('classId')?.value"
                (click)="selectClassChip('')">
                <span>All Classes</span>
                <span class="chip-count">{{ totalAllClassesCount }}</span>
              </button>
              @for (item of classBreakdown; track item.className) {
                <button
                  type="button"
                  class="class-count-chip"
                  [class.selected]="item.classId && filterForm.get('classId')?.value === item.classId"
                  (click)="selectClassChip(item.classId || '')"
                  [matTooltip]="item.uniqueStudents + ' unique student(s) in ' + item.className">
                  <span>{{ item.className }}</span>
                  <span class="chip-count">{{ item.messageCount }}</span>
                </button>
              }
            </div>
          </div>
        }

        <mat-card-content class="table-container">
          <div class="table-responsive">
            <table mat-table [dataSource]="logs" matSort (matSortChange)="onSortChange($event)" class="full-width">

              <!-- Time Dispatched (Formatted in IST +05:30) -->
              <ng-container matColumnDef="sentAt">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="sentAt">Time Dispatched (IST)</th>
                <td mat-cell *matCellDef="let log" class="time-cell">
                  <div class="ist-time-text" [matTooltip]="(log.sentAt | localDatetime:'datetime') + ' IST'">
                    <span class="dispatch-date" [appIstDatetime]="log.sentAt" format="date"></span>
                    <span class="dispatch-time">
                      <mat-icon class="clock-icon">schedule</mat-icon>
                      <span [appIstDatetime]="log.sentAt" format="time"></span>
                      <span class="ist-tag">IST</span>
                    </span>
                  </div>
                </td>
              </ng-container>

              <!-- Student + Class Badge + Parent Phone + Message Type -->
              <ng-container matColumnDef="studentName">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName">Student &amp; Class</th>
                <td mat-cell *matCellDef="let log" class="student-cell">
                  <div class="student-stack">
                    <div class="student-title-row">
                      <strong class="student-name">{{ log.studentName }}</strong>
                      @if (log.className) {
                        <span class="class-badge">
                          <mat-icon class="cls-icon">school</mat-icon>
                          {{ log.className }}
                        </span>
                      }
                      @if (getSiblingCount(log.studentName) > 1) {
                        <span class="sibling-badge" matTooltip="Combined Family / Sibling Notification">
                          <mat-icon class="sib-icon">family_restroom</mat-icon>
                          Siblings ({{ getSiblingCount(log.studentName) }})
                        </span>
                      }
                    </div>
                    @if (log.parentName) {
                      <div class="parent-name-row">
                        <mat-icon class="parent-icon">person</mat-icon>
                        <span>{{ log.parentName }}</span>
                      </div>
                    }
                    <div class="student-meta-hints">
                      @if (log.recipientPhone) {
                        <span class="wa-phone-hint" matTooltip="Parent WhatsApp Number">
                          <mat-icon class="wa-icon">chat</mat-icon>
                          <span>{{ log.recipientPhone }}</span>
                        </span>
                      }
                      <span [class]="getBadgeClass(log.messageType)">
                        {{ formatMessageType(log.messageType) }}
                      </span>
                    </div>
                  </div>
                </td>
              </ng-container>

              <!-- Message Content -->
              <ng-container matColumnDef="content">
                <th mat-header-cell *matHeaderCellDef>Message Content</th>
                <td mat-cell *matCellDef="let log" class="content-cell">
                  <div class="msg-content">{{ log.hasVoiceAttachment ? getCleanMessageBody(log.content) : log.content }}</div>
                  @if (log.hasVoiceAttachment) {
                    <div class="voice-attachment-box">
                      <div class="voice-att-header">
                        <div class="voice-att-meta">
                          <mat-icon class="voice-att-icon">record_voice_over</mat-icon>
                          <span class="voice-att-title">AI Voice Note</span>
                          @if (log.voiceGender) {
                            <span class="voice-pill-tag">{{ log.voiceGender }}</span>
                          }
                          @if (log.voiceSizeLabel) {
                            <span class="voice-size-tag">{{ log.voiceSizeLabel }}</span>
                          }
                        </div>
                        @if (log.voiceAudioUrl || log.voicePlayerUrl) {
                          <div class="voice-att-actions">
                            @if (log.voiceAudioUrl) {
                              <button
                                type="button"
                                mat-stroked-button
                                class="voice-btn play-btn"
                                (click)="toggleVoicePlayer(log.id)">
                                <mat-icon>{{ activeVoiceLogId === log.id ? 'stop_circle' : 'play_circle' }}</mat-icon>
                                <span>{{ activeVoiceLogId === log.id ? 'Hide Player' : 'Play Voice' }}</span>
                              </button>
                            }
                            @if (log.voicePlayerUrl) {
                              <a
                                [href]="resolveVoiceUrl(log.voicePlayerUrl)"
                                target="_blank"
                                rel="noopener"
                                class="voice-link-btn"
                                matTooltip="Open Parent AI Voice Player Page">
                                <mat-icon>open_in_new</mat-icon>
                                <span>Open Link</span>
                              </a>
                            }
                            @if (log.voiceAudioUrl) {
                              <a
                                [href]="resolveVoiceUrl(log.voiceAudioUrl)"
                                download="fee_reminder_voice.mp3"
                                class="voice-link-btn download-mp3"
                                matTooltip="Download MP3 Voice Note">
                                <mat-icon>download</mat-icon>
                                <span>MP3</span>
                              </a>
                            }
                          </div>
                        } @else {
                          <span class="voice-archived-hint">Student record unmatched for live stream</span>
                        }
                      </div>
                      @if (activeVoiceLogId === log.id && log.voiceAudioUrl) {
                        <div class="voice-player-wrap">
                          <audio controls autoplay preload="none" [src]="resolveVoiceUrl(log.voiceAudioUrl)" class="inline-voice-audio"></audio>
                        </div>
                      }
                    </div>
                  }
                </td>
              </ng-container>

              <!-- Status -->
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="status">Status</th>
                <td mat-cell *matCellDef="let log" class="status-cell">
                  <div class="status-stack">
                    <span
                      class="status-badge"
                      [class.failed]="isFailedStatus(log.status, log.deliveryState)"
                      [class.read]="isReadStatus(log.deliveryState)"
                      [class.delivered]="!isFailedStatus(log.status, log.deliveryState) && !isReadStatus(log.deliveryState)">
                      <mat-icon class="check-icon">{{ isFailedStatus(log.status, log.deliveryState) ? 'error_outline' : 'done_all' }}</mat-icon>
                      {{ log.status }}
                    </span>
                    @if (log.failureReason) {
                      <span class="failure-reason-pill" [matTooltip]="log.failureReason">
                        <mat-icon>phonelink_erase</mat-icon>
                        {{ log.failureReason }}
                      </span>
                    }
                  </div>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>

              <tr class="mat-row" *matNoDataRow>
                <td class="mat-cell empty-cell" [attr.colspan]="displayedColumns.length">
                  @if (!loading) {
                    <div class="empty-state">
                      <mat-icon class="empty-icon">chat_bubble_outline</mat-icon>
                      <p>No WhatsApp dispatch logs found matching your selected date, class, or filter criteria.</p>
                      @if (hasActiveFilters) {
                        <button mat-stroked-button color="primary" type="button" (click)="resetAllFilters()">
                          Show All Logs
                        </button>
                      }
                    </div>
                  }
                </td>
              </tr>
            </table>
          </div>
        </mat-card-content>

        <mat-paginator
          [length]="totalCount"
          [pageSize]="pageSize"
          [pageSizeOptions]="[10, 20, 50, 100]"
          [pageIndex]="pageIndex"
          (page)="onPageChange($event)"
          showFirstLastButtons>
        </mat-paginator>
          </mat-tab>

          <!-- TAB 2: UNDELIVERED & MOBILE NUMBER ISSUES -->
          <mat-tab>
            <ng-template mat-tab-label>
              <mat-icon class="tab-icon warn-icon">phonelink_erase</mat-icon>
              <span>Mobile Issues &amp; Undelivered</span>
              @if (mobileIssuesTotal > 0 || failedCount > 0) {
                <span class="tab-pill warn-pill">{{ mobileIssuesTotal + failedCount }}</span>
              }
            </ng-template>

            <div class="issues-toolbar">
              <div class="issues-summary-pills">
                <span class="issue-chip missing">
                  <mat-icon>phone_disabled</mat-icon>
                  Missing Number: <strong>{{ missingNumberCount }}</strong>
                </span>
                <span class="issue-chip invalid">
                  <mat-icon>dialpad</mat-icon>
                  Invalid Number: <strong>{{ invalidNumberCount }}</strong>
                </span>
                <span class="issue-chip dues">
                  <mat-icon>currency_rupee</mat-icon>
                  With Pending Dues: <strong>{{ issuesWithDuesCount }}</strong>
                </span>
                @if (failedCount > 0) {
                  <button mat-stroked-button color="warn" type="button" class="view-failed-btn" (click)="jumpToFailedLogs()">
                    <mat-icon>error_outline</mat-icon>
                    View {{ failedCount }} Failed / Not on WhatsApp Logs
                  </button>
                }
              </div>

              <div class="issues-controls">
                <mat-slide-toggle [checked]="onlyIssuesWithDues" (change)="toggleOnlyIssuesWithDues($event.checked)" color="primary">
                  Only students with Pending Dues
                </mat-slide-toggle>
              </div>
            </div>

            @if (failedDispatches.length > 0) {
              <div class="failed-section-header">
                <mat-icon>phonelink_erase</mat-icon>
                <span>Undelivered / Not on WhatsApp Messages ({{ failedDispatches.length }})</span>
              </div>
              <div class="table-responsive failed-table-wrap">
                <table mat-table [dataSource]="failedDispatches" class="full-width">
                  <ng-container matColumnDef="fTime">
                    <th mat-header-cell *matHeaderCellDef>Time (IST)</th>
                    <td mat-cell *matCellDef="let f" class="time-cell">
                      <div class="ist-time-text">
                        <span class="dispatch-date" [appIstDatetime]="f.sentAt" format="date"></span>
                        <span class="dispatch-time"><span [appIstDatetime]="f.sentAt" format="time"></span> <span class="ist-tag">IST</span></span>
                      </div>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="fStudent">
                    <th mat-header-cell *matHeaderCellDef>Student &amp; Parent</th>
                    <td mat-cell *matCellDef="let f" class="student-cell">
                      <div class="student-stack">
                        <div class="student-title-row">
                          <strong class="student-name">{{ f.studentName }}</strong>
                          @if (f.className) {
                            <span class="class-badge"><mat-icon class="cls-icon">school</mat-icon>{{ f.className }}</span>
                          }
                          @if (getSiblingCount(f.studentName) > 1) {
                            <span class="sibling-badge" matTooltip="Combined Family / Sibling Notification">
                              <mat-icon class="sib-icon">family_restroom</mat-icon>
                              Siblings ({{ getSiblingCount(f.studentName) }})
                            </span>
                          }
                        </div>
                        @if (f.parentName) {
                          <div class="parent-name-row"><mat-icon class="parent-icon">person</mat-icon><span>{{ f.parentName }}</span></div>
                        }
                      </div>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="fPhone">
                    <th mat-header-cell *matHeaderCellDef>Mobile</th>
                    <td mat-cell *matCellDef="let f" class="status-cell">
                      <span class="bad-phone-tag">{{ f.recipientPhone }}</span>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="fReason">
                    <th mat-header-cell *matHeaderCellDef>Failure Reason (Meta)</th>
                    <td mat-cell *matCellDef="let f">
                      <span class="failure-reason-pill">
                        <mat-icon>error_outline</mat-icon>
                        {{ f.failureReason || f.status }}
                      </span>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="fAction">
                    <th mat-header-cell *matHeaderCellDef>Action</th>
                    <td mat-cell *matCellDef="let f" class="status-cell">
                      <button mat-stroked-button color="primary" type="button" (click)="openStudentDirectory(f.studentName)">
                        <mat-icon>edit</mat-icon>
                        Update Mobile
                      </button>
                    </td>
                  </ng-container>
                  <tr mat-header-row *matHeaderRowDef="failedDispatchColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: failedDispatchColumns;"></tr>
                </table>
              </div>
            }

            <div class="table-responsive">
              <table mat-table [dataSource]="mobileIssues" class="full-width">
                <ng-container matColumnDef="student">
                  <th mat-header-cell *matHeaderCellDef>Student &amp; Class</th>
                  <td mat-cell *matCellDef="let row" class="student-cell">
                    <div class="student-stack">
                      <div class="student-title-row">
                        <strong class="student-name">{{ row.studentName }}</strong>
                        <span class="class-badge">
                          <mat-icon class="cls-icon">school</mat-icon>
                          {{ row.className }}
                        </span>
                      </div>
                      <span class="issue-sub-meta">
                        Parent: {{ row.parentName || 'Not Recorded' }}
                        @if (row.admissionNumber) { • Adm #{{ row.admissionNumber }} }
                      </span>
                    </div>
                  </td>
                </ng-container>

                <ng-container matColumnDef="phone">
                  <th mat-header-cell *matHeaderCellDef>Saved Mobile</th>
                  <td mat-cell *matCellDef="let row" class="status-cell">
                    @if (row.parentWhatsAppPhone) {
                      <span class="bad-phone-tag">{{ row.parentWhatsAppPhone }}</span>
                    } @else {
                      <span class="bad-phone-tag missing">Blank / Not Added</span>
                    }
                  </td>
                </ng-container>

                <ng-container matColumnDef="reason">
                  <th mat-header-cell *matHeaderCellDef>Reason (Why Message Skipped)</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="failure-reason-pill">
                      <mat-icon>warning_amber</mat-icon>
                      <strong>{{ row.issueType }}:</strong> {{ row.issueDetail }}
                    </span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="due">
                  <th mat-header-cell *matHeaderCellDef>Pending Fee Due</th>
                  <td mat-cell *matCellDef="let row" class="status-cell">
                    @if (row.pendingDueAmount > 0) {
                      <strong class="due-amt-red">₹{{ row.pendingDueAmount | number:'1.0-0' }}</strong>
                    } @else {
                      <span class="due-clear">₹0 (Clear)</span>
                    }
                  </td>
                </ng-container>

                <ng-container matColumnDef="action">
                  <th mat-header-cell *matHeaderCellDef>Action</th>
                  <td mat-cell *matCellDef="let row" class="status-cell">
                    <button mat-stroked-button color="primary" type="button" (click)="openStudentDirectory(row.studentName)">
                      <mat-icon>edit</mat-icon>
                      Update Mobile
                    </button>
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="mobileIssueColumns"></tr>
                <tr mat-row *matRowDef="let r; columns: mobileIssueColumns;"></tr>

                <tr class="mat-row" *matNoDataRow>
                  <td class="mat-cell empty-cell" [attr.colspan]="mobileIssueColumns.length">
                    @if (!loading) {
                      <div class="empty-state">
                        <mat-icon class="empty-icon" style="color:#10b981;">verified</mat-icon>
                        <p>All active students in this filter have valid 10-digit WhatsApp numbers!</p>
                      </div>
                    }
                  </td>
                </tr>
              </table>
            </div>
          </mat-tab>
        </mat-tab-group>
      </mat-card>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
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

    .header-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .header-title-block {
      display: flex;
      align-items: center;
      gap: 14px;

      h2 { margin: 0; font-size: 1.45rem; color: #0f172a; font-weight: 700; letter-spacing: -0.01em; }
      p { margin: 3px 0 0 0; color: #64748b; font-size: 0.88rem; }
    }
    .header-right-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .header-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 10px -2px rgba(16, 185, 129, 0.35);
      flex-shrink: 0;

      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }

    /* Live 4-Column Responsive KPI Deck */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }
    .kpi-card {
      border-radius: 12px;
      padding: 16px 18px;
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 14px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      transition: transform 0.15s ease, box-shadow 0.15s ease;

      &:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 16px -4px rgba(15, 23, 42, 0.08);
      }
    }
    .kpi-icon-wrap {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      mat-icon { font-size: 24px; width: 24px; height: 24px; }

      &.total { background: #eff6ff; color: #2563eb; }
      &.delivered { background: #ecfdf5; color: #059669; }
      &.families { background: #f5f3ff; color: #7c3aed; }
      &.classes { background: #fff7ed; color: #ea580c; }
      &.failed { background: #fef2f2; color: #dc2626; }
    }
    .kpi-body {
      display: flex;
      flex-direction: column;
      min-width: 0;

      .kpi-label { font-size: 0.76rem; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
      .kpi-value { font-size: 1.55rem; font-weight: 800; color: #0f172a; line-height: 1.2; margin: 2px 0; }
      .kpi-sub { font-size: 0.74rem; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }

    .table-card {
      border-radius: 12px;
      overflow: hidden;
      position: relative;
      border: 1px solid #e2e8f0;
    }
    .grid-loader {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 3;
    }

    /* Quick IST Date Preset Bar */
    .preset-bar {
      padding: 12px 20px;
      background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }
    .preset-group {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .preset-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.8rem;
      font-weight: 700;
      color: #1e3a8a;
      margin-right: 4px;

      mat-icon { font-size: 17px; width: 17px; height: 17px; color: #2563eb; }
    }
    .preset-btn {
      height: 30px;
      line-height: 28px;
      padding: 0 12px;
      font-size: 0.78rem;
      font-weight: 600;
      border-radius: 999px;
      border-color: #cbd5e1;
      background: #ffffff;
      color: #334155;

      &.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
      }
    }
    .reset-btn {
      height: 32px;
      font-size: 0.8rem;
      font-weight: 600;
    }

    /* Filter Toolbar */
    .filter-toolbar {
      padding: 14px 20px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      border-bottom: 1px solid #f1f5f9;
      background: #ffffff;

      .filter-item { flex: 1 1 170px; }
      .search-field { flex: 2 1 260px; min-width: 220px; }
      .class-filter { flex: 1 1 165px; min-width: 150px; }
      .type-filter { flex: 1 1 180px; min-width: 165px; }
      .status-filter { flex: 0 1 145px; min-width: 135px; }
      .date-field { flex: 0 1 155px; min-width: 145px; }
    }

    /* Interactive Class-Wise Breakdown Strip */
    .class-breakdown-strip {
      padding: 12px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .breakdown-header {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.78rem;
      font-weight: 700;
      color: #475569;

      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #0ea5e9; }
    }
    .breakdown-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .class-count-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #1e293b;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        border-color: #2563eb;
        background: #eff6ff;
        color: #1e40af;
      }

      &.selected {
        background: #1e40af;
        border-color: #1e40af;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(30, 64, 175, 0.25);

        .chip-count {
          background: rgba(255, 255, 255, 0.22);
          color: #ffffff;
        }
      }

      .chip-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 999px;
        background: #e0f2fe;
        color: #0369a1;
        font-size: 0.72rem;
        font-weight: 700;
      }
    }

    .table-container { padding: 0; }
    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    .full-width { width: 100%; }

    .time-cell {
      white-space: nowrap;
      vertical-align: top;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      min-width: 140px;
    }
    .ist-time-text {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      color: #1e293b;
      font-weight: 500;

      .dispatch-date { font-size: 0.84rem; font-weight: 600; color: #0f172a; }
      .dispatch-time {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #475569;
        font-size: 0.74rem;
        line-height: 1.2;
      }
      .ist-tag {
        font-size: 0.64rem;
        font-weight: 700;
        color: #0369a1;
        background: #e0f2fe;
        padding: 1px 5px;
        border-radius: 4px;
        letter-spacing: 0.3px;
      }
      .clock-icon { font-size: 14px; width: 14px; height: 14px; color: #64748b; }
    }

    .student-cell {
      vertical-align: top;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      min-width: 220px;
      max-width: 280px;
    }
    .student-stack { display: flex; flex-direction: column; gap: 6px; }
    .student-title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .student-name { font-size: 0.9rem; color: #0f172a; font-weight: 700; line-height: 1.25; }
    .parent-name-row {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.76rem;
      font-weight: 600;
      color: #475569;

      .parent-icon { font-size: 14px; width: 14px; height: 14px; color: #64748b; }
    }
    .failed-section-header {
      padding: 10px 20px;
      background: #fef2f2;
      border-bottom: 1px solid #fecaca;
      color: #991b1b;
      font-size: 0.82rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 6px;

      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #dc2626; }
    }
    .failed-table-wrap {
      border-bottom: 2px solid #fecaca;
    }
    .class-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-size: 0.7rem;
      font-weight: 700;
      white-space: nowrap;

      .cls-icon { font-size: 12px; width: 12px; height: 12px; }
    }
    .sibling-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      background: #f5f3ff;
      border: 1px solid #ddd6fe;
      color: #6d28d9;
      font-size: 0.7rem;
      font-weight: 700;
      white-space: nowrap;

      .sib-icon { font-size: 13px; width: 13px; height: 13px; color: #7c3aed; }
    }
    .student-meta-hints {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .wa-phone-hint {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.74rem;
      font-weight: 600;
      color: #0f766e;
      background: #f0fdfa;
      border: 1px solid #ccfbf1;
      padding: 2px 7px;
      border-radius: 12px;
      white-space: nowrap;

      .wa-icon { font-size: 13px; width: 13px; height: 13px; color: #128c7e; }
    }
    .type-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 0.71rem;
      font-weight: 600;
      white-space: nowrap;
      line-height: 1.4;

      &.receipt { background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
      &.reminder { background-color: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
      &.marks { background-color: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; }
      &.general { background-color: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
    }

    .content-cell {
      vertical-align: top;
      padding-top: 12px !important;
      padding-bottom: 12px !important;
      min-width: 320px;
    }
    .msg-content {
      max-width: 560px;
      white-space: pre-wrap;
      font-size: 0.84rem;
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 10px 14px;
      border-radius: 8px;
      color: #1e293b;
      line-height: 1.45;
    }
    .voice-attachment-box {
      margin-top: 8px;
      max-width: 560px;
      background: linear-gradient(135deg, #eff6ff 0%, #f0f9ff 100%);
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .voice-att-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .voice-att-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      .voice-att-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
      .voice-att-title { font-size: 0.78rem; font-weight: 700; color: #1e3a8a; }
      .voice-pill-tag {
        font-size: 0.68rem;
        font-weight: 700;
        padding: 1px 7px;
        border-radius: 999px;
        background: #dbeafe;
        color: #1d4ed8;
        border: 1px solid #93c5fd;
      }
      .voice-size-tag {
        font-size: 0.68rem;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 4px;
        background: #ffffff;
        color: #475569;
        border: 1px solid #cbd5e1;
      }
    }
    .voice-att-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .voice-btn.play-btn {
      height: 28px !important;
      line-height: 28px !important;
      padding: 0 10px !important;
      font-size: 0.74rem !important;
      font-weight: 700 !important;
      background: #2563eb !important;
      color: #ffffff !important;
      border-color: #1d4ed8 !important;
      border-radius: 6px !important;
      display: inline-flex !important;
      align-items: center !important;
      gap: 4px !important;
      mat-icon { font-size: 16px; width: 16px; height: 16px; margin: 0; }
    }
    .voice-link-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 28px;
      padding: 0 9px;
      border-radius: 6px;
      font-size: 0.73rem;
      font-weight: 600;
      text-decoration: none;
      color: #1e40af;
      background: #ffffff;
      border: 1px solid #bfdbfe;
      transition: background 0.15s ease;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
      &:hover { background: #dbeafe; }
      &.download-mp3 { color: #0f766e; border-color: #99f6e4; &:hover { background: #ccfbf1; } }
    }
    .voice-archived-hint {
      font-size: 0.72rem;
      color: #64748b;
      font-style: italic;
    }
    .voice-player-wrap {
      padding-top: 4px;
    }
    .inline-voice-audio {
      width: 100%;
      height: 36px;
      border-radius: 8px;
      outline: none;
    }

    .status-cell {
      vertical-align: top;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      white-space: nowrap;
    }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 12px;
      font-size: 0.76rem;
      font-weight: 600;
      white-space: nowrap;

      .check-icon { font-size: 15px; width: 15px; height: 15px; }

      &.delivered {
        background-color: #dcfce7;
        color: #166534;
        .check-icon { color: #16a34a; }
      }
      &.read {
        background-color: #e0f2fe;
        color: #0369a1;
        .check-icon { color: #0284c7; }
      }
      &.failed {
        background-color: #fee2e2;
        color: #991b1b;
        .check-icon { color: #dc2626; }
      }
    }
    .status-stack {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }
    .failure-reason-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 9px;
      border-radius: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 0.74rem;
      max-width: 300px;
      white-space: normal;
      line-height: 1.3;

      mat-icon { font-size: 14px; width: 14px; height: 14px; flex-shrink: 0; }
    }
    .tab-icon { margin-right: 6px; font-size: 18px; width: 18px; height: 18px; }
    .warn-icon { color: #dc2626; }
    .tab-pill {
      margin-left: 8px;
      padding: 1px 8px;
      border-radius: 999px;
      background: #e0f2fe;
      color: #0369a1;
      font-size: 0.72rem;
      font-weight: 700;

      &.warn-pill { background: #fee2e2; color: #b91c1c; }
    }
    .issues-toolbar {
      padding: 14px 20px;
      background: #fffbeb;
      border-bottom: 1px solid #fde68a;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .issues-summary-pills {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .issue-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      color: #334155;

      mat-icon { font-size: 15px; width: 15px; height: 15px; }
      &.missing { border-color: #fecaca; color: #b91c1c; }
      &.invalid { border-color: #fed7aa; color: #c2410c; }
      &.dues { border-color: #bfdbfe; color: #1d4ed8; }
    }
    .view-failed-btn { height: 32px; font-size: 0.78rem; }
    .issue-sub-meta { font-size: 0.75rem; color: #64748b; }
    .bad-phone-tag {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.78rem;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 6px;
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }
    .due-amt-red { color: #dc2626; font-size: 0.9rem; }
    .due-clear { color: #16a34a; font-size: 0.8rem; font-weight: 600; }

    .empty-cell { padding: 48px 16px; text-align: center; }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      color: #64748b;

      .empty-icon { font-size: 46px; width: 46px; height: 46px; color: #94a3b8; }
      p { margin: 0; font-size: 0.9rem; }
    }

    @media (max-width: 1024px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 640px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .kpi-card { padding: 11px; gap: 9px; min-width: 0; align-items: flex-start; }
      .kpi-icon-wrap { width: 34px; height: 34px; flex-shrink: 0; mat-icon { font-size: 18px; width: 18px; height: 18px; } }
      .kpi-body {
        .kpi-label { font-size: 0.65rem; }
        .kpi-value { font-size: 1.18rem; }
        .kpi-sub { font-size: 0.66rem; }
      }
      .preset-bar,
      .filter-toolbar,
      .class-breakdown-strip {
        padding: 12px 14px;
      }
      .filter-toolbar .filter-item,
      .filter-toolbar .search-field,
      .filter-toolbar .class-filter,
      .filter-toolbar .type-filter,
      .filter-toolbar .status-filter,
      .filter-toolbar .date-field {
        flex: 1 1 100%;
        min-width: 0;
        max-width: 100%;
      }
    }
  `]
})
export class WhatsAppLogsComponent implements OnInit, OnDestroy {
  private readonly secureRoute = inject(SecureRouteStateService);
  logs: any[] = [];
  displayedColumns = ['sentAt', 'studentName', 'content', 'status'];
  mobileIssues: any[] = [];
  mobileIssueColumns = ['student', 'phone', 'reason', 'due', 'action'];
  failedDispatches: any[] = [];
  failedDispatchColumns = ['fTime', 'fStudent', 'fPhone', 'fReason', 'fAction'];
  filterForm: FormGroup;

  activeTabIndex = 0;
  onlyIssuesWithDues = false;
  mobileIssuesTotal = 0;
  missingNumberCount = 0;
  invalidNumberCount = 0;
  issuesWithDuesCount = 0;

  loading = false;
  totalCount = 0;
  deliveredCount = 0;
  failedCount = 0;
  uniqueRecipientsCount = 0;
  classBreakdown: ClassBreakdownItem[] = [];
  availableClasses: ClassOption[] = [];

  pageSize = 10;
  pageIndex = 0;
  sortBy = 'sentAt';
  sortDescending = true;

  activeDatePreset: 'all' | 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'custom' = 'last7';
  activeVoiceLogId: string | null = null;

  private subscriptions = new Subscription();
  private suppressFormChanges = false;
  private initialized = false;

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private coachingService: CoachingService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private router: Router,
    private fb: FormBuilder
  ) {
    this.filterForm = this.fb.group({
      searchTerm: [''],
      classId: [''],
      messageType: [''],
      status: [''],
      fromDate: [null],
      toDate: [null]
    });

    // Auto-sync when global branch switcher changes
    effect(() => {
      const _branchId = this.authService.selectedBranchId();
      if (this.initialized) {
        this.pageIndex = 0;
        this.loadLogs();
      }
    });
  }

  get deliveryRate(): number {
    if (this.totalCount <= 0) return 100;
    return Math.round((this.deliveredCount / this.totalCount) * 100);
  }

  get totalAllClassesCount(): number {
    return this.classBreakdown.reduce((sum, x) => sum + x.messageCount, 0);
  }

  get activeDateLabel(): string {
    switch (this.activeDatePreset) {
      case 'today': return 'Today (IST)';
      case 'yesterday': return 'Yesterday (IST)';
      case 'last7': return 'Last 7 Days (IST)';
      case 'thisMonth': return 'This Month (IST)';
      case 'custom': return 'Custom Date Range (IST)';
      default: return 'All Recorded History';
    }
  }

  get hasActiveFilters(): boolean {
    const v = this.filterForm.value;
    return !!(
      (v.searchTerm && v.searchTerm.trim()) ||
      v.classId ||
      v.messageType ||
      v.status ||
      v.fromDate ||
      v.toDate
    );
  }

  ngOnInit(): void {
    this.subscriptions.add(
      this.filterForm.get('searchTerm')!.valueChanges
        .pipe(debounceTime(350), distinctUntilChanged())
        .subscribe(() => {
          if (this.suppressFormChanges) return;
          this.pageIndex = 0;
          this.loadLogs();
        })
    );

    ['classId', 'messageType', 'status'].forEach(ctrl => {
      this.subscriptions.add(
        this.filterForm.get(ctrl)!.valueChanges
          .pipe(distinctUntilChanged())
          .subscribe(() => {
            if (this.suppressFormChanges) return;
            this.pageIndex = 0;
            this.loadLogs();
          })
      );
    });

    this.initialized = true;
    this.applyDatePreset('last7');
  }

  onTabChange(index: number): void {
    this.activeTabIndex = index;
    if (index === 1) {
      this.loadMobileIssues(true);
    }
  }

  toggleOnlyIssuesWithDues(checked: boolean): void {
    this.onlyIssuesWithDues = checked;
    this.loadMobileIssues(true);
  }

  jumpToFailedLogs(): void {
    this.activeTabIndex = 0;
    this.filterForm.patchValue({ status: 'Failed' });
  }

  openStudentDirectory(studentName: string): void {
    this.secureRoute.navigate(['/students'], { search: studentName });
  }

  activateLiveWebhook(): void {
    this.loading = true;
    this.coachingService.subscribeWhatsAppWabaWebhook().subscribe({
      next: (res) => {
        this.loading = false;
        this.confirmDialog.alert(
          'Live Webhook Activated',
          res?.message || 'WABA subscribed successfully! Meta will now send real-time Delivered, Read, and Not on WhatsApp (131026) updates.'
        );
      },
      error: (err) => {
        this.loading = false;
        this.confirmDialog.alert(
          'Webhook Activation Failed',
          err?.error?.message || 'Could not subscribe WABA to Meta Webhook. Please verify WABA ID and Permanent Token in Tenant Settings.'
        );
      }
    });
  }

  loadMobileIssues(showLoader = true): void {
    if (showLoader) this.loading = true;
    const classId = this.filterForm.get('classId')?.value || '';
    const branchId = this.authService.selectedBranchId();

    this.coachingService.getWhatsAppMobileIssues({
      classId,
      branchId: branchId || null,
      onlyWithDues: this.onlyIssuesWithDues
    }).subscribe({
      next: (res) => {
        this.mobileIssues = res.students || [];
        this.failedDispatches = res.failedDispatches || [];
        this.mobileIssuesTotal = res.totalStudentsWithMobileIssues ?? this.mobileIssues.length;
        this.missingNumberCount = res.missingNumberCount ?? 0;
        this.invalidNumberCount = res.invalidNumberCount ?? 0;
        this.issuesWithDuesCount = res.withPendingDuesCount ?? 0;
        if (showLoader) this.loading = false;
      },
      error: (err) => {
        if (showLoader) this.loading = false;
        console.error('Error fetching mobile issues:', err);
      }
    });
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  applyDatePreset(preset: 'all' | 'today' | 'yesterday' | 'last7' | 'thisMonth'): void {
    this.activeDatePreset = preset;
    const nowIst = this.getIstTodayDate();
    let from: Date | null = null;
    let to: Date | null = null;

    if (preset === 'today') {
      from = new Date(nowIst);
      to = new Date(nowIst);
    } else if (preset === 'yesterday') {
      const y = new Date(nowIst);
      y.setDate(y.getDate() - 1);
      from = y;
      to = new Date(y);
    } else if (preset === 'last7') {
      const start = new Date(nowIst);
      start.setDate(start.getDate() - 6);
      from = start;
      to = new Date(nowIst);
    } else if (preset === 'thisMonth') {
      from = new Date(nowIst.getFullYear(), nowIst.getMonth(), 1);
      to = new Date(nowIst);
    }

    this.suppressFormChanges = true;
    this.filterForm.patchValue({ fromDate: from, toDate: to }, { emitEvent: false });
    this.suppressFormChanges = false;
    this.pageIndex = 0;
    this.loadLogs();
  }

  onCustomDateChange(): void {
    const v = this.filterForm.value;
    this.activeDatePreset = (v.fromDate || v.toDate) ? 'custom' : 'all';
    this.pageIndex = 0;
    this.loadLogs();
  }

  selectClassChip(classId: string): void {
    this.filterForm.patchValue({ classId });
  }

  resetAllFilters(): void {
    this.suppressFormChanges = true;
    this.activeDatePreset = 'all';
    this.filterForm.reset({
      searchTerm: '',
      classId: '',
      messageType: '',
      status: '',
      fromDate: null,
      toDate: null
    }, { emitEvent: false });
    this.suppressFormChanges = false;
    this.pageIndex = 0;
    this.loadLogs();
  }

  loadLogs(): void {
    this.loading = true;
    const v = this.filterForm.value;
    const searchTerm = (v.searchTerm || '').trim();
    const messageType = v.messageType || '';
    const branchId = this.authService.selectedBranchId();

    this.coachingService.getWhatsAppLogsPaged(
      this.pageIndex + 1,
      this.pageSize,
      searchTerm,
      messageType,
      this.sortBy,
      this.sortDescending,
      {
        fromDate: this.formatYmd(v.fromDate),
        toDate: this.formatYmd(v.toDate),
        classId: v.classId || '',
        status: v.status || '',
        branchId: branchId || null
      }
    ).subscribe({
      next: (res) => {
        this.logs = res.items || [];
        this.totalCount = res.totalCount ?? 0;
        this.deliveredCount = res.deliveredCount ?? this.totalCount;
        this.failedCount = res.failedCount ?? 0;
        this.uniqueRecipientsCount = res.uniqueRecipientsCount ?? 0;
        this.classBreakdown = res.classBreakdown || [];
        if (Array.isArray(res.availableClasses) && res.availableClasses.length > 0) {
          this.availableClasses = res.availableClasses;
        }
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        console.error('Error fetching paged WhatsApp logs:', err);
      }
    });
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadLogs();
  }

  onSortChange(sort: Sort): void {
    this.sortBy = sort.active || 'sentAt';
    this.sortDescending = sort.direction === 'desc';
    this.pageIndex = 0;
    this.loadLogs();
  }

  onSearch(): void {
    this.pageIndex = 0;
    this.loadLogs();
  }

  isFailedStatus(status?: string, deliveryState?: string): boolean {
    return (deliveryState || '').toLowerCase() === 'failed' || (status || '').toLowerCase().includes('fail');
  }

  isReadStatus(deliveryState?: string): boolean {
    return (deliveryState || '').toLowerCase() === 'read';
  }

  getSiblingCount(studentName?: string): number {
    if (!studentName) return 1;
    const parts = studentName.split(/\s*(?:&|\+)\s*/).map(s => s.trim()).filter(Boolean);
    return parts.length > 1 ? parts.length : 1;
  }

  formatMessageType(typeStr: string): string {
    switch (typeStr) {
      case 'FeeReceipt': return 'Fee Payment Receipt';
      case 'FeeReminder': return 'Fee Due Reminder';
      case 'Announcement': return 'Absentee / Notice';
      case 'TestMarks': return 'Test Marks Report';
      default: return typeStr || 'Notification';
    }
  }

  getBadgeClass(typeStr: string): string {
    switch (typeStr) {
      case 'FeeReceipt': return 'type-badge receipt';
      case 'FeeReminder': return 'type-badge reminder';
      case 'TestMarks': return 'type-badge marks';
      default: return 'type-badge general';
    }
  }

  toggleVoicePlayer(logId: string): void {
    this.activeVoiceLogId = this.activeVoiceLogId === logId ? null : logId;
  }

  resolveVoiceUrl(path?: string | null): string {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    const base = (environment.apiBaseUrl || '').replace(/\/+$/, '');
    return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  getCleanMessageBody(content?: string): string {
    if (!content) return '';
    return content.replace(/\n?\[AI Voice Note Attached:[^\]]*\]/gi, '').trim();
  }

  private getIstTodayDate(): Date {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const y = Number(parts.find(p => p.type === 'year')?.value || new Date().getFullYear());
    const m = Number(parts.find(p => p.type === 'month')?.value || (new Date().getMonth() + 1));
    const d = Number(parts.find(p => p.type === 'day')?.value || new Date().getDate());
    return new Date(y, m - 1, d);
  }

  private formatYmd(date: Date | string | null | undefined): string {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
