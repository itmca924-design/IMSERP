import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatExpansionModule } from '@angular/material/expansion';
import { FeesService, FeeHead, ClassFeeStructureItem, SaveClassFeeStructureBatch } from '../../core/services/fees.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { SchoolService, SchoolClassDto } from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { QuickSettingsService } from '../../core/services/quick-settings.service';
import { FeeHeadsReportDialogComponent } from './fee-heads-report-dialog.component';
import { ClassFeeMatrixReportDialogComponent } from './class-fee-matrix-report-dialog.component';

@Component({
  selector: 'app-fee-master-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatTabsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatCheckboxModule,
    MatSlideToggleModule,
    MatPaginatorModule,
    MatSortModule,
    MatExpansionModule
  ],
  template: `
    <div class="dialog-container">
      <div class="dialog-title-bar">
        <div class="title-with-icon">
          <div class="icon-bubble">
            <mat-icon>account_balance</mat-icon>
          </div>
          <div>
            <h2 class="main-title">{{ dialogTitle }}</h2>
            <p class="sub-title">{{ dialogSubtitle }}</p>
          </div>
        </div>
        <button type="button" class="close-btn" (click)="onClose()" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>
    
      <mat-tab-group class="fee-tabs" animationDuration="150ms">
        <!-- TAB 1: Fee Heads Master Catalog -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">category</mat-icon>
            <span>Fee Heads Master ({{ feeHeads.length }})</span>
          </ng-template>
    
          <div class="tab-content">
            <!-- Add / Edit Fee Head Panel -->
            <div class="add-head-box">
              <div class="box-header">
                <strong><mat-icon>add_circle</mat-icon> Create / Update Fee Head</strong>
                <button type="button" class="preset-btn" (click)="seedStandardHeads()" [disabled]="seedingPresets" matButton="filled">
                  @if (seedingPresets) {
                    <mat-spinner diameter="16" class="btn-spinner"></mat-spinner>
                  }
                  @if (!seedingPresets) {
                    <mat-icon>sync</mat-icon>
                  }
                  <span>Sync Fee Heads from Database</span>
                </button>
              </div>
              <form [formGroup]="headForm" (ngSubmit)="onSaveHead()" class="head-form-grid">
                <mat-form-field appearance="outline" class="field-col">
                  <mat-label>Fee Head Name</mat-label>
                  <input matInput formControlName="name" placeholder="e.g. Tuition Fee, Exam Fee, Coaching Fee" />
                  @if (headForm.get('name')?.hasError('required')) {
                    <mat-error>Name is required</mat-error>
                  }
                </mat-form-field>
    
                <mat-form-field appearance="outline" class="field-col">
                  <mat-label>Short Code (Unique)</mat-label>
                  <input matInput formControlName="code" placeholder="e.g. TUI, COACH, EXAM, COMP" style="text-transform: uppercase;" />
                  @if (headForm.get('code')?.hasError('required')) {
                    <mat-error>Code is required</mat-error>
                  }
                </mat-form-field>
    
                <mat-form-field appearance="outline" class="field-col">
                  <mat-label>Category</mat-label>
                  <mat-select formControlName="category" panelClass="smooth-dropdown-panel fee-category-panel">
                    <mat-select-trigger>
                      <span class="category-tag" [ngClass]="'cat-' + (headForm.get('category')?.value || 'academic').toLowerCase()">
                        {{ headForm.get('category')?.value || 'Select Category' }}
                      </span>
                    </mat-select-trigger>
                    <mat-option value="Academic">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="category-tag cat-academic">Academic</span>
                          <span>Tuition &amp; Coaching</span>
                        </div>
                        <span class="opt-desc">Monthly tuition, regular classroom courses &amp; test guidance</span>
                      </div>
                    </mat-option>
                    <mat-option value="Infrastructure">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="category-tag cat-infrastructure">Infrastructure</span>
                          <span>Lab &amp; Smart Class</span>
                        </div>
                        <span class="opt-desc">Computer lab, smart room, Physics/Chemistry/Bio consumables</span>
                      </div>
                    </mat-option>
                    <mat-option value="Activities">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="category-tag cat-activities">Activities</span>
                          <span>Sports &amp; Culture</span>
                        </div>
                        <span class="opt-desc">Annual sports day, tournaments, cultural functions &amp; events</span>
                      </div>
                    </mat-option>
                    <mat-option value="Supplies">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="category-tag cat-supplies">Supplies</span>
                          <span>Modules, Uniform &amp; Kit</span>
                        </div>
                        <span class="opt-desc">Printed DPPs, formula sheets, school diary, tie &amp; ID card</span>
                      </div>
                    </mat-option>
                    @if (hasHostelModule) {
                      <mat-option value="Residential">
                        <div class="opt-content">
                          <div class="opt-header-row">
                            <span class="category-tag cat-residential">Residential</span>
                            <span>Hostel &amp; Mess</span>
                          </div>
                          <span class="opt-desc">Hostel room rent, food mess &amp; boarding facilities</span>
                        </div>
                      </mat-option>
                    }
                    @if (hasTransportModule) {
                      <mat-option value="Transport">
                        <div class="opt-content">
                          <div class="opt-header-row">
                            <span class="category-tag cat-transport">Transport</span>
                            <span>Bus &amp; Van Facility</span>
                          </div>
                          <span class="opt-desc">Monthly student pickup &amp; drop transit facility</span>
                        </div>
                      </mat-option>
                    }
                    <mat-option value="Other">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="category-tag cat-other">Other</span>
                          <span>Administrative &amp; Misc</span>
                        </div>
                        <span class="opt-desc">Miscellaneous charges, fines &amp; ad-hoc expenses</span>
                      </div>
                    </mat-option>
                  </mat-select>
                </mat-form-field>
    
                <mat-form-field appearance="outline" class="field-col">
                  <mat-label>Frequency</mat-label>
                  <mat-select formControlName="frequency" panelClass="smooth-dropdown-panel fee-frequency-panel">
                    <mat-select-trigger>
                      <span class="freq-tag">
                        {{ headForm.get('frequency')?.value || 'Select Frequency' }}
                      </span>
                    </mat-select-trigger>
                    <mat-option value="Monthly">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="freq-tag">Monthly</span>
                          <span>Recurring Monthly</span>
                        </div>
                        <span class="opt-desc">Billed in every monthly billing cycle (12 times/year)</span>
                      </div>
                    </mat-option>
                    <mat-option value="Quarterly">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="freq-tag">Quarterly</span>
                          <span>Quarterly Cycle</span>
                        </div>
                        <span class="opt-desc">Billed once every 3 months installment</span>
                      </div>
                    </mat-option>
                    <mat-option value="Annual">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="freq-tag">Annual</span>
                          <span>Once a Year</span>
                        </div>
                        <span class="opt-desc">Billed once per academic session (e.g. Session start in April)</span>
                      </div>
                    </mat-option>
                    <mat-option value="OneTime">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="freq-tag">One-Time</span>
                          <span>At Admission / Joining</span>
                        </div>
                        <span class="opt-desc">One-time registration, admission fee or starter kit</span>
                      </div>
                    </mat-option>
                    <mat-option value="TermWise">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="freq-tag">Term-Wise</span>
                          <span>Exam / Semester Terms</span>
                        </div>
                        <span class="opt-desc">Levied during Half-Yearly or Final exam cycles</span>
                      </div>
                    </mat-option>
                    <mat-option value="AdHoc">
                      <div class="opt-content">
                        <div class="opt-header-row">
                          <span class="freq-tag">Ad-Hoc</span>
                          <span>As Needed</span>
                        </div>
                        <span class="opt-desc">Levied on-demand for special events or custom charges</span>
                      </div>
                    </mat-option>
                  </mat-select>
                </mat-form-field>
    
                <mat-form-field appearance="outline" class="field-col">
                  <mat-label>Applicable To</mat-label>
                  <mat-select formControlName="applicableTo" panelClass="smooth-dropdown-panel">
                    @if (hasSchoolModule && hasCoachingModule) {
                      <mat-option value="Both">🔄 Both (School &amp; Coaching)</mat-option>
                    }
                    @if (hasSchoolModule) {
                      <mat-option value="School">🏫 School Only</mat-option>
                    }
                    @if (hasCoachingModule) {
                      <mat-option value="Coaching">🎯 Coaching Only</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
    
                <mat-form-field appearance="outline" class="field-col full-width">
                  <mat-label>Description / Note</mat-label>
                  <input matInput formControlName="description" placeholder="Brief description of when this fee is levied" />
                </mat-form-field>
    
                <div class="form-action-col">
                  <button color="primary" type="submit" [disabled]="headForm.invalid || savingHead" matButton="filled" class="app-button-save">
                    @if (savingHead) {
                      <mat-spinner diameter="18" class="btn-spinner"></mat-spinner>
                    }
                    @if (!savingHead) {
                      <mat-icon>save</mat-icon>
                    }
                    <span>Save Fee Head</span>
                  </button>
                  @if (headForm.dirty) {
                    <button type="button" (click)="resetHeadForm()" matButton="filled" class="app-button-cancel">Cancel</button>
                  }
                </div>
              </form>
            </div>
    
            <!-- Existing Fee Heads Table -->
            <div class="heads-table-container">
              <div class="heads-toolbar-row">
                <div class="heads-search-bar">
                  <mat-icon>search</mat-icon>
                  <input
                    type="text"
                    placeholder="Search fee heads by name, code, category..."
                    [(ngModel)]="headSearchQuery"
                    (input)="filterFeeHeadsMaster()"
                    />
                  @if (headSearchQuery) {
                    <button type="button" class="clear-search-btn" (click)="clearHeadSearch()" mat-icon-button>
                      <mat-icon>close</mat-icon>
                    </button>
                  }
                </div>
                <div class="heads-meta-actions">
                  @if (feeHeads.length > 0) {
                    <div class="heads-meta-pill">
                      <span>{{ filteredFeeHeads.length }} of {{ feeHeads.length }} Heads</span>
                    </div>
                  }
                  <button type="button" color="primary" class="tab-report-btn" (click)="openFeeHeadsReport()" matTooltip="Print or export official master fee heads catalog" matButton="filled">
                    <mat-icon>print</mat-icon>
                    <span>Print Catalog</span>
                  </button>
                </div>
              </div>
    
              <div class="mobile-table-hint">
                <mat-icon>swipe</mat-icon>
                <span>Swipe sideways to view all columns &bull; तालिका दाएं-बाएं स्क्रॉल करें</span>
              </div>
    
              <div class="heads-table-wrapper">
                <table class="styled-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Fee Head Name</th>
                      <th>Applicable To</th>
                      <th>Category</th>
                      <th>Frequency</th>
                      <th>Description</th>
                      <th class="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (h of filteredFeeHeads; track h.id) {
                      <tr>
                        <td><span class="code-pill">{{ h.code }}</span></td>
                        <td><strong>{{ h.name }}</strong></td>
                        <td>
                          <span class="scope-badge" [ngClass]="'scope-' + (h.applicableTo || 'both').toLowerCase()">
                            {{ (h.applicableTo || 'Both') === 'Both' ? '🔄 Both' : ((h.applicableTo === 'School') ? '🏫 School' : '🎯 Coaching') }}
                          </span>
                        </td>
                        <td><span class="category-tag" [ngClass]="'cat-' + h.category.toLowerCase()">{{ h.category }}</span></td>
                        <td><span class="freq-tag">{{ h.frequency }}</span></td>
                        <td class="desc-cell">{{ h.description || '—' }}</td>
                        <td class="text-center">
                          @if (!h.isDefault) {
                            <button color="warn" (click)="onDeactivateHead(h)" matTooltip="Deactivate this Fee Head" mat-icon-button>
                              <mat-icon>delete_outline</mat-icon>
                            </button>
                          }
                          @if (h.isDefault) {
                            <span class="default-badge">Default</span>
                          }
                        </td>
                      </tr>
                    }
                    @if (filteredFeeHeads.length === 0 && feeHeads.length > 0) {
                      <tr>
                        <td colspan="7" class="empty-state">No fee heads found matching "{{ headSearchQuery }}".</td>
                      </tr>
                    }
                    @if (feeHeads.length === 0) {
                      <tr>
                        <td colspan="7" class="empty-state">No fee heads found. Click "Sync Fee Heads from Database" above to auto-populate standard school & coaching heads.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </mat-tab>
    
        <!-- TAB 2: Fee Structure Matrix (School Classes & Coaching Batches) -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">grid_view</mat-icon>
            <span>Fee Structure Matrix</span>
          </ng-template>
    
          <div class="tab-content">
            <!-- Target Selector Toolbar Card -->
            <div class="matrix-selector-card">
              <!-- Top Row: Mode Toggle & Summary Cards -->
              <div class="selector-top-row">
                <!-- Dual Switcher: shown only when BOTH modules are active and items exist -->
                @if (hasSchoolModule && hasCoachingModule && schoolClasses.length > 0 && batches.length > 0) {
                  <div class="target-toggle-wrap">
                    <div class="target-toggle">
                      <button type="button"
                        class="toggle-btn"
                        [class.active]="targetType === 'class'"
                        (click)="setTargetType('class')" matButton="filled">
                        <mat-icon>school</mat-icon>
                        <span>School Class</span>
                        <span class="count-pill" matTooltip="{{ schoolFeeHeadsCount }} Fee Heads applicable to School (across {{ schoolOnlyClasses.length }} classes)">{{ schoolFeeHeadsCount }} Heads</span>
                      </button>
                      <button type="button"
                        class="toggle-btn"
                        [class.active]="targetType === 'batch'"
                        (click)="setTargetType('batch')" matButton="filled">
                        <mat-icon>groups</mat-icon>
                        <span>Coaching Batch</span>
                        <span class="count-pill" matTooltip="{{ coachingFeeHeadsCount }} Fee Heads applicable to Coaching (across {{ batches.length }} batches)">{{ coachingFeeHeadsCount }} Heads</span>
                      </button>
                    </div>

                    <div class="scope-badges-strip">
                      <span class="scope-count-badge school" matTooltip="{{ schoolOnlyFeeHeadsCount }} Fee Heads exclusive to School">
                        <span class="dot"></span>
                        <span>School: <strong>{{ schoolOnlyFeeHeadsCount }}</strong></span>
                      </span>
                      <span class="scope-count-badge coaching" matTooltip="{{ coachingOnlyFeeHeadsCount }} Fee Heads exclusive to Coaching">
                        <span class="dot"></span>
                        <span>Coaching: <strong>{{ coachingOnlyFeeHeadsCount }}</strong></span>
                      </span>
                      <span class="scope-count-badge hybrid" matTooltip="{{ hybridFeeHeadsCount }} Fee Heads common to both School & Coaching">
                        <span class="dot"></span>
                        <span>Hybrid: <strong>{{ hybridFeeHeadsCount }}</strong></span>
                      </span>
                    </div>
                  </div>
                }
    
                <!-- Summary Cards (Monthly & Annual Totals) -->
                @if (matrixRows.length > 0) {
                  <div class="summary-cards">
                    <div class="sum-card active-heads" matTooltip="{{ activeMatrixRowsCount }} of {{ matrixRows.length }} fee heads are checked (active) for {{ selectedTargetName }}">
                      <span class="sum-label">Active Fee Heads:</span>
                      <strong class="sum-val">
                        <mat-icon class="sum-check-icon">check_circle</mat-icon>
                        {{ activeMatrixRowsCount }} / {{ matrixRows.length }} Checked
                      </strong>
                    </div>
                    <div class="sum-card monthly">
                      <span class="sum-label">Total Monthly Bill:</span>
                      <strong class="sum-val">₹{{ totalMonthlyAmount | number:'1.2-2' }}</strong>
                    </div>
                    <div class="sum-card annual">
                      <span class="sum-label">Annual / One-Time Extras:</span>
                      <strong class="sum-val">₹{{ totalAnnualExtras | number:'1.2-2' }}</strong>
                    </div>
                    <button type="button" color="primary" class="tab-matrix-report-btn" (click)="openClassFeeMatrixReport()" matTooltip="Print or export class-wise fee structure matrix" matButton="filled">
                      <mat-icon>print</mat-icon>
                      <span>Class Fee Report</span>
                    </button>
                  </div>
                }
              </div>
    
              <!-- Bottom Row: Large Full-Width Selection Dropdown -->
              <div class="selector-dropdown-row">
                <!-- Dropdown when targetType === 'class' -->
                @if (hasSchoolModule && targetType === 'class') {
                  <mat-form-field appearance="outline" class="select-target-full">
                    <mat-label>Assign Fee For: School Class</mat-label>
                    <mat-select [(ngModel)]="selectedClassId" (selectionChange)="loadStructureForSelection()" panelClass="target-select-panel">
                      @for (c of schoolOnlyClasses; track c.id) {
                        <mat-option [value]="c.id">
                          🏫 {{ c.name }} {{ c.code ? '(' + c.code + ')' : '' }} — {{ getClassActiveHeadsCount(c.id) }} Heads Active
                        </mat-option>
                      }
                    </mat-select>
                    <mat-icon matPrefix class="dropdown-prefix-icon" color="primary">school</mat-icon>
                  </mat-form-field>
                }
    
                <!-- Coaching Batch: Single / Combined Sub-Toggle + Dropdowns -->
                @if (hasCoachingModule && targetType === 'batch') {
                  <div class="coaching-section-wrap">
                    <!-- Single vs Combined toggle -->
                    <div class="coaching-scope-toggle">
                      <button type="button"
                        class="scope-btn"
                        [class.active]="coachingScope === 'single'"
                        (click)="setCoachingScope('single')">
                        <mat-icon>school</mat-icon>
                        <div class="scope-btn-text">
                          <span class="scope-btn-title">Single Class Batch</span>
                          <span class="scope-btn-sub">Class ➔ Batch Select</span>
                        </div>
                        <span class="count-pill">{{ singleClassBatches.length }}</span>
                      </button>
                      <button type="button"
                        class="scope-btn"
                        [class.active]="coachingScope === 'combined'"
                        (click)="setCoachingScope('combined')">
                        <mat-icon>layers</mat-icon>
                        <div class="scope-btn-text">
                          <span class="scope-btn-title">Combined / Multi-Class</span>
                          <span class="scope-btn-sub">Multi-Class Common Batches</span>
                        </div>
                        <span class="count-pill">{{ combinedBatches.length }}</span>
                      </button>
                    </div>
                    <!-- Single Class mode: class filter + batch dropdown -->
                    @if (coachingScope === 'single') {
                      <div class="batch-selector-dual-row">
                        <mat-form-field appearance="outline" class="select-class-filter">
                          <mat-label>Academic Class (कक्षा)</mat-label>
                          <mat-select [(ngModel)]="batchClassFilter" (selectionChange)="onBatchClassFilterChange()" panelClass="target-select-panel">
                            <mat-option value="">✨ All Classes</mat-option>
                            @for (c of coachingEligibleClasses; track c.id) {
                              <mat-option [value]="c.id">
                                🏫 {{ c.name }}
                              </mat-option>
                            }
                          </mat-select>
                          <mat-icon matPrefix class="dropdown-prefix-icon" color="primary">school</mat-icon>
                        </mat-form-field>
                        <mat-form-field appearance="outline" class="select-batch-target">
                          <mat-label>Batch Select करें</mat-label>
                          <mat-select [(ngModel)]="selectedBatchId" (selectionChange)="loadStructureForSelection()" panelClass="target-select-panel">
                            @for (b of filteredSingleBatches; track b.id) {
                              <mat-option [value]="b.id">
                                🎯 {{ b.name }}{{ b.subject ? ' — ' + b.subject : '' }} — {{ getBatchActiveHeadsCount(b.id) }} Heads Active
                              </mat-option>
                            }
                            @if (filteredSingleBatches.length === 0) {
                              <mat-option disabled>
                                No single-class batches found
                              </mat-option>
                            }
                          </mat-select>
                          <mat-icon matPrefix class="dropdown-prefix-icon" color="primary">groups</mat-icon>
                        </mat-form-field>
                      </div>
                    }
                    <!-- Combined mode: only combined/multi-class batches -->
                    @if (coachingScope === 'combined') {
                      <mat-form-field appearance="outline" class="select-target-full">
                        <mat-label>Combined Batch Select करें</mat-label>
                        <mat-select [(ngModel)]="selectedBatchId" (selectionChange)="loadStructureForSelection()" panelClass="target-select-panel">
                          @for (b of combinedBatches; track b.id) {
                            <mat-option [value]="b.id">
                              🔗 {{ b.name }}{{ b.subject ? ' — ' + b.subject : '' }} — {{ getBatchActiveHeadsCount(b.id) }} Heads Active
                            </mat-option>
                          }
                          @if (combinedBatches.length === 0) {
                            <mat-option disabled>
                              No combined batches found. Create one in Batch Master.
                            </mat-option>
                          }
                        </mat-select>
                        <mat-icon matPrefix class="dropdown-prefix-icon" color="primary">layers</mat-icon>
                      </mat-form-field>
                    }
                  </div>
                }
              </div>

              <!-- Selected Target Active Fee Heads Status Bar -->
              @if (hasActiveSelection() && matrixRows.length > 0) {
                <div class="selected-target-status-bar">
                  <div class="target-title-wrap">
                    <mat-icon color="primary">{{ targetType === 'class' ? 'school' : 'groups' }}</mat-icon>
                    <span class="target-name-text">
                      Fee Schedule for: <strong>{{ selectedTargetName }}</strong>
                    </span>
                  </div>
                  <div class="target-stats-wrap">
                    <span class="active-heads-badge" [class.badge-zero]="activeMatrixRowsCount === 0">
                      <mat-icon>check_circle</mat-icon>
                      <span><strong>{{ activeMatrixRowsCount }}</strong> of {{ matrixRows.length }} Fee Heads Checked (Active)</span>
                    </span>
                  </div>
                </div>
              }
            </div>
    
            <!-- Structure Grid Table -->
            @if ((targetType === 'class' && selectedClassId) || (targetType === 'batch' && selectedBatchId)) {
              <div class="matrix-table-container">

                <!-- Matrix Search & Filter Deck (Reactive Form) -->
                <div class="matrix-filter-bar" [formGroup]="matrixFilterForm">
                  <mat-form-field appearance="outline" class="matrix-search-box" subscriptSizing="dynamic">
                    <mat-label>Search Fee Head or Code...</mat-label>
                    <input matInput formControlName="searchTerm" placeholder="e.g. Tuition, Exam, LAB, Sports..." />
                    <mat-icon matPrefix color="primary">search</mat-icon>
                    @if (matrixFilterForm.get('searchTerm')?.value) {
                      <button type="button" matSuffix mat-icon-button (click)="matrixFilterForm.get('searchTerm')?.setValue('')">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="matrix-filter-dropdown" subscriptSizing="dynamic">
                    <mat-label>Category</mat-label>
                    <mat-select formControlName="category">
                      <mat-option value="ALL">All Categories</mat-option>
                      @for (cat of matrixCategories; track cat) {
                        <mat-option [value]="cat">{{ cat }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="matrix-filter-dropdown" subscriptSizing="dynamic">
                    <mat-label>Frequency</mat-label>
                    <mat-select formControlName="frequency">
                      <mat-option value="ALL">All Frequencies</mat-option>
                      <mat-option value="Monthly">Monthly</mat-option>
                      <mat-option value="Annual">Annual</mat-option>
                      <mat-option value="TermWise">Term-Wise</mat-option>
                      <mat-option value="OneTime">One-Time</mat-option>
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline" class="matrix-filter-dropdown" subscriptSizing="dynamic">
                    <mat-label>Status</mat-label>
                    <mat-select formControlName="status">
                      <mat-option value="ALL">All Status</mat-option>
                      <mat-option value="ACTIVE">Active (Configured)</mat-option>
                      <mat-option value="INACTIVE">Inactive Only</mat-option>
                    </mat-select>
                  </mat-form-field>

                  <button type="button" mat-stroked-button color="warn" class="matrix-reset-btn" (click)="resetMatrixFilters()" matTooltip="Reset search & filters">
                    <mat-icon>refresh</mat-icon>
                    <span>Reset</span>
                  </button>
                </div>

                @if (matrixViewMode === 'table') {
                  <div class="mobile-table-hint">
                    <mat-icon>swipe</mat-icon>
                    <span>Swipe sideways to edit amounts &amp; months &bull; तालिका दाएं-बाएं स्क्रॉल करें</span>
                  </div>
                }

                <div class="matrix-view-switch" role="group" aria-label="Fee structure view">
                  <span class="matrix-view-label">View fee heads by:</span>
                  <button type="button"
                    [class.active]="matrixViewMode === 'months'"
                    [attr.aria-pressed]="matrixViewMode === 'months'"
                    (click)="matrixViewMode = 'months'">
                    <mat-icon>calendar_month</mat-icon>
                    <span>Academic Month</span>
                  </button>
                  <button type="button"
                    [class.active]="matrixViewMode === 'table'"
                    [attr.aria-pressed]="matrixViewMode === 'table'"
                    (click)="matrixViewMode = 'table'">
                    <mat-icon>view_list</mat-icon>
                    <span>All Fee Heads</span>
                  </button>
                </div>

                <!-- Strict Single Loader Rule -->
                @if (loadingMatrix) {
                  <div class="matrix-loader-container">
                    <mat-spinner diameter="42"></mat-spinner>
                    <span class="loader-text">Loading Class Fee Structure Matrix from Server...</span>
                  </div>
                }

                @if (!loadingMatrix && matrixViewMode === 'table') {
                  <div class="matrix-table-wrapper">
                    <table class="styled-table matrix-table">
                      <thead>
                        <tr>
                          <th style="width: 125px;" class="sortable-th" (click)="onSortMatrix('isActive')">
                            <div class="th-content">
                              <span>Active ({{ activeMatrixRowsCount }})</span>
                              <mat-icon class="sort-icon">{{ getSortIcon('isActive') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" (click)="onSortMatrix('feeHeadName')">
                            <div class="th-content">
                              <span>Fee Head</span>
                              <mat-icon class="sort-icon">{{ getSortIcon('feeHeadName') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" (click)="onSortMatrix('category')">
                            <div class="th-content">
                              <span>Category</span>
                              <mat-icon class="sort-icon">{{ getSortIcon('category') }}</mat-icon>
                            </div>
                          </th>
                          <th class="sortable-th" (click)="onSortMatrix('frequency')">
                            <div class="th-content">
                              <span>Frequency</span>
                              <mat-icon class="sort-icon">{{ getSortIcon('frequency') }}</mat-icon>
                            </div>
                          </th>
                          <th style="width: 180px;" class="sortable-th" (click)="onSortMatrix('amount')">
                            <div class="th-content">
                              <span>Amount (₹)</span>
                              <mat-icon class="sort-icon">{{ getSortIcon('amount') }}</mat-icon>
                            </div>
                          </th>
                          <th style="width: 220px;" class="sortable-th" (click)="onSortMatrix('applicableMonth')">
                            <div class="th-content">
                              <span>Applicable Month</span>
                              <mat-icon class="sort-icon">{{ getSortIcon('applicableMonth') }}</mat-icon>
                            </div>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of pagedMatrixRows; track row.feeHeadId) {
                          <tr [class.row-disabled]="!row.isActive">
                            <td>
                              <mat-checkbox [(ngModel)]="row.isActive" (change)="onRowActiveChange(row)" color="primary"></mat-checkbox>
                            </td>
                            <td>
                              <strong>{{ row.feeHeadName }}</strong>
                              <span class="code-sub">({{ row.feeHeadCode }})</span>
                            </td>
                            <td>
                              <span class="category-tag" [ngClass]="'cat-' + row.category.toLowerCase()">{{ row.category }}</span>
                            </td>
                            <td><span class="freq-tag">{{ row.frequency }}</span></td>
                            <td>
                              <mat-form-field appearance="outline" class="inline-amt-field" density="compact" subscriptSizing="dynamic">
                                <span matPrefix class="rupee-prefix">₹&nbsp;</span>
                                <input matInput type="number" [ngModel]="row.isActive ? row.amount : 0" (ngModelChange)="row.amount = $event; onAmountChange(row)" [disabled]="!row.isActive" min="0" />
                              </mat-form-field>
                            </td>
                            <td>
                              <mat-form-field appearance="outline" class="inline-month-field" density="compact" subscriptSizing="dynamic">
                                <mat-select [(ngModel)]="row.applicableMonth" [disabled]="!row.isActive || row.frequency === 'Monthly'">
                                  @for (m of academicMonths; track m.value) {
                                    <mat-option [value]="m.value">{{ m.label }}</mat-option>
                                  }
                                </mat-select>
                              </mat-form-field>
                            </td>
                          </tr>
                        }
                        @if (filteredMatrixRows.length === 0) {
                          <tr>
                            <td colspan="6" class="empty-matrix-row">
                              <div class="empty-matrix-content">
                                <mat-icon>filter_alt_off</mat-icon>
                                <p>No fee heads match your search or filter criteria.</p>
                                <button type="button" mat-stroked-button color="primary" (click)="resetMatrixFilters()">Reset Filters</button>
                              </div>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>

                  <!-- Matrix Pagination -->
                  @if (filteredMatrixRows.length > 0) {
                    <mat-paginator
                      [length]="filteredMatrixRows.length"
                      [pageSize]="matrixPageSize"
                      [pageIndex]="matrixPageIndex"
                      [pageSizeOptions]="[5, 10, 20, 50, 100]"
                      (page)="onMatrixPageChange($event)"
                      [showFirstLastButtons]="true"
                      class="matrix-paginator">
                    </mat-paginator>
                  }
                }

                @if (!loadingMatrix && matrixViewMode === 'months') {
                  <mat-accordion class="month-breakdown-accordion">
                    @for (month of academicMonths; track month.value) {
                      <mat-expansion-panel>
                        <mat-expansion-panel-header>
                          <mat-panel-title>
                            <mat-icon class="month-panel-icon">{{ month.value === null ? 'autorenew' : 'event' }}</mat-icon>
                            <span>{{ month.label }}</span>
                          </mat-panel-title>
                          <mat-panel-description>
                            {{ getMonthActiveCount(month.value) }} active
                            @if (getMonthRows(month.value).length !== getMonthActiveCount(month.value)) {
                              <span> · {{ getMonthRows(month.value).length - getMonthActiveCount(month.value) }} inactive</span>
                            }
                            <strong>
                              ₹{{ getMonthTotal(month.value) | number:'1.2-2' }}
                              <span>{{ month.value === null ? 'per month' : 'this month' }}</span>
                            </strong>
                          </mat-panel-description>
                        </mat-expansion-panel-header>

                        @if (getMonthRows(month.value).length === 0) {
                          <div class="month-empty-state">
                            <mat-icon>info</mat-icon>
                            <span>No fee heads assigned to this month. Assign one from “All Fee Heads”.</span>
                          </div>
                        } @else {
                          <div class="month-fee-list">
                            @for (row of getMonthRows(month.value); track row.feeHeadId) {
                              <div class="month-fee-row" [class.row-disabled]="!row.isActive">
                                <div class="month-fee-info">
                                  <strong>{{ row.feeHeadName }}</strong>
                                  <span class="code-sub">{{ row.feeHeadCode }} · {{ row.category }} · {{ row.frequency }}</span>
                                  @if (!row.isActive) {
                                    <span class="month-inactive-label">Not included in this fee structure</span>
                                  }
                                </div>
                                <mat-form-field appearance="outline" class="month-fee-amount" subscriptSizing="dynamic">
                                  <mat-label>Amount</mat-label>
                                  <span matPrefix class="rupee-prefix">₹&nbsp;</span>
                                  <input matInput
                                    type="number"
                                    min="0"
                                    [ngModel]="row.isActive ? row.amount : 0"
                                    (ngModelChange)="row.amount = $event; onAmountChange(row)"
                                    [disabled]="!row.isActive" />
                                </mat-form-field>
                                <mat-form-field appearance="outline" class="month-fee-applicable" subscriptSizing="dynamic">
                                  <mat-label>Applicable month</mat-label>
                                  <mat-select [(ngModel)]="row.applicableMonth" [disabled]="!row.isActive || row.frequency === 'Monthly'">
                                    @for (m of academicMonths; track m.value) {
                                      <mat-option [value]="m.value">{{ m.label }}</mat-option>
                                    }
                                  </mat-select>
                                </mat-form-field>
                                @if (row.isActive) {
                                  <button type="button"
                                    class="month-fee-action remove"
                                    (click)="removeMatrixRow(row)"
                                    [attr.aria-label]="'Remove ' + row.feeHeadName + ' from this fee structure'">
                                    <mat-icon>remove_circle_outline</mat-icon>
                                    <span>Remove</span>
                                  </button>
                                } @else {
                                  <button type="button"
                                    class="month-fee-action add"
                                    (click)="setMatrixRowActive(row, true)"
                                    [attr.aria-label]="'Add ' + row.feeHeadName + ' back to this fee structure'">
                                    <mat-icon>add_circle_outline</mat-icon>
                                    <span>Add back</span>
                                  </button>
                                }
                              </div>
                            }
                          </div>
                        }
                      </mat-expansion-panel>
                    }
                  </mat-accordion>
                }

                <div class="matrix-save-bar">
                  <span class="save-hint">💡 Changes will apply to generated invoices for this {{ targetType === 'class' ? 'School Class' : 'Coaching Batch' }}.</span>
                  <button color="primary" class="save-matrix-btn app-button-save" (click)="onSaveMatrix()" [disabled]="savingMatrix" matButton="filled">
                    @if (savingMatrix) {
                      <mat-spinner diameter="18" class="btn-spinner"></mat-spinner>
                    }
                    @if (!savingMatrix) {
                      <mat-icon>save</mat-icon>
                    }
                    <span>Save {{ targetType === 'class' ? 'Class' : 'Batch' }} Fee Structure</span>
                  </button>
                </div>
              </div>
            }
    
            @if (!(targetType === 'class' ? selectedClassId : selectedBatchId)) {
              <div class="no-selection-hint">
                <mat-icon>touch_app</mat-icon>
                <p>Please select a {{ targetType === 'class' ? 'School Class' : 'Coaching Batch' }} above to configure its Fee Structure Matrix.</p>
              </div>
            }
          </div>
        </mat-tab>
    
        <!-- TAB 3: Admission & Billing Policy (दाखिला व बिलिंग नीति) -->
        <mat-tab>
          <ng-template mat-tab-label>
            <mat-icon class="tab-icon">policy</mat-icon>
            <span>Billing &amp; Cutoff Policy</span>
          </ng-template>
    
          <div class="tab-content policy-tab-content">
            <form [formGroup]="policyForm" (ngSubmit)="onSavePolicy()" class="policy-form">
    
              <!-- Dynamic Admission Cutoff Card -->
              <div class="policy-card">
                <div class="policy-card-header">
                  <div class="policy-header-icon-box">
                    <mat-icon>calendar_month</mat-icon>
                  </div>
                  <div class="policy-header-text">
                    <h3 class="policy-card-title">Admission Invoicing Cutoff Day (दाखिला कटऑफ दिन)</h3>
                    <p class="policy-card-desc">Configure the monthly cutoff date that divides same-month billing from next-month rollover for new admissions.</p>
                  </div>
                  <span class="policy-active-badge">Active Rule: Day 1–{{ policyForm.get('admissionCutoffDay')?.value }}</span>
                </div>
    
                <div class="policy-card-body">
                  <div class="policy-input-row">
                    <mat-form-field appearance="outline" class="cutoff-field">
                      <mat-label>Admission Cutoff Day (1 – 28)</mat-label>
                      <input matInput type="number" formControlName="admissionCutoffDay" min="1" max="28" placeholder="20" />
                      <span matTextSuffix class="cutoff-suffix-text">th of each month</span>
                      @if (policyForm.get('admissionCutoffDay')?.hasError('required')) {
                        <mat-error>Cutoff day is required</mat-error>
                      }
                      @if (policyForm.get('admissionCutoffDay')?.hasError('min') || policyForm.get('admissionCutoffDay')?.hasError('max')) {
                        <mat-error>Must be between 1 and 28</mat-error>
                      }
                    </mat-form-field>
    
                    <mat-form-field appearance="outline" class="policy-select-field">
                      <mat-label>Rollover Behavior (कटऑफ बाद का नियम)</mat-label>
                      <mat-select formControlName="admissionRolloverPolicy">
                        <mat-option value="NextMonthFull">Start Full Billing from 1st of Next Month (अगले माह से पूरा बिल)</mat-option>
                      </mat-select>
                    </mat-form-field>
                  </div>
    
                  <!-- Visual Rule Simulation & Preview Box -->
                  <div class="rule-preview-grid">
                    <div class="preview-tile same-month">
                      <div class="tile-badge on-time">
                        <mat-icon>check_circle</mat-icon>
                        <span>CURRENT MONTH BILLING</span>
                      </div>
                      <div class="tile-headline">Day 1 to Day {{ policyForm.get('admissionCutoffDay')?.value || 20 }}</div>
                      <p class="tile-detail">
                        Students admitted on or before the <strong>{{ policyForm.get('admissionCutoffDay')?.value || 20 }}th</strong> are billed for the full current month, bundling initial Tuition and One-Time Registration fees.
                      </p>
                    </div>
    
                    <div class="preview-tile next-month">
                      <div class="tile-badge rollover">
                        <mat-icon>trending_flat</mat-icon>
                        <span>NEXT MONTH ROLLOVER</span>
                      </div>
                      <div class="tile-headline">Day {{ (policyForm.get('admissionCutoffDay')?.value || 20) + 1 }} to Month-End</div>
                      <p class="tile-detail">
                        Students admitted after the <strong>{{ policyForm.get('admissionCutoffDay')?.value || 20 }}th</strong> are exempt for the remaining joining month. First billing begins automatically on the 1st of next month.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
    
              <!-- Auto-Pilot Monthly Invoice Generation Schedule Card -->
              <div class="policy-card">
                <div class="policy-card-header">
                  <div class="policy-header-icon-box" style="background: #0284c7;">
                    <mat-icon>bolt</mat-icon>
                  </div>
                  <div class="policy-header-text">
                    <h3 class="policy-card-title">Auto-Pilot Monthly Invoice Schedule (ऑटो-पायलट मासिक बिल तिथि)</h3>
                    <p class="policy-card-desc">Choose the exact monthly date (1st–28th) and IST night time when Auto-Pilot automatically generates next month's fee invoices.</p>
                  </div>
                  <span class="policy-active-badge" [style.background]="policyForm.get('autoPilotFeeInvoicingEnabled')?.value ? '#dcfce7' : '#f1f5f9'" [style.color]="policyForm.get('autoPilotFeeInvoicingEnabled')?.value ? '#166534' : '#64748b'" [style.borderColor]="policyForm.get('autoPilotFeeInvoicingEnabled')?.value ? '#86efac' : '#cbd5e1'">
                    {{ policyForm.get('autoPilotFeeInvoicingEnabled')?.value ? ('Scheduled: ' + settingsService.formatOrdinalDay(policyForm.get('autoPilotInvoicingDayOfMonth')?.value || 25) + ' @ ' + (policyForm.get('autoPilotInvoicingTime')?.value || '22:00') + ' IST') : 'Auto-Pilot Paused' }}
                  </span>
                </div>

                <div class="policy-card-body">
                  <div style="margin-bottom: 14px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
                    <div style="display: flex; flex-direction: column; gap: 2px;">
                      <strong style="font-size: 0.84rem; color: #0f172a;">Enable Monthly Auto-Pilot Invoicing</strong>
                      <span style="font-size: 0.74rem; color: #64748b;">Runs automatically in background at saved date &amp; time (with zero-duplicate &amp; suspended fee-pause protection).</span>
                    </div>
                    <mat-slide-toggle color="primary" formControlName="autoPilotFeeInvoicingEnabled">
                      {{ policyForm.get('autoPilotFeeInvoicingEnabled')?.value ? 'Enabled' : 'Disabled' }}
                    </mat-slide-toggle>
                  </div>

                  <div class="policy-input-row">
                    <mat-form-field appearance="outline" class="cutoff-field">
                      <mat-label>Auto-Pilot Run Date (1 – 28)</mat-label>
                      <mat-select formControlName="autoPilotInvoicingDayOfMonth">
                        @for (d of monthDaysList; track d) {
                          <mat-option [value]="d">{{ settingsService.formatOrdinalDay(d) }} of every month</mat-option>
                        }
                      </mat-select>
                      <mat-hint>Safe across all months including Feb (1–28)</mat-hint>
                    </mat-form-field>

                    <mat-form-field appearance="outline" class="cutoff-field">
                      <mat-label>Execution Time (IST)</mat-label>
                      <input matInput type="time" formControlName="autoPilotInvoicingTime" />
                      <mat-hint>Default: 22:00 (10:00 PM IST night)</mat-hint>
                    </mat-form-field>
                  </div>
                </div>
              </div>

              <!-- Session / Financial Year Alignment Card -->
              <div class="policy-card">
                <div class="policy-card-header">
                  <div class="policy-header-icon-box fy-icon">
                    <mat-icon>account_balance</mat-icon>
                  </div>
                  <div class="policy-header-text">
                    <h3 class="policy-card-title">Academic &amp; Financial Session Alignment (सत्र चक्र)</h3>
                    <p class="policy-card-desc">Session starts in April and ends in March as per Indian Education System standard.</p>
                  </div>
                  <span class="policy-active-badge fy-badge">Cycle: April – March</span>
                </div>
    
                <div class="policy-card-body">
                  <mat-form-field appearance="outline" class="cutoff-field">
                    <mat-label>Session Start Month</mat-label>
                    <mat-select formControlName="financialYearStartMonth">
                      <mat-option [value]="4">April (अप्रैल - Standard School Session Start)</mat-option>
                      <mat-option [value]="1">January (जनवरी - Calendar Year Cycle)</mat-option>
                      <mat-option [value]="7">July (जुलाई - University / Mid-Year Cycle)</mat-option>
                    </mat-select>
                  </mat-form-field>
                </div>
              </div>
    
              <!-- Strict Registration & One-Time Fee Safeguard Banner -->
              <div class="policy-safeguard-banner">
                <div class="sg-icon-box">
                  <mat-icon>security</mat-icon>
                </div>
                <div class="sg-content">
                  <div class="sg-title">
                    <strong>Universal One-Time &amp; Registration Fee Protection</strong>
                    <span class="sg-badge">ZERO REPEAT GUARANTEED</span>
                  </div>
                  <p class="sg-text">
                    One-Time fees (Registration Fee, Admission Fee, Kit Fee) are strictly bundled <strong>EXCLUSIVELY</strong> in the student's initial invoice. In all subsequent months, quarters, half-yearly runs, and in the <strong>Fee Card (Passbook)</strong>, Registration fees <strong>NEVER repeat</strong>.
                  </p>
                </div>
              </div>
    
              <!-- Save Policy Actions Bar -->
              <div class="policy-save-bar">
                <button color="primary" type="submit" class="save-policy-btn app-button-save" [disabled]="savingPolicy || policyForm.invalid" matButton="filled">
                  @if (savingPolicy) {
                    <mat-spinner diameter="18" class="btn-spinner"></mat-spinner>
                  }
                  @if (!savingPolicy) {
                    <mat-icon>save</mat-icon>
                  }
                  <span>Save Billing &amp; Cutoff Policies</span>
                </button>
              </div>
    
            </form>
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: flex;
      width: 100%;
      flex-direction: column;
      overflow: hidden;
      max-height: 90vh;
    }
    ::ng-deep .cdk-overlay-pane:has(app-fee-master-dialog) .mat-mdc-dialog-surface,
    ::ng-deep .cdk-overlay-pane:has(app-fee-master-dialog) .mdc-dialog__surface {
      overflow: hidden !important;
      padding: 0 !important;
    }
    .dialog-container {
      display: flex;
      flex-direction: column;
      max-height: 90vh;
      width: 100%;
      min-width: min(1080px, 92vw);
      overflow: hidden;

      @media (max-width: 640px) {
        min-width: 100% !important;
        max-width: 100vw !important;
        max-height: 100vh !important;
        height: 100vh;
      }
    }
    ::ng-deep .fee-tabs {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;

      .mat-mdc-tab-header-pagination {
        display: none !important;
      }
      .mat-mdc-tab-header {
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        flex-shrink: 0;
      }
      .mat-mdc-tab-label-container {
        overflow: visible !important;
      }
      .mat-mdc-tab-body-wrapper {
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden !important;
      }
      .mat-mdc-tab-body,
      .mat-mdc-tab-body.mat-mdc-tab-body-active,
      .mat-mdc-tab-body-content {
        overflow: hidden !important;
        height: 100%;
      }
      @media (max-width: 640px) {
        .mat-mdc-tab-labels {
          display: flex !important;
          width: 100% !important;
        }
        .mdc-tab {
          flex: 1 1 0 !important;
          min-width: 0 !important;
          padding: 0 6px !important;
          height: 44px !important;
          .mdc-tab__content {
            width: 100%;
            justify-content: center;
          }
          .mdc-tab__text-label {
            font-size: 0.72rem !important;
            gap: 3px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            .tab-icon {
              font-size: 15px !important;
              width: 15px !important;
              height: 15px !important;
              margin-right: 2px !important;
              flex-shrink: 0;
            }
          }
        }
      }
    }
    .dialog-title-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 20px;
      border-bottom: 1px solid #bfdbfe;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      position: sticky;
      top: 0;
      z-index: 20;

      .title-with-icon {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        flex: 1;

        .icon-bubble {
          width: 44px;
          height: 44px;
          border-radius: 10px;
          background: #2563eb;
          color: #ffffff;
          box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          mat-icon { font-size: 24px; width: 24px; height: 24px; }
        }

        .main-title {
          margin: 0;
          font-size: 1.15rem;
          font-weight: 700;
          color: #1e3a8a;
          line-height: 1.3;
        }
        .sub-title {
          margin: 2px 0 0;
          font-size: 0.78rem;
          color: #3b82f6;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
      }

      .close-btn {
        color: #64748b;
        &:hover { color: #1e293b; background: rgba(0,0,0,0.05); }
      }

      @media (max-width: 640px) {
        padding: 12px 14px;
        align-items: flex-start;

        .title-with-icon {
          gap: 10px;
          align-items: flex-start;

          .icon-bubble {
            width: 36px;
            height: 36px;
            border-radius: 8px;
            mat-icon { font-size: 20px; width: 20px; height: 20px; }
          }

          .main-title {
            font-size: 0.95rem;
            line-height: 1.25;
            word-break: break-word;
          }
          .sub-title {
            font-size: 0.72rem;
            line-height: 1.2;
            white-space: normal;
          }
        }

        .close-btn {
          margin: -4px -6px 0 0;
          flex-shrink: 0;
        }
      }
    }
    .tab-content {
      padding: 18px 20px;
      overflow-y: auto;
      overflow-x: hidden;
      max-height: 70vh;

      @media (max-width: 640px) {
        padding: 12px;
        max-height: calc(100dvh - 120px);
      }
    }
    .add-head-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 18px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.04);

      .box-header {
        color: #1e293b;
        font-size: 0.9rem;
        margin-bottom: 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;

        strong {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.92rem;
        }

        .preset-btn {
          font-size: 0.78rem;
          height: 32px;
          line-height: 32px;
          color: #0284c7;
          border-color: #bae6fd;
          background: #f0f9ff;
          mat-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
            margin-right: 4px;
          }
        }

        @media (max-width: 640px) {
          flex-direction: column;
          align-items: stretch;
          gap: 10px;

          strong {
            font-size: 0.92rem;
            justify-content: flex-start;
          }

          .preset-btn {
            width: 100%;
            justify-content: center;
            height: 38px;
            line-height: 38px;
            font-size: 0.78rem;
          }
        }
      }

      .head-form-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;

        .field-col {
          flex: 1 1 calc(25% - 12px);
          min-width: 170px;
        }
        .full-width {
          flex: 1 1 100%;
        }
        .form-action-col {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          justify-content: flex-end;
        }

        @media (max-width: 640px) {
          gap: 8px;
          .field-col {
            flex: 1 1 100% !important;
            min-width: 100% !important;
            width: 100% !important;
            margin-bottom: -0.5em;
          }
          .form-action-col {
            flex-direction: column-reverse;
            width: 100%;
            gap: 8px;
            button {
              width: 100%;
              height: 40px;
              justify-content: center;
            }
          }
        }
      }
    }
    .heads-table-container {
      margin-bottom: 16px;
    }

    .heads-toolbar-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      gap: 12px;
      flex-wrap: wrap;

      .heads-search-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 8px;
        padding: 5px 12px;
        width: 380px;
        max-width: 100%;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;

        &:focus-within {
          border-color: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
        }

        mat-icon {
          color: #94a3b8;
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        input {
          border: none;
          outline: none;
          background: transparent;
          font-size: 0.86rem;
          color: #0f172a;
          flex: 1;
        }

        .clear-search-btn {
          width: 22px;
          height: 22px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          mat-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
            color: #94a3b8;
          }
        }
      }

      .heads-meta-actions {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .heads-meta-pill {
        font-size: 0.78rem;
        font-weight: 600;
        color: #475569;
        background: #f1f5f9;
        padding: 4px 10px;
        border-radius: 20px;
        border: 1px solid #e2e8f0;
        white-space: nowrap;
      }

      .tab-report-btn {
        height: 34px;
        line-height: 34px;
        padding: 0 12px;
        font-size: 0.8rem;
        font-weight: 600;
        border-radius: 6px;
        border-color: #cbd5e1;
        color: #1e40af;
        background: #ffffff;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
        &:hover { background: #eff6ff; }
      }

      @media (max-width: 640px) {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;

        .heads-search-bar {
          width: 100% !important;
        }

        .heads-meta-actions {
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;

          .heads-meta-pill {
            flex: 1;
            text-align: center;
            font-size: 0.72rem;
            padding: 4px 6px;
          }

          .tab-report-btn {
            flex: 1;
            justify-content: center;
            height: 36px;
            font-size: 0.78rem;
          }
        }
      }
    }

    .mobile-table-hint {
      display: none;
      @media (max-width: 768px) {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: #eff6ff;
        color: #2563eb;
        font-size: 0.72rem;
        font-weight: 600;
        padding: 5px 10px;
        border-radius: 6px;
        margin-bottom: 8px;
        border: 1px dashed #bfdbfe;
        mat-icon { font-size: 16px; width: 16px; height: 16px; }
      }
    }

    .heads-table-wrapper,
    .matrix-table-wrapper {
      width: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      -webkit-overflow-scrolling: touch;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #ffffff;
      margin-bottom: 12px;

      .styled-table {
        min-width: 720px;
        th, td {
          white-space: nowrap;
        }
      }
    }
    .styled-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;

      th {
        background: #f1f5f9;
        color: #475569;
        font-weight: 700;
        text-align: left;
        padding: 10px 12px;
        border-bottom: 2px solid #cbd5e1;
        position: sticky;
        top: 0;
        z-index: 10;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
      }
      td {
        padding: 8px 12px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }
      tr:hover {
        background: #f8fafc;
      }
    }
    .code-pill {
      font-family: monospace;
      font-weight: 700;
      background: #e2e8f0;
      color: #334155;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 0.78rem;
    }
    .code-sub {
      color: #64748b;
      font-size: 0.76rem;
      font-family: monospace;
      margin-left: 4px;
    }
    .category-tag {
      font-size: 0.72rem;
      padding: 2px 8px;
      border-radius: 12px;
      font-weight: 600;
      display: inline-block;

      &.cat-academic { background: #dbeafe; color: #1d4ed8; }
      &.cat-infrastructure { background: #fef3c7; color: #b45309; }
      &.cat-activities { background: #dcfce7; color: #15803d; }
      &.cat-supplies { background: #f3e8ff; color: #7e22ce; }
      &.cat-residential { background: #ffe4e6; color: #be123c; }
      &.cat-transport { background: #ffedd5; color: #c2410c; }
      &.cat-other { background: #f1f5f9; color: #475569; }
    }
    .freq-tag {
      font-size: 0.75rem;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .scope-badge {
      font-size: 0.72rem;
      padding: 2px 8px;
      border-radius: 12px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      white-space: nowrap;

      &.scope-school { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
      &.scope-coaching { background: #faf5ff; color: #7e22ce; border: 1px solid #e9d5ff; }
      &.scope-both { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }
    }
    .default-badge {
      font-size: 0.68rem;
      background: #e0f2fe;
      color: #0369a1;
      padding: 2px 6px;
      border-radius: 4px;
      font-weight: 600;
    }
    .matrix-selector-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 18px 8px;
      margin-bottom: 16px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);

      .selector-top-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 12px;

        .target-toggle-wrap {
          display: inline-flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .target-toggle {
          display: inline-flex;
          background: #e2e8f0;
          border-radius: 8px;
          padding: 4px;
          border: 1px solid #cbd5e1;
          gap: 8px;

          .toggle-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 7px 14px;
            font-size: 0.84rem;
            font-weight: 600;
            border: 1px solid transparent;
            background: transparent;
            color: #64748b;
            border-radius: 6px;
            cursor: pointer;
            transition: all 0.15s ease;

            mat-icon {
              font-size: 18px;
              width: 18px;
              height: 18px;
            }

            .count-pill {
              background: #cbd5e1;
              color: #334155;
              padding: 2px 7px;
              border-radius: 10px;
              font-size: 0.72rem;
              font-weight: 700;
            }

            &.active {
              background: #ffffff;
              color: #0284c7;
              border-color: #bae6fd;
              box-shadow: 0 1px 3px rgba(0,0,0,0.1);

              .count-pill {
                background: #e0f2fe;
                color: #0369a1;
              }
            }
          }
        }

        .scope-badges-strip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;

          .scope-count-badge {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 0.75rem;
            font-weight: 500;
            border: 1px solid transparent;
            line-height: 1.2;

            .dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
            }

            strong {
              font-weight: 700;
              margin-left: 2px;
            }

            &.school {
              background: #eff6ff;
              border-color: #bfdbfe;
              color: #1d4ed8;
              .dot { background: #3b82f6; }
            }

            &.coaching {
              background: #fdf2f8;
              border-color: #fbcfe8;
              color: #be185d;
              .dot { background: #ec4899; }
            }

            &.hybrid {
              background: #f0fdf4;
              border-color: #bbf7d0;
              color: #15803d;
              .dot { background: #22c55e; }
            }
          }
        }

        .summary-cards {
          display: flex;
          gap: 12px;
          align-items: center;

          .sum-card {
            padding: 6px 14px;
            border-radius: 8px;
            display: flex;
            flex-direction: column;
            min-width: 130px;

            .sum-label {
              font-size: 0.7rem;
              font-weight: 500;
            }
            .sum-val {
              font-size: 1.1rem;
              font-weight: 700;
            }

            &.active-heads {
              background: #eff6ff;
              border: 1px solid #bfdbfe;
              color: #1e40af;

              .sum-val {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                font-size: 1.02rem;
              }

              .sum-check-icon {
                font-size: 16px;
                width: 16px;
                height: 16px;
                color: #2563eb;
              }
            }

            &.monthly {
              background: #ecfdf5;
              border: 1px solid #a7f3d0;
              color: #047857;
            }
            &.annual {
              background: #fdf4ff;
              border: 1px solid #f5d0fe;
              color: #a21caf;
            }
          }

          .tab-matrix-report-btn {
            height: 44px;
            padding: 0 14px;
            font-size: 0.82rem;
            font-weight: 600;
            border-radius: 8px;
            border-color: #bfdbfe;
            color: #1d4ed8;
            background: #eff6ff;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            white-space: nowrap;
            &:hover { background: #dbeafe; }
          }
        }
      }

      .selector-dropdown-row {
        width: 100%;

        .select-target-full {
          width: 100%;
          margin-bottom: -0.75em;

          .dropdown-prefix-icon {
            margin-right: 8px;
          }
        }

        .batch-selector-dual-row {
          width: 100%;
          display: grid;
          grid-template-columns: 280px 1fr;
          gap: 12px;
          align-items: center;

          @media (max-width: 768px) {
            grid-template-columns: 1fr;
            gap: 6px;
          }

          .select-class-filter, .select-batch-target {
            width: 100%;
            margin-bottom: -0.75em;

            .dropdown-prefix-icon {
              margin-right: 8px;
            }
          }
        }
      }

      /* Coaching single/combined scope section */
      .coaching-section-wrap {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 12px;

        .coaching-scope-toggle {
          display: flex;
          gap: 12px;
          background: #f1f5f9;
          border-radius: 10px;
          padding: 6px;
          border: 1px solid #cbd5e1;

          @media (max-width: 640px) {
            flex-direction: column;
          }

          .scope-btn {
            flex: 1 1 50%;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 8px 14px;
            border: 1.5px solid transparent;
            border-radius: 8px;
            background: transparent;
            cursor: pointer;
            transition: all 0.18s ease;
            text-align: left;
            box-sizing: border-box;

            mat-icon {
              font-size: 22px;
              width: 22px;
              height: 22px;
              color: #64748b;
              flex-shrink: 0;
            }

            .scope-btn-text {
              flex: 1 1 auto;
              min-width: 0;
              display: flex;
              flex-direction: column;
              gap: 2px;
              overflow: hidden;

              .scope-btn-title {
                font-size: 0.85rem;
                font-weight: 700;
                color: #334155;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                line-height: 1.2;
              }
              .scope-btn-sub {
                font-size: 0.72rem;
                color: #64748b;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                line-height: 1.2;
              }
            }

            .count-pill {
              background: #cbd5e1;
              color: #334155;
              padding: 2px 8px;
              border-radius: 12px;
              font-size: 0.75rem;
              font-weight: 700;
              flex-shrink: 0;
              margin-left: auto;
            }

            &:hover {
              background: #e2e8f0;
            }

            &.active {
              background: #ffffff;
              border-color: #2563eb;
              box-shadow: 0 1px 4px rgba(37,99,235,0.15);

              mat-icon { color: #2563eb; }

              .scope-btn-text .scope-btn-title { color: #1e40af; }

              .count-pill {
                background: #dbeafe;
                color: #1d4ed8;
              }
            }
          }
        }

        .batch-selector-dual-row {
          width: 100%;
          display: grid;
          grid-template-columns: 260px 1fr;
          gap: 12px;
          align-items: center;

          @media (max-width: 768px) {
            grid-template-columns: 1fr;
            gap: 6px;
          }

          .select-class-filter, .select-batch-target {
            width: 100%;
            margin-bottom: -0.75em;
            .dropdown-prefix-icon { margin-right: 8px; }
          }
        }

        .select-target-full {
          width: 100%;
          margin-bottom: -0.75em;
          .dropdown-prefix-icon { margin-right: 8px; }
        }
      }

      .selected-target-status-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: #ffffff;
        border: 1px solid #bfdbfe;
        border-radius: 8px;
        padding: 8px 14px;
        margin-top: 14px;
        gap: 12px;
        flex-wrap: wrap;

        .target-title-wrap {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: #1e293b;
          font-size: 0.86rem;

          mat-icon {
            font-size: 20px;
            width: 20px;
            height: 20px;
            color: #2563eb;
          }

          strong {
            color: #0f172a;
          }
        }

        .target-stats-wrap {
          display: inline-flex;
          align-items: center;
          gap: 8px;

          .active-heads-badge {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 10px;
            border-radius: 6px;
            font-size: 0.78rem;
            font-weight: 600;
            background: #dbeafe;
            color: #1e40af;
            border: 1px solid #bfdbfe;

            mat-icon {
              font-size: 15px;
              width: 15px;
              height: 15px;
              color: #2563eb;
            }

            &.badge-zero {
              background: #fef2f2;
              color: #b91c1c;
              border-color: #fecaca;
              mat-icon { color: #dc2626; }
            }
          }
        }
      }
    }


    @media (max-width: 900px) {
      .matrix-selector-card {
        padding: 12px 14px 6px;

        .selector-top-row {
          flex-direction: column;
          align-items: stretch;
          gap: 12px;

          .target-toggle {
            width: 100%;
            display: flex;
            .toggle-btn {
              flex: 1;
              justify-content: center;
            }
          }

          .summary-cards {
            width: 100%;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;

            .sum-card {
              min-width: 0;
              padding: 6px 10px;
              .sum-label { font-size: 0.68rem; }
              .sum-val { font-size: 0.95rem; }
            }

            .tab-matrix-report-btn {
              grid-column: span 2;
              width: 100%;
              height: 38px;
              justify-content: center;
              font-size: 0.8rem;
            }
          }
        }
      }

      .dialog-container {
        min-width: 100% !important;
        max-width: 100vw !important;
        max-height: 100vh !important;
      }
      .tab-content {
        padding: 12px 14px;
      }
      .head-form-grid .field-col {
        flex: 1 1 100% !important;
        min-width: 100% !important;
      }
      .matrix-save-bar {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;

        .save-hint {
          text-align: center;
          width: 100%;
        }

        .save-matrix-btn {
          width: 100%;
        }
      }
    }
    .inline-amt-field {
      width: 130px;
      margin-bottom: 0;
      .rupee-prefix {
        font-weight: 600;
        color: #64748b;
      }
    }
    .inline-month-field {
      width: 200px;
      margin-bottom: 0;
    }
    .matrix-view-switch {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0 0 12px;
      color: #475569;
      font-size: 0.82rem;
      font-weight: 600;
    }
    .matrix-view-switch button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 36px;
      padding: 6px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      color: #475569;
      cursor: pointer;
      font: inherit;
    }
    .matrix-view-switch button.active {
      border-color: #93c5fd;
      background: #eff6ff;
      color: #1d4ed8;
    }
    .matrix-view-switch button mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
    .month-breakdown-accordion {
      display: block;
      margin-bottom: 12px;
    }
    .month-panel-icon {
      margin-right: 8px;
      color: #2563eb;
    }
    .month-breakdown-accordion mat-panel-description {
      justify-content: flex-end;
      gap: 8px;
      color: #475569;
    }
    .month-breakdown-accordion mat-panel-description strong {
      min-width: 88px;
      color: #0f172a;
      text-align: right;
    }
    .month-breakdown-accordion mat-panel-description strong span {
      display: block;
      color: #64748b;
      font-size: 0.68rem;
      font-weight: 500;
    }
    .month-fee-list {
      display: grid;
      gap: 10px;
      padding: 4px 0;
    }
    .month-fee-row {
      display: grid;
      grid-template-columns: minmax(150px, 1.4fr) minmax(125px, 0.8fr) minmax(175px, 1fr) auto;
      align-items: center;
      gap: 12px;
      padding: 12px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #ffffff;
    }
    .month-fee-info {
      display: flex;
      min-width: 0;
      flex-direction: column;
      gap: 3px;
      overflow-wrap: anywhere;
    }
    .month-fee-info strong {
      color: #0f172a;
    }
    .month-fee-amount,
    .month-fee-applicable {
      width: 100%;
      margin-bottom: 0;
    }
    .month-fee-action {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 38px;
      padding: 6px 10px;
      border: 1px solid transparent;
      border-radius: 7px;
      background: transparent;
      cursor: pointer;
      font: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .month-fee-action.remove {
      color: #b91c1c;
    }
    .month-fee-action.remove:hover {
      background: #fef2f2;
      border-color: #fecaca;
    }
    .month-fee-action.add {
      color: #15803d;
    }
    .month-fee-action.add:hover {
      background: #f0fdf4;
      border-color: #bbf7d0;
    }
    .month-fee-action mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
    .month-inactive-label {
      color: #64748b;
      font-size: 0.75rem;
    }
    .month-empty-state {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px;
      color: #64748b;
      font-size: 0.85rem;
    }
    .month-empty-state mat-icon {
      color: #2563eb;
    }
    @media (max-width: 760px) {
      .month-fee-row {
        grid-template-columns: minmax(0, 1fr) minmax(120px, 0.8fr);
      }
      .month-fee-info {
        grid-column: 1 / -1;
      }
      .month-fee-action {
        justify-self: end;
      }
    }
    @media (max-width: 480px) {
      .matrix-view-switch {
        align-items: stretch;
      }
      .matrix-view-label {
        flex: 1 1 100%;
      }
      .matrix-view-switch button {
        flex: 1 1 auto;
        padding: 6px 8px;
        font-size: 0.75rem;
      }
      .month-fee-row {
        grid-template-columns: 1fr;
      }
      .month-fee-info {
        grid-column: auto;
      }
      .month-fee-action {
        justify-self: stretch;
      }
      .month-breakdown-accordion mat-panel-description {
        display: none;
      }
    }
    ::ng-deep .inline-amt-field .mat-mdc-form-field-subscript-wrapper,
    ::ng-deep .inline-month-field .mat-mdc-form-field-subscript-wrapper,
    ::ng-deep .select-target-full .mat-mdc-form-field-subscript-wrapper,
    ::ng-deep .select-class-filter .mat-mdc-form-field-subscript-wrapper,
    ::ng-deep .select-batch-target .mat-mdc-form-field-subscript-wrapper {
      display: none !important;
    }
    .matrix-filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      margin-bottom: 14px;
      background: #f8fafc;
      padding: 12px 14px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;

      .matrix-search-box {
        flex: 2;
        min-width: 220px;
      }

      .matrix-filter-dropdown {
        flex: 1;
        min-width: 140px;
      }

      .matrix-reset-btn {
        height: 48px;
        align-self: center;
        border-color: #cbd5e1;
        color: #64748b;
        display: flex;
        align-items: center;
        gap: 6px;
        border-radius: 6px;

        &:hover {
          color: #dc2626;
          border-color: #fca5a5;
          background: #fef2f2;
        }
      }
    }

    .matrix-loader-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 48px 24px;
      gap: 14px;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      margin-bottom: 12px;

      .loader-text {
        font-size: 0.92rem;
        color: #475569;
        font-weight: 600;
      }
    }

    .sortable-th {
      cursor: pointer;
      user-select: none;
      transition: background 0.15s ease;

      &:hover {
        background: #e2e8f0 !important;
      }

      .th-content {
        display: flex;
        align-items: center;
        gap: 6px;
        justify-content: space-between;

        .sort-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
          color: #64748b;
          vertical-align: middle;
        }
      }
    }

    .matrix-paginator {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-top: none;
      border-radius: 0 0 8px 8px;
      margin-top: -12px;
      margin-bottom: 14px;
    }

    .empty-matrix-row {
      text-align: center;
      padding: 32px 16px !important;
    }

    .empty-matrix-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      color: #64748b;

      mat-icon {
        font-size: 36px;
        width: 36px;
        height: 36px;
        color: #94a3b8;
      }

      p {
        margin: 0;
        font-size: 0.9rem;
      }
    }

    .row-disabled {
      opacity: 0.5;
    }
    .matrix-save-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 16px;
      padding-top: 14px;
      padding-bottom: 8px;
      border-top: 1px solid #e2e8f0;

      .save-hint {
        font-size: 0.8rem;
        color: #64748b;
        flex: 1;
        min-width: 220px;
      }

      .save-matrix-btn {
        min-height: 42px;
        padding: 0 20px;
        font-weight: 600;
        white-space: normal;
        text-align: center;
        line-height: 1.3;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border-radius: 8px;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
        flex-shrink: 0;

        span {
          display: inline-block;
          word-break: normal;
        }
      }
    }
    .btn-spinner {
      display: inline-block;
      margin-right: 6px;
    }
    .no-selection-hint {
      text-align: center;
      padding: 40px;
      color: #94a3b8;
      mat-icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
        margin-bottom: 8px;
      }
    }
    .policy-tab-content {
      padding: 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;

      @media (max-width: 900px) {
        padding: 16px;
      }
      @media (max-width: 640px) {
        padding: 12px;
        gap: 12px;
      }
    }

    .policy-form {
      display: flex;
      flex-direction: column;
      gap: 16px;

      @media (max-width: 640px) {
        gap: 12px;
      }
    }

    .policy-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0,0,0,0.04);

      .policy-card-header {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px 18px;
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border-bottom: 1px solid #bfdbfe;
        flex-wrap: wrap;

        .policy-header-icon-box {
          width: 36px;
          height: 36px;
          border-radius: 8px;
          background: #2563eb;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 2px 6px rgba(37,99,235,0.3);
          mat-icon { font-size: 20px; width: 20px; height: 20px; }

          &.fy-icon {
            background: #7c3aed;
            box-shadow: 0 2px 6px rgba(124,58,237,0.3);
          }
        }

        .policy-header-text {
          flex: 1 1 220px;
          min-width: 0;
          .policy-card-title {
            margin: 0;
            font-size: 0.96rem;
            font-weight: 700;
            color: #1e3a8a;
            line-height: 1.35;
          }
          .policy-card-desc {
            margin: 3px 0 0;
            font-size: 0.77rem;
            color: #3b82f6;
            line-height: 1.4;
          }
        }

        .policy-active-badge {
          padding: 4px 12px;
          background: #dbeafe;
          color: #1d4ed8;
          font-size: 0.76rem;
          font-weight: 700;
          border-radius: 20px;
          border: 1px solid #93c5fd;
          white-space: nowrap;
          flex-shrink: 0;

          &.fy-badge {
            background: #ede9fe;
            color: #6d28d9;
            border-color: #c4b5fd;
          }
        }

        @media (max-width: 768px) {
          align-items: flex-start;
          padding: 12px 14px;
          gap: 10px;

          .policy-header-text {
            flex: 1 1 calc(100% - 50px);
          }

          .policy-active-badge {
            margin-left: 46px;
            font-size: 0.72rem;
            padding: 3px 10px;
          }
        }
      }

      .policy-card-body {
        padding: 18px 20px;

        @media (max-width: 640px) {
          padding: 14px 12px;
        }

        .policy-input-row {
          display: grid;
          grid-template-columns: 300px 1fr;
          gap: 16px;
          margin-bottom: 12px;

          @media (max-width: 900px) {
            grid-template-columns: 1fr;
            gap: 10px;
          }
        }

        .cutoff-suffix-text {
          font-size: 0.8rem;
          color: #64748b;
          font-weight: 600;
          white-space: nowrap !important;
          line-height: 1.4 !important;
          display: inline-block;
          padding-left: 6px;
          padding-right: 10px;
        }

        ::ng-deep .cutoff-field {
          .mat-mdc-form-field-infix {
            width: auto !important;
            min-width: 60px !important;
            flex: 1 1 auto !important;
          }
          .mat-mdc-form-field-icon-suffix,
          .mat-mdc-form-field-text-suffix {
            line-height: 1.4 !important;
            white-space: nowrap !important;
            flex-shrink: 0 !important;
            display: inline-flex !important;
            align-items: center !important;
          }
        }

        .cutoff-field, .policy-select-field {
          width: 100%;
        }

        .rule-preview-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
          margin-top: 10px;

          @media (max-width: 768px) {
            grid-template-columns: 1fr;
            gap: 12px;
          }

          .preview-tile {
            padding: 14px 16px;
            border-radius: 10px;
            border: 1px solid;
            display: flex;
            flex-direction: column;
            gap: 6px;

            &.same-month {
              background: #f0fdf4;
              border-color: #86efac;
              .tile-badge {
                color: #15803d;
                background: #dcfce7;
              }
              .tile-headline {
                color: #166534;
              }
            }

            &.next-month {
              background: #eff6ff;
              border-color: #93c5fd;
              .tile-badge {
                color: #1d4ed8;
                background: #dbeafe;
              }
              .tile-headline {
                color: #1e40af;
              }
            }

            .tile-badge {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              align-self: flex-start;
              padding: 2px 8px;
              border-radius: 6px;
              font-size: 0.72rem;
              font-weight: 700;
              letter-spacing: 0.04em;
              mat-icon { font-size: 14px; width: 14px; height: 14px; }
            }

            .tile-headline {
              font-size: 1.05rem;
              font-weight: 700;
            }

            .tile-detail {
              margin: 0;
              font-size: 0.78rem;
              color: #475569;
              line-height: 1.45;
              strong { color: #0f172a; }
            }
          }
        }
      }
    }

    .policy-safeguard-banner {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 14px 18px;
      background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%);
      border: 1px solid #a7f3d0;
      border-left: 4px solid #10b981;
      border-radius: 10px;

      @media (max-width: 640px) {
        padding: 12px 14px;
        gap: 10px;
      }

      .sg-icon-box {
        width: 36px;
        height: 36px;
        border-radius: 8px;
        background: #059669;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 2px 6px rgba(5,150,105,0.3);
        mat-icon { font-size: 20px; width: 20px; height: 20px; }
      }

      .sg-content {
        flex: 1;
        min-width: 0;

        .sg-title {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px 8px;
          strong {
            font-size: 0.88rem;
            color: #064e3b;
            line-height: 1.3;
          }
          .sg-badge {
            background: #d1fae5;
            color: #047857;
            padding: 2px 8px;
            border-radius: 6px;
            font-size: 0.7rem;
            font-weight: 800;
            border: 1px solid #6ee7b7;
            white-space: nowrap;
          }
        }

        .sg-text {
          margin: 4px 0 0;
          font-size: 0.78rem;
          color: #065f46;
          line-height: 1.45;
          strong { color: #022c22; }
        }
      }
    }

    .policy-save-bar {
      display: flex;
      justify-content: flex-end;
      padding-top: 10px;

      .save-policy-btn {
        min-height: 42px;
        padding: 0 22px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border-radius: 8px;
        box-shadow: 0 2px 6px rgba(37,99,235,0.25);

        @media (max-width: 640px) {
          width: 100%;
        }
      }
    }
  `]
})
export class FeeMasterDialogComponent implements OnInit {
  private authService = inject(AuthService);

