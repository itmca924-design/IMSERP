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
import { FeeDueReceiptDialogComponent } from '../fees/fee-due-receipt-dialog.component';
import { environment } from '../../../environments/environment';

export interface ClassPendingDuesRow {
  groupKey: string;
  className: string;
  studentsCount: number;
  unpaidInvoicesCount: number;
  overdueAmount: number;
  totalPending: number;
}

export interface PendingDuesSnapshotResponse {
  totalPendingDues: number;
  totalStudentsWithDues: number;
  totalUnpaidInvoices: number;
  overdueAmount: number;
  overdueStudentsCount: number;
  overdueInvoicesCount: number;
  partialPaidStudentsCount: number;
  highDueStudentsCount: number;
  recoveryRatePercent: number;
  ageing: {
    current: { studentsCount: number; amount: number };
    days1To30: { studentsCount: number; amount: number };
    days31To60: { studentsCount: number; amount: number };
    days60Plus: { studentsCount: number; amount: number };
  };
  classBreakdown: ClassPendingDuesRow[];
}

export interface PendingDueSiblingRef {
  id: string;
  studentName: string;
  groupLabel?: string | null;
}

export interface PendingDueStudentRow {
  id: string;
  studentName: string;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
  gender?: string | null;
  profilePhoto?: string | null;
  rollNumber?: string | null;
  admissionNumber?: string | null;
  groupLabel: string;
  groupKey: string;
  unpaidInvoicesCount: number;
  oldestDueDate: string;
  overdueDays: number;
  ageingBucket: string;
  isPartialPaid: boolean;
  pendingDues: number;
  siblings?: PendingDueSiblingRef[] | null;
}

