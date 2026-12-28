import { Component, Inject, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FeesService, StudentLedger, StudentLedgerInvoiceItem, StudentLedgerPaymentItem, FeePaymentReceipt, LedgerStudentSearchItem } from '../../core/services/fees.service';
import { SchoolService, SchoolClassDto } from '../../core/services/school.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { FeeCollectionDialogComponent } from './fee-collection-dialog.component';
import { FeeReceiptDialogComponent } from './fee-receipt-dialog.component';
import { FeeDueReceiptDialogComponent } from './fee-due-receipt-dialog.component';
import { printStudentLedgerStatement } from './student-ledger-print.util';

import { ReactiveFormsModule, FormBuilder, FormControl, FormGroup } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule, provideNativeDateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { Subscription, from } from 'rxjs';
import { debounceTime, distinctUntilChanged, concatMap, toArray } from 'rxjs/operators';

export type LedgerInvoiceRow = StudentLedgerInvoiceItem & {
  advanceAdjustedAmount?: number;
  advanceAdjustedFromReceipt?: string | null;
};

export type LedgerPaymentRow = StudentLedgerPaymentItem & {
  advanceDepositAmount?: number;
  isAdvanceAdjustment?: boolean;
};

export type ExtendedStudentLedger = Omit<StudentLedger, 'invoices' | 'payments' | 'reversedPayments'> & {
  advanceBalance?: number;
  invoices: LedgerInvoiceRow[];
  payments: LedgerPaymentRow[];
  reversedPayments?: LedgerPaymentRow[];
};