  get hasSchoolModule(): boolean { return this.authService.hasSchoolModule(); }
  get hasCoachingModule(): boolean { return this.authService.hasCoachingModule(); }
  get hasHostelModule(): boolean { return this.authService.hasHostelModule(); }
  get hasLibraryModule(): boolean { return this.authService.hasLibraryModule(); }
  get hasTransportModule(): boolean { return this.authService.hasTransportModule(); }

  get dialogTitle(): string {
    if (this.hasSchoolModule && this.hasCoachingModule) {
      return 'School & Coaching Fee Heads & Fee Matrix';
    } else if (this.hasCoachingModule) {
      return 'Coaching Fee Heads & Fee Matrix';
    } else {
      return 'School Fee Heads & Fee Matrix';
    }
  }

  get dialogSubtitle(): string {
    if (this.hasSchoolModule && this.hasCoachingModule) {
      return 'Configure universal fee heads & assign class/batch-wise fee schedules for Schools, Coaching, or Integrated dual models.';
    } else if (this.hasCoachingModule) {
      return 'Configure coaching fee heads & assign batch-wise monthly tuition, test series and module fees.';
    } else {
      return 'Configure school fee heads & assign class-wise monthly tuition, term-wise and annual fee structures.';
    }
  }

  feeHeads: FeeHead[] = [];
  filteredFeeHeads: FeeHead[] = [];
  headSearchQuery = '';
  schoolClasses: SchoolClassDto[] = [];
  batches: BatchDto[] = [];

