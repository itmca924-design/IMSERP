import { Component, OnInit, OnDestroy, ViewChild, ElementRef, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormGroup, FormControl } from '@angular/forms';
import { Subscription } from 'rxjs';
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
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { FeesService, FeeInvoicePagedItem, FeePaymentReceipt, PendingInvoicingStudent, OnlineUpiTransactionItem, GenerateInvoicesResult } from '../../core/services/fees.service';
import { CoachingService } from '../../core/services/coaching.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { SchoolService, SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { AuthService } from '../../core/services/auth.service';
import { HostelService } from '../../core/services/hostel.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { ResizableTableDirective } from '../../shared/directives/resizable-table.directive';
import { UpiPaymentDialogComponent, UpiPaymentDialogData } from './upi-payment-dialog.component';
import { UpiSettingsDialogComponent } from './upi-settings-dialog.component';
import { FeeCollectionDialogComponent } from './fee-collection-dialog.component';
import { FeeReceiptDialogComponent } from './fee-receipt-dialog.component';
import { FeeDueReceiptDialogComponent } from './fee-due-receipt-dialog.component';
import { StudentLedgerDialogComponent } from './student-ledger-dialog.component';
import { GenerateInvoicesDialogComponent } from './generate-invoices-dialog.component';
import { CancelInvoiceDialogComponent } from './cancel-invoice-dialog.component';
import { FeeMasterDialogComponent } from './fee-master-dialog.component';
import { FeePolicyDialogComponent } from './fee-policy-dialog.component';
import { EditInvoiceDialogComponent } from './edit-invoice-dialog.component';
import { AddExtraFeeItemDialogComponent } from './add-extra-fee-item-dialog.component';
import { StudentDiscountDialogComponent } from './student-discount-dialog.component';
import { StudentFeeOverridesDialogComponent } from './student-fee-overrides-dialog.component';
import { FeeInvoiceBreakdownDialogComponent, BreakdownDialogResult } from './fee-invoice-breakdown-dialog.component';
import { BulkFeePrintDialogComponent } from './bulk-fee-print-dialog.component';
import { CollectionRegisterDialogComponent } from './collection-register-dialog.component';
import { CashierDayClosingDialogComponent } from './cashier-day-closing-dialog.component';
import { ChequeClearanceDialogComponent } from './cheque-clearance-dialog.component';
import { AdvanceRefundDialogComponent } from './advance-refund-dialog.component';
import { printStudentLedgerStatement } from './student-ledger-print.util';
import { AdvancedFeeFilterDialogComponent, AdvancedFeeFilterResult } from './advanced-fee-filter-dialog.component';
import { FeeReminderDispatchDialogComponent } from '../dashboard/dialogs/fee-reminder-dispatch-dialog.component';
import { StudentsComponent } from '../students/students.component';
import { StudentAdmissionFormDialogComponent } from '../students/student-admission-form-dialog.component';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { QuickSettingsService } from '../../core/services/quick-settings.service';
import { AiErpCopilotService } from '../../core/services/ai-erp-copilot.service';

export interface UpcomingBillingCycleInfo {
  month: number;
  year: number;
  monthName: string;
  daysRemaining: number;
  uninvoicedStudentsCount: number;
  defaultDueDate: string;
  students: PendingInvoicingStudent[];
}

