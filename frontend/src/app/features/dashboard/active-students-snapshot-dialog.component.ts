import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { AuthService } from '../../core/services/auth.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { StudentProfile360DialogComponent } from '../students/student-profile-360-dialog.component';
import { environment } from '../../../environments/environment';

export interface ClassStrengthRow {
  groupKey: string;
  classId?: string | null;
  className: string;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  totalStudents: number;
  boys: number;
  girls: number;
  transportCount: number;
  pendingDues: number;
  awaitingInvoiceCount: number;
}

export interface SnapshotSiblingRef {
  id: string;
  studentName: string;
  className?: string | null;
  sectionName?: string | null;
  groupLabel?: string | null;
}

export interface SnapshotRosterStudent {
  id: string;
  studentName: string;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
  gender?: string | null;
  profilePhoto?: string | null;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  classId?: string | null;
  className?: string | null;
  sectionName?: string | null;
  batchId?: string | null;
  batchName?: string | null;
  groupLabel: string;
  groupKey: string;
  isSchoolStudent: boolean;
  isCoachingStudent: boolean;
  isTransportStudent: boolean;
  isHostelStudent: boolean;
  isLibraryMember: boolean;
  joiningDate?: string | null;
  pendingDues: number;
  hasAnyInvoice: boolean;
  phoneMissing: boolean;
  photoMissing: boolean;
  siblings?: SnapshotSiblingRef[] | null;
}

export interface ActiveStudentsSnapshotResponse {
  totalActive: number;
  totalLeft: number;
  boysCount: number;
  girlsCount: number;
  otherGenderCount: number;
  newAdmissionsThisMonth: number;
  currentMonthLabel: string;
  schoolOnlyCount: number;
  coachingOnlyCount: number;
  hybridCount: number;
  transportCount: number;
  hostelCount: number;
  libraryCount: number;
  missingPhoneCount: number;
  missingPhotoCount: number;
  awaitingFirstInvoiceCount: number;
  siblingFamiliesCount?: number;
  studentsWithSiblingsCount?: number;
  studentsWithDuesCount?: number;
  totalPendingDues: number;
  classBreakdown: ClassStrengthRow[];
  roster?: SnapshotRosterStudent[];
}