  targetType: 'class' | 'batch' = 'batch';
  selectedClassId?: string;
  selectedBatchId?: string;
  batchClassFilter: string = '';

  coachingScope: 'single' | 'combined' = 'single';

  get schoolOnlyClasses(): SchoolClassDto[] {
    return (this.schoolClasses || []).filter(c => c.academicScope !== 'Coaching');
  }

  get coachingEligibleClasses(): SchoolClassDto[] {
    return (this.schoolClasses || []).filter(c => c.academicScope !== 'School');
  }

  get activeFeeHeads(): FeeHead[] {
    return (this.feeHeads || []).filter(head => {
      const scope = head.applicableTo || 'Both';
      if (!this.hasSchoolModule && scope === 'School') return false;
      if (!this.hasCoachingModule && scope === 'Coaching') return false;
      if (!this.hasHostelModule && (head.category === 'Residential' || head.code === 'HOSTEL' || head.code === 'MESS')) return false;
      if (!this.hasTransportModule && (head.category === 'Transport' || head.code === 'TRANS')) return false;
      if (!this.hasLibraryModule && head.code === 'LIB') return false;
      return true;
    });
  }

  get schoolFeeHeadsCount(): number {
    return this.activeFeeHeads.filter(h => (h.applicableTo || 'Both') === 'School' || (h.applicableTo || 'Both') === 'Both').length;
  }