@Component({
  selector: 'app-student-ledger-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatTabsModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatChipsModule,
    MatTooltipModule,
    MatSlideToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatCheckboxModule
  ],
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'en-IN' }
  ],
  template: `
    <div class="ledger-dialog-container">
      <div class="dialog-header">
        <div class="header-icon-wrap">
          <mat-icon>menu_book</mat-icon>
        </div>
        <div class="header-titles">
          <h2 mat-dialog-title class="main-title">Student Financial Passbook &amp; Ledger</h2>
          <p class="subtitle">Complete month-wise fee statement, arrears, sibling summary, and receipts audit trail.</p>
        </div>
        <button (click)="onClose()" class="close-btn" aria-label="Close dialog" mat-icon-button>
          <mat-icon>close</mat-icon>
        </button>
      </div>

      @if (loading || searchLoading) {
        <mat-progress-bar mode="indeterminate" color="primary" class="ledger-top-loader"></mat-progress-bar>
      }

      @if (ledger) {
        <div class="ledger-body">
          <!-- Advance Class, Name, Parent, Mobile & Sibling Student Switcher (Staff/Admin Only) -->
          @if (!isStudentOrParent) {
            <div class="advance-search-deck" [formGroup]="searchForm">
              <div class="search-deck-controls">
                <mat-form-field appearance="outline" class="adv-class-field" subscriptSizing="dynamic">
                  <mat-label>Class</mat-label>
                  <mat-select formControlName="classId">
                    <mat-option [value]="''">All Classes</mat-option>
                    @for (cls of classesList; track cls.id) {
                      <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>

                @if (authService.hasCoachingModule() && filteredCoachingBatches.length > 0) {
                  <mat-form-field appearance="outline" class="adv-batch-field" subscriptSizing="dynamic">
                    <mat-label>Coaching Batch</mat-label>
                    <mat-select formControlName="batchId">
                      <mat-option [value]="''">All Batches</mat-option>
                      @for (b of filteredCoachingBatches; track b.id) {
                        <mat-option [value]="b.id">{{ b.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                }

                <mat-form-field appearance="outline" class="adv-search-input" subscriptSizing="dynamic">
                  <mat-label>Quick Switch: Name, Parent, Mobile, Roll</mat-label>
                  <input matInput formControlName="searchTerm"
                         (focus)="onSearchFocus()"
                         placeholder="Type student, parent, mobile or roll..." />
                  <mat-icon matPrefix color="primary">person_search</mat-icon>
                  @if (searchForm.get('searchTerm')?.value) {
                    <button type="button" mat-icon-button matSuffix (click)="clearTextSearch()" aria-label="Clear">
                      <mat-icon>close</mat-icon>
                    </button>
                  }
                </mat-form-field>

                <div class="adv-sibling-toggle" matTooltip="Automatically display brothers &amp; sisters together in search results">
                  <mat-slide-toggle formControlName="includeSiblings" color="primary">
                    <span class="sib-toggle-label">Siblings</span>
                  </mat-slide-toggle>
                </div>

                @if (hasActiveSearchFilter) {
                  <button type="button" mat-stroked-button class="adv-reset-btn" (click)="resetAdvanceSearch()">
                    <mat-icon>restart_alt</mat-icon>
                    <span>Clear</span>
                  </button>
                }
              </div>

              <!-- Search Results Drawer -->
              @if (showSearchResults) {
                <div class="adv-results-drawer">
                  <div class="drawer-header-bar">
                    <div class="drawer-title">
                      <mat-icon>diversity_3</mat-icon>
                      <span>Matching Students &amp; Family Members ({{ searchResults.length }})</span>
                    </div>
                    <button type="button" mat-icon-button class="drawer-close-btn" (click)="showSearchResults = false" aria-label="Hide results">
                      <mat-icon>expand_less</mat-icon>
                    </button>
                  </div>

                  @if (searchResults.length === 0 && !searchLoading) {
                    <div class="drawer-empty">
                      No active students found matching your Class / Name / Parent / Mobile criteria.
                    </div>
                  } @else {
                    <div class="drawer-results-grid">
                      @for (st of searchResults; track st.studentId) {
                        <button type="button"
                                class="result-student-card"
                                [class.active-student]="st.studentId === activeStudentId"
                                [class.sibling-matched]="st.matchedViaSibling"
                                (click)="switchStudentLedger(st.studentId)">
                          <div class="rsc-top">
                            <div class="rsc-name-wrap">
                              <strong class="rsc-name">{{ st.studentName }}</strong>
                              @if (st.studentId === activeStudentId) {
                                <span class="rsc-badge current">Viewing</span>
                              }
                              @if (st.matchedViaSibling) {
                                <span class="rsc-badge sibling-tag">👨‍👧‍👦 Sibling Match</span>
                              } @else if (st.hasSiblings) {
                                <span class="rsc-badge family-tag">👨‍👧‍👦 +{{ st.siblingsInfo.length }} Sibling{{ st.siblingsInfo.length > 1 ? 's' : '' }}</span>
                              }
                            </div>
                            <span class="rsc-due-pill" [class.has-due]="st.totalDue > 0" [class.clear-due]="st.totalDue <= 0">
                              {{ st.totalDue > 0 ? ('Due ₹' + (st.totalDue | number:'1.0-0')) : 'Paid ✓' }}
                            </span>
                          </div>
                          <div class="rsc-meta">
                            <span>
                              @if (st.className) {
                                🏫 {{ st.className }}{{ st.sectionName ? ' (' + st.sectionName + ')' : '' }}
                              } @else if (st.batchName) {
                                🎯 {{ st.batchName }}
                              }
                            </span>
                            @if (st.rollNumber) {
                              <span>• Roll: <strong>{{ st.rollNumber }}</strong></span>
                            }
                            @if (st.hasSiblings && st.familyTotalDue > 0) {
                              <span class="rsc-family-due">• Family Due: <strong>₹{{ st.familyTotalDue | number:'1.0-0' }}</strong></span>
                            }
                          </div>
                          <div class="rsc-parent">
                            <span>👤 {{ st.parentName || 'Parent' }}{{ st.motherName ? ' / ' + st.motherName : '' }}</span>
                            <span>📞 {{ st.parentWhatsAppPhone }}</span>
                          </div>
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Student Info & Outstanding KPI Card -->
          <div class="ledger-kpi-card mat-elevation-z1">
            <div class="student-profile">
              <div class="profile-avatar">
                <mat-icon>person</mat-icon>
              </div>
              <div class="profile-info">
                <h3 class="st-name">
                  <span>{{ ledger.studentName }}</span>
                  @if (ledger.className) {
                    <span class="st-class-badge">{{ ledger.className }}{{ ledger.sectionName ? ' (' + ledger.sectionName + ')' : '' }}</span>
                  }
                </h3>
                <div class="st-meta-row">
                  <span class="st-roll">Roll: <strong>{{ ledger.rollNumber }}</strong></span>
                  @if (showBatchMeta) {
                    <span class="st-sep">|</span>
                    <span class="st-batch">Batch: <strong>{{ ledger.batchName }}</strong></span>
                  }
                  @if (effectiveBranchName) {
                    <span class="st-sep">|</span>
                    <span class="st-branch">🏛️ Branch: <strong>{{ effectiveBranchName }}</strong></span>
                  }
                </div>
                <span class="st-parent">Parent: {{ ledger.parentName }} (WA: {{ ledger.parentWhatsAppPhone }})</span>
                @if (ledger.siblingsInfo && ledger.siblingsInfo.length > 0) {
                  <div class="sibling-switch-strip">
                    <span class="sib-strip-label">
                      👨‍👧‍👦 Family ({{ ledger.siblingsInfo.length }} Sibling{{ ledger.siblingsInfo.length > 1 ? 's' : '' }} • Total Due ₹{{ (ledger.familyTotalDue ?? ledger.totalOutstandingDue) | number:'1.0-0' }}):
                    </span>
                    @for (sib of ledger.siblingsInfo; track sib.studentId) {
                      <button type="button" class="sib-switch-chip"
                              matTooltip="Click to open sibling's ledger"
                              (click)="switchStudentLedger(sib.studentId)">
                        <strong>{{ sib.studentName }}</strong>
                        @if (sib.className) {
                          <span>({{ sib.className }})</span>
                        }
                        <span class="sib-chip-due" [class.zero]="sib.balanceDue <= 0">
                          {{ sib.balanceDue > 0 ? ('₹' + (sib.balanceDue | number:'1.0-0')) : '₹0' }}
                        </span>
                        <mat-icon>open_in_new</mat-icon>
                      </button>
                    }
                  </div>
                }
              </div>
            </div>
            <div class="kpi-metrics">
              <div class="metric-box">
                <span class="m-label">
                  <span class="d-only">Total Charged:</span>
                  <span class="m-only">Total Fee</span>
                </span>
                <strong class="m-value charged">₹{{ ledger.totalFeesCharged | number:'1.2-2' }}</strong>
              </div>
              <div class="metric-box">
                <span class="m-label">
                  <span class="d-only">Total Fees Paid:</span>
                  <span class="m-only">Fee Paid</span>
                </span>
                <strong class="m-value paid">₹{{ ledger.totalFeesPaid | number:'1.2-2' }}</strong>
              </div>
              <div class="metric-box due-highlight" [class.cleared-box]="ledger.totalOutstandingDue <= 0">
                <span class="m-label">
                  <span class="d-only">Net Outstanding Due:</span>
                  <span class="m-only">Net Due</span>
                </span>
                <strong class="m-value due" [class.cleared-val]="ledger.totalOutstandingDue <= 0">
                  ₹{{ ledger.totalOutstandingDue | number:'1.2-2' }}
                </strong>
              </div>
              @if (ledger.advanceBalance && ledger.advanceBalance > 0) {
                <div class="metric-box">
                  <span class="m-label">
                    <span class="d-only">Advance Credit:</span>
                    <span class="m-only">Advance</span>
                  </span>
                  <strong class="m-value paid">₹{{ ledger.advanceBalance | number:'1.2-2' }}</strong>
                </div>
              }
              @if (ledger.pendingLibraryFine && ledger.pendingLibraryFine > 0) {
                <div class="metric-box lib-due-box">
                  <span class="m-label">
                    <span class="d-only">Library Fine Due:</span>
                    <span class="m-only">Lib Fine</span>
                  </span>
                  <strong class="m-value lib-fine">₹{{ ledger.pendingLibraryFine | number:'1.2-2' }}</strong>
                </div>
              }
            </div>
          </div>
          <!-- In-Passbook Filter Strip + Ledger Tabs -->
          <div class="in-ledger-filter-row" [formGroup]="inLedgerFilterForm">
            <div class="status-pills-wrap">
              @for (opt of ledgerStatusOptions; track opt.value) {
                <button type="button"
                        class="status-filter-pill"
                        [class.active]="inLedgerFilterForm.get('status')?.value === opt.value"
                        (click)="inLedgerFilterForm.get('status')?.setValue(opt.value)">
                  {{ opt.label }}
                </button>
              }
              <span class="pill-sep"></span>
              <button type="button"
                      class="status-filter-pill cutoff-pill"
                      [class.active]="isTillCurrentCutoffActive"
                      (click)="setPassbookCutoff('tillCurrent')"
                      [matTooltip]="'Show passbook entries due up to ' + currentIstMonthLabel">
                Due Till {{ ledger?.effectiveCutoffLabel || currentIstMonthLabel }}
              </button>
              <button type="button"
                      class="status-filter-pill future-pill"
                      [class.active]="isAllPeriodActive"
                      (click)="setPassbookCutoff('all')"
                      matTooltip="Show all entries including upcoming Auto-Pilot bills">
                All / Upcoming
                @if ((ledger?.hiddenFutureInvoiceCount || 0) > 0) {
                  <span class="fut-cnt">+{{ ledger?.hiddenFutureInvoiceCount }}</span>
                }
              </button>
              @if ((ledger?.hiddenFutureInvoiceCount || 0) > 0 && isTillCurrentCutoffActive) {
                <button type="button"
                        class="status-filter-pill future-hint-pill"
                        (click)="setPassbookCutoff('all')"
                        matTooltip="Click to include upcoming Auto-Pilot bill(s)">
                  {{ ledger?.hiddenFutureInvoiceCount }} Future (₹{{ ledger?.hiddenFutureDueAmount | number:'1.0-0' }}) Hidden · Show All
                </button>
              }
            </div>
            <div class="passbook-right-filters">
              <mat-form-field appearance="outline" class="passbook-date-field" subscriptSizing="dynamic">
                <mat-label>Due From</mat-label>
                <input matInput [matDatepicker]="pbFromPicker" formControlName="dueFromDate" placeholder="DD/MM/YYYY" (click)="pbFromPicker.open()" (dateChange)="onPassbookDateRangeChange()" />
                <mat-datepicker-toggle matIconSuffix [for]="pbFromPicker"></mat-datepicker-toggle>
                <mat-datepicker #pbFromPicker></mat-datepicker>
              </mat-form-field>
              <mat-form-field appearance="outline" class="passbook-date-field" subscriptSizing="dynamic">
                <mat-label>Due To</mat-label>
                <input matInput [matDatepicker]="pbToPicker" formControlName="dueToDate" placeholder="DD/MM/YYYY" (click)="pbToPicker.open()" (dateChange)="onPassbookDateRangeChange()" />
                <mat-datepicker-toggle matIconSuffix [for]="pbToPicker"></mat-datepicker-toggle>
                <mat-datepicker #pbToPicker></mat-datepicker>
              </mat-form-field>
              <mat-form-field appearance="outline" class="in-ledger-search" subscriptSizing="dynamic">
                <mat-label>Filter inside passbook</mat-label>
                <input matInput formControlName="keyword" placeholder="Month, Invoice #, Receipt #, Fee head..." />
                <mat-icon matPrefix>filter_list</mat-icon>
                @if (inLedgerFilterForm.get('keyword')?.value) {
                  <button type="button" mat-icon-button matSuffix (click)="inLedgerFilterForm.get('keyword')?.setValue('')" aria-label="Clear filter">
                    <mat-icon>close</mat-icon>
                  </button>
                }
              </mat-form-field>
            </div>
          </div>

          <!-- Ledger Tabs (Invoices, Receipts, Reversals) -->
          <mat-tab-group class="ledger-tabs" animationDuration="0ms">
            <!-- Tab 1: Month-Wise Invoices & Arrears -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-label-icon">receipt</mat-icon>
                <span class="tab-label-desktop">Month-Wise Invoices & Arrears ({{ filteredInvoices.length }})</span>
                <span class="tab-label-mobile">Invoices ({{ filteredInvoices.length }})</span>
              </ng-template>
              <div class="tab-content">
                <div class="mobile-swipe-hint">
                  <mat-icon>swipe_left</mat-icon>
                  <span>Swipe horizontally to view full table details</span>
                </div>
                <div class="table-responsive">
                  <table class="ledger-table">
                    <thead>
                      <tr>
                        <th class="nowrap-col text-left">Invoice No</th>
                        <th class="text-left">Month / Billing Period</th>
                        <th class="nowrap-col text-left">Due Date</th>
                        <th class="text-right nowrap-col">Total Fee (₹)</th>
                        <th class="text-right nowrap-col">Paid (₹)</th>
                        <th class="text-right nowrap-col">Balance Due (₹)</th>
                        <th class="text-center nowrap-col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (inv of filteredInvoices; track inv) {
                        <tr [class.cancelled-row]="inv.status === 'Cancelled'">
                          <td class="nowrap-col"><strong>{{ inv.invoiceNumber }}</strong></td>
                          <td>
                            <div class="billing-period-pill">
                              <mat-icon class="cal-mini-icon">calendar_month</mat-icon>
                              <span class="period-title-text">{{ inv.title }}</span>
                              @if (getShortMonthsSummary(inv); as shortSummary) {
                                <span class="period-months-detail">({{ shortSummary }})</span>
                              }
                            </div>
                            @if (inv.items && inv.items.length > 0) {
                              <div class="mini-heads-row">
                                @for (it of getSortedInvoiceItems(inv.items); track it) {
                                  <span class="mini-head-chip" [class.tuition-head-chip]="isTuitionHead(it.headName)">
                                    <span class="chip-head-name">{{ cleanHeadName(it.headName) }}:</span>
                                    <strong class="chip-head-amt">₹{{ it.amount | number:'1.0-0' }}</strong>
                                    @if (getHeadMonthNote(it, inv); as note) {
                                      <span class="chip-month-tag">({{ note }})</span>
                                    }
                                  </span>
                                }
                              </div>
                            }
                            @if (inv.status === 'Cancelled') {
                              <span class="cancelled-label" [matTooltip]="'Cancelled' + (inv.cancelledAt ? ' on ' + (inv.cancelledAt | date:'mediumDate') : '') + (inv.cancellationReason ? ' | Reason: ' + inv.cancellationReason : '')">VOID</span>
                            }
                            @if (inv.advanceAdjustedAmount && inv.advanceAdjustedAmount > 0) {
                              <span class="settled-waiver-label" [matTooltip]="'Advance Paid FIFO Adjusted' + (inv.advanceAdjustedFromReceipt ? ' from Receipt #' + inv.advanceAdjustedFromReceipt : '')">
                                ✓ ADVANCE PAID ADJUSTED: ₹{{ inv.advanceAdjustedAmount | number:'1.2-2' }}
                              </span>
                            }
                            @if (inv.cancellationReason && inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                              <span class="settled-waiver-label" [matTooltip]="inv.cancellationReason">WAIVED &amp; SETTLED</span>
                            }
                          </td>
                          <td class="nowrap-col">{{ inv.dueDate | date:'mediumDate' }}</td>
                          <td class="text-right amount-col nowrap-col">{{ inv.status === 'Cancelled' ? '—' : ('₹' + (inv.totalAmount | number:'1.2-2')) }}</td>
                          <td class="text-right text-success amount-col nowrap-col">{{ inv.status === 'Cancelled' ? '—' : ('₹' + (inv.paidAmount | number:'1.2-2')) }}</td>
                          <td class="text-right text-danger amount-col nowrap-col">
                            <strong>{{ inv.status === 'Cancelled' ? '—' : ('₹' + (inv.dueAmount | number:'1.2-2')) }}</strong>
                          </td>
                          <td class="text-center nowrap-col">
                            @if (inv.cancellationReason && inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                              <span class="status-badge settled" [matTooltip]="inv.cancellationReason">
                                Settled (Waived)
                              </span>
                            }
                            @if (!inv.cancellationReason || !inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                              <span class="status-badge" [ngClass]="inv.status.toLowerCase()" [matTooltip]="inv.status === 'Cancelled' ? ('Cancelled' + (inv.cancelledAt ? ' on ' + (inv.cancelledAt | date:'mediumDate') : '') + (inv.cancellationReason ? ' | Reason: ' + inv.cancellationReason : '')) : ''">
                                {{ inv.status }}
                              </span>
                            }
                          </td>
                        </tr>
                      }
                      @if (filteredInvoices.length === 0) {
                        <tr>
                          <td colspan="7" class="text-center empty-cell">No matching fee invoices found.</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div class="tab-bottom-spacer"></div>
              </div>
            </mat-tab>
            <!-- Tab 2: Payment Receipts History -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-label-icon">history_edu</mat-icon>
                <span class="tab-label-desktop">Payment Receipts History ({{ filteredPayments.length }})</span>
                <span class="tab-label-mobile">Receipts ({{ filteredPayments.length }})</span>
              </ng-template>
              <div class="tab-content">
                <!-- DEDICATED REVERSAL WORKFLOW CARD OUTSIDE HORIZONTAL SCROLL -->
                @if (reversingPayment) {
                  <div class="reverse-confirm-box" #reversalBoxRef>
                    <div class="rev-header-bar">
                      <div class="rev-title-group">
                        <mat-icon class="rev-warn-icon">warning_amber</mat-icon>
                        <div class="rev-confirm-title">
                          <strong>Reverse Payment Receipt: {{ reversingPayment.receiptNumber }} (₹{{ reversingPayment.amountPaid | number:'1.2-2' }})</strong>
                          <span>{{ reversalLang === 'HI' ? 'रिवर्स करने का प्रकार और विवरण चुनें' : 'Choose reversal action and audit details' }}</span>
                        </div>
                      </div>
                      <div class="lang-toggle-pill" (click)="toggleLanguage()" [matTooltip]="reversalLang === 'EN' ? 'हिंदी में देखने के लिए क्लिक करें' : 'Switch to English'">
                        <mat-icon class="lang-icon">translate</mat-icon>
                        <span [class.active]="reversalLang === 'EN'">EN</span>
                        <span class="sep">/</span>
                        <span [class.active]="reversalLang === 'HI'">HI</span>
                      </div>
                    </div>
                    <!-- Options Selector Cards -->
                    <div class="rev-options-grid">
                      <div
                        class="rev-option-card"
                        [class.selected]="reversalTypeControl.value === 'ClericalCorrection'"
                        (click)="setReversalType('ClericalCorrection')"
                        >
                        <div class="card-radio">
                          <mat-icon>{{ reversalTypeControl.value === 'ClericalCorrection' ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>
                        </div>
                        <div class="card-body">
                          <div class="card-title">{{ reversalLang === 'HI' ? '1. गलत प्रविष्टि सुधार (Clerical Typo / Void)' : '1. Clerical Error / Void Entry' }}</div>
                          <div class="card-desc">{{ reversalLang === 'HI' ? 'पैसे किसी को वापस नहीं दिए गए। केवल गलत एंट्री हटाई जा रही है और छात्र का इनवॉइस बकाया बहाल किया जाएगा।' : 'No money returned to anyone. Just removing wrongful clerk entry and restoring student invoice due balance.' }}</div>
                        </div>
                      </div>
                      <div
                        class="rev-option-card"
                        [class.selected]="reversalTypeControl.value === 'RefundToParent'"
                        (click)="setReversalType('RefundToParent')"
                        >
                        <div class="card-radio">
                          <mat-icon>{{ reversalTypeControl.value === 'RefundToParent' ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>
                        </div>
                        <div class="card-body">
                          <div class="card-title">{{ reversalLang === 'HI' ? '2. अभिभावक को नकद/बैंक रिफंड (Refund to Parent)' : '2. Actual Fee Refund to Parent' }}</div>
                          <div class="card-desc">{{ reversalLang === 'HI' ? ('₹' + (reversingPayment.amountPaid | number:'1.2-2') + ' अभिभावक को वापस लौटाए गए। Day Book में भुगतान वापसी (Outflow) दर्ज होगी।') : ('₹' + (reversingPayment.amountPaid | number:'1.2-2') + ' returned to parent. An Outflow refund voucher will be recorded in Day Book.') }}</div>
                        </div>
                      </div>
                    </div>
                    <!-- Refund Fields (shown only when RefundToParent selected) -->
                    @if (reversalTypeControl.value === 'RefundToParent') {
                      <div class="rev-fields-row">
                        <mat-form-field appearance="outline" class="density-compact rev-field">
                          <mat-label>{{ reversalLang === 'HI' ? 'रिफंड पेमेंट मोड' : 'Refund Payment Mode' }}</mat-label>
                          <mat-select [formControl]="reversalRefundModeControl">
                            <mat-option value="Cash">{{ reversalLang === 'HI' ? 'Cash (नकद गल्ले से)' : 'Cash (Counter Drawer)' }}</mat-option>
                            <mat-option value="BankTransfer">{{ reversalLang === 'HI' ? 'Bank Transfer / NEFT' : 'Bank Transfer / NEFT' }}</mat-option>
                            <mat-option value="UPI">{{ reversalLang === 'HI' ? 'UPI / Online' : 'UPI (Google Pay / PhonePe)' }}</mat-option>
                          </mat-select>
                        </mat-form-field>
                        <mat-form-field appearance="outline" class="density-compact rev-field">
                          <mat-label>{{ reversalLang === 'HI' ? 'रिफंड प्राप्तकर्ता (अभिभावक/छात्र)' : 'Refunded To (Parent / Student Name)' }}</mat-label>
                          <input matInput [formControl]="reversalRecipientControl" [placeholder]="reversalLang === 'HI' ? 'अभिभावक या छात्र का नाम' : 'Parent or Student Name'" />
                        </mat-form-field>
                      </div>
                    }
                    <!-- Sibling / Split Receipt Notice (When FIFO or Family receipt spans multiple invoices) -->
                    @if (sameReceiptSiblings.length > 1) {
                      <div class="split-rcpt-banner">
                        <mat-checkbox [formControl]="reverseFullReceiptControl" color="warn">
                          <strong>
                            {{ reversalLang === 'HI'
                              ? ('इस रसीद (' + reversingPayment.receiptNumber + ') की सभी ' + sameReceiptSiblings.length + ' प्रविष्टियाँ एक साथ रिवर्स करें (कुल ₹' + (sameReceiptTotal | number:'1.2-2') + ')')
                              : ('Reverse ENTIRE receipt ' + reversingPayment.receiptNumber + ' across all ' + sameReceiptSiblings.length + ' invoices (Total ₹' + (sameReceiptTotal | number:'1.2-2') + ')') }}
                          </strong>
                        </mat-checkbox>
                        <div class="split-rcpt-sub">
                          {{ reversalLang === 'HI'
                            ? 'नोट: अगर यह भुगतान FIFO/Advance में कई महीनों पर बँटा है, तो पूरा अमाउंट एक क्लिक में सुरक्षित रूप से रिवर्स हो जाएगा।'
                            : 'This single receipt spans multiple invoice rows. Keeping this checked safely reverses the full collected amount + advance credit together.' }}
                        </div>
                      </div>
                    }
                    <!-- Reason Field -->
                    <div class="rev-reason-row">
                      <mat-form-field appearance="outline" class="density-compact reason-field">
                        <mat-label>{{ reversalLang === 'HI' ? 'रिवर्स करने का कारण / रिमार्क्स' : 'Reversal Reason / Remarks' }}</mat-label>
                        <input matInput [formControl]="reversalReasonControl" [placeholder]="reversalLang === 'HI' ? 'जैसे: गलत छात्र पर एंट्री हो गई थी / छात्र ने नाम वापस लिया' : 'e.g. Wrong student selected / Admission withdrawn by parent'" />
                      </mat-form-field>
                    </div>
                    <div class="rev-confirm-actions">
                      <button (click)="cancelReverse()" [disabled]="reversingInProgress" class="btn-cancel-rev" matButton="filled">
                        {{ reversalLang === 'HI' ? 'रद्द करें (Cancel)' : 'Cancel' }}
                      </button>
                      <button color="warn" (click)="confirmReversePayment(reversingPayment)" [disabled]="reversingInProgress" class="btn-confirm-rev" matButton="filled">
                        <mat-icon>undo</mat-icon>
                        <span>
                          {{ reversingInProgress
                          ? (reversalLang === 'HI' ? 'प्रोसेसिंग...' : 'Processing...')
                          : (reversalTypeControl.value === 'RefundToParent'
                          ? (reversalLang === 'HI' ? 'रिफंड और रिवर्स कन्फर्म करें' : 'Confirm Refund & Reverse')
                          : (reversalLang === 'HI' ? 'रिवर्स कन्फर्म करें' : 'Confirm Void & Reverse')) }}
                        </span>
                      </button>
                    </div>
                  </div>
                }
                <div class="mobile-swipe-hint">
                  <mat-icon>swipe_left</mat-icon>
                  <span>Swipe horizontally to view full table details</span>
                </div>
                <div class="table-responsive">
                  <table class="ledger-table">
                    <thead>
                      <tr>
                        <th class="nowrap-col text-left">Receipt No</th>
                        <th class="nowrap-col text-left">Payment Date (IST)</th>
                        <th class="nowrap-col text-left">Payment Mode</th>
                        <th class="text-right nowrap-col">Amount Paid (₹)</th>
                        <th class="text-left">Remarks</th>
                        <th class="text-center nowrap-col" style="width: 70px;">Print</th>
                        <th class="text-center nowrap-col" style="width: 90px;">Reverse</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (p of filteredPayments; track p) {
                        <tr [class.reversing-row]="reversingPaymentId === p.paymentId">
                          <td class="nowrap-col">
                            <strong class="receipt-no-text">{{ p.receiptNumber }}</strong>
                            @if (p.isAdvanceAdjustment) {
                              <span class="settled-waiver-label" style="margin-left: 6px;">FIFO ADVANCE ADJUSTED</span>
                            }
                            @if (p.advanceDepositAmount && p.advanceDepositAmount > 0) {
                              <span class="adv-deposit-badge">
                                💰 Adv: +₹{{ p.advanceDepositAmount | number:'1.0-0' }}
                              </span>
                            }
                            @if (getPaymentInvoiceMonth(p.invoiceNumber, p); as invMonth) {
                              <div class="receipt-month-sub">📅 {{ invMonth }}</div>
                            }
                          </td>
                          <td class="nowrap-col date-col">
                            <div>{{ formatToIST(p.paymentDate) }}</div>
                            <div class="inv-ref-sub">Ref: {{ p.invoiceNumber || '—' }}</div>
                          </td>
                          <td class="nowrap-col">
                            <span class="mode-badge">{{ getPaymentModeName(p.mode) }}</span>
                          </td>
                          <td class="text-right text-success nowrap-col amount-text">
                            <strong>₹{{ p.amountPaid | number:'1.2-2' }}</strong>
                            @if (p.advanceDepositAmount && p.advanceDepositAmount > 0) {
                              <div class="adv-amt-sub">
                                +₹{{ p.advanceDepositAmount | number:'1.2-2' }} Advance Deposited
                              </div>
                            }
                          </td>
                          <td class="remarks-cell"><small>{{ p.transactionRef || 'N/A' }} ({{ p.remarks || '-' }})</small></td>
                          <td class="text-center nowrap-col">
                            <button color="primary" (click)="openPaymentReceipt(p)" matTooltip="Print / View Payment Receipt" mat-icon-button>
                              <mat-icon>print</mat-icon>
                            </button>
                          </td>
                          <td class="text-center nowrap-col">
                            @if (reversingPaymentId !== p.paymentId) {
                              <button
                                color="warn"
                                (click)="startReversePayment(p)"
                                matTooltip="Reverse / Undo this payment" mat-icon-button>
                                <mat-icon>undo</mat-icon>
                              </button>
                            }
                            @if (reversingPaymentId === p.paymentId) {
                              <button
                                color="warn"
                                (click)="cancelReverse()"
                                matTooltip="Cancel reversal" mat-icon-button>
                                <mat-icon>close</mat-icon>
                              </button>
                            }
                          </td>
                        </tr>
                      }
                      @if (filteredPayments.length === 0) {
                        <tr>
                          <td colspan="7" class="text-center empty-cell">No matching payment receipts found.</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div class="tab-bottom-spacer"></div>
              </div>
            </mat-tab>
            <!-- Tab 3: Reversed / Refunded Receipts History -->
            <mat-tab>
              <ng-template mat-tab-label>
                <mat-icon class="tab-label-icon text-warn">assignment_return</mat-icon>
                <span class="tab-label-desktop">Reversed & Refunded History ({{ ledger.reversedPayments?.length || 0 }})</span>
                <span class="tab-label-mobile">Reversals ({{ ledger.reversedPayments?.length || 0 }})</span>
              </ng-template>
              <div class="tab-content">
                <div class="mobile-swipe-hint">
                  <mat-icon>swipe_left</mat-icon>
                  <span>Swipe horizontally to view full table details</span>
                </div>
                <div class="table-responsive">
                  <table class="ledger-table reversed-table">
                    <thead>
                      <tr>
                        <th class="nowrap-col text-left">Receipt No</th>
                        <th class="nowrap-col text-left">Original Paid Date</th>
                        <th class="nowrap-col text-left">Invoice Ref</th>
                        <th class="text-right nowrap-col">Amount (₹)</th>
                        <th class="nowrap-col text-left">Action / Type</th>
                        <th class="nowrap-col text-left">Recipient & Mode</th>
                        <th class="nowrap-col text-left">Reversed At (IST)</th>
                        <th class="nowrap-col text-left">Reversed By</th>
                        <th class="text-left">Reason / Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (rp of ledger.reversedPayments; track rp) {
                        <tr>
                          <td class="nowrap-col">
                            <span class="strikethrough-receipt">{{ rp.receiptNumber }}</span>
                            @if (getPaymentInvoiceMonth(rp.invoiceNumber); as invMonth) {
                              <div class="receipt-month-sub">📅 {{ invMonth }}</div>
                            }
                          </td>
                          <td class="nowrap-col date-col">{{ formatToIST(rp.paymentDate) }}</td>
                          <td class="nowrap-col inv-ref-text">{{ rp.invoiceNumber || '—' }}</td>
                          <td class="text-right nowrap-col">
                            <strong class="strikethrough-amount">₹{{ rp.amountPaid | number:'1.2-2' }}</strong>
                          </td>
                          <td class="nowrap-col">
                            <span class="reversal-type-badge" [class.is-refund]="rp.reversalType === 'RefundToParent'">
                              <mat-icon class="rev-type-icon">{{ rp.reversalType === 'RefundToParent' ? 'payments' : 'cancel' }}</mat-icon>
                              <span>{{ rp.reversalType === 'RefundToParent' ? 'Refunded to Parent' : 'Clerical Void' }}</span>
                            </span>
                          </td>
                          <td class="nowrap-col">
                            <div class="recipient-cell">
                              <span class="recip-name">{{ rp.refundRecipient || '—' }}</span>
                              @if (rp.refundMode) {
                                <small class="recip-mode">({{ rp.refundMode }})</small>
                              }
                            </div>
                          </td>
                          <td class="nowrap-col date-col">{{ rp.reversedAt ? formatToIST(rp.reversedAt) : '—' }}</td>
                          <td class="nowrap-col user-col">
                            <span class="user-pill">{{ rp.reversedBy || 'Admin' }}</span>
                          </td>
                          <td class="remarks-cell">
                            <small class="reversal-reason-text">{{ rp.reversalReason || 'Reversed by admin' }}</small>
                          </td>
                        </tr>
                      }
                      @if (!ledger.reversedPayments || ledger.reversedPayments.length === 0) {
                        <tr>
                          <td colspan="9" class="text-center empty-cell">No reversed or refunded payment records found.</td>
                        </tr>
                      }
                      @if (filteredInvoices.length === 0) {
                        <tr>
                          <td colspan="7" class="text-center empty-cell">No matching fee invoices found.</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div class="tab-bottom-spacer"></div>
              </div>
            </mat-tab>
          </mat-tab-group>
        </div>
      }
    
      <div class="dialog-actions">
        @if (ledger) {
          <button color="primary" (click)="printFullLedger()" class="btn-ledger-print" matButton="filled">
            <mat-icon>print</mat-icon>
            <span class="btn-text-full">Student Ledger Print</span>
            <span class="btn-text-short">Ledger Print</span>
          </button>
        }
        @if (ledger && ledger.totalOutstandingDue > 0) {
          <button color="warn" (click)="openDueSlip()" class="btn-due-slip" matButton="filled">
            <mat-icon>receipt_long</mat-icon>
            <span class="btn-text-full">Print Due Slip (बकाया पर्ची)</span>
            <span class="btn-text-short">Due Slip</span>
          </button>
        }
        @if (ledger) {
          <button color="primary" (click)="collectFeeModal()" class="btn-collect" matButton="filled">
            <mat-icon>{{ ledger.totalOutstandingDue > 0 ? 'payments' : 'account_balance_wallet' }}</mat-icon>
            <span>{{ ledger.totalOutstandingDue > 0 ? 'Collect Fee' : 'Deposit Advance Fee' }}</span>
          </button>
        }
        <button color="primary" (click)="onClose()" class="btn-done" matButton="filled">
          Done
        </button>
      </div>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .ledger-dialog-container {
      padding: 14px 20px;
      max-width: 1240px;
      width: 100%;
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      overflow: hidden;

      @media (min-width: 1200px) {
        min-width: 1160px;
      }
      @media (max-width: 1199px) and (min-width: 768px) {
        min-width: 740px;
        padding: 14px 16px;
      }
      @media (max-width: 767px) {
        min-width: auto;
        padding: 10px 12px;
        max-height: 96vh;
        height: 96vh;
      }
    }

    .dialog-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 11px 18px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
      border-top-left-radius: 12px;
      border-top-right-radius: 12px;
      margin: -14px -20px 10px -20px;
      flex-shrink: 0;

      .header-icon-wrap {
        width: 42px;
        height: 42px;
        border-radius: 10px;
        background: #2563eb;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 6px -1px rgba(37,99,235,0.25);
        flex-shrink: 0;
        mat-icon { font-size: 22px; width: 22px; height: 22px; }
      }

      .header-titles {
        flex: 1;
        min-width: 0;
        .main-title {
          margin: 0;
          font-size: 1.2rem;
          font-weight: 700;
          color: #1e3a8a;
          line-height: 1.25;
        }
        .subtitle {
          margin: 2px 0 0 0;
          font-size: 0.78rem;
          color: #3b82f6;
        }
      }

      .close-btn {
        color: #64748b;
        &:hover { color: #1e293b; background: rgba(0,0,0,0.04); }
        flex-shrink: 0;
      }

      @media (max-width: 768px) {
        padding: 10px 12px;
        gap: 10px;
        margin: -10px -12px 10px -12px;

        .header-icon-wrap {
          width: 34px;
          height: 34px;
          border-radius: 8px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
        .header-titles {
          .main-title { font-size: 0.98rem; }
          .subtitle { display: none; }
        }
      }
    }

    .ledger-top-loader {
      margin: -14px -20px 10px -20px;
      width: calc(100% + 40px);
      height: 3px;
      flex-shrink: 0;
      @media (max-width: 768px) {
        margin: -10px -12px 8px -12px;
        width: calc(100% + 24px);
      }
    }

    .ledger-body {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      padding-right: 4px;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 #f8fafc;

      &::-webkit-scrollbar {
        width: 6px;
        display: block;
      }
      &::-webkit-scrollbar-track {
        background: #f8fafc;
        border-radius: 4px;
      }
      &::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 4px;
      }
      &::-webkit-scrollbar-thumb:hover {
        background: #94a3b8;
      }
    }

    /* Advance Student & Family Search Bar */
    .advance-search-deck {
      position: relative;
      margin-bottom: 8px;
      flex-shrink: 0;
    }

    .search-deck-controls {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding: 6px 10px;
      background: #f8fafc;
      border: 1px solid #dbeafe;
      border-radius: 10px;

      .adv-class-field {
        flex: 0 1 165px;
        min-width: 140px;
      }
      .adv-batch-field {
        flex: 0 1 165px;
        min-width: 140px;
      }
      .adv-search-input {
        flex: 1 1 250px;
        min-width: 200px;
      }
      .adv-sibling-toggle {
        display: inline-flex;
        align-items: center;
        padding: 4px 10px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 999px;
        flex-shrink: 0;
        .sib-toggle-label {
          font-size: 0.76rem;
          font-weight: 700;
          color: #1e40af;
        }
      }
      .adv-reset-btn {
        height: 36px;
        font-size: 0.78rem;
        flex-shrink: 0;
      }

      @media (max-width: 640px) {
        padding: 6px 8px;
        gap: 6px;
        .adv-class-field,
        .adv-batch-field,
        .adv-search-input {
          flex: 1 1 100%;
          min-width: 100%;
        }
      }
    }

    /* Shared vertical-centering for compact outline fields across search deck & passbook filter */
    .search-deck-controls,
    .in-ledger-filter-row .in-ledger-search,
    .in-ledger-filter-row .passbook-date-field {
      --compact-field-height: 38px;

      ::ng-deep .mat-mdc-form-field,
      &.mat-mdc-form-field {
        --mat-form-field-container-height: var(--compact-field-height);
        --mat-form-field-container-vertical-padding: 8px;
      }
      ::ng-deep .mat-mdc-text-field-wrapper {
        height: var(--compact-field-height) !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
      }
      ::ng-deep .mat-mdc-form-field-flex {
        height: var(--compact-field-height) !important;
        align-items: center !important;
      }
      ::ng-deep .mat-mdc-form-field-infix {
        min-height: var(--compact-field-height) !important;
        height: var(--compact-field-height) !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        display: flex !important;
        align-items: center !important;
      }
      ::ng-deep .mat-mdc-form-field-icon-prefix,
      ::ng-deep .mat-mdc-form-field-icon-suffix {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
      }
      ::ng-deep input.mat-mdc-input-element {
        margin: 0 !important;
        padding: 0 !important;
        line-height: 1.4 !important;
      }
      ::ng-deep .mat-mdc-select-trigger {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        height: 100% !important;
        width: 100% !important;
      }
    }

    .adv-results-drawer {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      z-index: 60;
      background: #ffffff;
      border: 1px solid #93c5fd;
      border-radius: 10px;
      box-shadow: 0 18px 35px -8px rgba(15, 23, 42, 0.22), 0 8px 16px -6px rgba(37, 99, 235, 0.14);
      padding: 10px;
      max-height: 340px;
      display: flex;
      flex-direction: column;
      gap: 8px;

      .drawer-header-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 6px;
        border-bottom: 1px solid #e2e8f0;
        .drawer-title {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: 700;
          color: #1e3a8a;
          mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
        }
        .drawer-close-btn {
          width: 28px;
          height: 28px;
          line-height: 28px;
        }
      }

      .drawer-empty {
        padding: 16px;
        text-align: center;
        font-size: 0.82rem;
        color: #64748b;
      }

      .drawer-results-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 8px;
        overflow-y: auto;
        padding-right: 2px;

        @media (max-width: 640px) {
          grid-template-columns: 1fr;
        }
      }

      .result-student-card {
        text-align: left;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 9px 11px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 4px;
        transition: all 0.15s ease;
        font-family: inherit;

        &:hover {
          background: #eff6ff;
          border-color: #60a5fa;
          transform: translateY(-1px);
        }
        &.active-student {
          background: #eff6ff;
          border-color: #2563eb;
          box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.18);
        }
        &.sibling-matched {
          background: #fefce8;
          border-color: #fde047;
        }

        .rsc-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          .rsc-name-wrap {
            display: flex;
            align-items: center;
            gap: 5px;
            flex-wrap: wrap;
            min-width: 0;
            .rsc-name {
              font-size: 0.85rem;
              color: #0f172a;
              font-weight: 700;
            }
            .rsc-badge {
              font-size: 0.66rem;
              font-weight: 700;
              padding: 1px 6px;
              border-radius: 999px;
              white-space: nowrap;
              &.current { background: #2563eb; color: #fff; }
              &.sibling-tag { background: #fef08a; color: #854d0e; border: 1px solid #facc15; }
              &.family-tag { background: #dbeafe; color: #1e40af; }
            }
          }
          .rsc-due-pill {
            font-size: 0.72rem;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 999px;
            white-space: nowrap;
            &.has-due { background: #fee2e2; color: #b91c1c; }
            &.clear-due { background: #dcfce7; color: #15803d; }
          }
        }

        .rsc-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          font-size: 0.74rem;
          color: #475569;
          .rsc-family-due { color: #b45309; }
        }

        .rsc-parent {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 0.72rem;
          color: #64748b;
        }
      }
    }

    /* Sibling Quick-Switch Chips inside Student Profile Card */
    .sibling-switch-strip {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
      .sib-strip-label {
        font-size: 0.74rem;
        font-weight: 700;
        color: #92400e;
        background: #fef3c7;
        border: 1px solid #fde68a;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .sib-switch-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid #93c5fd;
        background: #eff6ff;
        color: #1e3a8a;
        font-size: 0.73rem;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.15s ease;

        mat-icon {
          font-size: 13px;
          width: 13px;
          height: 13px;
          color: #2563eb;
        }
        .sib-chip-due {
          font-weight: 800;
          color: #dc2626;
          &.zero { color: #16a34a; }
        }
        &:hover {
          background: #dbeafe;
          border-color: #3b82f6;
        }
      }
    }

    /* In-Passbook Quick Filter Strip */
    .in-ledger-filter-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 6px;
      flex-shrink: 0;

      .status-pills-wrap {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
      }
      .status-filter-pill {
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 999px;
        padding: 4px 11px;
        font-size: 0.74rem;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
        transition: all 0.14s ease;
        &:hover { background: #f1f5f9; }
        &.active {
          background: #2563eb;
          border-color: #2563eb;
          color: #ffffff;
        }
      }
      .in-ledger-search {
        flex: 1 1 220px;
        min-width: 180px;
        --compact-field-height: 36px;
      }
      .passbook-right-filters {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        flex: 1 1 100%;
        width: 100%;
      }
      .passbook-date-field {
        flex: 0 0 176px;
        width: 176px;
        min-width: 168px;
        --compact-field-height: 36px;
      }
      .pill-sep {
        width: 1px;
        height: 16px;
        background: #cbd5e1;
        margin: 0 2px;
      }
      .cutoff-pill {
        border-color: #99f6e4 !important;
        background: #f0fdfa !important;
        color: #0f766e !important;
        &.active { background: #0d9488 !important; border-color: #0d9488 !important; color: #ffffff !important; }
      }
      .future-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border-color: #c7d2fe !important;
        background: #eef2ff !important;
        color: #3730a3 !important;
        .fut-cnt {
          background: #dbeafe;
          color: #1e40af;
          border-radius: 999px;
          padding: 0 6px;
          font-size: 0.68rem;
          font-weight: 800;
        }
        &.active {
          background: #4f46e5 !important;
          border-color: #4f46e5 !important;
          color: #ffffff !important;
          .fut-cnt { background: #ffffff; color: #3730a3; }
        }
      }
      .future-hint-pill {
        border: 1px dashed #60a5fa !important;
        background: #eff6ff !important;
        color: #1e40af !important;
      }
      @media (max-width: 640px) {
        .passbook-right-filters,
        .passbook-date-field,
        .in-ledger-search {
          flex: 1 1 100%;
          width: 100%;
          min-width: 100%;
        }
      }
    }
    .cleared-box {
      background: #f0fdf4 !important;
      border-color: #86efac !important;
    }
    .cleared-val {
      color: #059669 !important;
    }

    .ledger-kpi-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      gap: 12px;
      flex-shrink: 0;

      .student-profile {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;

        .profile-avatar {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #e0f2fe;
          color: #0284c7;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          mat-icon { font-size: 26px; width: 26px; height: 26px; }
        }
        .profile-info {
          display: flex;
          flex-direction: column;
          min-width: 0;
          .st-name {
            margin: 0;
            font-size: 1.05rem;
            font-weight: 700;
            color: #0f172a;
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
          }
          .st-class-badge {
            font-size: 0.72rem;
            font-weight: 700;
            color: #1e40af;
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            padding: 2px 8px;
            border-radius: 999px;
            line-height: 1.3;
          }
          .st-meta-row {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 0.8rem;
            color: #475569;
            flex-wrap: wrap;
            .st-sep { color: #cbd5e1; }
            .st-branch { color: #1e40af; font-weight: 500; }
          }
          .st-parent { font-size: 0.76rem; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        }
      }

      .kpi-metrics {
        display: flex;
        gap: 14px;
        flex-shrink: 0;

        .metric-box {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          padding: 8px 12px;
          background: #f8fafc;
          border-radius: 6px;
          min-width: 0;

          &.due-highlight {
            background: #fef2f2;
            border: 1px solid #fecaca;
          }
          .m-label {
            font-size: 0.74rem;
            color: #64748b;
            .d-only { display: inline; }
            .m-only { display: none; }
          }
          .m-value {
            font-size: 1.1rem;
            white-space: nowrap;
            &.charged { color: #334155; }
            &.paid { color: #16a34a; }
            &.due { color: #dc2626; }
            &.lib-fine { color: #a21caf; }
          }
          &.lib-due-box {
            background: #fdf4ff;
            border-color: #f0abfc;
          }
        }
      }

      @media (max-width: 768px) {
        flex-direction: column;
        align-items: stretch;
        padding: 10px 12px;
        gap: 10px;
        margin-bottom: 8px;

        .student-profile {
          gap: 10px;
          .profile-avatar {
            width: 36px;
            height: 36px;
            mat-icon { font-size: 20px; width: 20px; height: 20px; }
          }
          .profile-info {
            .st-name { font-size: 0.95rem; }
            .st-meta-row { font-size: 0.75rem; }
            .st-parent { font-size: 0.72rem; }
          }
        }

        .kpi-metrics {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 6px;
          width: 100%;

          .metric-box {
            align-items: center;
            text-align: center;
            padding: 6px 4px;

            .m-label {
              font-size: 0.68rem;
              line-height: 1.15;
              .d-only { display: none; }
              .m-only { display: inline; font-weight: 600; }
            }
            .m-value {
              font-size: 0.92rem;
              font-weight: 700;
            }
          }
        }
      }
    }

    .ledger-tabs {
      flex: 0 0 auto;
      display: flex;
      flex-direction: column;

      ::ng-deep .mat-mdc-tab-header {
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        position: sticky;
        top: 0;
        z-index: 8;
      }

      ::ng-deep .mat-mdc-tab-body-wrapper {
        display: block !important;
        overflow: visible !important;
      }

      ::ng-deep .mat-mdc-tab-body {
        overflow: visible !important;
      }

      ::ng-deep .mat-mdc-tab-body-content {
        height: auto !important;
        overflow: visible !important;
      }

      .tab-label-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
        margin-right: 6px;
        vertical-align: middle;
      }
      .tab-label-desktop { display: inline; }
      .tab-label-mobile { display: none; }

      @media (max-width: 680px) {
        .tab-label-desktop { display: none; }
        .tab-label-mobile { display: inline; font-size: 0.8rem; font-weight: 600; }
      }
    }

    .mobile-swipe-hint {
      display: none;
      align-items: center;
      gap: 6px;
      font-size: 0.72rem;
      color: #3b82f6;
      background: #eff6ff;
      border: 1px dashed #bfdbfe;
      padding: 4px 10px;
      border-radius: 4px;
      margin-bottom: 6px;
      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        color: #2563eb;
      }
      @media (max-width: 768px) {
        display: flex;
      }
    }

    .tab-content {
      padding-top: 8px;
      padding-bottom: 8px !important;
      overflow: visible !important;
      box-sizing: border-box;
    }

    .tab-bottom-spacer {
      height: 8px;
      min-height: 8px;
      width: 100%;
      display: block;
      flex-shrink: 0;
    }

    .split-rcpt-banner {
      background: #fef3c7;
      border: 1px solid #f59e0b;
      border-radius: 8px;
      padding: 8px 12px;
      color: #78350f;
      font-size: 0.82rem;

      .split-rcpt-sub {
        margin: 2px 0 0 28px;
        font-size: 0.74rem;
        color: #92400e;
      }
    }

    .table-responsive {
      width: 100%;
      overflow-x: auto !important;
      overflow-y: visible !important;
      -webkit-overflow-scrolling: touch;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
      box-sizing: border-box;
      margin-bottom: 12px;

      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 #f8fafc;

      &::-webkit-scrollbar {
        height: 6px;
        display: block;
      }
      &::-webkit-scrollbar-track {
        background: #f8fafc;
        border-radius: 4px;
      }
      &::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 4px;
      }
    }

    .ledger-table {
      width: 100%;
      min-width: 680px;
      border-collapse: collapse;
      th, td {
        padding: 9px 12px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 0.84rem;
        text-align: left;
      }
      th {
        text-align: left !important;
        background-color: #f8fafc;
        font-weight: 600;
        color: #475569;
        position: sticky;
        top: 0;
        z-index: 5;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
      }

      .billing-period-pill {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 0.8rem;
        font-weight: 600;
        color: #1e293b;
        cursor: default;
        margin-bottom: 3px;

        .cal-mini-icon {
          font-size: 15px;
          width: 15px;
          height: 15px;
          color: #2563eb;
        }

        .period-months-detail {
          font-size: 0.72rem;
          color: #1d4ed8;
          font-weight: 700;
          background: #eff6ff;
          padding: 1px 6px;
          border-radius: 4px;
          border: 1px solid #bfdbfe;
        }
      }

      .mini-heads-row {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        margin-top: 4px;

        .mini-head-chip {
          font-size: 0.72rem;
          background: #f0fdf4;
          color: #166534;
          border: 1px solid #bbf7d0;
          padding: 2px 7px;
          border-radius: 6px;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 4px;
          max-width: 100%;
          white-space: normal;
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);

          .chip-head-name {
            color: #334155;
            font-weight: 600;
          }
          .chip-head-amt {
            color: #0f172a;
            font-weight: 700;
          }
          .chip-month-tag {
            font-size: 0.68rem;
            color: #0284c7;
            font-weight: 600;
            background: #f0f9ff;
            padding: 1px 5px;
            border-radius: 4px;
            border: 1px solid #bae6fd;
          }

          &.tuition-head-chip {
            background: #eff6ff;
            border-color: #bfdbfe;
            color: #1e40af;

            .chip-head-name {
              color: #1e3a8a;
              font-weight: 700;
            }
            .chip-head-amt {
              color: #1e40af;
              font-weight: 800;
            }
            .chip-month-tag {
              background: #dbeafe;
              color: #1d4ed8;
              border-color: #bfdbfe;
            }
          }
        }
      }
    }

    .nowrap-col {
      white-space: nowrap !important;
    }
    .receipt-no-text {
      color: #0f172a;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .receipt-month-sub {
      font-size: 0.72rem;
      font-weight: 600;
      color: #2563eb;
      margin-top: 2px;
      line-height: 1.2;
    }
    .date-col {
      color: #334155;
      font-variant-numeric: tabular-nums;
      white-space: nowrap !important;
      min-width: 180px;
    }
    .inv-ref-sub {
      font-size: 0.72rem;
      font-weight: 600;
      color: #64748b;
      margin-top: 2px;
      line-height: 1.2;
    }
    .amount-text {
      font-size: 0.95rem;
    }
    .remarks-cell {
      color: #475569;
      min-width: 220px;
      max-width: 380px;
      white-space: normal;
      line-height: 1.4;
    }
    .text-left { text-align: left !important; }
    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .text-success { color: #16a34a; }
    .text-danger { color: #dc2626; }
    .empty-cell { padding: 24px; color: #94a3b8; }
    .mode-badge {
      background: #e2e8f0;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .status-badge {
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 0.72rem;
      font-weight: 600;
      display: inline-block;
      &.pending   { background: #fef3c7; color: #92400e; }
      &.partial   { background: #dbeafe; color: #1e40af; }
      &.paid      { background: #dcfce7; color: #166534; }
      &.settled   { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
      &.overdue   { background: #fee2e2; color: #991b1b; }
      &.cancelled { background: #f1f5f9; color: #94a3b8; text-decoration: line-through; }
    }
    .cancelled-row {
      opacity: 0.55;
      background: #f8fafc;
      td { text-decoration: line-through; color: #94a3b8; }
      .amount-col {
        text-decoration: none !important;
        font-weight: normal;
        strong { text-decoration: none !important; font-weight: normal; }
      }
    }
    .cancelled-label {
      background: #e2e8f0;
      color: #64748b;
      font-size: 0.65rem;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 3px;
      margin-left: 6px;
      vertical-align: middle;
      letter-spacing: 0.05em;
    }
    .settled-waiver-label {
      background: #eff6ff;
      color: #1e40af;
      border: 1px solid #bfdbfe;
      font-size: 0.65rem;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 3px;
      margin-left: 6px;
      vertical-align: middle;
      letter-spacing: 0.05em;
    }
    .adv-deposit-badge {
      display: inline-block;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #6ee7b7;
      font-size: 0.68rem;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 999px;
      margin-left: 6px;
      vertical-align: middle;
    }
    .adv-amt-sub {
      font-size: 0.69rem;
      color: #047857;
      font-weight: 700;
      margin-top: 2px;
    }
    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      margin-top: 6px;
      padding-top: 10px;
      padding-bottom: 2px;
      border-top: 1px solid #e2e8f0;
      box-shadow: 0 -4px 10px rgba(15, 23, 42, 0.04);
      flex-shrink: 0;
      background: #ffffff;
      position: relative;
      z-index: 10;

      .btn-text-short { display: none; }
      .btn-text-full { display: inline; }

      @media (max-width: 600px) {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-top: 6px;
        padding-top: 6px;

        .btn-text-full { display: none; }
        .btn-text-short { display: inline; }

        button {
          width: 100%;
          justify-content: center;
          font-size: 0.8rem;
          padding: 0 8px;
          height: 38px;
        }

        .btn-done {
          grid-column: span 2;
        }
      }
    }

    .reversing-row td {
      background: #fff7ed !important;
      border-top: 1px solid #fdba74;
      border-bottom: 1px solid #fdba74;
    }

    /* Dedicated Reversal Confirmation Workflow Card */
    .reverse-confirm-box {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 14px 16px;
      background: #fff7ed;
      border: 1.5px solid #fed7aa;
      border-radius: 10px;
      margin-bottom: 12px;
      width: 100%;
      box-sizing: border-box;
      box-shadow: 0 4px 12px rgba(234, 88, 12, 0.08);

      @media (max-width: 768px) {
        padding: 10px 12px;
        gap: 8px;
        margin-bottom: 8px;
      }

      .rev-header-bar {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        width: 100%;

        .rev-title-group {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          flex: 1;
          min-width: 0;

          .rev-warn-icon {
            color: #ea580c;
            font-size: 22px;
            width: 22px;
            height: 22px;
            flex-shrink: 0;
            margin-top: 2px;
          }

          .rev-confirm-title {
            display: flex;
            flex-direction: column;
            gap: 2px;
            flex: 1;
            min-width: 0;

            strong {
              font-size: 0.92rem;
              color: #9a3412;
              word-break: break-word;
            }

            span {
              font-size: 0.76rem;
              color: #c2410c;
              word-break: break-word;
            }
          }
        }

        .lang-toggle-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          background: #ffffff;
          border: 1.5px solid #fed7aa;
          border-radius: 20px;
          font-size: 0.72rem;
          cursor: pointer;
          user-select: none;
          transition: all 0.2s ease;
          flex-shrink: 0;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05);

          &:hover {
            border-color: #ea580c;
            background: #fffaf5;
          }

          .lang-icon {
            font-size: 13px;
            width: 13px;
            height: 13px;
            color: #ea580c;
          }

          span {
            color: #64748b;
            font-weight: 500;

            &.active {
              color: #ea580c;
              font-weight: 700;
            }
          }

          .sep {
            color: #cbd5e1;
            font-size: 0.68rem;
          }
        }
      }

      .rev-options-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        width: 100%;
        box-sizing: border-box;

        @media (max-width: 768px) {
          grid-template-columns: 1fr;
          gap: 6px;
        }
      }

      .rev-option-card {
        display: flex;
        gap: 10px;
        padding: 9px 12px;
        background: #ffffff;
        border: 1.5px solid #fed7aa;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.2s ease;
        box-sizing: border-box;
        width: 100%;
        min-width: 0;

        &:hover {
          border-color: #f97316;
          background: #fffaf5;
        }

        &.selected {
          border-color: #ea580c;
          background: #ffffff;
          box-shadow: 0 0 0 1px #ea580c;

          .card-radio mat-icon {
            color: #ea580c;
          }
          .card-title {
            color: #9a3412;
            font-weight: 700;
          }
        }

        .card-radio mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
          color: #94a3b8;
          margin-top: 1px;
          flex-shrink: 0;
        }

        .card-body {
          display: flex;
          flex-direction: column;
          gap: 2px;
          flex: 1;
          min-width: 0;

          .card-title {
            font-size: 0.82rem;
            font-weight: 600;
            color: #334155;
            word-break: break-word;
          }

          .card-desc {
            font-size: 0.73rem;
            color: #64748b;
            line-height: 1.32;
            word-break: break-word;
          }
        }
      }

      .rev-fields-row {
        display: grid;
        grid-template-columns: 1fr 1.5fr;
        gap: 10px;
        margin-top: 2px;
        width: 100%;
        box-sizing: border-box;

        @media (max-width: 768px) {
          grid-template-columns: 1fr;
          gap: 6px;
        }
      }

      .rev-reason-row {
        width: 100%;
        margin-top: 2px;
        box-sizing: border-box;
      }

      .density-compact {
        width: 100%;
        margin-bottom: 0;

        ::ng-deep .mat-mdc-form-field-subscript-wrapper {
          display: none;
        }
      }

      .rev-confirm-actions {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 10px;
        margin-top: 6px;
        padding-top: 8px;
        border-top: 1px dashed #fed7aa;
        width: 100%;
        box-sizing: border-box;

        @media (max-width: 600px) {
          display: grid;
          grid-template-columns: 1fr 1.5fr;
          gap: 8px;

          button {
            width: 100%;
            justify-content: center;
            height: 38px;
            font-size: 0.82rem;
            padding: 0 10px;
          }
        }
      }

      .spinning-icon {
        animation: spin 1s linear infinite;
        display: inline-block;
      }
      @keyframes spin {
        100% { transform: rotate(360deg); }
      }
    }

    /* Reversed Table Styles */
    .reversed-table {
      .strikethrough-receipt {
        text-decoration: line-through;
        color: #94a3b8;
        font-weight: 600;
      }

      .strikethrough-amount {
        text-decoration: line-through;
        color: #ef4444;
        font-size: 0.95rem;
      }

      .reversal-type-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 0.75rem;
        font-weight: 600;
        background: #f1f5f9;
        color: #475569;
        border: 1px solid #cbd5e1;

        .rev-type-icon {
          font-size: 15px;
          width: 15px;
          height: 15px;
        }

        &.is-refund {
          background: #ecfdf5;
          color: #065f46;
          border-color: #a7f3d0;
        }
      }

      .recipient-cell {
        display: flex;
        flex-direction: column;

        .recip-name {
          font-weight: 600;
          color: #1e293b;
        }

        .recip-mode {
          color: #64748b;
          font-size: 0.72rem;
        }
      }

      .user-pill {
        display: inline-block;
        padding: 2px 7px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 4px;
        font-size: 0.75rem;
        color: #334155;
        font-weight: 600;
      }

      .reversal-reason-text {
        color: #475569;
        font-style: italic;
      }
    }

    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      padding-top: 14px;
      margin-top: 4px;
      border-top: 1px solid #e2e8f0;
      flex-shrink: 0;

      .btn-due-slip,
      .btn-ledger-print {
        .btn-text-full { display: inline; }
        .btn-text-short { display: none; }
      }

      @media (max-width: 640px) {
        gap: 6px;
        padding-top: 10px;

        .btn-due-slip,
        .btn-ledger-print {
          .btn-text-full { display: none; }
          .btn-text-short { display: inline; }
        }
      }
    }
  `]
})
export class StudentLedgerDialogComponent implements OnInit, OnDestroy {
  ledger?: ExtendedStudentLedger;
  activeStudentId = '';
  loading = false;
  searchLoading = false;
  reversingPaymentId: string | null = null;
  reversingInProgress = false;
  hasReversedPayment = false;

