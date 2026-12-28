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

export interface ClassCollectionRow {
  groupKey: string;
  className: string;
  receiptsCount: number;
  cashAmount: number;
  digitalAmount: number;
  totalAmount: number;
}

export interface MonthlyCollectionSnapshotResponse {
  monthLabel: string;
  totalCollected: number;
  totalReceipts: number;
  todayCollected: number;
  todayReceipts: number;
  cashTotal: number;
  cashCount: number;
  upiTotal: number;
  upiCount: number;
  bankTotal: number;
  bankCount: number;
  otherTotal: number;
  otherCount: number;
  averageReceipt: number;
  classBreakdown: ClassCollectionRow[];
}

export interface CollectionReceiptItem {
  id: string;
  studentId: string;
  studentName: string;
  parentName?: string | null;
  parentWhatsAppPhone?: string | null;
  gender?: string | null;
  profilePhoto?: string | null;
  receiptNumber: string;
  invoiceTitle?: string | null;
  amountPaid: number;
  mode: string;
  modeBucket: string;
  referenceNo?: string | null;
  paymentDate: string;
  groupLabel: string;
  groupKey: string;
}

export interface CollectionReceiptsPagedResponse {
  items: CollectionReceiptItem[];
  totalCount: number;
  filteredAmount: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-monthly-collection-snapshot-dialog',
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
            <mat-icon>payments</mat-icon>
          </div>
          <div class="header-text">
            <h2 class="dialog-title">Monthly Collection 360° Snapshot</h2>
            <p class="dialog-subtitle">
              <strong>{{ instituteName }}</strong>
              @if (activeBranchName) { <span> • {{ activeBranchName }}</span> }
              @if (snapshot) { <span> • <strong>{{ snapshot.monthLabel }}</strong></span> }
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
            <p>Loading live monthly collection analytics...</p>
          </div>
        } @else if (snapshot) {
          <mat-tab-group [(selectedIndex)]="activeTabIndex" (selectedIndexChange)="onTabChange($event)" class="snapshot-tabs" animationDuration="180ms">
            <!-- TAB 1: Collection Overview & Mode Split -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">analytics</mat-icon>
                <span>Collection Overview &amp; Mode Split</span>
              </ng-template>

              <div class="tab-scroll-pane">
                <!-- 4 Mini KPI Cards -->
                <div class="kpi-strip">
                  <div class="mini-kpi emerald">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Collected ({{ snapshot.monthLabel }})</span>
                      <mat-icon>account_balance_wallet</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ snapshot.totalCollected | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>{{ snapshot.totalReceipts }} Receipts Issued</span>
                    </div>
                  </div>

                  <div class="mini-kpi blue">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Today's Collection (IST)</span>
                      <mat-icon>today</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ snapshot.todayCollected | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>{{ snapshot.todayReceipts }} Receipts Today</span>
                    </div>
                  </div>

                  <div class="mini-kpi amber">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Cash Counter</span>
                      <mat-icon>local_atm</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ snapshot.cashTotal | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>{{ snapshot.cashCount }} Receipts ({{ getPercent(snapshot.cashTotal, snapshot.totalCollected) }}%)</span>
                    </div>
                  </div>

                  <div class="mini-kpi purple">
                    <div class="mini-kpi-top">
                      <span class="mini-label">Digital (UPI / Bank)</span>
                      <mat-icon>qr_code_2</mat-icon>
                    </div>
                    <div class="mini-value">₹{{ (snapshot.upiTotal + snapshot.bankTotal) | number:'1.0-0' }}</div>
                    <div class="mini-meta">
                      <span>Avg Receipt: ₹{{ snapshot.averageReceipt | number:'1.0-0' }}</span>
                    </div>
                  </div>
                </div>

                <!-- Payment Mode Clickable Filter Chips -->
                <div class="alerts-section">
                  <div class="section-heading">
                    <mat-icon>credit_score</mat-icon>
                    <span>Payment Mode Breakdown</span>
                    <small>(Click any mode to inspect receipts)</small>
                  </div>
                  <div class="alert-chips-row">
                    <button type="button" class="mode-chip cash" (click)="jumpToReceiptsWithMode('cash')">
                      <mat-icon>local_atm</mat-icon>
                      <span>Cash: <strong>₹{{ snapshot.cashTotal | number:'1.0-0' }}</strong> ({{ snapshot.cashCount }})</span>
                    </button>

                    <button type="button" class="mode-chip upi" (click)="jumpToReceiptsWithMode('upi')">
                      <mat-icon>qr_code_scanner</mat-icon>
                      <span>UPI / Online: <strong>₹{{ snapshot.upiTotal | number:'1.0-0' }}</strong> ({{ snapshot.upiCount }})</span>
                    </button>

                    <button type="button" class="mode-chip bank" (click)="jumpToReceiptsWithMode('bank')">
                      <mat-icon>account_balance</mat-icon>
                      <span>Bank / Card / Cheque: <strong>₹{{ snapshot.bankTotal | number:'1.0-0' }}</strong> ({{ snapshot.bankCount }})</span>
                    </button>

                    <button type="button" class="mode-chip today" (click)="jumpToTodayReceipts()">
                      <mat-icon>bolt</mat-icon>
                      <span>Today Only: <strong>₹{{ snapshot.todayCollected | number:'1.0-0' }}</strong> ({{ snapshot.todayReceipts }})</span>
                    </button>
                  </div>
                </div>

                <!-- Class-Wise Collection Breakdown -->
                <div class="strength-section">
                  <div class="section-heading">
                    <mat-icon>school</mat-icon>
                    <span>Class-Wise Collection Breakdown</span>
                    <span class="count-badge">{{ snapshot.classBreakdown.length }} Groups</span>
                  </div>

                  <div class="table-responsive">
                    <table class="snapshot-table">
                      <thead>
                        <tr>
                          <th style="min-width: 175px;">Class / Section</th>
                          <th style="min-width: 170px;">Collection Share</th>
                          <th style="min-width: 95px; text-align: center;">Receipts</th>
                          <th style="min-width: 120px; text-align: right;">Cash (₹)</th>
                          <th style="min-width: 125px; text-align: right;">Digital (₹)</th>
                          <th style="min-width: 130px; text-align: right;">Total (₹)</th>
                          <th style="min-width: 95px; text-align: right;">Drill-Down</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of snapshot.classBreakdown; track row.groupKey) {
                          <tr class="clickable-row" (click)="jumpToClassReceipts(row.groupKey)">
                            <td><strong class="class-name">{{ row.className }}</strong></td>
                            <td>
                              <div class="bar-cell">
                                <div class="bar-track">
                                  <div class="bar-fill" [style.width.%]="getPercent(row.totalAmount, maxClassCollection)"></div>
                                </div>
                                <span class="pct-lbl">{{ getPercent(row.totalAmount, snapshot.totalCollected) }}%</span>
                              </div>
                            </td>
                            <td style="text-align: center;">
                              <span class="rcpt-pill">{{ row.receiptsCount }}</span>
                            </td>
                            <td style="text-align: right;">₹{{ row.cashAmount | number:'1.0-0' }}</td>
                            <td style="text-align: right;">₹{{ row.digitalAmount | number:'1.0-0' }}</td>
                            <td style="text-align: right;">
                              <strong class="paid-amt">₹{{ row.totalAmount | number:'1.0-0' }}</strong>
                            </td>
                            <td style="text-align: right;">
                              <button type="button" mat-stroked-button color="primary" class="view-row-btn"
                                (click)="$event.stopPropagation(); jumpToClassReceipts(row.groupKey)">
                                View <mat-icon>arrow_forward</mat-icon>
                              </button>
                            </td>
                          </tr>
                        }
                        @if (snapshot.classBreakdown.length === 0) {
                          <tr>
                            <td colspan="7" class="empty-cell">No fee receipts recorded yet this month.</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </mat-tab>

            <!-- TAB 2: Server-Side Receipt Register -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-ic">receipt_long</mat-icon>
                <span>Receipt Register ({{ snapshot.totalReceipts }})</span>
              </ng-template>

              <div class="tab-scroll-pane">
                <form [formGroup]="filterForm" class="roster-filter-bar">
                  <mat-form-field appearance="outline" class="filter-search">
                    <mat-label>Search Student, Receipt No, Mobile, UTR...</mat-label>
                    <mat-icon matPrefix>search</mat-icon>
                    <input matInput formControlName="search" placeholder="Type name, receipt no or UTR...">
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
                        <mat-option [value]="c.groupKey">{{ c.className }} ({{ c.receiptsCount }})</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="filter-select">
                    <mat-label>Payment Mode</mat-label>
                    <mat-select formControlName="mode">
                      <mat-option value="all">All Modes</mat-option>
                      <mat-option value="cash">Cash ({{ snapshot.cashCount }})</mat-option>
                      <mat-option value="upi">UPI / Online ({{ snapshot.upiCount }})</mat-option>
                      <mat-option value="bank">Bank / Card / Cheque ({{ snapshot.bankCount }})</mat-option>
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="filter-select">
                    <mat-label>Date Range</mat-label>
                    <mat-select formControlName="dateScope">
                      <mat-option value="month">This Month ({{ snapshot.monthLabel }})</mat-option>
                      <mat-option value="today">Today (IST)</mat-option>
                      <mat-option value="last7">Last 7 Days</mat-option>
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
                    Showing <strong>{{ receipts.length }}</strong> of <strong>{{ totalCount }}</strong> receipts
                    • Filtered Total: <strong class="paid-amt">₹{{ filteredAmount | number:'1.0-0' }}</strong>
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
                          <th class="sortable-th" style="min-width: 220px;" (click)="toggleSort('studentName')">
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
                          <th style="min-width: 195px;">Receipt &amp; Period</th>
                          <th class="sortable-th" style="min-width: 155px;" (click)="toggleSort('paymentDate')">
                            <div class="th-sort-wrap">
                              <span>Date &amp; Time (IST)</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'paymentDate'">{{ getSortIcon('paymentDate') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" style="min-width: 110px;" (click)="toggleSort('mode')">
                            <div class="th-sort-wrap">
                              <span>Mode</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'mode'">{{ getSortIcon('mode') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th text-right" style="min-width: 115px;" (click)="toggleSort('amountPaid')">
                            <div class="th-sort-wrap right">
                              <span>Amount</span>
                              <mat-icon class="sort-ic" [class.active]="sortBy === 'amountPaid'">{{ getSortIcon('amountPaid') }}</mat-icon>
                            </div>
                          </th>
                          <th style="min-width: 140px; text-align: right;">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (r of receipts; track r.id) {
                          <tr>
                            <td>
                              <div class="student-cell">
                                @if (r.profilePhoto && !failedPhotoIds.has(r.studentId)) {
                                  <img [src]="getPhotoUrl(r.profilePhoto)" [alt]="r.studentName" class="stu-avatar-img"
                                    (error)="onAvatarError(r.studentId)" (click)="openStudent360(r)">
                                } @else {
                                  <div class="stu-avatar-dynamic" [style.background]="getDynamicAvatarBg(r)" (click)="openStudent360(r)">
                                    <mat-icon class="avatar-gender-ic">{{ getDynamicAvatarIcon(r) }}</mat-icon>
                                    <span class="avatar-init-badge">{{ getInitials(r.studentName) }}</span>
                                  </div>
                                }
                                <div class="stu-info">
                                  <div class="stu-name">{{ r.studentName }}</div>
                                  @if (r.parentName) { <div class="stu-sub">{{ r.parentName }}</div> }
                                </div>
                              </div>
                            </td>
                            <td><span class="group-pill">{{ r.groupLabel }}</span></td>
                            <td>
                              <div class="rcpt-no">{{ r.receiptNumber }}</div>
                              @if (r.invoiceTitle) { <div class="stu-sub">{{ r.invoiceTitle }}</div> }
                              @if (r.referenceNo) { <div class="ref-sub">Ref: {{ r.referenceNo }}</div> }
                            </td>
                            <td>
                              <div class="date-cell">{{ r.paymentDate | date:'dd MMM yyyy':'Asia/Kolkata' }}</div>
                              <div class="stu-sub">{{ r.paymentDate | date:'hh:mm a':'Asia/Kolkata' }} IST</div>
                            </td>
                            <td>
                              <span class="mode-badge" [class]="r.modeBucket">{{ r.mode }}</span>
                            </td>
                            <td style="text-align: right;">
                              <strong class="paid-amt">₹{{ r.amountPaid | number:'1.0-0' }}</strong>
                            </td>
                            <td style="text-align: right;">
                              <div class="row-actions">
                                <button type="button" mat-stroked-button class="act-btn profile" (click)="openStudent360(r)">
                                  <mat-icon>account_circle</mat-icon> 360°
                                </button>
                                <button type="button" mat-stroked-button class="act-btn fees" (click)="openStudentInFees(r)">
                                  <mat-icon>receipt_long</mat-icon> Fees
                                </button>
                              </div>
                            </td>
                          </tr>
                        }
                        @if (!listLoading && receipts.length === 0) {
                          <tr>
                            <td colspan="7" class="empty-cell">No receipts match the selected filters.</td>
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
            <span>{{ snapshot.monthLabel }} • ₹{{ snapshot.totalCollected | number:'1.0-0' }} across {{ snapshot.totalReceipts }} receipts</span>
          }
        </div>
        <div class="footer-actions">
          <button type="button" mat-stroked-button (click)="navigateTo('/finance/day-book')">
            <span>Open Day Book</span>
            <mat-icon>menu_book</mat-icon>
          </button>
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
      &.emerald { background: linear-gradient(135deg, #ecfdf5 0%, #f8fafc 100%); border-color: #a7f3d0; .mini-kpi-top mat-icon { color: #059669; } .mini-value { color: #065f46; } }
      &.blue { background: linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%); border-color: #bfdbfe; .mini-kpi-top mat-icon { color: #2563eb; } .mini-value { color: #1e3a8a; } }
      &.amber { background: linear-gradient(135deg, #fffbeb 0%, #f8fafc 100%); border-color: #fde68a; .mini-kpi-top mat-icon { color: #d97706; } .mini-value { color: #92400e; } }
      &.purple { background: linear-gradient(135deg, #f5f3ff 0%, #f8fafc 100%); border-color: #ddd6fe; .mini-kpi-top mat-icon { color: #7c3aed; } .mini-value { color: #5b21b6; } }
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
    .mode-chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border-radius: 999px;
      font-size: 0.8rem; font-weight: 600; cursor: pointer; border: 1px solid #cbd5e1; transition: transform 0.12s ease, box-shadow 0.12s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &:hover { transform: translateY(-1px); box-shadow: 0 3px 8px rgba(15, 23, 42, 0.08); }
      &.cash { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
      &.upi { background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
      &.bank { background: #eff6ff; border-color: #93c5fd; color: #1e40af; }
      &.today { background: #f5f3ff; border-color: #c4b5fd; color: #5b21b6; }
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
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #10b981 0%, #059669 100%); }
    .pct-lbl { font-size: 0.73rem; color: #64748b; min-width: 32px; text-align: right; }
    .rcpt-pill { display: inline-block; font-size: 0.74rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: #f1f5f9; color: #334155; }
    .paid-amt { color: #059669; font-weight: 700; white-space: nowrap; }
    .view-row-btn { height: 30px; line-height: 28px; font-size: 0.76rem; padding: 0 10px; border-radius: 8px; mat-icon { font-size: 15px; width: 15px; height: 15px; margin-left: 3px; } }

    .roster-filter-bar {
      display: flex; align-items: center; flex-wrap: wrap; gap: 10px;
      .filter-search { flex: 2 1 240px; }
      .filter-select { flex: 1 1 155px; }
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
    .stu-avatar-img, .stu-avatar-dynamic { width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; cursor: pointer; }
    .stu-avatar-img { object-fit: cover; border: 1.5px solid #cbd5e1; }
    .stu-avatar-dynamic {
      position: relative; color: #ffffff; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
      .avatar-gender-ic { font-size: 19px; width: 19px; height: 19px; }
      .avatar-init-badge {
        position: absolute; bottom: -3px; right: -4px; background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1;
        border-radius: 999px; font-size: 0.55rem; font-weight: 800; line-height: 1; padding: 2px 4px;
      }
    }
    .stu-name { font-weight: 700; color: #0f172a; line-height: 1.25; }
    .stu-sub { font-size: 0.72rem; color: #64748b; }
    .ref-sub { font-size: 0.7rem; color: #2563eb; font-weight: 600; }
    .rcpt-no { font-weight: 700; color: #1e293b; font-size: 0.8rem; }
    .date-cell { font-weight: 600; color: #1e293b; font-size: 0.8rem; white-space: nowrap; }
    .group-pill { font-size: 0.74rem; font-weight: 600; background: #eff6ff; color: #1e40af; padding: 3px 9px; border-radius: 6px; white-space: nowrap; }
    .mode-badge {
      display: inline-block; font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 999px; white-space: nowrap;
      &.cash { background: #fffbeb; color: #92400e; border: 1px solid #fcd34d; }
      &.upi { background: #ecfdf5; color: #065f46; border: 1px solid #6ee7b7; }
      &.bank { background: #eff6ff; color: #1e40af; border: 1px solid #93c5fd; }
      &.other { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }
    }
    .row-actions { display: inline-flex; align-items: center; gap: 6px; }
    .act-btn {
      height: 29px; line-height: 27px; padding: 0 9px; font-size: 0.74rem; border-radius: 7px;
      mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 3px; }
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
export class MonthlyCollectionSnapshotDialogComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private secureRoute = inject(SecureRouteStateService);
  private dialog = inject(MatDialog);
  private dialogRef = inject(MatDialogRef<MonthlyCollectionSnapshotDialogComponent>);
  private authService = inject(AuthService);
  private confirmDialog = inject(ConfirmDialogService);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  activeTabIndex = 0;
  snapshot: MonthlyCollectionSnapshotResponse | null = null;
  failedPhotoIds = new Set<string>();

  listLoading = false;
  listLoadedOnce = false;
  receipts: CollectionReceiptItem[] = [];
  totalCount = 0;
  filteredAmount = 0;
  page = 1;
  pageSize = 20;
  sortBy: 'paymentDate' | 'studentName' | 'className' | 'amountPaid' | 'mode' = 'paymentDate';
  sortDir: 'asc' | 'desc' = 'desc';

  private fetchTrigger$ = new Subject<void>();
  private subs = new Subscription();

  filterForm: FormGroup = this.fb.group({
    search: [''],
    groupKey: [''],
    mode: ['all'],
    dateScope: ['month']
  });

  get instituteName(): string { return this.authService.getInstituteName() || 'Institute'; }
  get activeBranchName(): string {
    const selectedId = this.authService.selectedBranchId();
    const branches = this.authService.currentUser()?.branches || [];
    if (!selectedId) return branches.length > 1 ? 'All Campuses Consolidated' : (branches[0]?.name || '');
    return branches.find(b => b.id === selectedId)?.name || '';
  }
  get maxClassCollection(): number {
    const list = this.snapshot?.classBreakdown || [];
    return list.length ? Math.max(1, ...list.map(x => x.totalAmount)) : 1;
  }
  get hasActiveFilters(): boolean {
    const v = this.filterForm.value;
    return !!(v.search?.trim() || v.groupKey || (v.mode && v.mode !== 'all') || (v.dateScope && v.dateScope !== 'month'));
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
          if (v.mode && v.mode !== 'all') params = params.set('mode', v.mode);
          if (v.dateScope && v.dateScope !== 'month') params = params.set('dateScope', v.dateScope);

          return this.http.get<CollectionReceiptsPagedResponse>(`${environment.apiUrl}/dashboard/monthly-collection-receipts`, { params }).pipe(
            catchError(() => of(null))
          );
        })
      ).subscribe(res => {
        this.listLoading = false;
        this.listLoadedOnce = true;
        if (res) {
          this.receipts = res.items || [];
          this.totalCount = res.totalCount || 0;
          this.filteredAmount = res.filteredAmount || 0;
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
    for (const key of ['groupKey', 'mode', 'dateScope']) {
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

    this.http.get<MonthlyCollectionSnapshotResponse>(`${environment.apiUrl}/dashboard/monthly-collection-snapshot`, { params }).subscribe({
      next: res => {
        this.snapshot = res;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.loading = false;
        this.cdr.markForCheck();
        this.confirmDialog.alert('Unable to Load Collection Snapshot', err?.error?.message || 'Could not load collection analytics.', 'danger');
      }
    });
  }

  onTabChange(index: number): void {
    this.activeTabIndex = index;
    if (index === 1 && !this.listLoadedOnce && !this.listLoading) {
      this.fetchTrigger$.next();
    }
  }

  toggleSort(col: 'paymentDate' | 'studentName' | 'className' | 'amountPaid' | 'mode'): void {
    if (this.sortBy === col) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = col;
      this.sortDir = (col === 'paymentDate' || col === 'amountPaid') ? 'desc' : 'asc';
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

  jumpToClassReceipts(groupKey: string): void {
    this.filterForm.patchValue({ search: '', groupKey, mode: 'all', dateScope: 'month' }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.fetchTrigger$.next();
  }

  jumpToReceiptsWithMode(mode: string): void {
    this.filterForm.patchValue({ search: '', groupKey: '', mode, dateScope: 'month' }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.fetchTrigger$.next();
  }

  jumpToTodayReceipts(): void {
    this.filterForm.patchValue({ search: '', groupKey: '', mode: 'all', dateScope: 'today' }, { emitEvent: false });
    this.page = 1;
    this.activeTabIndex = 1;
    this.fetchTrigger$.next();
  }

  resetFilters(): void {
    this.filterForm.reset({ search: '', groupKey: '', mode: 'all', dateScope: 'month' }, { emitEvent: false });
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

  getDynamicAvatarIcon(r: CollectionReceiptItem): string {
    const g = (r.gender || '').trim().toLowerCase();
    if (g === 'female' || g === 'girl' || g === 'f') return 'face_3';
    if (g === 'male' || g === 'boy' || g === 'm') return 'face_6';
    return 'person';
  }

  getDynamicAvatarBg(r: CollectionReceiptItem): string {
    const g = (r.gender || '').trim().toLowerCase();
    const hash = Array.from(r.studentName || '').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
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

  openStudent360(r: CollectionReceiptItem): void {
    if (!r.studentId) return;
    this.dialog.open(StudentProfile360DialogComponent, {
      width: '1040px', maxWidth: '97vw', maxHeight: '94vh',
      panelClass: 'student-360-modal-container',
      data: { studentId: r.studentId, studentName: r.studentName }
    });
  }

  openStudentInFees(r: CollectionReceiptItem): void {
    this.dialogRef.close();
    this.secureRoute.navigate(['/fees'], {
      studentId: r.studentId,
      studentName: r.studentName,
      from: 'dashboard'
    });
  }

  navigateTo(path: string): void {
    this.dialogRef.close();
    this.router.navigate([path]);
  }

  close(): void { this.dialogRef.close(); }
}