  get coachingFeeHeadsCount(): number {
    return this.activeFeeHeads.filter(h => (h.applicableTo || 'Both') === 'Coaching' || (h.applicableTo || 'Both') === 'Both').length;
  }

  get schoolOnlyFeeHeadsCount(): number {
    return this.activeFeeHeads.filter(h => h.applicableTo === 'School').length;
  }

  get coachingOnlyFeeHeadsCount(): number {
    return this.activeFeeHeads.filter(h => h.applicableTo === 'Coaching').length;
  }

  get hybridFeeHeadsCount(): number {
    return this.activeFeeHeads.filter(h => (h.applicableTo || 'Both') === 'Both').length;
  }

  isCombinedBatch(b: any): boolean {
    if (!b?.classId) return true;
    return !!(b?.name && (
      b.name.match(/class\s*\d+.*(?:to|-).*\d+/i) ||
      b.name.toLowerCase().includes('combined') ||
      b.name.toLowerCase().includes('multi-class') ||
      b.name.toLowerCase().includes('foundation')
    ));
  }

  get singleClassBatches(): BatchDto[] {
    return (this.batches || []).filter(b => !this.isCombinedBatch(b));
  }

  get combinedBatches(): BatchDto[] {
    return (this.batches || []).filter(b => this.isCombinedBatch(b));
  }