  classesList: SchoolClassDto[] = [];
  coachingBatches: BatchDto[] = [];
  filteredCoachingBatches: BatchDto[] = [];
  searchResults: LedgerStudentSearchItem[] = [];
  showSearchResults = false;
  private subs = new Subscription();

  searchForm!: FormGroup;
  inLedgerFilterForm!: FormGroup;
  tillCurrentMonthCutoff = true;
  readonly ledgerStatusOptions = [
    { value: 'ALL', label: 'All Entries' },
    { value: 'PENDING', label: 'Pending / Partial' },
    { value: 'PAID', label: 'Paid' },
    { value: 'ADVANCE', label: 'Advance' },
    { value: 'CANCELLED', label: 'Cancelled' }
  ];

  get isStudentOrParent(): boolean {
    return this.authService.isStudentOrParent();
  }

  get hasActiveSearchFilter(): boolean {
    const v = this.searchForm?.value;
    return !!(v?.searchTerm?.trim() || v?.classId || v?.batchId);
  }

  get filteredInvoices(): LedgerInvoiceRow[] {
    const invoices = this.ledger?.invoices || [];
    const statusFilter = this.inLedgerFilterForm?.get('status')?.value || 'ALL';
    const kw = (this.inLedgerFilterForm?.get('keyword')?.value || '').trim().toLowerCase();
    const advInvoiceNumbers = new Set(
      (this.ledger?.payments || [])
        .filter(p => ((p.advanceDepositAmount ?? 0) > 0 || p.isAdvanceAdjustment) && p.invoiceNumber)
        .map(p => p.invoiceNumber)
    );

    return invoices.filter(inv => {
      if (statusFilter === 'PENDING' && inv.status !== 'Unpaid' && inv.status !== 'Partial') return false;
      if (statusFilter === 'PAID' && inv.status !== 'Paid') return false;
      if (statusFilter === 'ADVANCE') {
        const hasAdv = (inv.advanceAdjustedAmount ?? 0) > 0
          || (inv.invoiceNumber || '').toUpperCase().startsWith('INV-ADV-')
          || advInvoiceNumbers.has(inv.invoiceNumber);
        if (!hasAdv) return false;
      }
      if (statusFilter === 'CANCELLED' && inv.status !== 'Cancelled') return false;

      if (kw) {
        const heads = (inv.items || []).map(i => i.headName || '').join(' ').toLowerCase();
        const text = `${inv.invoiceNumber} ${inv.title} ${inv.status} ${heads}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });
  }

  get filteredPayments(): LedgerPaymentRow[] {
    const payments = this.ledger?.payments || [];
    const statusFilter = this.inLedgerFilterForm?.get('status')?.value || 'ALL';
    const kw = (this.inLedgerFilterForm?.get('keyword')?.value || '').trim().toLowerCase();

    return payments.filter(p => {
      if (statusFilter === 'ADVANCE' && !((p.advanceDepositAmount ?? 0) > 0 || p.isAdvanceAdjustment)) return false;
      if (kw) {
        const month = this.getPaymentInvoiceMonth(p.invoiceNumber, p);
        const text = `${p.receiptNumber} ${p.invoiceNumber} ${p.remarks || ''} ${p.transactionRef || ''} ${month}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });
  }

  get reversingPayment(): LedgerPaymentRow | undefined {
    return this.ledger?.payments?.find(p => p.paymentId === this.reversingPaymentId);
  }

  reversalLang: 'EN' | 'HI' = 'EN';
  reversalTypeControl = new FormControl<'ClericalCorrection' | 'RefundToParent'>('ClericalCorrection', { nonNullable: true });
  reversalRefundModeControl = new FormControl<'Cash' | 'BankTransfer' | 'UPI'>('Cash', { nonNullable: true });
  reverseFullReceiptControl = new FormControl<boolean>(true, { nonNullable: true });
  reversalRecipientControl = new FormControl<string>('', { nonNullable: true });
  reversalReasonControl = new FormControl<string>('', { nonNullable: true });

  toggleLanguage(): void {
    this.reversalLang = this.reversalLang === 'EN' ? 'HI' : 'EN';
  }

  setReversalType(type: 'ClericalCorrection' | 'RefundToParent'): void {
    this.reversalTypeControl.setValue(type);
  }

  get effectiveBranchName(): string {
    if (this.ledger?.branchName) return this.ledger.branchName;
    const authBranch = this.authService.getCurrentBranchName();
    if (authBranch) return authBranch;
    const batch = this.ledger?.batchName || '';
    const match = batch.match(/\(([^)]+)\)/);
    if (match) return match[1];
    return 'Main Branch';
  }