@Component({
  selector: 'app-fees',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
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
    MatTooltipModule,
    MatDialogModule,
    MatCheckboxModule,
    MatProgressSpinnerModule,
    MatMenuModule,
    MatDividerModule,
    MatDatepickerModule,
    MatNativeDateModule,
    IstDatetimeDirective,
    ResizableTableDirective
  ],
  template: `
    <div class="fees-wrapper">
      <!-- Page Title & Header Actions -->
      <div class="header-actions">
        <div class="header-text-group">
          <h2>Fee Collection & Dues Management</h2>
          <p>Record fee payments with FIFO auto-settlement, issue digital WhatsApp receipts, and track student ledger passbooks.</p>
        </div>
        <div class="header-action-buttons">
          <button type="button" class="header-action-pill bulk-print-pill" (click)="openBulkFeePrintModal()"
            matTooltip="Bulk Print Class-Wise or All Fee Demand Bills (4 or 8 per A4 sheet), Due Slips, Paid Receipts & Register">
            <div class="pill-icon-box print-box">
              <mat-icon>print</mat-icon>
            </div>
            <span class="pill-label">Demand Bills &amp; Due Slips</span>
          </button>

          <button type="button" class="header-action-pill fee-policy-pill" (click)="openFeePolicyModal()"
            matTooltip="Configure Monthly Late Fine Policy, Due Cutoff Date & Dynamic Bilingual Receipt Footer Notes">
            <div class="pill-icon-box policy-box">
              <mat-icon>gavel</mat-icon>
            </div>
            <span class="pill-label">Fee Policy &amp; Notes</span>
            @if (settingsService.lateFeeCalc()) {
              <span class="status-indicator-pill fine-active">
                <span class="pulse-dot"></span>Fine Active
              </span>
            }
          </button>

          <button type="button" class="header-action-pill fee-master-pill" (click)="openFeeMasterModal()"
            matTooltip="Configure Fee Heads, Category Allocations & Division Structures">
            <div class="pill-icon-box structure-box">
              <mat-icon>tune</mat-icon>
            </div>
            <span class="pill-label">Fee Heads &amp; Structure</span>
          </button>

          <button type="button" class="header-action-pill generate-invoices-pill" (click)="openGenerateInvoicesModal()"
            [matTooltip]="getGenerateInvoiceTooltip()">
            <div class="pill-icon-box generate-box">
              <mat-icon>post_add</mat-icon>
            </div>
            <span class="pill-label">Generate Monthly Invoices</span>
            @if (isAutoPilotBadgeVisible) {
              <span class="autopilot-smart-pill">
                <span class="autopilot-pulse-dot"></span>Auto-Pilot ON
              </span>
            }
          </button>

          <button type="button" class="header-action-pill bulk-print-pill" (click)="openCollectionRegisterModal()"
            matTooltip="Receipt-Wise & Fee-Head-Wise Collection Register with Excel CSV Export & Print">
            <div class="pill-icon-box print-box">
              <mat-icon>analytics</mat-icon>
            </div>
            <span class="pill-label">Collection Register</span>
          </button>

          <button type="button" class="header-action-pill fee-policy-pill" (click)="openDayClosingModal()"
            matTooltip="Cashier Daily Counter Closing, Note Denomination Count & Handover Reconciliation">
            <div class="pill-icon-box policy-box">
              <mat-icon>point_of_sale</mat-icon>
            </div>
            <span class="pill-label">Counter Day Closing</span>
          </button>

          <button type="button" class="header-action-pill fee-master-pill" (click)="openChequeTrackerModal()"
            matTooltip="Track Deposited Cheques, Mark Cleared or Bounced with Automatic Invoice Reversal">
            <div class="pill-icon-box structure-box">
              <mat-icon>account_balance</mat-icon>
            </div>
            <span class="pill-label">Cheque Tracker</span>
          </button>
          <button type="button" class="header-action-pill fee-master-pill" (click)="openAdvanceRefundModal()"
            matTooltip="Issue Advance Wallet or Caution Money Refund Voucher (TC / Leaving Settlement)">
            <div class="pill-icon-box structure-box">
              <mat-icon>currency_exchange</mat-icon>
            </div>
            <span class="pill-label">Advance Refund</span>
          </button>
        </div>
      </div>
    
      <!-- Module Navigation / Mode Switcher (Smart & Responsive Control Deck) -->
      <div class="fees-nav-deck">
        <div class="fees-nav-tabs-wrapper">
          <button
            type="button"
            class="nav-tab-pill"
            [class.active]="currentActiveTab === 'invoices'"
            (click)="switchTab('invoices')">
            <div class="tab-icon-wrap invoices-icon">
              <mat-icon>receipt_long</mat-icon>
            </div>
            <span class="tab-label">Fee Invoices &amp; Counter Dues</span>
            @if (totalCount > 0) {
              <span class="nav-badge invoice-badge">{{ totalCount }}</span>
            }
          </button>
      
          <button
            type="button"
            class="nav-tab-pill upi-pill"
            [class.active]="currentActiveTab === 'upi'"
            (click)="switchTab('upi')">
            <div class="tab-icon-wrap upi-icon">
              <mat-icon>qr_code_2</mat-icon>
            </div>
            <span class="tab-label">Online UPI Collections &amp; Audit</span>
            @if (upiTotalCount > 0) {
              <span class="nav-badge upi-badge">{{ upiTotalCount }}</span>
            }
          </button>
        </div>

        <div class="fees-nav-actions">
          @if (selectedStudentIdFilter || returnSource) {
            <button
              type="button"
              color="primary"
              matButton="filled"
              class="action-btn back-source-nav-btn"
              (click)="goBackToSource()"
              [matTooltip]="'Return to ' + returnSourceLabel">
              <mat-icon>arrow_back</mat-icon>
              <span>Back to {{ returnSourceLabel }}</span>
            </button>
          }

          <button type="button" 
            class="ai-copilot-pill-btn" 
            [class.active]="isAiFeeOpen" 
            (click)="toggleAiFeePanel()" 
            [matTooltip]="isAiFeeOpen ? 'Hide AI Voice Copilot Panel' : 'Open AI Voice Copilot & Smart Assistant'">
            <div class="ai-spark-ring">
              <mat-icon>{{ isAiFeeOpen ? 'close' : 'auto_awesome' }}</mat-icon>
            </div>
            <span class="ai-title">{{ isAiFeeOpen ? 'Hide Voice Assistant' : 'AI Fee Copilot' }}</span>
            @if (!isAiFeeOpen) {
              <span class="ai-badge-live">VOICE</span>
            }
          </button>
        </div>
      </div>
    
      <!-- Smart Alert Banner: New Admissions Awaiting Invoicing -->
      @if (currentActiveTab === 'invoices' && pendingStudents.length > 0 && !bannerDismissed) {
        <div class="pending-invoicing-banner">
          <div class="banner-left">
            <div class="banner-badge-icon">
              <mat-icon>notification_important</mat-icon>
            </div>
            <div class="banner-text">
              <div class="banner-title-row">
                <span class="banner-pill">{{ pendingStudents.length }} NEW {{ pendingStudents.length === 1 ? 'ADMISSION' : 'ADMISSIONS' }}</span>
                <strong class="banner-heading">Awaiting Fee Invoicing (New Admissions)</strong>
              </div>
              <div class="banner-students-list">
                @for (s of pendingStudents | slice:0:3; track s) {
                  <span class="student-item-tag clickable" (click)="generateForPendingStudent(s)" matTooltip="Click to generate invoice for {{ s.studentName }} (Roll: {{ s.rollNumber }})">
                    <strong class="st-tag-name">{{ s.studentName }}</strong>
                    <span class="sub-info">({{ s.className || s.batchName || 'General' }} &bull; {{ s.rollNumber }})</span>
                    <mat-icon class="tag-click-icon">open_in_new</mat-icon>
                  </span>
                }
                @if (pendingStudents.length > 3) {
                  <span class="more-tag clickable" [matMenuTriggerFor]="pendingStudentsMenu" matTooltip="Click to view all {{ pendingStudents.length }} new admissions">
                    +{{ pendingStudents.length - 3 }} more admissions
                    <mat-icon class="tag-click-icon">expand_more</mat-icon>
                  </span>
                }
              </div>
            </div>
          </div>
          <div class="banner-actions">
            <button color="accent" class="quick-gen-btn"
              (click)="pendingStudents.length === 1 ? generateForPendingStudent(pendingStudents[0]) : openGenerateInvoicesModal()"
              matTooltip="Open invoice generator for pending new admissions" matButton="filled">
              <mat-icon>post_add</mat-icon>
              <span>Generate Invoices ({{ pendingStudents.length }})</span>
            </button>
            @if (pendingStudents.length > 1) {
              <button class="btn-pick-single" [matMenuTriggerFor]="pendingStudentsMenu" matTooltip="Select a specific student to invoice" matButton="filled">
                <span>Select Student</span>
                <mat-icon>expand_more</mat-icon>
              </button>
            }
            <mat-menu #pendingStudentsMenu="matMenu" xPosition="before" class="pending-students-menu-panel" (closed)="pendingStudentSearchQuery = ''">
              <div class="menu-section-title">New Admissions Awaiting Invoices ({{ pendingStudents.length }})</div>
              <div class="pending-search-box" (click)="$event.stopPropagation()" (mousedown)="$event.stopPropagation()" (keydown)="$event.stopPropagation()">
                <mat-icon class="search-mini-icon">search</mat-icon>
                <input
                  type="text"
                  class="pending-search-input"
                  placeholder="Search student, roll, class..."
                  [(ngModel)]="pendingStudentSearchQuery"
                  (click)="$event.stopPropagation()"
                  (mousedown)="$event.stopPropagation()"
                  (keydown)="$event.stopPropagation()"
                  />
                @if (pendingStudentSearchQuery) {
                  <button
                    type="button"
                    class="clear-mini-btn"
                    (click)="pendingStudentSearchQuery = ''; $event.stopPropagation()"
                    (mousedown)="$event.stopPropagation()"
                    matTooltip="Clear search" mat-icon-button>
                    <mat-icon>close</mat-icon>
                  </button>
                }
              </div>
              <div class="pending-menu-scrollable">
                @for (s of filteredPendingStudents; track s) {
                  <button mat-menu-item (click)="generateForPendingStudent(s)">
                    <mat-icon style="color: #d97706;">person_add</mat-icon>
                    <span>{{ s.studentName }}</span>
                    <small style="color: #64748b; margin-left: 6px;">({{ s.className || s.batchName || 'General' }} • Roll #{{ s.rollNumber }})</small>
                  </button>
                }
                @if (filteredPendingStudents.length === 0) {
                  <div class="no-pending-match">
                    <mat-icon>search_off</mat-icon>
                    <span>No admissions match "{{ pendingStudentSearchQuery }}"</span>
                  </div>
                }
              </div>
            </mat-menu>
            <button class="dismiss-btn" (click)="dismissBanner()" matTooltip="Hide alert for now" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>
      }
    
      <!-- Upcoming Billing Cycle Alert Banner: Preparation & 7-Day Advance Alert -->
      @if (currentActiveTab === 'invoices' && upcomingCycle && upcomingCycle.uninvoicedStudentsCount > 0 && !upcomingBannerDismissed) {
        <div class="upcoming-cycle-banner">
          <div class="banner-left">
            <div class="banner-badge-icon">
              <mat-icon>calendar_month</mat-icon>
            </div>
            <div class="banner-text">
              <div class="banner-title-row">
                <span class="banner-pill-upcoming">UPCOMING BILLING CYCLE</span>
                <strong class="banner-heading">{{ upcomingCycle.monthName }} {{ upcomingCycle.year }} Fee Collection Preparation</strong>
                <span class="banner-badge-count">📢 {{ upcomingCycle.uninvoicedStudentsCount }} {{ upcomingCycle.uninvoicedStudentsCount === 1 ? 'Student' : 'Students' }} Pending for {{ upcomingCycle.monthName }} {{ upcomingCycle.year }}</span>
              </div>
              <p class="banner-subtitle">
                Next cycle (<strong>{{ upcomingCycle.monthName }} {{ upcomingCycle.year }}</strong>) invoices are not generated yet for the student(s) below. Pre-generate {{ upcomingCycle.monthName }} monthly bills now so automated WhatsApp fee reminders (7-day advance notice) can dispatch before the due date ({{ upcomingCycle.defaultDueDate | date:'dd MMM yyyy' }}).
              </p>
              @if (upcomingCycle.students.length > 0) {
                <div class="banner-students-list">
                  @for (s of upcomingCycle.students | slice:0:3; track s) {
                    <span class="student-item-tag" matTooltip="Awaiting {{ upcomingCycle.monthName }} Invoice">
                      <strong class="st-tag-name">{{ s.studentName }}</strong>
                      <span class="sub-info">({{ s.className || s.batchName || 'General' }} &bull; {{ s.rollNumber }})</span>
                    </span>
                  }
                  @if (upcomingCycle.students.length > 3) {
                    <span class="more-tag">
                      +{{ upcomingCycle.students.length - 3 }} more students
                    </span>
                  }
                </div>
              }
            </div>
          </div>
          <div class="banner-actions">
            <button color="primary" class="quick-gen-btn" (click)="openGenerateInvoicesForUpcomingCycle()" matButton="filled">
              <mat-icon>bolt</mat-icon>
              <span>Generate {{ upcomingCycle.monthName }} Invoices (1-Click)</span>
            </button>
            <button class="dismiss-btn" (click)="dismissUpcomingBanner()" matTooltip="Hide alert for now" mat-icon-button>
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>
      }
    
      <!-- Main Invoices Directory Card -->
      @if (currentActiveTab === 'invoices') {
        <!-- Agentic AI Quick Fee Collection Copilot Deck -->
        @if (isAiFeeOpen) {
          <div class="ai-copilot-card">
            <div class="ai-copilot-header">
              <div class="ai-copilot-title-group">
                <div class="ai-avatar-icon">
                  <mat-icon>payments</mat-icon>
                </div>
                <div class="ai-title-text">
                  <div class="ai-main-title-row">
                    <h4>Agentic AI Smart Fee Collector</h4>
                    <span class="ai-pill-active">⚡ Instant Voice &amp; Auto-Collect</span>
                  </div>
                  <p>Mic दबाकर बोलें या नीचे लिखें — जैसे "Aman Kumar 2000 cash" या "Roll 12 1500 UPI", AI छात्र को खोजकर तुरंत रसीद विंडो खोल देगा।</p>
                </div>
              </div>
              <div class="ai-header-controls">
                <button type="button" class="ai-minimize-btn" (click)="toggleAiFeePanel()" matTooltip="Hide Copilot">
                  <mat-icon>close</mat-icon>
                </button>
              </div>
            </div>

            @if (isAiFeeListening) {
              <div class="ai-listening-bar">
                <div class="ai-wave-wrap">
                  <mat-icon class="ai-wave-icon">graphic_eq</mat-icon>
                  <div class="ai-listening-text">
                    <span>AI सुन रहा है... ({{ aiFeeSpeechLang === 'hi-IN' ? 'Listening in Hindi / Hinglish' : 'Listening in English' }})</span>
                    <span class="ai-mic-hint">बोलिए: "छात्र का नाम/रोल नंबर, फीस राशि और भुगतान माध्यम (Cash/UPI)..."</span>
                  </div>
                </div>
                <button type="button" class="ai-stop-btn" (click)="toggleAiFeeSpeech()">
                  <mat-icon>mic_off</mat-icon>
                  <span>Stop</span>
                </button>
              </div>
            }

            <div class="ai-input-wrap">
              <textarea
                class="ai-textarea"
                rows="2"
                [(ngModel)]="aiFeePromptText"
                (input)="onAiFeePromptInput()"
                (keydown.enter)="$event.preventDefault(); executeAiFeeCollection()"
                placeholder="यहाँ बोलें या टाइप करें... (उदा: 'Aman Kumar 2000 cash' या 'Roll 15 1500 UPI')"></textarea>

              <div class="ai-footer-bar">
                <div class="ai-footer-left">
                  <button type="button" class="ai-mic-btn" [class.listening]="isAiFeeListening" (click)="toggleAiFeeSpeech()">
                    <mat-icon>{{ isAiFeeListening ? 'mic' : 'mic_none' }}</mat-icon>
                    <span>{{ isAiFeeListening ? 'Stop Mic' : 'Start Voice' }}</span>
                  </button>
                  <button type="button" class="ai-lang-pill-btn" (click)="toggleAiFeeLang()" matTooltip="Switch Language">
                    <mat-icon>language</mat-icon>
                    <span>{{ aiFeeSpeechLang === 'hi-IN' ? 'हिंदी (Hindi)' : 'English' }}</span>
                  </button>
                </div>
                <div class="ai-footer-right">
                  @if (aiFeePromptText) {
                    <button type="button" class="ai-clear-btn" (click)="clearAiFee()">Clear</button>
                  }
                  <button
                    type="button"
                    class="ai-submit-action-btn"
                    [disabled]="!aiFeePromptText.trim()"
                    (click)="executeAiFeeCollection()">
                    <mat-icon>auto_awesome</mat-icon>
                    <span>Auto-Collect (फीस जमा करें)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        }

        <!-- Compact Counter KPI Summary Strip -->
        <div class="fee-kpi-grid">
          <div class="fee-kpi-card kpi-billed">
            <div class="fee-kpi-icon billed">
              <mat-icon>receipt_long</mat-icon>
            </div>
            <div class="fee-kpi-body">
              <span class="fee-kpi-label">Total Billed</span>
              <strong class="fee-kpi-value">₹{{ summaryTotalAmount | number:'1.0-0' }}</strong>
              <span class="fee-kpi-sub">{{ totalCount | number }} matching invoice(s)</span>
            </div>
          </div>

          <div class="fee-kpi-card kpi-collected">
            <div class="fee-kpi-icon collected">
              <mat-icon>check_circle</mat-icon>
            </div>
            <div class="fee-kpi-body">
              <span class="fee-kpi-label">Collected Amount</span>
              <strong class="fee-kpi-value green-val">₹{{ summaryPaidAmount | number:'1.0-0' }}</strong>
              <span class="fee-kpi-sub">{{ collectionPercent }}% recovery rate</span>
            </div>
          </div>

          <div class="fee-kpi-card kpi-due">
            <div class="fee-kpi-icon due">
              <mat-icon>account_balance_wallet</mat-icon>
            </div>
            <div class="fee-kpi-body">
              <span class="fee-kpi-label">Pending Balance Due</span>
              <strong class="fee-kpi-value red-val">₹{{ summaryDueAmount | number:'1.0-0' }}</strong>
              <span class="fee-kpi-sub">Excluding cancelled invoices</span>
            </div>
          </div>

          <div class="fee-kpi-card kpi-pending" (click)="applyQuickStatus(selectedStatusFilter === 'Unpaid' ? '' : 'Unpaid')" matTooltip="Click to toggle Unpaid / Partial invoices">
            <div class="fee-kpi-icon pending">
              <mat-icon>pending_actions</mat-icon>
            </div>
            <div class="fee-kpi-body">
              <span class="fee-kpi-label">Pending / Overdue</span>
              <strong class="fee-kpi-value amber-val">{{ summaryPendingCount | number }}</strong>
              <span class="fee-kpi-sub">{{ selectedStatusFilter === 'Unpaid' ? 'Filter Active (Click to Clear)' : 'Click to filter unpaid' }}</span>
            </div>
          </div>
        </div>

        <mat-card #feeInvoicesTableSection class="table-card mat-elevation-z2">
          <!-- 1-Click Quick Status Pills -->
          <div class="quick-status-bar">
            <div class="quick-status-pills">
              <span class="qsb-label">
                <mat-icon>bolt</mat-icon>
                Quick View:
              </span>
              <button type="button" class="qsb-pill" [class.active]="!selectedStatusFilter && !siblingsOnlyFilter && !suspendedOnlyFilter" (click)="applyQuickStatus('')">
                All Invoices
              </button>
              <button type="button" class="qsb-pill pending-pill" [class.active]="selectedStatusFilter === 'Unpaid'" (click)="applyQuickStatus('Unpaid')">
                Pending &amp; Partial
              </button>
              <button type="button" class="qsb-pill overdue-pill" [class.active]="selectedStatusFilter === 'Overdue'" (click)="applyQuickStatus('Overdue')">
                Overdue
              </button>
              <button type="button" class="qsb-pill paid-pill" [class.active]="selectedStatusFilter === 'Paid'" (click)="applyQuickStatus('Paid')">
                Paid
              </button>
              <button type="button" class="qsb-pill cancelled-pill" [class.active]="selectedStatusFilter === 'Cancelled'" (click)="applyQuickStatus('Cancelled')">
                Cancelled
              </button>
              <span class="qsb-divider"></span>
              <button
                type="button"
                class="qsb-pill siblings-pill"
                [class.active]="siblingsOnlyFilter"
                (click)="toggleSiblingsOnly()"
                [matTooltip]="siblingStudentCount + ' sibling student(s) across ' + siblingFamilyCount + ' families (' + siblingInvoiceCount + ' matching invoice(s)) — Click to group all family siblings together'">
                <mat-icon class="qsb-sib-icon">family_restroom</mat-icon>
                <span>Siblings</span>
                <span class="qsb-sib-count">{{ siblingStudentCount }}</span>
              </button>
              <button
                type="button"
                class="qsb-pill suspended-pill"
                [class.active]="suspendedOnlyFilter"
                (click)="toggleSuspendedOnly()"
                [matTooltip]="suspendedStudentCount + ' suspended student(s) (' + suspendedInvoiceCount + ' invoice(s)) — Click to see suspended students & exact pending months'">
                <mat-icon class="qsb-susp-icon">pause_circle</mat-icon>
                <span>Suspended</span>
                <span class="qsb-susp-count">{{ suspendedStudentCount }}</span>
              </button>
              @if (siblingsOnlyFilter) {
                <span class="qsb-sib-meta">
                  Grouped by Family · {{ siblingFamilyCount }} Families · {{ totalCount }} Invoices
                </span>
              }
              @if (suspendedOnlyFilter) {
                <span class="qsb-susp-meta">
                  Suspended List · {{ suspendedStudentCount }} Student(s) · {{ totalCount }} Invoices
                </span>
              }
              <span class="qsb-divider"></span>
              <button
                type="button"
                class="qsb-pill current-year-pill"
                [class.active]="isCurrentYearModeActive"
                (click)="setBillingCutoffMode('currentYear')"
                [matTooltip]="'Show all created months of ' + currentIstYear + ' automatically on dashboard & table'">
                <mat-icon class="qsb-cy-icon">calendar_today</mat-icon>
                <span>{{ currentIstYear }} (All Created)</span>
              </button>
              <button
                type="button"
                class="qsb-pill cutoff-pill"
                [class.active]="isTillCurrentMonthActive"
                (click)="setBillingCutoffMode('tillCurrent')"
                [matTooltip]="'Show invoices due up to ' + currentIstMonthLabel + ' (includes prior arrears, hides upcoming future Auto-Pilot bills)'">
                <mat-icon class="qsb-cut-icon">event_available</mat-icon>
                <span>Due Till {{ effectiveCutoffLabel || currentIstMonthLabel }}</span>
              </button>
              <button
                type="button"
                class="qsb-pill future-pill"
                [class.active]="isIncludeAllPeriodsActive"
                (click)="setBillingCutoffMode('all')"
                [matTooltip]="hiddenFutureInvoiceCount > 0 ? (hiddenFutureInvoiceCount + ' future invoice(s) totaling ₹' + hiddenFutureDueAmount + ' exist after ' + (effectiveCutoffLabel || currentIstMonthLabel) + ' — Click to include All') : 'Show all years & upcoming generated invoices'">
                <mat-icon class="qsb-fut-icon">update</mat-icon>
                <span>All Years &amp; Upcoming</span>
                @if (hiddenFutureInvoiceCount > 0) {
                  <span class="qsb-fut-count">+{{ hiddenFutureInvoiceCount }}</span>
                }
              </button>
              <button
                type="button"
                class="qsb-pill qsb-year-wrap"
                [matMenuTriggerFor]="billingYearMenu"
                matTooltip="Switch Billing Calendar Year">
                <mat-icon class="qsb-yr-ic">date_range</mat-icon>
                <span>{{ selectedYearFilter ? ('Year: ' + selectedYearFilter) : 'All Years' }}</span>
                <mat-icon class="qsb-yr-ic">expand_more</mat-icon>
              </button>
              <mat-menu #billingYearMenu="matMenu">
                <button mat-menu-item (click)="applyQuickYear(null)">
                  <mat-icon>{{ !selectedYearFilter ? 'check' : 'calendar_view_day' }}</mat-icon>
                  <span>All Years (Arrears + Current)</span>
                </button>
                @for (yr of billingYearOptions; track yr) {
                  <button mat-menu-item (click)="applyQuickYear(yr)">
                    <mat-icon>{{ selectedYearFilter === yr ? 'check' : 'calendar_today' }}</mat-icon>
                    <span>Year {{ yr }}@if (yr === currentIstYear) { (Current) }</span>
                  </button>
                }
              </mat-menu>
              <button
                type="button"
                class="qsb-pill ledger-print-pill"
                [disabled]="printingStudentLedger"
                (click)="printStudentLedgerQuick()"
                matTooltip="Print detailed month-wise Student Fee Ledger (Applied Fee Heads + Paid Receipts) for parents">
                <mat-icon class="qsb-lp-icon">print</mat-icon>
                <span>{{ printingStudentLedger ? 'Preparing Print...' : 'Student Ledger Print' }}</span>
              </button>
              @if (priorYearArrearCount > 0 && selectedYearFilter === currentIstYear && !selectedMonthFilter) {
                <button
                  type="button"
                  class="qsb-prior-arrear-pill"
                  (click)="setBillingCutoffMode('all')"
                  matTooltip="Previous year unpaid arrear bills exist — Click to show All Years together">
                  ⚠ {{ priorYearArrearCount }} Prior-Year Due (₹{{ priorYearArrearAmount | number:'1.0-0' }}) &middot; View All
                </button>
              }
              @if (hiddenFutureInvoiceCount > 0 && isTillCurrentMonthActive) {
                <button
                  type="button"
                  class="qsb-fut-meta"
                  (click)="setBillingCutoffMode('all')"
                  matTooltip="Click to view hidden future Auto-Pilot invoice(s)">
                  {{ hiddenFutureInvoiceCount }} Future (₹{{ hiddenFutureDueAmount | number:'1.0-0' }}) Hidden · Show All
                </button>
              }
            </div>
          </div>

          <!-- Smart Reactive Filter Toolbar -->
          <form [formGroup]="invoiceFilterForm" class="filter-toolbar">
            <mat-form-field appearance="outline" class="search-field">
              <mat-icon matPrefix class="search-prefix-icon">search</mat-icon>
              <mat-label>Search Student, Guardian, Mobile, Roll, Class...</mat-label>
              <input
                matInput
                formControlName="searchTerm"
                (input)="syncFiltersFromForm(); onSearchInput()"
                (keyup.enter)="syncFiltersFromForm(); onSearch()"
                placeholder="e.g. Ayansh, Dablu Paswan, 8709109855, Play Group A, INV-2026..."
                />
              @if (invoiceFilterForm.get('searchTerm')?.value) {
                <button type="button" matSuffix (click)="invoiceFilterForm.patchValue({ searchTerm: '' }); syncFiltersFromForm(); onSearch()" aria-label="Clear" mat-icon-button>
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>
            <mat-form-field appearance="outline" class="status-filter">
              <mat-label>Status Filter</mat-label>
              <mat-select formControlName="status" (selectionChange)="syncFiltersFromForm(); onFilterChange()">
                <mat-option value="">All Statuses</mat-option>
                <mat-option value="Unpaid">Pending &amp; Partial Dues</mat-option>
                <mat-option value="Pending">Pending Only</mat-option>
                <mat-option value="Partial">Partial Dues</mat-option>
                <mat-option value="Overdue">Overdue Dues</mat-option>
                <mat-option value="Paid">Fully Paid</mat-option>
                <mat-option value="Cancelled">Cancelled</mat-option>
              </mat-select>
            </mat-form-field>
            @if (hasSchoolModule) {
              <mat-form-field appearance="outline" class="class-filter">
                <mat-label>Filter by School Class</mat-label>
                <mat-select formControlName="classId" (selectionChange)="onClassFilterChange()" panelClass="class-filter-panel">
                  <mat-option value="">All School Classes</mat-option>
                  @for (c of schoolClasses; track c) {
                    <mat-option [value]="c.id">
                      🏫 {{ c.name }} {{ c.code ? '(' + c.code + ')' : '' }}
                    </mat-option>
                  }
                </mat-select>
              </mat-form-field>
              @if (availableSectionsForClass.length > 0) {
                <mat-form-field appearance="outline" class="section-filter">
                  <mat-label>Section</mat-label>
                  <mat-select formControlName="sectionId" (selectionChange)="syncFiltersFromForm(); onFilterChange()">
                    <mat-option value="">All Sections</mat-option>
                    @for (sec of availableSectionsForClass; track sec.id) {
                      <mat-option [value]="sec.id">Section {{ sec.name }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              }
            }
            @if (hasCoachingModule) {
              <mat-form-field appearance="outline" class="batch-filter">
                <mat-label>Filter by Coaching Batch</mat-label>
                <mat-select formControlName="batchId" (selectionChange)="syncFiltersFromForm(); onFilterChange()" panelClass="batch-filter-panel">
                  <mat-option value="">All Coaching Batches</mat-option>
                  @for (b of (selectedClassFilter ? getBatchesForClass(selectedClassFilter) : batches); track b) {
                    <mat-option [value]="b.id">
                      🎯 {{ b.name }}{{ b.className ? ' [' + b.className + ']' : '' }}
                    </mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" class="date-range-filter" [matTooltip]="'Filter invoices due on or after this date'">
              <mat-label>Due From</mat-label>
              <input matInput [matDatepicker]="barFromPicker" formControlName="dueFromDate" placeholder="DD/MM/YYYY" (click)="barFromPicker.open()" (dateChange)="onDateRangeChange()" />
              <mat-datepicker-toggle matIconSuffix [for]="barFromPicker"></mat-datepicker-toggle>
              <mat-datepicker #barFromPicker></mat-datepicker>
            </mat-form-field>

            <mat-form-field appearance="outline" class="date-range-filter" [matTooltip]="'Filter invoices due on or before this date (e.g. 31/12/2026 for Apr–Dec)'">
              <mat-label>Due To</mat-label>
              <input matInput [matDatepicker]="barToPicker" formControlName="dueToDate" placeholder="DD/MM/YYYY" (click)="barToPicker.open()" (dateChange)="onDateRangeChange()" />
              <mat-datepicker-toggle matIconSuffix [for]="barToPicker"></mat-datepicker-toggle>
              <mat-datepicker #barToPicker></mat-datepicker>
            </mat-form-field>

            <button type="button" mat-stroked-button color="primary" class="adv-filter-btn" (click)="openAdvancedFilterDialog()" matTooltip="Open Advanced Search & Filter Popup">
              <mat-icon>tune</mat-icon>
              <span>Advanced Filters{{ activeAdvancedFilterCount > 0 ? ' (' + activeAdvancedFilterCount + ')' : '' }}</span>
            </button>
            @if (hasActiveInvoiceFilters) {
              <button type="button" mat-stroked-button class="clear-filters-btn" (click)="resetInvoiceFilters()" matTooltip="Clear all filters">
                <mat-icon>filter_alt_off</mat-icon>
                <span>Reset</span>
              </button>
            }
          </form>
          @if (selectedStudentIdFilter || selectedRollNumberFilter || selectedBillingCycleFilter || selectedMonthFilter || (selectedYearFilter && selectedYearFilter !== currentIstYear) || dueFromFilter || dueToFilter) {
            <div class="adv-active-chips-bar" style="display:flex;flex-wrap:wrap;gap:8px;padding:0 16px 12px;align-items:center;">
              @if (selectedStudentIdFilter) {
                <button
                  type="button"
                  (click)="goBackToSource()"
                  style="display:inline-flex;align-items:center;gap:5px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:16px;padding:4px 12px;font-size:0.8rem;font-weight:700;cursor:pointer;transition:all 0.15s ease;"
                  [matTooltip]="'Return to ' + returnSourceLabel">
                  <mat-icon style="font-size:16px;width:16px;height:16px;line-height:16px;">arrow_back</mat-icon>
                  <span>Back to {{ returnSourceLabel }}</span>
                </button>
                <span style="display:inline-flex;align-items:center;gap:6px;background:#f0fdfa;color:#0f766e;border:1px solid #99f6e4;border-radius:16px;padding:4px 10px;font-size:0.8rem;font-weight:700;">
                  <span>👤 Student: {{ selectedStudentNameFilter || 'Selected Student' }}</span>
                  <button
                    type="button"
                    (click)="clearStudentIdFilter()"
                    style="border:none;background:#ccfbf1;color:#0f766e;border-radius:50%;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;line-height:1;padding:0;"
                    matTooltip="Show all students">
                    ×
                  </button>
                </span>
              }
              @if (selectedRollNumberFilter) {
                <span style="background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe;border-radius:16px;padding:3px 10px;font-size:0.78rem;font-weight:600;">
                  Roll: {{ selectedRollNumberFilter }}
                </span>
              }
              @if (selectedBillingCycleFilter) {
                <span style="background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;border-radius:16px;padding:3px 10px;font-size:0.78rem;font-weight:600;">
                  Cycle: {{ selectedBillingCycleFilter | titlecase }}
                </span>
              }
              @if (selectedMonthFilter || (selectedYearFilter && selectedYearFilter !== currentIstYear)) {
                <span style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;border-radius:16px;padding:3px 10px;font-size:0.78rem;font-weight:600;">
                  Period: {{ selectedMonthFilter ? getMonthShortName(selectedMonthFilter) : 'All Months' }} {{ selectedYearFilter || '' }}
                </span>
              }
              @if (dueFromFilter || dueToFilter) {
                <span style="display:inline-flex;align-items:center;gap:6px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:16px;padding:3px 10px;font-size:0.78rem;font-weight:700;">
                  <span>Range: {{ dueFromFilter || 'Start' }} &rarr; {{ dueToFilter || 'End' }}</span>
                  <button
                    type="button"
                    (click)="clearDateRangeFilter()"
                    style="border:none;background:#dbeafe;color:#1e40af;border-radius:50%;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;line-height:1;padding:0;"
                    matTooltip="Clear Date Range">
                    ×
                  </button>
                </span>
              }
            </div>
          }
          <!-- Data Table -->
          <mat-card-content class="table-container">
            <table mat-table appResizableTable [dataSource]="invoices" matSort (matSortChange)="onSortChange($event)" class="full-width">
              <ng-container matColumnDef="select">
                <th mat-header-cell *matHeaderCellDef class="select-col">
                  <mat-checkbox
                    (change)="toggleAllVisibleRows($event)"
                    [checked]="isAllSelected()"
                    [indeterminate]="isSomeSelected()"
                    [disabled]="!hasSelectableRows()"
                    matTooltip="Select all pending on this page"
                    color="primary">
                  </mat-checkbox>
                </th>
                <td mat-cell *matCellDef="let inv" class="select-col">
                  @if (canSelectInvoice(inv)) {
                    <mat-checkbox
                      (click)="$event.stopPropagation()"
                      (change)="toggleInvoiceSelection(inv)"
                      [checked]="isInvoiceSelected(inv)"
                      [disabled]="isInvoiceDisabled(inv)"
                      [matTooltip]="getSelectTooltip(inv)"
                      color="primary">
                    </mat-checkbox>
                  }
                </td>
              </ng-container>
              <ng-container matColumnDef="invoiceNumber">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="invoiceNumber">Invoice No</th>
                <td mat-cell *matCellDef="let inv">
                  <div class="inv-no-cell">
                    <strong>{{ inv.invoiceNumber }}</strong>
                    @if (inv.studentJoiningDate) {
                      <div class="inv-doj-meta" matTooltip="Student Date of Joining (DOJ)">
                        DOJ: <span [appIstDatetime]="inv.studentJoiningDate" format="date"></span>
                      </div>
                    }
                    @if (inv.createdAt) {
                      <div class="inv-created-meta" matTooltip="Invoice Created Date &amp; Time (IST)">
                        <span [appIstDatetime]="inv.createdAt" format="shortDatetime"></span>
                      </div>
                    }
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="studentName">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="studentName">Student</th>
                <td mat-cell *matCellDef="let inv">
                  <div class="st-cell">
                    <span class="st-name-text">
                      <span
                        class="st-name-clickable"
                        (click)="openEditStudentDialog(inv)"
                        matTooltip="Click to edit student details">
                        {{ inv.studentName }}
                      </span>
                      <small class="st-roll-text" *ngIf="inv.rollNumber">({{ inv.rollNumber }})</small>
                      @if (inv.siblingDiscountPercent && inv.siblingDiscountPercent > 0) {
                        <span class="inv-sib-disc-pill" matTooltip="Sibling Fee Concession Applied">🎁 {{ inv.siblingDiscountPercent }}% Sibling</span>
                      }
                    </span>
                    @if (inv.parentName || inv.parentWhatsAppPhone) {
                      <div class="st-guardian-meta">
                        @if (inv.parentName) {
                          <span class="st-guardian-name" matTooltip="Guardian / Parent">{{ inv.parentName }}</span>
                        }
                        @if (inv.parentWhatsAppPhone) {
                          <span class="st-guardian-phone" matTooltip="Parent Mobile / WhatsApp">{{ inv.parentName ? '• ' : '' }}{{ inv.parentWhatsAppPhone }}</span>
                        }
                      </div>
                    }
                    @if (inv.siblingsInfo && inv.siblingsInfo.length > 0) {
                      <div class="inv-sibling-family-badge" (click)="openCombinedFamilyDemandBill(inv); $event.stopPropagation()" matTooltip="Click to view / print Combined Family Demand Bill for all siblings">
                        <span class="fam-txt">
                          👨‍👩‍👧‍👦 <strong>Sibling:</strong>
                          @for (sib of inv.siblingsInfo; track sib.studentId; let isLast = $last) {
                            <strong>{{ sib.studentName }}</strong> ({{ sib.className || sib.batchName || 'Gen' }}: ₹{{ sib.balanceDue | number:'1.0-0' }}){{ !isLast ? ', ' : '' }}
                          }
                          @if (inv.familyTotalDue && inv.familyTotalDue > 0) {
                            <span class="fam-tot-pill">• Family Total: ₹{{ inv.familyTotalDue | number:'1.0-0' }}</span>
                          }
                        </span>
                      </div>
                    }
                    @if (inv.studentAdvanceBalance && inv.studentAdvanceBalance > 0) {
                      <div class="inv-adv-credit-pill" (click)="openStudentLedger(inv.studentId); $event.stopPropagation()" matTooltip="Student Advance Credit (auto-adjusts in upcoming invoices via FIFO)">
                        💰 Advance Credit: <strong>₹{{ inv.studentAdvanceBalance | number:'1.0-0' }}</strong>
                      </div>
                    }
                    @if (inv.isStudentSuspended) {
                      <div class="inv-suspended-pill"
                        [matTooltip]="'Temporarily Suspended (' + (inv.suspensionReason || 'Hold') + ')' + (inv.suspendedFromDate ? ' since ' + (inv.suspendedFromDate | date:'dd MMM yyyy':'Asia/Kolkata') : '') + (inv.suspensionRemarks ? ' · ' + inv.suspensionRemarks : '')">
                        ⏸️ SUSPENDED · {{ inv.suspensionReason || 'Hold' }}
                        @if (inv.suspendedFromDate) {
                          <span class="susp-date">({{ inv.suspendedFromDate | date:'dd MMM':'Asia/Kolkata' }})</span>
                        }
                      </div>
                    }
                    @if (inv.unpaidMonthCount && inv.unpaidMonthCount > 0 && (inv.isStudentSuspended || inv.unpaidMonthCount > 1)) {
                      <div class="inv-unpaid-months-pill" (click)="openStudentLedger(inv.studentId); $event.stopPropagation()" matTooltip="Click to open complete month-wise passbook ledger">
                        <div class="um-head">
                          <span class="um-count-tag">📅 {{ inv.unpaidMonthCount }} {{ inv.unpaidMonthCount === 1 ? 'Month' : 'Months' }} Due</span>
                          <span class="um-arrow">Ledger ›</span>
                        </div>
                        @if (inv.unpaidMonthsSummary) {
                          <div class="um-range">{{ formatUnpaidMonthsRange(inv.unpaidMonthsSummary) }}</div>
                        }
                      </div>
                    }
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="batchName">
                <th mat-header-cell *matHeaderCellDef>Class &amp; Batch</th>
                <td mat-cell *matCellDef="let inv">
                  <div class="academic-enrollment-cell">
                    @if (inv.rollNumber) {
                      <div class="academic-roll-label" style="font-size: 0.74rem; font-weight: 600; color: #475569; margin-bottom: 3px; white-space: nowrap;">
                        Roll No: {{ inv.rollNumber }}
                      </div>
                    }
                    @if (inv.className) {
                      <div class="academic-row school-row" matTooltip="Billed School Class">
                        <span class="badge-icon">🏫</span>
                        <span class="academic-val">{{ inv.className }}@if (inv.sectionName) {
                          <span class="sec-tag"> ({{ inv.sectionName }})</span>
                        }</span>
                      </div>
                    }
                    @if (inv.isPromoted && inv.currentClassName && inv.className && inv.currentClassName !== inv.className) {
                      <div class="academic-row current-class-row" matTooltip="Student Promoted to higher class">
                        <span class="badge-icon">🚀</span>
                        <span class="academic-val">Now in {{ inv.currentClassName }}@if (inv.currentSectionName) {
                          <span class="sec-tag"> ({{ inv.currentSectionName }})</span>
                        }</span>
                      </div>
                    }
                    @if (inv.batchName) {
                      <div class="academic-row batch-row" matTooltip="Enrolled Coaching Batch">
                        <span class="badge-icon">🎯</span>
                        <span class="academic-val">{{ inv.batchName }}</span>
                      </div>
                    }
                    @if (!inv.className && !inv.batchName) {
                      <div class="text-muted" style="font-size: 0.8rem;">
                        Unassigned
                      </div>
                    }
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="title">
                <th mat-header-cell *matHeaderCellDef class="col-billing-head">Billing Period / Heads</th>
                <td mat-cell *matCellDef="let inv" class="col-billing-head">
                  <div class="billing-head-container">
                    <span class="period-badge" (click)="openInvoiceBreakdown(inv)">
                      <mat-icon class="period-icon">calendar_month</mat-icon>
                      <span class="period-single-line">{{ inv.title }}</span>
                    </span>
                    @if (inv.items && inv.items.length > 0) {
                      <div class="mini-heads-row">
                        @if (getSortedInvoiceItems(inv.items); as sortedItems) {
                          @for (it of sortedItems.slice(0, 3); track it) {
                            <span
                              class="mini-head-chip clickable-head-chip"
                              [ngClass]="getHeadChipClass(it.headName)"
                              [matTooltip]="it.headName + ': ₹' + (it.amount | number:'1.0-0')"
                              (click)="openInvoiceBreakdown(inv)">
                              <span class="chip-title-part">{{ cleanHeadName(it.headName, inv.className) }}:</span>
                              <strong class="chip-amt-part">₹{{ it.amount | number:'1.0-0' }}</strong>
                            </span>
                          }
                          @if (sortedItems.length > 3) {
                            <button
                              type="button"
                              class="mini-head-breakdown-btn more-heads-pill"
                              (click)="openInvoiceBreakdown(inv); $event.stopPropagation()">
                              <mat-icon class="more-ic">receipt_long</mat-icon>
                              <span>+{{ sortedItems.length - 3 }} More &bull; Breakdown</span>
                            </button>
                          }
                          @if (sortedItems.length <= 3 && sortedItems.length > 0) {
                            <button
                              type="button"
                              class="mini-head-breakdown-btn view-breakdown-pill"
                              (click)="openInvoiceBreakdown(inv); $event.stopPropagation()">
                              <mat-icon class="more-ic">receipt_long</mat-icon>
                              <span>Breakdown</span>
                            </button>
                          }
                        }
                      </div>
                    }
                    @if (inv.cancellationReason) {
                      <div class="inv-audit-pill" [matTooltip]="inv.cancellationReason">
                        <mat-icon class="audit-icon">info</mat-icon>
                        <span class="audit-text">{{ inv.cancellationReason }}</span>
                      </div>
                    }
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="totalAmount">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="totalAmount" class="text-right">Fee (₹)</th>
                <td mat-cell *matCellDef="let inv" class="text-right">₹{{ inv.totalAmount | number:'1.2-2' }}</td>
              </ng-container>
              <ng-container matColumnDef="paidAmount">
                <th mat-header-cell *matHeaderCellDef class="text-right">Paid (₹)</th>
                <td mat-cell *matCellDef="let inv" class="text-right amount-paid">₹{{ inv.paidAmount | number:'1.2-2' }}</td>
              </ng-container>
              <ng-container matColumnDef="dueAmount">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="dueAmount" class="text-center">Balance Due (₹)</th>
                <td mat-cell *matCellDef="let inv" class="text-center">
                  @if (inv.cancellationReason && inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                    <span class="waived-due-pill" [matTooltip]="inv.cancellationReason">₹0.00 (Waived)</span>
                  }
                  @if (!inv.cancellationReason || !inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                    @if (inv.status !== 'Cancelled') {
                      <div class="balance-due-stack">
                        @if (inv.dueAmount > 0 || (inv.studentTotalDue || 0) > 0 || (inv.familyTotalDue || 0) > 0) {
                          <button
                            type="button"
                            class="balance-due-link"
                            [class.is-zero]="inv.dueAmount <= 0"
                            (click)="openDueBalanceSummary(inv); $event.stopPropagation()"
                            matTooltip="Click to view full arrears (Previous + Current) &amp; Sibling Combined Dues">
                            <span>₹{{ inv.dueAmount | number:'1.2-2' }}</span>
                            <mat-icon class="due-link-ic">open_in_new</mat-icon>
                          </button>
                        } @else {
                          <strong class="amount-due is-zero">₹0.00</strong>
                        }
                        @if (hasPreviousMonthsArrears(inv)) {
                          <button
                            type="button"
                            class="due-combo-pill all-months-pill"
                            (click)="openDueReceiptModal(inv); $event.stopPropagation()"
                            matTooltip="Includes previous pending months + current month for this student. Click for full breakdown">
                            Arrear Dues: ₹{{ inv.studentTotalDue | number:'1.0-0' }}
                          </button>
                        }
                        @if (hasExtraFamilyDue(inv)) {
                          <button
                            type="button"
                            class="due-combo-pill family-pill"
                            (click)="openCombinedFamilyDemandBill(inv); $event.stopPropagation()"
                            matTooltip="Combined dues of student + siblings. Click for Family Demand Bill">
                            👨‍👩‍👧‍👦 Family: ₹{{ inv.familyTotalDue | number:'1.0-0' }}
                          </button>
                        }
                      </div>
                    }
                    @if (inv.status === 'Cancelled') {
                      <span class="cancelled-due" matTooltip="Invoice cancelled (no dues payable)">₹0.00</span>
                    }
                  }
                </td>
              </ng-container>
              <ng-container matColumnDef="dueDate">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="dueDate" class="col-due-date">Due Date</th>
                <td mat-cell *matCellDef="let inv" class="col-due-date">
                  <span class="due-date-pill">{{ inv.dueDate | date:'dd-MMM-yyyy' }}</span>
                </td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef mat-sort-header="status" class="text-center">Status</th>
                <td mat-cell *matCellDef="let inv" class="text-center">
                  @if (inv.cancellationReason && inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                    <span
                      class="status-badge settled"
                      [matTooltip]="inv.cancellationReason"
                      [matTooltipPosition]="'above'">
                      Settled (Waived)
                    </span>
                  }
                  @if (!inv.cancellationReason || !inv.cancellationReason.includes('[BALANCE WAIVED & SETTLED]')) {
                    <span
                      [class]="'status-badge ' + inv.status.toLowerCase()"
                      [matTooltip]="inv.status === 'Cancelled' ? ('Cancelled' + (inv.cancelledAt ? ' on ' + (inv.cancelledAt | date:'mediumDate') : '') + (inv.cancellationReason ? ' | Reason: ' + inv.cancellationReason : '')) : ''"
                      [matTooltipPosition]="'above'">
                      {{ inv.status }}
                    </span>
                  }
                </td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef class="text-center col-actions">
                  <mat-icon class="col-header-action-icon" matTooltip="Actions">settings</mat-icon>
                </th>
                <td mat-cell *matCellDef="let inv" class="text-center col-actions">
                  <div class="smart-action-group">
                    @if (inv.dueAmount > 0 && inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                      <button
                        type="button"
                        class="btn-quick-collect"
                        (click)="openCollectFeeModal(inv); $event.stopPropagation()"
                        matTooltip="Collect Fee Now (FIFO Settlement)">
                        <mat-icon>payments</mat-icon>
                        <span>Collect</span>
                      </button>
                    }
                    @if (inv.status === 'Paid' && !isKitOrInventoryInvoice(inv)) {
                      <button
                        type="button"
                        class="btn-quick-receipt"
                        (click)="openReceiptForInvoice(inv); $event.stopPropagation()"
                        matTooltip="View &amp; Print Payment Receipt">
                        <mat-icon>receipt</mat-icon>
                        <span>Receipt</span>
                      </button>
                    }
                    <!-- 3-Dots Action Menu Trigger -->
                    <button
                      disableRipple
                      [matMenuTriggerFor]="actionMenu"
                      class="btn-more-dots"
                      matTooltip="Options & Actions"
                      aria-label="Actions Menu" mat-icon-button>
                      <mat-icon>more_vert</mat-icon>
                    </button>
                    <!-- 3-Dots Menu (Lazy rendered by Angular Material) -->
                    <mat-menu #actionMenu="matMenu" xPosition="before" class="smart-fees-menu">
                      <!-- View Fee Heads Breakdown -->
                      <button
                        mat-menu-item
                        (click)="openInvoiceBreakdown(inv)">
                        <mat-icon class="menu-icon-blue">format_list_bulleted</mat-icon>
                        <span>View Fee Heads Breakdown (फीस विवरण)</span>
                      </button>
                      <!-- Collect Fee -->
                      @if (inv.dueAmount > 0 && inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openCollectFeeModal(inv)">
                          <mat-icon class="menu-icon-blue">payments</mat-icon>
                          <span>Collect Fee (फीस जमा करें)</span>
                        </button>
                      }
                      <!-- Deposit Advance Fee (when current invoice is Paid / ₹0 due) -->
                      @if (inv.dueAmount <= 0 && inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openCollectFeeModal(inv)">
                          <mat-icon class="menu-icon-emerald">account_balance_wallet</mat-icon>
                          <span>Deposit Advance Fee (अग्रिम फीस जमा)</span>
                        </button>
                      }
                      <!-- Pay via Dynamic UPI QR -->
                      @if (inv.dueAmount > 0 && inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openUpiPaymentModal(inv)">
                          <mat-icon class="menu-icon-emerald">qr_code_2</mat-icon>
                          <span>Pay via Dynamic UPI QR</span>
                        </button>
                      }
                      <!-- Due Receipt / Demand Notice -->
                      @if (inv.dueAmount > 0 && inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openDueReceiptModal(inv)">
                          <mat-icon class="menu-icon-amber">receipt_long</mat-icon>
                          <span>Print Due Slip (बकाया पर्ची)</span>
                        </button>
                      }
                      <button
                        mat-menu-item
                        (click)="openEditStudentDialog(inv)">
                        <mat-icon class="menu-icon-blue">manage_accounts</mat-icon>
                        <span>Edit Student Details</span>
                      </button>
                      <!-- Combined Family Demand Bill (Siblings) -->
                      @if (inv.siblingsInfo && inv.siblingsInfo.length > 0 && inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openCombinedFamilyDemandBill(inv)">
                          <mat-icon class="menu-icon-blue">family_restroom</mat-icon>
                          <span>Combined Family Due Bill (भाई-बहन बकाया)</span>
                        </button>
                      }
                      <!-- View / Print Paid Receipt -->
                      @if (inv.status === 'Paid') {
                        <button
                          mat-menu-item
                          (click)="openReceiptForInvoice(inv)">
                          <mat-icon class="menu-icon-green">receipt</mat-icon>
                          <span>Print Payment Receipt (रसीद)</span>
                        </button>
                      }
                      <!-- Send WhatsApp Receipt / Reminder -->
                      @if (inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="sendReminder(inv)">
                          <mat-icon class="menu-icon-green">chat</mat-icon>
                          <span>{{ inv.dueAmount > 0 ? 'Send WhatsApp Due Notice' : 'Send WhatsApp Paid Receipt' }}</span>
                        </button>
                      }
                      <!-- Student Ledger / Passbook -->
                      <button
                        mat-menu-item
                        (click)="openStudentLedger(inv.studentId)">
                        <mat-icon class="menu-icon-rose">menu_book</mat-icon>
                        <span>Student Ledger & Passbook</span>
                      </button>
                      <!-- Student Ledger Print -->
                      <button
                        mat-menu-item
                        (click)="printStudentLedgerQuick(inv.studentId)">
                        <mat-icon style="color:#1e40af;">print</mat-icon>
                        <span>Student Ledger Print</span>
                      </button>
                      <!-- Resume Suspended Student -->
                      @if (inv.isStudentSuspended) {
                        <button
                          mat-menu-item
                          (click)="resumeSuspendedStudentFromFees(inv)">
                          <mat-icon class="menu-icon-green">play_circle</mat-icon>
                          <span>{{ (inv.studentTotalDue || inv.dueAmount || 0) <= 0 ? 'Dues Cleared — Resume Student' : 'Resume / Un-suspend Student' }}</span>
                        </button>
                      }
                      <!-- Edit / Add Fee Heads -->
                      @if (inv.status === 'Pending' && inv.paidAmount === 0) {
                        <button
                          mat-menu-item
                          (click)="openEditInvoiceModal(inv)">
                          <mat-icon class="menu-icon-purple">edit_note</mat-icon>
                          <span>Edit / Add Fee Heads</span>
                        </button>
                      }
                      <!-- Split Multi-Month Invoice into Separate Monthly Bills -->
                      @if (canSplitMultiMonthInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="splitInvoiceIntoMonthlyBills(inv)">
                          <mat-icon class="menu-icon-blue">call_split</mat-icon>
                          <span>Split into Monthly Bills ({{ parseMultiMonthRangeCount(inv.title) }} Mo)</span>
                        </button>
                      }
                      <!-- Add Extra Fee / Charge (+₹) on Paid / Partial Invoice -->
                      @if (inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv) && (inv.paidAmount > 0 || inv.status === 'Paid' || inv.status === 'Partial')) {
                        <button
                          mat-menu-item
                          (click)="openAddExtraFeeModal(inv)">
                          <mat-icon class="menu-icon-blue">post_add</mat-icon>
                          <span>Add Extra Fee / Charge (+₹)</span>
                        </button>
                      }
                      <!-- Apply Student Discount / Concession -->
                      @if (inv.status !== 'Cancelled' && inv.dueAmount > 0 && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openQuickWaiveFeeHeadDialog(inv)">
                          <mat-icon class="menu-icon-green">volunteer_activism</mat-icon>
                          <span>Waive / Remove Fee Heads</span>
                        </button>
                        <button
                          mat-menu-item
                          (click)="openStudentDiscountDialog(inv)">
                          <mat-icon class="menu-icon-green">redeem</mat-icon>
                          <span>Apply Discount / Concession</span>
                        </button>
                      }
                      <!-- Student Custom Fee Rates (Override Class Matrix) -->
                      @if (inv.status !== 'Cancelled' && !isKitOrInventoryInvoice(inv)) {
                        <button
                          mat-menu-item
                          (click)="openStudentFeeOverridesDialog(inv)">
                          <mat-icon style="color: #1d4ed8;">tune</mat-icon>
                          <span>Set Custom Fee Rates (₹ Override)</span>
                        </button>
                      }
                      <!-- Cancel Invoice -->
                      @if (inv.status === 'Pending' || inv.status === 'Partial') {
                        <mat-divider></mat-divider>
                        <button
                          mat-menu-item
                          class="cancel-menu-item"
                          (click)="confirmCancelInvoice(inv)">
                          <mat-icon class="menu-icon-red">cancel</mat-icon>
                          <span class="text-danger">Cancel Invoice (रद्द करें)</span>
                        </button>
                      }
                    </mat-menu>
                  </div>
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="displayedColumns; sticky: true"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
              <tr class="mat-row" *matNoDataRow>
                <td class="mat-cell empty-cell" [attr.colspan]="displayedColumns.length">
                  @if (!loading) {
                    <div class="empty-state">
                      <mat-icon class="empty-icon">payments</mat-icon>
                      <p>No fee invoices found matching your filter criteria.</p>
                    </div>
                  }
                </td>
              </tr>
            </table>
          </mat-card-content>
          <mat-paginator
            [length]="totalCount"
            [pageSize]="pageSize"
            [pageSizeOptions]="[5, 10, 20, 50, 100, 200, 500, 1000]"
            [pageIndex]="pageIndex"
            (page)="onPageChange($event)"
            showFirstLastButtons>
          </mat-paginator>
        </mat-card>
      }
    
      <!-- Online UPI Collections & Audit Card -->
      @if (currentActiveTab === 'upi') {
        <mat-card class="table-card mat-elevation-z2 upi-table-card">
          <!-- UPI Insights Bar -->
          <div class="upi-summary-strip">
            <div class="upi-summary-item">
              <div class="upi-item-icon">
                <mat-icon>account_balance_wallet</mat-icon>
              </div>
              <div class="upi-item-data">
                <span class="upi-data-label">Online UPI Records</span>
                <strong class="upi-data-val">{{ upiTotalCount }} Settlements</strong>
              </div>
            </div>
            <div class="upi-summary-item">
              <div class="upi-item-icon green-icon">
                <mat-icon>verified</mat-icon>
              </div>
              <div class="upi-item-data">
                <span class="upi-data-label">Gateway Cost</span>
                <strong class="upi-data-val green-text">₹0.00 (Zero Cost / NPCI Direct)</strong>
              </div>
            </div>
            <div class="upi-summary-item">
              <div class="upi-item-icon purple-icon">
                <mat-icon>sync</mat-icon>
              </div>
              <div class="upi-item-data">
                <span class="upi-data-label">Auto-Ledger Settlement</span>
                <strong class="upi-data-val">Instant FIFO &amp; Day Book Active</strong>
              </div>
            </div>
          </div>
          <!-- Filter Toolbar -->
          <div class="filter-toolbar">
            <mat-form-field appearance="outline" class="search-field">
              <mat-icon matPrefix class="search-prefix-icon">search</mat-icon>
              <mat-label>Search by 12-digit UTR, Student Name, Roll No, Receipt No...</mat-label>
              <input
                matInput
                [(ngModel)]="upiSearchTerm"
                (keyup.enter)="onUpiSearch()"
                placeholder="e.g. 529384920194, Mantosh, RCPT-2026..."
                />
              @if (upiSearchTerm) {
                <button matSuffix (click)="upiSearchTerm = ''; onUpiSearch()" aria-label="Clear" mat-icon-button>
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>
            <button class="btn-refresh-upi" (click)="loadOnlineUpiTransactions()" [disabled]="upiLoading" matButton="filled">
              <mat-icon [class.spin-icon]="upiLoading">refresh</mat-icon>
              <span>Refresh</span>
            </button>
          </div>
          <!-- UPI Transactions Table -->
          <mat-card-content class="table-container table-responsive">
            <table mat-table appResizableTable [dataSource]="upiTransactions" class="full-width upi-data-table">
              <ng-container matColumnDef="paymentDate">
                <th mat-header-cell *matHeaderCellDef>Date &amp; Time (IST)</th>
                <td mat-cell *matCellDef="let txn">
                  <span class="ist-date-cell" [appIstDatetime]="txn.paymentDate" format="datetime"></span>
                </td>
              </ng-container>
              <ng-container matColumnDef="receiptNumber">
                <th mat-header-cell *matHeaderCellDef>Receipt No</th>
                <td mat-cell *matCellDef="let txn">
                  <a class="rcpt-badge-link" (click)="openReceiptForUpiTxn(txn)" matTooltip="Click to view &amp; print official receipt">
                    <mat-icon class="link-icon">receipt</mat-icon>
                    <span>#{{ txn.receiptNumber }}</span>
                  </a>
                </td>
              </ng-container>
              <ng-container matColumnDef="studentName">
                <th mat-header-cell *matHeaderCellDef>Student Profile</th>
                <td mat-cell *matCellDef="let txn">
                  <div class="st-cell">
                    <span class="st-name-text">{{ txn.studentName }}</span>
                    <div class="st-sub-chips">
                      @if (txn.rollNumber) {
                        <span class="meta-tag roll-tag">Roll: {{ txn.rollNumber }}</span>
                      }
                      @if (txn.className || txn.batchName) {
                        <span class="meta-tag class-tag">{{ txn.className || txn.batchName }}</span>
                      }
                    </div>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="invoiceNumber">
                <th mat-header-cell *matHeaderCellDef>Invoice / Ref</th>
                <td mat-cell *matCellDef="let txn">
                  <span class="inv-ref-text">{{ txn.invoiceNumber || 'FIFO Settlement' }}</span>
                </td>
              </ng-container>
              <ng-container matColumnDef="amountPaid">
                <th mat-header-cell *matHeaderCellDef class="text-right">Amount Received</th>
                <td mat-cell *matCellDef="let txn" class="text-right">
                  <strong class="upi-paid-amt">₹{{ txn.amountPaid | number:'1.2-2' }}</strong>
                </td>
              </ng-container>
              <ng-container matColumnDef="upiRrn">
                <th mat-header-cell *matHeaderCellDef>12-Digit UTR / RRN</th>
                <td mat-cell *matCellDef="let txn">
                  @if (txn.upiRrn) {
                    <div class="utr-pill-wrap">
                      <code class="utr-code">{{ txn.upiRrn }}</code>
                      <button disableRipple class="utr-copy-btn" (click)="copyToClipboard(txn.upiRrn)" matTooltip="Copy UTR" mat-icon-button>
                        <mat-icon>content_copy</mat-icon>
                      </button>
                    </div>
                  }
                  @if (!txn.upiRrn) {
                    <span class="text-muted">-</span>
                  }
                </td>
              </ng-container>
              <ng-container matColumnDef="payerVpa">
                <th mat-header-cell *matHeaderCellDef>Payer / VPA</th>
                <td mat-cell *matCellDef="let txn">
                  <div class="payer-info-cell">
                    @if (txn.payerVpa) {
                      <span class="vpa-text">{{ txn.payerVpa }}</span>
                    }
                    @if (txn.payerPhone || txn.payerName) {
                      <small class="payer-sub">
                        {{ txn.payerName || '' }} {{ txn.payerPhone ? '(' + txn.payerPhone + ')' : '' }}
                      </small>
                    }
                    @if (!txn.payerVpa && !txn.payerPhone && !txn.payerName) {
                      <span class="text-muted">Bharat UPI Direct</span>
                    }
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef class="text-center">Settlement Status</th>
                <td mat-cell *matCellDef="let txn" class="text-center">
                  <span class="upi-status-badge verified" matTooltip="Settled to Branch Day Book &amp; P&L">
                    <mat-icon>check_circle</mat-icon>
                    <span>{{ txn.onlinePaymentStatus || 'Completed' }}</span>
                  </span>
                </td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef class="text-center col-actions">
                  <mat-icon class="col-header-action-icon" matTooltip="Actions">settings</mat-icon>
                </th>
                <td mat-cell *matCellDef="let txn" class="text-center col-actions">
                  <div class="smart-action-group">
                    <button
                      disableRipple
                      [matMenuTriggerFor]="upiActionMenu"
                      class="btn-more-dots"
                      matTooltip="Options &amp; Actions"
                      aria-label="UPI Actions Menu" mat-icon-button>
                      <mat-icon>more_vert</mat-icon>
                    </button>
                    <mat-menu #upiActionMenu="matMenu" xPosition="before" class="smart-fees-menu">
                      <!-- View / Print Receipt -->
                      <button mat-menu-item (click)="openReceiptForUpiTxn(txn)">
                        <mat-icon class="menu-icon-green">receipt</mat-icon>
                        <span>View &amp; Print E-Receipt (रसीद)</span>
                      </button>
                      <!-- Copy UTR / RRN -->
                      @if (txn.upiRrn) {
                        <button mat-menu-item (click)="copyToClipboard(txn.upiRrn)">
                          <mat-icon class="menu-icon-blue">content_copy</mat-icon>
                          <span>Copy 12-Digit UTR Ref</span>
                        </button>
                      }
                      <!-- Copy Receipt Number -->
                      @if (txn.receiptNumber) {
                        <button mat-menu-item (click)="copyToClipboard(txn.receiptNumber)">
                          <mat-icon class="menu-icon-purple">tag</mat-icon>
                          <span>Copy Receipt No</span>
                        </button>
                      }
                    </mat-menu>
                  </div>
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="upiDisplayedColumns; sticky: true"></tr>
              <tr mat-row *matRowDef="let row; columns: upiDisplayedColumns;"></tr>
              <tr class="mat-row" *matNoDataRow>
                <td class="mat-cell empty-cell" [attr.colspan]="upiDisplayedColumns.length">
                  @if (!upiLoading) {
                    <div class="empty-state">
                      <mat-icon class="empty-icon">qr_code_2</mat-icon>
                      <p>No online UPI transactions found matching the filter criteria.</p>
                    </div>
                  }
                </td>
              </tr>
            </table>
          </mat-card-content>
          <mat-paginator
            [length]="upiTotalCount"
            [pageSize]="upiPageSize"
            [pageSizeOptions]="[5, 10, 20, 50, 100, 200, 500, 1000]"
            [pageIndex]="upiPageIndex"
            (page)="onUpiPageChange($event)"
            showFirstLastButtons>
          </mat-paginator>
        </mat-card>
      }
    
      <!-- Floating Multi-Collect Action Bar -->
      @if (selectedInvoices.length > 0) {
        <div class="multi-collect-bar">
          <div class="bar-info-section">
            <div class="bar-left">
              <div class="badge-count" [matTooltip]="selectedInvoices.length + ' invoice(s) selected'">
                {{ selectedInvoices.length }}
              </div>
              <div class="selection-info">
                <span class="sel-title" [matTooltip]="selectedStudentName">
                  {{ selectedStudentName }}
                  <span class="sel-roll">(Roll #{{ selectedRollNumber }})</span>
                </span>
                <small class="sel-sub">{{ selectedInvoices.length }} {{ selectedInvoices.length === 1 ? 'Invoice' : 'Invoices' }} Selected</small>
              </div>
            </div>
            <div class="bar-center">
              <span class="total-label">Total to Collect</span>
              <strong class="total-amount">₹{{ totalSelectedDue | number:'1.2-2' }}</strong>
            </div>
          </div>
          <div class="bar-actions-section">
            <button class="btn-clear app-button-cancel" (click)="clearSelection()" matTooltip="Clear selected invoices" matButton="filled">
              <mat-icon class="clear-icon">close</mat-icon>
              <span class="clear-text">Clear</span>
            </button>
            <button class="btn-upi-multi" (click)="openMultiCollectUpiModal()" matTooltip="Collect payment via Dynamic UPI QR Code" matButton="filled">
              <mat-icon class="action-btn-icon">qr_code_2</mat-icon>
              <span class="action-btn-text">Pay via UPI QR</span>
            </button>
            <button class="btn-collect-multi" (click)="openMultiCollectModal()" matTooltip="Collect settlement payment for selected invoices" matButton="filled">
              <mat-icon class="action-btn-icon">payments</mat-icon>
              <span class="action-btn-text">Collect Fees</span>
              <span class="action-btn-amount">₹{{ totalSelectedDue | number:'1.2-2' }}</span>
            </button>
          </div>
        </div>
      }

      <!-- Floating Animated Quick Scroll Up / Down Dock -->
      <div
        class="scroll-fab-dock"
        [class.has-multi-bar]="selectedInvoices.length > 0"
        aria-label="Quick page scroll controls">
        <button
          type="button"
          class="scroll-fab-btn up-btn"
          [class.active-dir]="canScrollUp"
          (click)="scrollPageToTop()"
          matTooltip="Scroll Up to Top">
          <mat-icon>keyboard_double_arrow_up</mat-icon>
        </button>
        <span class="scroll-fab-divider"></span>
        <button
          type="button"
          class="scroll-fab-btn down-btn"
          [class.active-dir]="canScrollDown"
          (click)="scrollToPageBottom()"
          matTooltip="Scroll Down to Grid Bottom">
          <mat-icon>keyboard_double_arrow_down</mat-icon>
        </button>
      </div>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .fees-wrapper {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .header-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 16px;
      h2 { margin: 0; font-size: 1.5rem; color: #1976d2; font-weight: 700; }
      p { margin: 4px 0 0 0; color: #666; font-size: 0.9rem; }
    }
    .header-action-buttons {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;

      .header-action-pill {
        height: 40px;
        padding: 0 14px;
        border-radius: 10px;
        font-size: 0.84rem;
        font-weight: 600;
        font-family: inherit;
        outline: none;
        appearance: none;
        -webkit-appearance: none;
        border: 1px solid #cbd5e1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        user-select: none;
        box-sizing: border-box;

        .pill-icon-box {
          width: 24px;
          height: 24px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.2s ease;

          mat-icon {
            font-size: 15px;
            width: 15px;
            height: 15px;
          }
        }

        .pill-label {
          white-space: nowrap;
        }

        &.bulk-print-pill {
          background: #ffffff;
          border: 1.5px solid #cbd5e1;
          color: #334155;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);

          .print-box {
            background: #eff6ff;
            color: #2563eb;
          }

          &:hover {
            background: #f8fafc;
            border-color: #93c5fd;
            color: #1e40af;
            transform: translateY(-1px);
            box-shadow: 0 4px 10px rgba(37, 99, 235, 0.12);
          }
        }

        &.fee-policy-pill {
          background: #ffffff;
          border: 1.5px solid #cbd5e1;
          color: #334155;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);

          .policy-box {
            background: #ecfdf5;
            color: #059669;
          }

          &:hover {
            background: #f8fafc;
            border-color: #86efac;
            color: #065f46;
            transform: translateY(-1px);
            box-shadow: 0 4px 10px rgba(5, 150, 105, 0.12);
          }

          .status-indicator-pill.fine-active {
            background: #ecfdf5;
            border: 1px solid #a7f3d0;
            color: #047857;
            font-size: 0.68rem;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 12px;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            line-height: 1;

            .pulse-dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
              background: #10b981;
              box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
              animation: pulseActiveDot 2s infinite ease-in-out;
            }
          }
        }

        &.fee-master-pill {
          background: #ffffff;
          border: 1.5px solid #cbd5e1;
          color: #334155;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);

          .structure-box {
            background: #f5f3ff;
            color: #7c3aed;
          }

          &:hover {
            background: #f8fafc;
            border-color: #c4b5fd;
            color: #5b21b6;
            transform: translateY(-1px);
            box-shadow: 0 4px 10px rgba(124, 58, 237, 0.12);
          }
        }

        &.generate-invoices-pill {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          border: 1.5px solid #1d4ed8;
          color: #ffffff;
          font-weight: 700;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);

          .generate-box {
            background: rgba(255, 255, 255, 0.2);
            color: #ffffff;
          }

          &:hover {
            background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%);
            border-color: #1e40af;
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);
          }

          .autopilot-smart-pill {
            background: rgba(16, 185, 129, 0.25);
            border: 1px solid rgba(167, 243, 208, 0.5);
            color: #ffffff;
            font-size: 0.68rem;
            font-weight: 800;
            padding: 2.5px 8px;
            border-radius: 12px;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            letter-spacing: 0.02em;

            .autopilot-pulse-dot {
              width: 6px;
              height: 6px;
              border-radius: 50%;
              background: #34d399;
              box-shadow: 0 0 6px #34d399;
              animation: pulseActiveDot 1.8s infinite ease-in-out;
            }
          }
        }
      }
    }

    @keyframes pulseActiveDot {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(0.75); opacity: 0.4; }
    }

    /* ─── Smart & Responsive Fees Navigation Control Deck ─── */
    .fees-nav-deck {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      width: 100%;
      background: transparent;
      padding: 0;
      border: none;
      box-shadow: none;
      box-sizing: border-box;

      .fees-nav-tabs-wrapper {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        background: #f1f5f9;
        padding: 4px;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
      }

      .nav-tab-pill {
        border: none;
        background: transparent;
        padding: 6px 16px;
        border-radius: 8px;
        font-size: 0.86rem;
        font-weight: 600;
        color: #475569;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        user-select: none;

        .tab-icon-wrap {
          width: 24px;
          height: 24px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #e2e8f0;
          color: #64748b;
          transition: all 0.2s ease;

          mat-icon {
            font-size: 16px;
            width: 16px;
            height: 16px;
          }
        }

        .tab-label {
          white-space: nowrap;
        }

        .nav-badge {
          background: #e2e8f0;
          color: #475569;
          padding: 1.5px 8px;
          border-radius: 10px;
          font-size: 0.72rem;
          font-weight: 700;
          transition: all 0.2s ease;
        }

        &:hover {
          color: #0f172a;
          background: rgba(255, 255, 255, 0.6);
        }

        &.active {
          background: #ffffff;
          color: #1e40af;
          font-weight: 700;
          box-shadow: 0 2px 5px rgba(30, 64, 175, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04);

          .tab-icon-wrap.invoices-icon {
            background: #dbeafe;
            color: #2563eb;
          }

          .invoice-badge {
            background: #eff6ff;
            color: #1d4ed8;
            border: 1px solid #bfdbfe;
          }
        }

        &.upi-pill.active {
          color: #065f46;

          .tab-icon-wrap.upi-icon {
            background: #d1fae5;
            color: #059669;
          }

          .upi-badge {
            background: #ecfdf5;
            color: #047857;
            border: 1px solid #a7f3d0;
          }
        }
      }

      .fees-nav-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-left: auto;
      }

      .back-source-nav-btn {
        border-radius: 999px !important;
        font-weight: 700 !important;
        height: 38px !important;
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
        flex-shrink: 0;
      }

      .ai-copilot-pill-btn {
        border: 1.5px solid #c7d2fe;
        background: linear-gradient(135deg, #eff6ff 0%, #f5f3ff 100%);
        color: #4338ca;
        border-radius: 10px;
        padding: 6px 14px;
        font-size: 0.84rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        box-shadow: 0 1px 2px rgba(99, 102, 241, 0.08);

        .ai-spark-ring {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: #e0e7ff;
          color: #4338ca;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;

          mat-icon {
            font-size: 15px;
            width: 15px;
            height: 15px;
          }
        }

        .ai-title {
          white-space: nowrap;
        }

        .ai-badge-live {
          background: #e0e7ff;
          color: #3730a3;
          padding: 1px 6px;
          border-radius: 4px;
          font-size: 0.65rem;
          font-weight: 800;
          letter-spacing: 0.05em;
        }

        &:hover {
          border-color: #818cf8;
          transform: translateY(-1px);
          box-shadow: 0 4px 10px rgba(99, 102, 241, 0.16);
          background: linear-gradient(135deg, #e0e7ff 0%, #ede9fe 100%);
        }

        &.active {
          background: linear-gradient(135deg, #4f46e5 0%, #2563eb 100%);
          color: #ffffff;
          border-color: transparent;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);

          .ai-spark-ring {
            background: rgba(255, 255, 255, 0.25);
            color: #ffffff;
          }
        }
      }
    }
    .billing-head-container {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 2px 0;
    }
    .period-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.72rem;
      font-weight: 700;
      color: #1e40af;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      padding: 2px 8px;
      border-radius: 6px;
      width: fit-content;
      max-width: 100%;
      line-height: 1.3;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;

      &:hover {
        background: #dbeafe;
        border-color: #93c5fd;
      }

      .period-single-line {
        white-space: nowrap;
      }

      .period-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        color: #2563eb;
        flex-shrink: 0;
      }
    }
    .mini-heads-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
      margin-top: 1px;
      max-width: 100%;

      .mini-head-chip {
        font-size: 0.65rem;
        background: #f8fafc;
        color: #334155;
        border: 1px solid #e2e8f0;
        padding: 2px 6px;
        border-radius: 5px;
        font-weight: 600;
        display: inline-flex;
        align-items: baseline;
        gap: 4px;
        white-space: normal;
        line-height: 1.28;
        max-width: 265px;
        box-shadow: 0 1px 2px rgba(0,0,0,0.02);
        cursor: pointer;
        transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;

        .chip-title-part {
          color: #475569;
          font-weight: 600;
          white-space: normal;
          word-break: break-word;
          overflow-wrap: anywhere;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .chip-amt-part {
          color: #0f172a;
          font-weight: 700;
          flex-shrink: 0;
          white-space: nowrap;
        }

        .chip-month-tag {
          font-size: 0.62rem;
          color: #2563eb;
          font-weight: 600;
          background: #eff6ff;
          padding: 0 4px;
          border-radius: 4px;
        }

        &:hover {
          transform: translateY(-1px);
          box-shadow: 0 2px 4px rgba(37, 99, 235, 0.15);
          border-color: #93c5fd;
        }

        &.tuition-head-chip {
          background: #eff6ff;
          color: #1e40af;
          border-color: #bfdbfe;
          .chip-title-part { color: #1e3a8a; font-weight: 700; }
          .chip-amt-part { color: #1e40af; font-weight: 800; }
        }

        &.transport-head-chip {
          background: #fffbeb;
          color: #b45309;
          border-color: #fde68a;
          .chip-title-part { color: #92400e; font-weight: 600; }
          .chip-amt-part { color: #b45309; font-weight: 800; }
        }

        &.coaching-head-chip {
          background: #faf5ff;
          color: #7e22ce;
          border-color: #e9d5ff;
          .chip-title-part { color: #6b21a8; font-weight: 600; }
          .chip-amt-part { color: #7e22ce; font-weight: 800; }
        }

        &.hostel-head-chip {
          background: #ecfdf5;
          color: #047857;
          border-color: #a7f3d0;
          .chip-title-part { color: #065f46; font-weight: 600; }
          .chip-amt-part { color: #047857; font-weight: 800; }
        }

        &.exam-head-chip {
          background: #f5f3ff;
          color: #5b21b6;
          border-color: #ddd6fe;
          .chip-title-part { color: #4c1d95; font-weight: 600; }
          .chip-amt-part { color: #5b21b6; font-weight: 800; }
        }

        &.annual-head-chip {
          background: #f0fdfa;
          color: #0f766e;
          border-color: #99f6e4;
          .chip-title-part { color: #115e59; font-weight: 600; }
          .chip-amt-part { color: #0f766e; font-weight: 800; }
        }

        &.concession-head-chip {
          background: #ecfdf5;
          color: #047857;
          border-color: #86efac;
          .chip-title-part { color: #065f46; font-weight: 600; }
          .chip-amt-part { color: #047857; font-weight: 800; }
        }

        &.default-head-chip {
          background: #f8fafc;
          color: #334155;
          border-color: #e2e8f0;
          .chip-title-part { color: #475569; font-weight: 600; }
          .chip-amt-part { color: #0f172a; font-weight: 700; }
        }
      }

      .mini-head-breakdown-btn {
        font-size: 0.67rem;
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        color: #1d4ed8;
        border: 1px solid #60a5fa;
        padding: 2px 7px;
        border-radius: 5px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 1px 2px rgba(37, 99, 235, 0.10);
        transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1);
        line-height: 1.2;
        outline: none;
        user-select: none;

        .more-ic {
          font-size: 14px;
          width: 14px;
          height: 14px;
          color: #2563eb;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: color 0.18s ease-in-out;
        }

        &.more-heads-pill {
          background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
          border-color: #60a5fa;
          color: #1d4ed8;

          .more-ic {
            color: #2563eb;
          }

          &:hover {
            background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%) !important;
            border-color: #1e40af !important;
            color: #ffffff !important;
            box-shadow: 0 3px 8px rgba(37, 99, 235, 0.35);
            transform: translateY(-1px);

            .more-ic {
              color: #ffffff !important;
            }
          }
        }

        &.view-breakdown-pill {
          background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
          border-color: #4ade80;
          color: #15803d;

          .more-ic {
            color: #16a34a;
          }

          &:hover {
            background: linear-gradient(135deg, #16a34a 0%, #15803d 100%) !important;
            border-color: #166534 !important;
            color: #ffffff !important;
            box-shadow: 0 3px 8px rgba(22, 163, 74, 0.35);
            transform: translateY(-1px);

            .more-ic {
              color: #ffffff !important;
            }
          }
        }

        &:hover {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff !important;
          border-color: #1e40af;
          transform: translateY(-1px);
          box-shadow: 0 3px 8px rgba(37, 99, 235, 0.35);

          .more-ic {
            color: #ffffff !important;
          }
        }
      }
    }

    .pending-invoicing-banner {
      position: relative;
      background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
      border: 1.5px solid #fde68a;
      border-left: 5px solid #f59e0b;
      border-radius: 10px;
      padding: 12px 18px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      box-shadow: 0 2px 8px rgba(245, 158, 11, 0.12);
      animation: fadeIn 0.25s ease-in-out;

      .banner-left {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        flex: 1;
        min-width: 260px;

        .banner-badge-icon {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: #fef3c7;
          border: 1px solid #fcd34d;
          color: #d97706;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 2px;

          mat-icon {
            font-size: 20px;
            width: 20px;
            height: 20px;
          }
        }

        .banner-text {
          display: flex;
          flex-direction: column;
          gap: 6px;
          flex: 1;
          min-width: 0;

          .banner-title-row {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;

            .banner-pill {
              background: #d97706;
              color: #ffffff;
              font-size: 0.68rem;
              font-weight: 800;
              letter-spacing: 0.05em;
              padding: 2px 7px;
              border-radius: 12px;
              text-transform: uppercase;
              white-space: nowrap;
            }

            .banner-heading {
              font-size: 0.9rem;
              color: #92400e;
              line-height: 1.3;
            }
          }

          .banner-students-list {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;

            .student-item-tag {
              font-size: 0.78rem;
              color: #78350f;
              background: rgba(255, 255, 255, 0.75);
              padding: 3px 8px;
              border-radius: 6px;
              border: 1px solid #fde68a;
              display: inline-flex;
              align-items: center;
              gap: 4px;
              max-width: 100%;
              white-space: nowrap;
              overflow: hidden;
              transition: all 0.15s ease;

              .st-tag-name {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              &.clickable {
                cursor: pointer;

                &:hover {
                  background: #ffffff;
                  border-color: #d97706;
                  box-shadow: 0 2px 5px rgba(217, 119, 6, 0.15);
                  transform: translateY(-1px);
                }
              }

              .tag-click-icon {
                font-size: 13px;
                width: 13px;
                height: 13px;
                color: #d97706;
                flex-shrink: 0;
              }

              .sub-info {
                color: #b45309;
                font-size: 0.73rem;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }
            .more-tag {
              font-size: 0.76rem;
              font-weight: 700;
              color: #b45309;
              background: rgba(254, 243, 199, 0.9);
              border: 1px dashed #f59e0b;
              padding: 3px 8px;
              border-radius: 6px;
              display: inline-flex;
              align-items: center;
              gap: 3px;
              white-space: nowrap;
              cursor: pointer;
              transition: all 0.15s ease;

              &:hover {
                background: #fde68a;
                color: #78350f;
                border-style: solid;
              }
            }
          }
        }
      }

      .banner-actions {
        display: flex;
        align-items: center;
        gap: 8px;

        .quick-gen-btn {
          font-weight: 700;
          border-radius: 8px;
          height: 36px;
          padding: 0 14px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background: #d97706;
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(217, 119, 6, 0.3);
          white-space: nowrap;
          transition: all 0.15s ease;

          &:hover {
            background: #b45309;
          }

          .btn-spinner {
            display: inline-block;
            margin-right: 4px;
          }
        }

        .btn-pick-single {
          height: 36px;
          border-radius: 8px;
          border-color: #f59e0b;
          color: #92400e;
          background: rgba(255, 255, 255, 0.85);
          font-weight: 600;
          font-size: 0.8rem;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          padding: 0 10px;
          white-space: nowrap;

          &:hover {
            background: #ffffff;
            border-color: #d97706;
          }
        }

        .dismiss-btn {
          color: #92400e;
          width: 30px;
          height: 30px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }
      }

      @media (max-width: 768px) {
        flex-direction: column;
        align-items: stretch;
        padding: 12px 14px;
        gap: 10px;
        box-sizing: border-box;
        overflow: hidden;

        .banner-left {
          min-width: 0;
          width: 100%;
          gap: 10px;
          padding-right: 0;
          box-sizing: border-box;

          .banner-badge-icon {
            width: 32px;
            height: 32px;
            border-radius: 8px;
            mat-icon { font-size: 18px; width: 18px; height: 18px; }
          }

          .banner-text {
            box-sizing: border-box;

            .banner-title-row {
              padding-right: 28px;
              box-sizing: border-box;
            }

            .banner-students-list {
              margin-left: -42px;
              width: calc(100% + 42px);
              margin-top: 4px;
              box-sizing: border-box;

              .student-item-tag {
                flex: 1 1 100%;
                width: 100%;
                max-width: 100%;
                box-sizing: border-box;
                justify-content: space-between;
              }
            }
          }
        }

        .banner-actions {
          width: 100%;
          display: flex;
          gap: 8px;
          box-sizing: border-box;

          .quick-gen-btn {
            flex: 1;
            min-width: 0;
            font-size: 0.76rem;
            padding: 0 8px !important;
          }

          .btn-pick-single {
            flex-shrink: 0;
            font-size: 0.76rem;
            padding: 0 8px !important;
          }

          .dismiss-btn {
            position: absolute;
            top: 8px;
            right: 8px;
          }
        }
      }
    }

    ::ng-deep .pending-students-menu-panel {
      max-height: 440px !important;
      min-width: 320px !important;
      border-radius: 10px !important;
      border: 1px solid #fde68a !important;
      box-shadow: 0 10px 25px rgba(217, 119, 6, 0.15) !important;
      overflow: hidden !important;

      .menu-section-title {
        padding: 10px 14px 6px !important;
        font-size: 0.75rem !important;
        font-weight: 700 !important;
        color: #92400e !important;
        text-transform: uppercase !important;
        letter-spacing: 0.5px !important;
        border-bottom: 1px solid #fef3c7 !important;
        background: #fffbeb !important;
      }

      .pending-search-box {
        display: flex !important;
        align-items: center !important;
        padding: 6px 12px !important;
        gap: 6px !important;
        background: #ffffff !important;
        border-bottom: 1px solid #e2e8f0 !important;
        position: sticky !important;
        top: 0 !important;
        z-index: 10 !important;

        .search-mini-icon {
          color: #94a3b8 !important;
          font-size: 18px !important;
          width: 18px !important;
          height: 18px !important;
        }

        .pending-search-input {
          flex: 1 !important;
          border: none !important;
          outline: none !important;
          font-size: 0.84rem !important;
          color: #0f172a !important;
          background: transparent !important;
          padding: 4px 0 !important;
        }

        .clear-mini-btn {
          background: transparent !important;
          border: none !important;
          cursor: pointer !important;
          color: #94a3b8 !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          padding: 2px !important;
          mat-icon { font-size: 16px !important; width: 16px !important; height: 16px !important; }
          &:hover { color: #475569 !important; }
        }
      }

      .pending-menu-scrollable {
        max-height: 320px !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
      }

      .no-pending-match {
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        padding: 16px 14px !important;
        color: #94a3b8 !important;
        font-size: 0.84rem !important;
        font-style: italic !important;
        mat-icon { font-size: 20px !important; width: 20px !important; height: 20px !important; }
      }

      .mat-mdc-menu-item {
        font-size: 0.84rem !important;
        height: 42px !important;
      }
    }

    .upcoming-cycle-banner {
      position: relative;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1.5px solid #bfdbfe;
      border-left: 5px solid #2563eb;
      border-radius: 10px;
      padding: 12px 18px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.08);
      animation: fadeIn 0.25s ease-in-out;

      .banner-left {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        flex: 1;
        min-width: 260px;

        .banner-badge-icon {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: #2563eb;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          box-shadow: 0 4px 8px rgba(37, 99, 235, 0.25);
          margin-top: 2px;

          mat-icon {
            font-size: 20px;
            width: 20px;
            height: 20px;
          }
        }

        .banner-text {
          display: flex;
          flex-direction: column;
          gap: 5px;
          flex: 1;
          min-width: 0;

          .banner-title-row {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;

            .banner-pill-upcoming {
              background: #1e40af;
              color: #ffffff;
              font-size: 0.68rem;
              font-weight: 800;
              letter-spacing: 0.05em;
              padding: 2px 8px;
              border-radius: 12px;
              text-transform: uppercase;
              white-space: nowrap;
            }

            .banner-heading {
              font-size: 0.9rem;
              font-weight: 700;
              color: #1e3a8a;
              line-height: 1.3;
            }

            .banner-badge-count {
              background: #fef3c7;
              color: #b45309;
              border: 1px solid #fde68a;
              font-size: 0.72rem;
              font-weight: 700;
              padding: 2px 8px;
              border-radius: 12px;
              white-space: nowrap;
            }
          }

          .banner-subtitle {
            color: #2563eb;
            font-size: 0.8rem;
            margin: 0;
            line-height: 1.4;
          }

          .banner-students-list {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
            margin-top: 2px;

            .student-item-tag {
              font-size: 0.76rem;
              color: #1e40af;
              background: rgba(255, 255, 255, 0.85);
              padding: 3px 8px;
              border-radius: 6px;
              border: 1px solid #bfdbfe;
              display: inline-flex;
              align-items: center;
              gap: 4px;
              max-width: 100%;
              white-space: nowrap;
              overflow: hidden;

              .st-tag-name {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .sub-info {
                color: #3b82f6;
                font-size: 0.72rem;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }

            .more-tag {
              font-size: 0.75rem;
              font-weight: 600;
              color: #1e40af;
              background: #dbeafe;
              padding: 3px 8px;
              border-radius: 6px;
              white-space: nowrap;
            }
          }
        }
      }

      .banner-actions {
        display: flex;
        align-items: center;
        gap: 8px;

        .quick-gen-btn {
          font-weight: 600;
          border-radius: 8px;
          height: 36px;
          padding: 0 14px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background: #2563eb;
          color: #ffffff;
          box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
          white-space: nowrap;
          transition: all 0.15s ease;

          &:hover {
            background: #1d4ed8;
          }
        }

        .dismiss-btn {
          color: #64748b;
          width: 30px;
          height: 30px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;

          &:hover {
            color: #1e293b;
          }
        }
      }

      @media (max-width: 768px) {
        flex-direction: column;
        align-items: stretch;
        padding: 12px 14px;
        gap: 10px;
        box-sizing: border-box;
        overflow: hidden;

        .banner-left {
          min-width: 0;
          width: 100%;
          gap: 10px;
          padding-right: 0;
          box-sizing: border-box;

          .banner-badge-icon {
            width: 32px;
            height: 32px;
            border-radius: 8px;
            mat-icon { font-size: 18px; width: 18px; height: 18px; }
          }

          .banner-text {
            box-sizing: border-box;

            .banner-title-row {
              padding-right: 28px;
              box-sizing: border-box;
            }

            .banner-subtitle,
            .banner-students-list {
              margin-left: -42px;
              width: calc(100% + 42px);
              box-sizing: border-box;
            }

            .banner-students-list {
              .student-item-tag {
                flex: 1 1 100%;
                width: 100%;
                max-width: 100%;
                box-sizing: border-box;
                justify-content: space-between;
              }
            }
          }
        }

        .banner-actions {
          width: 100%;
          box-sizing: border-box;

          .quick-gen-btn {
            flex: 1;
            width: 100%;
            font-size: 0.78rem;
            padding: 0 10px !important;
          }

          .dismiss-btn {
            position: absolute;
            top: 8px;
            right: 8px;
          }
        }
      }
    }

    /* Compact 4-Column Counter KPI Summary Strip */
    .fee-kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 14px;
    }
    .fee-kpi-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      transition: transform 0.15s ease, box-shadow 0.15s ease;

      &.kpi-pending {
        cursor: pointer;
        &:hover {
          border-color: #f59e0b;
          transform: translateY(-1px);
          box-shadow: 0 6px 14px -4px rgba(245, 158, 11, 0.22);
        }
      }
    }
    .fee-kpi-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      mat-icon { font-size: 21px; width: 21px; height: 21px; }
      &.billed { background: #eff6ff; color: #2563eb; }
      &.collected { background: #ecfdf5; color: #059669; }
      &.due { background: #fef2f2; color: #dc2626; }
      &.pending { background: #fffbeb; color: #d97706; }
    }
    .fee-kpi-body {
      display: flex;
      flex-direction: column;
      min-width: 0;

      .fee-kpi-label { font-size: 0.7rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
      .fee-kpi-value {
        font-size: 1.25rem;
        font-weight: 800;
        color: #0f172a;
        line-height: 1.2;
        margin: 1px 0;
        &.green-val { color: #059669; }
        &.red-val { color: #dc2626; }
        &.amber-val { color: #d97706; }
      }
      .fee-kpi-sub { font-size: 0.71rem; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }

    /* Quick Status Filter Bar */
    .quick-status-bar {
      padding: 10px 20px;
      background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
      border-bottom: 1px solid #e2e8f0;
    }
    .quick-status-pills {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 7px;
    }
    .qsb-label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.76rem;
      font-weight: 700;
      color: #1e3a8a;
      margin-right: 4px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; color: #2563eb; }
    }
    .qsb-pill {
      height: 28px;
      padding: 0 12px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover { border-color: #2563eb; color: #1e40af; background: #eff6ff; }
      &.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
      }
      &.pending-pill.active { background: #d97706; border-color: #d97706; box-shadow: 0 2px 6px rgba(217, 119, 6, 0.28); }
      &.overdue-pill.active { background: #dc2626; border-color: #dc2626; box-shadow: 0 2px 6px rgba(220, 38, 38, 0.28); }
      &.paid-pill.active { background: #059669; border-color: #059669; box-shadow: 0 2px 6px rgba(5, 150, 105, 0.28); }
      &.cancelled-pill.active { background: #475569; border-color: #475569; }
      &.siblings-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        border-color: #fbcfe8;
        color: #9d174d;
        background: #fdf2f8;
        padding: 0 10px;
        .qsb-sib-icon { font-size: 16px; width: 16px; height: 16px; color: #db2777; }
        .qsb-sib-count {
          background: #fce7f3;
          color: #9d174d;
          border: 1px solid #f9a8d4;
          border-radius: 999px;
          padding: 0 7px;
          font-size: 0.7rem;
          font-weight: 800;
          line-height: 1.5;
        }
        &:hover { border-color: #db2777; background: #fce7f3; color: #831843; }
        &.active {
          background: #db2777;
          border-color: #db2777;
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(219, 39, 119, 0.3);
          .qsb-sib-icon { color: #ffffff; }
          .qsb-sib-count {
            background: #ffffff;
            color: #9d174d;
            border-color: #ffffff;
          }
        }
      }
      &.suspended-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        border-color: #fcd34d;
        color: #92400e;
        background: #fffbeb;
        padding: 0 10px;
        .qsb-susp-icon { font-size: 16px; width: 16px; height: 16px; color: #d97706; }
        .qsb-susp-count {
          background: #fef3c7;
          color: #92400e;
          border: 1px solid #f59e0b;
          border-radius: 999px;
          padding: 0 7px;
          font-size: 0.7rem;
          font-weight: 800;
          line-height: 1.5;
        }
        &:hover { border-color: #d97706; background: #fef3c7; color: #78350f; }
        &.active {
          background: #d97706;
          border-color: #d97706;
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(217, 119, 6, 0.3);
          .qsb-susp-icon { color: #ffffff; }
          .qsb-susp-count {
            background: #ffffff;
            color: #92400e;
            border-color: #ffffff;
          }
        }
      }
    }
    .qsb-divider {
      width: 1px;
      height: 18px;
      background: #cbd5e1;
      margin: 0 2px;
      flex-shrink: 0;
    }
    .qsb-sib-meta {
      font-size: 0.73rem;
      font-weight: 700;
      color: #9d174d;
      background: #fdf2f8;
      border: 1px solid #fbcfe8;
      border-radius: 999px;
      padding: 2px 10px;
      white-space: nowrap;
    }
    .qsb-susp-meta {
      font-size: 0.73rem;
      font-weight: 700;
      color: #92400e;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 999px;
      padding: 2px 10px;
      white-space: nowrap;
    }
    .qsb-pill.current-year-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border-color: #c7d2fe;
      color: #3730a3;
      background: #eef2ff;
      .qsb-cy-icon { font-size: 15px; width: 15px; height: 15px; color: #4f46e5; }
      &:hover { border-color: #6366f1; background: #e0e7ff; }
      &.active {
        background: #4f46e5;
        border-color: #4f46e5;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(79, 70, 229, 0.28);
        .qsb-cy-icon { color: #ffffff; }
      }
    }
    .qsb-year-wrap {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 0.76rem;
      font-weight: 700;
      color: #1e293b;
      cursor: pointer;
      .qsb-yr-ic { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }
      .qsb-year-select {
        border: none;
        outline: none;
        background: transparent;
        font-size: 0.76rem;
        font-weight: 700;
        color: #1e293b;
        cursor: pointer;
        padding-right: 4px;
      }
    }
    .qsb-prior-arrear-pill {
      font-size: 0.73rem;
      font-weight: 700;
      color: #b45309;
      background: #fffbeb;
      border: 1px dashed #f59e0b;
      border-radius: 999px;
      padding: 3px 11px;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease;
      &:hover { background: #fef3c7; border-style: solid; }
    }
    .qsb-pill.cutoff-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border-color: #99f6e4;
      color: #0f766e;
      background: #f0fdfa;
      .qsb-cut-icon { font-size: 15px; width: 15px; height: 15px; color: #0d9488; }
      &:hover { border-color: #0d9488; background: #ccfbf1; }
      &.active {
        background: #0d9488;
        border-color: #0d9488;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(13, 148, 136, 0.28);
        .qsb-cut-icon { color: #ffffff; }
      }
    }
    .qsb-pill.future-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border-color: #c7d2fe;
      color: #3730a3;
      background: #eef2ff;
      .qsb-fut-icon { font-size: 15px; width: 15px; height: 15px; color: #4f46e5; }
      .qsb-fut-count {
        background: #dbeafe;
        color: #1e40af;
        border: 1px solid #93c5fd;
        border-radius: 999px;
        padding: 0 7px;
        font-size: 0.7rem;
        font-weight: 800;
        line-height: 1.5;
      }
      &:hover { border-color: #4f46e5; background: #e0e7ff; }
      &.active {
        background: #4f46e5;
        border-color: #4f46e5;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(79, 70, 229, 0.28);
        .qsb-fut-icon { color: #ffffff; }
        .qsb-fut-count { background: #ffffff; color: #3730a3; border-color: #ffffff; }
      }
    }
    .qsb-pill.ledger-print-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border-color: #93c5fd;
      color: #1e3a8a;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      font-weight: 700;
      .qsb-lp-icon { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }
      &:hover:not(:disabled) {
        border-color: #2563eb;
        background: #2563eb;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
        .qsb-lp-icon { color: #ffffff; }
      }
    }
    .qsb-fut-meta {
      font-size: 0.73rem;
      font-weight: 700;
      color: #1e40af;
      background: #eff6ff;
      border: 1px dashed #60a5fa;
      border-radius: 999px;
      padding: 3px 11px;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease;
      &:hover { background: #dbeafe; border-style: solid; }
    }

    .table-card {
      border-radius: 8px;
      overflow: hidden;
      position: relative;
      scroll-margin-top: 14px;
    }
    .filter-toolbar {
      padding: 16px 20px 8px 20px;
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;

      .search-field { 
        flex: 2 1 240px;
        min-width: 200px;
        .search-prefix-icon {
          color: #64748b;
          margin-right: 6px;
        }
      }
      .status-filter {
        flex: 1 1 140px;
        min-width: 130px;
      }
      .class-filter {
        flex: 1.2 1 180px;
        min-width: 160px;
      }
      .section-filter {
        flex: 0.9 1 140px;
        min-width: 130px;
      }
      .batch-filter {
        flex: 1.2 1 190px;
        min-width: 170px;
      }
      .date-range-filter {
        flex: 0.9 1 150px;
        min-width: 140px;
      }
      .clear-filters-btn {
        height: 44px;
        margin-bottom: 18px;
        border-color: #cbd5e1;
        color: #475569;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
    }
    .academic-enrollment-cell {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 3px 0;

      .academic-row {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.74rem;
        padding: 2px 7px;
        border-radius: 6px;
        width: fit-content;
        max-width: 100%;
        white-space: nowrap;
        line-height: 1.25;

        .academic-val {
          white-space: nowrap;
        }

        &.school-row {
          background: #eff6ff;
          color: #1d4ed8;
          border: 1px solid #dbeafe;
          font-weight: 600;
          .sec-tag {
            color: #3b82f6;
            font-weight: 500;
          }
        }

        &.current-class-row {
          background: #ecfdf5;
          color: #047857;
          border: 1px solid #a7f3d0;
          font-weight: 600;
          font-size: 0.73rem;
          .sec-tag {
            color: #059669;
            font-weight: 500;
          }
        }

        &.batch-row {
          background: #faf5ff;
          color: #7e22ce;
          border: 1px solid #f3e8ff;
          font-weight: 600;
        }

        .badge-icon {
          font-size: 0.82rem;
          line-height: 1;
        }
      }
    }
    .grid-loader { margin-top: 4px; }
    .table-container {
      padding: 0;
      overflow-x: auto;
      overflow-y: visible;
      width: 100%;
      position: relative;
      -webkit-overflow-scrolling: touch;
    }
    .full-width {
      width: 100%;
      min-width: 100%;
      border-collapse: collapse;
    }

    /* Compact ERP Table Cells */
    .mat-mdc-table .mat-mdc-cell,
    .mat-mdc-table .mat-mdc-header-cell {
      padding: 6px 6px !important;
      vertical-align: middle;
    }

    .mat-mdc-table .mat-mdc-row {
      transition: background-color 0.15s ease;
      &:hover {
        background-color: #f8fafc !important;
      }
    }

    .select-col,
    .mat-column-select {
      width: 32px !important;
      min-width: 32px !important;
      padding: 0 2px 0 6px !important;
      text-align: center !important;
    }

    .mat-column-invoiceNumber {
      white-space: nowrap !important;
      font-size: 0.78rem;
      font-weight: 700;
      color: #1e3a8a;
      width: 96px;
      min-width: 90px;
    }

    .mat-column-studentName {
      min-width: 110px;
      .st-name-text {
        font-weight: 700;
        color: #0f172a;
        font-size: 0.81rem;
        white-space: nowrap;
        display: block;
      }
      .st-roll-text {
        color: #64748b;
        font-size: 0.72rem;
        font-weight: 500;
        white-space: nowrap;
      }
      .st-guardian-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        margin-top: 2px;
        font-size: 0.71rem;
        line-height: 1.25;
        color: #64748b;
      }
      .st-guardian-name {
        font-weight: 500;
        color: #475569;
      }
      .st-guardian-phone {
        font-weight: 500;
        color: #2563eb;
        white-space: nowrap;
      }
      .inv-sib-disc-pill {
        display: inline-block;
        margin-left: 5px;
        padding: 1px 6px;
        border-radius: 999px;
        background: #fef3c7;
        border: 1px solid #fcd34d;
        color: #92400e;
        font-size: 0.65rem;
        font-weight: 700;
        vertical-align: middle;
        white-space: nowrap;
      }
      .inv-sibling-family-badge {
        display: inline-block;
        margin-top: 5px;
        padding: 3px 8px;
        border-radius: 5px;
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        border: 1px solid #93c5fd;
        color: #1e3a8a;
        font-size: 0.67rem;
        line-height: 1.35;
        max-width: 280px;
        white-space: normal;
        text-align: left;
        cursor: pointer;
        transition: all 0.15s ease;

        &:hover {
          border-color: #2563eb;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.18);
        }

        .fam-tot-pill {
          color: #b91c1c;
          font-weight: 800;
          margin-left: 3px;
          white-space: nowrap;
        }
      }
      .inv-no-cell {
        display: flex;
        flex-direction: column;
      }
      .inv-doj-meta {
        font-size: 0.70rem;
        color: #64748b;
        font-weight: 500;
        margin-top: 2px;
        white-space: nowrap;
      }
      .inv-created-meta {
        font-size: 0.69rem;
        color: #64748b;
        font-weight: 500;
        margin-top: 1px;
        white-space: nowrap;
      }
    }

    .mat-column-batchName {
      min-width: 105px;
    }

    .col-billing-head,
    .mat-column-title {
      min-width: 185px;
      max-width: 280px;
      white-space: normal !important;
    }

    .mat-column-totalAmount,
    .mat-column-paidAmount {
      white-space: nowrap !important;
      min-width: 72px;
      font-size: 0.79rem;
      padding-left: 6px !important;
      padding-right: 8px !important;
    }

    .mat-column-dueAmount {
      white-space: nowrap !important;
      min-width: 96px;
      font-size: 0.79rem;
      padding-left: 8px !important;
      padding-right: 8px !important;
      text-align: center !important;
      ::ng-deep .mat-sort-header-container {
        justify-content: center;
      }
    }

    .col-due-date,
    .mat-column-dueDate {
      white-space: nowrap !important;
      min-width: 82px !important;

      .due-date-pill {
        white-space: nowrap !important;
        font-weight: 500;
        color: #334155;
        font-size: 0.75rem;
        display: inline-block;
      }
    }

    .mat-column-status {
      position: sticky !important;
      right: 156px !important;
      z-index: 11 !important;
      background: #ffffff !important;
      box-shadow: -4px 0 10px -2px rgba(15, 23, 42, 0.10) !important;
      border-left: 1px solid #e2e8f0;
      box-sizing: border-box !important;
      white-space: nowrap !important;
      width: 96px !important;
      min-width: 96px !important;
      max-width: 96px !important;
      padding-left: 6px !important;
      padding-right: 6px !important;
      text-align: center !important;
      .status-badge {
        padding: 3px 8px;
        font-size: 0.70rem;
      }
    }

    th.mat-column-status {
      position: sticky !important;
      right: 156px !important;
      top: 0 !important;
      z-index: 120 !important;
      background: #f1f5f9 !important;
      box-shadow: -4px 0 10px -2px rgba(15, 23, 42, 0.10) !important;
      ::ng-deep .mat-sort-header-container {
        justify-content: center;
      }
    }

    .st-cell {
      display: flex;
      flex-direction: column;
      .st-name-text { font-weight: 600; color: #1e293b; }
      .st-name-clickable {
        cursor: pointer;
        transition: color 0.15s ease;
        &:hover { color: #2563eb; text-decoration: underline; }
      }
      .inv-adv-credit-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-top: 4px;
        padding: 2px 8px;
        border-radius: 999px;
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        width: fit-content;
        &:hover {
          background: #d1fae5;
          border-color: #6ee7b7;
        }
      }
      .inv-suspended-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-top: 4px;
        padding: 2px 8px;
        border-radius: 999px;
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #f59e0b;
        font-size: 0.71rem;
        font-weight: 700;
        width: fit-content;
        .susp-date { font-weight: 600; color: #b45309; }
      }
      .inv-unpaid-months-pill {
        display: inline-flex;
        flex-direction: column;
        gap: 2px;
        margin-top: 5px;
        padding: 4px 9px;
        border-radius: 7px;
        background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%);
        color: #9a3412;
        border: 1px solid #fed7aa;
        border-left: 3px solid #ea580c;
        cursor: pointer;
        width: fit-content;
        max-width: 100%;
        box-shadow: 0 1px 2px rgba(234, 88, 12, 0.08);
        transition: all 0.15s ease;

        .um-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          white-space: nowrap;
        }

        .um-count-tag {
          font-size: 0.7rem;
          font-weight: 800;
          color: #c2410c;
        }

        .um-arrow {
          font-size: 0.66rem;
          font-weight: 700;
          color: #ea580c;
        }

        .um-range {
          font-size: 0.69rem;
          font-weight: 600;
          color: #7c2d12;
          white-space: nowrap;
        }

        &:hover {
          background: #ffedd5;
          border-color: #fb923c;
          transform: translateY(-1px);
        }
      }
      .st-roll-text { color: #64748b; font-size: 0.78rem; }
    }
    .amount-paid { color: #16a34a; font-weight: 600; }
    .amount-due { color: #dc2626; &.is-zero { color: #16a34a; } }
    .balance-due-stack {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .balance-due-link {
      background: transparent;
      border: none;
      padding: 2px 6px;
      border-radius: 6px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 700;
      font-size: 0.92rem;
      color: #dc2626;
      text-decoration: underline;
      text-underline-offset: 3px;
      text-decoration-style: dashed;
      transition: background 0.15s ease, color 0.15s ease;
      .due-link-ic {
        font-size: 14px;
        width: 14px;
        height: 14px;
        opacity: 0.85;
      }
      &.is-zero {
        color: #16a34a;
      }
      &:hover {
        background: #fef2f2;
        color: #b91c1c;
        text-decoration-style: solid;
      }
      &.is-zero:hover {
        background: #f0fdf4;
        color: #15803d;
      }
    }
    .due-combo-pill {
      border: 1px solid transparent;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 0.7rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
      &:hover {
        transform: translateY(-1px);
        box-shadow: 0 2px 4px rgba(15, 23, 42, 0.1);
      }
      &.all-months-pill {
        background: #fffbeb;
        color: #b45309;
        border-color: #fde68a;
      }
      &.family-pill {
        background: #eff6ff;
        color: #1d4ed8;
        border-color: #bfdbfe;
      }
    }
    .text-left { text-align: left !important; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .status-badge {
      padding: 3px 10px;
      border-radius: 12px;
      font-size: 0.75rem;
      font-weight: 600;
      display: inline-block;
      &.pending  { background: #fef3c7; color: #92400e; }
      &.partial  { background: #dbeafe; color: #1e40af; }
      &.paid     { background: #dcfce7; color: #166534; }
      &.overdue  { background: #fee2e2; color: #991b1b; }
      &.cancelled { background: #f1f5f9; color: #64748b; text-decoration: line-through; cursor: help; }
    }
    .cancelled-due {
      color: #94a3b8;
      font-size: 0.85rem;
      font-weight: 500;
      text-decoration: line-through;
      cursor: help;
    }

    .waived-due-pill {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      padding: 1px 6px;
      font-size: 0.74rem;
      font-weight: 600;
      white-space: nowrap;
      cursor: help;
    }

    .inv-audit-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 0.72rem;
      margin-top: 3px;
      max-width: 100%;
      cursor: help;

      .audit-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        color: #2563eb;
      }
      .audit-text {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 220px;
      }
    }

    /* PERMANENT STICKY RIGHT ACTIONS COLUMN (Collect / Receipt + ⋮ Always Pinned Next to Sticky Status!) */
    .col-actions,
    .mat-column-actions {
      position: sticky !important;
      right: 0 !important;
      background: #ffffff !important;
      z-index: 12 !important;
      box-sizing: border-box !important;
      border-left: 1px solid #f1f5f9;
      width: 156px !important;
      min-width: 156px !important;
      max-width: 156px !important;
      white-space: nowrap !important;
      text-align: center !important;
      padding: 0 34px 0 8px !important;
    }

    th.col-actions,
    th.mat-column-actions {
      position: sticky !important;
      right: 0 !important;
      top: 0 !important;
      background: #f1f5f9 !important;
      z-index: 121 !important;
      text-align: center !important;

      .col-header-action-icon {
        font-size: 18px !important;
        width: 18px !important;
        height: 18px !important;
        line-height: 18px !important;
        color: #64748b;
        vertical-align: middle;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: color 0.15s ease;

        &:hover {
          color: #2563eb;
        }
      }
    }

    tr.mat-mdc-row:hover .mat-column-status,
    tr.mat-mdc-row:hover .mat-column-actions {
      background: #f1f5f9 !important;
    }

    .smart-action-group {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      white-space: nowrap;

      .btn-quick-collect,
      .btn-quick-receipt {
        height: 28px;
        padding: 0 8px;
        border-radius: 7px;
        font-size: 0.72rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        cursor: pointer;
        border: 1px solid transparent;
        transition: all 0.15s ease;

        mat-icon { font-size: 14px; width: 14px; height: 14px; }
      }

      .btn-quick-collect {
        background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
        color: #ffffff;
        box-shadow: 0 2px 4px rgba(37, 99, 235, 0.25);

        &:hover {
          background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%);
          transform: translateY(-1px);
          box-shadow: 0 3px 7px rgba(37, 99, 235, 0.35);
        }
      }

      .btn-quick-receipt {
        background: #ecfdf5;
        color: #047857;
        border-color: #a7f3d0;

        &:hover {
          background: #059669;
          color: #ffffff;
          border-color: #059669;
        }
      }

      .btn-more-dots {
        width: 32px !important;
        height: 32px !important;
        min-width: 32px !important;
        padding: 0 !important;
        border-radius: 8px !important;
        color: #475569;
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        position: relative !important;
        transition: all 0.15s ease;

        ::ng-deep .mat-mdc-button-touch-target {
          display: none !important;
        }

        ::ng-deep .mat-mdc-button-persistent-ripple,
        ::ng-deep .mat-ripple {
          display: none !important;
        }

        mat-icon {
          font-size: 19px !important;
          width: 19px !important;
          height: 19px !important;
          line-height: 19px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          margin: 0 !important;
          padding: 0 !important;
        }

        &:hover {
          background: #e0e7ff;
          color: #1e40af;
          border-color: #c7d2fe;
          transform: scale(1.05);
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.15);
        }
      }
    }

    .menu-icon-blue { color: #2563eb !important; }
    .menu-icon-emerald { color: #059669 !important; }
    .menu-icon-amber { color: #d97706 !important; }
    .menu-icon-green { color: #16a34a !important; }
    .menu-icon-rose { color: #e11d48 !important; }
    .menu-icon-purple { color: #7c3aed !important; }
    .menu-icon-red { color: #dc2626 !important; }

    .cancel-menu-item {
      &:hover {
        background-color: #fef2f2 !important;
      }
      .text-danger {
        color: #dc2626;
        font-weight: 500;
      }
    }
    .empty-cell { padding: 40px; text-align: center; }
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      color: #94a3b8;
      .empty-icon { font-size: 48px; width: 48px; height: 48px; margin-bottom: 8px; }
    }
    .select-col {
      width: 48px;
      padding: 0 8px 0 16px !important;
      text-align: center;
    }
    .multi-collect-bar {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 1050;
      background: rgba(15, 23, 42, 0.95);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: #f8fafc;
      border-radius: 100px;
      padding: 8px 14px 8px 18px;
      display: flex;
      align-items: center;
      gap: 16px;
      box-shadow: 0 16px 36px -4px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.12);
      animation: dockSlideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      box-sizing: border-box;
      max-width: min(94vw, 980px);
      transition: all 0.25s ease;

      .bar-info-section {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;
        flex: 1 1 auto;
      }

      .bar-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;

        .badge-count {
          width: 32px;
          height: 32px;
          min-width: 32px;
          border-radius: 50%;
          background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
          color: #ffffff;
          font-weight: 800;
          font-size: 0.88rem;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 2px 8px rgba(37, 99, 235, 0.4);
          flex-shrink: 0;
        }

        .selection-info {
          display: flex;
          flex-direction: column;
          min-width: 0;

          .sel-title {
            font-weight: 700;
            font-size: 0.92rem;
            color: #ffffff;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 220px;
            display: inline-flex;
            align-items: baseline;
            gap: 5px;

            .sel-roll {
              font-weight: 500;
              color: #93c5fd;
              font-size: 0.8rem;
              white-space: nowrap;
            }
          }

          .sel-sub {
            font-size: 0.72rem;
            color: #94a3b8;
            white-space: nowrap;
          }
        }
      }

      .bar-center {
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: 0 16px;
        border-left: 1px solid rgba(255, 255, 255, 0.15);
        border-right: 1px solid rgba(255, 255, 255, 0.15);
        flex-shrink: 0;

        .total-label {
          font-size: 0.7rem;
          color: #94a3b8;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          line-height: 1.1;
        }

        .total-amount {
          font-size: 1.25rem;
          color: #4ade80;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          line-height: 1.2;
          text-shadow: 0 0 12px rgba(74, 222, 128, 0.25);
          white-space: nowrap;
        }
      }

      .bar-actions-section {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
      }

      .btn-clear {
        color: #94a3b8 !important;
        font-size: 0.82rem !important;
        font-weight: 600;
        height: 38px;
        border-radius: 8px;
        padding: 0 10px !important;
        min-width: auto !important;
        display: inline-flex !important;
        align-items: center !important;
        gap: 4px;
        white-space: nowrap !important;
        transition: all 0.15s ease;

        .clear-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
          line-height: 16px;
        }

        &:hover {
          color: #f1f5f9 !important;
          background: rgba(255, 255, 255, 0.08) !important;
        }
      }

      .btn-upi-multi,
      .btn-collect-multi {
        height: 42px !important;
        border-radius: 50px !important;
        white-space: nowrap !important;
        flex-shrink: 0 !important;
        font-weight: 700 !important;
        letter-spacing: 0.2px;
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;

        ::ng-deep .mdc-button__label {
          display: inline-flex !important;
          align-items: center !important;
          gap: 6px !important;
          white-space: nowrap !important;
          line-height: 1 !important;
        }

        .action-btn-icon {
          font-size: 19px !important;
          width: 19px !important;
          height: 19px !important;
          line-height: 19px !important;
        }
      }

      .btn-upi-multi {
        background: linear-gradient(135deg, #059669 0%, #10b981 100%) !important;
        color: #ffffff !important;
        padding: 0 18px !important;
        box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);

        &:hover {
          background: linear-gradient(135deg, #047857 0%, #059669 100%) !important;
          box-shadow: 0 6px 18px rgba(16, 185, 129, 0.45);
          transform: translateY(-1px);
        }
      }

      .btn-collect-multi {
        background: linear-gradient(135deg, #16a34a 0%, #22c55e 100%) !important;
        color: #ffffff !important;
        padding: 0 20px !important;
        box-shadow: 0 4px 14px rgba(34, 197, 94, 0.4);

        .action-btn-amount {
          background: rgba(0, 0, 0, 0.22);
          padding: 2px 7px;
          border-radius: 12px;
          font-size: 0.8rem;
          font-weight: 700;
          letter-spacing: 0.3px;
        }

        &:hover {
          background: linear-gradient(135deg, #15803d 0%, #16a34a 100%) !important;
          box-shadow: 0 6px 20px rgba(34, 197, 94, 0.5);
          transform: translateY(-1px);
        }
      }

      @keyframes dockSlideUp {
        from {
          opacity: 0;
          transform: translate(-50%, 20px) scale(0.96);
        }
        to {
          opacity: 1;
          transform: translate(-50%, 0) scale(1);
        }
      }

      /* Responsive Breakpoint 1: Medium Screens & Tablets (max-width: 900px) */
      @media (max-width: 900px) {
        border-radius: 20px;
        padding: 10px 14px;
        gap: 12px;
        bottom: 18px;

        .bar-left .selection-info .sel-title {
          max-width: 140px;
        }

        .bar-center {
          padding: 0 12px;
        }

        .btn-upi-multi {
          padding: 0 14px !important;
        }

        .btn-collect-multi {
          padding: 0 16px !important;
        }
      }

      /* Responsive Breakpoint 2: Small Tablets & Mobiles (max-width: 720px) */
      @media (max-width: 720px) {
        flex-direction: column;
        border-radius: 18px;
        padding: 12px 14px;
        gap: 10px;
        width: calc(100% - 24px);
        max-width: 480px;
        bottom: max(14px, env(safe-area-inset-bottom, 14px));

        .bar-info-section {
          width: 100%;
          justify-content: space-between;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          padding-bottom: 8px;
        }

        .bar-center {
          border-left: none;
          border-right: none;
          padding: 0;
          align-items: flex-end;
        }

        .bar-actions-section {
          width: 100%;
          justify-content: stretch;
          gap: 8px;

          .btn-clear {
            padding: 0 6px !important;
          }

          .btn-upi-multi,
          .btn-collect-multi {
            flex: 1 1 0;
            justify-content: center;
            height: 38px !important;
            padding: 0 8px !important;
            font-size: 0.8rem !important;

            ::ng-deep .mdc-button__label {
              gap: 4px !important;
            }
          }
        }
      }

      /* Responsive Breakpoint 3: Compact Phones (max-width: 420px) */
      @media (max-width: 420px) {
        padding: 10px 12px;
        border-radius: 16px;

        .bar-left .selection-info .sel-title {
          max-width: 120px;
          font-size: 0.86rem;
        }

        .bar-center .total-amount {
          font-size: 1.1rem;
        }

        .bar-actions-section {
          .btn-clear .clear-text {
            display: none;
          }

          .btn-upi-multi .action-btn-text {
            font-size: 0.78rem;
          }

          .btn-collect-multi {
            .action-btn-text {
              font-size: 0.78rem;
            }
            .action-btn-amount {
              display: none;
            }
          }
        }
      }
    }

    /* UPI Collections Strip & Table Styles */
    .upi-summary-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      padding: 16px 20px;
      background: transparent;
      border-bottom: 1px solid #f1f5f9;

      .upi-summary-item {
        display: flex;
        align-items: center;
        gap: 14px;
        background: #ffffff;
        padding: 12px 16px;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);

        .upi-item-icon {
          width: 42px;
          height: 42px;
          border-radius: 10px;
          background: #eff6ff;
          color: #2563eb;
          display: flex;
          align-items: center;
          justify-content: center;
          mat-icon { font-size: 22px; width: 22px; height: 22px; }

          &.green-icon {
            background: #f0fdf4;
            color: #16a34a;
          }

          &.purple-icon {
            background: #faf5ff;
            color: #9333ea;
          }
        }

        .upi-item-data {
          display: flex;
          flex-direction: column;
          gap: 2px;

          .upi-data-label {
            font-size: 0.74rem;
            color: #64748b;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.02em;
          }

          .upi-data-val {
            font-size: 1.05rem;
            color: #0f172a;
            font-weight: 800;

            &.green-text {
              color: #15803d;
            }
          }
        }
      }
    }

    .btn-refresh-upi {
      height: 48px;
      border-radius: 8px;
      color: #15803d;
      border-color: #86efac;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
      &:hover { background: #dcfce7; }
    }

    .upi-data-table {
      .ist-date-cell {
        font-size: 0.82rem;
        color: #334155;
        font-weight: 600;
        white-space: nowrap;
      }

      .rcpt-badge-link {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: #2563eb;
        font-weight: 700;
        font-size: 0.85rem;
        cursor: pointer;
        padding: 3px 8px;
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        border-radius: 6px;
        transition: all 0.15s ease;
        text-decoration: none;

        .link-icon { font-size: 15px; width: 15px; height: 15px; color: #2563eb; }

        &:hover {
          background: #dbeafe;
          border-color: #60a5fa;
        }
      }

      .inv-ref-text {
        font-size: 0.82rem;
        color: #475569;
        font-weight: 600;
      }

      .upi-paid-amt {
        font-size: 0.95rem;
        color: #15803d;
        font-weight: 800;
      }

      .utr-pill-wrap {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: #f1f5f9;
        border: 1px solid #cbd5e1;
        padding: 3px 6px 3px 8px;
        border-radius: 6px;
        white-space: nowrap;
        vertical-align: middle;
        max-width: 100%;
        box-sizing: border-box;

        .utr-code {
          font-family: 'Consolas', 'Courier New', monospace;
          font-weight: 700;
          font-size: 0.8rem;
          color: #0f172a;
          white-space: nowrap;
          user-select: all;
          line-height: 1.2;
        }

        .utr-copy-btn {
          width: 22px !important;
          height: 22px !important;
          min-width: 22px !important;
          min-height: 22px !important;
          padding: 0 !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 50% !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          position: relative !important;
          flex-shrink: 0 !important;
          line-height: 1 !important;
          box-sizing: border-box !important;
          background: transparent !important;
          cursor: pointer;
          transition: all 0.15s ease;

          ::ng-deep .mat-mdc-button-touch-target {
            display: none !important;
          }

          ::ng-deep .mat-mdc-button-persistent-ripple,
          ::ng-deep .mat-ripple {
            display: none !important;
          }

          mat-icon {
            font-size: 13px !important;
            width: 13px !important;
            height: 13px !important;
            line-height: 13px !important;
            color: #64748b;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            margin: 0 !important;
            padding: 0 !important;
            transition: color 0.15s ease, transform 0.15s ease;
          }

          &:hover {
            background-color: #cbd5e1 !important;
            box-shadow: 0 0 0 4px rgba(148, 163, 184, 0.25) !important;

            mat-icon {
              color: #1e40af !important;
              transform: scale(1.08);
            }
          }

          &:active {
            background-color: #94a3b8 !important;
            transform: scale(0.95);
          }
        }
      }

      .payer-info-cell {
        display: flex;
        flex-direction: column;
        gap: 1px;

        .vpa-text {
          font-weight: 700;
          color: #1e40af;
          font-size: 0.82rem;
        }

        .payer-sub {
          color: #64748b;
          font-size: 0.74rem;
        }
      }

      .upi-status-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 10px;
        border-radius: 14px;
        font-size: 0.76rem;
        font-weight: 700;

        &.verified {
          background: #dcfce7;
          color: #15803d;
          border: 1px solid #86efac;
          mat-icon { font-size: 14px; width: 14px; height: 14px; }
        }
      }

      .btn-view-receipt {
        height: 32px;
        font-size: 0.78rem;
        font-weight: 600;
        color: #2563eb;
        border-color: #bfdbfe;
        mat-icon { font-size: 15px; width: 15px; height: 15px; margin-right: 4px; }
        &:hover { background: #eff6ff; }
      }
    }

    @keyframes slideUp {
      from {
        transform: translate(-50%, 40px);
        opacity: 0;
      }
      to {
        transform: translate(-50%, 0);
        opacity: 1;
      }
    }

    /* All Mode Responsive Layout Rules */
    @media (max-width: 1024px) {
      .fee-kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .filter-toolbar {
        gap: 8px;
        .search-field { flex: 2 1 200px; }
        .status-filter { flex: 1 1 120px; }
        .class-filter { flex: 1 1 150px; }
        .batch-filter { flex: 1 1 160px; }
      }
    }

    @media (max-width: 1024px) {
      .header-actions {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;

        .header-action-buttons {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
          width: 100%;

          .header-action-pill {
            width: 100%;
            justify-content: center;
          }
        }
      }

      .fees-nav-deck {
        flex-wrap: wrap;
        gap: 10px;

        .fees-nav-tabs-wrapper {
          flex: 1 1 auto;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
        }

        .fees-nav-actions {
          flex-shrink: 0;
        }
      }
    }

    @media (max-width: 640px) {
      .fee-kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 9px;
      }
      .fee-kpi-card {
        padding: 10px 10px;
        gap: 8px;
        border-radius: 10px;
        align-items: flex-start;
      }
      .fee-kpi-icon {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
      .fee-kpi-body {
        .fee-kpi-label { font-size: 0.63rem; line-height: 1.2; }
        .fee-kpi-value { font-size: 1.02rem; word-break: break-word; }
        .fee-kpi-sub { font-size: 0.66rem; }
      }
      .quick-status-bar {
        padding: 10px 14px;
      }
      .header-actions {
        gap: 10px;

        .header-text-group {
          h2 {
            font-size: 1.25rem;
          }
          p {
            font-size: 0.8rem;
          }
        }

        .header-action-buttons {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 7px;
          width: 100%;

          .header-action-pill {
            width: 100%;
            min-width: 0;
            height: 38px;
            justify-content: center;
            padding: 0 8px;
            font-size: 0.74rem;
            gap: 6px;
            box-sizing: border-box;

            .pill-label {
              font-size: 0.73rem;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }

            .pill-icon-box {
              width: 22px;
              height: 22px;
              flex-shrink: 0;

              mat-icon {
                font-size: 15px;
                width: 15px;
                height: 15px;
              }
            }
          }
        }
      }

      .fees-nav-deck {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
        padding: 0;
        background: transparent;
        border: none;
        box-shadow: none;

        .fees-nav-tabs-wrapper {
          width: 100%;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 4px;
          padding: 3px;
          box-sizing: border-box;

          .nav-tab-pill {
            width: 100%;
            justify-content: center;
            padding: 7px 6px;
            font-size: 0.78rem;
            gap: 5px;

            .tab-label {
              font-size: 0.76rem;
            }

            .tab-icon-wrap {
              width: 20px;
              height: 20px;

              mat-icon {
                font-size: 14px;
                width: 14px;
                height: 14px;
              }
            }

            .nav-badge {
              padding: 1px 5px;
              font-size: 0.68rem;
            }
          }
        }

        .fees-nav-actions {
          width: 100%;
          margin-left: 0;

          .ai-copilot-pill-btn {
            width: 100%;
            justify-content: center;
            padding: 8px 12px;
          }
        }
      }
    }

    @media (max-width: 768px) {

      .filter-toolbar {
        padding: 12px 14px 0 14px;
        flex-direction: column;
        align-items: stretch;

        .search-field,
        .status-filter,
        .class-filter,
        .batch-filter,
        .date-range-filter {
          width: 100% !important;
          min-width: 100% !important;
          flex: none;
        }
      }

      .multi-collect-bar {
        width: calc(100% - 24px);
        max-width: 500px;
        flex-direction: column;
        gap: 10px;
        padding: 12px 16px;
        border-radius: 16px;

        .bar-center {
          border: none;
          padding: 0;
        }

        .bar-right {
          width: 100%;
          justify-content: space-between;
        }
      }

      .scroll-fab-dock {
        right: 4px;
        bottom: 60px;
        padding: 3px;
        .scroll-fab-btn {
          width: 30px;
          height: 30px;
          mat-icon { font-size: 19px; width: 19px; height: 19px; }
        }
      }
    }

    @keyframes scrollNudgeUp {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-2.5px); }
    }

    @keyframes scrollNudgeDown {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(2.5px); }
    }

    .scroll-fab-dock {
      position: fixed;
      right: 6px;
      bottom: 56px;
      z-index: 90;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(8px);
      border: 1.5px solid #bfdbfe;
      box-shadow: 0 8px 24px -4px rgba(30, 64, 175, 0.22), 0 2px 6px rgba(15, 23, 42, 0.08);
      transition: bottom 0.25s ease, transform 0.2s ease, box-shadow 0.2s ease;

      &.has-multi-bar {
        bottom: 112px;
      }

      .scroll-fab-divider {
        width: 20px;
        height: 1px;
        background: #dbeafe;
      }

      .scroll-fab-btn {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        border: none;
        background: #eff6ff;
        color: #1d4ed8;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }

        &:not(.active-dir) {
          background: #f8fafc;
          color: #94a3b8;
        }

        &.up-btn.active-dir mat-icon {
          animation: scrollNudgeUp 1.8s ease-in-out infinite;
        }

        &.down-btn.active-dir mat-icon {
          animation: scrollNudgeDown 1.8s ease-in-out infinite;
        }

        &:hover {
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff;
          transform: scale(1.08);
          box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);

          mat-icon {
            animation: none;
          }
        }

        &:active {
          transform: scale(0.95);
        }
      }
    }
  `]
})
export class FeesComponent implements OnInit, OnDestroy {
  invoices: FeeInvoicePagedItem[] = [];
  batches: BatchDto[] = [];
  schoolClasses: SchoolClassDto[] = [];
  loading = false;
  private refreshSub?: Subscription;