  get filteredBatches(): BatchDto[] {
    if (!this.batchClassFilter) return this.batches;
    // Combined/multi-class batches have no classId or cover range — always show them regardless of filter
    return (this.batches || []).filter(b => this.isCombinedBatch(b) || b.classId === this.batchClassFilter);
  }

  get filteredSingleBatches(): BatchDto[] {
    const singles = this.singleClassBatches;
    if (!this.batchClassFilter) return singles;
    return singles.filter(b => b.classId === this.batchClassFilter);
  }

  setCoachingScope(scope: 'single' | 'combined'): void {
    this.coachingScope = scope;
    this.selectedBatchId = '';
    this.matrixRows = [];
    this.applyMatrixFiltersAndSort();
    this.batchClassFilter = '';
    if (scope === 'single' && this.filteredSingleBatches.length > 0) {
      this.selectedBatchId = this.filteredSingleBatches[0].id;
      this.loadStructureForSelection();
    } else if (scope === 'combined' && this.combinedBatches.length > 0) {
      this.selectedBatchId = this.combinedBatches[0].id;
      this.loadStructureForSelection();
    }
  }

  onBatchClassFilterChange(): void {
    const list = this.filteredBatches;
    if (list.length > 0) {
      if (!list.some(b => b.id === this.selectedBatchId)) {
        this.selectedBatchId = list[0].id;
        this.loadStructureForSelection();
        this.loadAllFeeStructuresCounts();
      }
    } else {
      this.selectedBatchId = '';
      this.matrixRows = [];
      this.applyMatrixFiltersAndSort();
    }
  }