export interface PendingDuesRosterResponse {
  items: PendingDueStudentRow[];
  totalCount: number;
  filteredPendingTotal: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-pending-dues-snapshot-dialog',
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
            <mat-icon>pending_actions</mat-icon>
          </div>
          <div class="header-text">
            <h2 class="dialog-title">Pending Receivables &amp; Recovery 360°</h2>
            <p class="dialog-subtitle">
              <strong>{{ instituteName }}</strong>
              @if (activeBranchName) { <span> • {{ activeBranchName }}</span> }
              @if (snapshot) { <span> • <strong>{{ snapshot.totalStudentsWithDues }}</strong> Students with Pending Dues</span> }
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
            <p>Loading live pending receivables &amp; ageing analysis...</p>
          </div>
        } @else if (snapshot) {
          <mat-tab-group [(selectedIndex)]="activeTabIndex" (selectedIndexChange)="onTabChange($event)" class="snapshot-tabs" animationDuration="180ms">
            <!-- TAB 1: Dues Overview & Ageing Breakdown -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">analytics</mat-icon>
                <span>Dues Overview &amp; Overdue Ageing</span>
              </ng-template>

              <div class="tab-scroll-pane">
                <!-- 4 Mini KPI Cards -->
                <div class="kpi-strip">
                  <div class="mini-kpi rose">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Total Pending Dues</span>
                      <mat-icon>warning_amber</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ snapshot.totalPendingDues | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>{{ snapshot.totalStudentsWithDues }} Students • {{ snapshot.totalUnpaidInvoices }} Invoices</span>
                    </div>
                  </div>

                  <div class="mini-kpi amber">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Overdue (Past Due Date)</span>
                      <mat-icon>schedule</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ snapshot.overdueAmount | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>{{ snapshot.overdueStudentsCount }} Students • {{ snapshot.overdueInvoicesCount }} Invoices</span>
                    </div>
                  </div>

                  <div class="mini-kpi blue">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Partially Paid</span>
                      <mat-icon>pie_chart</mat-icon>
                    </div>
                    <div class="mini-value">{{ snapshot.partialPaidStudentsCount }}</div>
                    <div class="mini-meta">
                      <span>Students with partial settlement</span>
                    </div>
                  </div>

                  <div class="mini-kpi emerald">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Recovery Health</span>
                      <mat-icon>verified</mat-icon>
                    </div>
                    <div class="mini-value">{{ snapshot.recoveryRatePercent }}%</div>
                    <div class="mini-meta">
                      <span>Settled • {{ snapshot.highDueStudentsCount }} High-Due (≥ ₹5,000)</span>
                    </div>
                  </div>
                </div>

                <!-- Overdue Ageing Buckets -->
                <div class="alerts-section">
                  <div class="section-heading">
                    <mat-icon>hourglass_top</mat-icon>
                    <span>Overdue Ageing Buckets</span>
                    <small>(Click any bucket to inspect defaulters)</small>
                  </div>
                  <div class="alert-chips-row">
                    <button type="button" class="age-chip current" (click)="jumpToRosterWithAgeing('current')">
                      <mat-icon>event_available</mat-icon>
                      <span>Not Overdue Yet: <strong>₹{{ snapshot.ageing.current.amount | number:'1.0-0' }}</strong> ({{ snapshot.ageing.current.studentsCount }})</span>
                    </button>

                    <button type="button" class="age-chip d1" (click)="jumpToRosterWithAgeing('overdue1_30')">
                      <mat-icon>schedule</mat-icon>
                      <span>1 – 30 Days: <strong>₹{{ snapshot.ageing.days1To30.amount | number:'1.0-0' }}</strong> ({{ snapshot.ageing.days1To30.studentsCount }})</span>
                    </button>

                    <button type="button" class="age-chip d31" (click)="jumpToRosterWithAgeing('overdue31_60')">
                      <mat-icon>running_with_errors</mat-icon>
                      <span>31 – 60 Days: <strong>₹{{ snapshot.ageing.days31To60.amount | number:'1.0-0' }}</strong> ({{ snapshot.ageing.days31To60.studentsCount }})</span>
                    </button>

                    <button type="button" class="age-chip d60" (click)="jumpToRosterWithAgeing('overdue60')">
                      <mat-icon>priority_high</mat-icon>
                      <span>60+ Days Critical: <strong>₹{{ snapshot.ageing.days60Plus.amount | number:'1.0-0' }}</strong> ({{ snapshot.ageing.days60Plus.studentsCount }})</span>
                    </button>

                    <button type="button" class="age-chip high" (click)="jumpToRosterWithAgeing('high_due')">
                      <mat-icon>trending_up</mat-icon>
                      <span>High Due (≥ ₹5,000): <strong>{{ snapshot.highDueStudentsCount }} Students</strong></span>
                    </button>
                  </div>
                </div>

                <!-- Class-Wise Pending Dues Breakdown -->
                <div class="strength-section">
                  <div class="section-heading">
                    <mat-icon>school</mat-icon>
                    <span>Class-Wise Pending Receivables</span>
                    <span class="count-badge">{{ snapshot.classBreakdown.length }} Groups</span>
                  </div>

                  <div class="table-responsive">
                    <table class="snapshot-table">
                      <thead>
                        <tr>
                          <th style="min-width: 175px;">Class / Section</th>
                          <th style="min-width: 170px;">Due Share</th>
                          <th style="min-width: 100px; text-align: center;">Students</th>
                          <th style="min-width: 105px; text-align: center;">Unpaid Bills</th>
                          <th style="min-width: 130px; text-align: right;">Overdue (₹)</th>
                          <th style="min-width: 130px; text-align: right;">Total Pending</th>
                          <th style="min-width: 95px; text-align: right;">Drill-Down</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of snapshot.classBreakdown; track row.groupKey) {
                          <tr class="clickable-row" (click)="jumpToClassDues(row.groupKey)">
                            <td><strong class="class-name">{{ row.className }}</strong></td>
                            <td>
                              <div class="bar-cell">
                                <div class="bar-track">
                                  <div class="bar-fill" [style.width.%]="getPercent(row.totalPending, maxClassDue)"></div>
                                </div>
                                <span class="pct-lbl">{{ getPercent(row.totalPending, snapshot.totalPendingDues) }}%</span>
                              </div>
                            </td>
                            <td style="text-align: center;"><span class="cnt-pill">{{ row.studentsCount }}</span></td>
                            <td style="text-align: center;"><span class="cnt-pill">{{ row.unpaidInvoicesCount }}</span></td>
                            <td style="text-align: right;">
                              @if (row.overdueAmount > 0) {
                                <span class="overdue-amt">₹{{ row.overdueAmount | number:'1.0-0' }}</span>
                              } @else {
                                <span class="muted-dash">₹0</span>
                              }
                            </td>
                            <td style="text-align: right;">
                              <strong class="due-amt">₹{{ row.totalPending | number:'1.0-0' }}</strong>
                            </td>
                            <td style="text-align: right;">
                              <button type="button" mat-stroked-button color="primary" class="view-row-btn"
                                (click)="$event.stopPropagation(); jumpToClassDues(row.groupKey)">
                                View <mat-icon>arrow_forward</mat-icon>
                              </button>
                            </td>
                          </tr>
                        }
                        @if (snapshot.classBreakdown.length === 0) {
                          <tr>
                            <td colspan="7" class="empty-cell">🎉 Zero pending dues! All invoices are cleared.</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </mat-tab>

            <!-- TAB 2: Server-Side Defaulters & Recovery Roster -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">assignment_late</mat-icon>
                <span>Defaulters &amp; Recovery Roster ({{ snapshot.totalStudentsWithDues }})</span>
              </ng-template>

              <div class="tab-scroll-pane">
                <form [formGroup]="filterForm" class="roster-filter-bar">
                  <mat-form-field appearance="outline" class="filter-search">
                    <mat-label>Search Student, Father, Mobile, Roll...</mat-label>
                    <mat-icon matPrefix>search</mat-icon>
                    <input matInput formControlName="search" placeholder="Type name, phone or admission no...">
                    @if (filterForm.get('search')?.value) {
                      <button type="button" mat-icon-button matSuffix (click)="filterForm.get('search')?.setValue('')">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="filter-select">
                    <mat-label>Class / Section</mat-label>
                    <mat-select formControlName="groupKey">
                      <mat-option value="">All Classes</mat-option>
                      @for (c of snapshot.classBreakdown; track c.groupKey) {
                        <mat-option [value]="c.groupKey">{{ c.className }} ({{ c.studentsCount }})</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="filter-select">
                    <mat-label>Ageing / Status</mat-label>
                    <mat-select formControlName="ageingFilter">
                      <mat-option value="all">All Pending Dues ({{ snapshot.totalStudentsWithDues }})</mat-option>
                      <mat-option value="overdue60">60+ Days Critical ({{ snapshot.ageing.days60Plus.studentsCount }})</mat-option>
                      <mat-option value="overdue31_60">31 – 60 Days Overdue ({{ snapshot.ageing.days31To60.studentsCount }})</mat-option>
                      <mat-option value="overdue1_30">1 – 30 Days Overdue ({{ snapshot.ageing.days1To30.studentsCount }})</mat-option>
                      <mat-option value="current">Not Overdue Yet ({{ snapshot.ageing.current.studentsCount }})</mat-option>
                      <mat-option value="partial">Partially Paid ({{ snapshot.partialPaidStudentsCount }})</mat-option>
                      <mat-option value="high_due">High Due ≥ ₹5,000 ({{ snapshot.highDueStudentsCount }})</mat-option>
                    </mat-select>
                  </mat-form-field>

                  @if (hasActiveFilters) {
                    <button type="button" mat-stroked-button class="reset-filter-btn" (click)="resetFilters()">
                      <mat-icon>filter_alt_off</mat-icon>
                      Reset
                    </button>
                  }
                </form>

                <div class="roster-meta-strip">
                  <span>
                    Showing <strong>{{ rows.length }}</strong> of <strong>{{ totalCount }}</strong> students
                    • Filtered Dues: <strong class="due-amt">₹{{ filteredPendingTotal | number:'1.0-0' }}</strong>
                  </span>
                  <span class="sort-indicator-note">Click any column header to sort</span>
                </div>

                <div class="roster-table-card">
                  <div class="roster-loader-slot">
                    @if (listLoading) {
                      <mat-progress-bar mode="indeterminate" color="primary"></mat-progress-bar>
                    }
                  </div>

                  <div class="table-responsive roster-table-scroll">
                    <table class="snapshot-table" [class.is-loading]="listLoading">
                      <thead>
                        <tr>
                          <th class="sortable-th" style="min-width: 240px;" (click)="toggleSort('studentName')">
                            <div class="th-sort-wrap">
                              <span>Student</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'studentName'">{{ getSortIcon('studentName') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" style="min-width: 130px;" (click)="toggleSort('className')">
                            <div class="th-sort-wrap">
                              <span>Class</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'className'">{{ getSortIcon('className') }}</mat-icon>
                            </div>
                          </th>
                          <th style="min-width: 180px;">Guardian &amp; WhatsApp</th>
                          <th class="sortable-th" style="min-width: 165px;" (click)="toggleSort('overdueDays')">
                            <div class="th-sort-wrap">
                              <span>Overdue &amp; Bills</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'overdueDays'">{{ getSortIcon('overdueDays') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th text-right" style="min-width: 125px;" (click)="toggleSort('pendingDues')">
                            <div class="th-sort-wrap right">
                              <span>Pending Dues</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'pendingDues'">{{ getSortIcon('pendingDues') }}</mat-icon>
                            </div>
                          </th>
                          <th style="min-width: 210px; text-align: right;">Quick Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (s of rows; track s.id) {
                          <tr>
                            <td>
                              <div class="student-cell">
                                @if (s.profilePhoto && !failedPhotoIds.has(s.id)) {
                                  <img [src]="getPhotoUrl(s.profilePhoto)" [alt]="s.studentName" class="stu-avatar-img"
                                    (error)="onAvatarError(s.id)" (click)="openStudent360(s)">
                                } @else {
                                  <div class="stu-avatar-dynamic" [style.background]="getDynamicAvatarBg(s)" (click)="openStudent360(s)">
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
                                    <button type="button" class="sibling-chip-btn" (click)="filterBySiblingFamily(s)"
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
                            <td><span class="group-pill">{{ s.groupLabel }}</span></td>
                            <td>
                              <div class="guardian-name">{{ s.parentName || '—' }}</div>
                              @if (s.parentWhatsAppPhone) {
                                <div class="guardian-phone">📱 {{ s.parentWhatsAppPhone }}</div>
                              } @else {
                                <div class="guardian-missing">⚠️ Phone missing</div>
                              }
                            </td>
                            <td>
                              <div class="overdue-stack">
                                @if (s.overdueDays > 0) {
                                  <span class="age-badge" [class]="s.ageingBucket">{{ s.overdueDays }}d overdue</span>
                                } @else {
                                  <span class="age-badge current">Upcoming</span>
                                }
                                <span class="stu-sub">{{ s.unpaidInvoicesCount }} {{ s.unpaidInvoicesCount === 1 ? 'bill' : 'bills' }} • Due {{ s.oldestDueDate | date:'dd MMM yy':'Asia/Kolkata' }}</span>
                              </div>
                            </td>
                            <td style="text-align: right;">
                              <div class="pending-due-cell">
                                <button
                                  type="button"
                                  class="pending-due-link-btn"
                                  (click)="openDueSlip(s)"
                                  matTooltip="Click to view & print Arrear Dues Demand Slip / UPI QR / WhatsApp">
                                  <span>₹{{ s.pendingDues | number:'1.0-0' }}</span>
                                  <mat-icon>open_in_new</mat-icon>
                                </button>
                                @if (s.siblings && s.siblings.length > 0) {
                                  <button
                                    type="button"
                                    class="family-bill-pill"
                                    (click)="openDueSlip(s, true)"
                                    matTooltip="Open Combined Family Demand Bill for all siblings">
                                    <mat-icon>groups</mat-icon>
                                    <span>Family Bill</span>
                                  </button>
                                }
                                @if (s.isPartialPaid) {
                                  <div class="partial-tag">Partial Paid</div>
                                }
                              </div>
                            </td>
                            <td style="text-align: right;">
                              <div class="row-actions">
                                <button type="button" mat-stroked-button class="act-btn slip" (click)="openDueSlip(s)"
                                  matTooltip="Arrear Dues Slip & Print / WhatsApp">
                                  <mat-icon>receipt</mat-icon> Slip
                                </button>
                                <button type="button" mat-stroked-button class="act-btn profile" (click)="openStudent360(s)">
                                  <mat-icon>account_circle</mat-icon> 360°
                                </button>
                                <button type="button" mat-stroked-button class="act-btn fees" (click)="openStudentInFees(s)">
                                  <mat-icon>receipt_long</mat-icon> Fees
                                </button>
                              </div>
                            </td>
                          </tr>
                        }
                        @if (!listLoading && rows.length === 0) {
                          <tr>
                            <td colspan="6" class="empty-cell">No pending dues match the selected filters.</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>

                  <mat-paginator
                    class="roster-paginator"
                    [length]="totalCount"
                    [pageIndex]="page - 1"
                    [pageSize]="pageSize"
                    [pageSizeOptions]="[10, 20, 50, 100]"
                    showFirstLastButtons
                    (page)="onPageChange($event)">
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
            <span>Live Receivables • ₹{{ snapshot.totalPendingDues | number:'1.0-0' }} pending across {{ snapshot.totalStudentsWithDues }} students</span>
          }
        </div>
        <div class="footer-actions">
          <button type="button" mat-stroked-button (click)="close()">Close</button>
          <button type="button" mat-flat-button color="primary" (click)="navigateTo('/fees')">
            <span>Open Fee Collection</span>
            <mat-icon>open_in_new</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; }
    .snapshot-dialog-shell { display: flex; flex-direction: column; height: 100%; width: 100%; background: #ffffff; overflow: hidden; }

    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 22px;
      display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-shrink: 0;
    }
    .header-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .header-icon-box {
      width: 44px; height: 44px; border-radius: 10px; background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25); flex-shrink: 0;
      mat-icon { font-size: 24px; width: 24px; height: 24px; }
    }
    .header-text { min-width: 0; }
    .dialog-title { margin: 0; font-size: 1.15rem; font-weight: 700; color: #1e3a8a; line-height: 1.25; }
    .dialog-subtitle {
      margin: 2px 0 0; font-size: 0.82rem; color: #3b82f6;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      strong { color: #1e40af; }
    }
    .close-btn { color: #64748b; flex-shrink: 0; &:hover { color: #1e293b; } }

    .dialog-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
    .single-loader-wrap {
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 14px; color: #475569; font-size: 0.9rem; padding: 48px 16px;
    }

    .snapshot-tabs {
      flex: 1; min-height: 0; display: flex; flex-direction: column;
      ::ng-deep .mat-mdc-tab-body-wrapper { flex: 1; min-height: 0; }
      ::ng-deep .mat-mdc-tab-body-content { height: 100%; overflow: hidden; display: flex; flex-direction: column; }
    }
    .tab-ic { font-size: 18px; width: 18px; height: 18px; margin-right: 6px; }
    .tab-scroll-pane { flex: 1; min-height: 0; overflow-y: auto; padding: 18px 22px 22px; display: flex; flex-direction: column; gap: 18px; }

    .kpi-strip {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px;
      @media (max-width: 960px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      @media (max-width: 560px) { grid-template-columns: 1fr; }
    }
    .mini-kpi {
      border-radius: 12px; padding: 14px 16px; border: 1px solid #e2e8f0; background: #f8fafc;
      display: flex; flex-direction: column; gap: 4px;
      &.rose { background: linear-gradient(135deg, #fff1f2 0%, #f8fafc 100%); border-color: #fecdd3; .mini-kpi-top mat-icon { color: #e11d48; } .mini-value { color: #9f1239; } }
      &.amber { background: linear-gradient(135deg, #fffbeb 0%, #f8fafc 100%); border-color: #fde68a; .mini-kpi-top mat-icon { color: #d97706; } .mini-value { color: #92400e; } }
      &.blue { background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%); border-color: #bfdbfe; .mini-kpi-top mat-icon { color: #2563eb; } .mini-value { color: #1e3a8a; } }
      &.emerald { background: linear-gradient(135deg, #ecfdf5 0%, #f8fafc 100%); border-color: #a7f3d0; .mini-kpi-top mat-icon { color: #059669; } .mini-value { color: #065f46; } }
    }
    .mini-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; mat-icon { font-size: 19px; width: 19px; height: 19px; } }
    .mini-label { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; color: #475569; }
    .mini-value { font-size: 1.55rem; font-weight: 800; line-height: 1.15; }
    .mini-meta { font-size: 0.74rem; color: #64748b; }

    .section-heading {
      display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
      font-size: 0.9rem; font-weight: 700; color: #1e293b; margin-bottom: 10px;
      mat-icon { font-size: 19px; width: 19px; height: 19px; color: #2563eb; }
      small { font-size: 0.75rem; font-weight: 500; color: #64748b; }
      .count-badge { margin-left: auto; font-size: 0.72rem; font-weight: 700; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; padding: 2px 9px; border-radius: 999px; }
    }

    .alert-chips-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .age-chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px;
      font-size: 0.8rem; font-weight: 600; cursor: pointer; border: 1px solid #cbd5e1; transition: transform 0.12s ease, box-shadow 0.12s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { transform: translateY(-1px); box-shadow: 0 3px 8px rgba(15, 23, 42, 0.08); }
      &.current { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
      &.d1 { background: #fefce8; border-color: #fde047; color: #854d0e; }
      &.d31 { background: #fff7ed; border-color: #fdba74; color: #9a3412; }
      &.d60 { background: #fef2f2; border-color: #fca5a5; color: #b91c1c; }
      &.high { background: #f5f3ff; border-color: #c4b5fd; color: #5b21b6; }
    }

    .table-responsive { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 10px; }
    .snapshot-table {
      width: 100%; border-collapse: collapse; font-size: 0.84rem;
      thead th {
        background: #f8fafc; color: #475569; font-weight: 700; font-size: 0.74rem;
        text-transform: uppercase; letter-spacing: 0.03em; padding: 10px 14px; text-align: left;
        border-bottom: 1px solid #e2e8f0; white-space: nowrap;
      }
      tbody td { padding: 10px 14px; border-bottom: 1px solid #f1f5f9; color: #1e293b; vertical-align: middle; }
      tbody tr:last-child td { border-bottom: none; }
      tbody tr.clickable-row { cursor: pointer; transition: background 0.14s ease; &:hover { background: #eff6ff; } }
      &.is-loading tbody { opacity: 0.55; pointer-events: none; transition: opacity 0.16s ease; }
    }

    .bar-cell { display: flex; align-items: center; gap: 8px; }
    .bar-track { flex: 1; height: 7px; border-radius: 999px; background: #e2e8f0; overflow: hidden; min-width: 70px; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #f97316 0%, #dc2626 100%); }
    .pct-lbl { font-size: 0.73rem; color: #64748b; min-width: 32px; text-align: right; }
    .cnt-pill { display: inline-block; font-size: 0.74rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: #f1f5f9; color: #334155; }
    .overdue-amt { color: #d97706; font-weight: 600; white-space: nowrap; }
    .due-amt { color: #dc2626; font-weight: 700; white-space: nowrap; }
    .muted-dash { color: #94a3b8; }
    .view-row-btn { height: 30px; line-height: 28px; font-size: 0.76rem; padding: 0 10px; border-radius: 8px; mat-icon { font-size: 15px; width: 15px; height: 15px; margin-left: 3px; } }

    .roster-filter-bar {
      display: flex; align-items: center; flex-wrap: wrap; gap: 10px;
      .filter-search { flex: 2 1 240px; }
      .filter-select { flex: 1 1 175px; }
      ::ng-deep .mat-mdc-form-field-subscript-wrapper { display: none; }
      .reset-filter-btn { height: 44px; border-radius: 8px; }
    }
    .roster-meta-strip {
      font-size: 0.78rem; color: #64748b; margin-top: -6px;
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
      .sort-indicator-note { font-size: 0.72rem; color: #94a3b8; }
    }
    .roster-table-card { border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; background: #ffffff; display: flex; flex-direction: column; }
    .roster-loader-slot { height: 3px; width: 100%; background: #f1f5f9; overflow: hidden; mat-progress-bar { height: 3px; } }
    .roster-table-scroll { border: none !important; border-radius: 0 !important; }
    .sortable-th { cursor: pointer; user-select: none; &:hover { background: #eff6ff !important; color: #1e3a8a !important; } &.text-right { text-align: right; } }
    .th-sort-wrap { display: inline-flex; align-items: center; gap: 4px; &.right { justify-content: flex-end; } .sort-ic { font-size: 15px; width: 15px; height: 15px; color: #94a3b8; &.active { color: #2563eb; } } }
    .roster-paginator { border-top: 1px solid #e2e8f0; background: #f8fafc; }

    .student-cell { display: flex; align-items: center; gap: 10px; }
    .stu-avatar-img, .stu-avatar-dynamic { width: 38px; height: 38px; border-radius: 50%; flex-shrink: 0; cursor: pointer; }
    .stu-avatar-img { object-fit: cover; border: 1.5px solid #cbd5e1; }
    .stu-avatar-dynamic {
      position: relative; color: #ffffff; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
      .avatar-gender-ic { font-size: 20px; width: 20px; height: 20px; }
      .avatar-init-badge {
        position: absolute; bottom: -3px; right: -4px; background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1;
        border-radius: 999px; font-size: 0.56rem; font-weight: 800; line-height: 1; padding: 2px 4px;
      }
    }
    .stu-name { font-weight: 700; color: #0f172a; line-height: 1.25; }
    .stu-sub { font-size: 0.72rem; color: #64748b; }
    .sibling-chip-btn {
      margin-top: 4px; display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px;
      background: #fefce8; border: 1px solid #fde047; color: #854d0e; font-size: 0.7rem; font-weight: 500; cursor: pointer;
      strong { font-weight: 700; color: #713f12; }
      &:hover { background: #fef9c3; border-color: #eab308; }
    }
    .group-pill { font-size: 0.74rem; font-weight: 600; background: #eff6ff; color: #1e40af; padding: 3px 9px; border-radius: 6px; white-space: nowrap; }
    .guardian-name { font-weight: 600; color: #334155; font-size: 0.8rem; }
    .guardian-phone { font-size: 0.74rem; color: #047857; font-weight: 600; }
    .guardian-missing { font-size: 0.73rem; color: #dc2626; font-weight: 600; }

    .overdue-stack { display: flex; flex-direction: column; gap: 3px; align-items: flex-start; }
    .age-badge {
      font-size: 0.7rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; white-space: nowrap;
      &.current { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
      &.overdue1_30 { background: #fefce8; color: #854d0e; border: 1px solid #fde047; }
      &.overdue31_60 { background: #fff7ed; color: #9a3412; border: 1px solid #fdba74; }
      &.overdue60 { background: #fef2f2; color: #b91c1c; border: 1px solid #fca5a5; }
    }
    .partial-tag { font-size: 0.68rem; font-weight: 700; color: #2563eb; margin-top: 2px; }
    .pending-due-cell { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .pending-due-link-btn {
      display: inline-flex; align-items: center; gap: 3px;
      border: none; background: transparent; padding: 1px 4px; border-radius: 5px; cursor: pointer;
      color: #dc2626; font-weight: 800; font-size: 0.86rem; font-family: inherit;
      text-decoration: underline; text-decoration-style: dashed; text-underline-offset: 3px;
      transition: background 0.14s ease, color 0.14s ease;
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: #b91c1c; }
      &:hover { background: #fef2f2; color: #991b1b; }
    }
    .family-bill-pill {
      display: inline-flex; align-items: center; gap: 3px;
      border: 1px solid #86efac; background: #ecfdf5; color: #166534;
      border-radius: 999px; padding: 1px 7px; font-size: 0.67rem; font-weight: 700;
      cursor: pointer; white-space: nowrap; transition: background 0.14s ease;
      mat-icon { font-size: 12px; width: 12px; height: 12px; color: #15803d; }
      &:hover { background: #dcfce7; border-color: #4ade80; }
    }

    .row-actions { display: inline-flex; align-items: center; gap: 6px; }
    .act-btn {
      height: 29px; line-height: 27px; padding: 0 9px; font-size: 0.74rem; border-radius: 7px;
      mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 3px; }
      &.slip { color: #b91c1c; border-color: #fecaca; background: #fef2f2; }
      &.profile { color: #2563eb; border-color: #bfdbfe; }
      &.fees { color: #0f766e; border-color: #99f6e4; }
    }
    .empty-cell { text-align: center; color: #64748b; padding: 28px 16px !important; font-style: italic; }

    .dialog-footer {
      border-top: 1px solid #e2e8f0; background: #f8fafc; padding: 12px 22px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; flex-shrink: 0;
    }
    .footer-note { font-size: 0.78rem; color: #64748b; font-weight: 500; }
    .footer-actions {
      display: flex; align-items: center; gap: 10px; margin-left: auto; flex-wrap: wrap;
      button mat-icon { font-size: 16px; width: 16px; height: 16px; margin-left: 5px; }
    }
    @media (max-width: 640px) {
      .dialog-header { padding: 12px 14px; }
      .tab-scroll-pane { padding: 14px; }
      .dialog-footer { padding: 10px 14px; }
      .footer-note { display: none; }
    }
  `]
})
export class PendingDuesSnapshotDialogComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private secureRoute = inject(SecureRouteStateService);
  private dialog = inject(MatDialog);
  private dialogRef = inject(MatDialogRef<PendingDuesSnapshotDialogComponent>);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  activeTabIndex = 0;
  snapshot: PendingDuesSnapshotResponse | null = null;
  failedPhotoIds = new Set<string>();

  listLoading = false;
  listLoadedOnce = false;
  rows: PendingDueStudentRow[] = [];
  totalCount = 0;
  filteredPendingTotal = 0;
  page = 1;
  pageSize = 20;
  sortBy: 'pendingDues' | 'studentName' | 'className' | 'overdueDays' = 'pendingDues';
  sortDir: 'asc' | 'desc' = 'desc';

  private fetchTrigger$ = new Subject<void>();
  private subs = new Subscription();

  filterForm: FormGroup = this.fb.group({
    search: [''],
    groupKey: [''],
    ageingFilter: ['all']
  });

  get instituteName(): string { return this.authService.getInstituteName() || 'Institute'; }
  get activeBranchName(): string {
    const selectedId = this.authService.selectedBranchId();
    const branches = this.authService.currentUser()?.branches || [];
    if (!selectedId) return branches.length > 1 ? 'All Campuses Consolidated' : (branches[0]?.name || '');
    return branches.find(b => b.id === selectedId)?.name || '';
  }
  get maxClassDue(): number {
    const list = this.snapshot?.classBreakdown || [];
    return list.length ? Math.max(1, ...list.map(x => x.totalPending)) : 1;
  }
  get hasActiveFilters(): boolean {
    const v = this.filterForm.value;
    return !!(v.search?.trim() || v.groupKey || (v.ageingFilter && v.ageingFilter !== 'all'));
  }

  ngOnInit(): void {
    this.setupPipeline();
    this.loadSnapshot();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  private setupPipeline(): void {
    this.subs.add(
      this.fetchTrigger$.pipe(
        switchMap(() => {
          this.listLoading = true;
          this.cdr.markForCheck();

          let params = new HttpParams()
            .set('page', String(this.page))
            .set('pageSize', String(this.pageSize))
            .set('sortBy', this.sortBy)
            .set('sortDir', this.sortDir);

          const branchId = this.authService.selectedBranchId();
          if (branchId) params = params.set('branchId', branchId);

          const v = this.filterForm.value;
          if (v.search?.trim()) params = params.set('search', v.search.trim());
          if (v.groupKey) params = params.set('groupKey', v.groupKey);
          if (v.ageingFilter && v.ageingFilter !== 'all') params = params.set('ageingFilter', v.ageingFilter);

          return this.http.get<PendingDuesRosterResponse>(`${environment.apiUrl}/dashboard/pending-dues-roster`, { params }).pipe(
            catchError(() => of(null))
          );
        })
      ).subscribe(res => {
        this.listLoading = false;
        this.listLoadedOnce = true;
        if (res) {
          this.rows = res.items || [];
          this.totalCount = res.totalCount || 0;
          this.filteredPendingTotal = res.filteredPendingTotal || 0;
        }
        this.cdr.markForCheck();
      })
    );

    this.subs.add(
      this.filterForm.get('search')!.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => {
        this.page = 1;
        this.fetchTrigger$.next();
      })
    );
    for (const key of ['groupKey', 'ageingFilter']) {
      this.subs.add(
        this.filterForm.get(key)!.valueChanges.pipe(distinctUntilChanged()).subscribe(() => {
          this.page = 1;
          this.fetchTrigger$.next();
        })
      );
    }
  }

  private loadSnapshot(): void {
    this.loading = true;
    let params = new HttpParams();
    const branchId = this.authService.selectedBranchId();
    if (branchId) params = params.set('branchId', branchId);

    this.http.get<PendingDuesSnapshotResponse>(`${environment.apiUrl}/dashboard/pending-dues-snapshot`, { params }).subscribe({
      next: res => {
        this.snapshot = res;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Unable to Load Receivables Snapshot', err?.error?.message || 'Could not load pending dues analytics.', 'danger');
      }
    });
  }

  onTabChange(index: number): void {
    this.activeTabIndex = index;
    if (index === 1 && !this.listLoadedOnce && !this.listLoading) {
      this.fetchTrigger$.next();
    }
  }

  toggleSort(col: 'pendingDues' | 'studentName' | 'className' | 'overdueDays'): void {
    if (this.sortBy === col) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = col;
      this.sortDir = (col === 'pendingDues' || col === 'overdueDays') ? 'desc' : 'asc';
    }
    this.page = 1;
    this.fetchTrigger$.next();
  }

  getSortIcon(col: string): string {
    if (this.sortBy !== col) return 'unfold_more';
    return this.sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.fetchTrigger$.next();
  }

  jumpToClassDues(groupKey: string): void {
    this.filterForm.patchValue({ search: '', groupKey, ageingFilter: 'all' }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.fetchTrigger$.next();
  }

  jumpToRosterWithAgeing(ageingFilter: string): void {
    this.filterForm.patchValue({ search: '', groupKey: '', ageingFilter }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.fetchTrigger$.next();
  }

  filterBySiblingFamily(s: PendingDueStudentRow): void {
    const digits = (s.parentWhatsAppPhone || '').replace(/\D/g, '');
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (!last10) return;
    this.filterForm.patchValue({ search: last10, groupKey: '', ageingFilter: 'all' }, { emitEvent: false });
    this.page = 1;
    this.fetchTrigger$.next();
  }

  getSiblingTooltip(s: PendingDueStudentRow): string {
    const list = (s.siblings || [])
      .map(sib => sib.groupLabel ? `${sib.studentName} (${sib.groupLabel})` : sib.studentName)
      .join(', ');
    return `Family Siblings with Dues: ${list} — Click to filter this family`;
  }

  resetFilters(): void {
    this.filterForm.reset({ search: '', groupKey: '', ageingFilter: 'all' }, { emitEvent: false });
    this.page = 1;
    this.fetchTrigger$.next();
  }

  getPercent(part: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.round((part / total) * 100);
  }

  getInitials(name: string): string {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getPhotoUrl(photo: string): string {
    if (!photo) return '';
    if (photo.startsWith('http://') || photo.startsWith('https://') || photo.startsWith('data:')) return photo;
    return `${environment.apiBaseUrl}${photo.startsWith('/') ? '' : '/'}${photo}`;
  }

  onAvatarError(studentId: string): void { this.failedPhotoIds.add(studentId); }

  getDynamicAvatarIcon(s: PendingDueStudentRow): string {
    const g = (s.gender || '').trim().toLowerCase();
    if (g === 'female' || g === 'girl' || g === 'f') return 'face_3';
    if (g === 'male' || g === 'boy' || g === 'm') return 'face_6';
    return 'person';
  }

  getDynamicAvatarBg(s: PendingDueStudentRow): string {
    const g = (s.gender || '').trim().toLowerCase();
    const hash = Array.from(s.studentName || '').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    if (g === 'female' || g === 'girl' || g === 'f') {
      const list = ['linear-gradient(135deg,#ec4899,#db2777)', 'linear-gradient(135deg,#a855f7,#7e22ce)', 'linear-gradient(135deg,#f43f5e,#e11d48)'];
      return list[hash % list.length];
    }
    if (g === 'male' || g === 'boy' || g === 'm') {
      const list = ['linear-gradient(135deg,#2563eb,#1d4ed8)', 'linear-gradient(135deg,#0ea5e9,#0369a1)', 'linear-gradient(135deg,#0d9488,#0f766e)'];
      return list[hash % list.length];
    }
    return 'linear-gradient(135deg,#64748b,#475569)';
  }

  openDueSlip(s: PendingDueStudentRow, combinedFamily = false): void {
    const slipRef = this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: s.id,
        studentName: s.studentName,
        rollNumber: s.rollNumber || '',
        batchName: s.groupLabel,
        parentWhatsAppPhone: s.parentWhatsAppPhone || '',
        includeAllStudentInvoices: true,
        initialCombinedFamilyMode: combinedFamily,
        instituteName: this.instituteName,
        branchName: this.activeBranchName || this.authService.getCurrentBranchName(),
        autoShareWhatsApp: false
      }
    });

    slipRef.afterClosed().subscribe((res) => {
      if (res === 'COLLECT_NOW') {
        this.openStudentInFees(s);
      }
    });
  }

  openStudent360(s: PendingDueStudentRow): void {
    this.dialog.open(StudentProfile360DialogComponent, {
      width: '1040px', maxWidth: '97vw', maxHeight: '94vh',
      panelClass: 'student-360-modal-container',
      data: { studentId: s.id, studentName: s.studentName }
    });
  }

  openStudentInFees(s: PendingDueStudentRow): void {
    this.dialogRef.close();
    this.secureRoute.navigate(['/fees'], {
      studentId: s.id,
      studentName: s.studentName,
      from: 'dashboard'
    });
  }

  navigateTo(path: string): void {
    this.dialogRef.close();
    this.router.navigate([path]);
  }

  close(): void { this.dialogRef.close(); }
}