  // Mode Navigation
  currentActiveTab: 'invoices' | 'upi' = 'invoices';

  // Online UPI Collections Data State
  upiTransactions: OnlineUpiTransactionItem[] = [];
  upiTotalCount = 0;
  upiPageIndex = 0;
  upiPageSize = 10;
  upiSearchTerm = '';
  upiLoading = false;
  upiDisplayedColumns: string[] = [
    'paymentDate',
    'receiptNumber',
    'studentName',
    'invoiceNumber',
    'amountPaid',
    'upiRrn',
    'payerVpa',
    'status',
    'actions'
  ];

  pendingStudents: PendingInvoicingStudent[] = [];
  loadingPending = false;
  generatingPending = false;
  bannerDismissed = false;
  pendingStudentSearchQuery: string = '';

  get filteredPendingStudents(): PendingInvoicingStudent[] {
    if (!this.pendingStudentSearchQuery || !this.pendingStudentSearchQuery.trim()) {
      return this.pendingStudents;
    }
    const q = this.pendingStudentSearchQuery.trim().toLowerCase();
    return (this.pendingStudents || []).filter(s =>
      (s.studentName && s.studentName.toLowerCase().includes(q)) ||
      (s.rollNumber && s.rollNumber.toLowerCase().includes(q)) ||
      (s.admissionNumber && s.admissionNumber.toLowerCase().includes(q)) ||
      (s.className && s.className.toLowerCase().includes(q)) ||
      (s.batchName && s.batchName.toLowerCase().includes(q))
    );
  }