  getSelectedBatch(): BatchDto | undefined {
    return this.batches.find(b => b.id === this.selectedBatchId);
  }

  getSelectedBatchClassName(): string {
    const b = this.getSelectedBatch();
    return b?.className || '';
  }

  headForm!: FormGroup;
  savingHead = false;
  seedingPresets = false;

  readonly academicMonths = [
    { value: null, label: 'All Months (Recurring)' },
    { value: 4, label: 'April (Session Start)' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March (Annual / Session End)' }
  ];

  matrixRows: Array<{
    id?: string;
    feeHeadId: string;
    feeHeadName: string;
    feeHeadCode: string;
    category: string;
    frequency: string;
    amount: number;
    applicableMonth: number | null;
    isActive: boolean;
    applicableTo?: string;
  }> = [];

  // Fee Structure Matrix reactive search, filters, sorting & pagination
  matrixFilterForm!: FormGroup;
  filteredMatrixRows: Array<{
    id?: string;
    feeHeadId: string;
    feeHeadName: string;
    feeHeadCode: string;
    category: string;
    frequency: string;
    amount: number;
    applicableMonth: number | null;
    isActive: boolean;
    applicableTo?: string;
  }> = [];
  pagedMatrixRows: Array<{
    id?: string;
    feeHeadId: string;
    feeHeadName: string;
    feeHeadCode: string;
    category: string;
    frequency: string;
    amount: number;
    applicableMonth: number | null;
    isActive: boolean;
    applicableTo?: string;
  }> = [];

  matrixCategories: string[] = [];
  loadingMatrix = false;
  matrixPageIndex = 0;
  matrixPageSize = 10;
  matrixSortColumn: string = 'feeHeadName';
  matrixSortDirection: 'asc' | 'desc' = 'asc';
  matrixViewMode: 'months' | 'table' = 'months';

  totalMonthlyAmount: number = 0;
  totalAnnualExtras: number = 0;
  activeMatrixRowsCount: number = 0;

  classActiveHeadsCount = new Map<string, number>();
  batchActiveHeadsCount = new Map<string, number>();

  get selectedTargetName(): string {
    if (this.targetType === 'class') {
      const cls = this.schoolOnlyClasses.find(c => c.id === this.selectedClassId);
      return cls ? `Class ${cls.name}${cls.code ? ' (' + cls.code + ')' : ''}` : 'School Class';
    } else {
      const b = this.batches.find(b => b.id === this.selectedBatchId);
      return b ? `${b.name}${b.subject ? ' — ' + b.subject : ''}` : 'Coaching Batch';
    }
  }

  loadAllFeeStructuresCounts(): void {
    this.feesService.getClassFeeStructures().subscribe({
      next: (allStructures) => {
        this.classActiveHeadsCount.clear();
        this.batchActiveHeadsCount.clear();
        for (const s of (allStructures || [])) {
          if (s.isActive) {
            if (s.classId) {
              const cur = this.classActiveHeadsCount.get(s.classId) || 0;
              this.classActiveHeadsCount.set(s.classId, cur + 1);
            }
            if (s.batchId) {
              const cur = this.batchActiveHeadsCount.get(s.batchId) || 0;
              this.batchActiveHeadsCount.set(s.batchId, cur + 1);
            }
          }
        }
      },
      error: () => {}
    });
  }

  getClassActiveHeadsCount(classId: string): number {
    if (this.targetType === 'class' && this.selectedClassId === classId) {
      return this.activeMatrixRowsCount;
    }
    return this.classActiveHeadsCount.get(classId) || 0;
  }

  getBatchActiveHeadsCount(batchId: string): number {
    if (this.targetType === 'batch' && this.selectedBatchId === batchId) {
      return this.activeMatrixRowsCount;
    }
    return this.batchActiveHeadsCount.get(batchId) || 0;
  }
  savingMatrix = false;

  policyForm!: FormGroup;
  savingPolicy = false;

  private dialog = inject(MatDialog);

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private batchesService: BatchesService,
    private schoolService: SchoolService,
    private confirmDialog: ConfirmDialogService,
    public settingsService: QuickSettingsService,
    private dialogRef: MatDialogRef<FeeMasterDialogComponent>
  ) {}

