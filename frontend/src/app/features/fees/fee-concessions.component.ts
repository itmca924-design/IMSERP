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
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatCheckboxModule } from '@angular/material/checkbox';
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
  FeeSessionInfo
} from '../../core/services/fees.service';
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
    MatTooltipModule,
    MatChipsModule,
    MatCheckboxModule,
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
            <button (click)="loadData()" [disabled]="loading" class="action-btn" matButton="filled">
              <mat-icon>refresh</mat-icon> Refresh
            </button>
            <button type="button" color="primary" (click)="switchSection('month-waiver')" class="action-btn" matButton="filled" matTooltip="Emergency / Flood Class-Wise Month Fee Waiver & Exemption Lock">
              <mat-icon>shield_moon</mat-icon> Emergency Month Waiver
            </button>
            <button color="primary" (click)="openAddModal()" class="action-btn" matButton="filled">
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
    
            <mat-form-field appearance="outline" class="select-field">
              <mat-label>Status</mat-label>
              <mat-select formControlName="status">
                <mat-option value="all">All Statuses</mat-option>
                <mat-option value="Active">Active</mat-option>
                <mat-option value="Suspended">Suspended</mat-option>
                <mat-option value="Expired">Expired</mat-option>
              </mat-select>
            </mat-form-field>
    
            <button (click)="resetFilters()" type="button" class="reset-btn app-button-cancel" matButton="filled">
              <mat-icon>clear_all</mat-icon> Reset
            </button>
          </div>
        </form>
      </mat-card>
    
      <!-- Concessions Data Table -->
      <mat-card class="table-card">
        <div class="table-responsive">
          @if (concessions.length > 0) {
            <table class="custom-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Concession Policy</th>
                  <th>Category</th>
                  <th>Discount Benefit</th>
                  <th>Scope / Applicable Head</th>
                  <th>Validity Window</th>
                  <th>Status</th>
                  <th>Approved By</th>
                  <th style="text-align: right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (c of concessions; track c) {
                  <tr>
                    <td>
                      <div class="student-cell">
                        <div class="student-avatar">
                          <mat-icon>person</mat-icon>
                        </div>
                        <div class="student-meta">
                          <span class="st-name">{{ c.studentName }}</span>
                          <span class="st-sub">
                            Roll: <strong>{{ c.rollNumber }}</strong>
                            @if (c.admissionNumber) {
                              <span> &bull; Adm: <strong>{{ c.admissionNumber }}</strong></span>
                            }
                          </span>
                          @if (c.classOrBatchName) {
                            <span class="st-class">{{ c.classOrBatchName }}</span>
                          }
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="concession-title font-bold">{{ c.title }}</span>
                      @if (c.remarks) {
                        <div class="concession-remarks">{{ c.remarks }}</div>
                      }
                    </td>
                    <td>
                      <span class="badge-cat" [ngClass]="getCategoryBadgeClass(c.concessionType)">
                        {{ getCategoryLabel(c.concessionType) }}
                      </span>
                    </td>
                    <td>
                      <div class="discount-val-pill">
                        <span class="val font-bold">
                          {{ c.discountMode === 'Percentage' ? (c.discountValue + '% Off') : ('₹' + (c.discountValue | number:'1.2-2') + ' Flat') }}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span class="head-pill" [class.all-heads]="!c.feeHeadName">
                        {{ c.feeHeadName ? c.feeHeadName : 'All Tuition & Applicable Heads' }}
                      </span>
                    </td>
                    <td>
                      <div class="validity-wrap">
                        <span class="valid-from">From: {{ c.applicableFrom | date:'dd MMM yyyy':'Asia/Kolkata' }}</span>
                        @if (c.applicableTo) {
                          <span class="valid-to">To: {{ c.applicableTo | date:'dd MMM yyyy':'Asia/Kolkata' }}</span>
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
                        {{ c.status }}
                      </span>
                    </td>
                    <td>
                      <span class="approved-by text-muted">{{ c.approvedBy || 'Administration' }}</span>
                    </td>
                    <td style="text-align: right;">
                      <div class="row-actions">
                        <button color="primary" (click)="openEditModal(c)" matTooltip="Edit Rule / Restrict End Date" mat-icon-button>
                          <mat-icon>edit_calendar</mat-icon>
                        </button>
                        <button (click)="toggleConcessionStatus(c)" [matTooltip]="c.status === 'Active' ? 'Pause / Restrict Future' : 'Resume Future Bills'" mat-icon-button>
                          <mat-icon [color]="c.status === 'Active' ? 'warn' : 'primary'">
                            {{ c.status === 'Active' ? 'pause_circle_outline' : 'play_circle_outline' }}
                          </mat-icon>
                        </button>
                        <button color="warn" (click)="deleteConcession(c)" matTooltip="Delete Concession" mat-icon-button>
                          <mat-icon>delete</mat-icon>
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
            <span class="ex-count-badge">{{ monthExemptions.length }} Records</span>
          </div>
          <div class="table-responsive">
            @if (monthExemptions.length > 0) {
              <table class="custom-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Classes / Scope</th>
                    <th>Relief Coverage</th>
                    <th>Official Reason</th>
                    <th>Impact &amp; Wallet Credit</th>
                    <th>Created (IST)</th>
                    <th>Status</th>
                    <th style="text-align: right;">Action</th>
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
                      <td style="text-align: right;">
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
              <div class="empty-state-box">
                <mat-icon class="empty-icon">verified_user</mat-icon>
                <h3>No Emergency Month Exemptions Configured</h3>
                <p>Use the form above whenever you need to declare an emergency/disaster fee waiver for any month across classes.</p>
              </div>
            }
          </div>
        </mat-card>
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
        <div class="modal-backdrop">
          <div class="modal-dialog-box" style="max-width: 680px;">
            <div class="modal-header">
              <div class="modal-title-wrap">
                <div class="header-icon-box" style="width: 38px; height: 38px;">
                  <mat-icon style="font-size: 20px; width: 20px; height: 20px;">edit_calendar</mat-icon>
                </div>
                <div>
                  <h2 style="margin: 0;">Edit / Restrict Student Concession</h2>
                  <p class="modal-sub" style="margin: 2px 0 0; font-size: 0.8rem; color: #3b82f6;">
                    <strong>{{ editingConcession.studentName }}</strong> ({{ editingConcession.rollNumber }}) &bull; {{ editingConcession.classOrBatchName }}
                  </p>
                </div>
              </div>
              <button (click)="closeEditModal()" [disabled]="saving" mat-icon-button>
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

    /* Filter Card */
    .filter-card {
      padding: 16px 20px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;

      .filter-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 14px;
      }

      .search-field {
        flex: 2;
        min-width: 260px;
        margin-bottom: -1.25em;
      }

      .select-field {
        flex: 1;
        min-width: 190px;
        margin-bottom: -1.25em;
      }

      .reset-btn {
        margin-top: 4px;
        height: 48px;
        color: #64748b;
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
        padding: 12px 16px;
        color: #475569;
        font-weight: 600;
        font-size: 0.78rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        border-bottom: 1px solid #e2e8f0;
        white-space: nowrap;
      }

      tbody td {
        padding: 14px 16px;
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

        .st-name {
          font-weight: 700;
          color: #1e293b;
        }

        .st-sub {
          font-size: 0.78rem;
          color: #64748b;
        }

        .st-class {
          font-size: 0.75rem;
          font-weight: 600;
          color: #2563eb;
        }
      }
    }

    .concession-title {
      font-size: 0.92rem;
      color: #1e293b;
    }

    .concession-remarks {
      font-size: 0.75rem;
      color: #64748b;
      font-style: italic;
      margin-top: 2px;
    }

    .badge-cat {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;

      &.cat-sibling { background: #f3e8ff; color: #7e22ce; border: 1px solid #d8b4fe; }
      &.cat-merit { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
      &.cat-staff { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
      &.cat-ews { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
      &.cat-sports { background: #ffedd5; color: #c2410c; border: 1px solid #fed7aa; }
      &.cat-mgmt { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
    }

    .discount-val-pill {
      display: inline-block;
      padding: 4px 10px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 8px;
      color: #15803d;
      font-size: 0.92rem;
    }

    .head-pill {
      font-size: 0.8rem;
      padding: 3px 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      color: #334155;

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
      font-size: 0.75rem;
      color: #475569;

      .valid-ongoing {
        color: #16a34a;
        font-weight: 600;
      }
    }

    .status-chip {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 0.72rem;
      font-weight: 600;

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
      .filter-card .filter-row {
        flex-direction: column;
        align-items: stretch;
      }
      .search-field, .select-field {
        width: 100%;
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
  activeSection: 'concessions' | 'month-waiver' = 'concessions';

  concessions: StudentFeeConcession[] = [];
  stats: FeeConcessionStats | null = null;
  feeHeadsList: FeeHead[] = [];
  schoolClasses: SchoolClassDto[] = [];
  batches: BatchDto[] = [];
  monthExemptions: FeeMonthExemption[] = [];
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
    private confirmDialog: ConfirmDialogService
  ) {
    const nowIst = new Date();
    const curYr = nowIst.getFullYear();
    const curMo = nowIst.getMonth() + 1;
    this.exemptionYears = [curYr - 1, curYr, curYr + 1];

    this.filterForm = this.fb.group({
      searchTerm: [''],
      concessionType: ['all'],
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
    this.feesService.getFeeSessionInfo().subscribe({
      next: info => { this.sessionInfo = info; },
      error: () => {}
    });

    // Auto-search on filter changes
    this.subs.push(
      this.filterForm.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe(() => {
          this.loadConcessions();
        }),
      this.exemptionForm.valueChanges
        .pipe(debounceTime(250))
        .subscribe(() => {
          if (this.activeSection === 'month-waiver') {
            this.loadExemptionPreview();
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
    return (this.monthExemptions || []).filter(x => x.isActive).length;
  }

  get filteredExemptionBatches(): BatchDto[] {
    if (!this.authService.hasCoachingModule()) return [];
    const selClasses: string[] = this.exemptionForm?.value?.classIds || [];
    if (selClasses.length === 0) return this.batches;
    return (this.batches || []).filter(b => !b.classId || selClasses.includes(b.classId));
  }

  switchSection(section: 'concessions' | 'month-waiver'): void {
    this.activeSection = section;
    if (section === 'month-waiver') {
      this.loadMonthExemptions();
      this.loadExemptionPreview();
    }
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
    const branchId = this.authService.selectedBranchId() || undefined;
    this.feesService.getMonthExemptions(branchId).subscribe({
      next: list => { this.monthExemptions = list || []; },
      error: () => {}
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
    this.loadConcessions();
    this.loadStats();
  }

  loadConcessions(): void {
    this.loading = true;
    const branchId = this.authService.selectedBranchId() || undefined;
    const val = this.filterForm.value;

    this.feesService.getConcessions({
      search: val.searchTerm,
      concessionType: val.concessionType,
      status: val.status,
      branchId
    }).subscribe({
      next: (list) => {
        this.concessions = list || [];
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        console.error('Failed to load concessions', err);
      }
    });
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
    this.filterForm.reset({
      searchTerm: '',
      concessionType: 'all',
      status: 'all'
    });
    this.loadConcessions();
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
      applicableTo: null,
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
}