  get showBatchMeta(): boolean {
    return this.authService.hasCoachingModule() && !!this.ledger?.batchName;
  }

  constructor(
    private fb: FormBuilder,
    private feesService: FeesService,
    private schoolService: SchoolService,
    private batchesService: BatchesService,
    public authService: AuthService,
    private dialog: MatDialog,
    private dialogRef: MatDialogRef<StudentLedgerDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { studentId: string; dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean; autoPrint?: boolean },
    private confirmDialog: ConfirmDialogService
  ) {}

  get currentIstMonthLabel(): string {
    return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date());
  }

  private toIsoDate(d: Date | null | undefined): string {
    if (!d || isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private parseIsoDate(iso?: string | null): Date | null {
    if (!iso) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  }

  get activeRangeFilter(): { dueFrom?: string; dueTo?: string; tillCurrentMonth?: boolean } {
    const dueFrom = this.toIsoDate(this.inLedgerFilterForm?.get('dueFromDate')?.value);
    const dueTo = this.toIsoDate(this.inLedgerFilterForm?.get('dueToDate')?.value);
    if (dueFrom || dueTo) {
      return { dueFrom: dueFrom || undefined, dueTo: dueTo || undefined, tillCurrentMonth: false };
    }
    return { tillCurrentMonth: this.tillCurrentMonthCutoff };
  }

  get isTillCurrentCutoffActive(): boolean {
    const r = this.activeRangeFilter;
    return !!r.tillCurrentMonth && !r.dueFrom && !r.dueTo;
  }

  get isAllPeriodActive(): boolean {
    const r = this.activeRangeFilter;
    return !r.tillCurrentMonth && !r.dueFrom && !r.dueTo;
  }

  setPassbookCutoff(mode: 'tillCurrent' | 'all'): void {
    this.tillCurrentMonthCutoff = mode === 'tillCurrent';
    this.inLedgerFilterForm.patchValue({ dueFromDate: null, dueToDate: null }, { emitEvent: false });
    this.loadLedger();
  }

  onPassbookDateRangeChange(): void {
    const dueFrom = this.toIsoDate(this.inLedgerFilterForm.get('dueFromDate')?.value);
    const dueTo = this.toIsoDate(this.inLedgerFilterForm.get('dueToDate')?.value);
    this.tillCurrentMonthCutoff = !(dueFrom || dueTo);
    this.loadLedger();
  }

  ngOnInit(): void {
    this.activeStudentId = this.data.studentId;
    const hasExplicitRange = !!(this.data?.dueFrom || this.data?.dueTo);
    this.tillCurrentMonthCutoff = hasExplicitRange ? false : (this.data?.tillCurrentMonth !== false);

    this.searchForm = this.fb.group({
      classId: [''],
      batchId: [''],
      searchTerm: [''],
      includeSiblings: [true]
    });
    this.inLedgerFilterForm = this.fb.group({
      status: ['ALL'],
      keyword: [''],
      dueFromDate: [this.parseIsoDate(this.data?.dueFrom)],
      dueToDate: [this.parseIsoDate(this.data?.dueTo)]
    });

    if (!this.isStudentOrParent) {
      this.loadFilterMetadata();
      this.wireSearchStreams();
    }

    this.loadLedger();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  private loadFilterMetadata(): void {
    this.schoolService.getClasses(true).subscribe({
      next: (list) => { this.classesList = list || []; },
      error: () => {}
    });

    if (this.authService.hasCoachingModule()) {
      const branchId = this.authService.selectedBranchId() || undefined;
      this.batchesService.getBatches(branchId).subscribe({
        next: (list) => {
          this.coachingBatches = list || [];
          this.updateCascadedBatches(this.searchForm.get('classId')?.value);
        },
        error: () => {}
      });
    }
  }

  private updateCascadedBatches(classId?: string): void {
    if (!classId) {
      this.filteredCoachingBatches = [...this.coachingBatches];
    } else {
      this.filteredCoachingBatches = this.coachingBatches.filter(b => b.classId === classId);
    }
  }

  private wireSearchStreams(): void {
    const classSub = this.searchForm.get('classId')!.valueChanges.subscribe((clsId: string) => {
      this.updateCascadedBatches(clsId);
      if (this.searchForm.get('batchId')?.value) {
        this.searchForm.get('batchId')?.setValue('', { emitEvent: false });
      }
      this.executeAdvanceSearch();
    });
    this.subs.add(classSub);

    const batchSub = this.searchForm.get('batchId')!.valueChanges.subscribe(() => {
      this.executeAdvanceSearch();
    });
    this.subs.add(batchSub);

    const sibSub = this.searchForm.get('includeSiblings')!.valueChanges.subscribe(() => {
      if (this.hasActiveSearchFilter) this.executeAdvanceSearch();
    });
    this.subs.add(sibSub);

    const termSub = this.searchForm.get('searchTerm')!.valueChanges.pipe(
      debounceTime(260),
      distinctUntilChanged()
    ).subscribe(() => {
      this.executeAdvanceSearch();
    });
    this.subs.add(termSub);
  }

  onSearchFocus(): void {
    if (this.hasActiveSearchFilter && this.searchResults.length > 0) {
      this.showSearchResults = true;
    }
  }

  clearTextSearch(): void {
    this.searchForm.patchValue({ searchTerm: '' });
  }

  resetAdvanceSearch(): void {
    this.searchForm.patchValue({ classId: '', batchId: '', searchTerm: '' }, { emitEvent: false });
    this.updateCascadedBatches('');
    this.searchResults = [];
    this.showSearchResults = false;
  }

  executeAdvanceSearch(): void {
    const v = this.searchForm.value;
    if (!v.searchTerm?.trim() && !v.classId && !v.batchId) {
      this.searchResults = [];
      this.showSearchResults = false;
      return;
    }

    this.searchLoading = true;
    this.showSearchResults = true;
    this.feesService.searchLedgerStudents({
      searchTerm: v.searchTerm,
      classId: v.classId || null,
      batchId: v.batchId || null,
      branchId: this.authService.selectedBranchId() || null,
      includeSiblings: v.includeSiblings !== false,
      limit: 35
    }).subscribe({
      next: (list) => {
        this.searchResults = list || [];
        this.searchLoading = false;
      },
      error: () => {
        this.searchLoading = false;
      }
    });
  }

  switchStudentLedger(studentId: string): void {
    if (!studentId || studentId === this.activeStudentId) {
      this.showSearchResults = false;
      return;
    }
    this.activeStudentId = studentId;
    this.reversingPaymentId = null;
    this.showSearchResults = false;
    this.loadLedger();
  }

  loadLedger(): void {
    this.loading = true;
    this.feesService.getStudentLedger(this.activeStudentId || this.data.studentId, this.activeRangeFilter).subscribe({
      next: (res) => {
        this.ledger = res;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  get sameReceiptSiblings(): StudentLedgerPaymentItem[] {
    if (!this.reversingPayment || !this.ledger?.payments) return [];
    const rcpt = (this.reversingPayment.receiptNumber || '').trim();
    if (!rcpt) return [this.reversingPayment];
    const matches = this.ledger.payments.filter(p => (p.receiptNumber || '').trim() === rcpt && !p.isReversed);
    return matches.length > 0 ? matches : [this.reversingPayment];
  }

  get sameReceiptTotal(): number {
    return this.sameReceiptSiblings.reduce((s, r) => s + (Number(r.amountPaid) || 0), 0);
  }

  startReversePayment(payment: StudentLedgerPaymentItem): void {
    this.reversingPaymentId = payment.paymentId;
    this.reversalLang = 'EN';
    this.reversalTypeControl.setValue('ClericalCorrection');
    this.reverseFullReceiptControl.setValue(true);
    const modeNum = Number(payment.mode);
    this.reversalRefundModeControl.setValue(modeNum === 0 ? 'Cash' : (modeNum === 1 ? 'UPI' : 'BankTransfer'));
    const defaultRecipient = this.ledger?.parentName ? `${this.ledger.parentName} (Parent)` : (this.ledger?.studentName || 'Parent / Student');
    this.reversalRecipientControl.setValue(defaultRecipient);
    this.reversalReasonControl.setValue('');

    setTimeout(() => {
      const el = document.querySelector('.reverse-confirm-box');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 60);
  }

  cancelReverse(): void {
    this.reversingPaymentId = null;
    this.reversingInProgress = false;
  }

  confirmReversePayment(payment: StudentLedgerPaymentItem): void {
    if (this.reversingInProgress) return;
    this.reversingInProgress = true;
    this.loading = true;

    const revType = this.reversalTypeControl.value;
    const refMode = this.reversalRefundModeControl.value;
    const recipient = this.reversalRecipientControl.value.trim();

    const siblings = this.sameReceiptSiblings;
    const targets: StudentLedgerPaymentItem[] = (siblings.length > 1 && this.reverseFullReceiptControl.value)
      ? siblings
      : [payment];
    const totalAmt = targets.reduce((s, r) => s + (Number(r.amountPaid) || 0), 0);

    const reasonText = this.reversalReasonControl.value.trim() ||
      (revType === 'RefundToParent' ? `Fee refund of ₹${totalAmt.toFixed(2)} paid to parent` : 'Clerical correction / wrongful receipt voided');

    from(targets).pipe(
      concatMap((target) =>
        this.feesService.reversePayment(
          target.paymentId,
          reasonText,
          revType,
          refMode,
          revType === 'RefundToParent' ? recipient : undefined,
          undefined
        )
      ),
      toArray()
    ).subscribe({
      next: (results) => {
        this.reversingPaymentId = null;
        this.reversingInProgress = false;
        this.hasReversedPayment = true;

        this.feesService.notifyRefreshRequired();
        this.loadLedger();

        const summaryMsg = results.length > 1
          ? `Full receipt ${payment.receiptNumber} (₹${totalAmt.toFixed(2)} across ${results.length} entries + any advance credit) reversed successfully!`
          : (results[0]?.message || 'Payment reversed successfully.');
        this.confirmDialog.alert('Payment Reversed', summaryMsg, 'success');
      },
      error: (err) => {
        this.loading = false;
        this.reversingInProgress = false;
        this.feesService.notifyRefreshRequired();
        this.loadLedger();
        this.confirmDialog.alert('Reversal Failed', err?.error?.message || 'Failed to reverse payment. Please try again.', 'danger');
      }
    });
  }

  getPaymentModeName(mode: number | string): string {
    const modeNum = Number(mode);
    switch (modeNum) {
      case 0: return 'Cash';
      case 1: return 'UPI';
      case 2: return 'Bank Transfer';
      case 3: return 'Cheque';
      default: return 'Online';
    }
  }

  getPaymentInvoiceMonth(invoiceNumber?: string, payment?: StudentLedgerPaymentItem): string {
    if (payment?.invoiceTitle) {
      const cleaned = payment.invoiceTitle.replace(/\s*Fee\s*\([^)]*\)/i, '').trim();
      if (cleaned) return cleaned;
    }
    if (payment?.invoiceDueDate) {
      const dt = new Date(payment.invoiceDueDate);
      if (!isNaN(dt.getTime())) {
        return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(dt);
      }
    }
    if (!invoiceNumber) return '';
    const inv = this.ledger?.invoices?.find(i => i.invoiceNumber === invoiceNumber);
    if (inv) {
      if (inv.title) {
        const cleaned = inv.title.replace(/\s*Fee\s*\([^)]*\)/i, '').trim();
        if (cleaned) return cleaned;
      }
      if (inv.dueDate) {
        const dt = new Date(inv.dueDate);
        if (!isNaN(dt.getTime())) {
          return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(dt);
        }
      }
    }
    const m = invoiceNumber.match(/INV-(\d{4})(\d{2})-/i);
    if (m) {
      const yr = Number(m[1]);
      const mo = Number(m[2]);
      if (yr >= 2000 && mo >= 1 && mo <= 12) {
        const dt = new Date(Date.UTC(yr, mo - 1, 15));
        return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(dt);
      }
    }
    return '';
  }
  isTuitionHead(headName?: string): boolean {
    return !!headName && /tuition/i.test(headName);
  }

  cleanHeadName(name?: string): string {
    if (!name) return '';
    name = name.replace(/\s*\(\s*(School|LKG|UKG|Nursery|Pre-Nursery|Prep)\s*\)\s*/gi, ' ');
    return name.trim();
  }

  getSortedInvoiceItems(items?: any[]): any[] {
    if (!items || items.length === 0) return [];
    return items.slice().sort((a, b) => {
      const getPriority = (name: string): number => {
        const n = (name || '').toLowerCase();
        if (n.includes('tuition')) return 1;
        if (n.includes('computer') || n.includes('exam') || n.includes('annual') || n.includes('library') || n.includes('activity') || n.includes('development')) return 2;
        if (n.includes('hostel') || n.includes('transport') || n.includes('bus') || n.includes('mess')) return 3;
        if (n.includes('kit') || n.includes('pen') || n.includes('uniform') || n.includes('dress') || n.includes('tie') || n.includes('belt') || n.includes('bag') || n.includes('book') || n.includes('station')) return 5;
        return 4;
      };
      return getPriority(a.headName) - getPriority(b.headName);
    });
  }

  getBilledMonthsList(inv: any): string[] {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    let startYear = 0;
    let startMonth = 0; // 1-12
    let monthsCount = 1;

    // A. Parse from InvoiceNumber: e.g. INV-202605Q-853 or INV-HOSTEL-202610-123
    if (inv?.invoiceNumber) {
      const match = inv.invoiceNumber.match(/^INV-(?:HOSTEL-)?(\d{4})(\d{2})([QHY])?-/i);
      if (match) {
        startYear = parseInt(match[1], 10);
        startMonth = parseInt(match[2], 10);
        const cycle = (match[3] || '').toUpperCase();
        if (cycle === 'Q') monthsCount = 3;
        else if (cycle === 'H') monthsCount = 6;
        else if (cycle === 'Y') monthsCount = 12;
      }
    }

    // B. Check Title: e.g. "May 2026 – July 2026 Fee (Quarterly)"
    if (inv?.title) {
      if (/quarterly/i.test(inv.title)) monthsCount = 3;
      else if (/half\s*-?\s*yearly/i.test(inv.title)) monthsCount = 6;
      else if (/annual|yearly/i.test(inv.title)) monthsCount = 12;

      if (!startMonth) {
        for (let i = 0; i < monthNames.length; i++) {
          if (new RegExp(`\\b${monthNames[i]}\\b`, 'i').test(inv.title)) {
            startMonth = i + 1;
            break;
          }
        }
      }

      if (!startYear) {
        const yearMatch = inv.title.match(/\b(20\d{2})\b/);
        if (yearMatch) {
          startYear = parseInt(yearMatch[1], 10);
        }
      }
    }

    // C. Fallback to DueDate or CreatedAt
    if (!startMonth) {
      const refDate = inv?.dueDate ? new Date(inv.dueDate) : (inv?.createdAt ? new Date(inv.createdAt) : new Date());
      startYear = refDate.getFullYear();
      startMonth = refDate.getMonth() + 1;
    }
    if (!startYear) startYear = new Date().getFullYear();

    const result: string[] = [];
    for (let i = 0; i < monthsCount; i++) {
      const d = new Date(startYear, startMonth - 1 + i, 1);
      result.push(d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }));
    }
    return result;
  }

  getShortMonthsSummary(inv: any): string {
    const months = this.getBilledMonthsList(inv);
    if (!months || months.length === 0) return '';
    if (months.length === 1) return months[0];
    const shortNames = months.map(m => m.split(' ')[0].substring(0, 3));
    return `${months.length} Months: ${shortNames.join(', ')}`;
  }

  getHeadMonthNote(it: any, inv: any): string {
    if (!it) return '';
    const name = (it.headName || '').toLowerCase();
    const isKit = /(kit|pen|tie|belt|bag|uniform|dress|book|station)/i.test(name);
    if (isKit) {
      return 'One-time Kit Item';
    }

    const months = this.getBilledMonthsList(inv);
    if (!months || months.length === 0) return '';

    if (months.length === 1) {
      return months[0];
    }

    const shortNames = months.map(m => m.split(' ')[0].substring(0, 3)).join(', ');
    if (it.amount > 0 && Math.round(it.amount % months.length) === 0) {
      const perMo = Math.round(it.amount / months.length);
      return `${months.length} Mos: ${shortNames} @ ₹${perMo.toLocaleString('en-IN')}/mo`;
    }

    return `${months.length} Mos: ${shortNames}`;
  }

  getInvoiceBillingTooltip(inv: any): string {
    if (!inv) return '';
    const lines: string[] = [];

    const months = this.getBilledMonthsList(inv);
    if (months.length > 0) {
      lines.push(months.length > 1 ? `🗓️ Billed Months (${months.length} Months):` : '🗓️ Billed Month:');
      months.forEach((m, idx) => {
        lines.push(`  ${idx + 1}. ${m}`);
      });
      lines.push('');
    }

    const sortedItems = this.getSortedInvoiceItems(inv.items);
    if (sortedItems.length > 0) {
      lines.push('📋 Fee Heads Breakdown:');
      sortedItems.forEach((it, idx) => {
        const note = this.getHeadMonthNote(it, inv);
        const noteStr = note ? ` (${note})` : '';
        lines.push(`  ${idx + 1}. ${it.headName}: ₹${Math.round(it.amount).toLocaleString('en-IN')}${noteStr}`);
      });
      lines.push('────────────────────────');
      if (inv.totalAmount !== undefined) {
        lines.push(`Total Fee: ₹${Math.round(inv.totalAmount).toLocaleString('en-IN')}`);
      }
      if (inv.paidAmount > 0) {
        lines.push(`Paid: ₹${Math.round(inv.paidAmount).toLocaleString('en-IN')}`);
      }
      if (inv.dueAmount !== undefined) {
        lines.push(`Balance Due: ₹${Math.round(inv.dueAmount).toLocaleString('en-IN')}`);
      }
    }

    return lines.join('\n');
  }
  formatToIST(dateVal: string | Date | undefined): string {
    if (!dateVal) return '-';
    let str = String(dateVal).trim();
    if (!str.endsWith('Z') && !str.includes('+') && str.includes('T')) {
      str += 'Z';
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return String(dateVal);

    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).formatToParts(d);

    let day = '', month = '', year = '', hour = '', minute = '', second = '', dayPeriod = '';
    for (const p of parts) {
      if (p.type === 'day') day = p.value;
      else if (p.type === 'month') month = p.value;
      else if (p.type === 'year') year = p.value;
      else if (p.type === 'hour') hour = p.value;
      else if (p.type === 'minute') minute = p.value;
      else if (p.type === 'second') second = p.value;
      else if (p.type === 'dayPeriod') dayPeriod = p.value.toUpperCase();
    }
    return `${day} ${month} ${year}, ${hour}:${minute}:${second}\u00A0${dayPeriod}`;
  }

  collectFeeModal(): void {
    if (!this.ledger) return;

    const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
      data: {
        studentId: this.ledger.studentId,
        studentName: this.ledger.studentName,
        rollNumber: this.ledger.rollNumber,
        batchName: this.ledger.batchName,
        parentWhatsAppPhone: this.ledger.parentWhatsAppPhone,
        totalOutstandingDue: this.ledger.totalOutstandingDue,
        branchName: this.effectiveBranchName,
        dueFrom: this.activeRangeFilter.dueFrom,
        dueTo: this.activeRangeFilter.dueTo,
        tillCurrentMonth: this.activeRangeFilter.tillCurrentMonth
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.hasReversedPayment = true;
        this.loadLedger();
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: res,
            instituteName: this.authService.getInstituteName(),
            branchName: this.effectiveBranchName
          }
        });
      }
    });
  }

  openPaymentReceipt(payment: StudentLedgerPaymentItem): void {
    if (!this.ledger) return;

    this.feesService.getReceiptByNumber(payment.receiptNumber, this.activeRangeFilter).subscribe({
      next: (receipt) => {
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt,
            instituteName: this.authService.getInstituteName(),
            branchName: this.effectiveBranchName
          }
        });
      },
      error: () => {
        const matchingInvoice = this.ledger?.invoices.find(i => i.invoiceNumber === payment.invoiceNumber);
        const fallbackItems = matchingInvoice?.items && matchingInvoice.items.length > 0
          ? matchingInvoice.items.map((it, idx) => ({
              itemIndex: idx + 1,
              particulars: it.headName,
              subTitle: matchingInvoice.title,
              reference: matchingInvoice.invoiceNumber,
              amount: it.amount
            }))
          : [{
              itemIndex: 1,
              particulars: matchingInvoice?.title || 'Tuition & Coaching Fee Settlement',
              subTitle: 'Fee Payment',
              reference: payment.invoiceNumber,
              amount: payment.amountPaid
            }];

        const fallbackReceipt: FeePaymentReceipt = {
          paymentId: payment.paymentId,
          receiptNumber: payment.receiptNumber,
          studentName: this.ledger!.studentName,
          rollNumber: this.ledger!.rollNumber,
          batchName: this.ledger!.batchName,
          parentName: this.ledger!.parentName,
          parentPhone: this.ledger!.parentWhatsAppPhone,
          invoiceNumber: payment.invoiceNumber,
          amountPaid: payment.amountPaid,
          remainingDue: this.ledger!.totalOutstandingDue,
          paymentDate: payment.paymentDate,
          mode: payment.mode,
          transactionRef: payment.transactionRef,
          remarks: payment.remarks,
          items: fallbackItems
        };

        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: fallbackReceipt,
            instituteName: this.authService.getInstituteName(),
            branchName: this.effectiveBranchName
          }
        });
      }
    });
  }

  openDueSlip(): void {
    if (!this.ledger) return;

    this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: this.ledger.studentId,
        studentName: this.ledger.studentName,
        rollNumber: this.ledger.rollNumber,
        batchName: this.ledger.batchName,
        parentWhatsAppPhone: this.ledger.parentWhatsAppPhone,
        instituteName: this.authService.getInstituteName(),
        branchName: this.effectiveBranchName,
        dueFrom: this.activeRangeFilter.dueFrom,
        dueTo: this.activeRangeFilter.dueTo,
        tillCurrentMonth: this.activeRangeFilter.tillCurrentMonth
      }
    });
  }

  printFullLedger(): void {
    if (!this.ledger) return;
    const periodLabel = this.isAllPeriodActive
      ? 'All Generated Months'
      : (this.ledger.effectiveCutoffLabel ? `Due Till ${this.ledger.effectiveCutoffLabel}` : `Due Till ${this.currentIstMonthLabel}`);
    printStudentLedgerStatement(this.ledger, this.authService, {
      branchName: this.effectiveBranchName,
      periodLabel
    });
  }

  onClose(): void {
    this.dialogRef.close({ refreshed: this.hasReversedPayment });
  }
}