  openFeeHeadsReport(): void {
    this.dialog.open(FeeHeadsReportDialogComponent, {
      width: '1100px',
      maxWidth: '96vw',
      maxHeight: '94vh',
      panelClass: 'responsive-report-dialog',
      data: {}
    });
  }

  openClassFeeMatrixReport(): void {
    this.dialog.open(ClassFeeMatrixReportDialogComponent, {
      width: '1300px',
      maxWidth: '98vw',
      maxHeight: '94vh',
      panelClass: 'responsive-report-dialog',
      data: {
        initialTargetType: this.targetType,
        initialClassId: this.selectedClassId,
        initialBatchId: this.selectedBatchId
      }
    });
  }

  ngOnInit(): void {
    this.initHeadForm();
    this.initPolicyForm();
    this.initMatrixFilterForm();
    this.loadFeeHeads();
    this.loadClassesAndBatches();
    this.loadAllFeeStructuresCounts();
  }

  initMatrixFilterForm(): void {
    this.matrixFilterForm = this.fb.group({
      searchTerm: [''],
      category: ['ALL'],
      frequency: ['ALL'],
      status: ['ALL']
    });

    this.matrixFilterForm.valueChanges.subscribe(() => {
      this.matrixPageIndex = 0;
      this.applyMatrixFiltersAndSort();
    });
  }

  resetMatrixFilters(): void {
    this.matrixFilterForm.reset({
      searchTerm: '',
      category: 'ALL',
      frequency: 'ALL',
      status: 'ALL'
    });
    this.matrixPageIndex = 0;
    this.matrixSortColumn = 'feeHeadName';
    this.matrixSortDirection = 'asc';
    this.applyMatrixFiltersAndSort();
  }

  onSortMatrix(column: string): void {
    if (this.matrixSortColumn === column) {
      this.matrixSortDirection = this.matrixSortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.matrixSortColumn = column;
      this.matrixSortDirection = 'asc';
    }
    this.applyMatrixFiltersAndSort();
  }