export interface ActiveStudentsRosterResponse {
  items: SnapshotRosterStudent[];
  totalCount: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-active-students-snapshot-dialog',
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
    MatSelectModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatProgressBarModule,
    MatPaginatorModule
  ],
  template: `
    <div class="snapshot-dialog-shell">
      <!-- Standard Light-Blue Gradient Header -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>groups</mat-icon>
          </div>
          <div class="header-text">
            <h2 class="dialog-title">Active Students 360° Snapshot</h2>
            <p class="dialog-subtitle">
              <strong>{{ instituteName }}</strong>
              @if (activeBranchName) {
                <span> • {{ activeBranchName }}</span>
              }
              @if (snapshot) {
                <span> • <strong>{{ snapshot.totalActive }}</strong> Enrolled</span>
              }
            </p>
          </div>
        </div>
        <button type="button" mat-icon-button class="close-btn" (click)="close()" matTooltip="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- Body -->
      <div class="dialog-body">
        @if (loading) {
          <div class="single-loader-wrap">
            <mat-spinner diameter="40"></mat-spinner>
            <p>Loading live student intelligence...</p>
          </div>
        } @else if (snapshot) {
          <mat-tab-group [(selectedIndex)]="activeTabIndex" (selectedIndexChange)="onTabChange($event)" class="snapshot-tabs" animationDuration="180ms">
            <!-- TAB 1: Overview & Class Strength -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">analytics</mat-icon>
                <span>Overview &amp; Class Strength</span>
              </ng-template>

              <div class="tab-scroll-pane">
                <!-- Top Mini KPI Strip -->
                <div class="kpi-strip">
                  <div class="mini-kpi blue">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Total Active Roster</span>
                      <mat-icon>people</mat-icon>
                    </div>
                    <div class="mini-value">{{ snapshot.totalActive }}</div>
                    <div class="mini-meta">
                      <span>👦 {{ snapshot.boysCount }} Boys</span>
                      <span>•</span>
                      <span>👧 {{ snapshot.girlsCount }} Girls</span>
                    </div>
                  </div>

                  <div class="mini-kpi emerald">
                    <div class="mini-kpi-top">
                      <span class="mini-label">New Admissions</span>
                      <mat-icon>person_add</mat-icon>
                    </div>
                    <div class="mini-value">+{{ snapshot.newAdmissionsThisMonth }}</div>
                    <div class="mini-meta">Joined in {{ snapshot.currentMonthLabel }}</div>
                  </div>

                  <div class="mini-kpi amber">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Facilities &amp; Stream</span>
                      <mat-icon>directions_bus</mat-icon>
                    </div>
                    <div class="mini-value">{{ snapshot.transportCount }}</div>
                    <div class="mini-meta">
                      <span>🚌 Transport ({{ getPercent(snapshot.transportCount, snapshot.totalActive) }}%)</span>
                      @if (snapshot.hostelCount > 0) {
                        <span>• 🏠 {{ snapshot.hostelCount }} Hostel</span>
                      }
                      @if (hasSchoolModule && hasCoachingModule) {
                        <span>• 🏫 {{ snapshot.schoolOnlyCount }} / 🎯 {{ snapshot.coachingOnlyCount + snapshot.hybridCount }}</span>
                      }
                    </div>
                  </div>

                  <div class="mini-kpi rose">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Pending Dues &amp; Left</span>
                      <mat-icon>account_balance_wallet</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ snapshot.totalPendingDues | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>Active Receivables • {{ snapshot.totalLeft }} Left / TC</span>
                    </div>
                  </div>
                </div>

                <!-- Actionable Data Health Alerts -->
                <div class="alerts-section">
                  <div class="section-heading">
                    <mat-icon>health_and_safety</mat-icon>
                    <span>Data Health &amp; Attention Needed</span>
                    <small>(Click any alert to inspect students)</small>
                  </div>
                  <div class="alert-chips-row">
                    <button
                      type="button"
                      class="health-chip"
                      [class.warn]="snapshot.awaitingFirstInvoiceCount > 0"
                      [class.ok]="snapshot.awaitingFirstInvoiceCount === 0"
                      (click)="jumpToRosterWithFilter('awaiting_invoice')">
                      <mat-icon>{{ snapshot.awaitingFirstInvoiceCount > 0 ? 'receipt_long' : 'check_circle' }}</mat-icon>
                      <span>Awaiting First Invoice: <strong>{{ snapshot.awaitingFirstInvoiceCount }}</strong></span>
                    </button>

                    <button
                      type="button"
                      class="health-chip"
                      [class.danger]="snapshot.missingPhoneCount > 0"
                      [class.ok]="snapshot.missingPhoneCount === 0"
                      (click)="jumpToRosterWithFilter('missing_phone')">
                      <mat-icon>{{ snapshot.missingPhoneCount > 0 ? 'phone_disabled' : 'check_circle' }}</mat-icon>
                      <span>Missing WhatsApp Phone: <strong>{{ snapshot.missingPhoneCount }}</strong></span>
                    </button>

                    <button
                      type="button"
                      class="health-chip"
                      [class.info]="snapshot.missingPhotoCount > 0"
                      [class.ok]="snapshot.missingPhotoCount === 0"
                      (click)="jumpToRosterWithFilter('missing_photo')">
                      <mat-icon>{{ snapshot.missingPhotoCount > 0 ? 'no_photography' : 'check_circle' }}</mat-icon>
                      <span>Missing Profile Photo: <strong>{{ snapshot.missingPhotoCount }}</strong></span>
                    </button>

                    <button
                      type="button"
                      class="health-chip purple"
                      (click)="jumpToRosterWithFilter('has_dues')">
                      <mat-icon>payments</mat-icon>
                      <span>Students with Dues: <strong>{{ studentsWithDuesCount }}</strong></span>
                    </button>

                    @if ((snapshot.studentsWithSiblingsCount || 0) > 0) {
                      <button
                        type="button"
                        class="health-chip family"
                        (click)="jumpToRosterWithFilter('has_siblings')">
                        <mat-icon>family_restroom</mat-icon>
                        <span>Sibling Students: <strong>{{ snapshot.studentsWithSiblingsCount }}</strong> ({{ snapshot.siblingFamiliesCount }} Families)</span>
                      </button>
                    }
                  </div>
                </div>

                <!-- Class & Section Strength Breakdown -->
                <div class="strength-section">
                  <div class="section-heading">
                    <mat-icon>school</mat-icon>
                    <span>Class &amp; Section Strength Breakdown</span>
                    <span class="count-badge">{{ snapshot.classBreakdown.length }} Groups</span>
                  </div>

                  <div class="table-responsive">
                    <table class="snapshot-table">
                      <thead>
                        <tr>
                          <th style="min-width: 170px;">Class / Section</th>
                          <th style="min-width: 175px;">Strength Share</th>
                          <th style="min-width: 120px;">Boys / Girls</th>
                          <th style="min-width: 95px;">Transport</th>
                          <th style="min-width: 130px; text-align: right;">Pending Dues</th>
                          <th style="min-width: 100px; text-align: right;">Drill-Down</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of snapshot.classBreakdown; track row.groupKey) {
                          <tr class="clickable-row" (click)="jumpToClassInRoster(row.groupKey)">
                            <td>
                              <div class="class-cell">
                                <span class="class-name">{{ row.className }}</span>
                                @if (row.awaitingInvoiceCount > 0) {
                                  <span class="mini-warn-tag" matTooltip="Students without any invoice yet">
                                    {{ row.awaitingInvoiceCount }} unbilled
                                  </span>
                                }
                              </div>
                            </td>
                            <td>
                              <div class="bar-cell">
                                <strong class="strength-num">{{ row.totalStudents }}</strong>
                                <div class="bar-track">
                                  <div class="bar-fill" [style.width.%]="getPercent(row.totalStudents, maxClassStrength)"></div>
                                </div>
                                <span class="pct-lbl">{{ getPercent(row.totalStudents, snapshot.totalActive) }}%</span>
                              </div>
                            </td>
                            <td>
                              <span class="gender-pill boy">♂ {{ row.boys }}</span>
                              <span class="gender-pill girl">♀ {{ row.girls }}</span>
                            </td>
                            <td>
                              @if (row.transportCount > 0) {
                                <span class="transit-pill">🚌 {{ row.transportCount }}</span>
                              } @else {
                                <span class="muted-dash">—</span>
                              }
                            </td>
                            <td style="text-align: right;">
                              @if (row.pendingDues > 0) {
                                <strong class="due-amt">₹{{ row.pendingDues | number:'1.0-0' }}</strong>
                              } @else if (row.awaitingInvoiceCount >= row.totalStudents) {
                                <span class="unbilled-pill">Not Billed</span>
                              } @else {
                                <span class="clear-pill">Clear</span>
                              }
                            </td>
                            <td style="text-align: right;">
                              <button type="button" mat-stroked-button color="primary" class="view-row-btn"
                                (click)="$event.stopPropagation(); jumpToClassInRoster(row.groupKey)">
                                View
                                <mat-icon>arrow_forward</mat-icon>
                              </button>
                            </td>
                          </tr>
                        }
                        @if (snapshot.classBreakdown.length === 0) {
                          <tr>
                            <td colspan="6" class="empty-cell">No active students found in this branch.</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </mat-tab>

            <!-- TAB 2: Quick Student Roster -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">badge</mat-icon>
                <span>Quick Student Roster ({{ snapshot.totalActive }})</span>
              </ng-template>

              <div class="tab-scroll-pane roster-pane">
                <!-- Reactive Forms Filter Bar -->
                <form [formGroup]="filterForm" class="roster-filter-bar">
                  <mat-form-field appearance="outline" class="filter-search">
                    <mat-label>Search Student, Father, Mobile, Roll...</mat-label>
                    <mat-icon matPrefix>search</mat-icon>
                    <input matInput formControlName="search" placeholder="Type name, mobile or admission no...">
                    @if (filterForm.get('search')?.value) {
                      <button type="button" mat-icon-button matSuffix (click)="filterForm.get('search')?.setValue('')">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="filter-select">
                    <mat-label>Class / Section</mat-label>
                    <mat-select formControlName="groupKey">
                      <mat-option value="">All Classes ({{ snapshot.totalActive }})</mat-option>
                      @for (c of snapshot.classBreakdown; track c.groupKey) {
                        <mat-option [value]="c.groupKey">{{ c.className }} ({{ c.totalStudents }})</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="filter-select">
                    <mat-label>Quick Filter</mat-label>
                    <mat-select formControlName="healthFilter">
                      <mat-option value="all">All Active Students</mat-option>
                      <mat-option value="has_dues">Has Pending Dues ({{ studentsWithDuesCount }})</mat-option>
                      <mat-option value="has_siblings">Has Siblings ({{ snapshot.studentsWithSiblingsCount || 0 }})</mat-option>
                      <mat-option value="awaiting_invoice">Awaiting First Invoice ({{ snapshot.awaitingFirstInvoiceCount }})</mat-option>
                      <mat-option value="transport">Transport Users ({{ snapshot.transportCount }})</mat-option>
                      <mat-option value="missing_phone">Missing WhatsApp Phone ({{ snapshot.missingPhoneCount }})</mat-option>
                      <mat-option value="missing_photo">Missing Profile Photo ({{ snapshot.missingPhotoCount }})</mat-option>
                    </mat-select>
                  </mat-form-field>

                  @if (hasActiveRosterFilters) {
                    <button type="button" mat-stroked-button class="reset-filter-btn" (click)="resetRosterFilters()">
                      <mat-icon>filter_alt_off</mat-icon>
                      Reset
                    </button>
                  }
                </form>

                <div class="roster-meta-strip">
                  <span>
                    Showing <strong>{{ rosterItems.length }}</strong> of <strong>{{ rosterTotalCount }}</strong> matching students
                    @if (rosterTotalCount !== snapshot.totalActive) {
                      <span> (Total Active: {{ snapshot.totalActive }})</span>
                    }
                  </span>
                  <span class="sort-indicator-note">Click any column header to sort</span>
                </div>

                <div class="roster-table-card">
                  <!-- Smooth Single Loader Bar for Server-Side Search / Sort / Filter / Page -->
                  <div class="roster-loader-slot">
                    @if (rosterLoading) {
                      <mat-progress-bar mode="indeterminate" color="primary"></mat-progress-bar>
                    }
                  </div>

                  <div class="table-responsive roster-table-scroll">
                    <table class="snapshot-table roster-table" [class.is-loading]="rosterLoading">
                      <thead>
                        <tr>
                          <th class="sortable-th" style="min-width: 240px;" (click)="toggleSort('studentName')">
                            <div class="th-sort-wrap">
                              <span>Student</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'studentName'">
                                {{ getSortIcon('studentName') }}
                              </mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" style="min-width: 145px;" (click)="toggleSort('className')">
                            <div class="th-sort-wrap">
                              <span>Class / Stream</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'className'">
                                {{ getSortIcon('className') }}
                              </mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" style="min-width: 195px;" (click)="toggleSort('parentName')">
                            <div class="th-sort-wrap">
                              <span>Guardian &amp; WhatsApp</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'parentName'">
                                {{ getSortIcon('parentName') }}
                              </mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th text-right" style="min-width: 130px;" (click)="toggleSort('pendingDues')">
                            <div class="th-sort-wrap right">
                              <span>Fee Status</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'pendingDues'">
                                {{ getSortIcon('pendingDues') }}
                              </mat-icon>
                            </div>
                          </th>
                          <th style="min-width: 150px; text-align: right;">Quick Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (s of rosterItems; track s.id) {
                        <tr>
                          <td>
                            <div class="student-cell">
                              @if (s.profilePhoto && !failedPhotoIds.has(s.id)) {
                                <img
                                  [src]="getPhotoUrl(s.profilePhoto)"
                                  [alt]="s.studentName"
                                  class="stu-avatar-img"
                                  (error)="onAvatarError(s.id)"
                                  (click)="openStudent360(s)"
                                  matTooltip="View 360° Profile">
                              } @else {
                                <div
                                  class="stu-avatar-dynamic"
                                  [style.background]="getDynamicAvatarBg(s)"
                                  (click)="openStudent360(s)"
                                  [matTooltip]="(s.gender || 'Student') + ' • Click for 360° Profile'">
                                  <mat-icon class="avatar-gender-ic">{{ getDynamicAvatarIcon(s) }}</mat-icon>
                                  <span class="avatar-init-badge">{{ getInitials(s.studentName) }}</span>
                                </div>
                              }
                              <div class="stu-info">
                                <div class="stu-name">{{ s.studentName }}</div>
                                <div class="stu-sub">
                                  @if (s.rollNumber) { <span>Roll: {{ s.rollNumber }}</span> }
                                  @if (s.admissionNumber) { <span> • {{ s.admissionNumber }}</span> }
                                </div>
                                @if (s.siblings && s.siblings.length > 0) {
                                  <button
                                    type="button"
                                    class="sibling-chip-btn"
                                    (click)="filterBySiblingFamily(s)"
                                    [matTooltip]="getSiblingTooltip(s)">
                                    <span>👨‍👩‍👧‍👦</span>
                                    @if (s.siblings.length === 1) {
                                      <span>Sibling: <strong>{{ s.siblings[0].studentName }}</strong>@if (s.siblings[0].groupLabel) { ({{ s.siblings[0].groupLabel }}) }</span>
                                    } @else {
                                      <span><strong>{{ s.siblings.length }} Siblings:</strong> {{ s.siblings[0].studentName }} +{{ s.siblings.length - 1 }}</span>
                                    }
                                  </button>
                                }
                              </div>
                            </div>
                          </td>
                          <td>
                            <div class="group-cell">
                              <span class="group-pill">{{ s.groupLabel }}</span>
                              @if (s.isTransportStudent) {
                                <span class="mini-transit" matTooltip="Transport Opted">🚌</span>
                              }
                            </div>
                          </td>
                          <td>
                            <div class="guardian-cell">
                              <div class="guardian-name">{{ s.parentName || '—' }}</div>
                              @if (!s.phoneMissing) {
                                <div class="guardian-phone">📱 {{ s.parentWhatsAppPhone }}</div>
                              } @else {
                                <div class="guardian-missing">⚠️ Phone missing</div>
                              }
                            </div>
                          </td>
                          <td style="text-align: right;">
                            @if (s.pendingDues > 0) {
                              <strong class="due-amt">₹{{ s.pendingDues | number:'1.0-0' }}</strong>
                            } @else if (!s.hasAnyInvoice) {
                              <span class="unbilled-pill">Not Billed</span>
                            } @else {
                              <span class="clear-pill">Clear</span>
                            }
                          </td>
                          <td style="text-align: right;">
                            <div class="row-actions">
                              <button type="button" mat-stroked-button class="act-btn profile"
                                (click)="openStudent360(s)" matTooltip="Open Student 360° Dossier">
                                <mat-icon>account_circle</mat-icon>
                                360°
                              </button>
                              <button type="button" mat-stroked-button class="act-btn fees"
                                (click)="openStudentInFees(s)" matTooltip="Open in Fee Collection">
                                <mat-icon>receipt_long</mat-icon>
                                Fees
                              </button>
                            </div>
                          </td>
                        </tr>
                      }
                        @if (!rosterLoading && rosterItems.length === 0) {
                          <tr>
                            <td colspan="5" class="empty-cell">No students match the selected filters.</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>

                  <mat-paginator
                    class="roster-paginator"
                    [length]="rosterTotalCount"
                    [pageIndex]="page - 1"
                    [pageSize]="pageSize"
                    [pageSizeOptions]="[10, 20, 50, 100]"
                    showFirstLastButtons
                    (page)="onRosterPageChange($event)">
                  </mat-paginator>
                </div>
              </div>
            </mat-tab>
          </mat-tab-group>
        }
      </div>

      <!-- Fixed Footer -->
      <div class="dialog-footer">
        <div class="footer-note">
          @if (snapshot) {
            <span>Live Branch Snapshot • {{ snapshot.totalActive }} Active / {{ snapshot.totalLeft }} Left</span>
          }
        </div>
        <div class="footer-actions">
          <button type="button" mat-stroked-button (click)="close()">Close</button>
          <button type="button" mat-flat-button color="primary" (click)="openFullStudentsDirectory()">
            <span>Open Full Students Directory</span>
            <mat-icon>open_in_new</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      height: 100%;
    }

    .snapshot-dialog-shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      background: #ffffff;
      overflow: hidden;
    }

    /* Standard Light-Blue Gradient Header */
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-shrink: 0;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }

    .header-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;

      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }

    .header-text {
      min-width: 0;
    }

    .dialog-title {
      margin: 0;
      font-size: 1.15rem;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .dialog-subtitle {
      margin: 2px 0 0;
      font-size: 0.82rem;
      color: #3b82f6;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;

      strong { color: #1e40af; }
    }

    .close-btn {
      color: #64748b;
      flex-shrink: 0;
      &:hover { color: #1e293b; }
    }

    /* Body & Tabs */
    .dialog-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .single-loader-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      color: #475569;
      font-size: 0.9rem;
      padding: 48px 16px;
    }

    .snapshot-tabs {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;

      ::ng-deep .mat-mdc-tab-body-wrapper {
        flex: 1;
        min-height: 0;
      }

      ::ng-deep .mat-mdc-tab-body-content {
        height: 100%;
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
    }

    .tab-ic {
      font-size: 18px;
      width: 18px;
      height: 18px;
      margin-right: 6px;
    }

    .tab-scroll-pane {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 18px 22px 22px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    /* Top KPI Strip */
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;

      @media (max-width: 960px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      @media (max-width: 560px) {
        grid-template-columns: 1fr;
      }
    }

    .mini-kpi {
      border-radius: 12px;
      padding: 14px 16px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 4px;

      &.blue {
        background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%);
        border-color: #bfdbfe;
        .mini-kpi-top mat-icon { color: #2563eb; }
        .mini-value { color: #1e3a8a; }
      }
      &.emerald {
        background: linear-gradient(135deg, #ecfdf5 0%, #f8fafc 100%);
        border-color: #a7f3d0;
        .mini-kpi-top mat-icon { color: #059669; }
        .mini-value { color: #065f46; }
      }
      &.amber {
        background: linear-gradient(135deg, #fffbeb 0%, #f8fafc 100%);
        border-color: #fde68a;
        .mini-kpi-top mat-icon { color: #d97706; }
        .mini-value { color: #92400e; }
      }
      &.rose {
        background: linear-gradient(135deg, #fff1f2 0%, #f8fafc 100%);
        border-color: #fecdd3;
        .mini-kpi-top mat-icon { color: #e11d48; }
        .mini-value { color: #9f1239; }
      }
    }

    .mini-kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;

      mat-icon { font-size: 19px; width: 19px; height: 19px; }
    }

    .mini-label {
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #475569;
    }

    .mini-value {
      font-size: 1.55rem;
      font-weight: 800;
      line-height: 1.15;
    }

    .mini-meta {
      font-size: 0.74rem;
      color: #64748b;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }

    /* Section Headings */
    .section-heading {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 0.9rem;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 10px;

      mat-icon { font-size: 19px; width: 19px; height: 19px; color: #2563eb; }
      small { font-size: 0.75rem; font-weight: 500; color: #64748b; }
      .count-badge {
        margin-left: auto;
        font-size: 0.72rem;
        font-weight: 700;
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
        padding: 2px 9px;
        border-radius: 999px;
      }
    }

    /* Health Chips */
    .alert-chips-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .health-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      transition: transform 0.12s ease, box-shadow 0.12s ease;

      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { transform: translateY(-1px); box-shadow: 0 3px 8px rgba(15, 23, 42, 0.08); }

      &.warn { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
      &.danger { background: #fef2f2; border-color: #fca5a5; color: #b91c1c; }
      &.info { background: #eff6ff; border-color: #93c5fd; color: #1e40af; }
      &.purple { background: #f5f3ff; border-color: #c4b5fd; color: #5b21b6; }
      &.family { background: #fefce8; border-color: #fde047; color: #854d0e; }
      &.ok { background: #ecfdf5; border-color: #a7f3d0; color: #047857; }
    }

    /* Tables */
    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
    }

    .snapshot-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.84rem;

      thead th {
        background: #f8fafc;
        color: #475569;
        font-weight: 700;
        font-size: 0.74rem;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        padding: 10px 14px;
        text-align: left;
        border-bottom: 1px solid #e2e8f0;
        white-space: nowrap;
      }

      tbody td {
        padding: 10px 14px;
        border-bottom: 1px solid #f1f5f9;
        color: #1e293b;
        vertical-align: middle;
      }

      tbody tr:last-child td { border-bottom: none; }

      tbody tr.clickable-row {
        cursor: pointer;
        transition: background 0.14s ease;
        &:hover { background: #eff6ff; }
      }
    }

    .class-cell {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .class-name {
      font-weight: 700;
      color: #0f172a;
    }

    .mini-warn-tag {
      font-size: 0.69rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: #fef3c7;
      color: #92400e;
    }

    .bar-cell {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .strength-num {
      min-width: 26px;
      color: #1e3a8a;
    }

    .bar-track {
      flex: 1;
      height: 7px;
      border-radius: 999px;
      background: #e2e8f0;
      overflow: hidden;
      min-width: 60px;
    }

    .bar-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #3b82f6 0%, #2563eb 100%);
    }

    .pct-lbl {
      font-size: 0.73rem;
      color: #64748b;
      min-width: 32px;
      text-align: right;
    }

    .gender-pill {
      display: inline-block;
      font-size: 0.74rem;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 6px;
      margin-right: 4px;
      white-space: nowrap;

      &.boy { background: #eff6ff; color: #1d4ed8; }
      &.girl { background: #fdf2f8; color: #be185d; }
    }

    .transit-pill {
      font-size: 0.76rem;
      font-weight: 600;
      color: #b45309;
      background: #fffbeb;
      border: 1px solid #fde68a;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .due-amt {
      color: #dc2626;
      font-weight: 700;
      white-space: nowrap;
    }

    .clear-pill {
      display: inline-block;
      font-size: 0.72rem;
      font-weight: 700;
      color: #047857;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      padding: 2px 9px;
      border-radius: 999px;
    }

    .unbilled-pill {
      display: inline-block;
      font-size: 0.72rem;
      font-weight: 700;
      color: #92400e;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      padding: 2px 9px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .muted-dash { color: #94a3b8; }

    .view-row-btn {
      height: 30px;
      line-height: 28px;
      font-size: 0.76rem;
      padding: 0 10px;
      border-radius: 8px;

      mat-icon { font-size: 15px; width: 15px; height: 15px; margin-left: 3px; }
    }

    /* Tab 2 Roster Filter Bar */
    .roster-filter-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;

      .filter-search {
        flex: 2 1 240px;
      }

      .filter-select {
        flex: 1 1 170px;
      }

      ::ng-deep .mat-mdc-form-field-subscript-wrapper {
        display: none;
      }

      .reset-filter-btn {
        height: 44px;
        border-radius: 8px;
      }
    }

    .roster-meta-strip {
      font-size: 0.78rem;
      color: #64748b;
      margin-top: -6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;

      .sort-indicator-note {
        font-size: 0.72rem;
        color: #94a3b8;
      }
    }

    .roster-table-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
      background: #ffffff;
      display: flex;
      flex-direction: column;
    }

    .roster-loader-slot {
      height: 3px;
      width: 100%;
      background: #f1f5f9;
      overflow: hidden;

      mat-progress-bar {
        height: 3px;
      }
    }

    .roster-table-scroll {
      border: none !important;
      border-radius: 0 !important;
    }

    .snapshot-table.is-loading tbody {
      opacity: 0.55;
      pointer-events: none;
      transition: opacity 0.16s ease;
    }

    .sortable-th {
      cursor: pointer;
      user-select: none;
      transition: background 0.14s ease, color 0.14s ease;

      &:hover {
        background: #eff6ff !important;
        color: #1e3a8a !important;
      }

      &.text-right { text-align: right; }
    }

    .th-sort-wrap {
      display: inline-flex;
      align-items: center;
      gap: 4px;

      &.right { justify-content: flex-end; }

      .sort-ic {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #94a3b8;
        transition: color 0.14s ease;

        &.active {
          color: #2563eb;
        }
      }
    }

    .roster-paginator {
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }

    .student-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .stu-avatar-img,
    .stu-avatar-dynamic {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      flex-shrink: 0;
      cursor: pointer;
    }

    .stu-avatar-img {
      object-fit: cover;
      border: 1.5px solid #cbd5e1;
    }

    .stu-avatar-dynamic {
      position: relative;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);

      .avatar-gender-ic {
        font-size: 20px;
        width: 20px;
        height: 20px;
        opacity: 0.96;
      }

      .avatar-init-badge {
        position: absolute;
        bottom: -3px;
        right: -4px;
        background: #ffffff;
        color: #1e293b;
        border: 1px solid #cbd5e1;
        border-radius: 999px;
        font-size: 0.56rem;
        font-weight: 800;
        line-height: 1;
        padding: 2px 4px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.15);
      }
    }

    .sibling-chip-btn {
      margin-top: 4px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      background: #fefce8;
      border: 1px solid #fde047;
      color: #854d0e;
      font-size: 0.7rem;
      font-weight: 500;
      cursor: pointer;
      max-width: 100%;
      text-align: left;
      transition: background 0.14s ease, border-color 0.14s ease;

      strong { font-weight: 700; color: #713f12; }
      &:hover {
        background: #fef9c3;
        border-color: #eab308;
      }
    }

    .stu-name {
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
    }

    .stu-sub {
      font-size: 0.72rem;
      color: #64748b;
    }

    .group-cell {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .group-pill {
      font-size: 0.75rem;
      font-weight: 600;
      background: #eff6ff;
      color: #1e40af;
      padding: 3px 9px;
      border-radius: 6px;
      white-space: nowrap;
    }

    .guardian-name {
      font-weight: 600;
      color: #334155;
      font-size: 0.8rem;
    }

    .guardian-phone {
      font-size: 0.74rem;
      color: #047857;
      font-weight: 600;
    }

    .guardian-missing {
      font-size: 0.73rem;
      color: #dc2626;
      font-weight: 600;
    }

    .row-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .act-btn {
      height: 29px;
      line-height: 27px;
      padding: 0 9px;
      font-size: 0.74rem;
      border-radius: 7px;

      mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 3px; }
      &.profile { color: #2563eb; border-color: #bfdbfe; }
      &.fees { color: #0f766e; border-color: #99f6e4; }
    }

    .empty-cell {
      text-align: center;
      color: #64748b;
      padding: 28px 16px !important;
      font-style: italic;
    }

    /* Footer */
    .dialog-footer {
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
      padding: 12px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      flex-shrink: 0;
    }

    .footer-note {
      font-size: 0.78rem;
      color: #64748b;
      font-weight: 500;
    }

    .footer-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-left: auto;

      button mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        margin-left: 5px;
      }
    }

    @media (max-width: 640px) {
      .dialog-header { padding: 12px 14px; }
      .tab-scroll-pane { padding: 14px; }
      .dialog-footer { padding: 10px 14px; }
      .footer-note { display: none; }
    }
  `]
})
export class ActiveStudentsSnapshotDialogComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private secureRoute = inject(SecureRouteStateService);
  private dialog = inject(MatDialog);
  private dialogRef = inject(MatDialogRef<ActiveStudentsSnapshotDialogComponent>);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  activeTabIndex = 0;
  snapshot: ActiveStudentsSnapshotResponse | null = null;
  failedPhotoIds = new Set<string>();

  // Server-side Roster State
  rosterLoading = false;
  rosterLoadedOnce = false;
  rosterItems: SnapshotRosterStudent[] = [];
  rosterTotalCount = 0;
  page = 1;
  pageSize = 20;
  sortBy: 'studentName' | 'className' | 'parentName' | 'pendingDues' = 'studentName';
  sortDir: 'asc' | 'desc' = 'asc';

  private rosterFetchTrigger$ = new Subject<void>();
  private subs = new Subscription();

  filterForm: FormGroup = this.fb.group({
    search: [''],
    groupKey: [''],
    healthFilter: ['all']
  });

  get instituteName(): string {
    return this.authService.getInstituteName() || 'Institute';
  }

  get activeBranchName(): string {
    const selectedId = this.authService.selectedBranchId();
    const branches = this.authService.currentUser()?.branches || [];
    if (!selectedId) return branches.length > 1 ? 'All Campuses Consolidated' : (branches[0]?.name || '');
    return branches.find(b => b.id === selectedId)?.name || '';
  }

  get hasSchoolModule(): boolean {
    return this.authService.hasSchoolModule();
  }

  get hasCoachingModule(): boolean {
    return this.authService.hasCoachingModule();
  }

  get maxClassStrength(): number {
    const list = this.snapshot?.classBreakdown || [];
    if (list.length === 0) return 1;
    return Math.max(1, ...list.map(x => x.totalStudents));
  }

  get studentsWithDuesCount(): number {
    return this.snapshot?.studentsWithDuesCount ?? 0;
  }

  get hasActiveRosterFilters(): boolean {
    const v = this.filterForm.value;
    return !!(v.search?.trim() || v.groupKey || (v.healthFilter && v.healthFilter !== 'all'));
  }

  ngOnInit(): void {
    this.setupServerRosterPipeline();
    this.loadSnapshot();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  private setupServerRosterPipeline(): void {
    // 1. Central switchMap pipeline (cancels stale requests automatically)
    this.subs.add(
      this.rosterFetchTrigger$.pipe(
        switchMap(() => {
          this.rosterLoading = true;
          this.cdr.markForCheck();

          let params = new HttpParams()
            .set('page', String(this.page))
            .set('pageSize', String(this.pageSize))
            .set('sortBy', this.sortBy)
            .set('sortDir', this.sortDir);

          const branchId = this.authService.selectedBranchId();
          if (branchId) params = params.set('branchId', branchId);

          const search = (this.filterForm.get('search')?.value || '').trim();
          const groupKey = (this.filterForm.get('groupKey')?.value || '').trim();
          const healthFilter = (this.filterForm.get('healthFilter')?.value || 'all').trim();

          if (search) params = params.set('search', search);
          if (groupKey) params = params.set('groupKey', groupKey);
          if (healthFilter && healthFilter !== 'all') params = params.set('healthFilter', healthFilter);

          return this.http.get<ActiveStudentsRosterResponse>(`${environment.apiUrl}/dashboard/active-students-roster`, { params }).pipe(
            catchError(() => of(null))
          );
        })
      ).subscribe((res) => {
        this.rosterLoading = false;
        this.rosterLoadedOnce = true;
        if (res) {
          this.rosterItems = res.items || [];
          this.rosterTotalCount = res.totalCount || 0;
        }
        this.cdr.markForCheck();
      })
    );

    // 2. Debounced search input
    const searchCtrl = this.filterForm.get('search');
    if (searchCtrl) {
      this.subs.add(
        searchCtrl.valueChanges.pipe(
          debounceTime(300),
          distinctUntilChanged()
        ).subscribe(() => {
          this.page = 1;
          this.rosterFetchTrigger$.next();
        })
      );
    }

    // 3. Immediate dropdown filters (Class & Health Filter)
    const groupCtrl = this.filterForm.get('groupKey');
    if (groupCtrl) {
      this.subs.add(
        groupCtrl.valueChanges.pipe(distinctUntilChanged()).subscribe(() => {
          this.page = 1;
          this.rosterFetchTrigger$.next();
        })
      );
    }

    const healthCtrl = this.filterForm.get('healthFilter');
    if (healthCtrl) {
      this.subs.add(
        healthCtrl.valueChanges.pipe(distinctUntilChanged()).subscribe(() => {
          this.page = 1;
          this.rosterFetchTrigger$.next();
        })
      );
    }
  }

  onTabChange(index: number): void {
    this.activeTabIndex = index;
    if (index === 1 && !this.rosterLoadedOnce && !this.rosterLoading) {
      this.rosterFetchTrigger$.next();
    }
  }

  toggleSort(col: 'studentName' | 'className' | 'parentName' | 'pendingDues'): void {
    if (this.sortBy === col) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = col;
      this.sortDir = col === 'pendingDues' ? 'desc' : 'asc';
    }
    this.page = 1;
    this.rosterFetchTrigger$.next();
  }

  getSortIcon(col: string): string {
    if (this.sortBy !== col) return 'unfold_more';
    return this.sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  onRosterPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.rosterFetchTrigger$.next();
  }

  private loadSnapshot(): void {
    this.loading = true;
    let params = new HttpParams();
    const branchId = this.authService.selectedBranchId();
    if (branchId) {
      params = params.set('branchId', branchId);
    }

    this.http.get<ActiveStudentsSnapshotResponse>(`${environment.apiUrl}/dashboard/active-students-snapshot`, { params }).subscribe({
      next: (res) => {
        this.snapshot = res;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert(
          'Unable to Load Snapshot',
          err?.error?.message || 'Could not load active students snapshot. Please try again.',
          'danger'
        );
      }
    });
  }

  getPercent(part: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.round((part / total) * 100);
  }

  getInitials(name: string): string {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getPhotoUrl(photo: string): string {
    if (!photo) return '';
    if (photo.startsWith('http://') || photo.startsWith('https://') || photo.startsWith('data:')) return photo;
    return `${environment.apiBaseUrl}${photo.startsWith('/') ? '' : '/'}${photo}`;
  }

  onAvatarError(studentId: string): void {
    this.failedPhotoIds.add(studentId);
  }

  getDynamicAvatarIcon(s: SnapshotRosterStudent): string {
    const g = (s.gender || '').trim().toLowerCase();
    if (g === 'female' || g === 'girl' || g === 'f') return 'face_3';
    if (g === 'male' || g === 'boy' || g === 'm') return 'face_6';
    return 'person';
  }

  getDynamicAvatarBg(s: SnapshotRosterStudent): string {
    const g = (s.gender || '').trim().toLowerCase();
    const hash = Array.from(s.studentName || '').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    if (g === 'female' || g === 'girl' || g === 'f') {
      const girlGradients = [
        'linear-gradient(135deg, #ec4899 0%, #db2777 100%)',
        'linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)',
        'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
        'linear-gradient(135deg, #d946ef 0%, #a21caf 100%)'
      ];
      return girlGradients[hash % girlGradients.length];
    }
    if (g === 'male' || g === 'boy' || g === 'm') {
      const boyGradients = [
        'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
        'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)',
        'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
        'linear-gradient(135deg, #0d9488 0%, #0f766e 100%)'
      ];
      return boyGradients[hash % boyGradients.length];
    }
    return 'linear-gradient(135deg, #64748b 0%, #475569 100%)';
  }

  getSiblingTooltip(s: SnapshotRosterStudent): string {
    const list = (s.siblings || [])
      .map(sib => sib.groupLabel ? `${sib.studentName} (${sib.groupLabel})` : sib.studentName)
      .join(', ');
    return `Family Siblings: ${list} — Click to filter this family`;
  }

  filterBySiblingFamily(s: SnapshotRosterStudent): void {
    const digits = (s.parentWhatsAppPhone || '').replace(/\D/g, '');
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (!last10) return;
    this.filterForm.patchValue({ search: last10, groupKey: '', healthFilter: 'all' }, { emitEvent: false });
    this.page = 1;
    this.rosterFetchTrigger$.next();
  }

  jumpToClassInRoster(groupKey: string): void {
    this.filterForm.patchValue({ search: '', groupKey, healthFilter: 'all' }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.rosterFetchTrigger$.next();
  }

  jumpToRosterWithFilter(healthFilter: string): void {
    this.filterForm.patchValue({ search: '', groupKey: '', healthFilter }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.rosterFetchTrigger$.next();
  }

  resetRosterFilters(): void {
    this.filterForm.reset({ search: '', groupKey: '', healthFilter: 'all' }, { emitEvent: false });
    this.page = 1;
    this.rosterFetchTrigger$.next();
  }

  openStudent360(s: SnapshotRosterStudent): void {
    this.dialog.open(StudentProfile360DialogComponent, {
      width: '1040px',
      maxWidth: '97vw',
      maxHeight: '94vh',
      panelClass: 'student-360-modal-container',
      data: { studentId: s.id, studentName: s.studentName }
    });
  }

  openStudentInFees(s: SnapshotRosterStudent): void {
    this.dialogRef.close();
    this.secureRoute.navigate(['/fees'], {
      studentId: s.id,
      studentName: s.studentName,
      from: 'dashboard'
    });
  }

  openFullStudentsDirectory(): void {
    this.dialogRef.close();
    this.router.navigate(['/students']);
  }

  close(): void {
    this.dialogRef.close();
  }
}