  upcomingCycle: UpcomingBillingCycleInfo | null = null;
  upcomingBannerDismissed = false;
  loadingUpcoming = false;
  hasCheckedUpcomingCycle = false;

  get isAutoPilotBadgeVisible(): boolean {
    if (!this.settingsService.autoPilotInvoicing()) {
      return false;
    }

    const scheduledDay = this.settingsService.autoPilotInvoicingDay() || 25;
    // Strict IST (Asia/Kolkata) day check: visible ONLY on the configured Auto-Pilot day of the month
    const istDay = Number(
      new Intl.DateTimeFormat('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date())
    );
    return istDay === scheduledDay;
  }

  getGenerateInvoiceTooltip(): string {
    if (this.isAutoPilotBadgeVisible) {
      return `Generate Monthly Fee Invoices (Auto-Pilot Active - Auto-bills on ${this.settingsService.getAutoPilotDayOrdinal()} of month)`;
    }
    return 'Generate Monthly Batch / Class Fee Invoices';
  }

  pageIndex = 0;
  pageSize = 10;
  totalCount = 0;
  summaryTotalAmount = 0;
  summaryPaidAmount = 0;
  summaryDueAmount = 0;
  summaryPendingCount = 0;
  searchTerm = '';

  get collectionPercent(): number {
    if (this.summaryTotalAmount <= 0) return 0;
    return Math.min(100, Math.round((this.summaryPaidAmount / this.summaryTotalAmount) * 100));
  }
  selectedStatusFilter = '';
  siblingsOnlyFilter = false;
  siblingStudentCount = 0;
  siblingFamilyCount = 0;
  siblingInvoiceCount = 0;
  suspendedOnlyFilter = false;
  suspendedStudentCount = 0;
  suspendedInvoiceCount = 0;
  selectedBatchFilter = '';
  selectedClassFilter = '';
  selectedSectionFilter = '';
  selectedRollNumberFilter = '';
  selectedBillingCycleFilter = '';
  selectedMonthFilter: number | null = null;
  readonly currentIstYear: number = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date()));
  readonly billingYearOptions: number[] = [
    this.currentIstYear + 1,
    this.currentIstYear,
    this.currentIstYear - 1,
    this.currentIstYear - 2
  ];
  billingYearControl = new FormControl<number | null>(this.currentIstYear);
  selectedYearFilter: number | null = this.currentIstYear;
  tillCurrentMonthFilter = false;
  dueFromFilter = '';
  dueToFilter = '';
  hiddenFutureInvoiceCount = 0;
  hiddenFutureDueAmount = 0;
  priorYearArrearCount = 0;
  priorYearArrearAmount = 0;
  effectiveCutoffLabel = '';
  availableSectionsForClass: SchoolSectionDto[] = [];
  sortBy = 'dueDate';
  sortDescending = true;

  invoiceFilterForm = new FormGroup({
    searchTerm: new FormControl('', { nonNullable: true }),
    status: new FormControl('', { nonNullable: true }),
    classId: new FormControl('', { nonNullable: true }),
    sectionId: new FormControl('', { nonNullable: true }),
    batchId: new FormControl('', { nonNullable: true }),
    dueFromDate: new FormControl<Date | null>(null),
    dueToDate: new FormControl<Date | null>(null)
  });

  displayedColumns = [
    'select',
    'invoiceNumber',
    'studentName',
    'batchName',
    'title',
    'totalAmount',
    'paidAmount',
    'dueAmount',
    'dueDate',
    'status',
    'actions'
  ];

  selectedInvoices: FeeInvoicePagedItem[] = [];

  get selectedStudentId(): string | null {
    return this.selectedInvoices.length > 0 ? this.selectedInvoices[0].studentId : null;
  }

  get selectedStudentName(): string {
    return this.selectedInvoices.length > 0 ? this.selectedInvoices[0].studentName : '';
  }

  get selectedRollNumber(): string {
    return this.selectedInvoices.length > 0 ? this.selectedInvoices[0].rollNumber : '';
  }

  get totalSelectedDue(): number {
    return this.selectedInvoices.reduce((acc, curr) => acc + curr.dueAmount, 0);
  }

  canSelectInvoice(inv: FeeInvoicePagedItem): boolean {
    return inv.dueAmount > 0 && inv.status !== 'Cancelled' && inv.status !== 'Paid';
  }

  isInvoiceDisabled(inv: FeeInvoicePagedItem): boolean {
    if (!this.canSelectInvoice(inv)) return true;
    if (this.selectedStudentId && inv.studentId !== this.selectedStudentId) {
      return true; // only allow selecting for the same student
    }
    return false;
  }

  getSelectTooltip(inv: FeeInvoicePagedItem): string {
    if (this.selectedStudentId && inv.studentId !== this.selectedStudentId) {
      return `Multi-collect is per student. Only ${this.selectedStudentName}'s invoices can be selected together.`;
    }
    return 'Select for multi-invoice payment collection';
  }

  isInvoiceSelected(inv: FeeInvoicePagedItem): boolean {
    return this.selectedInvoices.some(i => i.id === inv.id);
  }

  toggleInvoiceSelection(inv: FeeInvoicePagedItem): void {
    const idx = this.selectedInvoices.findIndex(i => i.id === inv.id);
    if (idx >= 0) {
      this.selectedInvoices.splice(idx, 1);
    } else {
      if (this.selectedStudentId && this.selectedStudentId !== inv.studentId) {
        this.selectedInvoices = [inv];
      } else {
        this.selectedInvoices.push(inv);
      }
    }
  }

  hasSelectableRows(): boolean {
    return this.invoices.some(i => this.canSelectInvoice(i));
  }

  isAllSelected(): boolean {
    const selectable = this.invoices.filter(i => this.canSelectInvoice(i));
    if (selectable.length === 0) return false;
    const studentId = this.selectedStudentId || selectable[0].studentId;
    const studentSelectable = selectable.filter(i => i.studentId === studentId);
    return studentSelectable.length > 0 && studentSelectable.every(i => this.isInvoiceSelected(i));
  }

  isSomeSelected(): boolean {
    return this.selectedInvoices.length > 0 && !this.isAllSelected();
  }

  toggleAllVisibleRows(event: any): void {
    if (event.checked) {
      const selectable = this.invoices.filter(i => this.canSelectInvoice(i));
      if (selectable.length === 0) return;
      const studentId = this.selectedStudentId || selectable[0].studentId;
      const forStudent = selectable.filter(i => i.studentId === studentId);
      this.selectedInvoices = [...forStudent];
    } else {
      this.clearSelection();
    }
  }

  clearSelection(): void {
    this.selectedInvoices = [];
  }

  openMultiCollectModal(): void {
    if (this.selectedInvoices.length === 0) return;

    const first = this.selectedInvoices[0];
    const totalAmount = this.totalSelectedDue;
    const invCount = this.selectedInvoices.length;
    const invTitles = this.selectedInvoices.map(i => i.title).join(', ');

    const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
      data: {
        studentId: first.studentId,
        studentName: first.studentName,
        rollNumber: first.rollNumber,
        className: first.className,
        sectionName: first.sectionName,
        batchName: first.batchName,
        parentWhatsAppPhone: first.parentWhatsAppPhone,
        studentAdvanceBalance: first.studentAdvanceBalance || 0,
        totalOutstandingDue: totalAmount,
        initialAmount: totalAmount,
        selectedInvoicesCount: invCount,
        selectedInvoicesDetails: invTitles,
        branchName: this.authService.getCurrentBranchName(),
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.clearSelection();
        this.loadInvoices();
        this.loadPendingStudents();
        this.openReceiptAndScrollTop(res, this.authService.getCurrentBranchName());
      }
    });
  }

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  @ViewChild('feeInvoicesTableSection', { read: ElementRef }) feeInvoicesTableSection?: ElementRef<HTMLElement>;

  private pendingScrollToInvoices = false;
  private autoExpandedFutureForStudent = false;
  private printAdmissionAfterCollect = false;
  canScrollUp = false;
  canScrollDown = true;
  private boundScrollHandler = () => this.updateScrollIndicators();
  private attachedScrollEl: Element | null = null;

  // Agentic AI Smart Fee Collector Properties (defaults to hidden on page load)
  isAiFeeOpen = false;
  isAiFeeListening = false;
  aiFeePromptText = '';
  aiFeeSpeechLang = 'hi-IN';
  private aiFeeSub?: Subscription;
  private routeSub?: Subscription;
  selectedStudentIdFilter = '';
  selectedStudentNameFilter = '';
  printingStudentLedger = false;
  returnSource = '';
  private location = inject(Location);

  get returnSourceLabel(): string {
    if (this.returnSource === 'students') return 'Students';
    if (this.returnSource === 'dashboard') return 'Dashboard';
    return 'Previous Page';
  }

  goBackToSource(): void {
    if (this.returnSource === 'students') {
      this.router.navigate(['/students']);
    } else if (this.returnSource === 'dashboard') {
      this.router.navigate(['/dashboard']);
    } else {
      this.location.back();
    }
  }

  constructor(
    private feesService: FeesService,
    private coachingService: CoachingService,
    private batchesService: BatchesService,
    private schoolService: SchoolService,
    private confirmDialog: ConfirmDialogService,
    private authService: AuthService,
    private hostelService: HostelService,
    public settingsService: QuickSettingsService,
    private aiCopilotService: AiErpCopilotService,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  private readonly secureRoute = inject(SecureRouteStateService);

  get hasSchoolModule(): boolean { return this.authService.hasSchoolModule(); }
  get hasCoachingModule(): boolean { return this.authService.hasCoachingModule(); }
  get hasHostelModule(): boolean { return this.authService.hasHostelModule(); }
  get hasLibraryModule(): boolean { return this.authService.hasLibraryModule(); }
  get hasTransportModule(): boolean { return this.authService.hasTransportModule(); }

  ngOnInit(): void {
    if (this.hasCoachingModule) this.loadBatches();
    if (this.hasSchoolModule) this.loadSchoolClasses();

    this.routeSub = this.route.queryParams.subscribe(params => {
      const decoded = this.secureRoute.readParams<{
        studentId?: string;
        studentName?: string;
        from?: string;
        printAdmissionAfterCollect?: string;
      }>(params, this.route, ['studentId', 'studentName', 'from', 'printAdmissionAfterCollect']);
      const sid = (decoded?.studentId || '').trim();
      const sname = (decoded?.studentName || '').trim();
      this.returnSource = (decoded?.from || '').trim().toLowerCase();
      this.printAdmissionAfterCollect = decoded?.printAdmissionAfterCollect === '1';
      if (sid) {
        this.selectedStudentIdFilter = sid;
        this.selectedStudentNameFilter = sname;
        this.pageIndex = 0;
        this.pendingScrollToInvoices = true;
        this.autoExpandedFutureForStudent = false;
      } else {
        this.selectedStudentIdFilter = '';
        this.selectedStudentNameFilter = '';
        this.autoExpandedFutureForStudent = false;
      }
      this.loadInvoices();
    });

    this.loadPendingStudents();
    this.loadUpcomingBillingCycle();

    this.refreshSub = this.feesService.refreshRequired$.subscribe(() => {
      this.loadInvoices();
      this.loadPendingStudents();
      this.loadUpcomingBillingCycle();
    });

    this.aiFeeSub = this.aiCopilotService.getSpeechTranscript().subscribe(text => {
      if (this.isAiFeeListening) {
        this.aiFeePromptText = text;
        this.cdr.markForCheck();
      }
    });

    this.attachScrollListener();
  }

  getBatchesForClass(classId: string): any[] {
    if (!classId) return this.batches || [];
    return (this.batches || []).filter(b => b.classId === classId);
  }

  formatBillingTitle(title: string): { line1: string; line2?: string } {
    if (!title) return { line1: '' };
    // Check if title has a range (dash/hyphen/en-dash) and mentions Quarterly or Half-Yearly
    const isMultiPeriod = /quarterly|half\s*-?\s*yearly/i.test(title);
    if (isMultiPeriod) {
      // Split on en-dash (–), em-dash (—), or hyphen (-)
      const match = title.match(/^(.+?)\s*([–—-]\s*)(.+)$/);
      if (match) {
        return {
          line1: match[1].trim() + ' –',
          line2: match[3].trim()
        };
      }
    }
    return { line1: title };
  }

  isTuitionHead(headName?: string): boolean {
    return !!headName && /tuition/i.test(headName);
  }

  isLateFeeHead(headName?: string): boolean {
    return !!headName && /late\s*fee/i.test(headName);
  }

  getSortedInvoiceItems(items?: any[]): any[] {
    if (!items || items.length === 0) return [];
    let list = items;
    // When Late Fee Rule Auto-Compute toggle is OFF, suppress only auto-computed late fines (preserve manually added Late Fine heads)
    if (!this.settingsService.lateFeeCalc()) {
      list = list.filter(it => it.description !== 'LateFeeFine');
    }
    return list.slice().sort((a, b) => {
      const getPriority = (name: string): number => {
        const n = (name || '').toLowerCase();
        if (n.includes('tuition')) return 1;
        if (n.includes('transport') || n.includes('bus') || n.includes('hostel') || n.includes('mess')) return 2;
        if (n.includes('computer') || n.includes('exam') || n.includes('annual') || n.includes('library') || n.includes('activity') || n.includes('development')) return 3;
        if (n.includes('kit') || n.includes('pen') || n.includes('uniform') || n.includes('dress') || n.includes('tie') || n.includes('belt') || n.includes('bag') || n.includes('book') || n.includes('station')) return 5;
        return 4;
      };
      return getPriority(a.headName) - getPriority(b.headName);
    });
  }

  getRemainingHeadsTooltip(items?: any[]): string {
    return this.getInvoiceBillingTooltip({ items });
  }

  getHeadMonthNote(it: any, inv: any): string {
    if (!it) return '';
    const name = (it.headName || '').toLowerCase();
    const isKit = /(kit|pen|tie|belt|bag|uniform|dress|book|station)/i.test(name);
    if (isKit) return 'One-time Kit';

    const months = this.getBilledMonthsList(inv);
    if (!months || months.length <= 1) return '';

    const shortNames = months.map(m => m.split(' ')[0].substring(0, 3)).join(', ');
    if (it.amount > 0 && Math.round(it.amount % months.length) === 0) {
      const perMo = Math.round(it.amount / months.length);
      return `${months.length} Mos: ${shortNames} @ ₹${perMo.toLocaleString('en-IN')}/mo`;
    }
    return `${months.length} Mos: ${shortNames}`;
  }

  cleanHeadName(name?: string, className?: string): string {
    if (!name) return '';
    if (className) {
      const rawCls = className.trim();
      const escapedRaw = rawCls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      name = name.replace(new RegExp(`\\s*\\(${escapedRaw}\\)\\s*`, 'gi'), ' ');
      const baseCls = rawCls.split('(')[0].trim();
      if (baseCls && baseCls !== rawCls) {
        const escapedBase = baseCls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        name = name.replace(new RegExp(`\\s*\\(${escapedBase}\\)\\s*`, 'gi'), ' ');
      }
    }
    name = name.replace(/\s*\(\s*(School|LKG|UKG|Nursery|Pre-Nursery|Prep)\s*\)\s*/gi, ' ');
    // Deduplicate identical "Title - Title" segments inside concession labels (e.g. "Offer - Offer (25%)")
    name = name.replace(/(.{4,}?)\s+-\s+\1(\s*\([^)]+\))?$/i, '$1$2');
    return name.trim();
  }

  getHeadChipClass(headName?: string): string {
    if (!headName) return 'default-head-chip';
    const n = headName.toLowerCase();
    if (n.includes('tuition')) return 'tuition-head-chip';
    if (n.includes('transport') || n.includes('bus') || n.includes('van')) return 'transport-head-chip';
    if (n.includes('coaching')) return 'coaching-head-chip';
    if (n.includes('hostel') || n.includes('mess')) return 'hostel-head-chip';
    if (n.includes('exam') || n.includes('test')) return 'exam-head-chip';
    if (n.includes('concession') || n.includes('discount') || n.includes('relief')) return 'concession-head-chip';
    if (n.includes('annual') || n.includes('development') || n.includes('admission') || n.includes('registration')) return 'annual-head-chip';
    return 'default-head-chip';
  }

  getInvoiceBillingTooltip(inv: any): string {
    if (!inv) return '';
    const lines: string[] = [];

    // 1. Determine months list with 1-based numbering
    const months = this.getBilledMonthsList(inv);
    if (months.length > 0) {
      lines.push(months.length > 1 ? `🗓️ Billed Months (${months.length} Months):` : '🗓️ Billed Month:');
      months.forEach((m, idx) => {
        lines.push(`  ${idx + 1}. ${m}`);
      });
      lines.push('');
    }

    // 2. Fee Heads Breakdown (Sorted with Tuition Fee first)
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

  getBilledMonthsList(inv: any): string[] {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    let startYear = 0;
    let startMonth = 0; // 1-12
    let monthsCount = 1;

    // A. Parse from InvoiceNumber: e.g. INV-202605Q-853 or INV-HOSTEL-202610-123
    if (inv.invoiceNumber) {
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

    // B. Check Title: e.g. "May – July 2026 (Quarterly)"
    if (inv.title) {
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
      const refDate = inv.dueDate ? new Date(inv.dueDate) : (inv.createdAt ? new Date(inv.createdAt) : new Date());
      startYear = refDate.getFullYear();
      startMonth = refDate.getMonth() + 1;
    }
    if (!startYear) startYear = new Date().getFullYear();

    // Generate month names array
    const result: string[] = [];
    for (let i = 0; i < monthsCount; i++) {
      const d = new Date(startYear, startMonth - 1 + i, 1);
      result.push(d.toLocaleString('en-IN', { month: 'long', year: 'numeric' }));
    }
    return result;
  }

  ngOnDestroy(): void {
    this.refreshSub?.unsubscribe();
    this.aiFeeSub?.unsubscribe();
    this.routeSub?.unsubscribe();
    this.detachScrollListener();
    if (this.isAiFeeListening) {
      this.aiCopilotService.stopListening();
    }
  }

  loadBatches(): void {
    this.batchesService.getBatches().subscribe({
      next: (data) => (this.batches = data),
      error: (err) => console.error('Error fetching batches:', err)
    });
  }

  loadSchoolClasses(): void {
    this.schoolService.getClasses().subscribe({
      next: (data) => (this.schoolClasses = data),
      error: (err) => console.error('Error fetching school classes:', err)
    });
  }

  loadInvoices(): void {
    this.loading = true;
    this.feesService
      .getInvoicesPaged(
        this.pageIndex + 1,
        this.pageSize,
        this.searchTerm,
        this.selectedBatchFilter,
        this.selectedClassFilter,
        this.selectedStatusFilter,
        this.sortBy,
        this.sortDescending,
        this.selectedSectionFilter,
        this.selectedRollNumberFilter,
        this.selectedBillingCycleFilter,
        this.selectedMonthFilter,
        this.selectedYearFilter,
        this.selectedStudentIdFilter,
        this.siblingsOnlyFilter,
        this.suspendedOnlyFilter,
        this.dueFromFilter,
        this.dueToFilter,
        this.effectiveTillCurrentMonthParam
      )
      .subscribe({
        next: (result) => {
          this.invoices = result.items;
          this.totalCount = result.totalCount;
          this.hiddenFutureInvoiceCount = result.hiddenFutureInvoiceCount ?? 0;
          this.hiddenFutureDueAmount = result.hiddenFutureDueAmount ?? 0;
          this.priorYearArrearCount = result.priorYearArrearCount ?? 0;
          this.priorYearArrearAmount = result.priorYearArrearAmount ?? 0;
          this.effectiveCutoffLabel = result.effectiveCutoffLabel ?? '';
          if (typeof result.siblingStudentCount === 'number') {
            this.siblingStudentCount = result.siblingStudentCount;
          }
          if (typeof result.siblingFamilyCount === 'number') {
            this.siblingFamilyCount = result.siblingFamilyCount;
          }
          if (typeof result.siblingInvoiceCount === 'number') {
            this.siblingInvoiceCount = result.siblingInvoiceCount;
          }
          if (typeof result.suspendedStudentCount === 'number') {
            this.suspendedStudentCount = result.suspendedStudentCount;
          }
          if (typeof result.suspendedInvoiceCount === 'number') {
            this.suspendedInvoiceCount = result.suspendedInvoiceCount;
          }
          if (typeof result.summaryTotalAmount === 'number') {
            this.summaryTotalAmount = result.summaryTotalAmount;
            this.summaryPaidAmount = result.summaryPaidAmount ?? 0;
            this.summaryDueAmount = result.summaryDueAmount ?? 0;
            this.summaryPendingCount = result.summaryPendingCount ?? 0;
          } else {
            const valid = (this.invoices || []).filter(i => i.status !== 'Cancelled');
            this.summaryTotalAmount = valid.reduce((s, i) => s + (i.totalAmount || 0), 0);
            this.summaryPaidAmount = valid.reduce((s, i) => s + (i.paidAmount || 0), 0);
            this.summaryDueAmount = valid.reduce((s, i) => s + Math.max(0, i.dueAmount || 0), 0);
            this.summaryPendingCount = (this.invoices || []).filter(i => i.status === 'Pending' || i.status === 'Partial' || i.status === 'Overdue').length;
          }
          if (
            this.selectedStudentIdFilter &&
            !this.autoExpandedFutureForStudent &&
            this.totalCount === 0 &&
            ((this.tillCurrentMonthFilter && this.hiddenFutureInvoiceCount > 0) ||
             (this.selectedYearFilter !== null && this.priorYearArrearCount > 0))
          ) {
            this.autoExpandedFutureForStudent = true;
            this.tillCurrentMonthFilter = false;
            this.selectedYearFilter = null;
            this.billingYearControl.setValue(null, { emitEvent: false });
            this.loadInvoices();
            return;
          }
          this.loading = false;
          // Keep only still-valid selections
          this.selectedInvoices = this.selectedInvoices.filter(sel =>
            this.invoices.some(inv => inv.id === sel.id && this.canSelectInvoice(inv))
          );
          if (this.pendingStudents && this.pendingStudents.length > 0 && this.invoices.length > 0) {
            const invoicedStudentIds = new Set(this.invoices.map(i => i.studentId));
            this.pendingStudents = this.pendingStudents.filter(s => !invoicedStudentIds.has(s.studentId));
          }
          if (this.pendingScrollToInvoices) {
            this.pendingScrollToInvoices = false;
            this.cdr.markForCheck();
            setTimeout(() => {
              requestAnimationFrame(() => this.scrollToInvoicesTable());
            }, 120);
          } else {
            setTimeout(() => this.updateScrollIndicators(), 100);
          }
        },
        error: (err) => {
          this.loading = false;
          console.error('Error fetching fee invoices:', err);
        }
      });
  }

  private searchDebounceTimer: any;

  onSearchInput(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.onSearch();
    }, 300);
  }

  onSearch(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.pageIndex = 0;
    this.loadInvoices();
  }

  get activeAdvancedFilterCount(): number {
    let count = 0;
    if (this.selectedRollNumberFilter) count++;
    if (this.selectedBillingCycleFilter) count++;
    if (this.selectedMonthFilter) count++;
    if (this.selectedYearFilter && this.selectedYearFilter !== this.currentIstYear) count++;
    if (this.selectedSectionFilter) count++;
    if (this.dueFromFilter || this.dueToFilter) count++;
    return count;
  }

  get hasActiveInvoiceFilters(): boolean {
    return !!(
      this.siblingsOnlyFilter ||
      this.suspendedOnlyFilter ||
      this.selectedStudentIdFilter ||
      this.searchTerm.trim() ||
      this.selectedStatusFilter ||
      this.selectedClassFilter ||
      this.selectedSectionFilter ||
      this.selectedBatchFilter ||
      this.selectedRollNumberFilter ||
      this.selectedBillingCycleFilter ||
      this.selectedMonthFilter ||
      (this.selectedYearFilter && this.selectedYearFilter !== this.currentIstYear) ||
      this.dueFromFilter ||
      this.dueToFilter
    );
  }

  get isCurrentYearModeActive(): boolean {
    return this.selectedYearFilter === this.currentIstYear
      && !this.tillCurrentMonthFilter
      && !this.selectedMonthFilter
      && !this.dueFromFilter
      && !this.dueToFilter;
  }

  get currentIstMonthLabel(): string {
    return new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata'
    }).format(new Date());
  }

  get isTillCurrentMonthActive(): boolean {
    return this.tillCurrentMonthFilter
      && !this.dueFromFilter
      && !this.dueToFilter
      && !this.selectedMonthFilter
      && !this.selectedYearFilter;
  }

  get isIncludeAllPeriodsActive(): boolean {
    return !this.tillCurrentMonthFilter
      && !this.dueFromFilter
      && !this.dueToFilter
      && !this.selectedMonthFilter
      && !this.selectedYearFilter;
  }

  get effectiveTillCurrentMonthParam(): boolean {
    return this.isTillCurrentMonthActive;
  }

  private formatDateIso(d: Date | null | undefined): string {
    if (!d || isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseIsoToPickerDate(iso: string | null | undefined): Date | null {
    if (!iso) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  }

  setBillingCutoffMode(mode: 'currentYear' | 'tillCurrent' | 'all'): void {
    this.dueFromFilter = '';
    this.dueToFilter = '';
    this.selectedMonthFilter = null;
    if (mode === 'currentYear') {
      this.tillCurrentMonthFilter = false;
      this.selectedYearFilter = this.currentIstYear;
    } else if (mode === 'tillCurrent') {
      this.tillCurrentMonthFilter = true;
      this.selectedYearFilter = null;
    } else {
      this.tillCurrentMonthFilter = false;
      this.selectedYearFilter = null;
    }
    this.billingYearControl.setValue(this.selectedYearFilter, { emitEvent: false });
    this.invoiceFilterForm.patchValue({ dueFromDate: null, dueToDate: null }, { emitEvent: false });
    this.pageIndex = 0;
    this.loadInvoices();
  }

  applyQuickYear(yr: number | null): void {
    this.selectedYearFilter = yr;
    this.billingYearControl.setValue(yr, { emitEvent: false });
    this.tillCurrentMonthFilter = false;
    this.selectedMonthFilter = null;
    this.dueFromFilter = '';
    this.dueToFilter = '';
    this.invoiceFilterForm.patchValue({ dueFromDate: null, dueToDate: null }, { emitEvent: false });
    this.pageIndex = 0;
    this.loadInvoices();
  }

  onDateRangeChange(): void {
    const v = this.invoiceFilterForm.getRawValue();
    this.dueFromFilter = this.formatDateIso(v.dueFromDate);
    this.dueToFilter = this.formatDateIso(v.dueToDate);
    if (this.dueFromFilter || this.dueToFilter) {
      this.tillCurrentMonthFilter = false;
      this.selectedMonthFilter = null;
      this.selectedYearFilter = null;
    } else {
      this.tillCurrentMonthFilter = true;
    }
    this.pageIndex = 0;
    this.loadInvoices();
  }

  clearDateRangeFilter(): void {
    this.dueFromFilter = '';
    this.dueToFilter = '';
    this.tillCurrentMonthFilter = true;
    this.invoiceFilterForm.patchValue({ dueFromDate: null, dueToDate: null }, { emitEvent: false });
    this.pageIndex = 0;
    this.loadInvoices();
  }

  getMonthShortName(m: number): string {
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return names[m - 1] || '';
  }

  openAdvancedFilterDialog(): void {
    const dialogRef = this.dialog.open(AdvancedFeeFilterDialogComponent, {
      width: '720px',
      maxWidth: '96vw',
      data: {
        current: {
          searchTerm: this.searchTerm,
          rollNumber: this.selectedRollNumberFilter,
          billingCycle: this.selectedBillingCycleFilter,
          month: this.selectedMonthFilter,
          year: this.selectedYearFilter,
          status: this.selectedStatusFilter,
          classId: this.selectedClassFilter,
          sectionId: this.selectedSectionFilter,
          batchId: this.selectedBatchFilter,
          dueFrom: this.dueFromFilter || null,
          dueTo: this.dueToFilter || null,
          tillCurrentMonth: this.tillCurrentMonthFilter
        },
        hasSchoolModule: this.hasSchoolModule,
        hasCoachingModule: this.hasCoachingModule,
        schoolClasses: this.schoolClasses,
        batches: this.batches
      }
    });

    dialogRef.afterClosed().subscribe((result: AdvancedFeeFilterResult | null | undefined) => {
      if (!result) return;
      this.selectedRollNumberFilter = result.rollNumber;
      this.selectedBillingCycleFilter = result.billingCycle;
      this.selectedMonthFilter = result.month;
      this.selectedYearFilter = result.year;
      this.billingYearControl.setValue(this.selectedYearFilter, { emitEvent: false });
      this.dueFromFilter = result.dueFrom || '';
      this.dueToFilter = result.dueTo || '';
      this.tillCurrentMonthFilter = result.tillCurrentMonth ?? !(this.dueFromFilter || this.dueToFilter || this.selectedMonthFilter || this.selectedYearFilter);

      if (result.classId) {
        const cls = this.schoolClasses.find(c => c.id === result.classId);
        this.availableSectionsForClass = cls?.sections || [];
      } else {
        this.availableSectionsForClass = [];
      }

      this.invoiceFilterForm.patchValue({
        searchTerm: result.searchTerm,
        status: result.status,
        classId: result.classId,
        sectionId: result.sectionId,
        batchId: result.batchId,
        dueFromDate: this.parseIsoToPickerDate(this.dueFromFilter),
        dueToDate: this.parseIsoToPickerDate(this.dueToFilter)
      }, { emitEvent: false });
      this.syncFiltersFromForm();
      this.onFilterChange();
    });
  }

  syncFiltersFromForm(): void {
    const v = this.invoiceFilterForm.getRawValue();
    this.searchTerm = v.searchTerm || '';
    this.selectedStatusFilter = v.status || '';
    this.selectedClassFilter = v.classId || '';
    this.selectedSectionFilter = v.sectionId || '';
    this.selectedBatchFilter = v.batchId || '';
  }

  onClassFilterChange(): void {
    const classId = this.invoiceFilterForm.get('classId')?.value || '';
    const cls = this.schoolClasses.find(c => c.id === classId);
    this.availableSectionsForClass = cls?.sections || [];
    this.invoiceFilterForm.patchValue({ sectionId: '' }, { emitEvent: false });
    this.syncFiltersFromForm();
    this.onFilterChange();
  }

  clearStudentIdFilter(): void {
    this.selectedStudentIdFilter = '';
    this.selectedStudentNameFilter = '';
    this.printAdmissionAfterCollect = false;
    this.pageIndex = 0;
    this.secureRoute.clear(this.route);
    this.loadInvoices();
  }

  resetInvoiceFilters(): void {
    this.siblingsOnlyFilter = false;
    this.suspendedOnlyFilter = false;
    this.selectedStudentIdFilter = '';
    this.selectedStudentNameFilter = '';
    this.printAdmissionAfterCollect = false;
    this.secureRoute.clear(this.route);
    this.availableSectionsForClass = [];
    this.selectedRollNumberFilter = '';
    this.selectedBillingCycleFilter = '';
    this.selectedMonthFilter = null;
    this.selectedYearFilter = this.currentIstYear;
    this.billingYearControl.setValue(this.currentIstYear, { emitEvent: false });
    this.dueFromFilter = '';
    this.dueToFilter = '';
    this.tillCurrentMonthFilter = false;
    this.invoiceFilterForm.reset({
      searchTerm: '',
      status: '',
      classId: '',
      sectionId: '',
      batchId: '',
      dueFromDate: null,
      dueToDate: null
    }, { emitEvent: false });
    this.syncFiltersFromForm();
    this.onFilterChange();
  }

  onFilterChange(): void {
    this.pageIndex = 0;
    this.loadInvoices();
  }

  applyQuickStatus(statusValue: string): void {
    if (!statusValue) {
      this.siblingsOnlyFilter = false;
      this.suspendedOnlyFilter = false;
    }
    this.invoiceFilterForm.patchValue({ status: statusValue }, { emitEvent: false });
    this.syncFiltersFromForm();
    this.onFilterChange();
  }

  toggleSiblingsOnly(): void {
    this.siblingsOnlyFilter = !this.siblingsOnlyFilter;
    this.pageIndex = 0;
    this.loadInvoices();
  }

  toggleSuspendedOnly(): void {
    this.suspendedOnlyFilter = !this.suspendedOnlyFilter;
    this.pageIndex = 0;
    this.loadInvoices();
  }

  formatUnpaidMonthsRange(raw?: string | null): string {
    return (raw || '').replace(/\s*\(\d+\s*mos?\)/i, '').trim();
  }

  resumeSuspendedStudentFromFees(inv: FeeInvoicePagedItem): void {
    this.confirmDialog.confirm(
      'Resume Suspended Student?',
      `Lift temporary suspension for "${inv.studentName}" and restore Active enrollment (Attendance & Portal access)?`,
      'primary'
    ).subscribe((confirmed) => {
      if (!confirmed) return;
      this.loading = true;
      this.coachingService.resumeStudent(inv.studentId, { remarks: 'Resumed from Fee Collection Ledger' }).subscribe({
        next: (res) => {
          this.loading = false;
          this.confirmDialog.alert('Student Resumed', res?.message || 'Student restored to Active status.', 'success');
          this.loadInvoices();
        },
        error: (err) => {
          this.loading = false;
          this.confirmDialog.alert('Resume Failed', err?.error?.message || 'Unable to resume student.', 'danger');
        }
      });
    });
  }

  onSortChange(sortState: Sort): void {
    if (!sortState.direction) {
      this.sortBy = 'dueDate';
      this.sortDescending = true;
    } else {
      this.sortBy = sortState.active;
      this.sortDescending = sortState.direction === 'desc';
    }
    this.pageIndex = 0;
    this.loadInvoices();
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadInvoices();
  }

  openInvoiceBreakdown(inv: FeeInvoicePagedItem): void {
    if (!inv) return;
    const dialogRef = this.dialog.open(FeeInvoiceBreakdownDialogComponent, {
      width: '720px',
      maxWidth: '96vw',
      panelClass: 'invoice-breakdown-dialog-panel',
      data: {
        invoice: inv,
        instituteName: this.authService.getInstituteName() || this.authService.currentUser()?.instituteName || '',
        branchName: inv.branchName || this.authService.getCurrentBranchName()
      }
    });

    dialogRef.afterClosed().subscribe((res: BreakdownDialogResult | undefined) => {
      if (!res || !res.action) return;
      if (res.action === 'collect' && res.invoice) {
        this.openCollectFeeModal(res.invoice);
      } else if (res.action === 'upi' && res.invoice) {
        this.openUpiPaymentModal(res.invoice);
      } else if (res.action === 'receipt' && res.invoice) {
        this.openReceiptForInvoice(res.invoice);
      } else if (res.action === 'due-slip' && res.invoice) {
        this.openDueReceiptModal(res.invoice);
      } else if (res.action === 'ledger' && res.studentId) {
        this.openStudentLedger(res.studentId);
      } else if (res.action === 'whatsapp' && res.invoice) {
        this.sendReminder(res.invoice);
      } else if (res.action === 'student-discount' && res.invoice) {
        this.openStudentDiscountDialog(res.invoice, res.initialFeeHeadId, res.initialHeadName);
      }
    });
  }

  // ════════════════════════════════════════════════════════════
  // AGENTIC AI SMART FEE COLLECTOR COPILOT METHODS
  // ════════════════════════════════════════════════════════════
  toggleAiFeePanel(): void {
    this.isAiFeeOpen = !this.isAiFeeOpen;
    if (!this.isAiFeeOpen) {
      this.clearAiFee();
    }
  }

  toggleAiFeeSpeech(): void {
    if (!this.aiCopilotService.isSpeechSupported()) {
      this.confirmDialog.alert(
        'Speech Recognition Unavailable',
        'Web Speech API is not supported in this browser. Please use Google Chrome or type your command directly.',
        'warning'
      );
      return;
    }
    if (this.isAiFeeListening) {
      this.aiCopilotService.stopListening();
      this.isAiFeeListening = false;
    } else {
      this.isAiFeeListening = true;
      this.aiCopilotService.startListening(this.aiFeeSpeechLang);
    }
  }

  toggleAiFeeLang(): void {
    this.aiFeeSpeechLang = this.aiFeeSpeechLang === 'hi-IN' ? 'en-IN' : 'hi-IN';
    if (this.isAiFeeListening) {
      this.aiCopilotService.restartWithLanguage(this.aiFeeSpeechLang);
    }
  }

  onAiFeePromptInput(): void {
    if (this.isAiFeeListening && (!this.aiFeePromptText || !this.aiFeePromptText.trim())) {
      this.aiCopilotService.restartListening(this.aiFeeSpeechLang);
    }
  }

  clearAiFee(): void {
    this.aiFeePromptText = '';
    this.aiCopilotService.stopListening();
    this.isAiFeeListening = false;
  }

  private levenshtein(a: string, b: string): number {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    return matrix[b.length][a.length];
  }

  private normalizePhonetic(str: string): string {
    return (str || '')
      .toLowerCase()
      .trim()
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/w/g, 'v')
      .replace(/k/g, 'c')
      .replace(/sh/g, 's')
      .replace(/th/g, 't')
      .replace(/ph/g, 'f')
      .replace(/aa/g, 'a')
      .replace(/e/g, 'i') // Indian phonetic vowel normalization: e -> i (e.g. renu/reenu -> rinu)
      .replace(/[^a-z0-9]/g, '');
  }

  executeAiFeeCollection(): void {
    const raw = (this.aiFeePromptText || '').trim();
    if (!raw) return;

    const parsed = this.aiCopilotService.parseFeeCommand(raw);
    const qInv = (parsed.invoiceNumber || '').toLowerCase().trim();
    const qName = (parsed.studentName || '').toLowerCase().trim();
    const qRoll = (parsed.rollNumber || '').toLowerCase().trim();
    const latinQ = this.aiCopilotService.devanagariToLatin(qName);
    const normQ = this.normalizePhonetic(latinQ || qName);

    // 1. Direct, Invoice Number, or Phonetic Match in loaded page
    let match = this.invoices.find(inv => {
      const iNum = (inv.invoiceNumber || '').toLowerCase();
      const matchInv = qInv && (
        iNum === qInv ||
        iNum.includes(qInv) ||
        qInv.includes(iNum)
      );
      const matchRoll = qRoll && (
        (inv.rollNumber && inv.rollNumber.toLowerCase() === qRoll) ||
        (inv.invoiceNumber && inv.invoiceNumber.toLowerCase() === qRoll)
      );
      const sName = (inv.studentName || '').toLowerCase();
      const normS = this.normalizePhonetic(sName);
      const matchName = qName && (
        sName.includes(qName) ||
        (latinQ && sName.includes(latinQ)) ||
        (normQ.length >= 2 && normS === normQ) ||
        (normQ.length >= 2 && normS.includes(normQ)) ||
        (normQ.length >= 2 && normQ.includes(normS)) ||
        (normS.length >= 2 && normQ.length >= 2 && normS[0] === normQ[0] && this.levenshtein(normS, normQ) <= 1)
      );
      return matchInv || matchRoll || matchName;
    });

    // 2. Intelligent Roster Matching (resolves voice acoustic mishearings like "रीमिक्स" / "रेणु" -> "rinu")
    if (!match && !qInv && (normQ.length >= 2 || latinQ.length >= 2)) {
      const queryStr = normQ || latinQ;
      match = this.invoices.find(inv => {
        const normS = this.normalizePhonetic(inv.studentName || '');
        if (!normS || normS.length < 2) return false;
        if (normS === normQ || (normS[0] === queryStr[0] && this.levenshtein(normS, queryStr) <= 1)) return true;
        const prefixLen = Math.min(2, Math.min(queryStr.length, normS.length));
        return queryStr.substring(0, prefixLen) === normS.substring(0, prefixLen);
      });
    }

    if (match) {
      this.openCollectFeeModal(match, parsed.amount, parsed.paymentModeId);
      if (this.isAiFeeListening) {
        this.aiCopilotService.stopListening();
        this.isAiFeeListening = false;
      }
    } else {
      // Check if student exists in pending admissions awaiting invoice
      const pendingMatch = this.pendingStudents.find(s => 
        (s.studentName && s.studentName.toLowerCase() === qName) ||
        (normQ.length >= 2 && this.normalizePhonetic(s.studentName || '') === normQ) ||
        (normQ.length >= 2 && s.studentName && this.normalizePhonetic(s.studentName)[0] === normQ[0] && this.levenshtein(this.normalizePhonetic(s.studentName), normQ) <= 1)
      );

      if (pendingMatch) {
        this.confirmDialog.confirm(
          'New Admission Awaiting Invoice',
          `"${pendingMatch.studentName}" naya admission hai aur iska abhi tak koi fee invoice generate nahi hua hai. Kya aap abhi invoice generate karna chahte hain?`,
          'primary',
          'Generate Invoice'
        ).subscribe((confirmed: boolean) => {
          if (confirmed) {
            this.generateForPendingStudent(pendingMatch);
          }
        });
        if (this.isAiFeeListening) {
          this.aiCopilotService.stopListening();
          this.isAiFeeListening = false;
        }
        return;
      }

      // Resolve acoustic variations (e.g. voice transcribed "रेणु" / "reenu" -> mapped to DB name "rinu")
      let resolvedDbName = '';
      const allRosterNames = [
        ...this.invoices.map(i => i.studentName),
        ...this.pendingStudents.map(s => s.studentName)
      ].filter(Boolean);

      for (const realName of allRosterNames) {
        const normReal = this.normalizePhonetic(realName);
        if (
          normReal === normQ ||
          (normReal.length >= 2 && normQ.length >= 2 && normReal[0] === normQ[0] && this.levenshtein(normReal, normQ) <= 1) ||
          (normQ.length >= 2 && normReal.startsWith(normQ.substring(0, 2)))
        ) {
          resolvedDbName = realName;
          break;
        }
      }

      const searchTarget = qInv || qRoll || resolvedDbName || latinQ || qName;
      if (searchTarget) {
        this.searchTerm = searchTarget;
        this.loading = true;
        this.feesService.getInvoicesPaged(
          1,
          this.pageSize,
          this.searchTerm,
          this.selectedBatchFilter,
          this.selectedClassFilter,
          this.selectedStatusFilter,
          this.sortBy,
          this.sortDescending
        ).subscribe({
          next: (res) => {
            this.loading = false;
            this.invoices = res.items || [];
            this.totalCount = res.totalCount || 0;
            this.cdr.markForCheck();
            if (this.invoices.length > 0) {
              // Direct auto-open fee collection popup with loaded data
              this.openCollectFeeModal(this.invoices[0], parsed.amount, parsed.paymentModeId);
              if (this.isAiFeeListening) {
                this.aiCopilotService.stopListening();
                this.isAiFeeListening = false;
              }
            } else if (normQ && normQ.length >= 2 && normQ !== searchTarget) {
              // Secondary phonetic query retry (e.g. voice parsed "renu" but DB student is spelled "rinu")
              this.searchTerm = normQ;
              this.loading = true;
              this.feesService.getInvoicesPaged(
                1,
                this.pageSize,
                normQ,
                this.selectedBatchFilter,
                this.selectedClassFilter,
                this.selectedStatusFilter,
                this.sortBy,
                this.sortDescending
              ).subscribe({
                next: (fallbackRes) => {
                  this.loading = false;
                  this.invoices = fallbackRes.items || [];
                  this.totalCount = fallbackRes.totalCount || 0;
                  this.cdr.markForCheck();
                  if (this.invoices.length > 0) {
                    this.openCollectFeeModal(this.invoices[0], parsed.amount, parsed.paymentModeId);
                    if (this.isAiFeeListening) {
                      this.aiCopilotService.stopListening();
                      this.isAiFeeListening = false;
                    }
                  } else {
                    this.confirmDialog.alert(
                      'No Invoices Found',
                      `No fee invoices found matching "${searchTarget}". Please verify the student name, roll number, or invoice number.`,
                      'warning'
                    );
                  }
                },
                error: () => {
                  this.loading = false;
                  this.cdr.markForCheck();
                  this.confirmDialog.alert('No Invoices Found', `No fee invoices found matching "${searchTarget}".`, 'warning');
                }
              });
            } else {
              this.confirmDialog.alert(
                'No Invoices Found',
                `No fee invoices found matching "${searchTarget}". Please verify the student name, roll number, or invoice number.`,
                'warning'
              );
            }
          },
          error: (err) => {
            this.loading = false;
            this.cdr.markForCheck();
            this.confirmDialog.alert('Search Error', 'Failed to retrieve invoice. Please try again.', 'danger');
          }
        });
      } else {
        this.confirmDialog.alert(
          'Student Not Found',
          `Could not locate student or invoice from "${raw}". Please verify the student name, roll number, or invoice number.`,
          'warning'
        );
      }
    }
  }

  private openCollectDialogWithHostelInfo(
    inv: FeeInvoicePagedItem,
    initialAmount?: number,
    initialPaymentMode?: number,
    hostelInfo?: string
  ): void {
    const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
      data: {
        studentId: inv.studentId,
        studentName: inv.studentName,
        rollNumber: inv.rollNumber,
        className: inv.className,
        sectionName: inv.sectionName,
        batchName: inv.batchName,
        parentWhatsAppPhone: inv.parentWhatsAppPhone,
        studentAdvanceBalance: inv.studentAdvanceBalance || 0,
        totalOutstandingDue: inv.dueAmount,
        initialAmount: initialAmount,
        initialPaymentMode: initialPaymentMode,
        hostelInfo,
        items: inv.items,
        branchName: inv.branchName || this.authService.getCurrentBranchName(),
        invoiceDueDate: inv.dueDate,
        invoiceTitle: inv.title,
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((res: FeePaymentReceipt | undefined) => {
      if (res) {
        this.loadInvoices();
        this.loadPendingStudents();
        this.openReceiptAndScrollTop(res, res.branchName || inv.branchName || this.authService.getCurrentBranchName());
      }
    });
  }

  private openReceiptAndScrollTop(receipt: FeePaymentReceipt, branchName?: string): void {
    this.scrollPageToTop();
    const receiptRef = this.dialog.open(FeeReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        receipt,
        instituteName: this.authService.getInstituteName(),
        branchName
      }
    });
    receiptRef.afterClosed().subscribe(() => {
      this.scrollPageToTop();
      const targetStudentId = (receipt as any)?.studentId || this.selectedStudentIdFilter;
      if (this.printAdmissionAfterCollect && targetStudentId) {
        this.printAdmissionAfterCollect = false;
        const nextCtx = this.selectedStudentIdFilter
          ? this.secureRoute.params({
              studentId: this.selectedStudentIdFilter,
              studentName: this.selectedStudentNameFilter || undefined,
              from: this.returnSource || undefined
            })
          : {};
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: nextCtx,
          replaceUrl: true
        });
        this.dialog.open(StudentAdmissionFormDialogComponent, {
          width: '900px',
          maxWidth: '97vw',
          maxHeight: '94vh',
          panelClass: 'admission-form-modal-container',
          disableClose: false,
          data: {
            studentId: targetStudentId,
            student: { id: targetStudentId, studentName: receipt?.studentName || this.selectedStudentNameFilter }
          }
        });
      } else if (receipt?.isStudentSuspended && Number(receipt?.remainingDue ?? 0) <= 0 && targetStudentId) {
        this.confirmDialog.confirm(
          'Full Dues Cleared! Resume Student?',
          `${receipt.studentName}'s outstanding dues are now ₹0. Since this student was on Temporary Suspension, would you like to resume them to Active status now?`,
          'Resume Student Now',
          'Keep Suspended',
          'success'
        ).subscribe(shouldResume => {
          if (!shouldResume) return;
          this.coachingService.resumeStudent(targetStudentId, {
            remarks: `Auto-prompted resume after 100% dues clearance on receipt ${receipt.receiptNumber}`
          }).subscribe({
            next: (res) => {
              this.loadInvoices();
              this.loadPendingStudents();
              this.confirmDialog.alert('Student Resumed', res?.message || `${receipt.studentName} restored to Active status.`, 'success');
            },
            error: (err) => {
              this.confirmDialog.alert('Resume Failed', err?.error?.message || 'Unable to resume student automatically. You can resume from Students Master.', 'danger');
            }
          });
        });
      }
    });
  }

  private attachScrollListener(): void {
    this.attachedScrollEl = document.querySelector('main.main-content');
    this.attachedScrollEl?.addEventListener('scroll', this.boundScrollHandler, { passive: true });
    window.addEventListener('scroll', this.boundScrollHandler, { passive: true });
    setTimeout(() => this.updateScrollIndicators(), 150);
  }

  private detachScrollListener(): void {
    this.attachedScrollEl?.removeEventListener('scroll', this.boundScrollHandler);
    window.removeEventListener('scroll', this.boundScrollHandler);
  }

  private updateScrollIndicators(): void {
    const mainContent = (this.attachedScrollEl || document.querySelector('main.main-content')) as HTMLElement | null;
    const elTop = mainContent ? mainContent.scrollTop : window.scrollY;
    const elMax = mainContent
      ? Math.max(0, mainContent.scrollHeight - mainContent.clientHeight)
      : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const nextUp = elTop > 80;
    const nextDown = elMax > 80 && elTop < (elMax - 40);
    if (nextUp !== this.canScrollUp || nextDown !== this.canScrollDown) {
      this.canScrollUp = nextUp;
      this.canScrollDown = nextDown;
      this.cdr.markForCheck();
    }
  }

  private scrollToInvoicesTable(): void {
    this.scrollToPageBottom();
  }

  scrollToPageBottom(): void {
    const mainContent = document.querySelector('main.main-content') as HTMLElement | null;
    if (mainContent) {
      mainContent.scrollTo({ top: mainContent.scrollHeight, behavior: 'smooth' });
    }
    const el = this.feeInvoicesTableSection?.nativeElement;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  }

  scrollPageToTop(): void {
    const mainContent = document.querySelector('main.main-content') as HTMLElement | null;
    if (mainContent) {
      mainContent.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  openCollectFeeModal(inv: FeeInvoicePagedItem, initialAmount?: number, initialPaymentMode?: number): void {
    // Lookup active hostel allocation for this student to show bed info in dialog
    this.hostelService.getAllocations('Active', inv.studentId).subscribe({
      next: (allocations) => {
        const alloc = allocations.find(a => a.studentId === inv.studentId);
        const hostelInfo = alloc
          ? `${alloc.hostelName} - Rm ${alloc.roomNumber} (Bed ${alloc.bedCode})`
          : undefined;
        this.openCollectDialogWithHostelInfo(inv, initialAmount, initialPaymentMode, hostelInfo);
      },
      error: () => {
        // If allocation lookup fails, still open dialog without hostel info
        this.openCollectDialogWithHostelInfo(inv, initialAmount, initialPaymentMode);
      }
    });
  }

  hasPreviousMonthsArrears(inv: FeeInvoicePagedItem): boolean {
    return (inv.studentTotalDue || 0) > (inv.dueAmount || 0) + 0.01;
  }

  hasExtraFamilyDue(inv: FeeInvoicePagedItem): boolean {
    return !!inv.hasSiblings && (inv.familyTotalDue || 0) > Math.max(inv.studentTotalDue || 0, inv.dueAmount || 0) + 0.01;
  }

  openDueBalanceSummary(inv: FeeInvoicePagedItem): void {
    const hasSiblingDues = !!inv.hasSiblings && (inv.siblingsInfo || []).some(s => (s.balanceDue || 0) > 0);
    if (hasSiblingDues) {
      this.openCombinedFamilyDemandBill(inv);
      return;
    }
    this.openDueReceiptModal(inv);
  }

  openDueReceiptModal(inv: FeeInvoicePagedItem, autoShareWhatsApp = false): void {
    const dialogRef = this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: inv.studentId,
        invoiceId: inv.id,
        studentName: inv.studentName,
        rollNumber: inv.rollNumber,
        batchName: inv.batchName,
        parentWhatsAppPhone: inv.parentWhatsAppPhone,
        invoice: inv,
        instituteName: this.authService.getInstituteName(),
        branchName: inv.branchName || this.authService.getCurrentBranchName(),
        autoShareWhatsApp,
        includeAllStudentInvoices: true,
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((action) => {
      if (action === 'COLLECT_NOW') {
        this.openCollectFeeModal(inv);
      }
    });
  }

  openCombinedFamilyDemandBill(inv: FeeInvoicePagedItem): void {
    if (!inv) return;
    const dialogRef = this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: inv.studentId,
        invoiceId: inv.id,
        studentName: inv.studentName,
        rollNumber: inv.rollNumber,
        batchName: inv.batchName,
        className: inv.className,
        sectionName: inv.sectionName,
        parentWhatsAppPhone: inv.parentWhatsAppPhone,
        invoice: inv,
        instituteName: this.authService.getInstituteName(),
        branchName: inv.branchName || this.authService.getCurrentBranchName(),
        initialCombinedFamilyMode: true,
        includeAllStudentInvoices: true,
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((action) => {
      if (action === 'COLLECT_NOW') {
        this.openCollectFeeModal(inv);
      }
    });
  }

  openReceiptForInvoice(inv: FeeInvoicePagedItem, autoShareWhatsApp = false): void {
    this.feesService.getStudentLedger(inv.studentId).subscribe({
      next: (ledger) => {
        const payment = ledger.payments.find(p => p.invoiceNumber === inv.invoiceNumber && !p.isAdvanceAdjustment)
          || ledger.payments.find(p => p.invoiceNumber === inv.invoiceNumber)
          || ledger.payments[0];
        if (payment) {
          this.feesService.getReceiptByNumber(payment.receiptNumber, {
            dueFrom: this.dueFromFilter || undefined,
            dueTo: this.dueToFilter || undefined,
            tillCurrentMonth: this.effectiveTillCurrentMonthParam
          }).subscribe({
            next: (receipt) => {
              this.dialog.open(FeeReceiptDialogComponent, {
                width: '840px',
                maxWidth: '96vw',
                panelClass: 'receipt-dialog-panel',
                data: {
                  receipt,
                  instituteName: this.authService.getInstituteName(),
                  branchName: receipt.branchName || inv.branchName || ledger.branchName || this.authService.getCurrentBranchName(),
                  autoShareWhatsApp
                }
              });
            },
            error: () => {
              const fallbackItems = inv.items && inv.items.length > 0
                ? inv.items.map((it, idx) => ({
                    itemIndex: idx + 1,
                    particulars: it.headName,
                    subTitle: inv.title,
                    reference: inv.invoiceNumber,
                    amount: it.amount
                  }))
                : [{
                    itemIndex: 1,
                    particulars: inv.title || 'Tuition & Coaching Fee Settlement',
                    subTitle: 'Fee Payment',
                    reference: inv.invoiceNumber,
                    amount: payment.amountPaid
                  }];

              const receiptData: FeePaymentReceipt = {
                paymentId: payment.paymentId,
                receiptNumber: payment.receiptNumber,
                studentName: ledger.studentName,
                rollNumber: ledger.rollNumber,
                batchName: ledger.batchName,
                parentName: ledger.parentName,
                parentPhone: ledger.parentWhatsAppPhone,
                invoiceNumber: inv.invoiceNumber,
                amountPaid: payment.amountPaid,
                remainingDue: ledger.totalOutstandingDue,
                paymentDate: payment.paymentDate,
                mode: payment.mode,
                transactionRef: payment.transactionRef,
                remarks: payment.remarks,
                items: fallbackItems,
                branchName: inv.branchName || ledger.branchName || this.authService.getCurrentBranchName()
              };

              this.dialog.open(FeeReceiptDialogComponent, {
                width: '840px',
                maxWidth: '96vw',
                panelClass: 'receipt-dialog-panel',
                data: {
                  receipt: receiptData,
                  instituteName: this.authService.getInstituteName(),
                  branchName: inv.branchName || ledger.branchName || this.authService.getCurrentBranchName(),
                  autoShareWhatsApp
                }
              });
            }
          });
        } else {
          this.confirmDialog.alert('Receipt', 'No payment receipt record found for this invoice.', 'info');
        }
      },
      error: (err) => console.error('Error fetching ledger for receipt:', err)
    });
  }

  openStudentLedger(studentId: string): void {
    const dialogRef = this.dialog.open(StudentLedgerDialogComponent, {
      width: '1240px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'ledger-dialog-panel',
      data: {
        studentId,
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.refreshed) {
        this.loadInvoices();
      }
    });
  }

  printStudentLedgerQuick(explicitStudentId?: string): void {
    let targetStudentId = (explicitStudentId || this.selectedStudentIdFilter || '').trim();
    if (!targetStudentId) {
      const uniqueIds = Array.from(new Set((this.invoices || []).map(i => i.studentId).filter(Boolean)));
      if (uniqueIds.length === 1) {
        targetStudentId = uniqueIds[0];
      }
    }

    if (!targetStudentId) {
      this.confirmDialog.alert(
        'Select a Student First',
        'Please search or filter a single student first, or click "Student Ledger Print" from any student row\'s 3-dots menu.',
        'info'
      );
      return;
    }

    this.printingStudentLedger = true;
    const periodLabel = this.isIncludeAllPeriodsActive
      ? 'All Generated Months'
      : `Due Till ${this.effectiveCutoffLabel || this.currentIstMonthLabel}`;

    this.feesService.getStudentLedger(targetStudentId, {
      dueFrom: this.dueFromFilter || undefined,
      dueTo: this.dueToFilter || undefined,
      tillCurrentMonth: this.effectiveTillCurrentMonthParam
    }).subscribe({
      next: (ledger) => {
        this.printingStudentLedger = false;
        printStudentLedgerStatement(ledger, this.authService, { periodLabel });
      },
      error: (err) => {
        this.printingStudentLedger = false;
        this.confirmDialog.alert('Print Failed', err?.error?.message || 'Unable to load student ledger for printing.', 'danger');
      }
    });
  }

  openGenerateInvoicesModal(targetStudent?: PendingInvoicingStudent): void {
    const today = new Date();
    let defaultMonth = today.getMonth() + 1;
    let defaultYear = today.getFullYear();

    // Determine effective joining date across School & Coaching
    let effectiveDateStr: string | null | undefined = targetStudent?.joiningDate;
    if (targetStudent?.isCoachingStudent && !targetStudent?.isSchoolStudent && targetStudent?.coachingJoiningDate) {
      effectiveDateStr = targetStudent.coachingJoiningDate;
    } else if (targetStudent?.isSchoolStudent && targetStudent?.isCoachingStudent) {
      if (targetStudent.joiningDate && targetStudent.coachingJoiningDate) {
        const dSchool = new Date(targetStudent.joiningDate).getTime();
        const dCoach = new Date(targetStudent.coachingJoiningDate).getTime();
        effectiveDateStr = dSchool <= dCoach ? targetStudent.joiningDate : targetStudent.coachingJoiningDate;
      } else {
        effectiveDateStr = targetStudent.joiningDate || targetStudent.coachingJoiningDate;
      }
    }

    if (effectiveDateStr) {
      const joinD = new Date(effectiveDateStr);
      if (!isNaN(joinD.getTime())) {
        const cutoffDay = this.settingsService.admissionCutoffDay() || 20;
        if (joinD.getDate() > cutoffDay) {
          // Dynamic Admission Cutoff Rollover (Admitted after cutoff day -> Billing rolls over to next month)
          const rollDate = new Date(joinD.getFullYear(), joinD.getMonth() + 1, 1);
          defaultMonth = rollDate.getMonth() + 1;
          defaultYear = rollDate.getFullYear();
        } else {
          defaultMonth = joinD.getMonth() + 1;
          defaultYear = joinD.getFullYear();
        }
      }
    }

    const dialogRef = this.dialog.open(GenerateInvoicesDialogComponent, {
      width: '820px',
      maxWidth: '96vw',
      panelClass: 'responsive-invoice-dialog',
      data: {
        batches: this.batches,
        classes: this.schoolClasses,
        defaultBatchId: targetStudent?.batchId || this.selectedBatchFilter,
        defaultClassId: targetStudent?.classId || this.selectedClassFilter,
        targetStudentId: targetStudent?.studentId,
        targetStudentName: targetStudent?.studentName,
        targetRollNumber: targetStudent?.rollNumber,
        targetJoiningDate: targetStudent?.joiningDate,
        targetCoachingJoiningDate: targetStudent?.coachingJoiningDate,
        isSchoolStudent: targetStudent?.isSchoolStudent,
        isCoachingStudent: targetStudent?.isCoachingStudent,
        defaultMonth: defaultMonth,
        defaultYear: defaultYear
      }
    });

    dialogRef.afterClosed().subscribe((result: GenerateInvoicesResult | undefined) => {
      if (result) {
        if (result.generatedCount > 0) {
          this.confirmDialog.alert(
            'Invoices Generated',
            result.message || `Successfully generated ${result.generatedCount} invoice(s).`,
            'success',
            {
              titleEn: 'Invoices Generated',
              titleHi: 'इनवॉइस सफलतापूर्वक जनरेट हो गए',
              messageEn: result.message,
              messageHi: result.messageHi || result.message
            }
          );
        } else {
          this.confirmDialog.alert(
            'Invoices Not Generated',
            result.message || 'No invoices were generated for the selected month.',
            'warning',
            {
              titleEn: 'Invoices Not Generated',
              titleHi: 'इनवॉइस जनरेट नहीं हुए',
              messageEn: result.message,
              messageHi: result.messageHi || result.message
            }
          );
        }
        this.pageIndex = 0;
        this.loadInvoices();
        this.loadPendingStudents();
      }
    });
  }

  openFeePolicyModal(): void {
    const dialogRef = this.dialog.open(FeePolicyDialogComponent, {
      width: '720px',
      maxWidth: '96vw',
      disableClose: false,
      autoFocus: false,
      restoreFocus: false
    });

    dialogRef.afterClosed().subscribe((saved) => {
      if (saved) {
        this.loadInvoices();
      }
    });
  }

  openFeeMasterModal(): void {
    const dialogRef = this.dialog.open(FeeMasterDialogComponent, {
      width: '1150px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-master-dialog',
      disableClose: false,
      autoFocus: false,
      restoreFocus: false
    });

    dialogRef.afterClosed().subscribe(() => {
      this.loadInvoices();
    });
  }

  openBulkFeePrintModal(): void {
    this.dialog.open(BulkFeePrintDialogComponent, {
      width: '98vw',
      maxWidth: '1680px',
      maxHeight: '95vh',
      panelClass: 'bulk-fee-print-dialog-panel',
      autoFocus: false,
      data: {
        classes: this.schoolClasses,
        batches: this.batches,
        initialClassId: this.selectedClassFilter || ''
      }
    });
  }

  openCollectionRegisterModal(): void {
    this.dialog.open(CollectionRegisterDialogComponent, {
      width: 'min(1080px, 96vw)',
      maxWidth: '96vw',
      maxHeight: '92vh',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog',
      data: {
        schoolClasses: this.schoolClasses,
        batches: this.batches
      }
    });
  }

  openDayClosingModal(): void {
    this.dialog.open(CashierDayClosingDialogComponent, {
      width: 'min(940px, 96vw)',
      maxWidth: '96vw',
      maxHeight: '92vh',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog'
    });
  }

  openChequeTrackerModal(): void {
    const ref = this.dialog.open(ChequeClearanceDialogComponent, {
      width: 'min(920px, 96vw)',
      maxWidth: '96vw',
      maxHeight: '90vh',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog'
    });
    ref.afterClosed().subscribe((changed) => {
      if (changed) {
        this.loadInvoices();
      }
    });
  }

  openAdvanceRefundModal(): void {
    const ref = this.dialog.open(AdvanceRefundDialogComponent, {
      width: 'min(980px, 96vw)',
      maxWidth: '96vw',
      maxHeight: '92vh',
      autoFocus: false,
      panelClass: 'imserp-modern-dialog'
    });
    ref.afterClosed().subscribe((changed) => {
      if (changed) {
        this.loadInvoices();
      }
    });
  }

  isKitOrInventoryInvoice(inv: FeeInvoicePagedItem): boolean {
    if (!inv) return false;
    return inv.invoiceCategory === 'Inventory' ||
           (!!inv.invoiceNumber && inv.invoiceNumber.startsWith('INV-KIT')) ||
           (!!inv.title && inv.title.includes('Admission Books & Uniform Kit'));
  }

  sendReminder(inv: FeeInvoicePagedItem): void {
    if (!inv) return;
    const isSchool = inv.isSchoolStudent ?? (!inv.batchName);
    const isCoaching = inv.isCoachingStudent ?? (!!inv.batchName);
    const scopeTag = (isSchool && isCoaching) ? 'Hybrid' : (isCoaching ? 'Coaching' : 'School');

    const activeSiblings = (inv.siblingsInfo || []).filter(s => (s.balanceDue || 0) > 0);
    const useCombinedFamily = activeSiblings.length > 0 && (inv.dueAmount || 0) > 0;
    const siblingsSum = activeSiblings.reduce((acc, s) => acc + (s.balanceDue || 0), 0);
    const totalFamilyDue = (inv.familyTotalDue && inv.familyTotalDue > 0) ? inv.familyTotalDue : ((inv.dueAmount || 0) + siblingsSum);
    const primaryDue = Math.max(inv.dueAmount || 0, totalFamilyDue - siblingsSum);

    const familyMembers = useCombinedFamily
      ? [
          {
            studentId: inv.studentId,
            studentName: inv.studentName,
            className: inv.className || inv.batchName || 'General',
            rollNumber: inv.rollNumber,
            paidAmount: inv.paidAmount || 0,
            totalAmount: (inv.paidAmount || 0) + primaryDue,
            dueAmount: primaryDue
          },
          ...activeSiblings.map(sib => ({
            studentId: sib.studentId,
            studentName: sib.studentName,
            className: sib.className || sib.batchName || 'General',
            dueAmount: sib.balanceDue || 0
          }))
        ]
      : undefined;

    this.dialog.open(FeeReminderDispatchDialogComponent, {
      width: '780px',
      maxWidth: '96vw',
      panelClass: 'fee-reminder-dispatch-dialog-panel',
      data: {
        mode: 'single',
        invoice: {
          id: inv.id,
          studentId: inv.studentId,
          classId: this.schoolClasses.find(c => c.name === (inv.currentClassName || inv.className))?.id || this.selectedClassFilter || '',
          batchId: this.batches.find(b => b.name === inv.batchName)?.id || this.selectedBatchFilter || '',
          primaryStudentName: inv.studentName,
          primaryStudentDueAmount: inv.dueAmount,
          primaryStudentPaidAmount: inv.paidAmount || 0,
          primaryStudentTotalAmount: inv.totalAmount,
          studentName: useCombinedFamily && familyMembers ? familyMembers.map(m => m.studentName).join(' + ') : inv.studentName,
          parentName: inv.parentName,
          rollNumber: inv.rollNumber,
          className: inv.className || inv.batchName || 'General',
          invoiceNumber: inv.invoiceNumber,
          totalAmount: useCombinedFamily ? (totalFamilyDue + (inv.paidAmount || 0)) : inv.totalAmount,
          paidAmount: inv.paidAmount || 0,
          dueAmount: useCombinedFamily ? totalFamilyDue : inv.dueAmount,
          status: inv.status,
          dueDate: inv.dueDate,
          parentWhatsAppPhone: inv.parentWhatsAppPhone,
          isSchoolStudent: isSchool,
          isCoachingStudent: isCoaching,
          scopeTag: scopeTag,
          isCombinedFamily: useCombinedFamily,
          familyMembers
        },
        instituteName: this.authService.getInstituteName()
      }
    });
  }

  parseMultiMonthRangeCount(title: string | null | undefined): number {
    if (!title) return 1;
    const match = title.match(/([A-Za-z]+)\s+(\d{4})\s*[–\-]\s*([A-Za-z]+)\s+(\d{4})/i);
    if (!match) return 1;
    const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
    const shorts = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    const parseM = (tok: string): number => {
      const low = tok.toLowerCase();
      let idx = months.indexOf(low);
      if (idx === -1) idx = shorts.indexOf(low.slice(0, 3));
      return idx;
    };
    const m1 = parseM(match[1]);
    const y1 = Number(match[2]);
    const m2 = parseM(match[3]);
    const y2 = Number(match[4]);
    if (m1 < 0 || m2 < 0 || !y1 || !y2) return 1;
    const count = (y2 * 12 + m2) - (y1 * 12 + m1) + 1;
    return count >= 2 && count <= 12 ? count : 1;
  }

  canSplitMultiMonthInvoice(inv: FeeInvoicePagedItem): boolean {
    if (!inv || inv.status !== 'Pending' || (inv.paidAmount || 0) > 0 || this.isKitOrInventoryInvoice(inv)) return false;
    return this.parseMultiMonthRangeCount(inv.title) >= 2;
  }

  splitInvoiceIntoMonthlyBills(inv: FeeInvoicePagedItem): void {
    const count = this.parseMultiMonthRangeCount(inv.title);
    if (!this.canSplitMultiMonthInvoice(inv)) return;

    this.confirmDialog.confirm(
      `Split into ${count} Monthly Bills?`,
      `Convert "${inv.title}" (₹${(inv.totalAmount || 0).toLocaleString('en-IN')}) for ${inv.studentName} into ${count} separate monthly invoices?\n\n• Each month gets its own exact Due Date & Fee Breakdown\n• Total amount remains ₹${(inv.totalAmount || 0).toLocaleString('en-IN')} (0 difference)\n• Original combined bill is cancelled safely (Auto-Pilot duplicate safe)`,
      `Yes, Split into ${count} Bills`,
      'Cancel'
    ).subscribe(ok => {
      if (!ok) return;
      this.feesService.splitInvoiceMonthly(inv.id).subscribe({
        next: res => {
          this.confirmDialog.alert('Invoice Split Completed', res.message, 'success');
          this.loadInvoices();
          this.loadPendingStudents();
        },
        error: err => {
          this.confirmDialog.alert('Split Blocked', err?.error?.message || 'Could not split multi-month invoice.', 'danger');
        }
      });
    });
  }

  openEditInvoiceModal(inv: FeeInvoicePagedItem): void {
    const studentBatch = this.batches.find(b => b.name === inv.batchName);
    const dialogRef = this.dialog.open(EditInvoiceDialogComponent, {
      width: '920px',
      maxWidth: '95vw',
      panelClass: 'edit-invoice-dialog-panel',
      data: {
        invoice: inv,
        standardMonthlyFee: studentBatch?.standardMonthlyFee,
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((refreshed) => {
      if (refreshed) {
        this.loadInvoices();
        this.loadPendingStudents();
      }
    });
  }

  openAddExtraFeeModal(inv: FeeInvoicePagedItem): void {
    const dialogRef = this.dialog.open(AddExtraFeeItemDialogComponent, {
      width: '940px',
      maxWidth: '96vw',
      data: { invoice: inv }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.loadInvoices();
        this.loadPendingStudents();
      }
    });
  }

  openQuickWaiveFeeHeadDialog(inv: FeeInvoicePagedItem): void {
    this.openStudentDiscountDialog(inv, null, null, 'RemoveHeads');
  }

  openStudentDiscountDialog(
    inv: FeeInvoicePagedItem,
    initialFeeHeadId?: string | null,
    initialHeadName?: string | null,
    initialMode: 'RemoveHeads' | 'CustomDiscount' = 'CustomDiscount'
  ): void {
    const dialogRef = this.dialog.open(StudentDiscountDialogComponent, {
      width: '980px',
      maxWidth: '96vw',
      data: {
        studentId: inv.studentId,
        studentName: inv.studentName,
        invoiceId: inv.id,
        initialFeeHeadId: initialFeeHeadId || null,
        initialHeadName: initialHeadName || null,
        initialMode,
        dueFrom: this.dueFromFilter || undefined,
        dueTo: this.dueToFilter || undefined,
        tillCurrentMonth: this.effectiveTillCurrentMonthParam
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.loadInvoices();
        this.loadPendingStudents();
      }
    });
  }

  openStudentFeeOverridesDialog(inv: any): void {
    const studentId = inv?.studentId;
    if (!studentId) return;
    const dialogRef = this.dialog.open(StudentFeeOverridesDialogComponent, {
      width: '1040px',
      maxWidth: '96vw',
      data: {
        studentId,
        studentName: inv.studentName
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.loadInvoices();
        this.loadPendingStudents();
      }
    });
  }

  openEditStudentDialog(inv: FeeInvoicePagedItem): void {
    const dialogRef = this.dialog.open(StudentsComponent, {
      width: '1200px',
      maxWidth: '98vw',
      height: '90vh',
      minHeight: '90vh',
      maxHeight: '95vh',
      panelClass: 'student-admission-edit-dialog',
      data: { studentId: inv.studentId }
    });

    dialogRef.afterClosed().subscribe((updated) => {
      if (updated) {
        this.loadInvoices();
        this.confirmDialog.alert('Student Updated', 'Student details updated successfully.', 'success');
      }
    });
  }

  confirmCancelInvoice(inv: FeeInvoicePagedItem): void {
    const dialogRef = this.dialog.open(CancelInvoiceDialogComponent, {
      width: '680px',
      maxWidth: '95vw',
      data: {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        title: inv.title,
        studentName: inv.studentName,
        rollNumber: inv.rollNumber,
        batchName: inv.batchName,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        dueAmount: inv.dueAmount
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.cancelled) {
        if (res.action === 'WaiveAndClose') {
          this.confirmDialog.alert(
            'Invoice Settled & Balance Waived',
            `Invoice ${inv.invoiceNumber} has been successfully settled.\n\n• Retained ₹${(inv.paidAmount || 0).toFixed(2)} collected in school accounts.\n• Waived remaining balance ₹${(inv.dueAmount || 0).toFixed(2)}.\n• Reason: ${res.reason}\n\nOutstanding dues for ${inv.studentName} have been cleared.`,
            'success'
          );
        } else if (res.action === 'RefundAndCancel') {
          this.confirmDialog.alert(
            'Invoice Voided & Payments Reversed',
            `Invoice ${inv.invoiceNumber} has been marked VOID.\n\n• Collected payments of ₹${(inv.paidAmount || 0).toFixed(2)} have been reversed from Day Book.\n• Reason: ${res.reason}\n\nOutstanding dues for ${inv.studentName} have been updated.`,
            'warning'
          );
        } else {
          this.confirmDialog.alert(
            'Invoice Cancelled',
            `Invoice ${inv.invoiceNumber} has been successfully cancelled and marked as VOID.\nReason: ${res.reason}\n\nOutstanding dues for ${inv.studentName} have been recalculated.`,
            'success'
          );
        }
        this.loadInvoices();
        this.loadPendingStudents();
      }
    });
  }

  loadPendingStudents(): void {
    const today = new Date();
    const currentMonth = today.getMonth() + 1;
    const currentYear = today.getFullYear();
    const branchId = this.authService.selectedBranchId() || undefined;
    this.loadingPending = true;
    this.feesService.getPendingInvoicingStudents(currentMonth, currentYear, branchId, true).subscribe({
      next: (list) => {
        const invoicedStudentIds = new Set((this.invoices || []).map(i => i.studentId));
        this.pendingStudents = (list || []).filter(s => !invoicedStudentIds.has(s.studentId));
        this.loadingPending = false;
      },
      error: (err) => {
        console.error('Failed to load pending invoicing students', err);
        this.loadingPending = false;
      }
    });
  }

  generateForPendingStudent(student: PendingInvoicingStudent): void {
    this.openGenerateInvoicesModal(student);
  }

  dismissBanner(): void {
    this.bannerDismissed = true;
  }

  loadUpcomingBillingCycle(): void {
    const today = new Date();
    let nextMonth = today.getMonth() + 2; // JS getMonth() 0-based; so current month = getMonth()+1, next month = getMonth()+2
    let nextYear = today.getFullYear();
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }

    const nextMonthDate = new Date(nextYear, nextMonth - 1, 1);
    const monthName = nextMonthDate.toLocaleString('en-IN', { month: 'long' });

    const diffTime = nextMonthDate.getTime() - today.getTime();
    const daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    const dueDateStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-10`;

    // Only notify during the last 7 days of the current month (e.g. 25th onwards for October)
    if (daysRemaining > 7) {
      this.upcomingCycle = null;
      this.hasCheckedUpcomingCycle = true;
      return;
    }

    this.loadingUpcoming = true;
    const branchId = this.authService.selectedBranchId() || undefined;
    this.feesService.getPendingInvoicingStudents(nextMonth, nextYear, branchId, false).subscribe({
      next: (list) => {
        this.loadingUpcoming = false;
        this.hasCheckedUpcomingCycle = true;
        if (list && list.length > 0) {
          this.upcomingCycle = {
            month: nextMonth,
            year: nextYear,
            monthName,
            daysRemaining,
            uninvoicedStudentsCount: list.length,
            defaultDueDate: dueDateStr,
            students: list
          };
        } else {
          this.upcomingCycle = null;
        }
      },
      error: (err) => {
        this.loadingUpcoming = false;
        this.hasCheckedUpcomingCycle = true;
        console.error('Failed to load upcoming cycle pending students', err);
      }
    });
  }

  openGenerateInvoicesForUpcomingCycle(): void {
    if (!this.upcomingCycle) return;

    const dialogRef = this.dialog.open(GenerateInvoicesDialogComponent, {
      width: '820px',
      maxWidth: '96vw',
      panelClass: 'responsive-invoice-dialog',
      data: {
        batches: this.batches,
        classes: this.schoolClasses,
        defaultMonth: this.upcomingCycle.month,
        defaultYear: this.upcomingCycle.year
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.confirmDialog.alert(
          'Invoices Generated',
          result.message || `Successfully generated ${this.upcomingCycle?.monthName} invoice(s).`,
          'success'
        );
        this.pageIndex = 0;
        this.loadInvoices();
        this.loadPendingStudents();
        this.loadUpcomingBillingCycle();
      }
    });
  }

  dismissUpcomingBanner(): void {
    this.upcomingBannerDismissed = true;
  }

  getCurrentMonthYearName(): string {
    const today = new Date();
    return today.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  }

  // =========================================================================
  // DYNAMIC UPI & ONLINE COLLECTIONS HANDLERS
  // =========================================================================

  switchTab(tab: 'invoices' | 'upi'): void {
    this.currentActiveTab = tab;
    if (tab === 'upi' && this.upiTransactions.length === 0) {
      this.loadOnlineUpiTransactions();
    }
  }

  loadOnlineUpiTransactions(): void {
    this.upiLoading = true;
    const branchId = this.authService.selectedBranchId() || undefined;
    this.feesService.getOnlineUpiTransactions(
      this.upiPageIndex + 1,
      this.upiPageSize,
      this.upiSearchTerm,
      branchId
    ).subscribe({
      next: (res) => {
        this.upiTransactions = res.items || [];
        this.upiTotalCount = res.totalCount || 0;
        this.upiLoading = false;
      },
      error: (err) => {
        this.upiLoading = false;
        console.error('Error fetching online UPI transactions:', err);
      }
    });
  }

  onUpiPageChange(event: PageEvent): void {
    this.upiPageIndex = event.pageIndex;
    this.upiPageSize = event.pageSize;
    this.loadOnlineUpiTransactions();
  }

  onUpiSearch(): void {
    this.upiPageIndex = 0;
    this.loadOnlineUpiTransactions();
  }

  openUpiPaymentModal(inv: FeeInvoicePagedItem): void {
    const dialogRef = this.dialog.open(UpiPaymentDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: ['upi-dialog-panel', 'no-overflow-dialog'],
      data: {
        mode: 'invoice',
        invoiceId: inv.id,
        studentId: inv.studentId,
        studentName: inv.studentName,
        rollNumber: inv.rollNumber,
        className: inv.className,
        batchName: inv.batchName,
        dueAmount: inv.dueAmount,
        invoiceNumber: inv.invoiceNumber
      }
    });

    dialogRef.afterClosed().subscribe((res: FeePaymentReceipt | undefined) => {
      if (res) {
        this.loadInvoices();
        if (this.currentActiveTab === 'upi') {
          this.loadOnlineUpiTransactions();
        }
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: res,
            instituteName: this.authService.getInstituteName(),
            branchName: res.branchName || inv.branchName || this.authService.getCurrentBranchName()
          }
        });
      }
    });
  }

  openMultiCollectUpiModal(): void {
    if (this.selectedInvoices.length === 0) return;
    const first = this.selectedInvoices[0];
    const dialogRef = this.dialog.open(UpiPaymentDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: ['upi-dialog-panel', 'no-overflow-dialog'],
      data: {
        mode: 'fifo_student',
        studentId: first.studentId,
        studentName: this.selectedStudentName,
        rollNumber: this.selectedRollNumber,
        className: first.className,
        batchName: first.batchName,
        dueAmount: this.totalSelectedDue,
        invoiceNumber: `${this.selectedInvoices.length} Invoices FIFO Settlement`
      }
    });

    dialogRef.afterClosed().subscribe((res: FeePaymentReceipt | undefined) => {
      if (res) {
        this.clearSelection();
        this.loadInvoices();
        if (this.currentActiveTab === 'upi') {
          this.loadOnlineUpiTransactions();
        }
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: res,
            instituteName: this.authService.getInstituteName(),
            branchName: res.branchName || first.branchName || this.authService.getCurrentBranchName()
          }
        });
      }
    });
  }

  openUpiSettingsModal(): void {
    const dialogRef = this.dialog.open(UpiSettingsDialogComponent, {
      width: '640px',
      maxWidth: '96vw',
      panelClass: 'upi-settings-dialog-panel'
    });
    dialogRef.afterClosed().subscribe(res => {
      if (res) {
        this.confirmDialog.alert(
          'Settings Updated',
          'Dynamic UPI payment parameters and VPA have been configured successfully.'
        );
      }
    });
  }

  openReceiptForUpiTxn(txn: OnlineUpiTransactionItem): void {
    this.feesService.getReceiptByNumber(txn.receiptNumber).subscribe({
      next: (receipt) => {
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt,
            instituteName: this.authService.getInstituteName(),
            branchName: txn.branchName || this.authService.getCurrentBranchName()
          }
        });
      },
      error: () => {
        this.confirmDialog.alert('Receipt Error', 'Unable to load official receipt.');
      }
    });
  }

  copyToClipboard(val?: string): void {
    if (!val) return;
    navigator.clipboard?.writeText(val);
  }
}