  getSortIcon(column: string): string {
    if (this.matrixSortColumn !== column) {
      return 'unfold_more';
    }
    return this.matrixSortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  onMatrixPageChange(event: PageEvent): void {
    this.matrixPageIndex = event.pageIndex;
    this.matrixPageSize = event.pageSize;
    this.updatePagedMatrixRows();
  }

  updatePagedMatrixRows(): void {
    const start = this.matrixPageIndex * this.matrixPageSize;
    const end = start + this.matrixPageSize;
    this.pagedMatrixRows = this.filteredMatrixRows.slice(start, end);
  }

  applyMatrixFiltersAndSort(): void {
    const formVal = this.matrixFilterForm ? this.matrixFilterForm.value : { searchTerm: '', category: 'ALL', frequency: 'ALL', status: 'ALL' };
    const term = (formVal.searchTerm || '').trim().toLowerCase();
    const cat = formVal.category || 'ALL';
    const freq = formVal.frequency || 'ALL';
    const status = formVal.status || 'ALL';

    let result = [...this.matrixRows];

    // Search filter
    if (term) {
      result = result.filter(r =>
        (r.feeHeadName && r.feeHeadName.toLowerCase().includes(term)) ||
        (r.feeHeadCode && r.feeHeadCode.toLowerCase().includes(term)) ||
        (r.category && r.category.toLowerCase().includes(term))
      );
    }

    // Category filter
    if (cat && cat !== 'ALL') {
      result = result.filter(r => r.category === cat);
    }

    // Frequency filter
    if (freq && freq !== 'ALL') {
      result = result.filter(r => r.frequency === freq);
    }

    // Status filter
    if (status === 'ACTIVE') {
      result = result.filter(r => r.isActive);
    } else if (status === 'INACTIVE') {
      result = result.filter(r => !r.isActive);
    }

    // Sorting
    result.sort((a: any, b: any) => {
      let valA = a[this.matrixSortColumn];
      let valB = b[this.matrixSortColumn];

      if (this.matrixSortColumn === 'amount') {
        valA = Number(valA) || 0;
        valB = Number(valB) || 0;
      } else if (this.matrixSortColumn === 'applicableMonth') {
        valA = valA === null || valA === undefined ? 99 : Number(valA);
        valB = valB === null || valB === undefined ? 99 : Number(valB);
      } else if (typeof valA === 'string') {
        valA = (valA || '').toLowerCase();
        valB = (valB || '').toLowerCase();
      } else if (this.matrixSortColumn === 'isActive') {
        valA = valA ? 1 : 0;
        valB = valB ? 1 : 0;
      }

      if (valA < valB) return this.matrixSortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return this.matrixSortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    this.filteredMatrixRows = result;
    this.updatePagedMatrixRows();
  }

  readonly monthDaysList = Array.from({ length: 28 }, (_, i) => i + 1);

  initPolicyForm(): void {
    this.policyForm = this.fb.group({
      admissionCutoffDay: [this.settingsService.admissionCutoffDay() || 20, [Validators.required, Validators.min(1), Validators.max(28)]],
      admissionRolloverPolicy: [this.settingsService.admissionRolloverPolicy() || 'NextMonthFull', Validators.required],
      financialYearStartMonth: [this.settingsService.financialYearStartMonth() || 4, Validators.required],
      autoPilotFeeInvoicingEnabled: [this.settingsService.autoPilotInvoicing()],
      autoPilotInvoicingDayOfMonth: [this.settingsService.autoPilotInvoicingDay() || 25, [Validators.required, Validators.min(1), Validators.max(28)]],
      autoPilotInvoicingTime: [this.settingsService.autoPilotInvoicingTime() || '22:00', Validators.required]
    });
  }

  onSavePolicy(): void {
    if (this.policyForm.invalid) return;
    this.savingPolicy = true;
    const {
      admissionCutoffDay,
      admissionRolloverPolicy,
      financialYearStartMonth,
      autoPilotFeeInvoicingEnabled,
      autoPilotInvoicingDayOfMonth,
      autoPilotInvoicingTime
    } = this.policyForm.value;
    const resolvedDay = Math.min(28, Math.max(1, Number(autoPilotInvoicingDayOfMonth) || 25));
    const resolvedTime = autoPilotInvoicingTime || '22:00';
    this.settingsService.updateBillingCutoffSettings(
      Number(admissionCutoffDay),
      admissionRolloverPolicy,
      Number(financialYearStartMonth),
      {
        enabled: !!autoPilotFeeInvoicingEnabled,
        dayOfMonth: resolvedDay,
        time: resolvedTime
      }
    ).subscribe({
      next: () => {
        this.savingPolicy = false;
        const autoPilotStatus = autoPilotFeeInvoicingEnabled
          ? `Auto-Pilot enabled for the ${this.settingsService.formatOrdinalDay(resolvedDay)} of each month at ${resolvedTime} IST.`
          : `Auto-Pilot is currently paused (saved run date: ${this.settingsService.formatOrdinalDay(resolvedDay)} @ ${resolvedTime} IST).`;
        this.confirmDialog.alert(
          'Billing Policy Saved',
          `Admission cutoff day set to Day ${admissionCutoffDay} of each month.\n${autoPilotStatus}`,
          'success'
        );
      },
      error: (err) => {
        this.savingPolicy = false;
        this.confirmDialog.alert('Save Failed', err?.error?.message || 'Failed to update billing policies.', 'danger');
      }
    });
  }

  getDefaultApplicableTo(): string {
    if (this.hasSchoolModule && this.hasCoachingModule) return 'Both';
    if (this.hasCoachingModule) return 'Coaching';
    return 'School';
  }

  initHeadForm(): void {
    this.headForm = this.fb.group({
      name: ['', Validators.required],
      code: ['', Validators.required],
      category: ['Academic', Validators.required],
      frequency: ['Monthly', Validators.required],
      applicableTo: [this.getDefaultApplicableTo(), Validators.required],
      description: [''],
      sortOrder: [10]
    });
  }

  resetHeadForm(): void {
    this.headForm.reset({
      category: 'Academic',
      frequency: 'Monthly',
      applicableTo: this.getDefaultApplicableTo(),
      sortOrder: 10
    });
  }

  loadFeeHeads(): void {
    this.feesService.getFeeHeads(true).subscribe({
      next: (heads) => {
        this.feeHeads = heads || [];
        this.filterFeeHeadsMaster();
        if (this.hasActiveSelection()) {
          this.loadStructureForSelection();
        this.loadAllFeeStructuresCounts();
        }
      },
      error: (err) => console.error('Failed to load fee heads', err)
    });
  }

  filterFeeHeadsMaster(): void {
    const q = (this.headSearchQuery || '').trim().toLowerCase();

    let list = this.feeHeads.filter(h => {
      // 1. School vs Coaching scope
      const scope = h.applicableTo || 'Both';
      if (!this.hasSchoolModule && scope === 'School') return false;
      if (!this.hasCoachingModule && scope === 'Coaching') return false;

      // 2. Hostel module restriction
      if (!this.hasHostelModule && (h.category === 'Residential' || h.code === 'HOSTEL' || h.code === 'MESS')) return false;

      // 3. Transport module restriction
      if (!this.hasTransportModule && (h.category === 'Transport' || h.code === 'TRANS')) return false;

      // 4. Library module restriction
      if (!this.hasLibraryModule && h.code === 'LIB') return false;

      return true;
    });

    if (q) {
      list = list.filter(h =>
        (h.name && h.name.toLowerCase().includes(q)) ||
        (h.code && h.code.toLowerCase().includes(q)) ||
        (h.category && h.category.toLowerCase().includes(q)) ||
        (h.frequency && h.frequency.toLowerCase().includes(q)) ||
        (h.applicableTo && h.applicableTo.toLowerCase().includes(q)) ||
        (h.description && h.description.toLowerCase().includes(q))
      );
    }
    this.filteredFeeHeads = list;
  }

  clearHeadSearch(): void {
    this.headSearchQuery = '';
    this.filterFeeHeadsMaster();
  }

  loadClassesAndBatches(): void {
    if (this.hasSchoolModule) {
      this.schoolService.getClasses(false).subscribe({
        next: (classes) => {
          this.schoolClasses = classes || [];
          this.determineDefaultTarget();
        },
        error: (err) => console.error('Failed to load school classes', err)
      });
    } else {
      this.schoolClasses = [];
    }

    if (this.hasCoachingModule) {
      this.batchesService.getBatches().subscribe({
        next: (batches) => {
          this.batches = batches || [];
          this.determineDefaultTarget();
        },
        error: (err) => console.error('Failed to load batches', err)
      });
    } else {
      this.batches = [];
    }

    this.determineDefaultTarget();
  }

  determineDefaultTarget(): void {
    if (!this.hasSchoolModule && this.hasCoachingModule) {
      this.targetType = 'batch';
      if (!this.selectedBatchId && this.batches.length > 0) {
        this.selectedBatchId = this.batches[0].id;
      }
    } else if (this.hasSchoolModule && !this.hasCoachingModule) {
      this.targetType = 'class';
      if (!this.selectedClassId && this.schoolOnlyClasses.length > 0) {
        this.selectedClassId = this.schoolOnlyClasses[0].id;
      }
    } else {
      // Both modules active
      if (this.targetType === 'class' && this.selectedClassId) return;
      if (this.targetType === 'batch' && this.selectedBatchId) return;

      if (this.batches.length > 0 && this.schoolClasses.length === 0) {
        this.targetType = 'batch';
        this.selectedBatchId = this.batches[0].id;
      } else if (this.schoolClasses.length > 0 && this.batches.length === 0) {
        this.targetType = 'class';
        this.selectedClassId = this.schoolOnlyClasses.length > 0 ? this.schoolOnlyClasses[0].id : this.schoolClasses[0].id;
      } else if (this.batches.length > 0) {
        this.targetType = 'batch';
        this.selectedBatchId = this.batches[0].id;
      } else if (this.schoolClasses.length > 0) {
        this.targetType = 'class';
        this.selectedClassId = this.schoolOnlyClasses.length > 0 ? this.schoolOnlyClasses[0].id : this.schoolClasses[0].id;
      }
    }

    if (this.hasActiveSelection()) {
      this.loadStructureForSelection();
    }
  }

  setTargetType(type: 'class' | 'batch'): void {
    if (this.targetType === type) return;
    this.targetType = type;

    if (type === 'class') {
      if (!this.selectedClassId && this.schoolOnlyClasses.length > 0) {
        this.selectedClassId = this.schoolOnlyClasses[0].id;
      }
    } else {
      if (!this.selectedBatchId) {
        if (this.coachingScope === 'combined' && this.combinedBatches.length > 0) {
          this.selectedBatchId = this.combinedBatches[0].id;
        } else if (this.filteredSingleBatches.length > 0) {
          this.selectedBatchId = this.filteredSingleBatches[0].id;
        } else if (this.batches.length > 0) {
          this.selectedBatchId = this.batches[0].id;
        }
      }
    }

    this.loadStructureForSelection();
  }

  hasActiveSelection(): boolean {
    return (this.targetType === 'class' && !!this.selectedClassId) ||
           (this.targetType === 'batch' && !!this.selectedBatchId);
  }

  loadStructureForSelection(): void {
    const classId = this.targetType === 'class' ? this.selectedClassId : undefined;
    const batchId = this.targetType === 'batch' ? this.selectedBatchId : undefined;
    if (!classId && !batchId) return;

    this.loadingMatrix = true;
    this.feesService.getClassFeeStructures(classId, batchId).subscribe({
      next: (structures) => {
        this.loadingMatrix = false;
        const structMap = new Map<string, ClassFeeStructureItem>();
        structures.forEach(s => structMap.set(s.feeHeadId, s));

        // Filter fee heads relevant to the selected mode (School Class vs Coaching Batch) and active modules
        const relevantHeads = this.feeHeads.filter(head => {
          const scope = head.applicableTo || 'Both';
          if (!this.hasSchoolModule && scope === 'School') return false;
          if (!this.hasCoachingModule && scope === 'Coaching') return false;
          if (!this.hasHostelModule && (head.category === 'Residential' || head.code === 'HOSTEL' || head.code === 'MESS')) return false;
          if (!this.hasTransportModule && (head.category === 'Transport' || head.code === 'TRANS')) return false;
          if (!this.hasLibraryModule && head.code === 'LIB') return false;

          if (this.targetType === 'class') {
            return scope === 'School' || scope === 'Both';
          } else {
            return scope === 'Coaching' || scope === 'Both';
          }
        });

        // Build a row for relevant fee heads
        this.matrixRows = relevantHeads.map(head => {
          const existing = structMap.get(head.id);
          let defaultAmt = 0;
          let defaultActive = false;

          if (existing) {
            defaultAmt = existing.isActive ? existing.amount : 0;
            defaultActive = existing.isActive;
          } else {
            // Sensible defaults
            if (head.code === 'COACH') {
              if (this.targetType === 'batch') {
                const currentBatch = this.batches.find(b => b.id === this.selectedBatchId);
                defaultAmt = currentBatch?.standardMonthlyFee || 2000;
                defaultActive = true;
              } else {
                defaultAmt = 0;
                defaultActive = false;
              }
            } else if (head.code === 'TUI') {
              defaultAmt = 1500;
              defaultActive = this.targetType === 'class';
            } else if (head.code === 'COMP') {
              defaultAmt = 200;
              defaultActive = this.targetType === 'class';
            }
          }

          let appMonth: number | null = null;
          if (existing && existing.applicableMonth !== undefined) {
            appMonth = existing.applicableMonth;
          } else if (head.frequency === 'Annual' || head.frequency === 'OneTime') {
            appMonth = 4; // April default
          }

          return {
            id: existing?.id,
            feeHeadId: head.id,
            feeHeadName: head.name,
            feeHeadCode: head.code,
            category: head.category,
            frequency: head.frequency,
            amount: defaultAmt,
            applicableMonth: appMonth,
            isActive: defaultActive,
            applicableTo: head.applicableTo || 'Both'
          };
        });

        this.matrixCategories = Array.from(new Set(this.matrixRows.map(r => r.category).filter(Boolean))).sort();
        this.calculateTotals();
        this.applyMatrixFiltersAndSort();
      },
      error: (err) => {
        this.loadingMatrix = false;
        console.error('Failed to load structure', err);
      }
    });
  }

  onRowActiveChange(row: any): void {
    if (!row.isActive) {
      row.amount = 0;
    }
    this.calculateTotals();
    this.applyMatrixFiltersAndSort();
  }

  onAmountChange(row: any): void {
    const amt = Number(row.amount) || 0;
    if (amt > 0 && !row.isActive) {
      row.isActive = true;
    }
    this.calculateTotals();
  }

  getMonthRows(month: number | null): (typeof this.matrixRows)[number][] {
    return this.filteredMatrixRows.filter(row =>
      row.frequency === 'Monthly'
        ? month === null
        : row.applicableMonth === month
    );
  }

  getMonthActiveCount(month: number | null): number {
    return this.getMonthRows(month).filter(row => row.isActive).length;
  }

  getMonthTotal(month: number | null): number {
    return this.getMonthRows(month)
      .filter(row => row.isActive)
      .reduce((total, row) => total + (Number(row.amount) || 0), 0);
  }

  setMatrixRowActive(row: (typeof this.matrixRows)[number], isActive: boolean): void {
    row.isActive = isActive;
    this.onRowActiveChange(row);
  }

  removeMatrixRow(row: (typeof this.matrixRows)[number]): void {
    this.confirmDialog.danger(
      'Remove Fee Head',
      `Remove '${row.feeHeadName}' from ${this.selectedTargetName}? This only deactivates it for this fee structure; the fee head remains in the master list.`,
      'Remove'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.setMatrixRowActive(row, false);
      }
    });
  }

  calculateTotals(): void {
    let monthly = 0;
    let annual = 0;
    let activeCount = 0;

    for (const r of this.matrixRows) {
      if (!r.isActive) continue;
      activeCount++;
      const amt = Number(r.amount) || 0;
      if (r.frequency === 'Monthly') {
        monthly += amt;
      } else {
        annual += amt;
      }
    }

    this.activeMatrixRowsCount = activeCount;
    this.totalMonthlyAmount = monthly;
    this.totalAnnualExtras = annual;

    if (this.targetType === 'class' && this.selectedClassId) {
      this.classActiveHeadsCount.set(this.selectedClassId, activeCount);
    } else if (this.targetType === 'batch' && this.selectedBatchId) {
      this.batchActiveHeadsCount.set(this.selectedBatchId, activeCount);
    }
  }

  onSaveHead(): void {
    if (this.headForm.invalid) return;
    this.savingHead = true;

    this.feesService.saveFeeHead(this.headForm.value).subscribe({
      next: () => {
        this.savingHead = false;
        this.resetHeadForm();
        this.loadFeeHeads();
        this.confirmDialog.alert('Fee Head Saved', 'Fee Head created/updated successfully.', 'success');
      },
      error: (err) => {
        this.savingHead = false;
        this.confirmDialog.alert('Save Failed', err?.error?.message || err?.error || 'Failed to save fee head', 'danger');
      }
    });
  }

  onDeactivateHead(head: FeeHead): void {
    this.confirmDialog.danger(
      'Deactivate Fee Head',
      `Are you sure you want to deactivate '${head.name}'?`,
      'Deactivate'
    ).subscribe((confirmed) => {
      if (confirmed) {
        this.feesService.deleteFeeHead(head.id).subscribe({
          next: () => {
            this.confirmDialog.alert('Deactivated', `'${head.name}' deactivated successfully.`, 'success');
            this.loadFeeHeads();
          },
          error: (err) => this.confirmDialog.alert('Deactivate Failed', err?.error?.message || err?.error || 'Failed to deactivate fee head', 'danger')
        });
      }
    });
  }

  seedStandardHeads(): void {
    this.seedingPresets = true;
    this.feesService.getFeeHeads(true).subscribe({
      next: (heads) => {
        this.feeHeads = heads;
        this.seedingPresets = false;
        this.confirmDialog.alert('Fee Catalog Synced', `Successfully loaded ${heads.length} fee heads from the database.`, 'success');
        if (this.hasActiveSelection()) {
          this.loadStructureForSelection();
        this.loadAllFeeStructuresCounts();
        }
      },
      error: (err) => {
        this.seedingPresets = false;
        this.confirmDialog.alert('Sync Failed', err?.error?.message || 'Could not refresh fee heads from server', 'danger');
      }
    });
  }

  onSaveMatrix(): void {
    const classId = this.targetType === 'class' ? this.selectedClassId : undefined;
    const batchId = this.targetType === 'batch' ? this.selectedBatchId : undefined;
    if (!classId && !batchId) return;

    this.savingMatrix = true;

    const payload: SaveClassFeeStructureBatch = {
      classId: classId,
      batchId: batchId,
      items: this.matrixRows.map(r => ({
        id: r.id,
        classId: classId,
        batchId: batchId,
        feeHeadId: r.feeHeadId,
        amount: r.isActive ? (Number(r.amount) || 0) : 0,
        applicableMonth: r.applicableMonth,
        isActive: !!r.isActive
      }))
    };

    this.feesService.saveClassFeeStructures(payload).subscribe({
      next: () => {
        this.savingMatrix = false;
        const targetLabel = this.targetType === 'class' ? 'School Class' : 'Coaching Batch';
        this.confirmDialog.alert(
          'Fee Structure Saved',
          `${targetLabel} fee structure saved successfully!`,
          'success'
        );
        this.loadStructureForSelection();
        this.loadAllFeeStructuresCounts();
      },
      error: (err) => {
        this.savingMatrix = false;
        this.confirmDialog.alert(
          'Save Failed',
          err?.error?.message || err?.error || 'Failed to save fee structure',
          'danger'
        );
      }
    });
  }

  onClose(): void {
    this.dialogRef.close();
  }
}
