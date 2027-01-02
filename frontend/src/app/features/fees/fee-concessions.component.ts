import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import {
  FeesService,
  StudentFeeConcession,
  FeeConcessionStats,
  CreateFeeConcessionDto,
  FeeHead,
  FeeMonthExemption,
  MonthExemptionPreview,
  FeeSessionInfo,
  BulkPoorStudentRow,
  StudentDiscountHeadOption,
  BulkApplyStudentDiscountRequest,
  AdmissionOfferCampaign,
  AdmissionOfferAnalytics
} from '../../core/services/fees.service';
import { AdmissionOfferDialogComponent } from './admission-offer-dialog.component';
import { CoachingService, StudentDetail360 } from '../../core/services/coaching.service';
import { SchoolService, SchoolClassDto } from '../../core/services/school.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';

@Component({
  selector: 'app-fee-concessions',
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
    MatProgressSpinnerModule,
    MatPaginatorModule,
    MatSortModule,
    MatTooltipModule,
    MatChipsModule,
    MatCheckboxModule,
    MatDialogModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="page-container">
    
      <!-- Header Section -->
      <div class="header-card">
        <div class="header-content">
          <div class="header-title-wrap">
            <div class="header-icon-box">
              <mat-icon>card_giftcard</mat-icon>
            </div>
            <div>
              <h1 class="header-title">Fee Concessions &amp; Sibling Discounts</h1>
              <p class="header-subtitle">
                Institutional scholarship management, sibling discounts, and fee waiver policies
              </p>
            </div>
          </div>
          <div class="header-actions">
            <button type="button" color="primary" (click)="syncActiveConcessionsToInvoices()" [disabled]="loading || saving" class="action-btn" matButton="filled" matTooltip="Apply active concession / waiver rules onto any already-generated unpaid bills (e.g. Auto-Pilot upcoming months)">
              <mat-icon>sync</mat-icon> Sync Rules to Unpaid Bills
            </button>
            <button type="button" color="primary" (click)="loadData()" [disabled]="loading" class="action-btn" matButton="filled">
              <mat-icon>refresh</mat-icon> Refresh
            </button>
            <button type="button" color="primary" (click)="switchSection('month-waiver')" class="action-btn" matButton="filled" matTooltip="Emergency / Flood Class-Wise Month Fee Waiver & Exemption Lock">
              <mat-icon>shield_moon</mat-icon> Emergency Month Waiver
            </button>
            <button type="button" color="primary" (click)="openAddModal()" class="action-btn" matButton="filled">
              <mat-icon>add</mat-icon> Grant Concession
            </button>
          </div>
        </div>
      </div>
    
      <!-- Single Global Loader per AGENTS.md rule -->
      @if (loading) {
        <mat-progress-bar mode="indeterminate" class="global-progress-bar"></mat-progress-bar>
      }

      <!-- Section Mode Switcher -->
      <div class="section-mode-bar">
        <button
          type="button"
          class="section-pill"
          [class.active]="activeSection === 'concessions'"
          (click)="switchSection('concessions')">
          <mat-icon>card_giftcard</mat-icon>
          <span>Student Concessions &amp; Scholarships ({{ stats?.totalActiveConcessions || 0 }})</span>
        </button>
        <button
          type="button"
          class="section-pill relief"
          [class.active]="activeSection === 'month-waiver'"
          (click)="switchSection('month-waiver')">
          <mat-icon>emergency</mat-icon>
          <span>Emergency / Class-Wise Month Waiver ({{ activeExemptionCount }})</span>
        </button>
        <button
          type="button"
          class="section-pill freeship"
          [class.active]="activeSection === 'bulk-poor-waiver'"
          (click)="switchSection('bulk-poor-waiver')">
          <mat-icon>volunteer_activism</mat-icon>
          <span>Bulk Poor / Free-Ship Waiver ({{ bulkSelectedCount }} Selected)</span>
        </button>
        <button
          type="button"
          class="section-pill offers"
          [class.active]="activeSection === 'admission-offers'"
          (click)="switchSection('admission-offers')">
          <mat-icon>celebration</mat-icon>
          <span>Admission Offers &amp; Early Bird ({{ activeAdmissionOffersCount }})</span>
        </button>
      </div>

      @if (activeSection === 'concessions') {
    
      <!-- KPI Metrics Deck -->
      <div class="kpi-grid">
        <div class="kpi-card total-card">
          <div class="kpi-icon-wrap blue">
            <mat-icon>verified</mat-icon>
          </div>
          <div class="kpi-info">
            <span class="kpi-label">Active Concessions</span>
            <span class="kpi-val">{{ stats?.totalActiveConcessions || 0 }}</span>
          </div>
        </div>
    
        <div class="kpi-card sibling-card">
          <div class="kpi-icon-wrap purple">
            <mat-icon>diversity_3</mat-icon>
          </div>
          <div class="kpi-info">
            <span class="kpi-label">Sibling Discounts</span>
            <span class="kpi-val">{{ stats?.siblingDiscountsActive || 0 }}</span>
          </div>
        </div>
    
        <div class="kpi-card merit-card">
          <div class="kpi-icon-wrap amber">
            <mat-icon>military_tech</mat-icon>
          </div>
          <div class="kpi-info">
            <span class="kpi-label">Merit Scholarships</span>
            <span class="kpi-val">{{ stats?.meritScholarshipsActive || 0 }}</span>
          </div>
        </div>
    
        <div class="kpi-card ews-card">
          <div class="kpi-icon-wrap green">
            <mat-icon>volunteer_activism</mat-icon>
          </div>
          <div class="kpi-info">
            <span class="kpi-label">EWS / RTE Scholars</span>
            <span class="kpi-val">{{ stats?.ewsRteActive || 0 }}</span>
          </div>
        </div>
    
        <div class="kpi-card savings-card">
          <div class="kpi-icon-wrap rose">
            <mat-icon>savings</mat-icon>
          </div>
          <div class="kpi-info">
            <span class="kpi-label">Total Concessions Billed</span>
            <span class="kpi-val font-amount">₹{{ (stats?.totalConcessionAmountBilled || 0) | number:'1.2-2' }}</span>
          </div>
        </div>
      </div>
    
      <!-- Filter Controls Deck (Pure Reactive Forms) -->
      <mat-card class="filter-card">
        <form [formGroup]="filterForm" class="filter-form">
          <div class="filter-row">
            <mat-form-field appearance="outline" class="search-field">
              <mat-label>Search Student or Concession Title</mat-label>
              <input matInput formControlName="searchTerm" placeholder="Search by name, roll, adm no..." />
              <mat-icon matPrefix>search</mat-icon>
              @if (filterForm.get('searchTerm')?.value) {
                <button matSuffix (click)="filterForm.get('searchTerm')?.setValue('')" type="button" mat-icon-button>
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>
    
            <mat-form-field appearance="outline" class="select-field">
              <mat-label>Concession Type</mat-label>
              <mat-select formControlName="concessionType">
                <mat-option value="all">All Concession Categories</mat-option>
                <mat-option value="SiblingDiscount">👨‍👩‍👧 Sibling Discount</mat-option>
                <mat-option value="MeritScholarship">🌟 Merit Scholarship</mat-option>
                <mat-option value="StaffWard">👨‍🏫 Staff Ward Concession</mat-option>
                <mat-option value="EWS_RTE">🤝 EWS / RTE Concession</mat-option>
                <mat-option value="SportsQuota">🏆 Sports Quota</mat-option>
                <mat-option value="SpecialManagement">🎁 Management Discretion</mat-option>
              </mat-select>
            </mat-form-field>

            @if (authService.hasSchoolModule() && schoolClasses.length > 0) {
              <mat-form-field appearance="outline" class="select-field">
                <mat-label>Class</mat-label>
                <mat-select formControlName="classId">
                  <mat-option value="">All Classes</mat-option>
                  @for (cls of schoolClasses; track cls.id) {
                    <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
    
            <mat-form-field appearance="outline" class="select-field">
              <mat-label>Status</mat-label>
              <mat-select formControlName="status">
                <mat-option value="all">All Statuses</mat-option>
                <mat-option value="Active">Active</mat-option>
                <mat-option value="Suspended">Suspended</mat-option>
                <mat-option value="Expired">Expired</mat-option>
              </mat-select>
            </mat-form-field>
    
            <button (click)="resetFilters()" type="button" color="primary" class="reset-btn action-btn" matButton="filled">
              <mat-icon>clear_all</mat-icon> Reset
            </button>
          </div>
        </form>
      </mat-card>
    
      <!-- Concessions Data Table -->
      <mat-card class="table-card">
        <div class="ex-history-header">
          <h3>Student Concessions &amp; Scholarships</h3>
          <span class="ex-count-badge">{{ concessionsTotalCount }} Total Record(s)</span>
        </div>
        <div class="table-responsive">
          @if (concessions.length > 0) {
            <table
              class="custom-table concessions-table"
              matSort
              [matSortActive]="concessionsSortBy"
              [matSortDirection]="concessionsSortDesc ? 'desc' : 'asc'"
              matSortDisableClear
              (matSortChange)="onConcessionsSortChange($event)">
              <thead>
                <tr>
                  <th mat-sort-header="studentName" style="min-width: 220px;">Student</th>
                  <th mat-sort-header="title" style="min-width: 215px;">Concession Policy &amp; Category</th>
                  <th mat-sort-header="discountValue" style="min-width: 190px;">Discount &amp; Fee Head</th>
                  <th mat-sort-header="applicableFrom" style="min-width: 185px;">Validity Window</th>
                  <th mat-sort-header="status" style="min-width: 120px;">Status</th>
                  <th mat-sort-header="approvedBy" style="min-width: 155px;">Approved By</th>
                  <th class="sticky-actions-col" style="text-align: right; min-width: 132px;">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (c of concessions; track c.id) {
                  <tr>
                    <td>
                      <div class="student-cell">
                        <div class="student-avatar">
                          <mat-icon>person</mat-icon>
                        </div>
                        <div class="student-meta">
                          <div class="st-name-line">
                            <span class="st-name">{{ c.studentName }}</span>
                            @if (c.parentName) {
                              <span class="st-parent-inline">({{ c.parentName }})</span>
                            }
                          </div>
                          <span class="st-sub">
                            @if (c.classOrBatchName) {
                              <span class="st-class-pill">{{ c.classOrBatchName }}</span>
                            }
                            @if (c.parentPhone) {
                              <span class="st-phone-pill">
                                <mat-icon>phone</mat-icon>
                                <span>{{ c.parentPhone }}</span>
                              </span>
                            }
                            <span class="st-id-line">
                              Roll: <strong>{{ c.rollNumber }}</strong>
                              @if (c.admissionNumber) {
                                <span> &bull; {{ c.admissionNumber }}</span>
                              }
                            </span>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div class="policy-cell">
                        <span class="concession-title font-bold">{{ c.title }}</span>
                        <span class="badge-cat" [ngClass]="getCategoryBadgeClass(c.concessionType)">
                          {{ getCategoryLabel(c.concessionType) }}
                        </span>
                        @if (c.remarks) {
                          <div class="concession-remarks">{{ c.remarks }}</div>
                        }
                      </div>
                    </td>
                    <td>
                      <div class="benefit-stack">
                        <div class="discount-val-pill">
                          <span class="val font-bold">
                            {{ c.discountMode === 'Percentage' ? (c.discountValue + '% Off') : ('₹' + (c.discountValue | number:'1.2-2') + ' Flat') }}
                          </span>
                        </div>
                        <span class="head-pill" [class.all-heads]="!c.feeHeadName">
                          {{ c.feeHeadName ? c.feeHeadName : 'All Recurring Tuition Heads' }}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div class="validity-wrap">
                        <span class="valid-from">From: <strong>{{ c.applicableFrom | date:'dd MMM yyyy':'Asia/Kolkata' }}</strong></span>
                        @if (c.applicableTo) {
                          <span class="valid-to">Until: <strong>{{ c.applicableTo | date:'dd MMM yyyy':'Asia/Kolkata' }}</strong></span>
                        }
                        @if (!c.applicableTo) {
                          <span class="valid-ongoing">Ongoing (Indefinite)</span>
                        }
                      </div>
                    </td>
                    <td>
                      <span class="status-chip" [ngClass]="{
                        'status-active': c.status === 'Active',
                        'status-suspended': c.status === 'Suspended',
                        'status-expired': c.status === 'Expired'
                      }">
                        <span class="chip-dot"></span>
                        {{ c.status === 'Suspended' ? 'Paused' : c.status }}
                      </span>
                    </td>
                    <td>
                      <div class="approved-wrap">
                        <span class="approved-by">{{ c.approvedBy || 'Administration' }}</span>
                        <span class="created-sub" [appIstDatetime]="c.createdAt" format="date"></span>
                      </div>
                    </td>
                    <td class="sticky-actions-col" style="text-align: right;">
                      <div class="row-actions">
                        <button type="button" class="grid-icon-btn edit" (click)="openEditModal(c)" matTooltip="Edit Rule / Restrict End Date" aria-label="Edit concession">
                          <mat-icon>edit_calendar</mat-icon>
                        </button>
                        <button type="button" class="grid-icon-btn" [class.pause]="c.status === 'Active'" [class.resume]="c.status !== 'Active'" (click)="toggleConcessionStatus(c)" [matTooltip]="c.status === 'Active' ? 'Pause / Restrict Future' : 'Resume Future Bills'" aria-label="Toggle status">
                          <mat-icon>{{ c.status === 'Active' ? 'pause_circle_outline' : 'play_circle_outline' }}</mat-icon>
                        </button>
                        <button type="button" class="grid-icon-btn delete" (click)="deleteConcession(c)" matTooltip="Delete Concession" aria-label="Delete concession">
                          <mat-icon>delete_outline</mat-icon>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            @if (!loading) {
              <div class="empty-state-box">
                <mat-icon class="empty-icon">card_giftcard</mat-icon>
                <h3>No Fee Concessions Found</h3>
                <p>No active scholarship policies or sibling discount records match your current filter selection.</p>
                <button color="primary" (click)="openAddModal()" matButton="filled">
                  <mat-icon>add</mat-icon> Grant First Concession
                </button>
              </div>
            }
          }
        </div>
        <mat-paginator
          [length]="concessionsTotalCount"
          [pageSize]="concessionsPageSize"
          [pageIndex]="concessionsPageIndex"
          [pageSizeOptions]="[10, 20, 50, 100]"
          (page)="onConcessionsPage($event)"
          showFirstLastButtons>
        </mat-paginator>
    
      </mat-card>
      }

      <!-- Section 2: Emergency / Class-Wise Month Fee Waiver & Exemption Lock -->
      @if (activeSection === 'month-waiver') {
        <mat-card class="exemption-builder-card">
          <div class="exemption-header-strip">
            <div class="ex-ic-box">
              <mat-icon>volunteer_activism</mat-icon>
            </div>
            <div>
              <h2 class="ex-title">Class-Wise Emergency / Month Fee Waiver &amp; Exemption Lock</h2>
              <p class="ex-sub">
                Exempt any full month (e.g. Flood, Disaster, Lockdown) or apply partial fee head relief across classes. Automatically locks future invoice generation (Catch-Up &amp; Auto-Pilot) AND handles already-generated or paid invoices!
              </p>
            </div>
          </div>

          <form [formGroup]="exemptionForm" (ngSubmit)="submitMonthExemption()" class="exemption-form-grid">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Exemption Month</mat-label>
              <mat-select formControlName="month">
                @for (m of monthsList; track m.value) {
                  <mat-option [value]="m.value">{{ m.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Exemption Year</mat-label>
              <mat-select formControlName="year">
                @for (y of exemptionYears; track y) {
                  <mat-option [value]="y">{{ y }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Division Scope</mat-label>
                <mat-select formControlName="scopeMode">
                  <mat-option value="all">All Divisions (School + Coaching)</mat-option>
                  <mat-option value="school">School Division Only</mat-option>
                  <mat-option value="coaching">Coaching Division Only</mat-option>
                </mat-select>
              </mat-form-field>
            }

            @if (authService.hasSchoolModule() && exemptionForm.value.scopeMode !== 'coaching') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Target Classes (Blank = All)</mat-label>
                <mat-select formControlName="classIds" multiple>
                  @for (cls of schoolClasses; track cls.id) {
                    <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                  }
                </mat-select>
                <mat-hint>Leave empty to apply across All Classes</mat-hint>
              </mat-form-field>
            }

            @if (authService.hasCoachingModule() && exemptionForm.value.scopeMode !== 'school') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Target Coaching Batch (Optional)</mat-label>
                <mat-select formControlName="batchId">
                  <mat-option value="">All Coaching Batches</mat-option>
                  @for (b of filteredExemptionBatches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}{{ b.className ? ' [' + b.className + ']' : '' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Waiver Coverage Mode</mat-label>
              <mat-select formControlName="waiverScope">
                <mat-option value="FullMonth">100% Complete Month Waiver (Skip &amp; Exempt All Fee Heads)</mat-option>
                <mat-option value="PartialPercent">Partial Percentage Relief (e.g. 50% Concession on Month)</mat-option>
                <mat-option value="SpecificHeads">Specific Fee Heads Only (e.g. Waive Transport or Tuition Only)</mat-option>
              </mat-select>
            </mat-form-field>

            @if (exemptionForm.value.waiverScope !== 'FullMonth') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-span">
                <mat-label>Waiver Percentage (%)</mat-label>
                <input matInput type="number" min="1" max="100" formControlName="discountPercent" placeholder="e.g. 50 or 100" />
              </mat-form-field>
            }

            @if (exemptionForm.value.waiverScope === 'SpecificHeads') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-span">
                <mat-label>Select Fee Heads to Waive</mat-label>
                <mat-select formControlName="feeHeadIds" multiple>
                  @for (fh of feeHeadsList; track fh.id) {
                    <mat-option [value]="fh.id">{{ fh.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            @if (exemptionForm.value.waiverScope === 'FullMonth') {
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-span">
                <mat-label>Existing Unpaid Monthly Bills Action</mat-label>
                <mat-select formControlName="invoiceAction">
                  <mat-option value="CancelUnpaid">Void / Remove Unpaid Invoices for This Month (Recommended)</mat-option>
                  <mat-option value="WaiveToZero">Keep Invoices Visible with ₹0 Waived Balance</mat-option>
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-span reason-span">
              <mat-label>Official Emergency / Exemption Reason</mat-label>
              <input matInput formControlName="reason" placeholder="e.g. Flood Emergency Fee Exemption / Disaster Relief" />
              @if (exemptionForm.get('reason')?.hasError('required') && exemptionForm.get('reason')?.touched) {
                <mat-error>Reason is required for audit &amp; parent Fee Card display</mat-error>
              }
            </mat-form-field>

            <div class="adv-check-row">
              <mat-checkbox formControlName="creditPaidToAdvance" color="primary">
                <strong>Credit Already-Paid Students to Advance Wallet</strong>
                <span class="adv-check-sub"> (If parents already paid this month, refund waived amount to their Advance Wallet so next month auto-adjusts)</span>
              </mat-checkbox>
            </div>

            <!-- Live Impact Preview Strip -->
            @if (exemptionPreview) {
              <div class="exemption-preview-box">
                <div class="ep-stat">
                  <span class="ep-lbl">Eligible Students</span>
                  <strong class="ep-val">{{ exemptionPreview.eligibleStudentsCount }}</strong>
                </div>
                <div class="ep-stat warn">
                  <span class="ep-lbl">Unpaid Bills to {{ exemptionForm.value.waiverScope === 'FullMonth' && exemptionForm.value.invoiceAction === 'CancelUnpaid' ? 'Void/Remove' : 'Waive' }}</span>
                  <strong class="ep-val">{{ exemptionPreview.unpaidMonthlyInvoicesCount }} (₹{{ exemptionPreview.unpaidMonthlyAmount | number:'1.0-0' }})</strong>
                </div>
                <div class="ep-stat ok">
                  <span class="ep-lbl">Paid Bills &rarr; Advance Credit</span>
                  <strong class="ep-val">{{ exemptionPreview.paidOrPartialInvoicesCount }} (₹{{ exemptionPreview.refundableToAdvanceAmount | number:'1.0-0' }})</strong>
                </div>
                @if (exemptionPreview.consolidatedInvoicesAffectedCount > 0) {
                  <div class="ep-stat">
                    <span class="ep-lbl">Consolidated Bills Adjusted</span>
                    <strong class="ep-val">{{ exemptionPreview.consolidatedInvoicesAffectedCount }}</strong>
                  </div>
                }
                @if (exemptionPreview.alreadyExemptedMatchesCount > 0) {
                  <div class="ep-stat alert">
                    <span class="ep-lbl">Prior Active Rules (Will Replace)</span>
                    <strong class="ep-val">{{ exemptionPreview.alreadyExemptedMatchesCount }}</strong>
                  </div>
                }
              </div>
            }

            <div class="exemption-submit-row">
              <button
                type="submit"
                color="primary"
                class="action-btn"
                matButton="filled"
                [disabled]="exemptionForm.invalid || saving || (exemptionForm.value.waiverScope === 'SpecificHeads' && !(exemptionForm.value.feeHeadIds?.length))">
                <mat-icon>shield_moon</mat-icon>
                <span>{{ saving ? 'Applying Month Waiver...' : 'Apply Emergency Month Waiver & Lock' }}</span>
              </button>
            </div>
          </form>
        </mat-card>

        <!-- Exemption History & Revert Table -->
        <mat-card class="table-card">
          <div class="ex-history-header">
            <h3>Month Exemption Locks &amp; Relief History</h3>
            <span class="ex-count-badge">{{ exemptionsTotalCount }} Matching ({{ activeExemptionCount }} Active)</span>
          </div>

          <form [formGroup]="exemptionFilterForm" class="filter-form table-sub-filter">
            <div class="filter-row">
              <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
                <mat-label>Search Reason, Class, Batch or Creator</mat-label>
                <input matInput formControlName="search" placeholder="Search emergency reason, class, year..." />
                <mat-icon matPrefix>search</mat-icon>
                @if (exemptionFilterForm.get('search')?.value) {
                  <button matSuffix (click)="exemptionFilterForm.get('search')?.setValue('')" type="button" mat-icon-button>
                    <mat-icon>close</mat-icon>
                  </button>
                }
              </mat-form-field>

              <mat-form-field appearance="outline" class="select-field" subscriptSizing="dynamic">
                <mat-label>Year</mat-label>
                <mat-select formControlName="year">
                  <mat-option value="">All Years</mat-option>
                  @for (y of availableExemptionFilterYears; track y) {
                    <mat-option [value]="y">{{ y }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" class="select-field" subscriptSizing="dynamic">
                <mat-label>Coverage Mode</mat-label>
                <mat-select formControlName="waiverScope">
                  <mat-option value="all">All Coverage Modes</mat-option>
                  <mat-option value="FullMonth">Full Month Waiver</mat-option>
                  <mat-option value="PartialPercent">Partial % Relief</mat-option>
                  <mat-option value="SpecificHeads">Specific Fee Heads</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" class="select-field" subscriptSizing="dynamic">
                <mat-label>Status</mat-label>
                <mat-select formControlName="status">
                  <mat-option value="all">All Statuses</mat-option>
                  <mat-option value="Active">Locked (Active)</mat-option>
                  <mat-option value="Reverted">Reverted</mat-option>
                </mat-select>
              </mat-form-field>

              <button type="button" color="primary" class="reset-btn action-btn" matButton="filled" (click)="resetExemptionFilters()">
                <mat-icon>clear_all</mat-icon> Reset
              </button>
            </div>
          </form>

          <div class="table-responsive">
            @if (monthExemptions.length > 0) {
              <table
                class="custom-table"
                matSort
                [matSortActive]="exemptionsSortBy"
                [matSortDirection]="exemptionsSortDesc ? 'desc' : 'asc'"
                matSortDisableClear
                (matSortChange)="onExemptionsSortChange($event)">
                <thead>
                  <tr>
                    <th mat-sort-header="period" style="min-width: 135px;">Period</th>
                    <th mat-sort-header="className" style="min-width: 185px;">Classes / Scope</th>
                    <th mat-sort-header="discountPercent" style="min-width: 165px;">Relief Coverage</th>
                    <th mat-sort-header="reason" style="min-width: 220px;">Official Reason</th>
                    <th mat-sort-header="totalWaivedAmount" style="min-width: 185px;">Impact &amp; Wallet Credit</th>
                    <th mat-sort-header="createdAt" style="min-width: 160px;">Created (IST)</th>
                    <th mat-sort-header="isActive" style="min-width: 140px;">Status</th>
                    <th class="sticky-actions-col" style="text-align: right; min-width: 130px;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (ex of monthExemptions; track ex.id) {
                    <tr [class.suspended-row]="!ex.isActive">
                      <td><strong>{{ ex.periodLabel }}</strong></td>
                      <td>
                        <div class="student-name">{{ ex.className || 'All School Classes' }}</div>
                        <div class="student-meta">
                          {{ ex.branchName || 'Active Campus' }}
                          @if (ex.batchName) { &bull; {{ ex.batchName }} }
                        </div>
                      </td>
                      <td>
                        <span class="discount-badge">{{ ex.discountPercent }}% &bull; {{ ex.waiverScope }}</span>
                      </td>
                      <td>{{ ex.reason }}</td>
                      <td>
                        <div class="student-name">{{ ex.affectedInvoicesCount }} Inv &bull; ₹{{ ex.totalWaivedAmount | number:'1.0-0' }} Waived</div>
                        @if (ex.advanceCreditedStudentsCount > 0) {
                          <div class="student-meta">{{ ex.advanceCreditedStudentsCount }} Paid Student(s) Credited</div>
                        }
                      </td>
                      <td>
                        <span [appIstDatetime]="ex.createdAt" format="shortDatetime"></span>
                      </td>
                      <td>
                        <span class="status-pill" [class.active]="ex.isActive" [class.suspended]="!ex.isActive">
                          <span class="dot"></span>
                          {{ ex.isActive ? 'Locked (Active)' : 'Reverted' }}
                        </span>
                      </td>
                      <td class="sticky-actions-col" style="text-align: right;">
                        @if (ex.isActive) {
                          <button type="button" color="warn" class="action-btn" matButton="filled" (click)="revertMonthExemption(ex)">
                            <mat-icon>undo</mat-icon> Revert
                          </button>
                        } @else {
                          <span class="text-muted">Reverted by {{ ex.revertedBy || 'Admin' }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else {
              @if (!loading) {
                <div class="empty-state-box">
                  <mat-icon class="empty-icon">verified_user</mat-icon>
                  <h3>No Emergency Month Exemptions Found</h3>
                  <p>No month exemption records match your search/filter selection, or none have been configured yet.</p>
                </div>
              }
            }
          </div>
          <mat-paginator
            [length]="exemptionsTotalCount"
            [pageSize]="exemptionsPageSize"
            [pageIndex]="exemptionsPageIndex"
            [pageSizeOptions]="[10, 20, 50, 100]"
            (page)="onExemptionsPage($event)"
            showFirstLastButtons>
          </mat-paginator>
        </mat-card>
      }

      @if (activeSection === 'bulk-poor-waiver') {
        <mat-card class="exemption-builder-card">
          <div class="exemption-header-strip bulk-freeship-strip">
            <div class="ex-ic-box bulk-ic">
              <mat-icon>volunteer_activism</mat-icon>
            </div>
            <div>
              <h2 class="ex-title">Bulk Poor / Free-Ship Student Fee Waiver</h2>
              <p class="ex-sub">
                Select multiple poor or scholarship students across a Class / Batch and waive or remove a specific Fee Head (e.g. School Tuition Fee)
                for all pending Apr–Dec bills and upcoming months in 1 click. Fee Heads Master remains 100% unchanged for other students!
              </p>
            </div>
          </div>

          <!-- Roster Filter Bar -->
          <form [formGroup]="bulkFilterForm" class="exemption-form-grid">
            @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Division Scope</mat-label>
                <mat-select formControlName="scopeMode">
                  <mat-option value="all">All Divisions (Hybrid)</mat-option>
                  <mat-option value="school">School Division Only</mat-option>
                  <mat-option value="coaching">Coaching Division Only</mat-option>
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Class (कक्षा)</mat-label>
              <mat-select formControlName="classId">
                <mat-option value="">All Classes</mat-option>
                @for (cls of schoolClasses; track cls.id) {
                  <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            @if (authService.hasCoachingModule()) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Coaching Batch</mat-label>
                <mat-select formControlName="batchId">
                  <mat-option value="">All Batches</mat-option>
                  @for (b of filteredBulkBatches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}{{ b.className ? ' [' + b.className + ']' : '' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Target Fee Head to Waive</mat-label>
              <mat-select formControlName="feeHeadId">
                <mat-option value="">All Recurring Heads (General)</mat-option>
                @for (h of bulkFeeHeads; track h.feeHeadId || h.headName) {
                  <mat-option [value]="h.feeHeadId || ''">
                    {{ h.headName }}
                    @if (h.currentAmount > 0) { (Master ₹{{ h.currentAmount | number:'1.0-0' }}/mo) }
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Fee / Concession Status</mat-label>
              <mat-select formControlName="ruleStatus">
                <mat-option value="all">All Students</mat-option>
                <mat-option value="withDues">Only With Pending Dues</mat-option>
                <mat-option value="withRules">Already Has Active Concession</mat-option>
                <mat-option value="noRules">No Concession Assigned Yet</mat-option>
              </mat-select>
            </mat-form-field>

            <div class="bulk-filter-reset-wrap">
              <button type="button" color="primary" matButton="filled" class="action-btn bulk-reset-btn" (click)="resetBulkFilters()">
                <mat-icon>clear_all</mat-icon> Reset Roster Filters
              </button>
            </div>

            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="full-span">
              <mat-label>Search Student (Name, Roll, Admission No, Parent / Mobile)</mat-label>
              <input matInput formControlName="search" placeholder="Type student name, SR/Adm No, or parent mobile..." />
              <mat-icon matPrefix>search</mat-icon>
              @if (bulkFilterForm.get('search')?.value) {
                <button matSuffix (click)="bulkFilterForm.get('search')?.setValue('')" type="button" mat-icon-button>
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>
          </form>

          <!-- Waiver Configuration Deck -->
          <form [formGroup]="bulkActionForm" class="bulk-config-panel" (ngSubmit)="applyBulkPoorWaiver()">
            <div class="bulk-preset-row">
              <span class="bulk-lbl">Waiver Type:</span>
              <div class="bulk-pills">
                <button
                  type="button"
                  class="bulk-pill"
                  [class.active]="bulkActionForm.value.waiverPreset === 'FullFree'"
                  (click)="setBulkPreset('FullFree')">
                  <mat-icon>volunteer_activism</mat-icon>
                  <span>100% Free (Poor / EWS)</span>
                </button>
                <button
                  type="button"
                  class="bulk-pill"
                  [class.active]="bulkActionForm.value.waiverPreset === 'FlatAmount'"
                  (click)="setBulkPreset('FlatAmount')">
                  <mat-icon>currency_rupee</mat-icon>
                  <span>Flat Discount (₹ Off / mo)</span>
                </button>
                <button
                  type="button"
                  class="bulk-pill"
                  [class.active]="bulkActionForm.value.waiverPreset === 'Percent'"
                  (click)="setBulkPreset('Percent')">
                  <mat-icon>percent</mat-icon>
                  <span>Percentage (% Off)</span>
                </button>
              </div>
            </div>

            <div class="exemption-form-grid">
              @if (bulkActionForm.value.waiverPreset !== 'FullFree') {
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ bulkActionForm.value.waiverPreset === 'Percent' ? 'Discount Percentage (%)' : 'Flat Discount Amount (₹/mo)' }}</mat-label>
                  <input matInput type="number" min="1" formControlName="discountValue" />
                </mat-form-field>
              }

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Concession Category</mat-label>
                <mat-select formControlName="concessionType">
                  <mat-option value="EWS_RTE">EWS / Financial Relief (Poor Student)</mat-option>
                  <mat-option value="SpecialManagement">Management Fee Concession</mat-option>
                  <mat-option value="MeritScholarship">Merit Scholarship</mat-option>
                  <mat-option value="StaffWard">Staff Ward / Teacher Child</mat-option>
                  <mat-option value="SiblingDiscount">Sibling Discount</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Concession Policy Title</mat-label>
                <input matInput formControlName="title" placeholder="e.g. Poor / Free-Ship Tuition Waiver" />
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Unpaid Pending Bills (Apr–Dec) Mode</mat-label>
                <mat-select formControlName="pendingBillMode">
                  <mat-option value="RemoveHead" [disabled]="!canBulkRemoveHead">Remove Fee Head Completely (Only for 100% Free)</mat-option>
                  <mat-option value="ConcessionItem">Keep Fee Head &amp; Show Concession (-₹)</mat-option>
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Application Scope</mat-label>
                <mat-select formControlName="applicationScope">
                  <mat-option value="PendingAndFuture">Pending Unpaid Bills + All Future Months</mat-option>
                  <mat-option value="SelectedPendingInvoices">Pending Unpaid Bills Only (One-Time)</mat-option>
                  <mat-option value="FutureOnly">Future Months Only</mat-option>
                </mat-select>
              </mat-form-field>

              @if (bulkActionForm.value.applicationScope !== 'SelectedPendingInvoices') {
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                  <mat-label>Future Billing Validity</mat-label>
                  <mat-select formControlName="validityMode">
                    <mat-option value="ongoing">Ongoing (Jan, Feb, Mar... Auto)</mat-option>
                    @if (bulkCurrentSessionEnd) {
                      <mat-option value="sessionEnd">Till Session End ({{ bulkSessionLabel }})</mat-option>
                    }
                    <mat-option value="custom">Restrict Until Custom Date</mat-option>
                  </mat-select>
                </mat-form-field>

                @if (bulkActionForm.value.validityMode === 'custom') {
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Valid From</mat-label>
                    <input matInput type="date" formControlName="applicableFrom" />
                  </mat-form-field>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Restrict / Stop After</mat-label>
                    <input matInput type="date" formControlName="applicableTo" />
                  </mat-form-field>
                }
              }

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Approved By</mat-label>
                <input matInput formControlName="approvedBy" />
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Remarks / Notes</mat-label>
                <input matInput formControlName="remarks" placeholder="e.g. Approved for poor student free-ship" />
              </mat-form-field>
            </div>

            <div class="bulk-submit-bar">
              <div class="bulk-sel-summary">
                <strong>{{ bulkSelectedCount }}</strong> of {{ bulkStudents.length }} student(s) checked
                @if (bulkSelectedPendingDue > 0) {
                  &bull; Pending Dues across checked: <strong>₹{{ bulkSelectedPendingDue | number:'1.0-0' }}</strong>
                }
              </div>
              <button
                type="submit"
                color="primary"
                matButton="filled"
                class="action-btn"
                [disabled]="saving || loading || bulkSelectedCount === 0 || bulkActionForm.invalid || (bulkActionForm.value.waiverPreset !== 'FullFree' && !(bulkActionForm.value.discountValue > 0))">
                <mat-icon>check_circle</mat-icon>
                <span>{{ saving ? 'Applying Bulk Waiver...' : ('Apply Waiver to ' + bulkSelectedCount + ' Student(s)') }}</span>
              </button>
            </div>
          </form>
        </mat-card>

        <!-- Selectable Students Roster Table -->
        <mat-card class="table-card">
          <div class="ex-history-header">
            <div>
              <h3>Students Roster ({{ bulkTotalCount }} Found &bull; Showing {{ bulkStudents.length }} on Page)</h3>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="toggleSelectAllBulkStudents(true)" [disabled]="bulkStudents.length === 0">
                <mat-icon>select_all</mat-icon> Select Page ({{ bulkStudents.length }})
              </button>
              <button type="button" color="primary" matButton="filled" class="action-btn" (click)="toggleSelectAllBulkStudents(false)" [disabled]="bulkSelectedCount === 0">
                <mat-icon>clear_all</mat-icon> Clear ({{ bulkSelectedCount }})
              </button>
            </div>
          </div>

          <div class="roster-legend-strip">
            <span class="legend-item high"><span class="l-dot"></span> 4+ Unpaid Bills (High Pending)</span>
            <span class="legend-item warn"><span class="l-dot"></span> 1–3 Unpaid Bills (Due)</span>
            <span class="legend-item clear"><span class="l-dot"></span> Zero Dues (All Paid)</span>
            <span class="legend-item active-rule"><span class="l-dot"></span> Active Concession / Free-Ship</span>
            <span class="legend-item no-rule"><span class="l-dot"></span> No Waiver Yet = 100% Full Normal Fee</span>
          </div>

          <div class="table-responsive">
            @if (bulkStudents.length > 0) {
              <table
                class="custom-table"
                matSort
                [matSortActive]="bulkSortBy"
                [matSortDirection]="bulkSortDesc ? 'desc' : 'asc'"
                matSortDisableClear
                (matSortChange)="onBulkSortChange($event)">
                <thead>
                  <tr>
                    <th style="width: 48px;">
                      <mat-checkbox
                        color="primary"
                        [checked]="isAllBulkSelected"
                        [indeterminate]="isSomeBulkSelected"
                        (change)="toggleSelectAllBulkStudents($event.checked)">
                      </mat-checkbox>
                    </th>
                    <th mat-sort-header="studentName" style="min-width: 210px;">Student</th>
                    <th mat-sort-header="className" style="min-width: 155px;">Class / Division</th>
                    <th mat-sort-header="parentName" style="min-width: 170px;">Guardian &amp; Mobile</th>
                    <th mat-sort-header="activeHeadRate" style="min-width: 150px;">Selected Head Rate</th>
                    <th mat-sort-header="totalPendingDue" style="min-width: 165px;">Unpaid Bills &amp; Due</th>
                    <th style="min-width: 200px;">Active Concessions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (st of bulkStudents; track st.studentId) {
                    <tr [class.bulk-row-selected]="isBulkStudentSelected(st.studentId)" (click)="toggleBulkStudent(st.studentId, !isBulkStudentSelected(st.studentId))" style="cursor: pointer;">
                      <td (click)="$event.stopPropagation()">
                        <mat-checkbox
                          color="primary"
                          [checked]="isBulkStudentSelected(st.studentId)"
                          (change)="toggleBulkStudent(st.studentId, $event.checked)">
                        </mat-checkbox>
                      </td>
                      <td>
                        <div class="student-name">{{ st.studentName }}</div>
                        <div class="student-meta">Roll: {{ st.rollNumber }} @if (st.admissionNumber) { &bull; Adm: {{ st.admissionNumber }} }</div>
                      </td>
                      <td>
                        <div class="student-name">{{ st.className || 'N/A' }} @if (st.sectionName) { ({{ st.sectionName }}) }</div>
                        @if (st.batchName) {
                          <div class="student-meta">{{ st.batchName }}</div>
                        }
                      </td>
                      <td>
                        <div class="student-name">{{ st.parentName || '—' }}</div>
                        <div class="student-meta">{{ st.parentPhone || '—' }}</div>
                      </td>
                      <td>
                        @if (st.activeHeadRate > 0) {
                          <span class="bulk-rate-chip" matTooltip="Monthly rate charged to this student for the selected fee head">
                            ₹{{ st.activeHeadRate | number:'1.0-0' }}/mo
                          </span>
                        } @else {
                          <span class="bulk-rate-chip muted">All / Var</span>
                        }
                      </td>
                      <td>
                        @if (st.pendingInvoicesCount > 0 || st.totalPendingDue > 0) {
                          <div class="bulk-due-badge"
                            [class.high]="st.pendingInvoicesCount >= 4 || st.totalPendingDue >= 2000"
                            [class.warn]="st.pendingInvoicesCount < 4 && st.totalPendingDue < 2000"
                            [matTooltip]="st.pendingInvoicesCount + ' unpaid fee invoice(s) totaling ₹' + (st.totalPendingDue | number:'1.0-0')">
                            <span class="due-top-line">
                              <span class="due-dot"></span>
                              <strong>{{ st.pendingInvoicesCount }} Pending</strong>
                            </span>
                            <span class="due-amt-line">Due: ₹{{ st.totalPendingDue | number:'1.0-0' }}</span>
                          </div>
                        } @else {
                          <span class="bulk-due-badge clear" matTooltip="All generated invoices are fully paid">
                            <span class="due-top-line"><span class="due-dot"></span><strong>All Paid (₹0 Due)</strong></span>
                          </span>
                        }
                      </td>
                      <td>
                        @if (st.existingRuleSummaries.length > 0) {
                          <div class="bulk-concession-stack">
                            @for (r of st.existingRuleSummaries; track r) {
                              <span class="bulk-concession-pill"
                                [class.paused]="r.includes('(Paused)')"
                                [class.active]="!r.includes('(Paused)')"
                                [matTooltip]="r.includes('(Paused)') ? 'Concession rule is paused for upcoming bills' : 'Discount rule is active on this student'">
                                <span class="c-dot"></span>
                                <span>{{ r }}</span>
                              </span>
                            }
                          </div>
                        } @else {
                          <div class="bulk-no-waiver-wrap" matTooltip="No concession or free-ship rule applied yet — full normal fees are applicable">
                            <span class="bulk-concession-pill none">
                              <span class="c-dot"></span>
                              <span>No Waiver</span>
                            </span>
                            <span class="no-waiver-sub">Full Normal Fee</span>
                          </div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else {
              @if (!loading) {
                <div class="empty-state-box">
                  <mat-icon class="empty-icon">person_search</mat-icon>
                  <h3>No Students Match Filters</h3>
                  <p>Select a Class, Batch, or clear the search box to view students.</p>
                </div>
              }
            }
          </div>
          <mat-paginator
            [length]="bulkTotalCount"
            [pageSize]="bulkPageSize"
            [pageIndex]="bulkPageIndex"
            [pageSizeOptions]="[10, 20, 50, 100]"
            (page)="onBulkPage($event)"
            showFirstLastButtons>
          </mat-paginator>
        </mat-card>
      }

      @if (activeSection === 'admission-offers') {
        <mat-card class="exemption-builder-card">
          <div class="exemption-header-strip offers-strip">
            <div class="ex-ic-box offers-ic">
              <mat-icon>celebration</mat-icon>
            </div>
            <div style="flex: 1;">
              <h2 class="ex-title">Dynamic Admission Offers &amp; Early Bird Schemes</h2>
              <p class="ex-sub">
                Create Date-Range Free Admission drives, Phase-Wise Countdown Slabs (Jan 100% ➔ Feb 50%), or First N Months Fee Free offers.
                Active schemes auto-sync on the New Admission screen without altering Master Fee Matrix!
              </p>
            </div>
            <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openAdmissionOfferDialog(null)">
              <mat-icon>add</mat-icon> Create Admission Offer
            </button>
          </div>

          <div class="kpi-grid">
            <mat-card class="kpi-card">
              <div class="kpi-icon-wrap blue"><mat-icon>campaign</mat-icon></div>
              <div class="kpi-info">
                <span class="kpi-label">Active Schemes</span>
                <strong class="kpi-val">{{ offerAnalytics?.activeCampaigns ?? activeAdmissionOffersCount }}</strong>
              </div>
            </mat-card>
            <mat-card class="kpi-card">
              <div class="kpi-icon-wrap green"><mat-icon>inventory_2</mat-icon></div>
              <div class="kpi-info">
                <span class="kpi-label">Total Configured</span>
                <strong class="kpi-val">{{ offerAnalytics?.totalCampaigns ?? admissionOffers.length }}</strong>
              </div>
            </mat-card>
            <mat-card class="kpi-card">
              <div class="kpi-icon-wrap purple"><mat-icon>how_to_reg</mat-icon></div>
              <div class="kpi-info">
                <span class="kpi-label">Admissions Redeemed</span>
                <strong class="kpi-val">{{ offerAnalytics?.totalRedemptions ?? 0 }}</strong>
              </div>
            </mat-card>
            <mat-card class="kpi-card">
              <div class="kpi-icon-wrap amber"><mat-icon>savings</mat-icon></div>
              <div class="kpi-info">
                <span class="kpi-label">First-Bill Concession Value</span>
                <strong class="kpi-val">₹{{ (offerAnalytics?.totalEstimatedSavings ?? 0) | number:'1.0-0' }}</strong>
              </div>
            </mat-card>
          </div>
        </mat-card>

        <mat-card class="table-card">
          <div class="ex-history-header">
            <h3>Configured Admission Offer Campaigns ({{ admissionOffers.length }})</h3>
            <span class="ex-count-badge">All 3 Dynamic Approaches Supported</span>
          </div>
          <div class="table-responsive">
            @if (admissionOffers.length > 0) {
              <table class="custom-table">
                <thead>
                  <tr>
                    <th style="min-width: 185px;">Scheme &amp; Approach</th>
                    <th style="min-width: 165px;">Validity Window (IST)</th>
                    <th style="min-width: 225px;">Slabs &amp; Fee Head Rules</th>
                    <th style="min-width: 130px;">Scope &amp; Seats</th>
                    <th style="min-width: 95px;">Status</th>
                    <th class="sticky-actions-col" style="text-align: right; min-width: 132px;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (camp of admissionOffers; track camp.id) {
                    <tr [class.suspended-row]="!camp.isActive">
                      <td>
                        <div class="student-name">{{ camp.title }}</div>
                        <div class="student-meta">
                          <span class="offer-approach-pill" [attr.data-approach]="camp.approachType">
                            {{ getApproachLabel(camp.approachType) }}
                          </span>
                          @if (camp.promoCode) {
                            &bull; Code: <strong>{{ camp.promoCode }}</strong>
                          }
                        </div>
                      </td>
                      <td>
                        <div class="student-name">
                          <span [appIstDatetime]="camp.offerStartDate" format="date"></span> &rarr;
                          <span [appIstDatetime]="camp.offerEndDate" format="date"></span>
                        </div>
                        <div class="student-meta">{{ camp.branchName || 'All Campuses' }}</div>
                      </td>
                      <td>
                        <div class="offer-slabs-stack">
                          @for (sl of camp.slabs; track sl.id) {
                            <div class="offer-slab-mini">
                              <strong>{{ sl.slabName }}:</strong>
                              {{ sl.discountMode === 'Percentage' ? sl.discountValue + '% Off' : '₹' + sl.discountValue + ' Off' }}
                              on <em>{{ sl.feeHeadName || 'All Academic Heads' }}</em>
                              ({{ sl.durationScope === 'FirstNMonths' ? ('First ' + sl.freeMonthsCount + ' Mo') : sl.durationScope }})
                            </div>
                          }
                        </div>
                      </td>
                      <td>
                        <div class="student-name">{{ camp.scopeMode | uppercase }} Division</div>
                        <div class="student-meta">
                          Redeemed: <strong>{{ camp.redeemedCount }}</strong>
                          @if (camp.maxSeatsLimit) { / {{ camp.maxSeatsLimit }} Seats }
                          @else { (Unlimited) }
                        </div>
                      </td>
                      <td>
                        <span class="status-pill" [class.active]="camp.isActive" [class.suspended]="!camp.isActive">
                          <span class="dot"></span>
                          {{ camp.isActive ? 'Active' : 'Paused' }}
                        </span>
                      </td>
                      <td class="sticky-actions-col" style="text-align: right;">
                        <div class="row-actions">
                          <button type="button" class="grid-icon-btn edit" matTooltip="Edit Offer Scheme" aria-label="Edit offer" (click)="openAdmissionOfferDialog(camp)">
                            <mat-icon>edit</mat-icon>
                          </button>
                          <button type="button" class="grid-icon-btn" [class.pause]="camp.isActive" [class.resume]="!camp.isActive" [matTooltip]="camp.isActive ? 'Pause Scheme' : 'Activate Scheme'" aria-label="Toggle offer status" (click)="toggleAdmissionOffer(camp)">
                            <mat-icon>{{ camp.isActive ? 'pause_circle_outline' : 'play_circle_outline' }}</mat-icon>
                          </button>
                          <button type="button" class="grid-icon-btn delete" matTooltip="Delete Offer Scheme" aria-label="Delete offer" (click)="deleteAdmissionOffer(camp)">
                            <mat-icon>delete_outline</mat-icon>
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else {
              @if (!loading) {
                <div class="empty-state-box">
                  <mat-icon class="empty-icon">celebration</mat-icon>
                  <h3>No Admission Offer Schemes Yet</h3>
                  <p>Create your first Date-Range Free Admission, Phase-Wise Countdown, or First N Months Free scheme to auto-apply during student admissions.</p>
                  <button type="button" color="primary" matButton="filled" class="action-btn" (click)="openAdmissionOfferDialog(null)">
                    <mat-icon>add</mat-icon> Create Admission Offer
                  </button>
                </div>
              }
            }
          </div>
        </mat-card>

        @if ((offerAnalytics?.recentRedemptions?.length || 0) > 0) {
          <mat-card class="table-card">
            <div class="ex-history-header">
              <h3>Recent Admission Offer Redemptions ({{ offerAnalytics?.totalRedemptions || 0 }})</h3>
              <span class="ex-count-badge">Audit Trail</span>
            </div>
            <div class="table-responsive">
              <table class="custom-table">
                <thead>
                  <tr>
                    <th style="min-width: 190px;">Student</th>
                    <th style="min-width: 210px;">Applied Offer</th>
                    <th style="min-width: 170px;">Rule &amp; Duration</th>
                    <th style="min-width: 180px;">Valid Window</th>
                    <th style="min-width: 130px;">Est. 1st Savings</th>
                    <th style="min-width: 150px;">Admitted On (IST)</th>
                  </tr>
                </thead>
                <tbody>
                  @for (red of offerAnalytics!.recentRedemptions; track red.id) {
                    <tr>
                      <td>
                        <div class="student-name">{{ red.studentName }}</div>
                        <div class="student-meta">{{ red.classOrBatchName || 'N/A' }} @if (red.admissionNumber) { &bull; {{ red.admissionNumber }} }</div>
                      </td>
                      <td>
                        <div class="student-name">{{ red.campaignTitle }}</div>
                        <div class="student-meta">
                          {{ getApproachLabel(red.approachType) }} &bull;
                          <strong>{{ red.isCustomDeskOffer ? 'Desk Custom Offer' : 'Master Campaign' }}</strong>
                        </div>
                      </td>
                      <td>
                        <div class="student-name">
                          {{ red.discountMode === 'Percentage' ? red.discountValue + '% Off' : '₹' + red.discountValue + ' Off' }}
                        </div>
                        <div class="student-meta">
                          {{ red.feeHeadName || 'All Academic Heads' }}
                          ({{ red.durationScope === 'FirstNMonths' ? ('First ' + red.freeMonthsCount + ' Mo') : red.durationScope }})
                        </div>
                      </td>
                      <td>
                        <span [appIstDatetime]="red.applicableFrom" format="date"></span>
                        @if (red.applicableTo) {
                          &rarr; <span [appIstDatetime]="red.applicableTo" format="date"></span>
                        } @else {
                          &rarr; Ongoing
                        }
                      </td>
                      <td><strong>₹{{ red.estimatedFirstBillSavings | number:'1.0-0' }}</strong></td>
                      <td><span [appIstDatetime]="red.admissionDate" format="date"></span></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </mat-card>
        }
      }
    
      <!-- Grant Concession Modal Dialog -->
      @if (showAddModal) {
        <div class="custom-modal-backdrop" (click)="closeAddModal()">
          <div class="custom-modal-box" (click)="$event.stopPropagation()">
            <!-- Strict Light Blue Gradient Header per AGENTS.md rule -->
            <div class="dialog-header">
              <div class="header-icon-wrap">
                <mat-icon>card_giftcard</mat-icon>
              </div>
              <div class="header-titles">
                <h2 class="main-title">Grant Fee Concession / Scholarship</h2>
                <p class="subtitle">Enroll a student into institutional sibling discounts, merit waivers, or scholarship schemes</p>
              </div>
              <button type="button" class="close-btn" (click)="closeAddModal()" [disabled]="saving" mat-icon-button>
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <form [formGroup]="concessionForm" (ngSubmit)="submitConcession()" class="modal-form">
              <div class="modal-body-scroll">
                <!-- Student Search & Selection -->
                <div class="form-section-title">1. Target Student Selection</div>
                <div class="student-search-box">
                  <mat-form-field appearance="outline" class="full-width">
                    <mat-label>Search Student (Name, Admission No, Roll No, Phone)</mat-label>
                    <input matInput [formControl]="studentSearchControl" placeholder="Type at least 2 characters..." />
                    <mat-icon matPrefix>person_search</mat-icon>
                    @if (searchingStudents) {
                      <mat-progress-spinner matSuffix diameter="20" mode="indeterminate"></mat-progress-spinner>
                    }
                  </mat-form-field>
                  <!-- Student Candidates List -->
                  @if (candidateStudents.length > 0) {
                    <div class="student-candidates-list">
                      @for (st of candidateStudents; track st) {
                        <div class="candidate-row" (click)="selectStudent(st)" [class.selected]="selectedStudent?.id === st.id">
                          <mat-icon class="cand-icon">account_circle</mat-icon>
                          <div class="cand-info">
                            <strong>{{ st.studentName }}</strong>
                            <span>Roll: {{ st.rollNumber || 'N/A' }} &bull; Adm: {{ st.admissionNumber || 'N/A' }} &bull; {{ st.className || st.batchName || 'General' }}</span>
                          </div>
                          @if (selectedStudent?.id === st.id) {
                            <mat-icon class="cand-check">check_circle</mat-icon>
                          }
                        </div>
                      }
                    </div>
                  }
                  <!-- Selected Student Banner -->
                  @if (selectedStudent) {
                    <div class="selected-student-banner">
                      <mat-icon class="banner-icon">check</mat-icon>
                      <div>
                        <strong>{{ selectedStudent.studentName }}</strong>
                        <span class="sub">({{ selectedStudent.rollNumber }} &bull; {{ selectedStudent.className || selectedStudent.batchName }})</span>
                      </div>
                      <button color="warn" type="button" (click)="clearSelectedStudent()" class="change-btn" matButton="filled">Change</button>
                    </div>
                  }
                </div>
                <!-- Concession Policy Details -->
                <div class="form-section-title" style="margin-top: 16px;">2. Concession Policy &amp; Discount Calculation</div>
                <div class="form-grid-2">
                  <mat-form-field appearance="outline">
                    <mat-label>Concession Category *</mat-label>
                    <mat-select formControlName="concessionType" (selectionChange)="onCategoryChanged($event.value)">
                      <mat-option value="SiblingDiscount">👨‍👩‍👧 Sibling Discount</mat-option>
                      <mat-option value="MeritScholarship">🌟 Merit Scholarship (Academic/Board)</mat-option>
                      <mat-option value="StaffWard">👨‍🏫 Staff Ward / Teacher Child</mat-option>
                      <mat-option value="EWS_RTE">🤝 EWS / RTE Government Scheme</mat-option>
                      <mat-option value="SportsQuota">🏆 Sports &amp; Extra-curricular Quota</mat-option>
                      <mat-option value="SpecialManagement">🎁 Management Discretion Waiver</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Concession Policy Title *</mat-label>
                    <input matInput formControlName="title" placeholder="e.g. 2nd Child Sibling Discount (25%)" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Discount Mode *</mat-label>
                    <mat-select formControlName="discountMode">
                      <mat-option value="Percentage">Percentage (% Off Base Fee)</mat-option>
                      <mat-option value="FixedAmount">Fixed Amount (₹ Flat Deduction)</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Discount Value *</mat-label>
                    <input matInput type="number" formControlName="discountValue" min="0" placeholder="e.g. 20 or 500" />
                    <span matSuffix class="suffix-text">{{ concessionForm.get('discountMode')?.value === 'Percentage' ? '%' : '₹' }}</span>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Scope / Target Fee Head</mat-label>
                    <mat-select formControlName="feeHeadId">
                      <mat-option [value]="null">All Tuition &amp; Recurring Heads</mat-option>
                      @for (h of feeHeadsList; track h) {
                        <mat-option [value]="h.id">{{ h.name }} ({{ h.code }})</mat-option>
                      }
                    </mat-select>
                    <mat-hint>Choose specific head or apply to all tuition</mat-hint>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Authorized By</mat-label>
                    <input matInput formControlName="approvedBy" placeholder="e.g. Principal / Director" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Valid From Date *</mat-label>
                    <input matInput type="date" formControlName="applicableFrom" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Valid To Date (Optional)</mat-label>
                    <input matInput type="date" formControlName="applicableTo" />
                    <mat-hint>
                      Leave blank for continuous ongoing concession
                      @if (sessionInfo) {
                        <span>
                          &bull; <a href="javascript:void(0)" (click)="applySessionEndToCreate()">Set Till Session End ({{ sessionInfo.sessionLabel }})</a>
                        </span>
                      }
                    </mat-hint>
                  </mat-form-field>
                </div>
                <mat-form-field appearance="outline" class="full-width" style="margin-top: 8px;">
                  <mat-label>Internal Notes &amp; Verification Details</mat-label>
                  <textarea matInput formControlName="remarks" rows="2" placeholder="e.g. Verified 92% in 10th CBSE; approved by management committee"></textarea>
                </mat-form-field>
                <div class="retro-apply-box" style="margin-top: 4px; padding: 10px 12px; border-radius: 8px; background: #eff6ff; border: 1px solid #bfdbfe;">
                  <mat-checkbox formControlName="applyToExistingPendingInvoices" color="primary">
                    <strong>Also apply retroactively on existing Pending / Unpaid Invoices</strong>
                    <span style="display: block; font-size: 0.77rem; color: #475569; margin-top: 2px;">
                      Updates already-generated unpaid bills from Valid From month onwards (does NOT touch Fee Heads Master).
                    </span>
                  </mat-checkbox>
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" (click)="closeAddModal()" [disabled]="saving" matButton="filled" class="app-button-cancel">Cancel</button>
                <button color="primary" type="submit" [disabled]="concessionForm.invalid || !selectedStudent || saving" matButton="filled">
                  <mat-icon>check</mat-icon> {{ saving ? 'Granting...' : 'Grant Concession' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Edit / Restrict Validity Modal (Light-Blue Header) -->
      @if (showEditModal && editingConcession) {
        <div class="custom-modal-backdrop" (click)="closeEditModal()">
          <div class="custom-modal-box" (click)="$event.stopPropagation()">
            <div class="dialog-header">
              <div class="header-icon-wrap">
                <mat-icon>edit_calendar</mat-icon>
              </div>
              <div class="header-titles">
                <h2 class="main-title">Edit / Restrict Student Concession</h2>
                <p class="subtitle">
                  <strong>{{ editingConcession.studentName }}</strong> (Roll: {{ editingConcession.rollNumber }}) &bull; {{ editingConcession.classOrBatchName }}
                </p>
              </div>
              <button type="button" class="close-btn" (click)="closeEditModal()" [disabled]="saving" mat-icon-button>
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <form [formGroup]="editConcessionForm" (ngSubmit)="submitEditConcession()" class="modal-form">
              <div class="modal-body-scroll">
                <div class="form-grid-2">
                  <mat-form-field appearance="outline">
                    <mat-label>Concession Title</mat-label>
                    <input matInput formControlName="title" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Status (Future Billing)</mat-label>
                    <mat-select formControlName="status">
                      <mat-option value="Active">Active (Auto-Applies Future Months)</mat-option>
                      <mat-option value="Suspended">Paused / Restricted (Stops Future Months)</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Discount Mode</mat-label>
                    <mat-select formControlName="discountMode">
                      <mat-option value="FixedAmount">Fixed Amount (₹ Flat Deduction)</mat-option>
                      <mat-option value="Percentage">Percentage (% Off)</mat-option>
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Discount Value</mat-label>
                    <input matInput type="number" min="0.01" formControlName="discountValue" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Target Fee Head</mat-label>
                    <mat-select formControlName="feeHeadId">
                      <mat-option [value]="null">All Tuition &amp; Recurring Heads</mat-option>
                      @for (h of feeHeadsList; track h) {
                        <mat-option [value]="h.id">{{ h.name }} ({{ h.code }})</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Valid From Date</mat-label>
                    <input matInput type="date" formControlName="applicableFrom" />
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Future Validity Restriction</mat-label>
                    <mat-select formControlName="validityMode">
                      <mat-option value="ongoing">Ongoing (Unlimited — Jan, Feb, Mar... Auto)</mat-option>
                      @if (sessionInfo) {
                        <mat-option value="sessionEnd">Till Session End ({{ sessionInfo.sessionLabel }}: {{ sessionInfo.sessionEndDate }})</mat-option>
                      }
                      <mat-option value="custom">Restrict Until Custom Date</mat-option>
                    </mat-select>
                  </mat-form-field>
                  @if (editConcessionForm.value.validityMode === 'custom') {
                    <mat-form-field appearance="outline">
                      <mat-label>Valid Until Date</mat-label>
                      <input matInput type="date" formControlName="applicableTo" />
                    </mat-form-field>
                  }
                  <mat-form-field appearance="outline">
                    <mat-label>Approved By</mat-label>
                    <input matInput formControlName="approvedBy" />
                  </mat-form-field>
                </div>
                <mat-form-field appearance="outline" class="full-width" style="margin-top: 8px;">
                  <mat-label>Remarks</mat-label>
                  <textarea matInput formControlName="remarks" rows="2"></textarea>
                </mat-form-field>
              </div>
              <div class="modal-footer">
                <button type="button" (click)="closeEditModal()" [disabled]="saving" matButton="filled" class="app-button-cancel">Cancel</button>
                <button color="primary" type="submit" [disabled]="editConcessionForm.invalid || saving" matButton="filled">
                  <mat-icon>save</mat-icon> {{ saving ? 'Saving...' : 'Save Changes' }}
                </button>
              </div>
            </form>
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

    .page-container {
      padding: 0 0 40px;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    /* Header Card */
    .header-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 20px 24px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);

      .header-content {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 16px;
      }

      .header-title-wrap {
        display: flex;
        align-items: center;
        gap: 16px;
      }

      .header-icon-box {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        background: #2563eb;
        color: #ffffff;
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

      .header-title {
        font-size: 1.45rem;
        font-weight: 700;
        color: #1e3a8a;
        margin: 0;
        line-height: 1.2;
      }

      .header-subtitle {
        font-size: 0.85rem;
        color: #64748b;
        margin: 4px 0 0;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-shrink: 0;
        margin-left: auto;
      }
    }

    .global-progress-bar {
      margin-top: -10px;
      margin-bottom: -10px;
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 16px;
    }

    .kpi-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      gap: 16px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
      transition: transform 0.15s ease, box-shadow 0.15s ease;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.06);
      }

      .kpi-icon-wrap {
        width: 46px;
        height: 46px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        mat-icon {
          font-size: 24px;
          width: 24px;
          height: 24px;
        }

        &.blue { background: #eff6ff; color: #2563eb; }
        &.purple { background: #f3e8ff; color: #9333ea; }
        &.amber { background: #fef3c7; color: #d97706; }
        &.green { background: #ecfdf5; color: #059669; }
        &.rose { background: #ffe4e6; color: #e11d48; }
      }

      .kpi-info {
        display: flex;
        flex-direction: column;

        .kpi-label {
          font-size: 0.75rem;
          font-weight: 600;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .kpi-val {
          font-size: 1.45rem;
          font-weight: 700;
          color: #0f172a;
          margin-top: 2px;
        }

        .font-amount {
          color: #059669;
        }
      }
    }

    /* Filter Card & Sub-Filter Strip */
    .filter-card, .table-sub-filter {
      .filter-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 14px;
      }

      .search-field {
        flex: 2 1 240px;
        min-width: 220px;
      }

      .select-field {
        flex: 1 1 170px;
        min-width: 160px;
      }

      .reset-btn {
        height: 44px;
        flex-shrink: 0;
        white-space: nowrap;
      }
    }

    .filter-card {
      padding: 16px 20px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;

      .search-field, .select-field {
        margin-bottom: -1.25em;
      }

      .reset-btn {
        margin-top: 4px;
      }
    }

    .table-sub-filter {
      padding: 14px 18px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .bulk-filter-reset-wrap {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      .bulk-reset-btn {
        height: 44px;
        white-space: nowrap;
      }
    }

    /* Table Styles */
    .table-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      padding: 0;
    }

    .table-responsive {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      width: 100%;
    }

    .custom-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 0.88rem;

      thead th {
        background: #f8fafc;
        padding: 12px 12px;
        color: #475569;
        font-weight: 600;
        font-size: 0.76rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        border-bottom: 1px solid #e2e8f0;
        white-space: nowrap;
      }

      tbody td {
        padding: 12px 12px;
        border-bottom: 1px solid #f1f5f9;
        color: #1e293b;
        vertical-align: middle;
      }

      tbody tr:hover {
        background: #f8fafc;
      }
    }

    .student-cell {
      display: flex;
      align-items: center;
      gap: 12px;

      .student-avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: #e0e7ff;
        color: #4338ca;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        mat-icon { font-size: 20px; width: 20px; height: 20px; }
      }

      .student-meta {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;

        .st-name-line {
          display: flex;
          align-items: baseline;
          flex-wrap: wrap;
          gap: 5px;
        }

        .st-name {
          font-weight: 700;
          color: #0f172a;
          font-size: 0.92rem;
          white-space: nowrap;
        }

        .st-parent-inline {
          font-size: 0.76rem;
          font-weight: 500;
          color: #64748b;
          white-space: nowrap;
        }

        .st-sub {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 5px;
          font-size: 0.76rem;
          color: #64748b;
        }

        .st-class-pill {
          display: inline-block;
          padding: 1px 7px;
          border-radius: 6px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          color: #1e40af;
          font-weight: 700;
          font-size: 0.72rem;
          white-space: nowrap;
        }

        .st-phone-pill {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 1px 7px;
          border-radius: 6px;
          background: #f0fdf4;
          border: 1px solid #bbf7d0;
          color: #15803d;
          font-weight: 600;
          font-size: 0.72rem;
          white-space: nowrap;
          mat-icon { font-size: 13px; width: 13px; height: 13px; }
        }

        .st-id-line {
          white-space: nowrap;
        }
      }
    }

    .policy-cell {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .benefit-stack {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 5px;
    }

    .concession-title {
      font-size: 0.9rem;
      color: #0f172a;
      line-height: 1.3;
    }

    .concession-remarks {
      font-size: 0.74rem;
      color: #64748b;
      font-style: italic;
      margin-top: 1px;
    }

    .badge-cat {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 9px;
      border-radius: 9999px;
      font-size: 0.73rem;
      font-weight: 600;
      white-space: nowrap;

      &.cat-sibling { background: #f3e8ff; color: #7e22ce; border: 1px solid #d8b4fe; }
      &.cat-merit { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
      &.cat-staff { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
      &.cat-ews { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
      &.cat-sports { background: #ffedd5; color: #c2410c; border: 1px solid #fed7aa; }
      &.cat-mgmt { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
    }

    .discount-val-pill {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 8px;
      color: #15803d;
      font-size: 0.88rem;
      white-space: nowrap;
    }

    .head-pill {
      font-size: 0.76rem;
      padding: 2px 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      color: #334155;
      white-space: nowrap;

      &.all-heads {
        background: #eff6ff;
        color: #1e40af;
        border-color: #bfdbfe;
        font-weight: 600;
      }
    }

    .validity-wrap {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: 0.76rem;
      color: #475569;
      white-space: nowrap;

      .valid-ongoing {
        color: #059669;
        font-weight: 700;
      }

      .valid-to {
        color: #b45309;
        font-weight: 600;
      }
    }

    .approved-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
      .approved-by { font-size: 0.82rem; font-weight: 600; color: #334155; }
      .created-sub { font-size: 0.73rem; color: #64748b; }
    }

    .sticky-actions-col {
      position: sticky !important;
      right: 0 !important;
      background: #ffffff !important;
      border-left: 1px solid #f1f5f9;
      z-index: 5;
    }

    thead th.sticky-actions-col {
      background: #f8fafc !important;
      z-index: 6;
    }

    tbody tr:hover .sticky-actions-col {
      background: #f8fafc !important;
    }

    .row-actions {
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      white-space: nowrap;
    }

    .grid-icon-btn {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: all 0.15s ease;

      mat-icon { font-size: 18px; width: 18px; height: 18px; }

      &.edit { color: #2563eb; background: #eff6ff; border-color: #bfdbfe; &:hover { background: #2563eb; color: #ffffff; } }
      &.pause { color: #d97706; background: #fffbeb; border-color: #fde68a; &:hover { background: #d97706; color: #ffffff; } }
      &.resume { color: #059669; background: #ecfdf5; border-color: #a7f3d0; &:hover { background: #059669; color: #ffffff; } }
      &.delete { color: #dc2626; background: #fef2f2; border-color: #fecaca; &:hover { background: #dc2626; color: #ffffff; } }
    }

    .status-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 9999px;
      font-size: 0.74rem;
      font-weight: 700;
      white-space: nowrap;

      .chip-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }

      &.status-active { background: #dcfce7; color: #166534; }
      &.status-suspended { background: #fef3c7; color: #92400e; }
      &.status-expired { background: #fee2e2; color: #991b1b; }
    }

    .empty-state-box {
      padding: 48px 24px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;

      .empty-icon {
        font-size: 56px;
        width: 56px;
        height: 56px;
        color: #94a3b8;
      }

      h3 {
        margin: 0;
        font-size: 1.2rem;
        color: #1e293b;
      }

      p {
        margin: 0;
        color: #64748b;
        font-size: 0.88rem;
        max-width: 450px;
      }
    }

    /* Modal Backdrop and Container */
    .custom-modal-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(15, 23, 42, 0.6);
      backdrop-filter: blur(4px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      box-sizing: border-box;
    }

    .custom-modal-box {
      background: #ffffff;
      border-radius: 14px;
      width: 100%;
      max-width: 680px;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
      overflow: hidden;
    }

    /* Strict Light Blue Gradient Header matching AGENTS.md */
    .dialog-header {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      gap: 14px;

      .header-icon-wrap {
        background: #2563eb;
        color: #ffffff;
        border-radius: 10px;
        box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        mat-icon { font-size: 22px; width: 22px; height: 22px; }
      }

      .header-titles {
        flex: 1;
        min-width: 0;

        .main-title {
          margin: 0;
          font-size: 1.15rem;
          font-weight: 700;
          color: #1e3a8a;
          line-height: 1.2;
        }

        .subtitle {
          margin: 2px 0 0;
          font-size: 0.78rem;
          color: #3b82f6;
        }
      }

      .close-btn { color: #64748b; &:hover { color: #1e293b; } }
    }

    .modal-body-scroll {
      padding: 20px;
      overflow-y: auto;
      max-height: calc(90vh - 140px);
    }

    .form-section-title {
      font-size: 0.82rem;
      font-weight: 700;
      color: #1e40af;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 10px;
    }

    .student-candidates-list {
      max-height: 160px;
      overflow-y: auto;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      margin-top: -12px;
      margin-bottom: 12px;
      background: #f8fafc;

      .candidate-row {
        padding: 8px 12px;
        display: flex;
        align-items: center;
        gap: 10px;
        cursor: pointer;
        border-bottom: 1px solid #f1f5f9;
        transition: background 0.1s ease;

        &:hover { background: #e0e7ff; }
        &.selected { background: #dbeafe; }

        .cand-icon { color: #64748b; font-size: 20px; width: 20px; height: 20px; }
        .cand-info {
          flex: 1;
          display: flex;
          flex-direction: column;
          font-size: 0.82rem;
          strong { color: #1e293b; }
          span { color: #64748b; font-size: 0.75rem; }
        }
        .cand-check { color: #2563eb; font-size: 18px; width: 18px; height: 18px; }
      }
    }

    .selected-student-banner {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 8px;
      margin-bottom: 14px;

      .banner-icon { color: #16a34a; }
      strong { color: #166534; font-size: 0.9rem; }
      .sub { color: #15803d; font-size: 0.8rem; margin-left: 6px; }
      .change-btn { margin-left: auto; font-size: 0.78rem; }
    }

    .form-grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;

      mat-form-field { margin-bottom: -1em; }
    }

    .full-width {
      width: 100%;
    }

    .suffix-text {
      font-weight: 700;
      color: #64748b;
      margin-right: 8px;
    }

    .modal-footer {
      padding: 14px 20px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    /* Responsive Queries */
    @media (max-width: 768px) {
      .header-card .header-actions {
        width: 100%;
        justify-content: flex-start;
        margin-left: 0;
      }
      .filter-card .filter-row,
      .table-sub-filter .filter-row {
        flex-direction: column;
        align-items: stretch;
      }
      .search-field, .select-field {
        width: 100%;
        min-width: 0;
      }
    }
    @media (max-width: 640px) {
      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .kpi-card {
        padding: 11px 12px;
        gap: 10px;
        min-width: 0;
        align-items: flex-start;
        .kpi-icon-wrap {
          width: 34px;
          height: 34px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
        .kpi-info {
          min-width: 0;
          .kpi-label { font-size: 0.65rem; }
          .kpi-val { font-size: 1.15rem; word-break: break-word; }
        }
      }
    }
    @media (max-width: 340px) {
      .kpi-grid { grid-template-columns: minmax(0, 1fr); }
    }

    .action-btn {
      border-radius: 999px !important;
      font-weight: 600 !important;
    }

    .section-mode-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .section-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 9px 16px;
      border-radius: 999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #475569;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.18s ease;

      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &:hover:not(.active) { background: #f8fafc; border-color: #93c5fd; color: #1e3a8a; }
      &.active {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        border-color: #1d4ed8;
        color: #ffffff;
        box-shadow: 0 3px 10px -2px rgba(37, 99, 235, 0.4);
      }
      &.relief.active {
        background: linear-gradient(135deg, #0f766e 0%, #0d9488 100%);
        border-color: #0f766e;
      }
      &.freeship.active {
        background: linear-gradient(135deg, #15803d 0%, #16a34a 100%);
        border-color: #15803d;
      }
      &.offers.active {
        background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
        border-color: #6d28d9;
      }
    }

    .offers-strip {
      background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%) !important;
      border-color: #c4b5fd !important;
      align-items: center !important;
      flex-wrap: wrap;
      .offers-ic { background: #7c3aed !important; }
      .ex-title { color: #4c1d95 !important; }
      .ex-sub { color: #5b21b6 !important; }
    }

    .offer-approach-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      background: #ede9fe;
      color: #5b21b6;
      &[data-approach="PhaseWiseSlabs"] { background: #fef3c7; color: #92400e; }
      &[data-approach="FirstNMonthsFree"] { background: #dcfce7; color: #166534; }
    }

    .offer-slabs-stack {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .offer-slab-mini {
      font-size: 0.76rem;
      color: #334155;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 3px 8px;
    }

    .bulk-freeship-strip {
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%) !important;
      border-color: #86efac !important;
      .bulk-ic { background: #16a34a !important; }
      .ex-title { color: #14532d !important; }
      .ex-sub { color: #166534 !important; }
    }

    .bulk-config-panel {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 14px 16px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
    }

    .bulk-preset-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      .bulk-lbl { font-size: 0.78rem; font-weight: 700; color: #334155; text-transform: uppercase; }
      .bulk-pills { display: flex; flex-wrap: wrap; gap: 8px; }
    }

    .bulk-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 999px;
      border: 1.5px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.16s ease;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
      &.active { background: #16a34a; border-color: #16a34a; color: #ffffff; }
    }

    .bulk-submit-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding-top: 10px;
      border-top: 1px dashed #cbd5e1;
      .bulk-sel-summary { font-size: 0.88rem; color: #1e293b; }
    }

    .bulk-row-selected {
      background: #f0fdf4 !important;
    }

    .roster-legend-strip {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px 14px;
      padding: 8px 16px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      font-size: 0.76rem;
      font-weight: 600;
      color: #475569;

      .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .l-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .legend-item.high .l-dot { background: #dc2626; }
      .legend-item.warn .l-dot { background: #d97706; }
      .legend-item.clear .l-dot { background: #059669; }
      .legend-item.active-rule .l-dot { background: #16a34a; }
      .legend-item.no-rule .l-dot { background: #94a3b8; }
    }

    .bulk-rate-chip {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1d4ed8;
      font-size: 0.78rem;
      font-weight: 700;
      white-space: nowrap;

      &.muted {
        background: #f1f5f9;
        border-color: #cbd5e1;
        color: #64748b;
        font-weight: 600;
      }
    }

    .bulk-due-badge {
      display: inline-flex;
      flex-direction: column;
      gap: 2px;
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid transparent;
      min-width: 112px;

      .due-top-line {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem;
        line-height: 1.2;
      }
      .due-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .due-amt-line {
        font-size: 0.77rem;
        font-weight: 700;
        padding-left: 13px;
      }

      &.high {
        background: #fef2f2;
        border-color: #fecaca;
        color: #b91c1c;
        .due-dot { background: #dc2626; }
        .due-amt-line { color: #991b1b; }
      }
      &.warn {
        background: #fffbeb;
        border-color: #fde68a;
        color: #b45309;
        .due-dot { background: #d97706; }
        .due-amt-line { color: #92400e; }
      }
      &.clear {
        background: #ecfdf5;
        border-color: #a7f3d0;
        color: #047857;
        .due-dot { background: #059669; }
      }
    }

    .bulk-concession-stack {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }

    .bulk-no-waiver-wrap {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      .no-waiver-sub {
        font-size: 0.71rem;
        color: #64748b;
        font-weight: 500;
        padding-left: 4px;
      }
    }

    .bulk-concession-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 700;
      border: 1px solid transparent;

      .c-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      &.active {
        background: #ecfdf5;
        border-color: #a7f3d0;
        color: #047857;
        .c-dot { background: #16a34a; }
      }
      &.paused {
        background: #fffbeb;
        border-color: #fde68a;
        color: #b45309;
        .c-dot { background: #d97706; }
      }
      &.none {
        background: #f1f5f9;
        border-color: #cbd5e1;
        color: #475569;
        font-weight: 600;
        .c-dot { background: #94a3b8; }
      }
    }

    .exemption-builder-card {
      padding: 20px 22px;
      border-radius: 12px;
      border: 1px solid #cbd5e1;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .exemption-header-strip {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 12px 14px;
      border-radius: 10px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #bfdbfe;

      .ex-ic-box {
        width: 42px;
        height: 42px;
        border-radius: 10px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .ex-title { margin: 0; font-size: 1.05rem; font-weight: 700; color: #1e3a8a; }
      .ex-sub { margin: 3px 0 0; font-size: 0.81rem; color: #1e40af; line-height: 1.4; }
    }

    .exemption-form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      align-items: start;
      width: 100%;

      > mat-form-field {
        width: 100%;
        min-width: 0;
      }
    }

    .full-span, .reason-span, .adv-check-row, .exemption-preview-box, .exemption-submit-row {
      grid-column: 1 / -1;
      width: 100%;
    }

    .adv-check-sub { font-size: 0.78rem; color: #64748b; }

    .exemption-preview-box {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px;
      padding: 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
    }

    .ep-stat {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      .ep-lbl { font-size: 0.72rem; color: #64748b; font-weight: 600; }
      .ep-val { font-size: 0.98rem; color: #0f172a; font-weight: 700; }
      &.warn { background: #fffbeb; border-color: #fde68a; .ep-val { color: #b45309; } }
      &.ok { background: #ecfdf5; border-color: #a7f3d0; .ep-val { color: #047857; } }
      &.alert { background: #fef2f2; border-color: #fecaca; .ep-val { color: #b91c1c; } }
    }

    .exemption-submit-row {
      display: flex;
      justify-content: flex-end;
    }

    .ex-history-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 18px;
      border-bottom: 1px solid #e2e8f0;
      h3 { margin: 0; font-size: 1rem; font-weight: 700; color: #1e3a8a; }
      .ex-count-badge { font-size: 0.76rem; font-weight: 700; background: #eff6ff; color: #1d4ed8; padding: 3px 10px; border-radius: 999px; }
    }
  `]
})
export class FeeConcessionsComponent implements OnInit, OnDestroy {
  loading = false;
  saving = false;
  searchingStudents = false;
  activeSection: 'concessions' | 'month-waiver' | 'bulk-poor-waiver' | 'admission-offers' = 'concessions';

  // Admission Offers Master state
  admissionOffers: AdmissionOfferCampaign[] = [];
  offerAnalytics: AdmissionOfferAnalytics | null = null;
  get activeAdmissionOffersCount(): number {
    return this.admissionOffers.filter(o => o.isActive).length;
  }

  // Bulk Poor / Free-Ship Student Waiver state
  bulkFilterForm: FormGroup;
  bulkActionForm: FormGroup;
  bulkStudents: BulkPoorStudentRow[] = [];
  bulkFeeHeads: StudentDiscountHeadOption[] = [];
  bulkCurrentSessionEnd: string | null = null;
  bulkSessionLabel = '';
  selectedBulkStudentIds = new Set<string>();
  bulkTotalCount = 0;
  bulkPageSize = 20;
  bulkPageIndex = 0;
  bulkSortBy = 'studentName';
  bulkSortDesc = false;

  concessions: StudentFeeConcession[] = [];
  concessionsTotalCount = 0;
  concessionsPageSize = 10;
  concessionsPageIndex = 0;
  concessionsSortBy = 'createdAt';
  concessionsSortDesc = true;

  stats: FeeConcessionStats | null = null;
  feeHeadsList: FeeHead[] = [];
  schoolClasses: SchoolClassDto[] = [];
  batches: BatchDto[] = [];
  monthExemptions: FeeMonthExemption[] = [];
  exemptionsTotalCount = 0;
  exemptionsPageSize = 10;
  exemptionsPageIndex = 0;
  exemptionsSortBy = 'createdAt';
  exemptionsSortDesc = true;
  exemptionActiveCountTotal = 0;
  exemptionAvailableYears: number[] = [];
  exemptionPreview: MonthExemptionPreview | null = null;
  exemptionYears: number[] = [];
  sessionInfo: FeeSessionInfo | null = null;

  showEditModal = false;
  editingConcession: StudentFeeConcession | null = null;
  editConcessionForm: FormGroup;

  monthsList = [
    { value: 1, name: 'January' }, { value: 2, name: 'February' }, { value: 3, name: 'March' },
    { value: 4, name: 'April' }, { value: 5, name: 'May' }, { value: 6, name: 'June' },
    { value: 7, name: 'July' }, { value: 8, name: 'August' }, { value: 9, name: 'September' },
    { value: 10, name: 'October' }, { value: 11, name: 'November' }, { value: 12, name: 'December' }
  ];

  // Filter form
  filterForm: FormGroup;
  exemptionForm: FormGroup;
  exemptionFilterForm: FormGroup;

  // Add Concession form & candidate selection
  showAddModal = false;
  concessionForm: FormGroup;
  studentSearchControl = this.fb.control('');
  candidateStudents: any[] = [];
  selectedStudent: any = null;

  private subs: Subscription[] = [];

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private coachingService: CoachingService,
    private schoolService: SchoolService,
    private batchesService: BatchesService,
    public authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog
  ) {
    const nowIst = new Date();
    const curYr = nowIst.getFullYear();
    const curMo = nowIst.getMonth() + 1;
    this.exemptionYears = [curYr - 1, curYr, curYr + 1];

    this.filterForm = this.fb.group({
      searchTerm: [''],
      concessionType: ['all'],
      classId: [''],
      status: ['all']
    });

    this.exemptionFilterForm = this.fb.group({
      search: [''],
      year: [''],
      waiverScope: ['all'],
      status: ['all']
    });

    this.exemptionForm = this.fb.group({
      month: [curMo, Validators.required],
      year: [curYr, Validators.required],
      scopeMode: [authService.hasSchoolModule() && !authService.hasCoachingModule() ? 'school' : 'all'],
      classIds: [[]],
      batchId: [''],
      waiverScope: ['FullMonth', Validators.required],
      discountPercent: [50, [Validators.min(1), Validators.max(100)]],
      feeHeadIds: [[]],
      invoiceAction: ['CancelUnpaid'],
      creditPaidToAdvance: [true],
      reason: ['', Validators.required]
    });

    this.concessionForm = this.fb.group({
      concessionType: ['SiblingDiscount', Validators.required],
      title: ['Sibling Discount (2nd Child)', Validators.required],
      discountMode: ['Percentage', Validators.required],
      discountValue: [20, [Validators.required, Validators.min(0.01)]],
      feeHeadId: [null],
      applicableFrom: [new Date().toISOString().substring(0, 10), Validators.required],
      applicableTo: [null],
      approvedBy: ['Administration'],
      remarks: [''],
      applyToExistingPendingInvoices: [true]
    });

    this.editConcessionForm = this.fb.group({
      title: ['', Validators.required],
      status: ['Active', Validators.required],
      discountMode: ['FixedAmount', Validators.required],
      discountValue: [0, [Validators.required, Validators.min(0.01)]],
      feeHeadId: [null],
      applicableFrom: ['', Validators.required],
      validityMode: ['ongoing', Validators.required],
      applicableTo: [null],
      approvedBy: [''],
      remarks: ['']
    });

    const bulkDefaultScope = authService.hasSchoolModule() && !authService.hasCoachingModule()
      ? 'school'
      : (authService.hasCoachingModule() && !authService.hasSchoolModule() ? 'coaching' : 'all');

    this.bulkFilterForm = this.fb.group({
      scopeMode: [bulkDefaultScope],
      classId: [''],
      batchId: [''],
      feeHeadId: [''],
      ruleStatus: ['all'],
      search: ['']
    });

    this.bulkActionForm = this.fb.group({
      waiverPreset: ['FullFree', Validators.required],
      discountValue: [100],
      concessionType: ['EWS_RTE', Validators.required],
      title: ['Poor / Free-Ship Tuition Waiver', Validators.required],
      pendingBillMode: ['RemoveHead', Validators.required],
      applicationScope: ['PendingAndFuture', Validators.required],
      validityMode: ['sessionEnd', Validators.required],
      applicableFrom: [this.toIstDateStr(nowIst)],
      applicableTo: [null],
      approvedBy: [authService.currentUser()?.fullName || 'Administration'],
      remarks: ['Poor / EWS Free-Ship 100% Waiver']
    });
  }

  private toIstDateStr(val?: string | Date | null): string {
    if (!val) return '';
    const d = val instanceof Date ? val : new Date(val);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  }

  ngOnInit(): void {
    this.loadData();
    this.loadFeeHeads();
    this.loadClassesAndBatches();
    this.loadMonthExemptions();
    this.loadAdmissionOffers();
    this.feesService.getFeeSessionInfo().subscribe({
      next: info => { this.sessionInfo = info; },
      error: () => {}
    });

    // Auto-search on filter changes (server-side, reset to page 0)
    this.subs.push(
      this.filterForm.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe(() => {
          this.concessionsPageIndex = 0;
          this.loadConcessions();
        }),
      this.exemptionFilterForm.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe(() => {
          this.exemptionsPageIndex = 0;
          this.loadMonthExemptions();
        }),
      this.exemptionForm.valueChanges
        .pipe(debounceTime(250))
        .subscribe(() => {
          if (this.activeSection === 'month-waiver') {
            this.loadExemptionPreview();
          }
        }),
      this.bulkFilterForm.valueChanges
        .pipe(debounceTime(280))
        .subscribe(() => {
          if (this.activeSection === 'bulk-poor-waiver') {
            this.bulkPageIndex = 0;
            this.loadBulkPoorRoster();
          }
        }),
      this.bulkFilterForm.get('classId')!.valueChanges.subscribe((cid) => {
        if (!this.authService.hasCoachingModule()) return;
        const curBatchId = this.bulkFilterForm.value.batchId;
        if (curBatchId) {
          const valid = this.batches.some(b => b.id === curBatchId && (!cid || b.classId === cid));
          if (!valid) this.bulkFilterForm.patchValue({ batchId: '' }, { emitEvent: false });
        }
      })
    );

    // Auto-search for student candidates in modal
    this.subs.push(
      this.studentSearchControl.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe(term => {
          if (term && term.trim().length >= 2) {
            this.searchCandidates(term.trim());
          } else {
            this.candidateStudents = [];
          }
        })
    );
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  get activeExemptionCount(): number {
    return this.exemptionActiveCountTotal || (this.monthExemptions || []).filter(x => x.isActive).length;
  }

  get availableExemptionFilterYears(): number[] {
    const merged = new Set<number>([...this.exemptionYears, ...this.exemptionAvailableYears]);
    return Array.from(merged).sort((a, b) => b - a);
  }

  get filteredExemptionBatches(): BatchDto[] {
    if (!this.authService.hasCoachingModule()) return [];
    const selClasses: string[] = this.exemptionForm?.value?.classIds || [];
    if (selClasses.length === 0) return this.batches;
    return (this.batches || []).filter(b => !b.classId || selClasses.includes(b.classId));
  }

  get filteredBulkBatches(): BatchDto[] {
    if (!this.authService.hasCoachingModule()) return [];
    const cid: string = this.bulkFilterForm?.value?.classId || '';
    if (!cid) return this.batches;
    return (this.batches || []).filter(b => !b.classId || b.classId === cid);
  }

  get bulkSelectedCount(): number {
    return this.selectedBulkStudentIds.size;
  }

  get bulkSelectedPendingDue(): number {
    return this.bulkStudents
      .filter(s => this.selectedBulkStudentIds.has(s.studentId))
      .reduce((sum, s) => sum + (s.totalPendingDue || 0), 0);
  }

  get isAllBulkSelected(): boolean {
    return this.bulkStudents.length > 0 && this.bulkStudents.every(s => this.selectedBulkStudentIds.has(s.studentId));
  }

  get isSomeBulkSelected(): boolean {
    const c = this.bulkStudents.filter(s => this.selectedBulkStudentIds.has(s.studentId)).length;
    return c > 0 && c < this.bulkStudents.length;
  }

  get canBulkRemoveHead(): boolean {
    const preset = this.bulkActionForm?.value?.waiverPreset;
    const feeHeadId = this.bulkFilterForm?.value?.feeHeadId;
    if (!feeHeadId) return false;
    if (preset === 'FullFree') return true;
    if (preset === 'Percent') return Number(this.bulkActionForm?.value?.discountValue || 0) >= 100;
    return false;
  }

  switchSection(section: 'concessions' | 'month-waiver' | 'bulk-poor-waiver' | 'admission-offers'): void {
    this.activeSection = section;
    if (section === 'month-waiver') {
      this.loadMonthExemptions();
      this.loadExemptionPreview();
    } else if (section === 'bulk-poor-waiver') {
      this.loadBulkPoorRoster(this.bulkFeeHeads.length === 0);
    } else if (section === 'admission-offers') {
      this.loadAdmissionOffers();
    }
  }

  syncActiveConcessionsToInvoices(): void {
    this.confirmDialog.bilingualConfirm({
      titleEn: 'Sync Active Concession Rules to Unpaid Bills?',
      titleHi: 'सक्रिय छूट नियमों को बकाया बिलों पर लागू करें?',
      messageEn: 'This will scan all Active concession / waiver rules and automatically apply them to any already-generated unpaid invoices (such as pre-generated Auto-Pilot upcoming month bills) within each rule\'s validity dates. Bills already discounted or adjusted are safely skipped.',
      messageHi: 'यह सिस्टम में सेव सभी सक्रिय छूट / वेवर नियमों को उन सभी पहले से बने बकाया बिलों (जैसे Auto-Pilot द्वारा पहले से बने अगले महीने के बिल) पर लागू कर देगा जो नियम की वैधता अवधि में आते हैं। जिन बिलों पर पहले ही छूट लग चुकी है उन्हें सुरक्षित रूप से छोड़ दिया जाएगा।',
      confirmTextEn: 'Sync Unpaid Bills Now',
      confirmTextHi: 'अभी सिंक करें',
      cancelTextEn: 'Cancel',
      cancelTextHi: 'रद्द करें',
      type: 'info'
    }).subscribe(ok => {
      if (!ok) return;
      this.loading = true;
      this.feesService.syncActiveConcessionsToInvoices({
        branchId: this.authService.selectedBranchId() || null,
        pendingBillMode: 'Auto'
      }).subscribe({
        next: (res) => {
          this.loading = false;
          this.confirmDialog.bilingualAlert({
            titleEn: 'Concession Sync Completed',
            titleHi: 'छूट नियम सिंक पूर्ण',
            messageEn: res.message,
            messageHi: res.messageHi,
            type: 'success'
          });
          this.loadData();
          if (this.activeSection === 'bulk-poor-waiver') {
            this.loadBulkPoorRoster();
          }
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert('Sync Failed', err?.error?.message || 'Could not synchronize concession rules.', 'danger');
        }
      });
    });
  }

  loadBulkPoorRoster(autoPickTuition: boolean = false): void {
    this.loading = true;
    const f = this.bulkFilterForm.value;
    this.feesService.getBulkPoorStudentsRoster({
      classId: f.classId || undefined,
      batchId: f.batchId || undefined,
      scopeMode: f.scopeMode || undefined,
      feeHeadId: f.feeHeadId || undefined,
      ruleStatus: f.ruleStatus || undefined,
      search: f.search?.trim() || undefined,
      sortBy: this.bulkSortBy,
      sortDescending: this.bulkSortDesc,
      pageNumber: this.bulkPageIndex + 1,
      pageSize: this.bulkPageSize
    }).subscribe({
      next: (res) => {
        this.loading = false;
        this.bulkFeeHeads = res?.feeHeads || [];
        this.bulkCurrentSessionEnd = res?.currentSessionEnd || null;
        this.bulkSessionLabel = res?.currentSessionLabel || '';
        this.bulkTotalCount = typeof res?.totalCount === 'number' ? res.totalCount : (res?.students?.length || 0);

        if (autoPickTuition && !f.feeHeadId && this.bulkFeeHeads.length > 0) {
          const tuition = this.bulkFeeHeads.find(h => /tuition/i.test(h.headName) && h.feeHeadId)
            || this.bulkFeeHeads.find(h => h.feeHeadId);
          if (tuition?.feeHeadId) {
            this.bulkFilterForm.patchValue({ feeHeadId: tuition.feeHeadId }, { emitEvent: false });
            this.bulkActionForm.patchValue({ title: `Poor / Free-Ship ${tuition.headName} Waiver` }, { emitEvent: false });
            this.loadBulkPoorRoster(false);
            return;
          }
        }

        this.bulkStudents = res?.students || [];
      },
      error: (err) => {
        this.loading = false;
        this.confirmDialog.alert('Load Failed', err?.error?.message || 'Failed to load student roster.', 'danger');
      }
    });
  }

  onBulkSortChange(sort: Sort): void {
    this.bulkSortBy = sort.active || 'studentName';
    this.bulkSortDesc = sort.direction === 'desc';
    this.bulkPageIndex = 0;
    this.loadBulkPoorRoster();
  }

  onBulkPage(event: PageEvent): void {
    this.bulkPageIndex = event.pageIndex;
    this.bulkPageSize = event.pageSize;
    this.loadBulkPoorRoster();
  }

  resetBulkFilters(): void {
    const bulkDefaultScope = this.authService.hasSchoolModule() && !this.authService.hasCoachingModule()
      ? 'school'
      : (this.authService.hasCoachingModule() && !this.authService.hasSchoolModule() ? 'coaching' : 'all');
    this.bulkPageIndex = 0;
    this.bulkFilterForm.reset({
      scopeMode: bulkDefaultScope,
      classId: '',
      batchId: '',
      feeHeadId: this.bulkFilterForm.value.feeHeadId || '',
      ruleStatus: 'all',
      search: ''
    });
  }

  isBulkStudentSelected(studentId: string): boolean {
    return this.selectedBulkStudentIds.has(studentId);
  }

  toggleBulkStudent(studentId: string, checked: boolean): void {
    if (checked) this.selectedBulkStudentIds.add(studentId);
    else this.selectedBulkStudentIds.delete(studentId);
  }

  toggleSelectAllBulkStudents(select: boolean): void {
    if (select) {
      for (const st of this.bulkStudents) {
        this.selectedBulkStudentIds.add(st.studentId);
      }
    } else {
      this.selectedBulkStudentIds.clear();
    }
  }

  setBulkPreset(preset: 'FullFree' | 'FlatAmount' | 'Percent'): void {
    const selectedHead = this.bulkFeeHeads.find(h => h.feeHeadId && h.feeHeadId === this.bulkFilterForm.value.feeHeadId);
    const headLabel = selectedHead?.headName || 'Tuition Fee';
    if (preset === 'FullFree') {
      this.bulkActionForm.patchValue({
        waiverPreset: 'FullFree',
        discountValue: 100,
        concessionType: 'EWS_RTE',
        title: `Poor / Free-Ship ${headLabel} Waiver`,
        pendingBillMode: this.bulkFilterForm.value.feeHeadId ? 'RemoveHead' : 'ConcessionItem'
      });
    } else if (preset === 'FlatAmount') {
      this.bulkActionForm.patchValue({
        waiverPreset: 'FlatAmount',
        discountValue: selectedHead?.currentAmount ? Math.round(selectedHead.currentAmount / 2) : 100,
        pendingBillMode: 'ConcessionItem',
        title: `${headLabel} Concession`
      });
    } else {
      this.bulkActionForm.patchValue({
        waiverPreset: 'Percent',
        discountValue: 50,
        pendingBillMode: 'ConcessionItem',
        title: `${headLabel} % Concession`
      });
    }
  }

  applyBulkPoorWaiver(): void {
    if (this.bulkSelectedCount === 0 || this.bulkActionForm.invalid) return;
    const fv = this.bulkActionForm.value;
    const ff = this.bulkFilterForm.value;
    const selectedHead = this.bulkFeeHeads.find(h => h.feeHeadId && h.feeHeadId === ff.feeHeadId) || null;
    const isFullFree = fv.waiverPreset === 'FullFree';
    const discountMode: 'FixedAmount' | 'Percentage' = (isFullFree || fv.waiverPreset === 'Percent') ? 'Percentage' : 'FixedAmount';
    const discountValue = isFullFree ? 100 : Number(fv.discountValue || 0);
    if (discountValue <= 0) return;

    const pendingBillMode: 'RemoveHead' | 'ConcessionItem' = (fv.pendingBillMode === 'RemoveHead' && this.canBulkRemoveHead)
      ? 'RemoveHead'
      : 'ConcessionItem';

    let applicableFrom: string | null = null;
    let applicableTo: string | null = null;
    if (fv.applicationScope !== 'SelectedPendingInvoices') {
      if (fv.validityMode === 'sessionEnd') {
        const endSrc = this.bulkCurrentSessionEnd;
        applicableTo = endSrc ? this.toIstDateStr(endSrc) : null;
      } else if (fv.validityMode === 'custom') {
        applicableFrom = this.toIstDateStr(fv.applicableFrom) || null;
        applicableTo = this.toIstDateStr(fv.applicableTo) || null;
      }
    }

    const headDesc = selectedHead?.headName || 'All Recurring Heads';
    const discDesc = discountMode === 'Percentage' ? `${discountValue}% Off` : `₹${discountValue}/mo Off`;
    const billDesc = pendingBillMode === 'RemoveHead' ? 'REMOVE Head completely from unpaid bills' : 'Apply -₹ Concession on unpaid bills';

    this.confirmDialog.confirm(
      'Confirm Bulk Poor / Free-Ship Waiver',
      `Apply "${discDesc}" on "${headDesc}" for ${this.bulkSelectedCount} selected student(s)?\n\nPending Bills Action: ${billDesc}\nFee Heads Master stays untouched for all other students.`,
      `Apply to ${this.bulkSelectedCount} Student(s)`,
      'Cancel',
      'success'
    ).subscribe(confirmed => {
      if (!confirmed) return;

      const payload: BulkApplyStudentDiscountRequest = {
        studentIds: Array.from(this.selectedBulkStudentIds),
        feeHeadId: selectedHead?.feeHeadId || null,
        targetHeadName: selectedHead?.headName || null,
        concessionType: fv.concessionType || 'EWS_RTE',
        title: (fv.title || 'Poor / Free-Ship Fee Waiver').trim(),
        discountMode,
        discountValue,
        applicationScope: fv.applicationScope || 'PendingAndFuture',
        pendingBillMode,
        applicableFrom,
        applicableTo,
        approvedBy: fv.approvedBy?.trim() || null,
        remarks: fv.remarks?.trim() || null
      };

      this.saving = true;
      this.feesService.bulkApplyStudentDiscount(payload).subscribe({
        next: (res) => {
          this.saving = false;
          this.selectedBulkStudentIds.clear();
          this.loadBulkPoorRoster(false);
          this.loadData();
          this.confirmDialog.alert(
            'Bulk Waiver Applied',
            res.message + (res.messageHi ? `\n\n${res.messageHi}` : ''),
            'success'
          );
        },
        error: (err) => {
          this.saving = false;
          this.confirmDialog.alert('Bulk Waiver Failed', err?.error?.message || 'Failed to apply bulk waiver.', 'danger');
        }
      });
    });
  }

  loadClassesAndBatches(): void {
    if (this.authService.hasSchoolModule()) {
      this.schoolService.getClasses(true).subscribe({
        next: cls => { this.schoolClasses = cls || []; },
        error: () => {}
      });
    }
    if (this.authService.hasCoachingModule()) {
      const bId = this.authService.selectedBranchId() || undefined;
      this.batchesService.getBatches(bId).subscribe({
        next: b => { this.batches = b || []; },
        error: () => {}
      });
    }
  }

  loadMonthExemptions(): void {
    this.loading = true;
    const branchId = this.authService.selectedBranchId() || undefined;
    const ef = this.exemptionFilterForm.value;
    this.feesService.getMonthExemptionsPaged({
      pageNumber: this.exemptionsPageIndex + 1,
      pageSize: this.exemptionsPageSize,
      branchId,
      year: ef.year ? Number(ef.year) : null,
      status: ef.status || 'all',
      waiverScope: ef.waiverScope || 'all',
      search: ef.search?.trim() || undefined,
      sortBy: this.exemptionsSortBy,
      sortDescending: this.exemptionsSortDesc
    }).subscribe({
      next: res => {
        this.monthExemptions = res?.items || [];
        this.exemptionsTotalCount = res?.totalCount ?? this.monthExemptions.length;
        this.exemptionActiveCountTotal = res?.activeCount ?? this.monthExemptions.filter(x => x.isActive).length;
        if (Array.isArray(res?.availableYears)) {
          this.exemptionAvailableYears = res.availableYears;
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  onExemptionsSortChange(sort: Sort): void {
    this.exemptionsSortBy = sort.active || 'createdAt';
    this.exemptionsSortDesc = sort.direction === 'desc';
    this.exemptionsPageIndex = 0;
    this.loadMonthExemptions();
  }

  onExemptionsPage(event: PageEvent): void {
    this.exemptionsPageIndex = event.pageIndex;
    this.exemptionsPageSize = event.pageSize;
    this.loadMonthExemptions();
  }

  resetExemptionFilters(): void {
    this.exemptionsPageIndex = 0;
    this.exemptionFilterForm.reset({
      search: '',
      year: '',
      waiverScope: 'all',
      status: 'all'
    });
  }

  loadExemptionPreview(): void {
    const v = this.exemptionForm.getRawValue();
    this.feesService.previewMonthExemption({
      year: Number(v.year),
      month: Number(v.month),
      branchId: this.authService.selectedBranchId() || null,
      scopeMode: v.scopeMode || 'all',
      classIds: Array.isArray(v.classIds) ? v.classIds : [],
      batchId: v.batchId || null,
      waiverScope: v.waiverScope || 'FullMonth',
      discountPercent: v.waiverScope === 'FullMonth' ? 100 : (Number(v.discountPercent) || 100),
      feeHeadIds: v.waiverScope === 'SpecificHeads' ? (v.feeHeadIds || []) : [],
      invoiceAction: v.invoiceAction || 'CancelUnpaid',
      creditPaidToAdvance: !!v.creditPaidToAdvance,
      reason: v.reason || ''
    }).subscribe({
      next: res => {
        this.exemptionPreview = res;
        if (Array.isArray(res?.availableYears) && res.availableYears.length > 0) {
          const merged = new Set([...this.exemptionYears, ...res.availableYears]);
          this.exemptionYears = Array.from(merged).sort((a, b) => a - b);
        }
      },
      error: () => {}
    });
  }

  submitMonthExemption(): void {
    this.exemptionForm.markAllAsTouched();
    if (this.exemptionForm.invalid || this.saving) return;

    const v = this.exemptionForm.getRawValue();
    const mName = this.monthsList.find(m => m.value === Number(v.month))?.name || String(v.month);
    const periodLabel = `${mName} ${v.year}`;
    const prev = this.exemptionPreview;
    const summaryText = prev
      ? `Apply ${v.waiverScope === 'FullMonth' ? '100% Complete Exemption' : `${v.discountPercent}% Relief`} for ${periodLabel}?\n\n• Reason: ${v.reason}\n• Eligible Students: ${prev.eligibleStudentsCount}\n• Unpaid Monthly Bills (${v.invoiceAction === 'CancelUnpaid' ? 'Void/Remove' : 'Waive ₹0'}): ${prev.unpaidMonthlyInvoicesCount} (₹${prev.unpaidMonthlyAmount})\n• Paid Bills Advance Wallet Credit: ${prev.paidOrPartialInvoicesCount} (₹${prev.refundableToAdvanceAmount})\n\nFuture invoice runs (Catch-Up, Regular Billing & Auto-Pilot) will automatically honor this exemption!`
      : `Apply emergency month fee exemption for ${periodLabel} (${v.reason})?`;

    this.confirmDialog.confirm(
      `Confirm Month Exemption (${periodLabel})`,
      summaryText,
      'Yes, Apply & Lock Month',
      'Cancel',
      'warning'
    ).subscribe(confirmed => {
      if (!confirmed) return;

      this.saving = true;
      this.loading = true;
      this.feesService.applyMonthExemption({
        year: Number(v.year),
        month: Number(v.month),
        branchId: this.authService.selectedBranchId() || null,
        scopeMode: v.scopeMode || 'all',
        classIds: Array.isArray(v.classIds) ? v.classIds : [],
        batchId: v.batchId || null,
        waiverScope: v.waiverScope || 'FullMonth',
        discountPercent: v.waiverScope === 'FullMonth' ? 100 : (Number(v.discountPercent) || 100),
        feeHeadIds: v.waiverScope === 'SpecificHeads' ? (v.feeHeadIds || []) : [],
        invoiceAction: v.invoiceAction || 'CancelUnpaid',
        creditPaidToAdvance: !!v.creditPaidToAdvance,
        reason: String(v.reason || '').trim()
      }).subscribe({
        next: res => {
          this.saving = false;
          this.loading = false;
          this.exemptionForm.patchValue({ reason: '' }, { emitEvent: false });
          this.loadMonthExemptions();
          this.loadExemptionPreview();
          this.loadStats();
          this.confirmDialog.alert(
            'Month Waiver Applied',
            res.message || 'Emergency month fee waiver applied.',
            'success',
            {
              titleEn: 'Month Waiver Applied',
              titleHi: 'मासिक शुल्क माफी लागू हो गई',
              messageEn: res.message,
              messageHi: res.messageHi || res.message
            }
          );
        },
        error: err => {
          this.saving = false;
          this.loading = false;
          this.confirmDialog.alert('Failed to Apply Waiver', err?.error?.message || 'Error applying month exemption.', 'danger');
        }
      });
    });
  }

  revertMonthExemption(ex: FeeMonthExemption): void {
    this.confirmDialog.confirm(
      `Revert Exemption Lock (${ex.periodLabel})?`,
      `Are you sure you want to deactivate the exemption "${ex.reason}" for ${ex.periodLabel} (${ex.className || 'All Classes'})?\n\nOnce reverted, future Catch-Up or Monthly invoice generation will be allowed to bill ${ex.periodLabel} again.`,
      'Yes, Revert Lock',
      'Cancel',
      'warning'
    ).subscribe(confirmed => {
      if (!confirmed) return;

      this.loading = true;
      this.feesService.revertMonthExemption(ex.id).subscribe({
        next: res => {
          this.loading = false;
          this.loadMonthExemptions();
          this.loadExemptionPreview();
          this.confirmDialog.alert('Exemption Reverted', res?.message || 'Exemption lock deactivated.', 'success');
        },
        error: err => {
          this.loading = false;
          this.confirmDialog.alert('Revert Failed', err?.error?.message || 'Failed to revert exemption.', 'danger');
        }
      });
    });
  }

  loadData(): void {
    this.loadStats();
    if (this.activeSection === 'month-waiver') {
      this.loadMonthExemptions();
      this.loadExemptionPreview();
    } else if (this.activeSection === 'bulk-poor-waiver') {
      this.loadBulkPoorRoster(false);
    } else {
      this.loadConcessions();
    }
  }

  loadConcessions(): void {
    this.loading = true;
    const branchId = this.authService.selectedBranchId() || undefined;
    const val = this.filterForm.value;

    this.feesService.getConcessionsPaged({
      pageNumber: this.concessionsPageIndex + 1,
      pageSize: this.concessionsPageSize,
      search: val.searchTerm,
      concessionType: val.concessionType,
      classId: val.classId || undefined,
      status: val.status,
      branchId,
      sortBy: this.concessionsSortBy,
      sortDescending: this.concessionsSortDesc
    }).subscribe({
      next: (res) => {
        this.concessions = res?.items || [];
        this.concessionsTotalCount = res?.totalCount ?? this.concessions.length;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to load concessions', err);
      }
    });
  }

  onConcessionsSortChange(sort: Sort): void {
    this.concessionsSortBy = sort.active || 'createdAt';
    this.concessionsSortDesc = sort.direction === 'desc';
    this.concessionsPageIndex = 0;
    this.loadConcessions();
  }

  onConcessionsPage(event: PageEvent): void {
    this.concessionsPageIndex = event.pageIndex;
    this.concessionsPageSize = event.pageSize;
    this.loadConcessions();
  }

  loadStats(): void {
    const branchId = this.authService.selectedBranchId() || undefined;
    this.feesService.getConcessionStats(branchId).subscribe({
      next: (res) => {
        this.stats = res;
      },
      error: () => {}
    });
  }

  loadFeeHeads(): void {
    this.feesService.getFeeHeads(true).subscribe({
      next: (heads) => {
        this.feeHeadsList = (heads || []).filter((h: any) => h.isActive !== false);
      },
      error: () => {}
    });
  }

  resetFilters(): void {
    this.concessionsPageIndex = 0;
    this.filterForm.reset({
      searchTerm: '',
      concessionType: 'all',
      classId: '',
      status: 'all'
    });
  }

  // Candidate Search
  searchCandidates(term: string): void {
    this.searchingStudents = true;

    this.coachingService.getStudentsPaged(1, 15, term, 'studentName', false).subscribe({
      next: (res) => {
        this.searchingStudents = false;
        this.candidateStudents = res?.items || [];
      },
      error: () => {
        this.searchingStudents = false;
        this.candidateStudents = [];
      }
    });
  }

  selectStudent(st: any): void {
    this.selectedStudent = st;
    this.candidateStudents = [];
    this.studentSearchControl.setValue('', { emitEvent: false });
  }

  clearSelectedStudent(): void {
    this.selectedStudent = null;
  }

  openAddModal(): void {
    this.selectedStudent = null;
    this.candidateStudents = [];
    this.studentSearchControl.reset();
    this.concessionForm.reset({
      concessionType: 'SiblingDiscount',
      title: 'Sibling Discount (2nd Child)',
      discountMode: 'Percentage',
      discountValue: 20,
      feeHeadId: null,
      applicableFrom: this.toIstDateStr(new Date()),
      applicableTo: this.sessionInfo?.sessionEndDate || null,
      approvedBy: this.authService.currentUser()?.fullName || 'Administration',
      remarks: '',
      applyToExistingPendingInvoices: true
    });
    this.showAddModal = true;
  }

  applySessionEndToCreate(): void {
    if (this.sessionInfo?.sessionEndDate) {
      this.concessionForm.patchValue({ applicableTo: this.sessionInfo.sessionEndDate });
    }
  }

  closeAddModal(): void {
    this.showAddModal = false;
  }

  openEditModal(c: StudentFeeConcession): void {
    this.editingConcession = c;
    const toStr = this.toIstDateStr(c.applicableTo);
    const vMode = !toStr ? 'ongoing' : (this.sessionInfo?.sessionEndDate === toStr ? 'sessionEnd' : 'custom');
    this.editConcessionForm.reset({
      title: c.title,
      status: c.status === 'Suspended' ? 'Suspended' : 'Active',
      discountMode: c.discountMode,
      discountValue: c.discountValue,
      feeHeadId: c.feeHeadId || null,
      applicableFrom: this.toIstDateStr(c.applicableFrom),
      validityMode: vMode,
      applicableTo: toStr || this.sessionInfo?.sessionEndDate || this.toIstDateStr(new Date()),
      approvedBy: c.approvedBy || '',
      remarks: c.remarks || ''
    });
    this.showEditModal = true;
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.editingConcession = null;
  }

  submitEditConcession(): void {
    if (this.editConcessionForm.invalid || !this.editingConcession || this.saving) return;
    const fv = this.editConcessionForm.value;
    const clearTo = fv.validityMode === 'ongoing';
    const endDate = fv.validityMode === 'sessionEnd'
      ? (this.sessionInfo?.sessionEndDate || null)
      : (fv.validityMode === 'custom' ? (fv.applicableTo || null) : null);

    if (!clearTo && !endDate) {
      this.confirmDialog.alert('Missing End Date', 'Please select a Valid Until date.', 'warning');
      return;
    }

    this.saving = true;
    this.feesService.updateConcession(this.editingConcession.id, {
      title: fv.title?.trim(),
      status: fv.status,
      discountMode: fv.discountMode,
      discountValue: Number(fv.discountValue),
      feeHeadId: fv.feeHeadId || null,
      updateFeeHead: true,
      applicableFrom: fv.applicableFrom || null,
      applicableTo: endDate,
      clearApplicableTo: clearTo,
      approvedBy: fv.approvedBy?.trim() || null,
      remarks: fv.remarks?.trim() || null
    }).subscribe({
      next: () => {
        this.saving = false;
        this.closeEditModal();
        this.loadData();
        this.confirmDialog.alert('Concession Updated', 'Validity restriction and rule settings updated successfully.', 'success');
      },
      error: err => {
        this.saving = false;
        this.confirmDialog.alert('Update Failed', err?.error?.message || 'Could not update concession rule.', 'danger');
      }
    });
  }

  onCategoryChanged(cat: string): void {
    switch (cat) {
      case 'SiblingDiscount':
        this.concessionForm.patchValue({
          title: 'Sibling Discount (2nd Child)',
          discountMode: 'Percentage',
          discountValue: 20
        });
        break;
      case 'MeritScholarship':
        this.concessionForm.patchValue({
          title: 'Board Exam 90%+ Merit Scholarship',
          discountMode: 'Percentage',
          discountValue: 50
        });
        break;
      case 'StaffWard':
        this.concessionForm.patchValue({
          title: 'Institutional Staff Ward Waiver',
          discountMode: 'Percentage',
          discountValue: 100
        });
        break;
      case 'EWS_RTE':
        this.concessionForm.patchValue({
          title: 'RTE / EWS Government Concession',
          discountMode: 'Percentage',
          discountValue: 100
        });
        break;
      case 'SportsQuota':
        this.concessionForm.patchValue({
          title: 'State Sports Championship Quota',
          discountMode: 'Percentage',
          discountValue: 25
        });
        break;
      default:
        this.concessionForm.patchValue({
          title: 'Management Discretion Waiver',
          discountMode: 'FixedAmount',
          discountValue: 500
        });
        break;
    }
  }

  submitConcession(): void {
    if (this.concessionForm.invalid || !this.selectedStudent || this.saving) return;

    this.saving = true;
    const val = this.concessionForm.value;
    const dto: CreateFeeConcessionDto = {
      studentId: this.selectedStudent.id,
      concessionType: val.concessionType,
      title: val.title.trim(),
      discountMode: val.discountMode,
      discountValue: Number(val.discountValue),
      feeHeadId: val.feeHeadId || null,
      applicableFrom: val.applicableFrom ? new Date(val.applicableFrom).toISOString() : null,
      applicableTo: val.applicableTo ? new Date(val.applicableTo).toISOString() : null,
      approvedBy: val.approvedBy?.trim() || null,
      remarks: val.remarks?.trim() || null,
      applyToExistingPendingInvoices: !!val.applyToExistingPendingInvoices
    };

    this.feesService.createConcession(dto).subscribe({
      next: (created) => {
        this.saving = false;
        this.closeAddModal();
        this.loadData();
        const retroNote = (created?.retroactiveInvoicesUpdated && created.retroactiveInvoicesUpdated > 0)
          ? ` Also updated ${created.retroactiveInvoicesUpdated} existing pending invoice(s) (-₹${Number(created.retroactiveTotalDiscount || 0).toLocaleString('en-IN')}).`
          : '';
        this.confirmDialog.alert(
          'Concession Granted',
          `Fee concession granted successfully for ${this.selectedStudent.studentName}.${retroNote} Automated invoice billing will also apply this discount going forward!`,
          'success'
        );
      },
      error: (err) => {
        this.saving = false;
        this.confirmDialog.alert('Failed to Grant Concession', err?.error?.message || err.message || 'Error granting concession.', 'danger');
      }
    });
  }

  toggleConcessionStatus(c: StudentFeeConcession): void {
    const newStatus = c.status === 'Active' ? 'Suspended' : 'Active';
    const actionLabel = newStatus === 'Active' ? 'Activate' : 'Suspend';

    this.confirmDialog.confirm(
      `${actionLabel} Concession`,
      `Are you sure you want to ${actionLabel.toLowerCase()} the concession "${c.title}" for ${c.studentName}?`,
      `Yes, ${actionLabel}`,
      'Cancel',
      newStatus === 'Active' ? 'success' : 'warning'
    ).subscribe(confirmed => {
      if (!confirmed) return;

      this.feesService.updateConcessionStatus(c.id, { status: newStatus }).subscribe({
        next: () => {
          c.status = newStatus;
          this.loadStats();
          this.confirmDialog.alert('Status Updated', `Concession status changed to ${newStatus}.`, 'success');
        },
        error: (err) => {
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to update concession status.', 'danger');
        }
      });
    });
  }

  deleteConcession(c: StudentFeeConcession): void {
    this.confirmDialog.confirm(
      'Delete Fee Concession',
      `Are you sure you want to delete the concession "${c.title}" for ${c.studentName}? Future invoices will no longer receive this discount.`,
      'Yes, Delete',
      'Cancel',
      'danger'
    ).subscribe(confirmed => {
      if (!confirmed) return;

      this.feesService.deleteConcession(c.id).subscribe({
        next: () => {
          this.concessions = this.concessions.filter(x => x.id !== c.id);
          this.loadStats();
          this.confirmDialog.alert('Deleted', 'Fee concession removed successfully.', 'success');
        },
        error: (err) => {
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to remove concession.', 'danger');
        }
      });
    });
  }

  getCategoryLabel(type: string): string {
    switch (type) {
      case 'SiblingDiscount': return '👨‍👩‍👧 Sibling Discount';
      case 'MeritScholarship': return '🌟 Merit Scholarship';
      case 'StaffWard': return '👨‍🏫 Staff Ward';
      case 'EWS_RTE': return '🤝 EWS / RTE';
      case 'SportsQuota': return '🏆 Sports Quota';
      default: return '🎁 Management';
    }
  }

  getCategoryBadgeClass(type: string): string {
    switch (type) {
      case 'SiblingDiscount': return 'cat-sibling';
      case 'MeritScholarship': return 'cat-merit';
      case 'StaffWard': return 'cat-staff';
      case 'EWS_RTE': return 'cat-ews';
      case 'SportsQuota': return 'cat-sports';
      default: return 'cat-mgmt';
    }
  }

  // ── Admission Offers & Early Bird Master Actions ──
  loadAdmissionOffers(): void {
    const branchId = this.authService.selectedBranchId() || null;
    this.feesService.getAdmissionOffers(branchId).subscribe({
      next: list => { this.admissionOffers = list || []; },
      error: () => {}
    });
    this.feesService.getAdmissionOfferAnalytics(branchId).subscribe({
      next: stats => { this.offerAnalytics = stats; },
      error: () => {}
    });
  }

  openAdmissionOfferDialog(campaign: AdmissionOfferCampaign | null): void {
    const ref = this.dialog.open(AdmissionOfferDialogComponent, {
      width: 'min(920px, 96vw)',
      maxWidth: '96vw',
      maxHeight: '92vh',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog',
      data: {
        campaign,
        feeHeads: this.feeHeadsList,
        schoolClasses: this.schoolClasses,
        batches: this.batches,
        branchId: this.authService.selectedBranchId() || null
      }
    });
    ref.afterClosed().subscribe(saved => {
      if (saved) {
        this.loadAdmissionOffers();
        this.confirmDialog.alert(
          campaign ? 'Offer Scheme Updated' : 'Offer Scheme Created',
          `"${saved.title}" is now live and synced with the New Admission screen.`,
          'success'
        );
      }
    });
  }

  toggleAdmissionOffer(camp: AdmissionOfferCampaign): void {
    const nextStatus = camp.isActive ? 'Paused' : 'Active';
    this.feesService.toggleAdmissionOfferStatus(camp.id, nextStatus).subscribe({
      next: () => {
        this.loadAdmissionOffers();
      },
      error: err => {
        this.confirmDialog.alert('Update Failed', err?.error?.message || 'Could not toggle offer status.', 'danger');
      }
    });
  }

  deleteAdmissionOffer(camp: AdmissionOfferCampaign): void {
    this.confirmDialog.confirm(
      'Delete Admission Offer Scheme?',
      `Delete "${camp.title}"? Existing students who already received concessions under this offer will remain untouched.`,
      'Delete',
      'Cancel',
      'danger'
    ).subscribe(ok => {
      if (!ok) return;
      this.feesService.deleteAdmissionOffer(camp.id).subscribe({
        next: () => {
          this.loadAdmissionOffers();
          this.confirmDialog.alert('Deleted', `"${camp.title}" removed.`, 'success');
        },
        error: err => {
          this.confirmDialog.alert('Error', err?.error?.message || 'Failed to delete offer.', 'danger');
        }
      });
    });
  }

  getApproachLabel(approach: string): string {
    switch (approach) {
      case 'PhaseWiseSlabs': return 'Phase-Wise Slabs';
      case 'FirstNMonthsFree': return 'First N Months Free';
      default: return 'Date-Range Waiver';
    }
  }
}
