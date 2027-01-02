import { Component, ElementRef, Inject, OnInit, OnDestroy, ViewChild, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormControl } from '@angular/forms';
import { Subject, Subscription, firstValueFrom } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatMenuModule } from '@angular/material/menu';
import {
  FeesService,
  BulkPrintDataResponse,
  BulkDueSlipItem,
  BulkDueSlipInvoiceItem,
  BulkReceiptItem,
  BulkRegisterRow,
  UpiPaymentSettings
} from '../../core/services/fees.service';
import { SchoolService, SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { QuickSettingsService } from '../../core/services/quick-settings.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { FeeCollectionDialogComponent } from './fee-collection-dialog.component';
import { FeeReceiptDialogComponent } from './fee-receipt-dialog.component';
import { FeeDueReceiptDialogComponent } from './fee-due-receipt-dialog.component';
import { StudentVoiceDialogComponent } from '../finance/dialogs/student-voice-dialog.component';
import { FeeReminderDispatchDialogComponent } from '../dashboard/dialogs/fee-reminder-dispatch-dialog.component';
import * as QRCode from '../../shared/utils/qr-code';

export interface BulkFeePrintDialogData {
  classes?: SchoolClassDto[];
  batches?: BatchDto[];
  initialDivision?: 'all' | 'school' | 'coaching';
  initialClassId?: string;
}

@Component({
  selector: 'app-bulk-fee-print-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatCheckboxModule,
    MatProgressSpinnerModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatPaginatorModule,
    MatMenuModule,
    IstDatetimeDirective
  ],
  template: `
    <div class="bulk-dialog-shell">
      <!-- ─── Light-Blue Gradient Header (Strict ERP Rule) ─── -->
      <div class="dialog-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>print</mat-icon>
          </div>
          <div class="header-titles">
            <h2>Fee Demand Bills, Bulk Slips &amp; Receipts Engine</h2>
            <p class="subtitle">
              Generate &amp; print class-wise or all-campus fee demand bills <strong>(4 or 8 per A4 Sheet)</strong>, due slips, payment receipts &amp; registers
              <strong>(Monthly • Quarterly • Half-Yearly • Yearly)</strong>
            </p>
          </div>
        </div>
        <button class="close-btn" (click)="dialogRef.close()" matTooltip="Close">
          <mat-icon>close</mat-icon>
        </button>
      </div>

      <!-- ─── Main Scrollable Body ─── -->
      <div #dialogBodyEl class="dialog-body" [formGroup]="filterForm">

        <!-- 1. Document Mode & Cycle Quick Switcher Deck -->
        <div class="top-mode-bar">
          <!-- Document Type Selector -->
          <div class="doc-mode-group">
            <span class="group-label">DOCUMENT TYPE (दस्तावेज़ प्रकार)</span>
            <div class="pill-tabs">
              <button type="button" class="pill-tab due-tab"
                [class.active]="docType === 'dues'"
                (click)="onDocTypeChange('dues')">
                <mat-icon>request_quote</mat-icon>
                <span>Demand Bills &amp; Due Slips (मांग पर्ची)</span>
                <span class="count-badge">{{ isLoading ? '…' : dueSlipsTotalCount }}</span>
              </button>
              <button type="button" class="pill-tab receipt-tab"
                [class.active]="docType === 'receipts'"
                (click)="onDocTypeChange('receipts')">
                <mat-icon>receipt_long</mat-icon>
                <span>Bulk Paid Receipts (भुगतान रसीद)</span>
                <span class="count-badge">{{ isLoading ? '…' : receiptsTotalCount }}</span>
              </button>
              <button type="button" class="pill-tab register-tab"
                [class.active]="docType === 'register'"
                (click)="onDocTypeChange('register')">
                <mat-icon>table_chart</mat-icon>
                <span>Class / All Fee Register (समेकित रजिस्टर)</span>
                <span class="count-badge">{{ isLoading ? '…' : registerTotalCount }}</span>
              </button>
            </div>
          </div>

          <!-- Billing Cycle Frequency Selector -->
          <div class="cycle-mode-group">
            <span class="group-label">BILLING CYCLE (अवधि चक्र)</span>
            <div class="cycle-pills">
              <button type="button" class="cycle-pill"
                [class.active]="cycleType === 'Monthly'"
                (click)="onCycleChange('Monthly')">
                Monthly (मासिक)
              </button>
              <button type="button" class="cycle-pill"
                [class.active]="cycleType === 'Quarterly'"
                (click)="onCycleChange('Quarterly')">
                Quarterly (त्रैमासिक)
              </button>
              <button type="button" class="cycle-pill"
                [class.active]="cycleType === 'HalfYearly'"
                (click)="onCycleChange('HalfYearly')">
                Half-Yearly (अर्धवार्षिक)
              </button>
              <button type="button" class="cycle-pill"
                [class.active]="cycleType === 'Yearly'"
                (click)="onCycleChange('Yearly')">
                Yearly (वार्षिक सत्र)
              </button>
            </div>
          </div>
        </div>

        <!-- 2. Filter Control Deck (Pure Reactive Forms, Class -> Section/Batch Cascade) -->
        <div class="filter-deck">
          <!-- Tri-Modal Division Scope -->
          <div class="division-bar">
            <div class="div-pills">
              @if (authService.hasSchoolModule() && authService.hasCoachingModule()) {
                <button type="button" class="div-pill"
                  [class.active]="division === 'all'"
                  (click)="onDivisionChange('all')">
                  <mat-icon>domain</mat-icon>
                  <span>All / Hybrid Consolidated</span>
                </button>
              }
              @if (authService.hasSchoolModule()) {
                <button type="button" class="div-pill school"
                  [class.active]="division === 'school'"
                  (click)="onDivisionChange('school')">
                  <mat-icon>school</mat-icon>
                  <span>School Division (विद्यालय)</span>
                </button>
              }
              @if (authService.hasCoachingModule()) {
                <button type="button" class="div-pill coaching"
                  [class.active]="division === 'coaching'"
                  (click)="onDivisionChange('coaching')">
                  <mat-icon>groups</mat-icon>
                  <span>Coaching Division (कोचिंग)</span>
                </button>
              }
            </div>

            <div class="arrear-toggle-wrap">
              <mat-checkbox formControlName="groupClassWise" color="primary">
                <span class="arrear-label" style="color: #0369a1; font-weight: 700;">🏫 Group Class-Wise (With Class Header)</span>
              </mat-checkbox>
              <mat-checkbox formControlName="groupSiblingsFirst" color="primary" (change)="onFilterChange(false)">
                <span class="arrear-label" style="color: #1e40af; font-weight: 700;">👨‍👩‍👧‍👦 Group Siblings Together (भाई-बहन एक साथ दिखाएँ)</span>
              </mat-checkbox>
              <mat-checkbox formControlName="includeArrears" color="primary" (change)="onFilterChange(true)">
                <span class="arrear-label">Include Previous Months Pending Arrears (पिछला बकाया शामिल करें)</span>
              </mat-checkbox>
              <mat-checkbox formControlName="showFeeHeadsDetail" color="primary">
                <span class="arrear-label" style="color: #047857; font-weight: 700;">🧾 Show Month-Wise Fee Heads Detail (माहवार शुल्क विवरण)</span>
              </mat-checkbox>
              <mat-checkbox formControlName="includeSuspended" color="primary" (change)="onFilterChange(true)">
                <span class="arrear-label susp-chk-label">
                  <mat-icon class="susp-chk-ic">pause_circle</mat-icon>
                  <span>Include Suspended Students (निलंबित छात्र शामिल करें)</span>
                  @if ((bulkData?.summary?.suspendedCount ?? 0) > 0) {
                    <span class="susp-count-pill">{{ bulkData?.summary?.suspendedCount }} Suspended</span>
                  }
                </span>
              </mat-checkbox>
            </div>
            @if (docType === 'register') {
              <div class="reg-print-cols-strip">
                <span class="reg-cols-lbl">🖨 Print Optional Columns (प्रिंट कॉलम चुनें):</span>
                <mat-checkbox formControlName="showRegTotalBilled" color="primary">
                  <span class="arrear-label">Total Billed</span>
                </mat-checkbox>
                <mat-checkbox formControlName="showRegAdvAdj" color="primary">
                  <span class="arrear-label">Adv. Adj.</span>
                </mat-checkbox>
                <mat-checkbox formControlName="showRegTotalPaid" color="primary">
                  <span class="arrear-label">Total Paid</span>
                </mat-checkbox>
                <mat-checkbox formControlName="includeRegPaidStudents" color="primary" (change)="onFilterChange(false)">
                  <span class="arrear-label">Include Paid (₹0 Due)</span>
                </mat-checkbox>
              </div>
            }
          </div>

          <!-- Dropdown Controls Grid -->
          <div class="controls-grid">
            <!-- Cycle Specific Period Selector -->
            @if (cycleType === 'Monthly') {
              <mat-form-field appearance="outline" class="dense-field">
                <mat-label>Select Month (माह)</mat-label>
                <mat-select formControlName="month" (selectionChange)="onFilterChange(true)">
                  @for (m of monthsList; track m.value) {
                    <mat-option [value]="m.value">{{ m.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            @if (cycleType === 'Quarterly') {
              <mat-form-field appearance="outline" class="dense-field">
                <mat-label>Select Quarter (तिमाही)</mat-label>
                <mat-select formControlName="quarter" (selectionChange)="onFilterChange(true)">
                  <mat-option [value]="1">Q1: April – June (अप्रैल – जून)</mat-option>
                  <mat-option [value]="2">Q2: July – September (जुलाई – सितंबर)</mat-option>
                  <mat-option [value]="3">Q3: October – December (अक्टूबर – दिसंबर)</mat-option>
                  <mat-option [value]="4">Q4: January – March (जनवरी – मार्च)</mat-option>
                </mat-select>
              </mat-form-field>
            }

            @if (cycleType === 'HalfYearly') {
              <mat-form-field appearance="outline" class="dense-field">
                <mat-label>Select Half-Year Term (छमाही)</mat-label>
                <mat-select formControlName="halfYear" (selectionChange)="onFilterChange(true)">
                  <mat-option [value]="1">Term 1: April – September (प्रथम छमाही)</mat-option>
                  <mat-option [value]="2">Term 2: October – March (द्वितीय छमाही)</mat-option>
                </mat-select>
              </mat-form-field>
            }

            <!-- Year / Academic Session Start Year -->
            <mat-form-field appearance="outline" class="dense-field">
              <mat-label>{{ cycleType === 'Monthly' ? 'Calendar Year (वर्ष)' : 'Session Start Year (सत्र वर्ष)' }}</mat-label>
              <mat-select formControlName="year" (selectionChange)="onFilterChange(true)">
                @for (y of availableYears; track y) {
                  <mat-option [value]="y">
                    {{ cycleType === 'Monthly' ? y : (y + ' - ' + (y + 1)) }}
                  </mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- Academic Class (कक्षा) — Always First (Strict Coaching Hierarchy Rule) -->
            <mat-form-field appearance="outline" class="dense-field">
              <mat-label>Academic Class (कक्षा चुनें)</mat-label>
              <mat-select formControlName="classId" (selectionChange)="onClassChange()">
                <mat-option value="">All Classes (सभी कक्षाएं - Consolidated)</mat-option>
                @for (cls of classes; track cls.id) {
                  <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- Section Selector (When School or Hybrid) -->
            @if (division !== 'coaching') {
              <mat-form-field appearance="outline" class="dense-field">
                <mat-label>Section (सेक्शन)</mat-label>
                <mat-select formControlName="sectionId" (selectionChange)="onFilterChange(false)" [disabled]="!selectedClassId">
                  <mat-option value="">All Sections (सभी सेक्शन)</mat-option>
                  @for (sec of availableSections; track sec.id) {
                    <mat-option [value]="sec.id">Section {{ sec.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Coaching Batch Selector (Cascaded strictly from Class) -->
            @if (authService.hasCoachingModule() && division !== 'school') {
              <mat-form-field appearance="outline" class="dense-field">
                <mat-label>Coaching Batch (कोचिंग बैच)</mat-label>
                <mat-select formControlName="batchId" (selectionChange)="onFilterChange(false)">
                  <mat-option value="">All Batches ({{ selectedClassId ? 'Selected Class' : 'All Classes' }})</mat-option>
                  @for (b of cascadedBatches; track b.id) {
                    <mat-option [value]="b.id">{{ b.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }

            <!-- Print Layout Mode (For Demand Bills, Due Slips & Receipts) -->
            @if (docType !== 'register') {
              <mat-form-field appearance="outline" class="dense-field layout-select-field">
                <mat-label>Demand Bill / Print Layout (A4 लेआउट)</mat-label>
                <mat-select formControlName="printLayout">
                  <mat-option value="three_per_page">
                    <strong>3 Students / A4 (1×3 Tri-Fold Slips • 99mm Full Width)</strong>
                  </mat-option>
                  <mat-option value="four_per_page">
                    <strong>4 Students / A4 (2×2 Demand Bill Grid • Recommended)</strong>
                  </mat-option>
                  <mat-option value="eight_per_page">
                    <strong>8 Students / A4 (2×4 Pocket Slips / Diary Strips)</strong>
                  </mat-option>
                  <mat-option value="ten_per_page">
                    <strong>10 Students / A4 (2×5 Compact Slips / Token Bills)</strong>
                  </mat-option>
                  <mat-option value="twelve_per_page">
                    <strong>12 Students / A4 (2×6 Mini Slips / Diary Reminders)</strong>
                  </mat-option>
                  <mat-option value="summary_ten_per_page">
                    <strong>10 Slips / A4 — Arrears + Current Summary Only (Zero History • Full A4 Fill)</strong>
                  </mat-option>
                  <mat-option value="summary_twelve_per_page">
                    <strong>12 Slips / A4 — Arrears + Current Summary Only (Zero History • Full A4 Fill)</strong>
                  </mat-option>
                  <mat-option value="two_per_page">
                    <span>2 Students / A4 (Half-Page Detailed)</span>
                  </mat-option>
                  <mat-option value="counterfoil">
                    <span>1 Student / A4 (Student + Office Copy)</span>
                  </mat-option>
                </mat-select>
              </mat-form-field>
            }
          </div>
        </div>

        <!-- 3. Persistent KPI Summary Strip (Never destroyed on reload so layout stays steady) -->
        <div class="kpi-strip">
          <div class="kpi-box period-kpi">
            <span class="kpi-lbl">ACTIVE CYCLE &amp; SCOPE</span>
            <span class="kpi-val">{{ bulkData?.periodLabel || '—' }}</span>
            <span class="kpi-sub">{{ getScopeBadgeText() }}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-lbl">TOTAL FEE BILLED (कुल देय)</span>
            <span class="kpi-val">₹{{ (bulkData?.summary?.totalInvoiced || 0) | number:'1.0-0' }}</span>
            <span class="kpi-sub">{{ bulkData?.summary?.totalStudents || 0 }} Active Students</span>
          </div>
          <div class="kpi-box adv-kpi">
            <span class="kpi-lbl">ADVANCE ADJUSTED (अग्रिम समायोजन)</span>
            <span class="kpi-val">₹{{ (bulkData?.summary?.totalAdvanceAdjusted || 0) | number:'1.0-0' }}</span>
            <span class="kpi-sub">Auto FIFO Wallet Credit</span>
          </div>
          <div class="kpi-box paid-kpi">
            <span class="kpi-lbl">TOTAL COLLECTED (कुल प्राप्त)</span>
            <span class="kpi-val">₹{{ (bulkData?.summary?.totalPaid || 0) | number:'1.0-0' }}</span>
            <span class="kpi-sub">{{ bulkData?.summary?.receiptsCount || 0 }} Paid Receipts</span>
          </div>
          <div class="kpi-box due-kpi">
            <span class="kpi-lbl">NET BALANCE DUE (शुद्ध बकाया)</span>
            <span class="kpi-val">₹{{ (bulkData?.summary?.totalBalanceDue || 0) | number:'1.0-0' }}</span>
            <span class="kpi-sub">{{ bulkData?.summary?.studentsWithDues || 0 }} Students with Dues</span>
          </div>
        </div>

        <!-- 4. Unified Persistent Table Card & Toolbar (Search input stays mounted during loader/binding so cursor never blurs!) -->
        <div class="table-card">
          <div class="table-toolbar">
            <div class="toolbar-left">
              @if (docType === 'dues') {
                <div class="toolbar-select-wrap">
                  <mat-checkbox
                    color="primary"
                    [disabled]="isLoading"
                    [checked]="isAllDueSlipsSelected()"
                    [indeterminate]="isSomeDueSlipsSelected()"
                    (change)="toggleAllDueSlips($event.checked)">
                    @if (getEffectiveSelectedDueCount() > dueSlipsTotalCount) {
                      <strong>Select All ({{ getEffectiveSelectedDueCount() }} Selected Across Classes • {{ dueSlipsTotalCount }} In View)</strong>
                    } @else {
                      <strong>Select All ({{ getEffectiveSelectedDueCount() }} / {{ dueSlipsTotalCount }} Students Selected)</strong>
                    }
                  </mat-checkbox>
                  @if (getEffectiveSelectedDueCount() > 0) {
                    <button type="button" class="clear-sel-pill" (click)="clearAllFromToolbar()" matTooltip="Clear all checked students across classes">
                      <mat-icon>close</mat-icon> Clear ({{ getEffectiveSelectedDueCount() }})
                    </button>
                  }
                </div>
              } @else if (docType === 'receipts') {
                <div class="toolbar-select-wrap">
                  <mat-checkbox
                    color="primary"
                    [disabled]="isLoading"
                    [checked]="isAllReceiptsSelected()"
                    [indeterminate]="isSomeReceiptsSelected()"
                    (change)="toggleAllReceipts($event.checked)">
                    @if (getEffectiveSelectedReceiptCount() > receiptsTotalCount) {
                      <strong>Select All ({{ getEffectiveSelectedReceiptCount() }} Selected Across Classes • {{ receiptsTotalCount }} In View)</strong>
                    } @else {
                      <strong>Select All ({{ getEffectiveSelectedReceiptCount() }} / {{ receiptsTotalCount }} Receipts Selected)</strong>
                    }
                  </mat-checkbox>
                  @if (getEffectiveSelectedReceiptCount() > 0) {
                    <button type="button" class="clear-sel-pill" (click)="clearAllFromToolbar()" matTooltip="Clear all checked receipts across classes">
                      <mat-icon>close</mat-icon> Clear ({{ getEffectiveSelectedReceiptCount() }})
                    </button>
                  }
                </div>
              } @else {
                <strong>Consolidated Fee &amp; Dues Register — Showing {{ filteredRegisterRows.length }} of {{ registerTotalCount }} Students</strong>
              }
            </div>

            <div class="toolbar-search">
              <mat-form-field appearance="outline" class="dense-field grid-search-field" subscriptSizing="dynamic">
                <mat-icon matPrefix class="toolbar-search-ic">search</mat-icon>
                <input #gridSearchInput matInput [formControl]="$any(filterForm.get('searchTerm'))" (keyup.enter)="onFilterChange(false)"
                  placeholder="Search Student, Roll, Adm No, Parent or Receipt..." />
                @if (filterForm.get('searchTerm')?.value) {
                  <button matSuffix mat-icon-button type="button" (click)="clearSearch()" matTooltip="Clear search">
                    <mat-icon>close</mat-icon>
                  </button>
                }
              </mat-form-field>
            </div>

            <div class="toolbar-right">
              @if (docType === 'dues') {
                <span class="selected-total-chip due">
                  Selected Net Due: <strong>₹{{ getSelectedDueSlipsTotal() | number:'1.0-2' }}</strong>
                </span>
              } @else if (docType === 'receipts') {
                <span class="selected-total-chip paid">
                  Selected Receipts Paid: <strong>₹{{ getSelectedReceiptsTotal() | number:'1.0-2' }}</strong>
                </span>
              } @else {
                <span class="selected-total-chip paid">Paid: ₹{{ (bulkData?.summary?.totalPaid || 0) | number:'1.0-0' }}</span>
                <span class="selected-total-chip due">Due: ₹{{ (bulkData?.summary?.totalBalanceDue || 0) | number:'1.0-0' }}</span>
              }
            </div>
          </div>

          @if ((bulkData || !isLoading) && (docType === 'dues' ? filteredDueSlips.length > 0 : (docType === 'receipts' ? filteredReceipts.length > 0 : filteredRegisterRows.length > 0))) {
            <mat-paginator class="table-paginator top-paginator"
              [length]="docType === 'dues' ? dueSlipsTotalCount : (docType === 'receipts' ? receiptsTotalCount : registerTotalCount)"
              [pageIndex]="pageIndex"
              [pageSize]="pageSize"
              [pageSizeOptions]="[10, 25, 50, 100, 200, 300, 500, 1000]"
              showFirstLastButtons
              (page)="onPageChange($event)">
            </mat-paginator>
          }

          <!-- Single Prominent Loader (Only on initial open when bulkData is null) -->
          @if (isLoading && !bulkData) {
            <div class="single-loader-box">
              <mat-spinner diameter="44"></mat-spinner>
              <p>Loading {{ cycleType }} Fee Ledgers, Invoices &amp; Receipts from Server...</p>
            </div>
          } @else {
            <div class="table-content-stage" [class.table-refreshing]="isUpdating">
              @if (isUpdating) {
                <mat-progress-bar mode="indeterminate" class="table-update-bar"></mat-progress-bar>
              }

          <!-- ─── MODE A: BULK DUE SLIPS TABLE ─── -->
          @if (docType === 'dues') {
              @if (filteredDueSlips.length === 0) {
                <div class="empty-state">
                  <mat-icon>verified</mat-icon>
                  <h4>No Pending Fee Dues Found for {{ bulkData?.periodLabel }}</h4>
                  <p>All students in the selected class/division have cleared their dues for this billing cycle.</p>
                </div>
              } @else {
                <div class="table-responsive">
                  <table class="erp-table">
                    <thead>
                      <tr>
                        <th style="width: 44px; text-align: center;">#</th>
                        <th class="sortable-th" (click)="onSort('studentName')">
                          <div class="th-flex"><span>Student Details</span><mat-icon class="sort-ic">{{ getSortIcon('studentName') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('className')">
                          <div class="th-flex"><span>Class / Batch</span><mat-icon class="sort-ic">{{ getSortIcon('className') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('parentName')">
                          <div class="th-flex"><span>Parent &amp; WhatsApp</span><mat-icon class="sort-ic">{{ getSortIcon('parentName') }}</mat-icon></div>
                        </th>
                        <th>Unpaid Months / Bills</th>
                        <th class="num-col sortable-th" (click)="onSort('totalInvoiced')">
                          <div class="th-flex right"><span>Billed Fee</span><mat-icon class="sort-ic">{{ getSortIcon('totalInvoiced') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('advanceAdjusted')">
                          <div class="th-flex right"><span>Adv. Adjusted</span><mat-icon class="sort-ic">{{ getSortIcon('advanceAdjusted') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('paidAmount')">
                          <div class="th-flex right"><span>Paid</span><mat-icon class="sort-ic">{{ getSortIcon('paidAmount') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('totalBalanceDue')">
                          <div class="th-flex right"><span>Net Balance Due</span><mat-icon class="sort-ic">{{ getSortIcon('totalBalanceDue') }}</mat-icon></div>
                        </th>
                        <th style="width: 90px; text-align: center;">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (slip of filteredDueSlips; track slip.studentId) {
                        <tr [class.row-selected]="selectedDueStudentIds.has(slip.studentId)" [class.search-match-row]="isSearchDirectMatch(slip.studentName)">
                          <td style="text-align: center;">
                            <mat-checkbox color="primary"
                              (click)="$event.stopPropagation()"
                              [checked]="selectedDueStudentIds.has(slip.studentId)"
                              (change)="toggleDueSlipRow(slip.studentId, $event.checked)">
                            </mat-checkbox>
                          </td>
                          <td>
                            <div class="st-name">
                              <span [innerHTML]="highlightSearchHtml(slip.studentName)"></span>
                              @if (slip.isSuspended) {
                                <span class="bulk-suspended-pill" [matTooltip]="slip.suspensionReason || 'Suspended Student'">⏸ Suspended</span>
                              }
                              @if (slip.siblingDiscountPercent && slip.siblingDiscountPercent > 0) {
                                <span class="bulk-sib-disc-pill">🎁 {{ slip.siblingDiscountPercent }}% Sibling Concession</span>
                              }
                            </div>
                            <div class="st-meta">Roll: {{ slip.rollNumber }} • Adm: {{ slip.admissionNumber }}</div>
                            @if (slip.parentPhone) {
                              <div class="st-phone">📞 {{ slip.parentPhone }}</div>
                            }
                            @if (slip.siblingsInfo && slip.siblingsInfo.length > 0) {
                              <div class="bulk-sibling-family-badge" (click)="openCombinedFamilyDemandBill(slip); $event.stopPropagation()" matTooltip="Click to view / print Combined Family Demand Bill for all siblings">
                                <span class="fam-txt">
                                  👨‍👩‍👧‍👦 <strong>Sibling:</strong>
                                  @for (sib of slip.siblingsInfo; track sib.studentId; let isLast = $last) {
                                    <strong>{{ sib.studentName }}</strong> ({{ sib.className || sib.batchName || 'Gen' }}: ₹{{ sib.balanceDue | number:'1.0-0' }}){{ !isLast ? ', ' : '' }}
                                  }
                                  @if (slip.familyTotalDue && slip.familyTotalDue > slip.totalBalanceDue) {
                                    <span class="fam-tot-pill">• Family Total: ₹{{ slip.familyTotalDue | number:'1.0-0' }}</span>
                                  }
                                </span>
                              </div>
                            }
                          </td>
                          <td>
                            <span class="cls-badge">{{ slip.className || 'N/A' }}{{ slip.sectionName ? ' - ' + slip.sectionName : '' }}</span>
                            @if (slip.batchName) {
                              <div class="batch-sub">{{ slip.batchName }}</div>
                            }
                          </td>
                          <td>
                            <div class="st-name">{{ slip.parentName || '—' }}</div>
                            <div class="st-meta">{{ slip.parentPhone || 'No Phone' }}</div>
                          </td>
                          <td>
                            <div class="period-tags">
                              @for (inv of slip.invoices; track inv.invoiceId) {
                                <span class="p-tag" [class.arrear]="inv.isArrear" [matTooltip]="getInvoicePeriodLabel(inv)">
                                   {{ getInvoicePeriodLabel(inv) }} (₹{{ inv.balanceDue | number:'1.0-0' }})
                                </span>
                              }
                            </div>
                          </td>
                          <td class="num-col">₹{{ slip.totalInvoiced | number:'1.0-0' }}</td>
                          <td class="num-col adv-col">
                            @if (slip.advanceAdjusted > 0) {
                              <span>-₹{{ slip.advanceAdjusted | number:'1.0-0' }}</span>
                            } @else {
                              <span class="muted">—</span>
                            }
                          </td>
                          <td class="num-col paid-col">₹{{ slip.paidAmount | number:'1.0-0' }}</td>
                          <td class="num-col due-col">
                            @if (isHighestDue(slip)) {
                              <div class="priority-due-box blink-pulse" matTooltip="Highest Pending Dues Priority">
                                <span class="pulse-dot">🔴</span>
                                <strong>₹{{ slip.totalBalanceDue | number:'1.0-2' }}</strong>
                                <span class="high-tag">HIGH</span>
                              </div>
                            } @else {
                              <strong class="standard-due">₹{{ slip.totalBalanceDue | number:'1.0-2' }}</strong>
                            }
                          </td>
                          <td style="text-align: center;">
                            <div class="row-actions-group">
                              <button
                                type="button"
                                class="mini-voice-btn"
                                (click)="openVoiceReminder(slip)"
                                matTooltip="AI Hindi Voice Note & Audio"
                                aria-label="AI Hindi Voice Note">
                                <mat-icon style="color: #7c3aed;">mic</mat-icon>
                              </button>
                              <button
                                type="button"
                                class="more-action-btn"
                                [matMenuTriggerFor]="actionMenu"
                                matTooltip="Actions, WhatsApp & Collect Fee"
                                aria-label="Actions Menu">
                                <mat-icon>more_vert</mat-icon>
                              </button>
                              <mat-menu #actionMenu="matMenu" xPosition="before">
                                <button mat-menu-item (click)="openQuickCollect(slip)">
                                  <mat-icon style="color: #059669;">payments</mat-icon>
                                  <span>Collect Fee / Payment</span>
                                </button>
                                @if (slip.siblingsInfo && slip.siblingsInfo.length > 0) {
                                  <button mat-menu-item (click)="openCombinedFamilyDemandBill(slip)">
                                    <mat-icon style="color: #2563eb;">family_restroom</mat-icon>
                                    <span>Print Combined Family Demand Bill (भाई-बहन संयुक्त बिल)</span>
                                  </button>
                                }
                                <button mat-menu-item (click)="openWhatsAppReminder(slip)">
                                  <mat-icon style="color: #16a34a;">chat</mat-icon>
                                  <span>Send WhatsApp Due Reminder</span>
                                </button>
                                <button mat-menu-item (click)="openVoiceReminder(slip)">
                                  <mat-icon style="color: #7c3aed;">mic</mat-icon>
                                  <span>AI Hindi Voice Note</span>
                                </button>
                              </mat-menu>
                            </div>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator class="table-paginator"
                  [length]="dueSlipsTotalCount"
                  [pageIndex]="pageIndex"
                  [pageSize]="pageSize"
                  [pageSizeOptions]="[10, 25, 50, 100, 200, 300, 500, 1000]"
                  showFirstLastButtons
                  (page)="onPageChange($event)">
                </mat-paginator>
              }
          }

          <!-- ─── MODE B: BULK PAID RECEIPTS TABLE ─── -->
          @if (docType === 'receipts') {
              @if (filteredReceipts.length === 0) {
                <div class="empty-state">
                  <mat-icon>receipt_long</mat-icon>
                  <h4>No Fee Payment Receipts Found for {{ bulkData?.periodLabel }}</h4>
                  <p>Try selecting another month, quarter, half-year, or full session year.</p>
                </div>
              } @else {
                <div class="table-responsive">
                  <table class="erp-table">
                    <thead>
                      <tr>
                        <th style="width: 44px; text-align: center;">#</th>
                        <th class="sortable-th" (click)="onSort('paymentDate')">
                          <div class="th-flex"><span>Receipt No &amp; Date</span><mat-icon class="sort-ic">{{ getSortIcon('paymentDate') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('studentName')">
                          <div class="th-flex"><span>Student Details</span><mat-icon class="sort-ic">{{ getSortIcon('studentName') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('className')">
                          <div class="th-flex"><span>Class / Batch</span><mat-icon class="sort-ic">{{ getSortIcon('className') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('periodLabel')">
                          <div class="th-flex"><span>Period Covered</span><mat-icon class="sort-ic">{{ getSortIcon('periodLabel') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('paymentMode')">
                          <div class="th-flex"><span>Payment Mode</span><mat-icon class="sort-ic">{{ getSortIcon('paymentMode') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('amountPaid')">
                          <div class="th-flex right"><span>Amount Paid</span><mat-icon class="sort-ic">{{ getSortIcon('amountPaid') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('advanceDepositAmount')">
                          <div class="th-flex right"><span>Advance Deposit</span><mat-icon class="sort-ic">{{ getSortIcon('advanceDepositAmount') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('remainingDue')">
                          <div class="th-flex right"><span>Remaining Due</span><mat-icon class="sort-ic">{{ getSortIcon('remainingDue') }}</mat-icon></div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (rcp of filteredReceipts; track rcp.receiptNumber) {
                        <tr [class.row-selected]="selectedReceiptNumbers.has(rcp.receiptNumber)" [class.search-match-row]="isSearchDirectMatch(rcp.studentName)">
                          <td style="text-align: center;">
                            <mat-checkbox color="primary"
                              (click)="$event.stopPropagation()"
                              [checked]="selectedReceiptNumbers.has(rcp.receiptNumber)"
                              (change)="toggleReceiptRow(rcp.receiptNumber, $event.checked)">
                            </mat-checkbox>
                          </td>
                          <td>
                            <div class="rcp-no">{{ rcp.receiptNumber }}</div>
                            <div class="st-meta" [appIstDatetime]="rcp.paymentDate" format="shortDatetime"></div>
                          </td>
                          <td>
                            <div class="st-name">
                              <span [innerHTML]="highlightSearchHtml(rcp.studentName)"></span>
                              @if (rcp.isSuspended) {
                                <span class="bulk-suspended-pill" [matTooltip]="rcp.suspensionReason || 'Suspended Student'">⏸ Suspended</span>
                              }
                            </div>
                            <div class="st-meta">Roll: {{ rcp.rollNumber }}{{ rcp.parentName ? ' • ' + rcp.parentName : '' }}</div>
                            @if (rcp.parentPhone) {
                              <div class="st-phone">📞 {{ rcp.parentPhone }}</div>
                            }
                          </td>
                          <td>
                            <span class="cls-badge">{{ rcp.className || 'N/A' }}{{ rcp.sectionName ? ' - ' + rcp.sectionName : '' }}</span>
                            @if (rcp.batchName) {
                              <div class="batch-sub">{{ rcp.batchName }}</div>
                            }
                          </td>
                          <td>
                            <span class="period-text">{{ rcp.periodLabel }}</span>
                            <div class="st-meta">Inv: {{ rcp.invoiceNumbers }}</div>
                          </td>
                          <td>
                            <span class="mode-chip">{{ rcp.paymentMode }}</span>
                            @if (rcp.transactionRef) {
                              <div class="st-meta">Ref: {{ rcp.transactionRef }}</div>
                            }
                          </td>
                          <td class="num-col paid-col">
                            <strong>₹{{ rcp.amountPaid | number:'1.0-2' }}</strong>
                          </td>
                          <td class="num-col adv-col">
                            @if (rcp.advanceDepositAmount > 0) {
                              <span class="adv-pill">+₹{{ rcp.advanceDepositAmount | number:'1.0-0' }} Adv</span>
                            } @else {
                              <span class="muted">—</span>
                            }
                          </td>
                          <td class="num-col" [class.due-col]="rcp.remainingDue > 0">
                            ₹{{ rcp.remainingDue | number:'1.0-2' }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator class="table-paginator"
                  [length]="receiptsTotalCount"
                  [pageIndex]="pageIndex"
                  [pageSize]="pageSize"
                  [pageSizeOptions]="[10, 25, 50, 100, 200, 300, 500, 1000]"
                  showFirstLastButtons
                  (page)="onPageChange($event)">
                </mat-paginator>
              }
          }

          <!-- ─── MODE C: CONSOLIDATED CLASS / ALL REGISTER TABLE ─── -->
          @if (docType === 'register') {
              @if (filteredRegisterRows.length === 0) {
                <div class="empty-state">
                  <mat-icon>folder_open</mat-icon>
                  <h4>No Student Fee Records Found for {{ bulkData?.periodLabel }}</h4>
                  <p>Generate monthly invoices or adjust the cycle/class filters above.</p>
                </div>
              } @else {
                <div class="table-responsive">
                  <table class="erp-table">
                    <thead>
                      <tr>
                        <th style="width: 48px;">S.No</th>
                        <th class="sortable-th" (click)="onSort('studentName')">
                          <div class="th-flex"><span>Student Name &amp; Roll</span><mat-icon class="sort-ic">{{ getSortIcon('studentName') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('className')">
                          <div class="th-flex"><span>Class / Batch</span><mat-icon class="sort-ic">{{ getSortIcon('className') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('parentName')">
                          <div class="th-flex"><span>Parent &amp; Phone</span><mat-icon class="sort-ic">{{ getSortIcon('parentName') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('monthsCount')">
                          <div class="th-flex"><span>Months Billed</span><mat-icon class="sort-ic">{{ getSortIcon('monthsCount') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('totalInvoiced')">
                          <div class="th-flex right"><span>Total Billed</span><mat-icon class="sort-ic">{{ getSortIcon('totalInvoiced') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('advanceAdjusted')">
                          <div class="th-flex right"><span>Adv. Adjusted</span><mat-icon class="sort-ic">{{ getSortIcon('advanceAdjusted') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('totalPaid')">
                          <div class="th-flex right"><span>Total Paid</span><mat-icon class="sort-ic">{{ getSortIcon('totalPaid') }}</mat-icon></div>
                        </th>
                        <th class="num-col sortable-th" (click)="onSort('balanceDue')">
                          <div class="th-flex right"><span>Balance Due</span><mat-icon class="sort-ic">{{ getSortIcon('balanceDue') }}</mat-icon></div>
                        </th>
                        <th class="sortable-th" (click)="onSort('status')">
                          <div class="th-flex"><span>Status</span><mat-icon class="sort-ic">{{ getSortIcon('status') }}</mat-icon></div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of filteredRegisterRows; track row.studentId; let i = $index) {
                        <tr [class.search-match-row]="isSearchDirectMatch(row.studentName)">
                          <td>{{ (pageIndex * pageSize) + i + 1 }}</td>
                          <td>
                            <div class="st-name">
                              <span [innerHTML]="highlightSearchHtml(row.studentName)"></span>
                              @if (row.isSuspended) {
                                <span class="bulk-suspended-pill" [matTooltip]="row.suspensionReason || 'Suspended Student'">⏸ Suspended</span>
                              }
                              @if (row.siblingDiscountPercent && row.siblingDiscountPercent > 0) {
                                <span class="bulk-sib-disc-pill">🎁 {{ row.siblingDiscountPercent }}% Sibling Concession</span>
                              }
                            </div>
                            <div class="st-meta">Roll: {{ row.rollNumber }}</div>
                            @if (row.parentPhone) {
                              <div class="st-phone">📞 {{ row.parentPhone }}</div>
                            }
                            @if (row.siblingsInfo && row.siblingsInfo.length > 0) {
                              <div class="bulk-sibling-family-badge" style="cursor: default;">
                                <span class="fam-txt">
                                  👨‍👩‍👧‍👦 <strong>Sibling:</strong>
                                  @for (sib of row.siblingsInfo; track sib.studentId; let isLast = $last) {
                                    <strong>{{ sib.studentName }}</strong> ({{ sib.className || sib.batchName || 'Gen' }}: ₹{{ sib.balanceDue | number:'1.0-0' }}){{ !isLast ? ', ' : '' }}
                                  }
                                  @if (row.familyTotalDue && row.familyTotalDue > row.balanceDue) {
                                    <span class="fam-tot-pill">• Family Total: ₹{{ row.familyTotalDue | number:'1.0-0' }}</span>
                                  }
                                </span>
                              </div>
                            }
                          </td>
                          <td>
                            <span class="cls-badge">{{ row.className || 'N/A' }}{{ row.sectionName ? ' - ' + row.sectionName : '' }}</span>
                            @if (row.batchName) {
                              <div class="batch-sub">{{ row.batchName }}</div>
                            }
                          </td>
                          <td>
                            <div class="st-name">{{ row.parentName || '—' }}</div>
                            <div class="st-meta">{{ row.parentPhone || '—' }}</div>
                          </td>
                          <td>
                            <span class="period-text">{{ row.periodsSummary }}</span>
                          </td>
                          <td class="num-col">₹{{ row.totalInvoiced | number:'1.0-0' }}</td>
                          <td class="num-col adv-col">
                            {{ row.advanceAdjusted > 0 ? ('-₹' + (row.advanceAdjusted | number:'1.0-0')) : '—' }}
                          </td>
                          <td class="num-col paid-col">₹{{ row.totalPaid | number:'1.0-0' }}</td>
                          <td class="num-col due-col">
                            <strong>₹{{ row.balanceDue | number:'1.0-2' }}</strong>
                          </td>
                          <td>
                            <span class="status-pill" [ngClass]="row.status.toLowerCase()">
                              {{ row.status }}
                            </span>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <mat-paginator class="table-paginator"
                  [length]="registerTotalCount"
                  [pageIndex]="pageIndex"
                  [pageSize]="pageSize"
                  [pageSizeOptions]="[10, 25, 50, 100, 200, 300, 500, 1000]"
                  showFirstLastButtons
                  (page)="onPageChange($event)">
                </mat-paginator>
              }
          }
            </div>
        }
        </div>
      </div>

      <!-- ─── Sticky Responsive Action Footer ─── -->
      <div class="dialog-footer">
        <div class="footer-info">
          <mat-icon>info</mat-icon>
          <span>
            @if (docType === 'dues') {
              @if (dueSlipsTotalCount > 0) {
                Ready to print <strong>{{ getEffectiveSelectedDueCount() }}</strong> official Fee Due Slips ({{ bulkData?.periodLabel }})
              } @else {
                Invoices not generated yet for <strong>{{ bulkData?.periodLabel }}</strong> — Print &amp; WhatsApp button activates once invoices are generated.
              }
            } @else if (docType === 'receipts') {
              Ready to print <strong>{{ getEffectiveSelectedReceiptCount() }}</strong> official Fee Payment Receipts ({{ bulkData?.periodLabel }})
            } @else {
              Ready to print Consolidated Fee &amp; Dues Register for <strong>{{ filteredRegisterRows.length }}</strong> students
            }
          </span>
        </div>
        <div class="footer-actions">
          <button mat-stroked-button type="button" class="close-pill-btn" (click)="dialogRef.close()">
            Close
          </button>
          @if (docType !== 'dues' || dueSlipsTotalCount > 0) {
            <button id="app-filled-btn" mat-flat-button type="button" class="print-cta-btn"
              [disabled]="isLoading || isPreparingPrint || isPrintDisabled()"
              (click)="executeBulkPrint()">
              <span class="print-cta-inner">
                @if (isPreparingPrint) {
                  <mat-spinner diameter="18" class="btn-print-spinner"></mat-spinner>
                  <span>Preparing Print Preview...</span>
                } @else {
                  <mat-icon>print</mat-icon>
                  <span>
                    @if (docType === 'dues') {
                      Print Demand Bills / Slips ({{ getEffectiveSelectedDueCount() }})
                    } @else if (docType === 'receipts') {
                      Print Selected Receipts ({{ getEffectiveSelectedReceiptCount() }})
                    } @else {
                      Print Consolidated Register ({{ filteredRegisterRows.length }})
                    }
                  </span>
                }
              </span>
            </button>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .bulk-dialog-shell {
      display: flex;
      flex-direction: column;
      height: 88vh;
      max-height: 92vh;
      width: 100%;
      background: #f8fafc;
      overflow: hidden;
    }

    /* ─── Light-Blue Gradient Header (Strict ERP Rule) ─── */
    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 16px 24px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-bottom: 1px solid #bfdbfe;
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
      background: #2563eb;
      color: #ffffff;
      border-radius: 10px;
      box-shadow: 0 4px 6px -1px rgba(37, 99, 235, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .header-titles {
      min-width: 0;
    }

    .header-titles h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #1e3a8a;
      line-height: 1.25;
    }

    .header-titles .subtitle {
      margin: 3px 0 0;
      font-size: 12.5px;
      color: #3b82f6;
      line-height: 1.4;
    }

    .header-titles .subtitle strong {
      color: #1e40af;
    }

    .close-btn {
      background: rgba(255, 255, 255, 0.7);
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      width: 36px;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #64748b;
      cursor: pointer;
      transition: all 0.2s;
      flex-shrink: 0;
    }

    .close-btn:hover {
      color: #1e293b;
      background: #ffffff;
    }

    /* ─── Scrollable Body ─── */
    .dialog-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding: 14px 20px 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      scrollbar-width: thin;
      scrollbar-color: #94a3b8 #f1f5f9;
    }

    .dialog-body::-webkit-scrollbar {
      width: 7px;
    }
    .dialog-body::-webkit-scrollbar-track {
      background: #f1f5f9;
    }
    .dialog-body::-webkit-scrollbar-thumb {
      background: #94a3b8;
      border-radius: 4px;
    }

    /* ─── Top Mode & Cycle Switcher ─── */
    .top-mode-bar {
      flex-shrink: 0;
      display: grid;
      grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
      gap: 12px;
      background: #ffffff;
      padding: 8px 12px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
    }

    .group-label {
      display: block;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #64748b;
      margin-bottom: 5px;
    }

    .pill-tabs, .cycle-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .pill-tab {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.18s;
      white-space: nowrap;
    }

    .pill-tab mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
    }

    .pill-tab .count-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      background: #e2e8f0;
      color: #1e293b;
    }

    .pill-tab.due-tab.active {
      background: #fef2f2;
      border-color: #dc2626;
      color: #b91c1c;
    }
    .pill-tab.due-tab.active .count-badge {
      background: #dc2626;
      color: #ffffff;
    }

    .pill-tab.receipt-tab.active {
      background: #ecfdf5;
      border-color: #059669;
      color: #047857;
    }
    .pill-tab.receipt-tab.active .count-badge {
      background: #059669;
      color: #ffffff;
    }

    .pill-tab.register-tab.active {
      background: #eff6ff;
      border-color: #2563eb;
      color: #1d4ed8;
    }
    .pill-tab.register-tab.active .count-badge {
      background: #2563eb;
      color: #ffffff;
    }

    .cycle-pill {
      padding: 6px 9px;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.18s;
      flex: 1 1 auto;
      text-align: center;
      white-space: nowrap;
    }

    .cycle-pill.active {
      background: #1e40af;
      border-color: #1e3a8a;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(30, 64, 175, 0.25);
    }

    /* ─── Filter Control Deck ─── */
    .filter-deck {
      flex-shrink: 0;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .division-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding-bottom: 10px;
      border-bottom: 1px dashed #e2e8f0;
    }

    .div-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .div-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #475569;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .div-pill mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }

    .div-pill.active {
      background: #eff6ff;
      border-color: #2563eb;
      color: #1d4ed8;
    }

    .reg-print-cols-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 16px;
      padding: 8px 12px;
      border-radius: 9px;
      background: #f8fafc;
      border: 1px dashed #93c5fd;
    }

    .reg-cols-lbl {
      font-size: 12px;
      font-weight: 700;
      color: #1e40af;
    }

    .arrear-label {
      font-size: 12.5px;
      font-weight: 600;
      color: #334155;
    }

    .controls-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 14px;
      align-items: center;
    }

    .dense-field {
      flex: 1 1 200px;
      min-width: 180px;
      width: auto;
    }

    :host ::ng-deep .dense-field .mat-mdc-form-field-subscript-wrapper {
      display: none !important;
    }

    :host ::ng-deep .dense-field .mat-mdc-text-field-wrapper {
      padding: 0 12px;
    }

    .search-field {
      flex: 1 1 100% !important;
      width: 100% !important;
      min-width: 100% !important;
    }

    /* ─── KPI Summary Strip ─── */
    .kpi-strip {
      flex-shrink: 0;
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 10px;
    }

    .kpi-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .kpi-box.period-kpi {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border-color: #bfdbfe;
    }

    .kpi-box.adv-kpi {
      background: #f5f3ff;
      border-color: #ddd6fe;
    }

    .kpi-box.paid-kpi {
      background: #ecfdf5;
      border-color: #a7f3d0;
    }

    .kpi-box.due-kpi {
      background: #fef2f2;
      border-color: #fecaca;
    }

    .kpi-lbl {
      font-size: 10px;
      font-weight: 800;
      color: #64748b;
      letter-spacing: 0.05em;
    }

    .kpi-val {
      font-size: 17px;
      font-weight: 800;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .kpi-box.paid-kpi .kpi-val { color: #047857; }
    .kpi-box.due-kpi .kpi-val { color: #b91c1c; }
    .kpi-box.adv-kpi .kpi-val { color: #6d28d9; }
    .kpi-box.period-kpi .kpi-val { color: #1e3a8a; font-size: 15px; }

    .kpi-sub {
      font-size: 11px;
      color: #64748b;
      font-weight: 500;
    }

    /* ─── Single Loader ─── */
    .single-loader-box {
      flex-shrink: 0;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 48px 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      color: #475569;
      font-weight: 600;
    }

    /* ─── Table Card & Responsive Table ─── */
    .table-card {
      flex-shrink: 0;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
    }

    .table-content-stage {
      position: relative;
      min-height: 420px;
      transition: opacity 150ms ease;
    }

    .table-content-stage.table-refreshing {
      opacity: 0.62;
    }

    .table-update-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 6;
      height: 3px;
    }

    .table-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px 14px;
      padding: 8px 16px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .toolbar-left {
      flex: 0 0 auto;
    }

    .toolbar-select-wrap {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .clear-sel-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid #fecaca;
      background: #fef2f2;
      color: #b91c1c;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
      &:hover { background: #fee2e2; border-color: #f87171; }
    }

    .toolbar-search {
      flex: 1 1 280px;
      max-width: 480px;
      min-width: 220px;
    }

    .grid-search-field {
      width: 100% !important;
      min-width: 0 !important;
    }

    :host ::ng-deep .grid-search-field .mat-mdc-text-field-wrapper {
      background: #ffffff;
      border-radius: 8px;
      padding: 0 10px !important;
    }

    :host ::ng-deep .grid-search-field .mat-mdc-form-field-infix {
      min-height: 38px !important;
      padding-top: 7px !important;
      padding-bottom: 7px !important;
      font-size: 13px;
    }

    .toolbar-search-ic {
      font-size: 18px !important;
      width: 18px !important;
      height: 18px !important;
      color: #64748b;
      margin-right: 4px;
    }

    .toolbar-right {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .selected-total-chip {
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
    }

    .selected-total-chip.due {
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }

    .selected-total-chip.paid {
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
    }

    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .erp-table {
      width: 100%;
      border-collapse: collapse;
    }

    .erp-table th {
      position: sticky;
      top: 0;
      z-index: 2;
      background: #f1f5f9;
      color: #334155;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.025em;
      padding: 9px 10px;
      text-align: left;
      border-bottom: 1px solid #cbd5e1;
      white-space: nowrap;
    }

    .erp-table th.sortable-th {
      cursor: pointer;
      user-select: none;
      transition: background 0.15s, color 0.15s;
    }

    .erp-table th.sortable-th:hover {
      background: #e2e8f0;
      color: #1d4ed8;
    }

    .th-flex {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .th-flex.right {
      justify-content: flex-end;
      width: 100%;
    }

    .sort-ic {
      font-size: 15px !important;
      width: 15px !important;
      height: 15px !important;
      color: #64748b;
      transition: color 0.15s;
    }

    .erp-table th.sortable-th:hover .sort-ic {
      color: #1d4ed8;
    }

    .table-paginator {
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }

    .table-paginator.top-paginator {
      border-top: none;
      border-bottom: 1px solid #e2e8f0;
      background: #ffffff;
    }

    .erp-table td {
      padding: 8px 10px;
      border-bottom: 1px solid #f1f5f9;
      font-size: 12.5px;
      color: #1e293b;
      vertical-align: middle;
      white-space: nowrap;
    }

    .erp-table tbody tr {
      transition: background 0.15s;
    }

    .erp-table tbody tr:hover {
      background: #f8fafc;
    }

    .erp-table tbody tr.row-selected {
      background: #eff6ff;
    }

    .erp-table tbody tr.search-match-row {
      background: #fef9c3 !important;
      box-shadow: inset 4px 0 0 #eab308;
    }

    .erp-table tbody tr.search-match-row:hover {
      background: #fef08a !important;
    }

    :host ::ng-deep mark.search-hit-yellow {
      background: #fde047;
      color: #0f172a;
      padding: 0 3px;
      border-radius: 3px;
      font-weight: 800;
    }

    .num-col {
      text-align: right !important;
      font-variant-numeric: tabular-nums;
    }

    .st-name {
      font-weight: 700;
      color: #0f172a;
    }

    .st-meta {
      font-size: 11px;
      color: #64748b;
      white-space: normal;
      max-width: 220px;
      line-height: 1.3;
    }

    .st-phone {
      font-size: 10.5px;
      font-weight: 600;
      color: #0f766e;
      margin-top: 2px;
      line-height: 1.2;
    }

    .bulk-sib-disc-pill {
      display: inline-block;
      margin-left: 5px;
      padding: 1px 6px;
      border-radius: 4px;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      font-size: 10px;
      font-weight: 700;
      vertical-align: middle;
    }

    .bulk-suspended-pill {
      display: inline-block;
      margin-left: 5px;
      padding: 1px 6px;
      border-radius: 4px;
      background: #fff1f2;
      color: #be123c;
      border: 1px solid #fda4af;
      font-size: 10px;
      font-weight: 700;
      vertical-align: middle;
    }

    .susp-chk-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: #9f1239;
      font-weight: 700;
    }

    .susp-chk-ic {
      font-size: 16px;
      width: 16px;
      height: 16px;
      color: #e11d48;
    }

    .susp-count-pill {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      background: #fff1f2;
      border: 1px solid #fda4af;
      color: #be123c;
      font-size: 10.5px;
      font-weight: 800;
    }

    .bulk-sibling-family-badge {
      display: inline-block;
      margin-top: 4px;
      padding: 3px 8px;
      border-radius: 5px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 1px solid #93c5fd;
      color: #1e3a8a;
      font-size: 10.5px;
      line-height: 1.35;
      max-width: 300px;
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

    .period-text {
      display: block;
      font-weight: 600;
      color: #1e293b;
      white-space: normal;
      max-width: 210px;
      line-height: 1.3;
    }

    .rcp-no {
      font-weight: 700;
      color: #1d4ed8;
      font-family: monospace;
      font-size: 12.5px;
    }

    .cls-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      background: #eff6ff;
      color: #1e40af;
      font-weight: 700;
      font-size: 11.5px;
    }

    .batch-sub {
      font-size: 11px;
      color: #6d28d9;
      font-weight: 600;
      margin-top: 2px;
      white-space: normal;
      max-width: 190px;
      line-height: 1.25;
    }

    .period-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      max-width: 260px;
      white-space: normal;
    }

    .p-tag {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #334155;
      font-size: 11px;
      font-weight: 600;
    }

    .p-tag.arrear {
      background: #fff7ed;
      color: #c2410c;
      border: 1px solid #fed7aa;
    }

    .paid-col { color: #047857; font-weight: 600; }
    .due-col { color: #b91c1c; }
    .adv-col { color: #6d28d9; font-weight: 600; }

    /* ─── Red Pulse Blinking Priority Indicator (Highest Dues) ─── */
    @keyframes redBlinkPulse {
      0% {
        background: #fee2e2;
        border-color: #ef4444;
        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.5);
      }
      50% {
        background: #fecaca;
        border-color: #dc2626;
        box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.18);
      }
      100% {
        background: #fee2e2;
        border-color: #ef4444;
        box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.5);
      }
    }

    .priority-due-box {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 6px;
      border: 1px solid #ef4444;
      color: #991b1b;
      font-weight: 700;
      white-space: nowrap;
    }

    .priority-due-box.blink-pulse {
      animation: redBlinkPulse 1.6s infinite ease-in-out;
    }

    .priority-due-box .pulse-dot {
      font-size: 8px;
      line-height: 1;
    }

    .priority-due-box .high-tag {
      font-size: 9px;
      font-weight: 800;
      padding: 1px 4px;
      border-radius: 4px;
      background: #dc2626;
      color: #ffffff;
      letter-spacing: 0.04em;
      line-height: 1.2;
    }

    .standard-due {
      font-weight: 700;
      color: #b91c1c;
    }

    /* ─── Smart Row Actions: Quick Voice & 3-Dots Action Menu ─── */
    .row-actions-group {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      white-space: nowrap;
    }

    .mini-voice-btn {
      width: 28px;
      height: 28px;
      min-width: 28px;
      min-height: 28px;
      padding: 0;
      box-sizing: border-box;
      border: 1px solid #ddd6fe;
      border-radius: 50%;
      background: #f5f3ff;
      color: #7c3aed;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 1px 3px rgba(124, 58, 237, 0.15);
      transition: all 0.18s ease;

      mat-icon {
        font-size: 15px;
        width: 15px;
        height: 15px;
        line-height: 15px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      &:hover {
        background: #ede9fe;
        border-color: #c4b5fd;
        transform: scale(1.06);
      }
    }

    .more-action-btn {
      width: 28px;
      height: 28px;
      min-width: 28px;
      min-height: 28px;
      padding: 0;
      box-sizing: border-box;
      border: 1px solid #cbd5e1;
      border-radius: 50%;
      background: #f8fafc;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
      transition: all 0.18s ease;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        line-height: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      &:hover {
        background: #eff6ff;
        border-color: #93c5fd;
        color: #1e40af;
        transform: scale(1.06);
      }
    }

    /* ─── Instant Quick Collect Row Button ─── */
    .row-collect-btn {
      --mat-button-filled-container-color: #059669 !important;
      --mat-button-filled-label-text-color: #ffffff !important;
      background: linear-gradient(135deg, #059669 0%, #047857 100%) !important;
      color: #ffffff !important;
      height: 28px !important;
      line-height: 28px !important;
      padding: 0 10px !important;
      font-size: 11.5px !important;
      font-weight: 700 !important;
      border-radius: 6px !important;
      display: inline-flex !important;
      align-items: center !important;
      gap: 3px !important;
      box-shadow: 0 1px 3px rgba(5, 150, 105, 0.25) !important;
      border: none !important;
      cursor: pointer !important;
    }

    .row-collect-btn:hover {
      background: linear-gradient(135deg, #047857 0%, #065f46 100%) !important;
    }

    .row-collect-btn mat-icon {
      font-size: 15px !important;
      width: 15px !important;
      height: 15px !important;
    }

    .adv-pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      background: #f5f3ff;
      color: #6d28d9;
      border: 1px solid #ddd6fe;
      font-size: 11px;
      font-weight: 700;
    }

    .mode-chip {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #0f172a;
      font-size: 11.5px;
      font-weight: 700;
    }

    .status-pill {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .status-pill.paid { background: #ecfdf5; color: #047857; }
    .status-pill.partial { background: #fffbeb; color: #b45309; }
    .status-pill.unpaid { background: #fef2f2; color: #b91c1c; }

    .empty-state {
      padding: 40px 20px;
      text-align: center;
      color: #64748b;
    }

    .empty-state mat-icon {
      font-size: 40px;
      width: 40px;
      height: 40px;
      color: #94a3b8;
      margin-bottom: 8px;
    }

    .empty-state h4 {
      margin: 0 0 4px;
      font-size: 15px;
      color: #1e293b;
    }

    .empty-state p {
      margin: 0;
      font-size: 13px;
    }

    /* ─── Sticky Footer ─── */
    .dialog-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 14px 24px;
      background: #ffffff;
      border-top: 1px solid #e2e8f0;
      flex-shrink: 0;
    }

    .footer-info {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #475569;
    }

    .footer-info mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #2563eb;
    }

    .footer-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .close-pill-btn {
      --mdc-outlined-button-container-shape: 9999px;
      --mat-button-outlined-container-shape: 9999px;
      border-radius: 9999px !important;
      height: 40px !important;
      padding: 0 22px !important;
      font-weight: 600 !important;
      border-color: #cbd5e1 !important;
      color: #334155 !important;
      background: #ffffff !important;
    }

    .print-cta-btn {
      --mat-button-filled-container-color: #2563eb !important;
      --mat-button-filled-label-text-color: #ffffff !important;
      --mdc-filled-button-container-shape: 9999px;
      --mat-button-filled-container-shape: 9999px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%) !important;
      color: #ffffff !important;
      font-weight: 700 !important;
      padding: 0 22px !important;
      height: 40px !important;
      border-radius: 9999px !important;
      box-shadow: 0 4px 10px -2px rgba(37, 99, 235, 0.35) !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
    }

    :host ::ng-deep .print-cta-btn .mdc-button__label,
    .print-cta-inner {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 8px !important;
      line-height: 1 !important;
    }

    .print-cta-inner mat-icon {
      font-size: 18px !important;
      width: 18px !important;
      height: 18px !important;
      line-height: 18px !important;
      margin: 0 !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
    }

    :host ::ng-deep .btn-print-spinner circle {
      stroke: #ffffff !important;
    }

    /* ─── 100% Pure Responsive Breakpoints (Mobile < 640px, Tablet 640px - 1024px) ─── */
    @media (max-width: 1024px) {
      .top-mode-bar {
        grid-template-columns: minmax(0, 1fr);
      }
      .kpi-strip {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 640px) {
      .bulk-dialog-shell {
        height: 100dvh !important;
        max-height: 100dvh !important;
        border-radius: 0 !important;
      }
      .dialog-header {
        padding: 10px 14px;
        gap: 10px;
      }
      .header-icon-box {
        width: 36px;
        height: 36px;
        border-radius: 8px;
      }
      .header-icon-box mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      .header-titles h2 {
        font-size: 14px;
      }
      .header-titles .subtitle {
        font-size: 11px;
      }
      .close-btn {
        width: 32px;
        height: 32px;
      }
      .dialog-body {
        padding: 10px 12px;
        gap: 10px;
      }
      .top-mode-bar {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 8px 10px;
      }
      .pill-tabs, .cycle-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .pill-tab, .cycle-pill {
        flex: 1 1 auto;
        justify-content: center;
        padding: 6px 8px;
        font-size: 11px;
        box-sizing: border-box;
      }
      .filter-deck {
        padding: 10px 12px;
        gap: 8px;
      }
      .division-bar {
        padding-bottom: 8px;
        gap: 8px;
        flex-direction: column;
        align-items: stretch;
      }
      .div-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        width: 100%;
      }
      .div-pill {
        flex: 1 1 auto;
        justify-content: center;
        padding: 5px 8px;
        font-size: 11px;
        box-sizing: border-box;
      }
      .controls-grid {
        display: flex;
        flex-direction: column;
        gap: 8px;
        align-items: stretch;
      }
      .dense-field {
        flex: 0 0 auto !important;
        width: 100% !important;
        min-width: 100% !important;
        height: auto !important;
        margin-bottom: 0 !important;
      }
      .kpi-strip {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .kpi-strip .kpi-box:last-child {
        grid-column: span 2;
      }
      .kpi-box {
        padding: 8px 10px;
      }
      .kpi-val {
        font-size: 15px;
      }
      .table-toolbar {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
        padding: 8px 12px;
      }
      .toolbar-search {
        flex: 1 1 auto;
        width: 100%;
        max-width: 100%;
        min-width: 100%;
      }
      .toolbar-right {
        width: 100%;
        display: flex;
        justify-content: flex-end;
      }
      .dialog-footer {
        flex-direction: column;
        align-items: stretch;
        padding: 10px 14px;
        gap: 8px;
      }
      .footer-info {
        font-size: 11.5px;
      }
      .footer-actions {
        width: 100%;
        flex-direction: column;
        gap: 8px;
      }
      .footer-actions button {
        width: 100%;
      }
    }
  `]
})
export class BulkFeePrintDialogComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private feesService = inject(FeesService);
  private schoolService = inject(SchoolService);
  private batchesService = inject(BatchesService);
  public authService = inject(AuthService);
  public settingsService = inject(QuickSettingsService);
  private confirmDialog = inject(ConfirmDialogService);
  private dialog = inject(MatDialog);
  private cdr = inject(ChangeDetectorRef);
  private destroy$ = new Subject<void>();

  filterForm!: FormGroup;
  classes: SchoolClassDto[] = [];
  allBatches: BatchDto[] = [];
  availableSections: SchoolSectionDto[] = [];

  @ViewChild('dialogBodyEl') dialogBodyEl?: ElementRef<HTMLDivElement>;
  @ViewChild('gridSearchInput') gridSearchInput?: ElementRef<HTMLInputElement>;
  isLoading = true;
  isUpdating = false;
  private bulkDataSub?: Subscription;
  private restoreSearchFocusAfterLoad = false;
  isPreparingPrint = false;
  bulkData: BulkPrintDataResponse | null = null;

  // Server-Side Pagination & Sorting State
  pageIndex = 0;
  pageSize = 10;
  sortBy = '';
  sortDescending = false;

  selectedDueStudentIds = new Set<string>();
  selectedDueSlipsCache = new Map<string, BulkDueSlipItem>();
  excludedDueStudentIds = new Set<string>();
  selectAllDuePages = false;
  private selectAllDueWasScopedToSearch = false;
  private searchDueMaterializeEpoch = 0;

  selectedReceiptNumbers = new Set<string>();
  selectedReceiptsCache = new Map<string, BulkReceiptItem>();
  excludedReceiptNumbers = new Set<string>();
  selectAllReceiptPages = false;
  private selectAllReceiptWasScopedToSearch = false;
  private searchReceiptMaterializeEpoch = 0;
  private lastSearchedQuery = '';
  private selectionResetEpoch = 0;
  private lastLoadedScope: {
    classId: string;
    sectionId: string;
    batchId: string;
    searchTerm: string;
  } = { classId: '', sectionId: '', batchId: '', searchTerm: '' };

  monthsList = [
    { value: 4, label: 'April (अप्रैल)' },
    { value: 5, label: 'May (मई)' },
    { value: 6, label: 'June (जून)' },
    { value: 7, label: 'July (जुलाई)' },
    { value: 8, label: 'August (अगस्त)' },
    { value: 9, label: 'September (सितंबर)' },
    { value: 10, label: 'October (अक्टूबर)' },
    { value: 11, label: 'November (नवंबर)' },
    { value: 12, label: 'December (दिसंबर)' },
    { value: 1, label: 'January (जनवरी)' },
    { value: 2, label: 'February (फरवरी)' },
    { value: 3, label: 'March (मार्च)' }
  ];

  availableYears: number[] = [];
  payeeUpiId = 'imserp.fees@sbi';
  payeeMerchantName = '';
  demandBillWhatsAppEnabled = false;
  isSendingWhatsApp = false;

  constructor(
    public dialogRef: MatDialogRef<BulkFeePrintDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: BulkFeePrintDialogData
  ) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    // Dynamically resolve active session from QuickSettingsService or active date
    const sessionMatch = this.settingsService.academicSession()?.match(/^(\d{4})/);
    const sessionStartYear = sessionMatch ? parseInt(sessionMatch[1], 10) : (curMonth >= 4 ? curYear : curYear - 1);
    const initialCalendarYear = curYear;
    this.availableYears = [sessionStartYear + 1, sessionStartYear, sessionStartYear - 1];

    const defaultQuarter = curMonth >= 4 && curMonth <= 6 ? 1
      : curMonth >= 7 && curMonth <= 9 ? 2
        : curMonth >= 10 && curMonth <= 12 ? 3 : 4;
    const defaultHalfYear = curMonth >= 4 && curMonth <= 9 ? 1 : 2;

    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const fallbackDivision = (hasSchool && hasCoaching) ? 'all' : (hasCoaching && !hasSchool ? 'coaching' : 'school');

    this.filterForm = this.fb.group({
      docType: new FormControl<'dues' | 'receipts' | 'register'>('dues'),
      cycleType: new FormControl<'Monthly' | 'Quarterly' | 'HalfYearly' | 'Yearly'>('Monthly'),
      month: new FormControl<number>(curMonth),
      year: new FormControl<number>(initialCalendarYear),
      quarter: new FormControl<number>(defaultQuarter),
      halfYear: new FormControl<number>(defaultHalfYear),
      division: new FormControl<string>(data?.initialDivision || fallbackDivision),
      classId: new FormControl<string>(data?.initialClassId || ''),
      sectionId: new FormControl<string>(''),
      batchId: new FormControl<string>(''),
      includeArrears: new FormControl<boolean>(true),
      showFeeHeadsDetail: new FormControl<boolean>(true),
      includeSuspended: new FormControl<boolean>(false),
      groupClassWise: new FormControl<boolean>(true),
      groupSiblingsFirst: new FormControl<boolean>(true),
      showRegTotalBilled: new FormControl<boolean>(false),
      showRegAdvAdj: new FormControl<boolean>(false),
      showRegTotalPaid: new FormControl<boolean>(false),
      includeRegPaidStudents: new FormControl<boolean>(false),
      printLayout: new FormControl<'three_per_page' | 'four_per_page' | 'eight_per_page' | 'ten_per_page' | 'twelve_per_page' | 'summary_ten_per_page' | 'summary_twelve_per_page' | 'two_per_page' | 'counterfoil'>('four_per_page'),
      searchTerm: new FormControl<string>('')
    });
  }

  ngOnInit(): void {
    if (this.data?.classes?.length) {
      this.classes = this.data.classes;
    } else {
      this.schoolService.getClasses().subscribe({
        next: (cls: SchoolClassDto[]) => {
          this.classes = cls;
          this.syncSections();
          this.cdr.markForCheck();
        }
      });
    }

    if (this.data?.batches?.length) {
      this.allBatches = this.data.batches;
    } else {
      this.batchesService.getBatches().subscribe({
        next: (b: BatchDto[]) => {
          this.allBatches = b;
          this.cdr.markForCheck();
        }
      });
    }

    this.feesService.getUpiPaymentSettings().subscribe({
      next: (settings: UpiPaymentSettings) => {
        this.payeeUpiId = settings.effectiveUpiId || settings.upiId || 'imserp.fees@sbi';
        this.payeeMerchantName = settings.effectiveMerchantName || settings.upiMerchantName || this.authService.getInstituteName();
      },
      error: () => {
        this.payeeMerchantName = this.authService.getInstituteName();
      }
    });

    this.feesService.getDemandBillWhatsAppStatus().subscribe({
      next: (st) => {
        this.demandBillWhatsAppEnabled = st?.enabled === true;
      },
      error: () => {
        this.demandBillWhatsAppEnabled = false;
      }
    });

    // Server-side debounced search (preserves header & item selections when typing or clearing search)
    this.filterForm.get('searchTerm')?.valueChanges
      .pipe(
        debounceTime(260),
        distinctUntilChanged(),
        takeUntil(this.destroy$)
      )
      .subscribe((val) => {
        const nextQuery = String(val || '').trim();
        if (nextQuery === this.lastSearchedQuery) return;
        this.lastSearchedQuery = nextQuery;
        this.preserveSelectionOnSearchChange();
        this.pageIndex = 0;
        this.loadBulkData();
      });

    this.syncSections();
    this.loadBulkData();
  }

  ngOnDestroy(): void {
    const frame = document.getElementById('imserp-bulk-print-frame');
    if (frame) {
      try { frame.remove(); } catch (_) { }
    }
    this.bulkDataSub?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  getInvoicePeriodLabel(inv: BulkDueSlipInvoiceItem): string {
    const period = (inv?.period || '').trim();
    const title = (inv?.title || '').trim();

    // 1. If period already contains Quarterly, Half-Yearly, Yearly, Annual, or a range (–), use period
    if (period && (/(Quarterly|Half-Yearly|Yearly|Annual)/i.test(period) || period.includes('–') || period.includes(' - '))) {
      return period;
    }

    // 2. If title contains Quarterly, Half-Yearly, Yearly, Annual, or a range (–), use title
    if (title && (/(Quarterly|Half-Yearly|Yearly|Annual)/i.test(title) || title.includes('–') || title.includes(' - '))) {
      return title;
    }

    // 3. For monthly invoices: e.g. "October 2026 Fee (Monthly)" -> "October 2026"
    if (title && /\(Monthly\)/i.test(title)) {
      return title.replace(/\s*Fee\s*\(Monthly\)\s*$/i, '').replace(/\s*\(Monthly\)\s*$/i, '').trim();
    }

    return period || title || '';
  }

  get docType(): 'dues' | 'receipts' | 'register' {
    return this.filterForm.get('docType')?.value || 'dues';
  }

  get dueSlipsTotalCount(): number {
    return this.bulkData?.pagination?.dueSlipsTotalCount ?? (this.bulkData?.dueSlips?.length || 0);
  }

  get receiptsTotalCount(): number {
    return this.bulkData?.pagination?.receiptsTotalCount ?? (this.bulkData?.receipts?.length || 0);
  }

  get registerTotalCount(): number {
    return this.bulkData?.pagination?.registerTotalCount ?? (this.bulkData?.registerRows?.length || 0);
  }

  get cycleType(): 'Monthly' | 'Quarterly' | 'HalfYearly' | 'Yearly' {
    return this.filterForm.get('cycleType')?.value || 'Monthly';
  }

  get division(): string {
    return this.filterForm.get('division')?.value || 'all';
  }

  get selectedClassId(): string {
    return this.filterForm.get('classId')?.value || '';
  }

  get cascadedBatches(): BatchDto[] {
    if (!this.selectedClassId) return this.allBatches;
    return this.allBatches.filter(b => b.classId === this.selectedClassId);
  }

  setControl(name: string, val: any): void {
    this.filterForm.get(name)?.setValue(val);
    this.cdr.markForCheck();
  }

  private clearAllSelections(): void {
    this.selectionResetEpoch++;
    this.selectAllDuePages = false;
    this.selectAllDueWasScopedToSearch = false;
    this.searchDueMaterializeEpoch++;
    this.excludedDueStudentIds.clear();
    this.selectedDueStudentIds.clear();
    this.selectedDueSlipsCache.clear();

    this.selectAllReceiptPages = false;
    this.selectAllReceiptWasScopedToSearch = false;
    this.searchReceiptMaterializeEpoch++;
    this.excludedReceiptNumbers.clear();
    this.selectedReceiptNumbers.clear();
    this.selectedReceiptsCache.clear();
  }

  private preserveSelectionOnSearchChange(): void {
    if (this.selectAllDueWasScopedToSearch) {
      // Keep materialized/cached rows selected without expanding search-scoped Select-All to unfiltered rows
      this.selectAllDuePages = false;
      this.selectAllDueWasScopedToSearch = false;
    }
    if (this.selectAllReceiptWasScopedToSearch) {
      this.selectAllReceiptPages = false;
      this.selectAllReceiptWasScopedToSearch = false;
    }
  }

  onDocTypeChange(type: 'dues' | 'receipts' | 'register'): void {
    if (this.docType === type) return;
    this.filterForm.get('docType')?.setValue(type, { emitEvent: false });
    this.pageIndex = 0;
    this.sortBy = '';
    this.sortDescending = false;
    this.loadBulkData();
  }

  clearAllFromToolbar(): void {
    this.clearAllSelections();
    this.cdr.markForCheck();
  }

  private preserveSelectionOnScopeSwitch(prevScope?: {
    classId?: string | null;
    sectionId?: string | null;
    batchId?: string | null;
    searchTerm?: string | null;
  }): void {
    if (this.selectAllDuePages) {
      // Snapshot current page + materialize all pages of previous scope before switching class/section/batch
      const excludedSnapshot = new Set(this.excludedDueStudentIds);
      for (const s of this.filteredDueSlips) {
        if (!excludedSnapshot.has(s.studentId)) {
          this.selectedDueStudentIds.add(s.studentId);
          this.selectedDueSlipsCache.set(s.studentId, s);
        }
      }
      if (this.dueSlipsTotalCount > this.filteredDueSlips.length && prevScope) {
        this.materializeDueSearchSelection(
          (prevScope.searchTerm || '').trim(),
          prevScope.classId,
          prevScope.sectionId,
          prevScope.batchId,
          true,
          true,
          excludedSnapshot
        );
      }
      this.selectAllDuePages = false;
      this.selectAllDueWasScopedToSearch = false;
      this.excludedDueStudentIds.clear();
    }

    if (this.selectAllReceiptPages) {
      const excludedReceiptSnapshot = new Set(this.excludedReceiptNumbers);
      for (const r of this.filteredReceipts) {
        if (!excludedReceiptSnapshot.has(r.receiptNumber)) {
          this.selectedReceiptNumbers.add(r.receiptNumber);
          this.selectedReceiptsCache.set(r.receiptNumber, r);
        }
      }
      if (this.receiptsTotalCount > this.filteredReceipts.length && prevScope) {
        this.materializeReceiptSearchSelection(
          (prevScope.searchTerm || '').trim(),
          prevScope.classId,
          prevScope.sectionId,
          prevScope.batchId,
          true,
          true,
          excludedReceiptSnapshot
        );
      }
      this.selectAllReceiptPages = false;
      this.selectAllReceiptWasScopedToSearch = false;
      this.excludedReceiptNumbers.clear();
    }
  }

  onFilterChange(clearSelections: boolean = true): void {
    this.pageIndex = 0;
    if (clearSelections) {
      this.clearAllSelections();
    } else {
      this.preserveSelectionOnScopeSwitch({ ...this.lastLoadedScope });
    }
    this.loadBulkData();
  }

  clearSearch(): void {
    const hadSearch = !!(this.filterForm.get('searchTerm')?.value || '').trim();
    this.lastSearchedQuery = '';
    this.filterForm.get('searchTerm')?.setValue('', { emitEvent: false });
    this.preserveSelectionOnSearchChange();
    if (hadSearch) {
      this.pageIndex = 0;
      this.restoreSearchFocusAfterLoad = true;
      this.loadBulkData();
    } else {
      this.gridSearchInput?.nativeElement?.focus({ preventScroll: true });
    }
  }

  onSort(column: string): void {
    if (this.sortBy === column) {
      this.sortDescending = !this.sortDescending;
    } else {
      this.sortBy = column;
      this.sortDescending = false;
    }
    this.pageIndex = 0;
    this.loadBulkData();
  }

  getSortIcon(column: string): string {
    if (!this.sortBy) {
      if (column === 'totalBalanceDue' || column === 'remainingDue' || column === 'balanceDue') {
        return 'arrow_downward';
      }
      return 'unfold_more';
    }
    if (this.sortBy !== column) return 'unfold_more';
    return this.sortDescending ? 'arrow_downward' : 'arrow_upward';
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.loadBulkData();
  }

  onCycleChange(cycle: 'Monthly' | 'Quarterly' | 'HalfYearly' | 'Yearly'): void {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const sessionMatch = this.settingsService.academicSession()?.match(/^(\d{4})/);
    const sessionStartYear = sessionMatch ? parseInt(sessionMatch[1], 10) : (curMonth >= 4 ? curYear : curYear - 1);

    this.filterForm.patchValue({
      cycleType: cycle,
      year: cycle === 'Monthly' ? curYear : sessionStartYear
    });
    this.pageIndex = 0;
    this.clearAllSelections();
    this.loadBulkData();
  }

  onDivisionChange(div: string): void {
    this.filterForm.patchValue({
      division: div,
      sectionId: '',
      batchId: ''
    });
    this.pageIndex = 0;
    this.clearAllSelections();
    this.loadBulkData();
  }

  onClassChange(): void {
    // Snapshot the exact previously loaded scope (handles All Classes '' as well as specific classes) before resetting section/batch
    this.preserveSelectionOnScopeSwitch({ ...this.lastLoadedScope });
    this.filterForm.patchValue({
      sectionId: '',
      batchId: ''
    });
    this.syncSections();
    this.pageIndex = 0;
    this.loadBulkData();
  }

  private syncSections(): void {
    const cls = this.classes.find(c => c.id === this.selectedClassId);
    this.availableSections = cls?.sections || [];
  }

  loadBulkData(): void {
    const searchEl = this.gridSearchInput?.nativeElement;
    if (searchEl && document.activeElement === searchEl) {
      this.restoreSearchFocusAfterLoad = true;
    }
    const bodyEl = this.dialogBodyEl?.nativeElement;
    const savedScrollTop = bodyEl ? bodyEl.scrollTop : 0;

    if (this.bulkData) {
      this.isUpdating = true;
      this.isLoading = false;
    } else {
      this.isLoading = true;
      this.isUpdating = false;
    }

    this.bulkDataSub?.unsubscribe();
    const raw = this.filterForm.getRawValue();
    this.lastLoadedScope = {
      classId: raw.classId || '',
      sectionId: raw.sectionId || '',
      batchId: raw.batchId || '',
      searchTerm: (raw.searchTerm || '').trim()
    };
    const activeBranchId = this.authService.selectedBranchId() || undefined;

    this.bulkDataSub = this.feesService.getBulkPrintData({
      cycleType: raw.cycleType,
      year: raw.year,
      month: raw.month,
      quarter: raw.quarter,
      halfYear: raw.halfYear,
      division: raw.division,
      classId: raw.classId || null,
      sectionId: raw.sectionId || null,
      batchId: raw.batchId || null,
      branchId: activeBranchId || null,
      includeArrears: raw.includeArrears,
      includeSuspended: !!raw.includeSuspended,
      groupSiblingsFirst: !!raw.groupSiblingsFirst,
      includePaidInRegister: !!raw.includeRegPaidStudents,
      searchTerm: (raw.searchTerm || '').trim() || null,
      sortBy: this.sortBy || null,
      sortDescending: this.sortDescending,
      pageNumber: this.pageIndex + 1,
      pageSize: this.pageSize,
      skipGlobalLoader: true
    }).subscribe({
      next: (res) => {
        this.bulkData = res;
        // Preserve cross-page selections & apply Select-All state to newly loaded pages
        for (const s of res.dueSlips || []) {
          if (this.selectAllDuePages) {
            if (!this.excludedDueStudentIds.has(s.studentId)) {
              this.selectedDueStudentIds.add(s.studentId);
              this.selectedDueSlipsCache.set(s.studentId, s);
            } else {
              this.selectedDueStudentIds.delete(s.studentId);
              this.selectedDueSlipsCache.delete(s.studentId);
            }
          } else if (this.selectedDueStudentIds.has(s.studentId)) {
            this.selectedDueSlipsCache.set(s.studentId, s);
          }
        }
        for (const r of res.receipts || []) {
          if (this.selectAllReceiptPages) {
            if (!this.excludedReceiptNumbers.has(r.receiptNumber)) {
              this.selectedReceiptNumbers.add(r.receiptNumber);
              this.selectedReceiptsCache.set(r.receiptNumber, r);
            } else {
              this.selectedReceiptNumbers.delete(r.receiptNumber);
              this.selectedReceiptsCache.delete(r.receiptNumber);
            }
          } else if (this.selectedReceiptNumbers.has(r.receiptNumber)) {
            this.selectedReceiptsCache.set(r.receiptNumber, r);
          }
        }
        // Dynamic Available Years from Database (Zero Hardcoding)
        if (res.availableYears && res.availableYears.length > 0) {
          this.availableYears = res.availableYears;
          const currentYear = this.filterForm.get('year')?.value;
          if (currentYear && !this.availableYears.includes(currentYear)) {
            this.filterForm.patchValue({ year: this.availableYears[0] }, { emitEvent: false });
          }
        }
        const dueTotal = res.pagination?.dueSlipsTotalCount ?? (res.dueSlips || []).length;
        const rcpTotal = res.pagination?.receiptsTotalCount ?? (res.receipts || []).length;
        if (this.docType === 'dues' && dueTotal === 0 && rcpTotal > 0 && this.pageIndex === 0 && !(raw.searchTerm || '').trim() && this.selectedDueStudentIds.size === 0) {
          this.filterForm.get('docType')?.setValue('receipts', { emitEvent: false });
        }
        this.isLoading = false;
        this.isUpdating = false;
        this.cdr.markForCheck();
        requestAnimationFrame(() => {
          if (bodyEl && savedScrollTop > 0) {
            bodyEl.scrollTop = savedScrollTop;
          }
          if (this.restoreSearchFocusAfterLoad) {
            this.restoreSearchFocusAfterLoad = false;
            const el = this.gridSearchInput?.nativeElement;
            if (el && document.activeElement !== el) {
              el.focus({ preventScroll: true });
              const len = el.value.length;
              try { el.setSelectionRange(len, len); } catch (_) { }
            }
          }
        });
      },
      error: (err) => {
        this.isLoading = false;
        this.isUpdating = false;
        this.restoreSearchFocusAfterLoad = false;
        const msg = err?.status === 404
          ? 'New Bulk Print API endpoint (/api/fees/bulk-print-data) was not found on the running backend server. Please restart the Backend API (Visual Studio / dotnet run) once so the new C# code loads.'
          : (err?.error?.message || 'Unable to load bulk fee records. Please try again.');
        this.confirmDialog.alert('Error Loading Bulk Fee Data', msg, 'danger');
        this.cdr.markForCheck();
      }
    });
  }

  get filteredDueSlips(): BulkDueSlipItem[] {
    const list = [...(this.bulkData?.dueSlips || [])];
    if (this.filterForm.get('groupSiblingsFirst')?.value) {
      return list;
    }
    if (!this.sortBy) {
      return list.sort((a, b) => (b.totalBalanceDue || 0) - (a.totalBalanceDue || 0) || (b.totalInvoiced || 0) - (a.totalInvoiced || 0));
    }
    return list;
  }

  get filteredReceipts(): BulkReceiptItem[] {
    const list = [...(this.bulkData?.receipts || [])];
    if (!this.sortBy) {
      return list.sort((a, b) => (b.remainingDue || 0) - (a.remainingDue || 0) || (b.amountPaid || 0) - (a.amountPaid || 0));
    }
    return list;
  }

  get filteredRegisterRows(): BulkRegisterRow[] {
    const includePaid = !!this.filterForm.get('includeRegPaidStudents')?.value;
    const list = (this.bulkData?.registerRows || []).filter(r => includePaid || (r.balanceDue || 0) > 0);
    if (this.filterForm.get('groupSiblingsFirst')?.value) {
      return list;
    }
    if (!this.sortBy) {
      return list.sort((a, b) => (b.balanceDue || 0) - (a.balanceDue || 0) || (b.totalInvoiced || 0) - (a.totalInvoiced || 0));
    }
    return list;
  }

  isSearchDirectMatch(studentName?: string): boolean {
    const q = (this.filterForm?.get('searchTerm')?.value || '').trim().toLowerCase();
    if (!q || !studentName) return false;
    return studentName.toLowerCase().includes(q);
  }

  private escapeHtmlText(val: string): string {
    return String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  highlightSearchHtml(studentName?: string): string {
    const raw = studentName || '';
    const q = (this.filterForm?.get('searchTerm')?.value || '').trim();
    if (!q) return this.escapeHtmlText(raw);
    const lowerRaw = raw.toLowerCase();
    const lowerQ = q.toLowerCase();
    const idx = lowerRaw.indexOf(lowerQ);
    if (idx < 0) return this.escapeHtmlText(raw);
    const before = this.escapeHtmlText(raw.slice(0, idx));
    const match = this.escapeHtmlText(raw.slice(idx, idx + q.length));
    const after = this.escapeHtmlText(raw.slice(idx + q.length));
    return `${before}<mark class="search-hit-yellow">${match}</mark>${after}`;
  }

  getEffectiveSelectedDueCount(): number {
    if (this.selectAllDuePages) {
      if (this.selectAllDueWasScopedToSearch) {
        return Math.max(this.selectedDueStudentIds.size, Math.max(0, this.dueSlipsTotalCount - this.excludedDueStudentIds.size));
      }
      return Math.max(0, this.dueSlipsTotalCount - this.excludedDueStudentIds.size);
    }
    return this.selectedDueStudentIds.size;
  }

  getEffectiveSelectedReceiptCount(): number {
    if (this.selectAllReceiptPages) {
      if (this.selectAllReceiptWasScopedToSearch) {
        return Math.max(this.selectedReceiptNumbers.size, Math.max(0, this.receiptsTotalCount - this.excludedReceiptNumbers.size));
      }
      return Math.max(0, this.receiptsTotalCount - this.excludedReceiptNumbers.size);
    }
    return this.selectedReceiptNumbers.size;
  }

  // Selection Helpers (Preserved across pages, searches & clear search)
  isAllDueSlipsSelected(): boolean {
    const rows = this.filteredDueSlips;
    if (rows.length === 0) return false;
    if (this.selectAllDuePages && this.excludedDueStudentIds.size === 0) return true;
    return rows.every(r => this.selectedDueStudentIds.has(r.studentId));
  }

  isSomeDueSlipsSelected(): boolean {
    const rows = this.filteredDueSlips;
    if (rows.length === 0) {
      return !this.selectAllDuePages && this.selectedDueStudentIds.size > 0;
    }
    if (this.selectAllDuePages) return this.excludedDueStudentIds.size > 0;
    const count = rows.filter(r => this.selectedDueStudentIds.has(r.studentId)).length;
    return (count > 0 && count < rows.length) || (count === 0 && this.selectedDueStudentIds.size > 0);
  }

  toggleAllDueSlips(checked: boolean): void {
    const activeSearch = (this.filterForm.get('searchTerm')?.value || '').trim();
    const hasSearch = !!activeSearch;
    const raw = this.filterForm.getRawValue();
    const hasOtherClassSelections = Array.from(this.selectedDueSlipsCache.values()).some(
      s => !this.filteredDueSlips.some(cur => cur.studentId === s.studentId)
    );

    if (checked) {
      for (const r of this.filteredDueSlips) {
        this.selectedDueStudentIds.add(r.studentId);
        this.excludedDueStudentIds.delete(r.studentId);
        this.selectedDueSlipsCache.set(r.studentId, r);
      }
      if (hasSearch || hasOtherClassSelections || this.selectedClassId) {
        // Materialize all pages of the active class/search into cache so switching classes keeps exact items intact
        if (this.dueSlipsTotalCount > this.filteredDueSlips.length) {
          this.selectAllDuePages = true;
          this.selectAllDueWasScopedToSearch = true;
          this.materializeDueSearchSelection(activeSearch, raw.classId, raw.sectionId, raw.batchId, true);
        } else {
          this.selectAllDuePages = false;
          this.selectAllDueWasScopedToSearch = false;
        }
      } else {
        this.selectAllDuePages = true;
        this.selectAllDueWasScopedToSearch = false;
        this.excludedDueStudentIds.clear();
      }
    } else {
      if (hasSearch || hasOtherClassSelections || this.selectedClassId) {
        // Uncheck only the students in the current view/class without wiping other classes
        for (const r of this.filteredDueSlips) {
          this.selectedDueStudentIds.delete(r.studentId);
          this.selectedDueSlipsCache.delete(r.studentId);
          if (this.selectAllDuePages && !this.selectAllDueWasScopedToSearch) {
            this.excludedDueStudentIds.add(r.studentId);
          }
        }
        if (this.selectAllDueWasScopedToSearch) {
          this.selectAllDuePages = false;
          this.selectAllDueWasScopedToSearch = false;
          this.searchDueMaterializeEpoch++;
          this.excludedDueStudentIds.clear();
        }
      } else {
        this.selectAllDuePages = false;
        this.selectAllDueWasScopedToSearch = false;
        this.searchDueMaterializeEpoch++;
        this.excludedDueStudentIds.clear();
        this.selectedDueStudentIds.clear();
        this.selectedDueSlipsCache.clear();
      }
    }
  }

  private materializeDueSearchSelection(
    searchTerm: string,
    overrideClassId?: string | null,
    overrideSectionId?: string | null,
    overrideBatchId?: string | null,
    preserveExistingExcluded: boolean = false,
    isScopeSwitchSnapshot: boolean = false,
    snapshotExcludedIds?: Set<string>
  ): void {
    const epoch = ++this.searchDueMaterializeEpoch;
    const resetEpoch = this.selectionResetEpoch;
    const raw = this.filterForm.getRawValue();
    const activeBranchId = this.authService.selectedBranchId() || undefined;
    const targetClassId = overrideClassId !== undefined ? (overrideClassId || null) : (raw.classId || null);
    const targetSectionId = overrideSectionId !== undefined ? (overrideSectionId || null) : (raw.sectionId || null);
    const targetBatchId = overrideBatchId !== undefined ? (overrideBatchId || null) : (raw.batchId || null);

    this.feesService.getBulkPrintData({
      cycleType: raw.cycleType,
      year: raw.year,
      month: raw.month,
      quarter: raw.quarter,
      halfYear: raw.halfYear,
      division: raw.division,
      classId: targetClassId,
      sectionId: targetSectionId,
      batchId: targetBatchId,
      branchId: activeBranchId || null,
      includeArrears: raw.includeArrears,
      includeSuspended: !!raw.includeSuspended,
      groupSiblingsFirst: !!raw.groupSiblingsFirst,
      searchTerm: searchTerm || null,
      sortBy: this.sortBy || null,
      sortDescending: this.sortDescending,
      fetchAll: true,
      skipGlobalLoader: true
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (resetEpoch !== this.selectionResetEpoch) return;
        if (!isScopeSwitchSnapshot && epoch !== this.searchDueMaterializeEpoch) return;
        const excludedCheck = snapshotExcludedIds || this.excludedDueStudentIds;
        for (const s of res.dueSlips || []) {
          if (!excludedCheck.has(s.studentId)) {
            this.selectedDueStudentIds.add(s.studentId);
            this.selectedDueSlipsCache.set(s.studentId, s);
          }
        }
        if (!isScopeSwitchSnapshot) {
          this.selectAllDuePages = false;
          this.selectAllDueWasScopedToSearch = false;
          if (!preserveExistingExcluded) {
            this.excludedDueStudentIds.clear();
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {
        if (resetEpoch !== this.selectionResetEpoch) return;
        if (!isScopeSwitchSnapshot && epoch === this.searchDueMaterializeEpoch) {
          this.selectAllDuePages = false;
          this.selectAllDueWasScopedToSearch = false;
        }
        this.cdr.markForCheck();
      }
    });
  }

  toggleDueSlipRow(studentId: string, checked?: boolean): void {
    const isChecked = checked !== undefined ? checked : !this.selectedDueStudentIds.has(studentId);
    const targetSlip = this.filteredDueSlips.find(s => s.studentId === studentId);
    if (isChecked) {
      this.selectedDueStudentIds.add(studentId);
      this.excludedDueStudentIds.delete(studentId);
      if (targetSlip) this.selectedDueSlipsCache.set(studentId, targetSlip);
    } else {
      this.selectedDueStudentIds.delete(studentId);
      if (this.selectAllDuePages) this.excludedDueStudentIds.add(studentId);
      this.selectedDueSlipsCache.delete(studentId);
    }

    // When Group Siblings Together is active, auto-select/unselect matching siblings on the page
    if (this.filterForm.get('groupSiblingsFirst')?.value && targetSlip?.siblingsInfo?.length) {
      for (const sib of targetSlip.siblingsInfo) {
        const matchOnPage = this.filteredDueSlips.find(s => s.studentId === sib.studentId);
        if (matchOnPage) {
          if (isChecked) {
            this.selectedDueStudentIds.add(sib.studentId);
            this.excludedDueStudentIds.delete(sib.studentId);
            this.selectedDueSlipsCache.set(sib.studentId, matchOnPage);
          } else {
            this.selectedDueStudentIds.delete(sib.studentId);
            if (this.selectAllDuePages) this.excludedDueStudentIds.add(sib.studentId);
            this.selectedDueSlipsCache.delete(sib.studentId);
          }
        }
      }
    }
  }

  openCombinedFamilyDemandBill(slip: BulkDueSlipItem): void {
    if (!slip) return;
    const dialogRef = this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: slip.studentId,
        studentName: slip.studentName,
        rollNumber: slip.rollNumber,
        batchName: slip.batchName,
        className: slip.className,
        sectionName: slip.sectionName,
        parentWhatsAppPhone: slip.parentPhone,
        instituteName: this.authService.getInstituteName(),
        branchName: slip.branchName || this.authService.getCurrentBranchName(),
        initialCombinedFamilyMode: true
      }
    });

    dialogRef.afterClosed().subscribe((action) => {
      if (action === 'COLLECT_NOW') {
        this.openQuickCollect(slip);
      }
    });
  }

  private renderSiblingFamilyNoteHtml(slip: BulkDueSlipItem, compact: boolean | 'ultra' = false): string {
    const sibsWithDues = (slip.siblingsInfo || []).filter(s => s.balanceDue > 0);
    if (sibsWithDues.length === 0) return '';

    const famTotal = Number(slip.familyTotalDue || (slip.totalBalanceDue + sibsWithDues.reduce((a, b) => a + b.balanceDue, 0))).toLocaleString('en-IN');

    // Ultra-compact single-strip for 8/A4, 10/A4, 12/A4 pocket/mini slips so card heights never exceed A4 grid slots
    if (compact === 'ultra') {
      const sibChips = sibsWithDues.map(sib => {
        const clsLabel = [sib.className, sib.sectionName].filter(Boolean).join('-') || sib.batchName || 'Gen';
        return `<strong>${sib.studentName}</strong> (${clsLabel}): ₹${Number(sib.balanceDue).toLocaleString('en-IN')}`;
      }).join(' • ');
      return `<div style="margin-top:2px;background:#eff6ff;border:1px solid #93c5fd;border-radius:3px;padding:1.5px 4px;display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:8.2px;color:#1e3a8a;line-height:1.2;">` +
        `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">👨‍👩‍👧 ${sibChips}</span>` +
        `<strong style="color:#b91c1c;white-space:nowrap;">Fam: ₹${famTotal}</strong>` +
        `</div>`;
    }

    const fontSz = compact ? '9px' : '9.8px';
    const hdrSz = compact ? '9.5px' : '10.2px';
    const pad = compact ? '2.5px 5px' : '4px 7px';

    const sibBlocksHtml = sibsWithDues.map(sib => {
      const clsLabel = [sib.className, sib.sectionName].filter(Boolean).join('-') || sib.batchName || 'Gen';
      const rollText = sib.rollNumber ? `R:${sib.rollNumber}` : '';
      const metaParts = [rollText, clsLabel].filter(Boolean).join(' • ');
      const sibInvs = (sib.invoices || []).filter(inv => inv.balanceDue > 0);

      // Single crisp line per sibling in 4/A4 & 3/A4 so 4 or 3 cards strictly stay within 1 A4 page (zero half-blank spillover)
      if (compact) {
        const arrearInvs = sibInvs.filter(inv => inv.isArrear);
        const currentInvs = sibInvs.filter(inv => !inv.isArrear);
        const arrDue = arrearInvs.reduce((acc, inv) => acc + Number(inv.balanceDue || 0), 0);
        const curDue = currentInvs.reduce((acc, inv) => acc + Number(inv.balanceDue || 0), 0);
        const curLabel = currentInvs.length > 0
          ? (currentInvs[0].period || 'Cur').replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2')
          : '';
        const splitParts: string[] = [];
        if (arrearInvs.length > 0) splitParts.push(`Arr (${arrearInvs.length}M): ₹${arrDue.toLocaleString('en-IN')}`);
        if (currentInvs.length > 0) splitParts.push(`${curLabel}: ₹${curDue.toLocaleString('en-IN')}`);
        const splitStr = splitParts.length > 0 ? splitParts.join(' + ') : '';

        return `<div style="border-top:1px dashed #93c5fd;padding:1.5px 0;display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:${fontSz};line-height:1.2;">` +
          `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">• <strong>${sib.studentName}</strong> <span style="color:#475569;">(${metaParts})</span>${splitStr ? ` <span style="color:#1e40af;">[${splitStr}]</span>` : ''}</span>` +
          `<strong style="color:#b91c1c;white-space:nowrap;">₹${Number(sib.balanceDue).toLocaleString('en-IN')}</strong>` +
          `</div>`;
      }

      let breakdownHtml = '';
      if (sibInvs.length > 0) {
        const arrearInvs = sibInvs.filter(inv => inv.isArrear);
        const currentInvs = sibInvs.filter(inv => !inv.isArrear);
        const rows: string[] = [];

        if (arrearInvs.length > 0) {
          const arrBilled = arrearInvs.reduce((acc, inv) => acc + Number(inv.finalAmount || inv.baseAmount || 0), 0);
          const arrPaid = arrearInvs.reduce((acc, inv) => acc + Number((inv.paidAmount || 0) + (inv.advanceAdjustedAmount || 0)), 0);
          const arrDue = arrearInvs.reduce((acc, inv) => acc + Number(inv.balanceDue || 0), 0);

          rows.push(
            `<tr style="background:#fef3c7;">` +
            `<td style="padding:2px 4px;font-weight:700;color:#9a3412;">Previous Arrears (${arrearInvs.length} ${arrearInvs.length === 1 ? 'Month' : 'Months'})</td>` +
            `<td style="padding:2px 4px;text-align:right;font-weight:700;color:#1e293b;">₹${arrBilled.toLocaleString('en-IN')}</td>` +
            `<td style="padding:2px 4px;text-align:right;font-weight:700;color:${arrPaid > 0 ? '#047857' : '#94a3b8'};">${arrPaid > 0 ? '₹' + arrPaid.toLocaleString('en-IN') : '—'}</td>` +
            `<td style="padding:2px 4px;text-align:right;font-weight:700;color:#b91c1c;">₹${arrDue.toLocaleString('en-IN')}</td>` +
            `</tr>`
          );

          for (const inv of arrearInvs) {
            const shortP = inv.period || '';
            const billed = Number(inv.finalAmount || inv.baseAmount || 0);
            const paid = Number((inv.paidAmount || 0) + (inv.advanceAdjustedAmount || 0));
            const due = Number(inv.balanceDue || 0);
            rows.push(
              `<tr style="border-top:1px solid #e2e8f0;background:#ffffff;">` +
              `<td style="padding:1.5px 4px 1.5px 10px;color:#334155;">• ${shortP}</td>` +
              `<td style="padding:1.5px 4px;text-align:right;color:#334155;">₹${billed.toLocaleString('en-IN')}</td>` +
              `<td style="padding:1.5px 4px;text-align:right;font-weight:${paid > 0 ? '700' : '400'};color:${paid > 0 ? '#047857' : '#94a3b8'};">${paid > 0 ? '₹' + paid.toLocaleString('en-IN') : '—'}</td>` +
              `<td style="padding:1.5px 4px;text-align:right;font-weight:700;color:#b91c1c;">₹${due.toLocaleString('en-IN')}</td>` +
              `</tr>`
            );
          }
        }

        for (const cur of currentInvs) {
          const curBilled = Number(cur.finalAmount || cur.baseAmount || 0);
          const curPaid = Number((cur.paidAmount || 0) + (cur.advanceAdjustedAmount || 0));
          const curDue = Number(cur.balanceDue || 0);

          rows.push(
            `<tr style="background:#eff6ff;border-top:1px solid #bfdbfe;">` +
            `<td colspan="4" style="padding:2px 4px;font-weight:700;color:#1d4ed8;">${cur.period}</td>` +
            `</tr>`
          );

          if (cur.heads && cur.heads.length > 0) {
            cur.heads.forEach((h, i) => {
              rows.push(
                `<tr style="border-top:1px dotted #e2e8f0;background:#ffffff;">` +
                `<td style="padding:1.5px 4px 1.5px 10px;color:#1e293b;">${i + 1}. ${h.headName}</td>` +
                `<td style="padding:1.5px 4px;text-align:right;color:#1e293b;">₹${Number(h.amount).toLocaleString('en-IN')}</td>` +
                `<td style="padding:1.5px 4px;text-align:right;color:#94a3b8;">—</td>` +
                `<td style="padding:1.5px 4px;text-align:right;color:#94a3b8;">—</td>` +
                `</tr>`
              );
            });
          } else {
            rows.push(
              `<tr style="border-top:1px dotted #e2e8f0;background:#ffffff;">` +
              `<td style="padding:1.5px 4px 1.5px 10px;color:#1e293b;">${cur.title}</td>` +
              `<td style="padding:1.5px 4px;text-align:right;color:#1e293b;">₹${curBilled.toLocaleString('en-IN')}</td>` +
              `<td style="padding:1.5px 4px;text-align:right;color:#94a3b8;">—</td>` +
              `<td style="padding:1.5px 4px;text-align:right;color:#94a3b8;">—</td>` +
              `</tr>`
            );
          }

          rows.push(
            `<tr style="border-top:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">` +
            `<td style="padding:1.5px 4px;text-align:right;color:#0f172a;font-style:italic;">${cur.period} Total:</td>` +
            `<td style="padding:1.5px 4px;text-align:right;color:#0f172a;">₹${curBilled.toLocaleString('en-IN')}</td>` +
            `<td style="padding:1.5px 4px;text-align:right;color:${curPaid > 0 ? '#047857' : '#94a3b8'};">${curPaid > 0 ? '₹' + curPaid.toLocaleString('en-IN') : '—'}</td>` +
            `<td style="padding:1.5px 4px;text-align:right;color:#b91c1c;">₹${curDue.toLocaleString('en-IN')}</td>` +
            `</tr>`
          );
        }

        breakdownHtml = `<table style="width:100%;border-collapse:collapse;margin-top:3px;border:1px solid #cbd5e1;font-size:${fontSz};">` +
          `<thead>` +
          `<tr style="background:#e2e8f0;color:#0f172a;font-weight:700;">` +
          `<th style="padding:2px 4px;text-align:left;">Fee Particulars / Month</th>` +
          `<th style="padding:2px 4px;text-align:right;width:16%;">Billed</th>` +
          `<th style="padding:2px 4px;text-align:right;width:16%;">Paid</th>` +
          `<th style="padding:2px 4px;text-align:right;width:18%;">Net Due</th>` +
          `</tr>` +
          `</thead>` +
          `<tbody>${rows.join('')}</tbody>` +
          `</table>`;
      }

      return `<div style="border-top:1px dashed #93c5fd;padding-top:2px;margin-top:2px;">` +
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:${hdrSz};">` +
        `<span>👨‍👩‍👧‍👦 <strong>${sib.studentName}</strong> <span style="color:#475569;">(${metaParts})</span></span>` +
        `<strong style="color:#b91c1c;white-space:nowrap;">Sibling Due: ₹${Number(sib.balanceDue).toLocaleString('en-IN')}</strong>` +
        `</div>` +
        `<div style="font-size:${fontSz};line-height:1.25;">${breakdownHtml}</div>` +
        `</div>`;
    }).join('');

    const sumParts = [
      `${slip.studentName}: ₹${Number(slip.totalBalanceDue).toLocaleString('en-IN')}`,
      ...sibsWithDues.map(s => `${s.studentName}: ₹${Number(s.balanceDue).toLocaleString('en-IN')}`)
    ].join(' + ');

    return `<div style="font-size:${fontSz};line-height:1.2;background:#eff6ff;border:1px solid #93c5fd;color:#1e3a8a;border-radius:4px;padding:${compact ? '2px 5px' : pad};margin-bottom:${compact ? '1px' : '2px'};">` +
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:${hdrSz};font-weight:800;color:#1e3a8a;">` +
      `<span>👨‍👩‍👧‍👦 COMBINED SIBLING / FAMILY DUES</span>` +
      `<strong style="color:#b91c1c;white-space:nowrap;">Family Total: ₹${famTotal}</strong>` +
      `</div>` +
      `${sibBlocksHtml}` +
      `<div style="border-top:1px solid #93c5fd;margin-top:1.5px;display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:${compact ? '8.8px' : hdrSz};background:#dbeafe;padding:1px 4px;border-radius:3px;">` +
      `<span style="color:#1e40af;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${sumParts}</span>` +
      `<strong style="color:#b91c1c;white-space:nowrap;">GRAND TOTAL: ₹${famTotal}</strong>` +
      `</div>` +
      `</div>`;
  }

  getSelectedDueSlipsTotal(): number {
    if (this.selectAllDuePages && !this.selectAllDueWasScopedToSearch && this.bulkData?.summary?.totalBalanceDue !== undefined && this.excludedDueStudentIds.size === 0) {
      return this.bulkData.summary.totalBalanceDue;
    }
    const items = Array.from(this.selectedDueSlipsCache.values());
    if (items.length > 0) {
      return items.reduce((acc, s) => acc + (s.totalBalanceDue || 0), 0);
    }
    return this.filteredDueSlips
      .filter(s => this.selectedDueStudentIds.has(s.studentId))
      .reduce((acc, s) => acc + (s.totalBalanceDue || 0), 0);
  }

  isAllReceiptsSelected(): boolean {
    const rows = this.filteredReceipts;
    if (rows.length === 0) return false;
    if (this.selectAllReceiptPages && this.excludedReceiptNumbers.size === 0) return true;
    return rows.every(r => this.selectedReceiptNumbers.has(r.receiptNumber));
  }

  isSomeReceiptsSelected(): boolean {
    const rows = this.filteredReceipts;
    if (rows.length === 0) {
      return !this.selectAllReceiptPages && this.selectedReceiptNumbers.size > 0;
    }
    if (this.selectAllReceiptPages) return this.excludedReceiptNumbers.size > 0;
    const count = rows.filter(r => this.selectedReceiptNumbers.has(r.receiptNumber)).length;
    return (count > 0 && count < rows.length) || (count === 0 && this.selectedReceiptNumbers.size > 0);
  }

  toggleAllReceipts(checked: boolean): void {
    const activeSearch = (this.filterForm.get('searchTerm')?.value || '').trim();
    const hasSearch = !!activeSearch;
    const raw = this.filterForm.getRawValue();
    const hasOtherClassSelections = Array.from(this.selectedReceiptsCache.values()).some(
      r => !this.filteredReceipts.some(cur => cur.receiptNumber === r.receiptNumber)
    );

    if (checked) {
      for (const r of this.filteredReceipts) {
        this.selectedReceiptNumbers.add(r.receiptNumber);
        this.excludedReceiptNumbers.delete(r.receiptNumber);
        this.selectedReceiptsCache.set(r.receiptNumber, r);
      }
      if (hasSearch || hasOtherClassSelections || this.selectedClassId) {
        if (this.receiptsTotalCount > this.filteredReceipts.length) {
          this.selectAllReceiptPages = true;
          this.selectAllReceiptWasScopedToSearch = true;
          this.materializeReceiptSearchSelection(activeSearch, raw.classId, raw.sectionId, raw.batchId, true);
        } else {
          this.selectAllReceiptPages = false;
          this.selectAllReceiptWasScopedToSearch = false;
        }
      } else {
        this.selectAllReceiptPages = true;
        this.selectAllReceiptWasScopedToSearch = false;
        this.excludedReceiptNumbers.clear();
      }
    } else {
      if (hasSearch || hasOtherClassSelections || this.selectedClassId) {
        for (const r of this.filteredReceipts) {
          this.selectedReceiptNumbers.delete(r.receiptNumber);
          this.selectedReceiptsCache.delete(r.receiptNumber);
          if (this.selectAllReceiptPages && !this.selectAllReceiptWasScopedToSearch) {
            this.excludedReceiptNumbers.add(r.receiptNumber);
          }
        }
        if (this.selectAllReceiptWasScopedToSearch) {
          this.selectAllReceiptPages = false;
          this.selectAllReceiptWasScopedToSearch = false;
          this.searchReceiptMaterializeEpoch++;
          this.excludedReceiptNumbers.clear();
        }
      } else {
        this.selectAllReceiptPages = false;
        this.selectAllReceiptWasScopedToSearch = false;
        this.searchReceiptMaterializeEpoch++;
        this.excludedReceiptNumbers.clear();
        this.selectedReceiptNumbers.clear();
        this.selectedReceiptsCache.clear();
      }
    }
  }

  private materializeReceiptSearchSelection(
    searchTerm: string,
    overrideClassId?: string | null,
    overrideSectionId?: string | null,
    overrideBatchId?: string | null,
    preserveExistingExcluded: boolean = false,
    isScopeSwitchSnapshot: boolean = false,
    snapshotExcludedIds?: Set<string>
  ): void {
    const epoch = ++this.searchReceiptMaterializeEpoch;
    const resetEpoch = this.selectionResetEpoch;
    const raw = this.filterForm.getRawValue();
    const activeBranchId = this.authService.selectedBranchId() || undefined;
    const targetClassId = overrideClassId !== undefined ? (overrideClassId || null) : (raw.classId || null);
    const targetSectionId = overrideSectionId !== undefined ? (overrideSectionId || null) : (raw.sectionId || null);
    const targetBatchId = overrideBatchId !== undefined ? (overrideBatchId || null) : (raw.batchId || null);

    this.feesService.getBulkPrintData({
      cycleType: raw.cycleType,
      year: raw.year,
      month: raw.month,
      quarter: raw.quarter,
      halfYear: raw.halfYear,
      division: raw.division,
      classId: targetClassId,
      sectionId: targetSectionId,
      batchId: targetBatchId,
      branchId: activeBranchId || null,
      includeArrears: raw.includeArrears,
      includeSuspended: !!raw.includeSuspended,
      groupSiblingsFirst: !!raw.groupSiblingsFirst,
      searchTerm: searchTerm || null,
      sortBy: this.sortBy || null,
      sortDescending: this.sortDescending,
      fetchAll: true,
      skipGlobalLoader: true
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (resetEpoch !== this.selectionResetEpoch) return;
        if (!isScopeSwitchSnapshot && epoch !== this.searchReceiptMaterializeEpoch) return;
        const excludedCheck = snapshotExcludedIds || this.excludedReceiptNumbers;
        for (const r of res.receipts || []) {
          if (!excludedCheck.has(r.receiptNumber)) {
            this.selectedReceiptNumbers.add(r.receiptNumber);
            this.selectedReceiptsCache.set(r.receiptNumber, r);
          }
        }
        if (!isScopeSwitchSnapshot) {
          this.selectAllReceiptPages = false;
          this.selectAllReceiptWasScopedToSearch = false;
          if (!preserveExistingExcluded) {
            this.excludedReceiptNumbers.clear();
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {
        if (resetEpoch !== this.selectionResetEpoch) return;
        if (!isScopeSwitchSnapshot && epoch === this.searchReceiptMaterializeEpoch) {
          this.selectAllReceiptPages = false;
          this.selectAllReceiptWasScopedToSearch = false;
        }
        this.cdr.markForCheck();
      }
    });
  }

  toggleReceiptRow(receiptNumber: string, checked?: boolean): void {
    const isChecked = checked !== undefined ? checked : !this.selectedReceiptNumbers.has(receiptNumber);
    const target = this.filteredReceipts.find(r => r.receiptNumber === receiptNumber);
    if (isChecked) {
      this.selectedReceiptNumbers.add(receiptNumber);
      this.excludedReceiptNumbers.delete(receiptNumber);
      if (target) this.selectedReceiptsCache.set(receiptNumber, target);
    } else {
      this.selectedReceiptNumbers.delete(receiptNumber);
      if (this.selectAllReceiptPages) this.excludedReceiptNumbers.add(receiptNumber);
      this.selectedReceiptsCache.delete(receiptNumber);
    }
  }

  getSelectedReceiptsTotal(): number {
    if (this.selectAllReceiptPages && !this.selectAllReceiptWasScopedToSearch && this.bulkData?.summary?.totalPaid !== undefined && this.excludedReceiptNumbers.size === 0) {
      return this.bulkData.summary.totalPaid;
    }
    const items = Array.from(this.selectedReceiptsCache.values());
    if (items.length > 0) {
      return items.reduce((acc, r) => acc + (r.amountPaid || 0), 0);
    }
    return this.filteredReceipts
      .filter(r => this.selectedReceiptNumbers.has(r.receiptNumber))
      .reduce((acc, r) => acc + (r.amountPaid || 0), 0);
  }

  getScopeBadgeText(): string {
    const cls = this.classes.find(c => c.id === this.selectedClassId);
    const clsText = cls ? cls.name : 'All Classes';
    const divText = this.division === 'school' ? 'School Division' : this.division === 'coaching' ? 'Coaching Division' : 'All Divisions';
    return `${clsText} • ${divText}`;
  }

  isHighestDue(slip: BulkDueSlipItem): boolean {
    if (!slip || !slip.totalBalanceDue || slip.totalBalanceDue <= 0) return false;
    const allDues = (this.bulkData?.dueSlips || []).map(s => s.totalBalanceDue || 0);
    if (!allDues.length) return false;
    const maxDue = Math.max(...allDues);
    return maxDue > 0 && slip.totalBalanceDue === maxDue;
  }

  openQuickCollect(slip: BulkDueSlipItem): void {
    if (!slip) return;
    const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
      data: {
        studentId: slip.studentId,
        studentName: slip.studentName,
        rollNumber: slip.rollNumber,
        className: slip.className,
        sectionName: slip.sectionName,
        batchName: slip.batchName,
        parentWhatsAppPhone: slip.parentPhone,
        totalOutstandingDue: slip.totalBalanceDue,
        initialAmount: slip.totalBalanceDue,
        branchName: slip.branchName || this.authService.getCurrentBranchName()
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.loadBulkData();
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: res,
            instituteName: this.authService.getInstituteName(),
            branchName: res.branchName || slip.branchName || this.authService.getCurrentBranchName()
          }
        });
      }
    });
  }

  openVoiceReminder(slip: BulkDueSlipItem): void {
    if (!slip) return;
    const firstInv = slip.invoices?.[0];
    const dialogRef = this.dialog.open(StudentVoiceDialogComponent, {
      width: '560px',
      maxWidth: '95vw',
      data: {
        plan: {
          id: firstInv?.invoiceId || slip.studentId,
          studentId: slip.studentId,
          studentName: slip.studentName,
          rollNumber: slip.rollNumber,
          className: slip.className || '',
          sectionName: slip.sectionName || '',
          batchName: slip.batchName || '',
          parentName: slip.parentName || '',
          totalOverdueAmount: slip.totalBalanceDue,
          parentPhone: slip.parentPhone,
          invoiceNumber: firstInv?.invoiceNumber || 'FEE-DUE',
          dueDate: firstInv?.dueDate || null,
          alreadyRemindedToday: false
        },
        instituteName: this.authService.getInstituteName(),
        dueDay: firstInv?.dueDate ? new Date(firstInv.dueDate).getDate() : 10,
        initialGender: 'Female'
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.dispatched) {
        this.confirmDialog.alert(
          'AI Voice Reminder Dispatched',
          `AI Hindi Voice reminder successfully sent to ${slip.studentName} (+${slip.parentPhone || ''}).`
        );
      }
    });
  }

  openWhatsAppReminder(slip: BulkDueSlipItem): void {
    if (!slip) return;
    const firstInv = slip.invoices?.[0];
    const isSchool = slip.division?.toLowerCase() === 'school' || (!!slip.className && !slip.batchName);
    const isCoaching = slip.division?.toLowerCase() === 'coaching' || !!slip.batchName;

    this.dialog.open(FeeReminderDispatchDialogComponent, {
      width: '780px',
      maxWidth: '96vw',
      data: {
        mode: 'single',
        invoice: {
          id: firstInv?.invoiceId || slip.studentId,
          studentId: slip.studentId,
          studentName: slip.studentName,
          rollNumber: slip.rollNumber,
          className: slip.className,
          invoiceNumber: firstInv?.invoiceNumber || 'FEE-DUE',
          totalAmount: slip.totalInvoiced || slip.totalBalanceDue,
          paidAmount: slip.paidAmount || 0,
          dueAmount: slip.totalBalanceDue,
          status: 'Overdue',
          dueDate: firstInv?.dueDate || new Date(),
          parentWhatsAppPhone: slip.parentPhone,
          alreadyRemindedToday: false,
          isSchoolStudent: isSchool,
          isCoachingStudent: isCoaching,
          scopeTag: slip.division || (isCoaching ? 'Coaching' : 'School')
        },
        instituteName: this.authService.getInstituteName()
      }
    });
  }

  isPrintDisabled(): boolean {
    if (this.docType === 'dues') return this.getEffectiveSelectedDueCount() === 0;
    if (this.docType === 'receipts') return this.getEffectiveSelectedReceiptCount() === 0;
    return this.filteredRegisterRows.length === 0;
  }

  private async resolveSelectedDueSlipsForAction(): Promise<BulkDueSlipItem[]> {
    if (this.selectAllDuePages) {
      const raw = this.filterForm.getRawValue();
      const activeBranchId = this.authService.selectedBranchId() || undefined;
      const res = await firstValueFrom(this.feesService.getBulkPrintData({
        cycleType: raw.cycleType,
        year: raw.year,
        month: raw.month,
        quarter: raw.quarter,
        halfYear: raw.halfYear,
        division: raw.division,
        classId: raw.classId || null,
        sectionId: raw.sectionId || null,
        batchId: raw.batchId || null,
        branchId: activeBranchId || null,
        includeArrears: raw.includeArrears,
        includeSuspended: !!raw.includeSuspended,
        groupSiblingsFirst: !!raw.groupSiblingsFirst,
        searchTerm: (raw.searchTerm || '').trim() || null,
        sortBy: this.sortBy || null,
        sortDescending: this.sortDescending,
        fetchAll: true
      }));
      const combined = new Map<string, BulkDueSlipItem>();
      if (this.selectAllDueWasScopedToSearch) {
        for (const [id, slip] of this.selectedDueSlipsCache.entries()) {
          if (!this.excludedDueStudentIds.has(id)) {
            combined.set(id, slip);
          }
        }
      }
      for (const s of res.dueSlips || []) {
        if (!this.excludedDueStudentIds.has(s.studentId)) {
          combined.set(s.studentId, s);
        }
      }
      return Array.from(combined.values());
    }
    const cached = Array.from(this.selectedDueSlipsCache.values());
    if (cached.length > 0) return cached;
    return this.filteredDueSlips.filter(s => this.selectedDueStudentIds.has(s.studentId));
  }

  private async resolveSelectedReceiptsForAction(): Promise<BulkReceiptItem[]> {
    if (this.selectAllReceiptPages) {
      const raw = this.filterForm.getRawValue();
      const activeBranchId = this.authService.selectedBranchId() || undefined;
      const res = await firstValueFrom(this.feesService.getBulkPrintData({
        cycleType: raw.cycleType,
        year: raw.year,
        month: raw.month,
        quarter: raw.quarter,
        halfYear: raw.halfYear,
        division: raw.division,
        classId: raw.classId || null,
        sectionId: raw.sectionId || null,
        batchId: raw.batchId || null,
        branchId: activeBranchId || null,
        includeArrears: raw.includeArrears,
        includeSuspended: !!raw.includeSuspended,
        groupSiblingsFirst: !!raw.groupSiblingsFirst,
        searchTerm: (raw.searchTerm || '').trim() || null,
        sortBy: this.sortBy || null,
        sortDescending: this.sortDescending,
        fetchAll: true
      }));
      const combined = new Map<string, BulkReceiptItem>();
      if (this.selectAllReceiptWasScopedToSearch) {
        for (const [num, rec] of this.selectedReceiptsCache.entries()) {
          if (!this.excludedReceiptNumbers.has(num)) {
            combined.set(num, rec);
          }
        }
      }
      for (const r of res.receipts || []) {
        if (!this.excludedReceiptNumbers.has(r.receiptNumber)) {
          combined.set(r.receiptNumber, r);
        }
      }
      return Array.from(combined.values());
    }
    const cached = Array.from(this.selectedReceiptsCache.values());
    if (cached.length > 0) return cached;
    return this.filteredReceipts.filter(r => this.selectedReceiptNumbers.has(r.receiptNumber));
  }

  // ─── Dynamic Multi-Page A4 Print Engine (Zero Hardcoding) ───
  async executeBulkPrint(): Promise<void> {
    if (this.isPreparingPrint) return;
    this.isPreparingPrint = true;
    this.cdr.markForCheck();

    try {
      let preloadedDueSlips: BulkDueSlipItem[] | undefined;
      if (this.docType === 'dues' && this.demandBillWhatsAppEnabled && this.getEffectiveSelectedDueCount() > 0) {
        const selectedCount = this.getEffectiveSelectedDueCount();
        const sendWhatsApp = await new Promise<boolean>((resolve) => {
          this.confirmDialog.confirm(
            'Print & Send Demand Bills on WhatsApp?',
            `WhatsApp Auto-Dispatch is ACTIVE in Admin Settings. Send Demand Bill links to ${selectedCount} selected student(s) (siblings will automatically receive 1 combined family bill)?`,
            'Print & Send WhatsApp',
            'Print Only (No WhatsApp)',
            'info'
          ).subscribe(res => resolve(!!res));
        });

        if (sendWhatsApp) {
          preloadedDueSlips = await this.resolveSelectedDueSlipsForAction();
          this.dispatchDemandBillsWhatsApp(preloadedDueSlips.map(s => s.studentId));
        }
      }
      await this.runPrintPipeline(preloadedDueSlips);
    } catch (err) {
      console.error('Failed to prepare bulk print:', err);
      this.isPreparingPrint = false;
      this.cdr.markForCheck();
    }
  }

  private dispatchDemandBillsWhatsApp(studentIds: string[]): void {
    if (this.isSendingWhatsApp || !studentIds.length) return;
    this.isSendingWhatsApp = true;
    const fv = this.filterForm.getRawValue();
    const activeBranchId = this.authService.selectedBranchId() || this.authService.currentUser()?.branchId || null;
    const cycleMap: Record<string, string> = {
      monthly: 'Monthly',
      quarterly: 'Quarterly',
      half_yearly: 'HalfYearly',
      yearly: 'Yearly'
    };

    this.feesService.sendBulkDemandBillsWhatsApp({
      studentIds,
      cycleType: this.cycleType || 'Monthly',
      year: fv.year,
      month: fv.month,
      quarter: fv.quarter,
      halfYear: fv.halfYear,
      includeArrears: fv.includeArrears !== false,
      division: this.division || 'all',
      branchId: activeBranchId
    }).subscribe({
      next: (res) => {
        this.isSendingWhatsApp = false;
        if (!res.enabled) return;
        this.confirmDialog.alert(
          'Demand Bill WhatsApp Dispatch',
          `${res.message}\n\n• Students: ${res.totalStudents}\n• Unique Families: ${res.uniqueFamilies}\n• Newly Sent: ${res.sentCount}\n• Already Sent (Duplicate Skipped): ${res.skippedAlreadySentCount ?? 0}\n• Skipped (No Phone): ${res.skippedNoPhoneCount}\n• Failed: ${res.failedCount}`,
          res.failedCount > 0 && res.sentCount === 0 ? 'warning' : 'success'
        );
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isSendingWhatsApp = false;
        this.confirmDialog.alert(
          'WhatsApp Dispatch Error',
          err?.error?.message || 'Failed to dispatch Demand Bills on WhatsApp.',
          'danger'
        );
        this.cdr.markForCheck();
      }
    });
  }

  private async runPrintPipeline(preloadedSlips?: BulkDueSlipItem[]): Promise<void> {
    const instituteName = this.authService.getInstituteName();
    const logoUrl = this.authService.getInstituteLogoUrl();
    const sealUrl = this.authService.getOfficialSealUrl();
    const sigUrl = this.authService.getDigitalSignatureUrl();
    const user = this.authService.currentUser();
    const activeBranchId = this.authService.selectedBranchId() || user?.branchId;
    const activeBranch = user?.branches?.find(b => b.id === activeBranchId);
    const branchName = this.bulkData?.branchName || activeBranch?.name || user?.branchName || '';
    const address = (user as any)?.instituteAddress || '';
    const phone = (user as any)?.contactPhone || '';
    const email = (user as any)?.contactEmail || '';
    const authorityName = user?.fullName || 'Authorized Signatory';
    const printLayout = this.filterForm.get('printLayout')?.value || 'four_per_page';
    const footerNoteEn = this.settingsService.receiptFooterNoteEnglish();
    const footerNoteHi = this.settingsService.receiptFooterNoteHindi();
    const showOnReceipt = this.settingsService.showFooterNoteOnReceipt();
    const showOnDue = this.settingsService.showFooterNoteOnDueSlip();
    const nowIstStr = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    let bodyHtml = '';
    if (this.docType === 'dues') {
      const slips = preloadedSlips || await this.resolveSelectedDueSlipsForAction();

      // Asynchronously pre-generate UPI QR Code for each due slip
      await Promise.all(slips.map(async slip => {
        if (slip.totalBalanceDue > 0) {
          const amount = slip.totalBalanceDue;
          const payee = (this.payeeUpiId || '').trim();
          const name = (this.payeeMerchantName || instituteName || 'Institute').trim();
          const student = (slip.studentName || '').trim();
          const shortRef = (slip.invoices?.[0]?.invoiceNumber || slip.studentId || '').replace(/[^a-zA-Z0-9]/g, '').slice(-12);
          const cleanNote = shortRef ? `Fee Due ${shortRef}` : 'Fee Payment';

          if (payee) {
            const upiUri = `upi://pay?pa=${payee}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(cleanNote)}`;
            try {
              slip.qrDataUrl = await QRCode.toDataURL(upiUri, {
                width: 360,
                margin: 2,
                errorCorrectionLevel: 'M',
                color: { dark: '#000000', light: '#ffffff' }
              });
            } catch (err) {
              console.error('Failed to generate due slip QR code:', err);
            }
          }
        }
      }));

      const selectedCls = this.classes.find(c => c.id === this.selectedClassId);
      const selectedClassLabel = selectedCls ? selectedCls.name : '';

      bodyHtml = this.buildBulkDueSlipsHtml(slips, {
        instituteName, logoUrl, sealUrl, sigUrl, branchName, address, phone, email, authorityName, printLayout, nowIstStr,
        footerNoteEn, footerNoteHi, showOnReceipt, showOnDue,
        groupClassWise: !!this.filterForm.get('groupClassWise')?.value,
        groupSiblingsFirst: !!this.filterForm.get('groupSiblingsFirst')?.value,
        showFeeHeadsDetail: this.filterForm.get('showFeeHeadsDetail')?.value !== false,
        fallbackClassLabel: selectedClassLabel,
        periodLabel: this.bulkData?.periodLabel || ''
      });
    } else if (this.docType === 'receipts') {
      const receipts = await this.resolveSelectedReceiptsForAction();

      // Asynchronously pre-generate QR Code for each receipt
      await Promise.all(receipts.map(async rcp => {
        try {
          if (rcp.remainingDue > 0) {
            const amount = rcp.remainingDue;
            const payee = (this.payeeUpiId || '').trim();
            const name = (this.payeeMerchantName || instituteName || 'Institute').trim();
            const shortRef = (rcp.receiptNumber || '').replace(/[^a-zA-Z0-9]/g, '').slice(-12);
            const cleanNote = shortRef ? `Fee Receipt ${shortRef}` : 'Fee Payment';

            if (payee) {
              const upiUri = `upi://pay?pa=${payee}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(cleanNote)}`;
              rcp.qrDataUrl = await QRCode.toDataURL(upiUri, {
                width: 420,
                margin: 4,
                errorCorrectionLevel: 'M',
                color: { dark: '#000000', light: '#ffffff' }
              });
            }
          } else {
            const verifyPayload = `IMSERP_FEE_VERIFIED|${rcp.receiptNumber}|${rcp.studentName}|Roll:${rcp.rollNumber || 'NA'}|Paid:INR_${rcp.amountPaid}|Date:${rcp.paymentDate}|Status:CLEARED`;
            rcp.qrDataUrl = await QRCode.toDataURL(verifyPayload, {
              width: 360,
              margin: 4,
              errorCorrectionLevel: 'M',
              color: { dark: '#000000', light: '#ffffff' }
            });
          }
        } catch (err) {
          console.error('Failed to generate receipt QR code:', err);
        }
      }));

      const selectedCls = this.classes.find(c => c.id === this.selectedClassId);
      const selectedClassLabel = selectedCls ? selectedCls.name : '';

      bodyHtml = this.buildBulkReceiptsHtml(receipts, {
        instituteName, logoUrl, sealUrl, sigUrl, branchName, address, phone, email, authorityName, printLayout, nowIstStr,
        footerNoteEn, footerNoteHi, showOnReceipt, showOnDue,
        groupClassWise: !!this.filterForm.get('groupClassWise')?.value,
        groupSiblingsFirst: !!this.filterForm.get('groupSiblingsFirst')?.value,
        showFeeHeadsDetail: this.filterForm.get('showFeeHeadsDetail')?.value !== false,
        fallbackClassLabel: selectedClassLabel,
        periodLabel: this.bulkData?.periodLabel || ''
      });
    } else {
      const selectedCls = this.classes.find(c => c.id === this.selectedClassId);
      const selectedClassLabel = selectedCls ? selectedCls.name : '';

      bodyHtml = this.buildConsolidatedRegisterHtml(this.filteredRegisterRows, {
        instituteName, logoUrl, sealUrl, sigUrl, branchName, address, phone, email, authorityName, nowIstStr,
        groupClassWise: !!this.filterForm.get('groupClassWise')?.value,
        groupSiblingsFirst: !!this.filterForm.get('groupSiblingsFirst')?.value,
        fallbackClassLabel: selectedClassLabel,
        periodLabel: this.bulkData?.periodLabel || '',
        showTotalBilled: !!this.filterForm.get('showRegTotalBilled')?.value,
        showAdvAdj: !!this.filterForm.get('showRegAdvAdj')?.value,
        showTotalPaid: !!this.filterForm.get('showRegTotalPaid')?.value
      });
    }

    this.triggerIframePrint(bodyHtml);
  }

  private renderSlipHeader(meta: any, docTitleEn: string, docTitleHi: string, badgeColor: string): string {
    const logoHtml = meta.logoUrl
      ? `<img src="${meta.logoUrl}" class="inst-logo" alt="Logo" onerror="this.style.display='none'" />`
      : '';
    const contactLine = [meta.address, meta.phone ? `Ph: ${meta.phone}` : '', meta.email].filter(Boolean).join(' • ');
    return `
      <div class="slip-header">
        <div class="inst-brand">
          ${logoHtml}
          <div class="inst-text">
            <div class="inst-name">${meta.instituteName}</div>
            ${meta.branchName ? `<div class="inst-branch">Campus / Branch: ${meta.branchName}</div>` : ''}
            ${contactLine ? `<div class="inst-contact">${contactLine}</div>` : ''}
          </div>
        </div>
        <div class="doc-badge" style="border-color:${badgeColor}; color:${badgeColor};">
          <div class="en">${docTitleEn}</div>
          <div class="hi">${docTitleHi}</div>
        </div>
      </div>
    `;
  }

  private renderSingleDueSlipCard(slip: BulkDueSlipItem, copyLabel: string, meta: any): string {
    const rowsHtml = slip.invoices.map((inv, idx) => {
      const headsLines = (inv.heads || []).map((h, hIdx) => `
        <div class="due-head-line">
          <span class="head-num">${hIdx + 1}.</span>
          <span class="head-name">${h.headName}:</span>
          <span class="head-amount">₹${Number(h.amount).toLocaleString('en-IN')}</span>
        </div>
      `).join('');
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>
            <strong>${this.getInvoicePeriodLabel(inv)}</strong> ${inv.isArrear ? '<span class="arr-tag">Arrear</span>' : ''}
            ${headsLines ? `<div class="sub-heads due-item-heads-list">${headsLines}</div>` : ''}
          </td>
          <td>${inv.invoiceNumber}</td>
          <td class="r">₹${Number(inv.finalAmount).toLocaleString('en-IN')}</td>
          <td class="r">${inv.advanceAdjustedAmount > 0 ? '-₹' + Number(inv.advanceAdjustedAmount).toLocaleString('en-IN') : '—'}</td>
          <td class="r">${inv.paidAmount > 0 ? '₹' + Number(inv.paidAmount).toLocaleString('en-IN') : '—'}</td>
          <td class="r"><strong style="color:#b91c1c;">₹${Number(inv.balanceDue).toLocaleString('en-IN')}</strong></td>
        </tr>
      `;
    }).join('');

    return `
      <div class="slip-card due-card">
        <div class="copy-tag">${copyLabel}</div>
        ${this.renderSlipHeader(meta, 'FEE DEMAND & DUE SLIP', 'शुल्क बकाया मांग पर्ची', '#b91c1c')}
        <div class="st-grid">
          <div><span>Student Name (विद्यार्थी):</span> <strong>${slip.studentName}</strong></div>
          <div><span>Roll / Adm No:</span> <strong>${slip.rollNumber} / ${slip.admissionNumber}</strong></div>
          <div><span>Class / Section:</span> <strong>${slip.className || 'N/A'}${slip.sectionName ? ' - ' + slip.sectionName : ''}${slip.batchName ? ' (' + slip.batchName + ')' : ''}</strong></div>
          <div><span>Billing Cycle:</span> <strong>${slip.periodLabel}</strong></div>
          <div><span>Parent / Guardian:</span> <strong>${slip.parentName || '—'} (${slip.parentPhone || '—'})</strong></div>
          <div><span>Date (IST):</span> <strong>${meta.nowIstStr}</strong></div>
        </div>
        <table class="p-table">
          <thead>
            <tr>
              <th style="width:32px;">#</th>
              <th>Fee Period &amp; Head Particulars (विवरण)</th>
              <th>Invoice No</th>
              <th class="r">Billed</th>
              <th class="r">Adv. Adj</th>
              <th class="r">Paid</th>
              <th class="r">Net Due</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="3" class="r"><strong>TOTAL PAYABLE DUES (कुल देय बकाया राशि):</strong></td>
              <td class="r"><strong>₹${Number(slip.totalInvoiced).toLocaleString('en-IN')}</strong></td>
              <td class="r"><strong>${slip.advanceAdjusted > 0 ? '-₹' + Number(slip.advanceAdjusted).toLocaleString('en-IN') : '—'}</strong></td>
              <td class="r"><strong>₹${Number(slip.paidAmount).toLocaleString('en-IN')}</strong></td>
              <td class="r due-grand"><strong>₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
            </tr>
          </tfoot>
        </table>
        ${meta.groupSiblingsFirst !== false ? this.renderSiblingFamilyNoteHtml(slip, false) : ''}
        <div class="slip-footer">
          <div class="note">
            ${meta.showOnDue && meta.footerNoteHi ? `<div><strong>नोट:</strong> ${meta.footerNoteHi}</div>` : ''}
            ${meta.showOnDue && meta.footerNoteEn ? `<div><strong>Note:</strong> ${meta.footerNoteEn}</div>` : ''}
            ${!meta.showOnDue || (!meta.footerNoteHi && !meta.footerNoteEn) ? `<strong>Notice (सूचना):</strong> कृपया निर्धारित तिथि तक विद्यालय/संस्थान कार्यालय या UPI / ऑनलाइन माध्यम से बकाया शुल्क जमा करें।` : ''}
          </div>
          ${slip.qrDataUrl ? `
            <div class="qr-box">
              <img src="${slip.qrDataUrl}" class="qr-img" alt="UPI QR Code" />
              <div class="qr-lbl">Scan to Pay ₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</div>
              <div class="qr-sub">BHIM UPI / Any UPI App</div>
            </div>
          ` : ''}
          <div class="sig-box">
            ${meta.sigUrl ? `<img src="${meta.sigUrl}" class="sig-img" alt="Sign" onerror="this.style.display='none'" />` : ''}
            <div class="sig-line">${meta.authorityName}</div>
            <div class="sig-sub">Authorized Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderDueSlipInvoiceRows(
    invoices: BulkDueSlipItem['invoices'],
    prefix: 'g3' | 'g4',
    showFeeHeadsDetail = true
  ): string {
    const list = invoices || [];
    const arrearInvoices = list.filter(i => i.isArrear);
    const currentInvoices = list.filter(i => !i.isArrear);

    // Compact chip summary ONLY when the user explicitly unchecks "Show Month-Wise Fee Heads Detail" in UI
    if (!showFeeHeadsDetail && arrearInvoices.length >= 2) {
      const arrearBilledSum = arrearInvoices.reduce((s, i) => s + Number(i.finalAmount || 0), 0);
      const arrearPaidSum = arrearInvoices.reduce((s, i) => s + Number((i.paidAmount || 0) + (i.advanceAdjustedAmount || 0)), 0);
      const arrearDueSum = arrearInvoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0);

      const firstPeriod = this.getInvoicePeriodLabel(arrearInvoices[0]).replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2');
      const lastPeriod = this.getInvoicePeriodLabel(arrearInvoices[arrearInvoices.length - 1]).replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2');
      const rangeText = firstPeriod && lastPeriod && firstPeriod !== lastPeriod
        ? `${firstPeriod} – ${lastPeriod}`
        : `${arrearInvoices.length}M`;

      const pillsHtml = arrearInvoices.map(inv => {
        const periodLabel = this.getInvoicePeriodLabel(inv);
        const shortLabel = periodLabel.replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2');
        const paid = Number((inv.paidAmount || 0) + (inv.advanceAdjustedAmount || 0));
        return `
          <div class="arr-chip">
            <div class="arr-chip-top">
              <span class="arr-chip-m">${shortLabel}</span>
              <strong class="arr-chip-amt">₹${Number(inv.balanceDue).toLocaleString('en-IN')}${paid > 0 ? `<em class="arr-chip-pd"> (-₹${paid.toLocaleString('en-IN')})</em>` : ''}</strong>
            </div>
          </div>
        `;
      }).join('');

      const colsClass = prefix === 'g3'
        ? (arrearInvoices.length >= 5 ? 'cols-5' : 'cols-4')
        : (arrearInvoices.length >= 4 ? 'cols-4' : 'cols-3');

      const arrearSectionHtml = `
        <tr class="${prefix}-period-row">
          <td>
            <strong>Previous Arrears (${rangeText})</strong>
            <span class="arr-pill">${arrearInvoices.length}M</span>
          </td>
          <td class="r"><strong>₹${arrearBilledSum.toLocaleString('en-IN')}</strong></td>
          <td class="r" style="color:#047857;font-weight:700;">${arrearPaidSum > 0 ? '₹' + arrearPaidSum.toLocaleString('en-IN') : '—'}</td>
          <td class="r"><strong style="color:#b91c1c;">₹${arrearDueSum.toLocaleString('en-IN')}</strong></td>
        </tr>
        <tr>
          <td colspan="4" class="arr-compact-cell">
            <div class="arr-compact-grid ${colsClass}">
              ${pillsHtml}
            </div>
          </td>
        </tr>
      `;
      return arrearSectionHtml + this.renderDetailedInvoiceRows(currentInvoices, prefix);
    }

    // When 3+ pending arrear months exist on wide 3/A4 (99mm strip), pack older months in a crisp 3-column horizontal grid (cols-3)
    // WITH ALL Fee Heads shown so 9–12 month history cards stay ~82–88mm tall and 3 full slips comfortably fit per A4 page!
    const compactArrearThreshold = prefix === 'g3' ? 3 : 4;
    if (arrearInvoices.length >= compactArrearThreshold) {
      const olderArrears = arrearInvoices.slice(0, arrearInvoices.length - 1);
      const latestArrear = arrearInvoices[arrearInvoices.length - 1];

      if (prefix === 'g3') {
        const olderBilledSum = olderArrears.reduce((s, i) => s + Number(i.finalAmount || 0), 0);
        const olderPaidSum = olderArrears.reduce((s, i) => s + Number((i.paidAmount || 0) + (i.advanceAdjustedAmount || 0)), 0);
        const olderDueSum = olderArrears.reduce((s, i) => s + Number(i.balanceDue || 0), 0);

        const firstPeriod = this.getInvoicePeriodLabel(olderArrears[0]).replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2');
        const lastPeriod = this.getInvoicePeriodLabel(olderArrears[olderArrears.length - 1]).replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2');
        const rangeText = firstPeriod && lastPeriod && firstPeriod !== lastPeriod
          ? `${firstPeriod} – ${lastPeriod}`
          : `${olderArrears.length}M`;

        const boxesHtml = olderArrears.map((inv) => {
          const heads = inv.heads || [];
          const shortPeriod = this.getInvoicePeriodLabel(inv).replace(/(\w{3})\w*\s+20(\d{2})/i, '$1 $2');
          const paidTotal = Number((inv.paidAmount || 0) + (inv.advanceAdjustedAmount || 0));
          const billedTotal = Number(inv.finalAmount || 0);
          const dueTotal = Number(inv.balanceDue || 0);
          const headsLinesHtml = heads.length > 0
            ? heads.map((h, idx) =>
                `<div class="arr-head-line"><span class="arr-h-name">${idx + 1}. ${h.headName}</span><strong class="arr-h-amt">₹${Number(h.amount).toLocaleString('en-IN')}</strong></div>`
              ).join('')
            : `<div class="arr-head-line"><span class="arr-h-name">1. Monthly Fee</span><strong class="arr-h-amt">₹${billedTotal.toLocaleString('en-IN')}</strong></div>`;

          return `
            <div class="arr-head-box">
              <div class="arr-head-top">
                <span class="arr-head-m">${shortPeriod}${paidTotal > 0 ? ` <em class="arr-chip-pd">(Pd ₹${paidTotal.toLocaleString('en-IN')}/${billedTotal.toLocaleString('en-IN')})</em>` : ''}</span>
                <span class="arr-head-vals">₹${dueTotal.toLocaleString('en-IN')}</span>
              </div>
              <div class="arr-head-sub">${headsLinesHtml}</div>
            </div>
          `;
        }).join('');

        const gridColsClass = olderArrears.length >= 3 ? 'cols-3' : 'cols-2';

        const olderSectionHtml = `
          <tr class="g3-period-row">
            <td>
              <strong>Previous Arrears (${rangeText})</strong>
              <span class="arr-pill">${olderArrears.length}M History</span>
            </td>
            <td class="r"><strong>₹${olderBilledSum.toLocaleString('en-IN')}</strong></td>
            <td class="r" style="color:#047857;font-weight:700;">${olderPaidSum > 0 ? '₹' + olderPaidSum.toLocaleString('en-IN') : '—'}</td>
            <td class="r"><strong style="color:#b91c1c;">₹${olderDueSum.toLocaleString('en-IN')}</strong></td>
          </tr>
          <tr>
            <td colspan="4" class="arr-compact-cell">
              <div class="arr-compact-grid ${gridColsClass}">
                ${boxesHtml}
              </div>
            </td>
          </tr>
        `;
        return olderSectionHtml + this.renderDetailedInvoiceRows([latestArrear, ...currentInvoices], 'g3', true);
      }

      const olderRowsHtml = olderArrears.map((inv) => {
        const heads = inv.heads || [];
        const periodLabel = this.getInvoicePeriodLabel(inv);
        const paidTotal = Number((inv.paidAmount || 0) + (inv.advanceAdjustedAmount || 0));
        const paidOrAdv = paidTotal > 0 ? '₹' + paidTotal.toLocaleString('en-IN') : '—';
        const headsSummary = heads.map((h, idx) => `${idx + 1}. ${h.headName} ₹${Number(h.amount).toLocaleString('en-IN')}`).join(' • ');

        return `
          <tr class="${prefix}-single-row">
            <td>
              <strong>${periodLabel}</strong> <span class="arr-pill">Arrear</span>
              ${headsSummary ? `<div class="${prefix}-single-head-sub">${headsSummary}</div>` : ''}
            </td>
            <td class="r" style="vertical-align:middle;"><strong>₹${Number(inv.finalAmount).toLocaleString('en-IN')}</strong></td>
            <td class="r" style="vertical-align:middle;color:${paidTotal > 0 ? '#047857' : '#94a3b8'};font-weight:${paidTotal > 0 ? '700' : '400'};">${paidOrAdv}</td>
            <td class="r" style="vertical-align:middle;"><strong style="color:#b91c1c;">₹${Number(inv.balanceDue).toLocaleString('en-IN')}</strong></td>
          </tr>
        `;
      }).join('');

      return olderRowsHtml + this.renderDetailedInvoiceRows([latestArrear, ...currentInvoices], prefix);
    }

    return this.renderDetailedInvoiceRows(list, prefix, prefix === 'g3' && list.length >= 2);
  }

  private renderDetailedInvoiceRows(
    detailInvoices: BulkDueSlipItem['invoices'],
    prefix: 'g3' | 'g4',
    compactInlineHeads = false
  ): string {
    return (detailInvoices || []).map((inv) => {
      const heads = inv.heads || [];
      const periodLabel = this.getInvoicePeriodLabel(inv);
      const paidTotal = Number((inv.paidAmount || 0) + (inv.advanceAdjustedAmount || 0));
      const paidOrAdv = paidTotal > 0 ? '₹' + paidTotal.toLocaleString('en-IN') : '—';

      if (heads.length > 1) {
        if (compactInlineHeads && prefix === 'g3') {
          const headsLinesHtml = heads.map((h, hIdx) =>
            `<div class="g3-head-line"><span class="g3-hl-name">${hIdx + 1}. ${h.headName}</span><strong class="g3-hl-amt">₹${Number(h.amount).toLocaleString('en-IN')}</strong></div>`
          ).join('');
          return `
            <tr class="${prefix}-single-row">
              <td>
                <strong>${periodLabel}</strong> ${inv.isArrear ? '<span class="arr-pill">Arrear</span>' : ''}
                <div class="${prefix}-single-head-sub">${headsLinesHtml}</div>
              </td>
              <td class="r" style="vertical-align:middle;"><strong>₹${Number(inv.finalAmount).toLocaleString('en-IN')}</strong></td>
              <td class="r" style="vertical-align:middle;color:${paidTotal > 0 ? '#047857' : '#94a3b8'};font-weight:${paidTotal > 0 ? '700' : '400'};">${paidOrAdv}</td>
              <td class="r" style="vertical-align:middle;"><strong style="color:#b91c1c;">₹${Number(inv.balanceDue).toLocaleString('en-IN')}</strong></td>
            </tr>
          `;
        }

        const headRows = heads.map((h, hIdx) => `
          <tr class="${prefix}-head-row">
            <td class="${prefix}-head-name-td">&nbsp;&nbsp;${hIdx + 1}. ${h.headName}</td>
            <td class="r ${prefix}-head-amt-td">₹${Number(h.amount).toLocaleString('en-IN')}</td>
            <td class="r ${prefix}-dim-td">—</td>
            <td class="r ${prefix}-dim-td">—</td>
          </tr>
        `).join('');

        return `
          <tr class="${prefix}-period-row">
            <td colspan="4">
              <strong>${periodLabel}</strong> ${inv.isArrear ? '<span class="arr-pill">Arrear</span>' : ''}
            </td>
          </tr>
          ${headRows}
          <tr class="${prefix}-subtotal-row">
            <td class="${prefix}-subtotal-lbl"><em>${periodLabel} Total:</em></td>
            <td class="r ${prefix}-subtotal-billed"><strong>₹${Number(inv.finalAmount).toLocaleString('en-IN')}</strong></td>
            <td class="r">${paidOrAdv}</td>
            <td class="r"><strong style="color:#b91c1c;">₹${Number(inv.balanceDue).toLocaleString('en-IN')}</strong></td>
          </tr>
        `;
      } else if (heads.length === 1) {
        return `
          <tr class="${prefix}-single-row">
            <td>
              <strong>${periodLabel}</strong> ${inv.isArrear ? '<span class="arr-pill">Arrear</span>' : ''}
              <div class="${prefix}-single-head-sub">1. ${heads[0].headName}</div>
            </td>
            <td class="r" style="vertical-align:middle;"><strong>₹${Number(heads[0].amount || inv.finalAmount).toLocaleString('en-IN')}</strong></td>
            <td class="r" style="vertical-align:middle;">${paidOrAdv}</td>
            <td class="r" style="vertical-align:middle;"><strong style="color:#b91c1c;">₹${Number(inv.balanceDue).toLocaleString('en-IN')}</strong></td>
          </tr>
        `;
      } else {
        return `
          <tr class="${prefix}-single-row">
            <td>
              <strong>${periodLabel}</strong> ${inv.isArrear ? '<span class="arr-pill">Arrear</span>' : ''}
            </td>
            <td class="r" style="vertical-align:middle;"><strong>₹${Number(inv.finalAmount).toLocaleString('en-IN')}</strong></td>
            <td class="r" style="vertical-align:middle;">${paidOrAdv}</td>
            <td class="r" style="vertical-align:middle;"><strong style="color:#b91c1c;">₹${Number(inv.balanceDue).toLocaleString('en-IN')}</strong></td>
          </tr>
        `;
      }
    }).join('');
  }

  private renderGrid4DueSlipCard(slip: BulkDueSlipItem, meta: any): string {
    const rowsHtml = this.renderDueSlipInvoiceRows(slip.invoices, 'g4', meta.showFeeHeadsDetail !== false);

    return `
      <div class="slip-card card-grid-4">
        <div>
          <div class="grid4-header">
            <div class="grid4-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="grid4-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="grid4-inst-info">
                <div class="grid4-inst-name">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="grid4-inst-sub">Campus: ${meta.branchName}</div>` : ''}
                ${meta.phone ? `<div class="grid4-inst-contact">📞 ${meta.phone}</div>` : ''}
              </div>
            </div>
            <div class="grid4-badge">
              <span class="g4-badge-title">DEMAND BILL</span>
              <span class="g4-badge-hi">मांग पर्ची</span>
            </div>
          </div>

          <div class="grid4-meta-grid">
            <div><span class="lbl">Student:</span> <strong>${slip.studentName}</strong> (R: ${slip.rollNumber || '—'})</div>
            <div><span class="lbl">Class/Sec:</span> <strong>${slip.className || 'N/A'}${slip.sectionName ? '-' + slip.sectionName : ''}${slip.batchName ? ' (' + slip.batchName + ')' : ''}</strong></div>
            <div><span class="lbl">Adm No:</span> <strong>${slip.admissionNumber || '—'}</strong></div>
            <div><span class="lbl">Cycle:</span> <strong>${slip.periodLabel}</strong></div>
            <div><span class="lbl">Parent:</span> <strong>${slip.parentName || '—'}</strong></div>
            <div><span class="lbl">Mobile:</span> <strong>${slip.parentPhone || '—'}</strong></div>
          </div>

          <table class="grid4-table">
            <thead>
              <tr>
                <th style="width: 52%;">Fee Particulars / Heads</th>
                <th class="r" style="width: 16%;">Billed</th>
                <th class="r" style="width: 14%;">Paid</th>
                <th class="r" style="width: 18%;">Net Due</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="grid4-due-banner">
            <span class="g4-due-lbl">TOTAL BALANCE DUE (कुल देय बकाया):</span>
            <span class="g4-due-amount">₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
          ${meta.groupSiblingsFirst !== false ? this.renderSiblingFamilyNoteHtml(slip, true) : ''}
        </div>

        <div class="grid4-footer">
          <div class="grid4-notice">
            <div class="g4-note">कृपया देय तिथि से पूर्व शुल्क जमा कराएं।</div>
            <div class="g4-date">Printed (IST): ${meta.nowIstStr}</div>
          </div>
          ${slip.qrDataUrl ? `
            <div class="grid4-qr">
              <img src="${slip.qrDataUrl}" class="g4-qr-img" alt="UPI QR" />
              <span class="g4-qr-txt">Scan UPI to Pay</span>
            </div>
          ` : ''}
          <div class="grid4-sig">
            ${meta.sigUrl ? `<img src="${meta.sigUrl}" style="max-height:20px;display:block;margin:0 auto 1px;" alt="Sign" onerror="this.style.display='none'" />` : ''}
            <div class="g4-sig-line">${meta.authorityName}</div>
            <div class="g4-sig-sub">Auth Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid8DueSlipCard(slip: BulkDueSlipItem, meta: any): string {
    const arrearsTotal = slip.invoices.filter(i => i.isArrear).reduce((acc, curr) => acc + (curr.balanceDue || 0), 0);

    return `
      <div class="slip-card card-grid-8">
        <div>
          <div class="grid8-header">
            <div class="g8-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g8-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g8-inst-info">
                <div class="g8-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="g8-branch">Campus: ${meta.branchName}</div>` : ''}
              </div>
            </div>
            <div class="g8-badge">FEE DEMAND SLIP (मांग पर्ची)</div>
          </div>

          <div class="grid8-info">
            <div class="g8-row">
              <span><strong>${slip.studentName}</strong> (Roll: ${slip.rollNumber || '—'}, Adm: ${slip.admissionNumber || '—'})</span>
              <span>Class: <strong>${slip.className || 'N/A'}${slip.sectionName ? '-' + slip.sectionName : ''}</strong></span>
            </div>
            <div class="g8-row">
              <span>Parent: ${slip.parentName || '—'} (📞 ${slip.parentPhone || '—'})</span>
              <span>Cycle: <strong>${slip.periodLabel}</strong></span>
            </div>
          </div>

          <div class="grid8-summary">
            <div class="g8-stat"><span>Billed:</span> <strong>₹${Number(slip.totalInvoiced).toLocaleString('en-IN')}</strong></div>
            ${arrearsTotal > 0 ? `<div class="g8-stat" style="color:#c2410c;"><span>Arrears:</span> <strong>₹${Number(arrearsTotal).toLocaleString('en-IN')}</strong></div>` : ''}
            <div class="g8-stat"><span>Paid:</span> <strong>₹${Number(slip.paidAmount + slip.advanceAdjusted).toLocaleString('en-IN')}</strong></div>
            <div class="g8-net-due">
              <span>NET DUE:</span>
              <strong>₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          ${meta.groupSiblingsFirst !== false ? this.renderSiblingFamilyNoteHtml(slip, 'ultra') : ''}
        </div>

        <div class="grid8-footer">
          <div class="g8-foot-left">
            <span>Pay before due date to avoid late fine • IST: ${meta.nowIstStr}</span>
          </div>
          ${slip.qrDataUrl ? `
            <div class="grid8-qr">
              <img src="${slip.qrDataUrl}" class="g8-qr-img" alt="QR" />
              <span>Scan UPI</span>
            </div>
          ` : ''}
          <div class="grid8-sig">
            <div class="g8-sig-line">Auth. Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid3DueSlipCard(slip: BulkDueSlipItem, meta: any): string {
    const rowsHtml = this.renderDueSlipInvoiceRows(slip.invoices, 'g3', meta.showFeeHeadsDetail !== false);

    return `
      <div class="slip-card card-grid-3">
        <div>
          <div class="g3-header">
            <div class="g3-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g3-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g3-inst-info">
                <div class="g3-inst-name">${meta.instituteName}</div>
                <div class="g3-inst-meta">${meta.branchName ? 'Campus: ' + meta.branchName : ''} ${meta.phone ? '• 📞 ' + meta.phone : ''} ${meta.address ? '• ' + meta.address : ''}</div>
              </div>
            </div>
            <div class="g3-badge">
              <span class="g3-badge-title">FEE DEMAND BILL</span>
              <span class="g3-badge-hi">मांग पर्ची</span>
            </div>
          </div>

          <div class="g3-meta-grid">
            <div><span class="lbl">Student:</span> <strong>${slip.studentName}</strong> (R: ${slip.rollNumber || '—'} • Adm: ${slip.admissionNumber || '—'})</div>
            <div><span class="lbl">Class:</span> <strong>${slip.className || 'N/A'}${slip.sectionName ? ' - ' + slip.sectionName : ''}${slip.batchName ? ' (' + slip.batchName + ')' : ''}</strong> • Cycle: <strong>${slip.periodLabel}</strong></div>
            <div><span class="lbl">Parent:</span> <strong>${slip.parentName || '—'}</strong> (${slip.parentPhone || 'No Phone'})</div>
            <div><span class="lbl">Printed (IST):</span> ${meta.nowIstStr}</div>
          </div>

          <table class="g3-table">
            <thead>
              <tr>
                <th style="width: 52%;">Fee Particulars / Heads</th>
                <th class="r" style="width: 16%;">Billed</th>
                <th class="r" style="width: 14%;">Paid</th>
                <th class="r" style="width: 18%;">Net Due</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="g3-due-banner">
            <span class="g3-due-lbl">TOTAL BALANCE DUE (कुल देय बकाया):</span>
            <span class="g3-due-amount">₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>
          ${meta.groupSiblingsFirst !== false ? this.renderSiblingFamilyNoteHtml(slip, true) : ''}
        </div>

        <div class="g3-footer">
          <div class="g3-notice">
            <div class="g3-note">कृपया देय तिथि से पूर्व विद्यालय/संस्थान कार्यालय या UPI द्वारा शुल्क जमा कराएं।</div>
            <div class="g3-date">Official Fee Demand Slip • ${meta.nowIstStr}</div>
          </div>
          ${slip.qrDataUrl ? `
            <div class="g3-qr">
              <img src="${slip.qrDataUrl}" class="g3-qr-img" alt="UPI QR" />
              <span class="g3-qr-txt">Scan UPI</span>
            </div>
          ` : ''}
          <div class="g3-sig">
            ${meta.sigUrl ? `<img src="${meta.sigUrl}" style="max-height:18px;display:block;margin:0 auto 1px;" alt="Sign" onerror="this.style.display='none'" />` : ''}
            <div class="g3-sig-line">${meta.authorityName}</div>
            <div class="g3-sig-sub">Auth Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid10DueSlipCard(slip: BulkDueSlipItem, meta: any): string {
    const arrearsTotal = slip.invoices.filter(i => i.isArrear).reduce((acc, curr) => acc + (curr.balanceDue || 0), 0);

    return `
      <div class="slip-card card-grid-10">
        <div class="g10-top">
          <div class="g10-header">
            <div class="g10-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g10-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g10-inst-info">
                <div class="g10-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="g10-branch">Campus: ${meta.branchName}</div>` : ''}
              </div>
            </div>
            <div class="g10-badge">FEE DEMAND SLIP (मांग पर्ची)</div>
          </div>

          <div class="g10-info">
            <div class="g10-row">
              <span class="g10-st-name"><strong>${slip.studentName}</strong> (R: ${slip.rollNumber || '—'}, Adm: ${slip.admissionNumber || '—'})</span>
              <span class="g10-cls">Class: <strong>${slip.className || 'N/A'}${slip.sectionName ? '-' + slip.sectionName : ''}</strong></span>
            </div>
            <div class="g10-row g10-sub-row">
              <span>Parent: ${slip.parentName || '—'} (📞 ${slip.parentPhone || '—'})</span>
              <span>Cycle: <strong>${slip.periodLabel}</strong></span>
            </div>
          </div>

          <div class="g10-summary">
            <div class="g10-stat"><span>Billed:</span> <strong>₹${Number(slip.totalInvoiced).toLocaleString('en-IN')}</strong></div>
            ${arrearsTotal > 0 ? `<div class="g10-stat" style="color:#c2410c;"><span>Arrears:</span> <strong>₹${Number(arrearsTotal).toLocaleString('en-IN')}</strong></div>` : ''}
            <div class="g10-stat"><span>Paid:</span> <strong>₹${Number(slip.paidAmount + slip.advanceAdjusted).toLocaleString('en-IN')}</strong></div>
            <div class="g10-net-due">
              <span>NET DUE:</span>
              <strong>₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          ${meta.groupSiblingsFirst !== false ? this.renderSiblingFamilyNoteHtml(slip, 'ultra') : ''}
        </div>

        <div class="g10-footer">
          <div class="g10-foot-left">
            <span>Pay before due date to avoid late fine • IST: ${meta.nowIstStr}</span>
          </div>
          ${slip.qrDataUrl ? `
            <div class="g10-qr">
              <img src="${slip.qrDataUrl}" class="g10-qr-img" alt="QR" />
              <span>Scan UPI</span>
            </div>
          ` : ''}
          <div class="g10-sig">
            <div class="g10-sig-line">Auth. Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid12DueSlipCard(slip: BulkDueSlipItem, meta: any): string {
    const arrearsTotal = slip.invoices.filter(i => i.isArrear).reduce((acc, curr) => acc + (curr.balanceDue || 0), 0);

    return `
      <div class="slip-card card-grid-12">
        <div class="g12-top">
          <div class="g12-header">
            <div class="g12-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g12-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g12-inst-info">
                <div class="g12-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="g12-branch">${meta.branchName}</div>` : ''}
              </div>
            </div>
            <div class="g12-badge">DEMAND SLIP</div>
          </div>

          <div class="g12-info">
            <div class="g12-row">
              <span class="g12-st-name"><strong>${slip.studentName}</strong> (R: ${slip.rollNumber || '—'})</span>
              <span class="g12-cls">Class: <strong>${slip.className || 'N/A'}${slip.sectionName ? '-' + slip.sectionName : ''}</strong></span>
            </div>
            <div class="g12-row g12-sub-row">
              <span>Adm: <strong>${slip.admissionNumber || '—'}</strong> • Parent: ${slip.parentName || '—'}</span>
              <span>📞 ${slip.parentPhone || '—'}</span>
            </div>
          </div>

          <div class="g12-summary">
            <div class="g12-stat"><span>Cycle:</span> <strong>${slip.periodLabel}</strong></div>
            <div class="g12-stat"><span>Billed:</span> <strong>₹${Number(slip.totalInvoiced).toLocaleString('en-IN')}</strong></div>
            ${arrearsTotal > 0 ? `<div class="g12-stat" style="color:#c2410c;"><span>Arr:</span> <strong>₹${Number(arrearsTotal).toLocaleString('en-IN')}</strong></div>` : ''}
            <div class="g12-stat"><span>Paid:</span> <strong>₹${Number(slip.paidAmount + slip.advanceAdjusted).toLocaleString('en-IN')}</strong></div>
            <div class="g12-net-due">
              <span>DUE:</span>
              <strong>₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          ${meta.groupSiblingsFirst !== false ? this.renderSiblingFamilyNoteHtml(slip, 'ultra') : ''}
        </div>

        <div class="g12-footer">
          <div class="g12-foot-left">
            <span>Pay before due date • IST: ${meta.nowIstStr}</span>
          </div>
          ${slip.qrDataUrl ? `
            <div class="g12-qr">
              <img src="${slip.qrDataUrl}" class="g12-qr-img" alt="QR" />
              <span>UPI Pay</span>
            </div>
          ` : ''}
          <div class="g12-sig">
            <div class="g12-sig-line">Auth. Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private groupItemsByClass<T extends { className?: string; sectionName?: string }>(
    items: T[],
    enabled: boolean
  ): Array<{ label: string; items: T[] }> {
    if (!enabled) {
      return [{ label: '', items }];
    }
    const groups = new Map<string, T[]>();
    for (const item of items) {
      const cls = (item.className || 'General').trim();
      const sec = (item.sectionName || '').trim();
      const label = sec ? `${cls} - ${sec}` : cls;
      if (!groups.has(label)) {
        groups.set(label, []);
      }
      groups.get(label)!.push(item);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
      .map(([label, grpItems]) => ({ label, items: grpItems }));
  }

  private renderClassGroupBanner(label: string, count: number, periodLabel: string, mini = false): string {
    if (!label) return '';
    return `
      <div class="class-group-banner ${mini ? 'mini' : ''}">
        <span class="cgb-left">🏫 Class: <strong>${label}</strong></span>
        <span class="cgb-mid">Total Students: <strong>${count}</strong></span>
        ${periodLabel ? `<span class="cgb-right">${periodLabel}</span>` : ''}
      </div>
    `;
  }

  private renderSummaryFullA4DueSlipCard(slip: BulkDueSlipItem, meta: any, rowsPerPage: 10 | 12): string {
    const arrearsInvs = (slip.invoices || []).filter(i => i.isArrear && (i.balanceDue || 0) > 0);
    const currentInvs = (slip.invoices || []).filter(i => !i.isArrear && (i.balanceDue || 0) > 0);
    const arrearsDue = arrearsInvs.reduce((sum, i) => sum + (Number(i.balanceDue) || 0), 0);
    const currentDue = currentInvs.reduce((sum, i) => sum + (Number(i.balanceDue) || 0), 0);
    const arrearsLabel = arrearsInvs.length > 0
      ? `Previous Arrears (${arrearsInvs.length} ${arrearsInvs.length === 1 ? 'Mo' : 'Mos'})`
      : 'Previous Arrears';
    const currentLabel = meta.periodLabel ? `Current (${meta.periodLabel})` : (slip.periodLabel || 'Current Month');

    const sibsWithDues = meta.groupSiblingsFirst !== false
      ? (slip.siblingsInfo || []).filter(s => s.balanceDue > 0)
      : [];
    const sibLine = sibsWithDues.length > 0
      ? (() => {
        const sibText = sibsWithDues
          .map(sb => `${sb.studentName}${sb.className ? ' (' + sb.className + ')' : ''}: ₹${Number(sb.balanceDue).toLocaleString('en-IN')}`)
          .join(', ');
        const famTot = Number(slip.familyTotalDue || (slip.totalBalanceDue + sibsWithDues.reduce((a, b) => a + b.balanceDue, 0))).toLocaleString('en-IN');
        return `<div class="sum-sib-line"><span>👨‍👩‍👧 ${sibText}</span><strong>Fam: ₹${famTot}</strong></div>`;
      })()
      : '';

    const isTwelve = rowsPerPage === 12;
    return `
      <div class="sum-a4-card ${isTwelve ? 'sum-12' : 'sum-10'}">
        <div class="sum-card-top">
          <div class="sum-hdr">
            <div class="sum-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="sum-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="sum-inst-wrap">
                <div class="sum-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="sum-branch">${meta.branchName}</div>` : ''}
              </div>
            </div>
            <span class="sum-badge">DEMAND SLIP</span>
          </div>

          <div class="sum-student">
            <div class="sum-st-row">
              <span class="sum-st-name">${slip.studentName} <span class="sum-meta-muted">(R:${slip.rollNumber || '—'} • ${slip.admissionNumber || '—'})</span></span>
              <span class="sum-cls-chip">${slip.className || 'N/A'}${slip.sectionName ? '-' + slip.sectionName : ''}</span>
            </div>
            <div class="sum-st-row sum-parent-row">
              <span>Parent: ${slip.parentName || '—'}</span>
              <span>📞 ${slip.parentPhone || '—'}</span>
            </div>
          </div>

          <div class="sum-dues-box">
            <div class="sum-due-col">
              <span class="sd-lbl">${arrearsLabel}</span>
              <strong class="sd-val sd-arr">₹${arrearsDue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>
            </div>
            <div class="sum-due-plus">+</div>
            <div class="sum-due-col">
              <span class="sd-lbl">${currentLabel}</span>
              <strong class="sd-val sd-cur">₹${currentDue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>
            </div>
            <div class="sum-due-eq">=</div>
            <div class="sum-due-total">
              <span class="sd-tot-lbl">NET DUE (कुल बकाया)</span>
              <strong class="sd-tot-val">₹${Number(slip.totalBalanceDue).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>
            </div>
          </div>
          ${sibLine}
        </div>

        <div class="sum-card-bot">
          <div class="sum-office-note">
            <span>For full month-wise fee history, please visit school office. (पूर्ण विवरण हेतु विद्यालय कार्यालय में संपर्क करें)</span>
            <span class="sum-date-stamp">IST: ${meta.nowIstStr}</span>
          </div>
          ${slip.qrDataUrl ? `
            <div class="sum-qr-wrap">
              <img src="${slip.qrDataUrl}" class="sum-qr-img" alt="UPI" />
            </div>
          ` : ''}
          <div class="sum-sig-wrap">
            <div class="sum-sig-line">Auth. Sign</div>
          </div>
        </div>
      </div>
    `;
  }

  private estimateDueSlipHeightMm(slip: BulkDueSlipItem, layout: string): number {
    if (layout === 'summary_ten_per_page') return 51;
    if (layout === 'summary_twelve_per_page') return 42.5;
    if (layout === 'eight_per_page') return 48;
    if (layout === 'ten_per_page') return 42;
    if (layout === 'twelve_per_page') return 36;

    const invs = slip.invoices || [];
    const arrearCount = invs.filter(i => i.isArrear).length;
    const currentInvs = invs.filter(i => !i.isArrear);
    const sibs = (slip.siblingsInfo || []).filter(s => s.balanceDue > 0).length;

    if (layout === 'three_per_page') {
      // Realistic height estimator matching actual Chrome A4 print height in mm (including 10.8px heads & cut divider)
      const showHeads = this.filterForm?.get('showFeeHeadsDetail')?.value !== false;
      const includeSibs = this.filterForm?.get('groupSiblingsFirst')?.value !== false;
      let h = 44; // header + 2-row meta + table thead + due banner + footer + borders + cut divider

      if (!showHeads && arrearCount >= 2) {
        h += 6.5 + Math.ceil(arrearCount / 5) * 6.5;
        for (const cur of currentInvs) {
          const heads = cur.heads?.length || 0;
          h += 5.5 + (heads > 1 ? 5.5 : 0) + Math.max(1, heads) * 4.5;
        }
      } else if (arrearCount >= 3) {
        const older = invs.filter(i => i.isArrear).slice(0, arrearCount - 1);
        h += 6.5; // Previous Arrears banner row
        for (let idx = 0; idx < older.length; idx += 3) {
          const slice = older.slice(idx, idx + 3);
          const maxBoxLines = slice.reduce((mx, inv) => {
            const boxLines = (inv.heads || []).reduce((s, hd) => s + ((hd.headName || '').length > 24 ? 2 : 1), 0);
            return Math.max(mx, Math.max(1, boxLines));
          }, 1);
          h += 5.8 + maxBoxLines * 3.8;
        }
        const tailInvs = [invs.filter(i => i.isArrear)[arrearCount - 1], ...currentInvs].filter(Boolean);
        for (const cur of tailInvs) {
          const lines = Math.max(1, cur.heads?.length || 1);
          h += 5.5 + lines * 4.2;
        }
      } else if (invs.length >= 2) {
        for (const inv of invs) {
          const lines = Math.max(1, inv.heads?.length || 1);
          h += 5.5 + lines * 4.2;
        }
      } else {
        for (const cur of invs) {
          const heads = Math.max(1, cur.heads?.length || 1);
          h += 12 + heads * 5.2;
        }
      }

      if (includeSibs && sibs > 0) {
        h += 12 + sibs * 5.2;
      }
      return Math.max(70, Math.round(h * 10) / 10);
    }

    if (layout === 'four_per_page') {
      let h = 52;
      if (arrearCount >= 3) h += 6.5 + Math.ceil(arrearCount / 4) * 5.4;
      else h += arrearCount * 6.5;
      for (const cur of currentInvs) {
        const heads = cur.heads?.length || 0;
        h += heads > 1 ? (5 + heads * 4 + 4.5) : 7;
      }
      if (sibs > 0) h += 10.5 + sibs * 5;
      return Math.max(78, h);
    }

    // two_per_page detailed
    let h = 68;
    h += invs.length * 6;
    for (const inv of invs) h += (inv.heads?.length || 0) * 3.5;
    if (sibs > 0) h += 18 + sibs * 28;
    return Math.max(108, h);
  }

  private estimateReceiptHeightMm(rcp: BulkReceiptItem, layout: string): number {
    if (layout === 'eight_per_page') return 45;
    if (layout === 'ten_per_page' || layout === 'summary_ten_per_page') return 41;
    if (layout === 'twelve_per_page' || layout === 'summary_twelve_per_page') return 35;
    if (layout === 'three_per_page') return 66;
    if (layout === 'four_per_page') return 80;
    return 115; // two_per_page
  }

  private escapeAttr(val: string): string {
    return String(val || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private orderWithSiblingsAdjacent<T extends { studentId?: string; familyGroupKey?: string; siblingsInfo?: any[] }>(list: T[]): T[] {
    if (!list || list.length <= 1) return list;
    const byId = new Map<string, number>();
    list.forEach((item, idx) => {
      if (item.studentId) byId.set(item.studentId, idx);
    });
    const used = new Array<boolean>(list.length).fill(false);
    const ordered: T[] = [];

    for (let i = 0; i < list.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      const anchor = list[i];
      ordered.push(anchor);

      // Pair any sibling matching via siblingsInfo or same familyGroupKey right next to anchor
      const sibIds = new Set<string>();
      for (const s of anchor.siblingsInfo || []) {
        if (s?.studentId) sibIds.add(s.studentId);
      }
      for (let j = i + 1; j < list.length; j++) {
        if (used[j]) continue;
        const cand = list[j];
        const sameKey = !!anchor.familyGroupKey && !!cand.familyGroupKey && anchor.familyGroupKey === cand.familyGroupKey;
        const inInfo = !!cand.studentId && sibIds.has(cand.studentId);
        if (sameKey || inInfo) {
          used[j] = true;
          ordered.push(cand);
        }
      }
    }
    return ordered;
  }

  private packContinuousPrintPages<T extends { studentId?: string; className?: string; sectionName?: string; familyGroupKey?: string; siblingsInfo?: any[] }>(
    items: T[],
    cfg: {
      groupClassWise: boolean;
      fallbackClassLabel: string;
      periodLabel: string;
      cols: 1 | 2;
      maxRowsPerPage: number;
      miniBanner: boolean;
      bannerHeightMm: number;
      dividerHeightMm: number;
      dividerHtml: string;
      pageClassName?: string;
      itemNoun: string;
      keepSiblingsAdjacent?: boolean;
      mergeCrossClassForPrint?: boolean;
      singleContinuousFlow?: boolean;
      estimateItemHeightMm: (item: T) => number;
      renderRow: (rowItems: T[]) => string;
    }
  ): string {
    // When Group Siblings Together is active, keep siblings adjacent; when unchecked, print strictly individually in class/order
    const orderedItems = cfg.keepSiblingsAdjacent ? this.orderWithSiblingsAdjacent(items) : items;

    // Continuous + Gap-Filling Bin-Packer (used by 3 Students / A4):
    // Respects Group Class-Wise & Sibling Grouping (checked or unchecked) AND fills empty A4 gaps automatically
    // by looking ahead for fitting cards within the active class/stream so half-empty A4 pages never happen!
    if (cfg.singleContinuousFlow && cfg.cols === 1) {
      const grouped = this.groupItemsByClass(orderedItems, cfg.groupClassWise);
      const flatPool: Array<{
        item: T;
        heightMm: number;
        classKey: string;
        classLabel: string;
        classTotal: number;
        familyKey: string;
      }> = [];

      for (const grp of grouped) {
        const orderedGrpItems = cfg.keepSiblingsAdjacent ? this.orderWithSiblingsAdjacent(grp.items) : grp.items;
        const classLabel = grp.label || cfg.fallbackClassLabel || '';
        const classKey = cfg.groupClassWise ? (classLabel || '__ALL__') : '__ALL__';
        for (const item of orderedGrpItems) {
          flatPool.push({
            item,
            heightMm: cfg.estimateItemHeightMm(item),
            classKey,
            classLabel,
            classTotal: orderedGrpItems.length,
            familyKey: cfg.keepSiblingsAdjacent ? (item.familyGroupKey || item.studentId || '') : (item.studentId || '')
          });
        }
      }

      const maxPageHeightMm = 278; // 297mm A4 - 12mm @page margins - 7mm safety buffer for gap-filling order
      const ribbonHeightMm = 6;
      const flatFlowEntries: Array<{ item: T; classBannerHtml: string }> = [];
      const placed = new Array<boolean>(flatPool.length).fill(false);
      let remainingCount = flatPool.length;
      const bannerShownForClass = new Set<string>();

      while (remainingCount > 0) {
        let usedMm = 0;
        let itemsOnVirtualPage = 0;

        while (remainingCount > 0) {
          const firstUnplacedIdx = placed.findIndex(p => !p);
          if (firstUnplacedIdx < 0) break;

          const activeClassKey = flatPool[firstUnplacedIdx].classKey;
          const remainingMm = maxPageHeightMm - usedMm;
          let chosenIdx = -1;

          if (itemsOnVirtualPage === 0) {
            chosenIdx = firstUnplacedIdx;
          } else {
            for (let scan = firstUnplacedIdx; scan < flatPool.length; scan++) {
              if (placed[scan]) continue;
              const cand = flatPool[scan];
              if (cfg.groupClassWise && cand.classKey !== activeClassKey) {
                break;
              }
              const needsRibbon = cfg.groupClassWise && !!cand.classLabel && !bannerShownForClass.has(cand.classKey);
              const neededMm = cand.heightMm + (needsRibbon ? ribbonHeightMm : 0);
              if (neededMm <= remainingMm) {
                chosenIdx = scan;
                break;
              }
            }
            if (chosenIdx < 0) {
              break;
            }
          }

          const chosen = flatPool[chosenIdx];
          placed[chosenIdx] = true;
          remainingCount--;

          let classBannerHtml = '';
          if (cfg.groupClassWise && chosen.classLabel && !bannerShownForClass.has(chosen.classKey)) {
            bannerShownForClass.add(chosen.classKey);
            classBannerHtml = `<div class="class-inline-ribbon"><span>🏫 <strong>${chosen.classLabel}</strong> &bull; ${chosen.classTotal} ${cfg.itemNoun}</span><span>${cfg.periodLabel || ''}</span></div>`;
            usedMm += ribbonHeightMm;
          }

          flatFlowEntries.push({
            item: chosen.item,
            classBannerHtml
          });
          itemsOnVirtualPage++;
          usedMm += chosen.heightMm;

          if (cfg.keepSiblingsAdjacent && chosen.familyKey) {
            for (let sibScan = chosenIdx + 1; sibScan < flatPool.length; sibScan++) {
              if (placed[sibScan]) continue;
              const sibCand = flatPool[sibScan];
              if (sibCand.classKey !== chosen.classKey || sibCand.familyKey !== chosen.familyKey) continue;
              if (usedMm + sibCand.heightMm <= maxPageHeightMm) {
                placed[sibScan] = true;
                remainingCount--;
                flatFlowEntries.push({ item: sibCand.item, classBannerHtml: '' });
                itemsOnVirtualPage++;
                usedMm += sibCand.heightMm;
              } else {
                break;
              }
            }
          }

          if (maxPageHeightMm - usedMm < 58) {
            break;
          }
        }
      }

      // Render inside ONE continuous un-broken stream (ZERO .a4-page forced breaks!) so Chrome never strands 1 spilled card alone!
      const rowsHtml = flatFlowEntries.map((entry, idx) => {
        const isLast = idx === flatFlowEntries.length - 1;
        return `
          <tr class="print-flow-row">
            <td>
              ${entry.classBannerHtml}
              ${cfg.renderRow([entry.item])}
              ${!isLast ? cfg.dividerHtml : ''}
            </td>
          </tr>
        `;
      }).join('');

      return `
        <div class="a4-flow-page">
          <table class="print-flow-table flow-3-continuous ${cfg.pageClassName || ''}">
            <tbody class="print-flow-tbody">
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      `;
    }

    let groups: Array<{ label: string; items: T[] }>;
    if (cfg.mergeCrossClassForPrint && cfg.groupClassWise) {
      const combinedLabel = Array.from(
        new Set(orderedItems.map(x => [x.className, x.sectionName].filter(Boolean).join(' - ')).filter(Boolean))
      ).join(', ') || cfg.fallbackClassLabel;
      groups = [{ label: combinedLabel, items: orderedItems }];
    } else {
      groups = this.groupItemsByClass(orderedItems, cfg.groupClassWise).map(g => ({
        label: g.label,
        items: cfg.keepSiblingsAdjacent ? this.orderWithSiblingsAdjacent(g.items) : g.items
      }));
    }

    // Native HTML Table + Repeating <thead> flow:
    // Chrome handles real printer hardware margins (A4 / Letter / Inkjet / Laser) dynamically,
    // repeats the Class Header at the top of every physical page, fills spaces across classes,
    // and NEVER isolates 1 trailing slip alone onto a blank spillover page!
    const tablesHtml = groups.map((grp, gIdx) => {
      const grpTotal = grp.items.length;
      const rows: T[][] = [];
      for (let i = 0; i < grpTotal; i += cfg.cols) {
        rows.push(grp.items.slice(i, i + cfg.cols));
      }

      const classLabel = grp.label || cfg.fallbackClassLabel ||
        Array.from(new Set(grp.items.map(x => [x.className, x.sectionName].filter(Boolean).join(' - ')).filter(Boolean))).join(', ');

      const bannerHtml = classLabel
        ? this.renderClassGroupBanner(classLabel, grpTotal, cfg.periodLabel || '', cfg.miniBanner)
        : '';

      const rowsHtml = rows.map((rowItems, rIdx) => {
        const isLastInGroup = rIdx === rows.length - 1;
        const isVeryLast = isLastInGroup && gIdx === groups.length - 1;
        const tailHtml = !isLastInGroup ? cfg.dividerHtml : (!isVeryLast ? '<div class="flow-group-spacer"></div>' : '');
        return `
          <tr class="print-flow-row">
            <td>
              ${cfg.renderRow(rowItems)}
              ${tailHtml}
            </td>
          </tr>
        `;
      }).join('');

      return `
        <table class="print-flow-table ${cfg.pageClassName || ''}">
          ${bannerHtml ? `<thead class="print-flow-thead"><tr><td>${bannerHtml}</td></tr></thead>` : ''}
          <tbody class="print-flow-tbody">
            ${rowsHtml}
          </tbody>
        </table>
      `;
    });

    return `<div class="a4-flow-page">${tablesHtml.join('')}</div>`;
  }

  private buildBulkDueSlipsHtml(slips: BulkDueSlipItem[], meta: any): string {
    const layout = meta.printLayout || 'four_per_page';

    if (layout === 'counterfoil') {
      const groups = this.groupItemsByClass(slips, !!meta.groupClassWise);
      const pages: string[] = [];
      for (const grp of groups) {
        grp.items.forEach((slip, idx) => {
          const banner = grp.label
            ? this.renderClassGroupBanner(grp.label, grp.items.length, `${idx + 1} / ${grp.items.length}`, true)
            : '';
          pages.push(`
            <div class="a4-page">
              ${banner}
              <div class="counterfoil-page">
                ${this.renderSingleDueSlipCard(slip, 'PARENT / STUDENT COPY (अभिभावक प्रति)', meta)}
                <div class="cut-line">✂ — — — — — — — — — DETACH OFFICE COUNTERFOIL HERE — — — — — — — — — ✂</div>
                ${this.renderSingleDueSlipCard(slip, 'OFFICE COUNTERFOIL COPY (कार्यालय प्रति)', meta)}
              </div>
            </div>
          `);
        });
      }
      return pages.join('');
    }

    if (layout === 'summary_ten_per_page' || layout === 'summary_twelve_per_page') {
      const perPage: 10 | 12 = layout === 'summary_twelve_per_page' ? 12 : 10;
      const isTwelve = perPage === 12;
      const horizCutHtml = `
        <div class="sum-h-cut ${isTwelve ? 'micro' : ''}">
          <span class="cut-sc">✂</span>
          <span class="cut-line"></span>
          <span class="cut-txt">CUT HERE (यहाँ से काटें / अलग करें)</span>
          <span class="cut-line"></span>
          <span class="cut-sc flip">✂</span>
        </div>
      `;
      const vertCutHtml = `
        <div class="sum-v-cut" aria-hidden="true">
          <span class="v-line"></span>
          <span class="v-sc">✂</span>
          <span class="v-line"></span>
        </div>
      `;

      return this.packContinuousPrintPages(slips, {
        groupClassWise: !!meta.groupClassWise,
        fallbackClassLabel: meta.fallbackClassLabel || '',
        periodLabel: meta.periodLabel || '',
        cols: 2,
        maxRowsPerPage: isTwelve ? 6 : 5,
        miniBanner: true,
        bannerHeightMm: 6,
        dividerHeightMm: isTwelve ? 2.3 : 2.8,
        dividerHtml: horizCutHtml,
        keepSiblingsAdjacent: true,
        mergeCrossClassForPrint: !meta.groupSiblingsFirst && slips.length <= 12,
        itemNoun: 'Slips',
        estimateItemHeightMm: (s) => this.estimateDueSlipHeightMm(s, layout),
        renderRow: ([s1, s2]) => {
          const c1 = this.renderSummaryFullA4DueSlipCard(s1, meta, perPage);
          const c2 = s2
            ? this.renderSummaryFullA4DueSlipCard(s2, meta, perPage)
            : `<div class="sum-a4-card sum-empty-slot ${isTwelve ? 'sum-12' : 'sum-10'}"></div>`;
          return `
            <div class="sum-row-block">
              <div class="sum-row-2">
                ${c1}
                ${vertCutHtml}
                ${c2}
              </div>
            </div>
          `;
        }
      });
    }

    if (layout === 'three_per_page') {
      const dividerHtml = `
        <div class="grid-cut-divider g3-cut">
          <span class="cut-sc">✂</span>
          <span class="cut-line"></span>
          <span class="cut-txt">CUT HERE (यहाँ से काटें)</span>
          <span class="cut-line"></span>
          <span class="cut-sc flip">✂</span>
        </div>
      `;
      return this.packContinuousPrintPages(slips, {
        groupClassWise: !!meta.groupClassWise,
        fallbackClassLabel: meta.fallbackClassLabel || '',
        periodLabel: meta.periodLabel || '',
        cols: 1,
        maxRowsPerPage: 3,
        miniBanner: true,
        bannerHeightMm: 5,
        dividerHeightMm: 3,
        dividerHtml,
        keepSiblingsAdjacent: meta.groupSiblingsFirst !== false,
        singleContinuousFlow: true,
        itemNoun: 'Slips',
        estimateItemHeightMm: (s) => this.estimateDueSlipHeightMm(s, layout),
        renderRow: ([s]) => `<div class="print-row-block">${this.renderGrid3DueSlipCard(s, meta)}</div>`
      });
    }

    if (
      layout === 'four_per_page' ||
      layout === 'eight_per_page' ||
      layout === 'ten_per_page' ||
      layout === 'twelve_per_page'
    ) {
      const isFour = layout === 'four_per_page';
      const isEight = layout === 'eight_per_page';
      const isTen = layout === 'ten_per_page';
      const maxRows = isFour ? 2 : isEight ? 4 : isTen ? 5 : 6;

      const renderCard = (s: BulkDueSlipItem) =>
        isFour ? this.renderGrid4DueSlipCard(s, meta)
          : isEight ? this.renderGrid8DueSlipCard(s, meta)
            : isTen ? this.renderGrid10DueSlipCard(s, meta)
              : this.renderGrid12DueSlipCard(s, meta);

      const placeholderClass = isFour ? 'card-grid-4'
        : isEight ? 'card-grid-8'
          : isTen ? 'card-grid-10'
            : 'card-grid-12';

      const dividerHtml = isFour
        ? `
          <div class="grid-cut-divider">
            <span class="cut-sc">✂</span>
            <span class="cut-line"></span>
            <span class="cut-txt">CUT / TEAR HERE (यहाँ से काटें / अलग करें)</span>
            <span class="cut-line"></span>
            <span class="cut-sc flip">✂</span>
          </div>
        `
        : (isEight || isTen)
          ? `
          <div class="grid-cut-divider mini">
            <span class="cut-sc">✂</span>
            <span class="cut-line"></span>
            <span class="cut-txt">CUT HERE (यहाँ से काटें)</span>
            <span class="cut-line"></span>
            <span class="cut-sc flip">✂</span>
          </div>
        `
          : `
          <div class="grid-cut-divider micro">
            <span class="cut-sc">✂</span>
            <span class="cut-line"></span>
            <span class="cut-txt">CUT HERE</span>
            <span class="cut-line"></span>
            <span class="cut-sc flip">✂</span>
          </div>
        `;

      return this.packContinuousPrintPages(slips, {
        groupClassWise: !!meta.groupClassWise,
        fallbackClassLabel: meta.fallbackClassLabel || '',
        periodLabel: meta.periodLabel || '',
        cols: 2,
        maxRowsPerPage: maxRows,
        miniBanner: !isFour,
        bannerHeightMm: isFour ? 7 : 6,
        dividerHeightMm: isFour ? 4.5 : (isEight || isTen) ? 3 : 2.3,
        dividerHtml,
        pageClassName: isFour ? 'flow-gap-4' : 'flow-gap-2',
        keepSiblingsAdjacent: true,
        mergeCrossClassForPrint: !meta.groupSiblingsFirst && slips.length <= 12,
        itemNoun: 'Slips',
        estimateItemHeightMm: (s) => this.estimateDueSlipHeightMm(s, layout),
        renderRow: ([s1, s2]) => {
          const card1 = renderCard(s1);
          const card2 = s2
            ? renderCard(s2)
            : `<div class="slip-card ${placeholderClass} placeholder-card"></div>`;
          return `
            <div class="print-row-block">
              <div class="grid-row-2">
                ${card1}
                ${card2}
              </div>
            </div>
          `;
        }
      });
    }

    // Default / two_per_page (Half-Page Detailed)
    const cutHtml = `<div class="cut-line" style="margin: 4px 0;">✂ — — — — — — — — — CUT HERE FOR NEXT STUDENT — — — — — — — — — ✂</div>`;
    return this.packContinuousPrintPages(slips, {
      groupClassWise: !!meta.groupClassWise,
      fallbackClassLabel: meta.fallbackClassLabel || '',
      periodLabel: meta.periodLabel || '',
      cols: 1,
      maxRowsPerPage: 2,
      miniBanner: false,
      bannerHeightMm: 7,
      dividerHeightMm: 5,
      dividerHtml: cutHtml,
      pageClassName: 'flow-gap-4',
      keepSiblingsAdjacent: true,
      mergeCrossClassForPrint: !meta.groupSiblingsFirst && slips.length <= 12,
      itemNoun: 'Slips',
      estimateItemHeightMm: (s) => this.estimateDueSlipHeightMm(s, 'two_per_page'),
      renderRow: ([slip]) => `
        <div class="print-row-block">
          ${this.renderSingleDueSlipCard(slip, 'OFFICIAL FEE DEMAND SLIP (मांग पर्ची)', meta)}
        </div>
      `
    });
  }

  private renderGrid4ReceiptCard(rcp: BulkReceiptItem, meta: any): string {
    const payDateIst = new Date(rcp.paymentDate).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const rowsHtml = (rcp.lineItems || []).slice(0, 4).map(li => `
      <tr>
        <td><strong>${li.particulars}</strong></td>
        <td>${li.invoiceNumber}</td>
        <td class="r"><strong>₹${Number(li.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
      </tr>
    `).join('');

    return `
      <div class="slip-card card-grid-4">
        <div>
          <div class="grid4-header">
            <div class="grid4-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="grid4-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="grid4-inst-info">
                <div class="grid4-inst-name">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="grid4-inst-sub">Campus: ${meta.branchName}</div>` : ''}
                ${meta.phone ? `<div class="grid4-inst-contact">📞 ${meta.phone}</div>` : ''}
              </div>
            </div>
            <div class="grid4-badge rcp-badge">
              <span class="g4-badge-title">PAYMENT RECEIPT</span>
              <span class="g4-badge-hi">शुल्क रसीद</span>
            </div>
          </div>

          <div class="grid4-meta-grid">
            <div><span class="lbl">Receipt No:</span> <strong style="color:#047857;">${rcp.receiptNumber}</strong></div>
            <div><span class="lbl">Date:</span> <strong>${payDateIst}</strong></div>
            <div><span class="lbl">Student:</span> <strong>${rcp.studentName}</strong> (R: ${rcp.rollNumber || '—'})</div>
            <div><span class="lbl">Class/Sec:</span> <strong>${rcp.className || 'N/A'}${rcp.sectionName ? '-' + rcp.sectionName : ''}</strong></div>
            <div><span class="lbl">Parent:</span> <strong>${rcp.parentName || '—'}</strong></div>
            <div><span class="lbl">Mode/Cycle:</span> <strong>${rcp.paymentMode} • ${rcp.periodLabel}</strong></div>
          </div>

          <table class="grid4-table">
            <thead>
              <tr>
                <th>Fee Head Particulars</th>
                <th>Invoice</th>
                <th class="r">Amount Paid</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="grid4-due-banner rcp-banner">
            <span class="g4-due-lbl">TOTAL AMOUNT RECEIVED (कुल प्राप्त):</span>
            <span class="g4-due-amount">₹${Number(rcp.amountPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>

          ${rcp.remainingDue > 0 ? `
            <div style="font-size:8px;color:#b91c1c;margin-bottom:3px;font-weight:700;">Remaining Balance Due: ₹${Number(rcp.remainingDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          ` : ''}
        </div>

        <div class="grid4-footer">
          <div class="grid4-notice">
            <div class="g4-note">Official computer-generated payment receipt. Thank you!</div>
            <div class="g4-date">Printed: ${meta.nowIstStr}</div>
          </div>
          ${rcp.qrDataUrl ? `
            <div class="grid4-qr">
              <img src="${rcp.qrDataUrl}" class="g4-qr-img" alt="QR" />
              <span class="g4-qr-txt">${rcp.remainingDue > 0 ? 'Pay Balance' : 'Verified'}</span>
            </div>
          ` : ''}
          <div class="grid4-sig">
            ${meta.sigUrl ? `<img src="${meta.sigUrl}" style="max-height:20px;display:block;margin:0 auto 1px;" alt="Sign" onerror="this.style.display='none'" />` : ''}
            <div class="g4-sig-line">${meta.authorityName}</div>
            <div class="g4-sig-sub">Cashier / Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid8ReceiptCard(rcp: BulkReceiptItem, meta: any): string {
    return `
      <div class="slip-card card-grid-8">
        <div>
          <div class="grid8-header">
            <div class="g8-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g8-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g8-inst-info">
                <div class="g8-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="g8-branch">Campus: ${meta.branchName}</div>` : ''}
              </div>
            </div>
            <div class="g8-badge rcp-badge">FEE RECEIPT (रसीद)</div>
          </div>

          <div class="grid8-info">
            <div class="g8-row">
              <span><strong>${rcp.studentName}</strong> (R: ${rcp.rollNumber || '—'})</span>
              <span>Rcpt: <strong style="color:#047857;">${rcp.receiptNumber}</strong></span>
            </div>
            <div class="g8-row">
              <span>Class: ${rcp.className || 'N/A'}${rcp.sectionName ? '-' + rcp.sectionName : ''}</span>
              <span>Cycle: <strong>${rcp.periodLabel}</strong></span>
            </div>
          </div>

          <div class="grid8-summary">
            <div class="g8-stat"><span>Mode:</span> <strong>${rcp.paymentMode}</strong></div>
            <div class="g8-net-due rcp-due">
              <span>RECEIVED:</span>
              <strong>₹${Number(rcp.amountPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
        </div>

        <div class="grid8-footer">
          <div class="g8-foot-left">
            <span>Verified Fee Receipt • ${meta.nowIstStr}</span>
          </div>
          ${rcp.qrDataUrl ? `
            <div class="grid8-qr">
              <img src="${rcp.qrDataUrl}" class="g8-qr-img" alt="QR" />
              <span>Verify</span>
            </div>
          ` : ''}
          <div class="grid8-sig">
            <div class="g8-sig-line">Cashier</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderSingleReceiptCard(rcp: BulkReceiptItem, copyLabel: string, meta: any): string {
    const payDateIst = new Date(rcp.paymentDate).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    const rowsHtml = (rcp.lineItems || []).map(li => `
      <tr>
        <td style="text-align:center;">${li.index}</td>
        <td><strong>${li.particulars}</strong></td>
        <td>${li.invoiceNumber}</td>
        <td class="r"><strong>₹${Number(li.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
      </tr>
    `).join('');

    return `
      <div class="slip-card rcp-card">
        <div class="copy-tag paid-tag">${copyLabel}</div>
        ${this.renderSlipHeader(meta, 'FEE PAYMENT RECEIPT', 'शुल्क भुगतान रसीद', '#047857')}
        <div class="st-grid">
          <div><span>Receipt No (रसीद संख्या):</span> <strong style="color:#1d4ed8;">${rcp.receiptNumber}</strong></div>
          <div><span>Payment Date (IST):</span> <strong>${payDateIst}</strong></div>
          <div><span>Student Name (विद्यार्थी):</span> <strong>${rcp.studentName} (Roll: ${rcp.rollNumber})</strong></div>
          <div><span>Class / Batch:</span> <strong>${rcp.className || 'N/A'}${rcp.sectionName ? ' - ' + rcp.sectionName : ''}${rcp.batchName ? ' (' + rcp.batchName + ')' : ''}</strong></div>
          <div><span>Parent / Guardian:</span> <strong>${rcp.parentName || '—'} (${rcp.parentPhone || '—'})</strong></div>
          <div><span>Period &amp; Mode:</span> <strong>${rcp.periodLabel} • ${rcp.paymentMode}</strong></div>
        </div>
        <table class="p-table">
          <thead>
            <tr>
              <th style="width:32px;">#</th>
              <th>Fee Head / Payment Particulars (भुगतान विवरण)</th>
              <th>Invoice Ref</th>
              <th class="r">Amount Paid (राशि)</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            ${rcp.advanceAdjustedAmount > 0 ? `
              <tr>
                <td colspan="3" class="r">Previous Advance Auto-Adjusted (पूर्व अग्रिम समायोजन ${rcp.advanceAdjustedFromReceipt ? '• ' + rcp.advanceAdjustedFromReceipt : ''}):</td>
                <td class="r" style="color:#6d28d9;"><strong>₹${Number(rcp.advanceAdjustedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
              </tr>
            ` : ''}
            <tr>
              <td colspan="3" class="r"><strong>TOTAL AMOUNT RECEIVED (कुल प्राप्त राशि):</strong></td>
              <td class="r paid-grand"><strong>₹${Number(rcp.amountPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
            </tr>
          </tfoot>
        </table>
        <div class="bal-strip">
          <span>Remaining Ledger Due: <strong>₹${Number(rcp.remainingDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>
          ${rcp.studentAdvanceBalance > 0 ? `<span style="color:#047857;">Advance Wallet Credit (अग्रिम जमा शेष): <strong>+₹${Number(rcp.studentAdvanceBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></span>` : ''}
        </div>
        <div class="slip-footer">
          <div class="note">
            ${meta.showOnReceipt && meta.footerNoteEn ? `<div><strong>Note:</strong> ${meta.footerNoteEn}</div>` : ''}
            ${meta.showOnReceipt && meta.footerNoteHi ? `<div><strong>नोट:</strong> ${meta.footerNoteHi}</div>` : ''}
            ${!meta.showOnReceipt || (!meta.footerNoteEn && !meta.footerNoteHi) ? `<strong>Thank You!</strong> Official computer-generated fee receipt.` : ''}
          </div>
          ${rcp.qrDataUrl ? `
            <div class="qr-box">
              <img src="${rcp.qrDataUrl}" class="qr-img" alt="QR Code" />
              <div class="qr-lbl">${rcp.remainingDue > 0 ? 'Scan to Pay Balance' : 'Verified Official Receipt'}</div>
              <div class="qr-sub">${rcp.remainingDue > 0 ? 'BHIM UPI' : 'IMSERP Security Seal'}</div>
            </div>
          ` : ''}
          <div class="sig-box">
            ${meta.sigUrl ? `<img src="${meta.sigUrl}" class="sig-img" alt="Sign" onerror="this.style.display='none'" />` : ''}
            <div class="sig-line">${meta.authorityName}</div>
            <div class="sig-sub">Authorized Cashier / Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid3ReceiptCard(rcp: BulkReceiptItem, meta: any): string {
    const payDateIst = new Date(rcp.paymentDate).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const rowsHtml = (rcp.lineItems || []).slice(0, 4).map(li => `
      <tr>
        <td><strong>${li.particulars}</strong></td>
        <td>${li.invoiceNumber}</td>
        <td class="r"><strong>₹${Number(li.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></td>
      </tr>
    `).join('');

    return `
      <div class="slip-card card-grid-3">
        <div>
          <div class="g3-header">
            <div class="g3-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g3-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g3-inst-info">
                <div class="g3-inst-name">${meta.instituteName}</div>
                <div class="g3-inst-meta">${meta.branchName ? 'Campus: ' + meta.branchName : ''} ${meta.phone ? '• 📞 ' + meta.phone : ''} ${meta.address ? '• ' + meta.address : ''}</div>
              </div>
            </div>
            <div class="g3-badge rcp-badge">
              <span class="g3-badge-title">PAYMENT RECEIPT</span>
              <span class="g3-badge-hi">शुल्क रसीद</span>
            </div>
          </div>

          <div class="g3-meta-grid">
            <div><span class="lbl">Receipt No:</span> <strong style="color:#047857;">${rcp.receiptNumber}</strong> • Date: ${payDateIst}</div>
            <div><span class="lbl">Student:</span> <strong>${rcp.studentName}</strong> (Roll: ${rcp.rollNumber || '—'}, Adm: ${rcp.admissionNumber || '—'})</div>
            <div><span class="lbl">Class / Sec:</span> <strong>${rcp.className || 'N/A'}${rcp.sectionName ? ' - ' + rcp.sectionName : ''}</strong> • Parent: ${rcp.parentName || '—'}</div>
            <div><span class="lbl">Mode / Cycle:</span> <strong>${rcp.paymentMode} • ${rcp.periodLabel}</strong></div>
          </div>

          <table class="g3-table">
            <thead>
              <tr>
                <th>Fee Head Particulars</th>
                <th>Invoice Ref</th>
                <th class="r">Amount Paid</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="g3-due-banner rcp-banner">
            <span class="g3-due-lbl">TOTAL AMOUNT RECEIVED (कुल प्राप्त):</span>
            <span class="g3-due-amount">₹${Number(rcp.amountPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
          </div>

          ${rcp.remainingDue > 0 ? `
            <div style="font-size:8px;color:#b91c1c;margin-bottom:3px;font-weight:700;">Remaining Balance Due: ₹${Number(rcp.remainingDue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          ` : ''}
        </div>

        <div class="g3-footer">
          <div class="g3-notice">
            <div class="g3-note">Official computer-generated payment receipt. Thank you!</div>
            <div class="g3-date">Printed: ${meta.nowIstStr}</div>
          </div>
          ${rcp.qrDataUrl ? `
            <div class="g3-qr">
              <img src="${rcp.qrDataUrl}" class="g3-qr-img" alt="QR" />
              <span class="g3-qr-txt">${rcp.remainingDue > 0 ? 'Pay Balance' : 'Verified'}</span>
            </div>
          ` : ''}
          <div class="g3-sig">
            ${meta.sigUrl ? `<img src="${meta.sigUrl}" style="max-height:18px;display:block;margin:0 auto 1px;" alt="Sign" onerror="this.style.display='none'" />` : ''}
            <div class="g3-sig-line">${meta.authorityName}</div>
            <div class="g3-sig-sub">Cashier / Signatory</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid10ReceiptCard(rcp: BulkReceiptItem, meta: any): string {
    return `
      <div class="slip-card card-grid-10">
        <div class="g10-top">
          <div class="g10-header">
            <div class="g10-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g10-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g10-inst-info">
                <div class="g10-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="g10-branch">Campus: ${meta.branchName}</div>` : ''}
              </div>
            </div>
            <div class="g10-badge rcp-badge">FEE RECEIPT (रसीद)</div>
          </div>

          <div class="g10-info">
            <div class="g10-row">
              <span class="g10-st-name"><strong>${rcp.studentName}</strong> (R: ${rcp.rollNumber || '—'})</span>
              <span class="g10-cls">Rcpt: <strong style="color:#047857;">${rcp.receiptNumber}</strong></span>
            </div>
            <div class="g10-row g10-sub-row">
              <span>Class: <strong>${rcp.className || 'N/A'}${rcp.sectionName ? '-' + rcp.sectionName : ''}</strong></span>
              <span>Cycle: <strong>${rcp.periodLabel}</strong> • Parent: ${rcp.parentName || '—'}</span>
            </div>
          </div>

          <div class="g10-summary">
            <div class="g10-stat"><span>Mode:</span> <strong>${rcp.paymentMode}</strong></div>
            <div class="g10-net-due rcp-due">
              <span>RECEIVED:</span>
              <strong>₹${Number(rcp.amountPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
        </div>

        <div class="g10-footer">
          <div class="g10-foot-left">
            <span>Verified Fee Receipt • ${meta.nowIstStr}</span>
          </div>
          ${rcp.qrDataUrl ? `
            <div class="g10-qr">
              <img src="${rcp.qrDataUrl}" class="g10-qr-img" alt="QR" />
              <span>Verify</span>
            </div>
          ` : ''}
          <div class="g10-sig">
            <div class="g10-sig-line">Cashier</div>
          </div>
        </div>
      </div>
    `;
  }

  private renderGrid12ReceiptCard(rcp: BulkReceiptItem, meta: any): string {
    return `
      <div class="slip-card card-grid-12">
        <div class="g12-top">
          <div class="g12-header">
            <div class="g12-brand">
              ${meta.logoUrl ? `<img src="${meta.logoUrl}" class="g12-logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
              <div class="g12-inst-info">
                <div class="g12-inst">${meta.instituteName}</div>
                ${meta.branchName ? `<div class="g12-branch">${meta.branchName}</div>` : ''}
              </div>
            </div>
            <div class="g12-badge rcp-badge">FEE RECEIPT</div>
          </div>

          <div class="g12-info">
            <div class="g12-row">
              <span class="g12-st-name"><strong>${rcp.studentName}</strong> (R: ${rcp.rollNumber || '—'})</span>
              <span class="g12-cls">Rcpt: <strong style="color:#047857;">${rcp.receiptNumber}</strong></span>
            </div>
            <div class="g12-row g12-sub-row">
              <span>Class: <strong>${rcp.className || 'N/A'}${rcp.sectionName ? '-' + rcp.sectionName : ''}</strong></span>
              <span>Parent: ${rcp.parentName || '—'}</span>
            </div>
          </div>

          <div class="g12-summary">
            <div class="g12-stat"><span>Cycle:</span> <strong>${rcp.periodLabel}</strong></div>
            <div class="g12-stat"><span>Mode:</span> <strong>${rcp.paymentMode}</strong></div>
            <div class="g12-net-due rcp-due">
              <span>RCVD:</span>
              <strong>₹${Number(rcp.amountPaid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
        </div>

        <div class="g12-footer">
          <div class="g12-foot-left">
            <span>Verified Fee Receipt • ${meta.nowIstStr}</span>
          </div>
          ${rcp.qrDataUrl ? `
            <div class="g12-qr">
              <img src="${rcp.qrDataUrl}" class="g12-qr-img" alt="QR" />
              <span>Verify</span>
            </div>
          ` : ''}
          <div class="g12-sig">
            <div class="g12-sig-line">Cashier</div>
          </div>
        </div>
      </div>
    `;
  }

  private buildBulkReceiptsHtml(receipts: BulkReceiptItem[], meta: any): string {
    const layout = meta.printLayout || 'four_per_page';

    if (layout === 'counterfoil') {
      const groups = this.groupItemsByClass(receipts, !!meta.groupClassWise);
      const pages: string[] = [];
      for (const grp of groups) {
        grp.items.forEach((rcp, idx) => {
          const banner = grp.label
            ? this.renderClassGroupBanner(grp.label, grp.items.length, `${idx + 1} / ${grp.items.length}`, true)
            : '';
          pages.push(`
            <div class="a4-page">
              ${banner}
              <div class="counterfoil-page">
                ${this.renderSingleReceiptCard(rcp, 'STUDENT / PARENT COPY (विद्यार्थी प्रति)', meta)}
                <div class="cut-line">✂ — — — — — — — — — DETACH OFFICE COUNTERFOIL HERE — — — — — — — — — ✂</div>
                ${this.renderSingleReceiptCard(rcp, 'OFFICE COUNTERFOIL COPY (कार्यालय प्रति)', meta)}
              </div>
            </div>
          `);
        });
      }
      return pages.join('');
    }

    if (layout === 'three_per_page') {
      const dividerHtml = `
        <div class="grid-cut-divider g3-cut">
          <span class="cut-sc">✂</span>
          <span class="cut-line"></span>
          <span class="cut-txt">CUT HERE (यहाँ से काटें)</span>
          <span class="cut-line"></span>
          <span class="cut-sc flip">✂</span>
        </div>
      `;
      return this.packContinuousPrintPages(receipts, {
        groupClassWise: !!meta.groupClassWise,
        fallbackClassLabel: meta.fallbackClassLabel || '',
        periodLabel: meta.periodLabel || '',
        cols: 1,
        maxRowsPerPage: 3,
        miniBanner: true,
        bannerHeightMm: 5,
        dividerHeightMm: 3,
        dividerHtml,
        keepSiblingsAdjacent: meta.groupSiblingsFirst !== false,
        singleContinuousFlow: true,
        itemNoun: 'Receipts',
        estimateItemHeightMm: (r) => this.estimateReceiptHeightMm(r, layout),
        renderRow: ([r]) => `<div class="print-row-block">${this.renderGrid3ReceiptCard(r, meta)}</div>`
      });
    }

    if (
      layout === 'four_per_page' ||
      layout === 'eight_per_page' ||
      layout === 'ten_per_page' ||
      layout === 'twelve_per_page' ||
      layout === 'summary_ten_per_page' ||
      layout === 'summary_twelve_per_page'
    ) {
      const isFour = layout === 'four_per_page';
      const isEight = layout === 'eight_per_page';
      const isTen = layout === 'ten_per_page' || layout === 'summary_ten_per_page';
      const maxRows = isFour ? 2 : isEight ? 4 : isTen ? 5 : 6;

      const renderCard = (r: BulkReceiptItem) =>
        isFour ? this.renderGrid4ReceiptCard(r, meta)
          : isEight ? this.renderGrid8ReceiptCard(r, meta)
            : isTen ? this.renderGrid10ReceiptCard(r, meta)
              : this.renderGrid12ReceiptCard(r, meta);

      const placeholderClass = isFour ? 'card-grid-4'
        : isEight ? 'card-grid-8'
          : isTen ? 'card-grid-10'
            : 'card-grid-12';

      const dividerHtml = isFour
        ? `
          <div class="grid-cut-divider">
            <span class="cut-sc">✂</span>
            <span class="cut-line"></span>
            <span class="cut-txt">CUT / TEAR HERE (यहाँ से काटें / अलग करें)</span>
            <span class="cut-line"></span>
            <span class="cut-sc flip">✂</span>
          </div>
        `
        : (isEight || isTen)
          ? `
          <div class="grid-cut-divider mini">
            <span class="cut-sc">✂</span>
            <span class="cut-line"></span>
            <span class="cut-txt">CUT HERE (यहाँ से काटें)</span>
            <span class="cut-line"></span>
            <span class="cut-sc flip">✂</span>
          </div>
        `
          : `
          <div class="grid-cut-divider micro">
            <span class="cut-sc">✂</span>
            <span class="cut-line"></span>
            <span class="cut-txt">CUT HERE</span>
            <span class="cut-line"></span>
            <span class="cut-sc flip">✂</span>
          </div>
        `;

      return this.packContinuousPrintPages(receipts, {
        groupClassWise: !!meta.groupClassWise,
        fallbackClassLabel: meta.fallbackClassLabel || '',
        periodLabel: meta.periodLabel || '',
        cols: 2,
        maxRowsPerPage: maxRows,
        miniBanner: !isFour,
        bannerHeightMm: isFour ? 7 : 6,
        dividerHeightMm: isFour ? 4.5 : (isEight || isTen) ? 3 : 2.3,
        dividerHtml,
        pageClassName: isFour ? 'flow-gap-4' : 'flow-gap-2',
        itemNoun: 'Receipts',
        estimateItemHeightMm: (r) => this.estimateReceiptHeightMm(r, layout),
        renderRow: ([r1, r2]) => {
          const card1 = renderCard(r1);
          const card2 = r2
            ? renderCard(r2)
            : `<div class="slip-card ${placeholderClass} placeholder-card"></div>`;
          return `
            <div class="print-row-block">
              <div class="grid-row-2">
                ${card1}
                ${card2}
              </div>
            </div>
          `;
        }
      });
    }

    // two_per_page detailed
    const cutHtml = `<div class="cut-line" style="margin: 4px 0;">✂ — — — — — — — — — CUT HERE FOR NEXT RECEIPT — — — — — — — — — ✂</div>`;
    return this.packContinuousPrintPages(receipts, {
      groupClassWise: !!meta.groupClassWise,
      fallbackClassLabel: meta.fallbackClassLabel || '',
      periodLabel: meta.periodLabel || '',
      cols: 1,
      maxRowsPerPage: 2,
      miniBanner: false,
      bannerHeightMm: 7,
      dividerHeightMm: 5,
      dividerHtml: cutHtml,
      pageClassName: 'flow-gap-4',
      itemNoun: 'Receipts',
      estimateItemHeightMm: (r) => this.estimateReceiptHeightMm(r, 'two_per_page'),
      renderRow: ([rcp]) => `
        <div class="print-row-block">
          ${this.renderSingleReceiptCard(rcp, 'OFFICIAL FEE PAYMENT RECEIPT (भुगतान रसीद)', meta)}
        </div>
      `
    });
  }

  private buildConsolidatedRegisterHtml(rows: BulkRegisterRow[], meta: any): string {
    const showTotalBilled = !!meta.showTotalBilled;
    const showAdvAdj = !!meta.showAdvAdj;
    const showTotalPaid = !!meta.showTotalPaid;
    const useClassGroups = !!meta.groupClassWise;
    const groupSiblings = meta.groupSiblingsFirst !== false;

    const totalCols = 7 + (showTotalBilled ? 1 : 0) + (showAdvAdj ? 1 : 0) + (showTotalPaid ? 1 : 0);
    const isDenseCols = totalCols >= 9;

    const wSNo = 4;
    const wStatus = 5.5;
    const wDue = isDenseCols ? 17.5 : 16;
    const wBilled = showTotalBilled ? 7.5 : 0;
    const wAdv = showAdvAdj ? 5 : 0;
    const wPaid = showTotalPaid ? 7.5 : 0;
    const wParent = isDenseCols ? 13 : 14;
    const wClass = isDenseCols ? 8 : 10;
    const rem = 100 - (wSNo + wStatus + wDue + wBilled + wAdv + wPaid + wParent + wClass);
    const wStudent = +(rem * 0.46).toFixed(1);
    const wMonths = +(rem - wStudent).toFixed(1);

    const formatCompactPeriods = (summary?: string): string => {
      if (!summary) return '—';
      const monthAbbr: Record<string, string> = {
        January: 'Jan', February: 'Feb', March: 'Mar', April: 'Apr',
        August: 'Aug', September: 'Sep', October: 'Oct', November: 'Nov', December: 'Dec'
      };
      return summary.replace(/\b(January|February|March|April|August|September|October|November|December)\b/g, m => monthAbbr[m] || m);
    };

    const getFamilyKey = (r: BulkRegisterRow): string => {
      if (r.familyGroupKey && r.familyGroupKey.trim()) {
        return `fg:${r.familyGroupKey.trim()}`;
      }
      if (r.siblingsInfo && r.siblingsInfo.length > 0) {
        const ids = [r.studentId, ...r.siblingsInfo.map(s => s.studentId)]
          .filter(Boolean)
          .sort();
        if (ids.length > 1) return `sib:${ids.join('|')}`;
      }
      return `single:${r.studentId}`;
    };

    const classSections = this.groupItemsByClass(rows, useClassGroups);

    const pagesHtml = classSections.map((clsSection) => {
      const sectionRows = groupSiblings
        ? this.orderWithSiblingsAdjacent(clsSection.items)
        : clsSection.items;

      const familyGroups: { key: string; rows: BulkRegisterRow[] }[] = [];
      const groupByKey = new Map<string, { key: string; rows: BulkRegisterRow[] }>();
      for (const row of sectionRows) {
        const fKey = groupSiblings ? getFamilyKey(row) : `single:${row.studentId}`;
        let grp = groupByKey.get(fKey);
        if (!grp) {
          grp = { key: fKey, rows: [] };
          groupByKey.set(fKey, grp);
          familyGroups.push(grp);
        }
        grp.rows.push(row);
      }

      let serialNo = 0;
      const groupsHtml = familyGroups.map((grp, gIdx) => {
        const isLastGroup = gIdx === familyGroups.length - 1;
        const isMultiSiblingInPrint = grp.rows.length > 1;

        const memberRowsHtml = grp.rows.map(r => {
          serialNo++;
          const sibBadgeHtml = (groupSiblings && r.siblingsInfo && r.siblingsInfo.length > 0)
            ? `<div class="reg-sib-badge">
                 👨‍👩‍👧‍👦 <strong>Sibling:</strong> ${r.siblingsInfo.map(sib =>
              `<span>${sib.studentName} (${sib.className || sib.batchName || 'Gen'}: <strong>₹${Number(sib.balanceDue || 0).toLocaleString('en-IN')}</strong>)</span>`
            ).join(', ')}
                 ${!isMultiSiblingInPrint && r.familyTotalDue && r.familyTotalDue > r.balanceDue
              ? `<span class="reg-fam-inline-tot">• Family Total Due: ₹${Number(r.familyTotalDue).toLocaleString('en-IN')}</span>`
              : ''}
               </div>`
            : '';

          const statusClass = (r.status || '').toLowerCase() === 'paid'
            ? 'paid'
            : ((r.status || '').toLowerCase() === 'partial' ? 'partial' : 'unpaid');
          const statusLabel = statusClass === 'paid' ? 'Paid' : 'Due';

          const ownDue = Number(r.balanceDue || 0);
          const siblingsWithDue = groupSiblings
            ? (r.siblingsInfo || []).filter(sib => Number(sib.balanceDue || 0) > 0)
            : [];
          const siblingsDueSum = siblingsWithDue.reduce((sum, sib) => sum + Number(sib.balanceDue || 0), 0);
          const combinedFamilyDue = Number(r.familyTotalDue && r.familyTotalDue > ownDue ? r.familyTotalDue : (ownDue + siblingsDueSum));

          const firstToken = (name?: string | null): string => {
            const cleaned = (name || '').trim();
            if (!cleaned) return 'Student';
            return cleaned.split(/\s+/)[0];
          };
          const allFirstNames = [r.studentName, ...siblingsWithDue.map(s => s.studentName)].map(firstToken);
          const hasDupFirst = new Set(allFirstNames.map(n => n.toLowerCase())).size < allFirstNames.length;
          const shortName = (name?: string | null): string => {
            const cleaned = (name || '').trim();
            if (!cleaned) return 'Student';
            return hasDupFirst ? cleaned : firstToken(cleaned);
          };

          const balanceDueHtml = siblingsWithDue.length > 0
            ? `<div class="reg-due-breakdown">
                 <div class="reg-due-line own">
                   <span class="reg-due-nm">${shortName(r.studentName)}</span>
                   <span class="reg-due-val">₹${ownDue.toLocaleString('en-IN')}</span>
                 </div>
                 ${siblingsWithDue.map(sib => `
                   <div class="reg-due-line sib">
                     <span class="reg-due-nm">+ ${shortName(sib.studentName)}</span>
                     <span class="reg-due-val">₹${Number(sib.balanceDue || 0).toLocaleString('en-IN')}</span>
                   </div>
                 `).join('')}
                 <div class="reg-due-tot reg-due-line">
                   <span>Total</span>
                   <span>₹${combinedFamilyDue.toLocaleString('en-IN')}</span>
                 </div>
               </div>`
            : `₹${ownDue.toLocaleString('en-IN')}`;

          return `
            <tr class="reg-data-row ${isMultiSiblingInPrint ? 'reg-sibling-member' : ''}">
              <td class="c bold">${serialNo}</td>
              <td>
                <div class="reg-st-name">${r.studentName}</div>
                <div class="reg-st-sub">Roll: <strong>${r.rollNumber || '—'}</strong>${r.siblingDiscountPercent && r.siblingDiscountPercent > 0 ? ` • <span class="reg-disc-tag">${r.siblingDiscountPercent}% Sib. Off</span>` : ''}</div>
                ${sibBadgeHtml}
              </td>
              <td class="reg-cls-cell">
                <strong>${r.className || 'N/A'}</strong>${r.sectionName ? ` - ${r.sectionName}` : ''}
                ${r.batchName ? `<div class="reg-st-sub">${r.batchName}</div>` : ''}
              </td>
              <td>
                <div class="reg-parent-name">${r.parentName || '—'}</div>
                ${r.parentPhone ? `<div class="reg-phone-line">${r.parentPhone}</div>` : ''}
              </td>
              <td class="reg-periods-cell">${formatCompactPeriods(r.periodsSummary)}</td>
              ${showTotalBilled ? `<td class="r reg-amt-cell">₹${Number(r.totalInvoiced || 0).toLocaleString('en-IN')}</td>` : ''}
              ${showAdvAdj ? `<td class="r reg-amt-cell reg-adv-cell">${r.advanceAdjusted > 0 ? '-₹' + Number(r.advanceAdjusted).toLocaleString('en-IN') : '—'}</td>` : ''}
              ${showTotalPaid ? `<td class="r reg-amt-cell reg-paid-cell">₹${Number(r.totalPaid || 0).toLocaleString('en-IN')}</td>` : ''}
              <td class="r reg-amt-cell reg-due-cell">${balanceDueHtml}</td>
              <td class="c"><span class="reg-status-pill ${statusClass}">${statusLabel}</span></td>
            </tr>
          `;
        }).join('');

        let familyTotalRowHtml = '';
        if (isMultiSiblingInPrint) {
          const famBilled = grp.rows.reduce((s, x) => s + Number(x.totalInvoiced || 0), 0);
          const famAdv = grp.rows.reduce((s, x) => s + Number(x.advanceAdjusted || 0), 0);
          const famPaid = grp.rows.reduce((s, x) => s + Number(x.totalPaid || 0), 0);
          const famDue = grp.rows.reduce((s, x) => s + Number(x.balanceDue || 0), 0);
          const famParent = grp.rows.find(x => !!x.parentName)?.parentName || 'Family';
          const famPhone = grp.rows.find(x => !!x.parentPhone)?.parentPhone || '';
          const famNames = grp.rows.map(x => x.studentName).join(' + ');

          familyTotalRowHtml = `
            <tr class="reg-family-total-row">
              <td colspan="5">
                <div class="reg-fam-tot-label">
                  <span>👨‍👩‍👧‍👦 FAMILY TOTAL (${grp.rows.length} Siblings): <strong>${famParent}</strong>${famPhone ? ` (${famPhone})` : ''}</span>
                  <span class="reg-fam-members-mini">${famNames}</span>
                </div>
              </td>
              ${showTotalBilled ? `<td class="r reg-fam-amt">₹${famBilled.toLocaleString('en-IN')}</td>` : ''}
              ${showAdvAdj ? `<td class="r reg-fam-amt">${famAdv > 0 ? '-₹' + famAdv.toLocaleString('en-IN') : '—'}</td>` : ''}
              ${showTotalPaid ? `<td class="r reg-fam-amt reg-paid-cell">₹${famPaid.toLocaleString('en-IN')}</td>` : ''}
              <td class="r reg-fam-amt reg-fam-due-box">₹${famDue.toLocaleString('en-IN')}</td>
              <td class="c"><span class="reg-fam-pill">FAMILY</span></td>
            </tr>
          `;
        }

        const cutDividerRowHtml = !isLastGroup
          ? `
            <tr class="reg-cut-row">
              <td colspan="${totalCols}">
                <div class="reg-cut-line">
                  <span class="cut-sc">✂</span>
                  <span class="cut-dash"></span>
                  <span class="cut-pill">CUT HERE FOR PARENT SLIP (यहाँ से काटें)</span>
                  <span class="cut-dash"></span>
                  <span class="cut-sc flip">✂</span>
                </div>
              </td>
            </tr>
          `
          : '';

        return `
          <tbody class="reg-family-group">
            ${memberRowsHtml}
            ${familyTotalRowHtml}
            ${cutDividerRowHtml}
          </tbody>
        `;
      }).join('');

      const classTitle = clsSection.label || meta.fallbackClassLabel || 'All Classes (Consolidated)';

      return `
        <div class="reg-class-flow-section">
          <table class="reg-table ${isDenseCols ? 'reg-dense' : ''}">
            <colgroup>
              <col style="width:${wSNo}%;" />
              <col style="width:${wStudent}%;" />
              <col style="width:${wClass}%;" />
              <col style="width:${wParent}%;" />
              <col style="width:${wMonths}%;" />
              ${showTotalBilled ? `<col style="width:${wBilled}%;" />` : ''}
              ${showAdvAdj ? `<col style="width:${wAdv}%;" />` : ''}
              ${showTotalPaid ? `<col style="width:${wPaid}%;" />` : ''}
              <col style="width:${wDue}%;" />
              <col style="width:${wStatus}%;" />
            </colgroup>
            <thead>
              <tr class="reg-page-head-row">
                <th colspan="${totalCols}">
                  <div class="reg-meta-strip">
                    <div class="reg-meta-cls"><span>Class:</span> <strong>🏫 ${classTitle}</strong></div>
                    <div><span>Cycle:</span> <strong>${meta.periodLabel || this.bulkData?.periodLabel || ''}</strong></div>
                    <div><span>Students:</span> <strong>${sectionRows.length} (${familyGroups.length} Families)</strong></div>
                    <div><span>Printed (IST):</span> <strong>${meta.nowIstStr}</strong></div>
                  </div>
                </th>
              </tr>
              <tr class="reg-col-head-row">
                <th style="text-align:center;">S.No</th>
                <th>Student Name &amp; Roll</th>
                <th>Class / Batch</th>
                <th>Parent &amp; Phone</th>
                <th>Months Billed</th>
                ${showTotalBilled ? `<th class="r">Total Billed</th>` : ''}
                ${showAdvAdj ? `<th class="r">Adv. Adj.</th>` : ''}
                ${showTotalPaid ? `<th class="r">Total Paid</th>` : ''}
                <th class="r">Balance Due</th>
                <th style="text-align:center;">Status</th>
              </tr>
            </thead>
            ${groupsHtml}
          </table>
        </div>
      `;
    }).join('');

    const topSchoolBannerHtml = this.renderSlipHeader(
      meta,
      'CONSOLIDATED FEE & DUES REGISTER',
      'समेकित शुल्क एवं बकाया रजिस्टर',
      '#1e40af'
    );

    return `<div class="reg-print-root">${topSchoolBannerHtml}${pagesHtml}</div>`;
  }

  private triggerIframePrint(contentHtml: string): void {
    const instituteTitle = this.authService.getInstituteName() || 'IMSERP Demand Bills';
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title></title>
        <style>
          @page {
            size: A4 portrait;
            margin: 7mm 6mm 5mm 6mm !important;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            color: #0f172a;
            background: #ffffff;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print-flow-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            margin-bottom: 1.5mm;
          }
          .print-flow-thead {
            display: table-header-group;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .print-flow-thead td {
            padding: 2.5mm 0 0 0;
            border: none;
            vertical-align: top;
          }
          .print-flow-tbody td {
            padding: 0;
            border: none;
            vertical-align: top;
          }
          .print-flow-row {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .flow-group-spacer {
            height: 2mm;
          }

          .a4-flow-page {
            display: block;
            width: 100%;
            box-sizing: border-box;
          }
          .class-group-page + .class-group-page {
            page-break-before: always !important;
            break-before: page !important;
          }
          .class-group-banner {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
            border: 1px solid #93c5fd;
            border-left: 4px solid #2563eb;
            border-radius: 4px;
            padding: 2.5px 9px;
            margin-bottom: 1.6mm;
            font-size: 10.5px;
            color: #1e3a8a;
            page-break-after: avoid !important;
            break-after: avoid !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .class-group-banner.mini {
            padding: 2px 8px;
            margin-bottom: 1.2mm;
            font-size: 9.5px;
          }
          .class-group-banner strong {
            color: #0f172a;
            font-weight: 800;
          }
          .print-row-block {
            display: block;
            width: 100%;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            margin-bottom: 1mm;
          }
          .flow-3-continuous .print-row-block {
            margin-bottom: 0;
          }
          .class-inline-ribbon {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
            border: 1px solid #93c5fd;
            border-left: 3.5px solid #2563eb;
            border-radius: 3px;
            padding: 1.5px 8px;
            margin-bottom: 1.2mm;
            font-size: 9.5px;
            color: #1e3a8a;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .class-inline-ribbon strong {
            color: #0f172a;
            font-weight: 800;
          }
          .grid-cut-divider.g3-cut {
            margin: 1.2mm 0 !important;
            padding: 0 !important;
            font-size: 8px !important;
          }
          .flow-gap-4 .print-row-block {
            margin-bottom: 1mm;
          }

          .a4-page {
            display: block;
            width: 100%;
            page-break-after: always;
            break-after: page;
            box-sizing: border-box;
            padding: 0;
            height: auto;
          }
          .a4-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }

          /* 3 Students per A4 (Packed Gap-Free Flow with cut dividers) */
          .page-layout-3 {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 2mm;
            box-sizing: border-box;
            height: auto;
            padding: 1mm 2mm;
          }
          .flow-3-packed {
            gap: 1mm;
            padding: 0;
          }
          .flow-3-entry {
            display: block;
            width: 100%;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          /* 4 Students per A4 (2x2 Grid with horizontal cut divider) */
          .page-layout-4 {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 4mm;
            box-sizing: border-box;
            height: auto;
            padding: 4mm 6mm;
          }

          /* 8 Students per A4 (2x4 Grid with horizontal cut dividers) */
          .page-layout-8 {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 2.5mm;
            box-sizing: border-box;
            height: auto;
            padding: 4mm 6mm;
          }

          /* 10 Students per A4 (2x5 Grid with horizontal cut dividers) */
          .page-layout-10 {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 2.8mm;
            box-sizing: border-box;
            height: auto;
            padding: 4mm 6mm;
          }

          /* 12 Students per A4 (2x6 Grid with horizontal cut dividers) */
          .page-layout-12 {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 2.5mm;
            box-sizing: border-box;
            height: auto;
            padding: 4mm 6mm;
          }

          .grid-row-2 {
            display: grid;
            grid-template-columns: 1fr 1fr;
            align-items: stretch;
            gap: 4mm;
            box-sizing: border-box;
            width: 100%;
          }

          /* Horizontal Tear / Cut Divider across the page with scissors */
          .grid-cut-divider {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            width: 100%;
            height: 4.5mm;
            box-sizing: border-box;
            color: #475569;
            font-size: 8px;
            font-weight: 700;
            letter-spacing: 0.5px;
            margin: 0;
            padding: 0;
          }
          .grid-cut-divider .cut-line {
            flex: 1;
            border-top: 1.5px dashed #475569;
            height: 0;
          }
          .grid-cut-divider .cut-sc {
            font-size: 12px;
            color: #1e293b;
            line-height: 1;
          }
          .grid-cut-divider .cut-sc.flip {
            transform: scaleX(-1);
          }
          .grid-cut-divider .cut-txt {
            background: #f1f5f9;
            border: 1px dashed #94a3b8;
            border-radius: 10px;
            padding: 1px 8px;
            white-space: nowrap;
          }

          .grid-cut-divider.mini {
            height: 3mm;
            font-size: 7px;
            gap: 6px;
          }
          .grid-cut-divider.mini .cut-sc {
            font-size: 10px;
          }
          .grid-cut-divider.mini .cut-txt {
            padding: 0.5px 6px;
            font-size: 6.5px;
          }

          .grid-cut-divider.micro {
            height: 2.3mm;
            font-size: 6px;
            gap: 4px;
          }
          .grid-cut-divider.micro .cut-sc {
            font-size: 8px;
          }
          .grid-cut-divider.micro .cut-txt {
            padding: 0.2px 4px;
            font-size: 5.5px;
          }

          /* 2 Students per A4 (Half-Page) */
          .grid-2-page {
            display: flex;
            flex-direction: column;
            gap: 12px;
            box-sizing: border-box;
          }

          /* Counterfoil (1 Student per A4) */
          .counterfoil-page {
            display: flex;
            flex-direction: column;
            gap: 12px;
            box-sizing: border-box;
          }

          .slip-card {
            border: 1.5px solid #1e293b;
            border-radius: 8px;
            padding: 8px 10px;
            position: relative;
            background: #ffffff;
            box-sizing: border-box;
            page-break-inside: avoid;
            break-inside: avoid;
          }

          .placeholder-card {
            border: 1px dashed #cbd5e1 !important;
            visibility: hidden;
          }

          /* ── 4-per-page (2x2) Card Styling (Standard Readable Print Font + Full Page Fit) ── */
          .card-grid-4 {
            border: 1.5px dashed #475569;
            border-radius: 6px;
            padding: 4px 6px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 2px;
            box-sizing: border-box;
            page-break-inside: avoid;
            break-inside: avoid;
            background: #ffffff;
            height: auto;
            overflow: visible;
          }
          .grid4-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1.5px solid #cbd5e1;
            padding-bottom: 2px;
            margin-bottom: 2px;
            gap: 6px;
          }
          .grid4-brand {
            display: flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
          }
          .grid4-logo {
            width: 26px;
            height: 26px;
            object-fit: contain;
            flex-shrink: 0;
          }
          .grid4-inst-info {
            min-width: 0;
          }
          .grid4-inst-name {
            font-size: 13px;
            font-weight: 800;
            color: #0f172a;
            line-height: 1.15;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .grid4-inst-sub {
            font-size: 9.8px;
            font-weight: 700;
            color: #1e40af;
            line-height: 1.15;
          }
          .grid4-inst-contact {
            font-size: 9.2px;
            color: #64748b;
            line-height: 1.1;
          }
          .grid4-badge {
            border: 1.5px solid #dc2626;
            background: #fef2f2;
            color: #b91c1c;
            border-radius: 4px;
            padding: 1.5px 5px;
            text-align: center;
            flex-shrink: 0;
          }
          .grid4-badge.rcp-badge {
            border-color: #059669;
            background: #ecfdf5;
            color: #047857;
          }
          .g4-badge-title {
            display: block;
            font-size: 9.8px;
            font-weight: 800;
            letter-spacing: 0.04em;
            line-height: 1.15;
          }
          .g4-badge-hi {
            display: block;
            font-size: 8.8px;
            font-weight: 700;
            line-height: 1.1;
          }

          .grid4-meta-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 1.5px 6px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 4px;
            padding: 2.5px 5px;
            font-size: 10px;
            margin-bottom: 2px;
            line-height: 1.22;
          }
          .grid4-meta-grid .lbl {
            color: #64748b;
          }
          .grid4-meta-grid strong {
            color: #0f172a;
          }

          .grid4-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9.5px;
            margin-bottom: 2px;
            table-layout: fixed;
          }
          .grid4-table th {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            padding: 1.5px 4px;
            text-align: left;
            font-weight: 800;
            font-size: 9.2px;
            color: #1e293b;
          }
          .grid4-table td {
            border: 1px solid #e2e8f0;
            padding: 1.5px 4px;
            line-height: 1.16;
          }
          .grid4-table .r {
            text-align: right;
            white-space: nowrap;
          }
          .grid4-table .arr-pill {
            display: inline-block;
            background: #fff7ed;
            color: #c2410c;
            border: 1px solid #fdba74;
            border-radius: 2px;
            padding: 0 3px;
            font-size: 8.2px;
            font-weight: 700;
            line-height: 1.15;
          }
          .g4-period-row td {
            background: #f8fafc;
            font-size: 9.8px;
            font-weight: 800;
            color: #0f172a;
            border-top: 1.5px solid #cbd5e1;
            padding: 1.5px 4px;
          }
          .g4-head-row td {
            border-top: 1px dotted #e2e8f0;
            border-bottom: 1px dotted #e2e8f0;
            font-size: 9px;
            padding: 1px 4px;
          }
          .g4-head-name-td {
            color: #334155;
            font-weight: 600;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .g4-head-amt-td {
            font-weight: 700;
            color: #0f172a;
          }
          .g4-dim-td {
            color: #94a3b8;
            font-size: 8.2px;
          }
          .g4-subtotal-row td {
            background: #f8fafc;
            border-top: 1px dashed #cbd5e1;
            border-bottom: 1px solid #cbd5e1;
            font-size: 9.2px;
            padding: 1.5px 4px;
          }
          .g4-subtotal-lbl {
            text-align: right;
            font-weight: 700;
            color: #475569;
            font-size: 9px;
          }
          .g4-subtotal-billed {
            color: #0f172a;
            font-weight: 800;
          }
          .g4-single-row td {
            font-size: 9.5px;
            padding: 1.5px 4px;
          }
          .g4-single-head-sub {
            font-size: 8.8px;
            color: #475569;
            font-weight: 600;
            margin-top: 0.5px;
          }

          .grid4-due-banner {
            background: #fef2f2;
            border: 1.5px solid #f87171;
            border-radius: 4px;
            padding: 2px 6px;
            margin-bottom: 2px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .grid4-due-banner.rcp-banner {
            background: #ecfdf5;
            border-color: #34d399;
          }
          .g4-due-lbl {
            font-size: 10.2px;
            font-weight: 800;
            color: #991b1b;
          }
          .grid4-due-banner.rcp-banner .g4-due-lbl {
            color: #065f46;
          }
          .g4-due-amount {
            font-size: 13px;
            font-weight: 900;
            color: #b91c1c;
          }
          .grid4-due-banner.rcp-banner .g4-due-amount {
            color: #047857;
          }

          .grid4-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 6px;
            border-top: 1px dashed #cbd5e1;
            padding-top: 2px;
          }
          .grid4-notice {
            flex: 1 1 auto;
            min-width: 0;
          }
          .g4-note {
            font-size: 8.8px;
            color: #475569;
            line-height: 1.2;
          }
          .g4-date {
            font-size: 8px;
            color: #94a3b8;
            margin-top: 0.5px;
          }
          .grid4-qr {
            display: flex;
            flex-direction: column;
            align-items: center;
            flex-shrink: 0;
          }
          .g4-qr-img {
            width: 34px;
            height: 34px;
            object-fit: contain;
            display: block;
          }
          .g4-qr-txt {
            font-size: 7.8px;
            font-weight: 800;
            color: #0f172a;
            margin-top: 0.5px;
          }
          .grid4-sig {
            text-align: center;
            min-width: 70px;
            flex-shrink: 0;
          }
          .g4-sig-line {
            font-size: 9.2px;
            font-weight: 700;
            border-top: 1px solid #334155;
            padding-top: 1px;
            color: #0f172a;
          }
          .g4-sig-sub {
            font-size: 8px;
            color: #64748b;
          }

          /* ── 8-per-page (2x4) Card Styling (Big Parent-Readable Fonts) ── */
          .card-grid-8 {
            position: relative;
            border: 1px dashed #475569;
            border-radius: 4px;
            padding: 4.5px 7px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 3px;
            box-sizing: border-box;
            page-break-inside: avoid;
            break-inside: avoid;
            background: #ffffff;
            height: auto;
            overflow: visible;
          }
          .grid8-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 2px;
            margin-bottom: 2px;
            gap: 4px;
          }
          .g8-brand {
            display: flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
            max-width: 68%;
          }
          .g8-logo {
            width: 24px;
            height: 24px;
            object-fit: contain;
            flex-shrink: 0;
            border-radius: 2px;
          }
          .g8-inst-info {
            min-width: 0;
          }
          .g8-inst {
            font-size: 11px;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.15;
          }
          .g8-branch {
            font-size: 8.8px;
            font-weight: 700;
            color: #1e40af;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.15;
          }
          .g8-badge {
            font-size: 8.5px;
            font-weight: 800;
            color: #b91c1c;
            background: #fef2f2;
            border: 1px solid #fecaca;
            border-radius: 3px;
            padding: 1.5px 4.5px;
            white-space: nowrap;
          }
          .g8-badge.rcp-badge {
            color: #047857;
            background: #ecfdf5;
            border-color: #a7f3d0;
          }
          .grid8-info {
            font-size: 9.8px;
            line-height: 1.3;
            margin-bottom: 2px;
          }
          .g8-row {
            display: flex;
            justify-content: space-between;
            gap: 4px;
            white-space: nowrap;
            overflow: hidden;
          }
          .grid8-summary {
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 3px;
            padding: 3px 6px;
            margin-bottom: 2px;
          }
          .g8-stat {
            font-size: 9.5px;
            color: #475569;
          }
          .g8-net-due {
            background: #fef2f2;
            border: 1px solid #f87171;
            border-radius: 3px;
            padding: 2px 6px;
            font-size: 11px;
            font-weight: 800;
            color: #b91c1c;
          }
          .g8-net-due.rcp-due {
            background: #ecfdf5;
            border-color: #34d399;
            color: #047857;
          }
          .grid8-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-top: 1px dashed #cbd5e1;
            padding-top: 2.5px;
            gap: 4px;
          }
          .g8-foot-left {
            flex: 1 1 auto;
            font-size: 8.5px;
            color: #475569;
            line-height: 1.15;
          }
          .grid8-qr {
            display: flex;
            flex-direction: column;
            align-items: center;
            flex-shrink: 0;
          }
          .g8-qr-img {
            width: 30px;
            height: 30px;
            object-fit: contain;
            display: block;
          }
          .grid8-qr span {
            font-size: 7.5px;
            font-weight: 700;
          }
          .grid8-sig {
            text-align: center;
            flex-shrink: 0;
            min-width: 58px;
          }
          .g8-sig-line {
            font-size: 8.8px;
            font-weight: 700;
            border-top: 0.8px solid #334155;
            padding-top: 1px;
          }

          /* ── 3-per-page (1x3) Card Styling (Tri-Fold Slips • Full A4 Continuous Flow) ── */
          .card-grid-3 {
            border: 1.2px dashed #475569;
            border-radius: 5px;
            padding: 3px 6px;
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 1.5px;
            box-sizing: border-box;
            page-break-inside: avoid;
            break-inside: avoid;
            background: #ffffff;
            height: auto;
            overflow: visible;
            width: 100%;
          }
          .g3-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 1.5px;
            margin-bottom: 1.5px;
            gap: 6px;
          }
          .g3-brand {
            display: flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
          }
          .g3-logo {
            width: 22px;
            height: 22px;
            object-fit: contain;
            flex-shrink: 0;
          }
          .g3-inst-info {
            min-width: 0;
          }
          .g3-inst-name {
            font-size: 11.5px;
            font-weight: 800;
            color: #0f172a;
            line-height: 1.15;
            text-transform: uppercase;
          }
          .g3-inst-meta {
            font-size: 8.8px;
            font-weight: 600;
            color: #475569;
            line-height: 1.15;
          }
          .g3-badge {
            border: 1.2px solid #dc2626;
            background: #fef2f2;
            color: #b91c1c;
            border-radius: 4px;
            padding: 1.5px 6px;
            text-align: center;
            flex-shrink: 0;
          }
          .g3-badge.rcp-badge {
            border-color: #059669;
            background: #ecfdf5;
            color: #047857;
          }
          .g3-badge-title {
            display: block;
            font-size: 9.2px;
            font-weight: 800;
            letter-spacing: 0.04em;
            line-height: 1.1;
          }
          .g3-badge-hi {
            display: block;
            font-size: 8.2px;
            font-weight: 700;
            line-height: 1.1;
          }
          .g3-meta-grid {
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            gap: 1px 8px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 3px;
            padding: 2px 6px;
            font-size: 9.4px;
            margin-bottom: 1.5px;
            line-height: 1.18;
          }
          .g3-meta-grid .lbl {
            color: #64748b;
          }
          .g3-meta-grid strong {
            color: #0f172a;
          }
          .g3-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10.5px;
            margin-bottom: 2px;
            table-layout: fixed;
          }
          .g3-table th {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            padding: 2.5px 5px;
            text-align: left;
            font-weight: 800;
            font-size: 10.5px;
            color: #1e293b;
          }
          .g3-table td {
            border: 1px solid #e2e8f0;
            padding: 2px 5px;
            line-height: 1.22;
          }
          .g3-table .r {
            text-align: right;
            white-space: nowrap;
          }
          .g3-period-row td {
            background: #f8fafc;
            font-size: 11px;
            font-weight: 800;
            color: #0f172a;
            border-top: 1.5px solid #cbd5e1;
            padding: 2px 5px;
          }
          .g3-head-row td {
            border-top: 1px dotted #e2e8f0;
            border-bottom: 1px dotted #e2e8f0;
            font-size: 10.8px;
            padding: 2px 5px;
            line-height: 1.25;
          }
          .g3-head-name-td {
            color: #0f172a;
            font-weight: 600;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .arr-compact-cell {
            padding: 2px 4px !important;
            background: #f8fafc;
          }
          .arr-compact-grid {
            display: grid;
            gap: 2.5px 3.5px;
          }
          .arr-compact-grid.cols-5 {
            grid-template-columns: repeat(5, minmax(0, 1fr));
          }
          .arr-compact-grid.cols-4 {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
          .arr-compact-grid.cols-3 {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .arr-compact-grid.cols-2 {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .arr-chip {
            display: flex;
            flex-direction: column;
            justify-content: center;
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-left: 2.5px solid #f59e0b;
            border-radius: 3px;
            padding: 1.5px 3.5px;
            font-size: 8.8px;
            line-height: 1.12;
          }
          .arr-chip-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 2px;
          }
          .arr-chip-m {
            color: #1e293b;
            font-weight: 700;
            white-space: nowrap;
          }
          .arr-chip-amt {
            color: #b91c1c;
            font-weight: 800;
            white-space: nowrap;
          }
          .arr-chip-pd {
            font-style: normal;
            color: #047857;
            font-weight: 700;
            font-size: 7.8px;
          }
          .arr-head-box {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-left: 2.5px solid #f59e0b;
            border-radius: 3px;
            padding: 2px 4.5px;
            font-size: 9px;
            line-height: 1.18;
          }
          .arr-head-top {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 4px;
            border-bottom: 1px dotted #e2e8f0;
            padding-bottom: 1px;
            margin-bottom: 1px;
          }
          .arr-head-m {
            color: #0f172a;
            font-weight: 800;
            white-space: nowrap;
            font-size: 9.2px;
          }
          .arr-head-inline {
            color: #334155;
            font-weight: 600;
            font-size: 8.8px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            flex: 1;
          }
          .arr-head-vals {
            white-space: nowrap;
            font-weight: 800;
            color: #b91c1c;
            font-size: 9.6px;
          }
          .arr-head-sub {
            color: #1e293b;
            font-weight: 600;
            font-size: 9.4px;
            margin-top: 0.5px;
            line-height: 1.24;
            display: flex;
            flex-direction: column;
            gap: 0.5px;
          }
          .arr-head-line {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 4px;
          }
          .arr-h-name {
            color: #1e293b;
            font-weight: 600;
            min-width: 0;
            word-break: break-word;
          }
          .arr-h-amt {
            color: #0f172a;
            font-weight: 700;
            white-space: nowrap;
            flex-shrink: 0;
          }
          .g3-head-amt-td {
            font-weight: 700;
            color: #0f172a;
          }
          .g3-dim-td {
            color: #94a3b8;
            font-size: 9.5px;
          }
          .g3-subtotal-row td {
            background: #f8fafc;
            border-top: 1px dashed #cbd5e1;
            border-bottom: 1px solid #cbd5e1;
            font-size: 10.5px;
            padding: 2px 5px;
          }
          .g3-subtotal-lbl {
            text-align: right;
            font-weight: 700;
            color: #475569;
            font-size: 10px;
          }
          .g3-subtotal-billed {
            color: #0f172a;
            font-weight: 800;
          }
          .g3-single-row td {
            font-size: 10.5px;
            padding: 2px 5px;
          }
          .g3-single-head-sub {
            font-size: 10px;
            color: #1e293b;
            font-weight: 600;
            margin-top: 1px;
            line-height: 1.25;
            display: flex;
            flex-direction: column;
            gap: 0.5px;
          }
          .g3-head-line {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 8px;
            padding-left: 4px;
          }
          .g3-hl-name {
            color: #1e293b;
            font-weight: 600;
          }
          .g3-hl-amt {
            color: #0f172a;
            font-weight: 700;
            white-space: nowrap;
            flex-shrink: 0;
          }
          .g3-due-banner {
            background: #fef2f2;
            border: 1.2px solid #f87171;
            border-radius: 4px;
            padding: 1.5px 6px;
            margin-bottom: 1.5px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .g3-due-banner.rcp-banner {
            background: #ecfdf5;
            border-color: #34d399;
          }
          .g3-due-lbl {
            font-size: 9.8px;
            font-weight: 800;
            color: #991b1b;
          }
          .g3-due-banner.rcp-banner .g3-due-lbl {
            color: #065f46;
          }
          .g3-due-amount {
            font-size: 12px;
            font-weight: 900;
            color: #b91c1c;
          }
          .g3-due-banner.rcp-banner .g3-due-amount {
            color: #047857;
          }
          .g3-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 6px;
            border-top: 1px dashed #cbd5e1;
            padding-top: 1.5px;
          }
          .g3-notice {
            flex: 1 1 auto;
            min-width: 0;
          }
          .g3-note {
            font-size: 8.5px;
            color: #475569;
            line-height: 1.15;
          }
          .g3-date {
            font-size: 7.8px;
            color: #94a3b8;
            margin-top: 0.5px;
          }
          .g3-qr {
            display: flex;
            flex-direction: column;
            align-items: center;
            flex-shrink: 0;
          }
          .g3-qr-img {
            width: 26px;
            height: 26px;
            object-fit: contain;
            display: block;
          }
          .g3-qr-txt {
            font-size: 7.8px;
            font-weight: 800;
            color: #0f172a;
          }
          .g3-sig {
            text-align: center;
            min-width: 72px;
            flex-shrink: 0;
          }
          .g3-sig-line {
            font-size: 9.5px;
            font-weight: 700;
            border-top: 1px solid #334155;
            padding-top: 1px;
            color: #0f172a;
          }
          .g3-sig-sub {
            font-size: 8.2px;
            color: #64748b;
          }

          /* ── 10-per-page (2x5) Card Styling (Big Parent-Readable Fonts) ── */
          .card-grid-10 {
            border: 1px dashed #475569;
            border-radius: 4px;
            padding: 3.5px 6px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 2px;
            box-sizing: border-box;
            page-break-inside: avoid;
            break-inside: avoid;
            background: #ffffff;
            height: auto;
            overflow: visible;
          }
          .g10-top {
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .g10-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 2px;
            gap: 4px;
          }
          .g10-brand {
            display: flex;
            align-items: center;
            gap: 4px;
            min-width: 0;
            max-width: 68%;
          }
          .g10-logo {
            width: 21px;
            height: 21px;
            object-fit: contain;
            flex-shrink: 0;
            border-radius: 2px;
          }
          .g10-inst-info {
            min-width: 0;
          }
          .g10-inst {
            font-size: 10.5px;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.12;
          }
          .g10-branch {
            font-size: 8.5px;
            font-weight: 700;
            color: #1e40af;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.08;
          }
          .g10-badge {
            font-size: 8.5px;
            font-weight: 800;
            color: #b91c1c;
            background: #fef2f2;
            border: 1px solid #fecaca;
            border-radius: 2px;
            padding: 1px 4px;
            white-space: nowrap;
          }
          .g10-badge.rcp-badge {
            color: #047857;
            background: #ecfdf5;
            border-color: #a7f3d0;
          }
          .g10-info {
            font-size: 9.5px;
            line-height: 1.24;
          }
          .g10-row {
            display: flex;
            justify-content: space-between;
            gap: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .g10-sub-row {
            color: #475569;
            font-size: 8.8px;
          }
          .g10-st-name {
            color: #0f172a;
          }
          .g10-cls {
            color: #1e293b;
          }
          .g10-summary {
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 3px;
            padding: 2.5px 5px;
            box-sizing: border-box;
          }
          .g10-stat {
            font-size: 9px;
          }
          .g10-stat span {
            color: #64748b;
          }
          .g10-stat strong {
            color: #0f172a;
          }
          .g10-net-due {
            background: #fee2e2;
            color: #991b1b;
            padding: 1.5px 5px;
            border-radius: 2px;
            font-weight: 800;
            font-size: 10.5px;
          }
          .g10-net-due.rcp-due {
            background: #d1fae5;
            color: #065f46;
          }
          .g10-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-top: 1px dashed #cbd5e1;
            padding-top: 2px;
            font-size: 8.2px;
            color: #475569;
          }
          .g10-foot-left {
            flex: 1 1 auto;
            line-height: 1.15;
          }
          .g10-qr {
            display: flex;
            flex-direction: column;
            align-items: center;
            flex-shrink: 0;
            margin: 0 4px;
          }
          .g10-qr-img {
            width: 24px;
            height: 24px;
            object-fit: contain;
          }
          .g10-qr span {
            font-size: 7.2px;
            font-weight: 700;
            color: #0f172a;
          }
          .g10-sig {
            text-align: center;
            flex-shrink: 0;
            min-width: 54px;
          }
          .g10-sig-line {
            font-size: 8.5px;
            font-weight: 700;
            color: #334155;
            border-top: 0.8px solid #475569;
            padding-top: 1px;
          }

          /* ── Full-A4 Summary-Only Class-Grouped Grid (10 = 2x5, 12 = 2x6) with Scissor Cut Marks & Big Readable Fonts ── */
          .sum-row-block {
            display: block;
            width: 100%;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .sum-row-2 {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 4.5mm minmax(0, 1fr);
            align-items: stretch;
            width: 100%;
            box-sizing: border-box;
          }
          .sum-v-cut {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            width: 4.5mm;
            height: 100%;
            box-sizing: border-box;
          }
          .sum-v-cut .v-line {
            flex: 1;
            width: 0;
            border-left: 1px dashed #64748b;
          }
          .sum-v-cut .v-sc {
            font-size: 9px;
            line-height: 1;
            color: #475569;
            transform: rotate(90deg);
            margin: 1px 0;
          }
          .sum-h-cut {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            width: 100%;
            height: 2.8mm;
            color: #475569;
            font-size: 7.2px;
            font-weight: 700;
            letter-spacing: 0.4px;
            box-sizing: border-box;
          }
          .sum-h-cut.micro {
            height: 2.3mm;
            font-size: 6.8px;
          }
          .sum-h-cut .cut-line {
            flex: 1;
            border-top: 1px dashed #64748b;
            height: 0;
          }
          .sum-h-cut .cut-sc {
            font-size: 9px;
            line-height: 1;
            color: #334155;
          }
          .sum-h-cut .cut-sc.flip {
            display: inline-block;
            transform: scaleX(-1);
          }
          .sum-a4-card {
            border: 1px dashed #475569;
            border-radius: 4px;
            padding: 3px 6px;
            height: 49mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            background: #ffffff;
            overflow: hidden;
            min-width: 0;
            box-sizing: border-box;
          }
          .sum-a4-card.sum-12 {
            padding: 2px 5.5px;
            height: 40.5mm;
          }
          .sum-a4-card.sum-empty-slot {
            border-color: transparent;
            background: transparent;
          }
          .sum-card-top {
            display: flex;
            flex-direction: column;
            gap: 2.5px;
            min-width: 0;
          }
          .sum-12 .sum-card-top {
            gap: 1.5px;
          }
          .sum-hdr {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 4px;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 2px;
          }
          .sum-brand {
            display: flex;
            align-items: center;
            gap: 4px;
            min-width: 0;
            flex: 1;
          }
          .sum-logo {
            width: 20px;
            height: 20px;
            object-fit: contain;
            flex-shrink: 0;
          }
          .sum-12 .sum-logo {
            width: 17px;
            height: 17px;
          }
          .sum-inst-wrap {
            min-width: 0;
          }
          .sum-inst {
            font-size: 11px;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.1;
          }
          .sum-12 .sum-inst {
            font-size: 10.2px;
          }
          .sum-branch {
            font-size: 8.8px;
            font-weight: 700;
            color: #1e40af;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.05;
          }
          .sum-12 .sum-branch {
            font-size: 8px;
          }
          .sum-badge {
            font-size: 8.8px;
            font-weight: 800;
            color: #991b1b;
            background: #fef2f2;
            border: 1px solid #fecaca;
            border-radius: 3px;
            padding: 1px 4px;
            white-space: nowrap;
            flex-shrink: 0;
          }
          .sum-12 .sum-badge {
            font-size: 8px;
          }
          .sum-student {
            display: flex;
            flex-direction: column;
            gap: 1.5px;
            font-size: 10.2px;
            line-height: 1.2;
          }
          .sum-12 .sum-student {
            font-size: 9.5px;
          }
          .sum-st-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 4px;
            min-width: 0;
          }
          .sum-st-name {
            font-weight: 700;
            color: #0f172a;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .sum-meta-muted {
            font-weight: 500;
            color: #475569;
            font-size: 9px;
          }
          .sum-12 .sum-meta-muted {
            font-size: 8.4px;
          }
          .sum-cls-chip {
            font-size: 9px;
            font-weight: 800;
            color: #1e3a8a;
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            border-radius: 3px;
            padding: 0.5px 4px;
            white-space: nowrap;
            flex-shrink: 0;
          }
          .sum-12 .sum-cls-chip {
            font-size: 8.2px;
          }
          .sum-parent-row {
            font-size: 9px;
            color: #475569;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .sum-12 .sum-parent-row {
            font-size: 8.4px;
          }
          .sum-dues-box {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 4px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 4px;
            padding: 3px 6px;
          }
          .sum-12 .sum-dues-box {
            padding: 2px 5px;
          }
          .sum-due-col {
            display: flex;
            flex-direction: column;
            min-width: 0;
            flex: 1;
          }
          .sd-lbl {
            font-size: 8.5px;
            color: #64748b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.1;
          }
          .sum-12 .sd-lbl {
            font-size: 7.8px;
          }
          .sd-val {
            font-size: 11.2px;
            font-weight: 800;
            line-height: 1.2;
          }
          .sum-12 .sd-val {
            font-size: 10.5px;
          }
          .sd-arr { color: #b45309; }
          .sd-cur { color: #1d4ed8; }
          .sum-due-plus, .sum-due-eq {
            font-size: 10.5px;
            font-weight: 800;
            color: #64748b;
            flex-shrink: 0;
          }
          .sum-due-total {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            background: #fef2f2;
            border: 1px solid #fca5a5;
            border-radius: 3px;
            padding: 2px 6px;
            flex-shrink: 0;
          }
          .sd-tot-lbl {
            font-size: 8px;
            font-weight: 700;
            color: #991b1b;
            line-height: 1.05;
          }
          .sum-12 .sd-tot-lbl {
            font-size: 7.4px;
          }
          .sd-tot-val {
            font-size: 12.5px;
            font-weight: 900;
            color: #b91c1c;
            line-height: 1.15;
          }
          .sum-12 .sd-tot-val {
            font-size: 11.5px;
          }
          .sum-sib-line {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 4px;
            background: #fffbeb;
            border: 1px solid #fde68a;
            border-radius: 3px;
            padding: 1.5px 5px;
            font-size: 8.8px;
            color: #92400e;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .sum-12 .sum-sib-line {
            font-size: 8.2px;
          }
          .sum-card-bot {
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            gap: 5px;
            border-top: 1px solid #e2e8f0;
            padding-top: 2px;
            margin-top: 1.5px;
          }
          .sum-office-note {
            display: flex;
            flex-direction: column;
            gap: 1px;
            font-size: 8.2px;
            color: #334155;
            line-height: 1.15;
            flex: 1;
            min-width: 0;
          }
          .sum-12 .sum-office-note {
            font-size: 7.5px;
          }
          .sum-date-stamp {
            color: #64748b;
            font-size: 7.8px;
          }
          .sum-12 .sum-date-stamp {
            font-size: 7.2px;
          }
          .sum-qr-wrap {
            flex-shrink: 0;
          }
          .sum-qr-img {
            width: 24px;
            height: 24px;
            display: block;
          }
          .sum-12 .sum-qr-img {
            width: 20px;
            height: 20px;
          }
          .sum-sig-wrap {
            min-width: 50px;
            text-align: center;
            flex-shrink: 0;
          }
          .sum-sig-line {
            border-top: 1px solid #475569;
            padding-top: 1px;
            font-size: 8.5px;
            font-weight: 700;
            color: #334155;
          }
          .sum-12 .sum-sig-line {
            font-size: 7.8px;
          }

          /* ── 12-per-page (2x6) Card Styling (Big Parent-Readable Fonts) ── */
          .card-grid-12 {
            border: 1px dashed #475569;
            border-radius: 4px;
            padding: 3px 5.5px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 1.5px;
            box-sizing: border-box;
            page-break-inside: avoid;
            break-inside: avoid;
            background: #ffffff;
            height: auto;
            overflow: visible;
          }
          .g12-top {
            display: flex;
            flex-direction: column;
            gap: 1.5px;
          }
          .g12-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 1.5px;
            gap: 4px;
          }
          .g12-brand {
            display: flex;
            align-items: center;
            gap: 3.5px;
            min-width: 0;
            max-width: 72%;
          }
          .g12-logo {
            width: 18px;
            height: 18px;
            object-fit: contain;
            flex-shrink: 0;
            border-radius: 2px;
          }
          .g12-inst-info {
            min-width: 0;
          }
          .g12-inst {
            font-size: 9.8px;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.1;
          }
          .g12-branch {
            font-size: 8px;
            font-weight: 700;
            color: #1e40af;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.05;
          }
          .g12-badge {
            font-size: 8px;
            font-weight: 800;
            color: #b91c1c;
            background: #fef2f2;
            border: 1px solid #fecaca;
            border-radius: 2px;
            padding: 1px 3.5px;
            white-space: nowrap;
          }
          .g12-badge.rcp-badge {
            color: #047857;
            background: #ecfdf5;
            border-color: #a7f3d0;
          }
          .g12-info {
            font-size: 9.2px;
            line-height: 1.22;
          }
          .g12-row {
            display: flex;
            justify-content: space-between;
            gap: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .g12-sub-row {
            color: #475569;
            font-size: 8.4px;
          }
          .g12-st-name {
            color: #0f172a;
          }
          .g12-summary {
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 3px;
            padding: 1.5px 4px;
            font-size: 8.8px;
          }
          .g12-stat span {
            color: #64748b;
          }
          .g12-stat strong {
            color: #0f172a;
          }
          .g12-net-due {
            background: #fee2e2;
            color: #991b1b;
            padding: 1px 4.5px;
            border-radius: 2px;
            font-weight: 800;
            font-size: 10px;
          }
          .g12-net-due.rcp-due {
            background: #d1fae5;
            color: #065f46;
          }
          .g12-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-top: 1px dashed #cbd5e1;
            padding-top: 1.5px;
            font-size: 7.8px;
            color: #475569;
          }
          .g12-foot-left {
            flex: 1 1 auto;
            line-height: 1.1;
          }
          .g12-qr {
            display: flex;
            flex-direction: column;
            align-items: center;
            flex-shrink: 0;
            margin: 0 4px;
          }
          .g12-qr-img {
            width: 22px;
            height: 22px;
            object-fit: contain;
          }
          .g12-qr span {
            font-size: 7px;
            font-weight: 700;
            color: #0f172a;
          }
          .g12-sig {
            text-align: center;
            flex-shrink: 0;
            min-width: 48px;
          }
          .g12-sig-line {
            font-size: 8px;
            font-weight: 700;
            color: #334155;
            border-top: 0.8px solid #475569;
            padding-top: 0.5px;
          }

          /* General components (2/A4 Detailed & 1/A4 Counterfoil) */
          .copy-tag { display: inline-block; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 4px; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; margin-bottom: 4px; }
          .copy-tag.paid-tag { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
          .slip-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 6px; gap: 8px; }
          .inst-brand { display: flex; align-items: center; gap: 8px; }
          .inst-logo { width: 40px; height: 40px; object-fit: contain; }
          .inst-name { font-size: 15px; font-weight: 800; color: #0f172a; text-transform: uppercase; }
          .inst-branch { font-size: 11.5px; font-weight: 700; color: #1e40af; }
          .inst-contact { font-size: 10.5px; color: #475569; }
          .doc-badge { border: 1.5px solid #1e40af; border-radius: 6px; padding: 3px 8px; text-align: right; }
          .doc-badge .en { font-size: 11.5px; font-weight: 800; }
          .doc-badge .hi { font-size: 10.5px; font-weight: 700; }
          .st-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px 8px; font-size: 11px; background: #f8fafc; padding: 5px 7px; border-radius: 6px; border: 1px solid #e2e8f0; margin-bottom: 6px; }
          .st-grid span { color: #64748b; }
          .p-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 6px; }
          .p-table th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; font-size: 10.5px; }
          .p-table td { border: 1px solid #cbd5e1; padding: 4px 5px; vertical-align: top; }
          .p-table .r { text-align: right; }

          /* ── Sharp High-Contrast Consolidated Register + Larger Standard Font + Continuous Class Flow ── */
          .reg-print-root { display: block; width: 100%; }
          .reg-class-flow-section {
            display: block;
            width: 100%;
            margin-bottom: 6px;
          }
          .reg-page-head-row th {
            background: #ffffff !important;
            border: none !important;
            padding: 2px 0 4px 0 !important;
            text-align: left !important;
            font-weight: normal !important;
          }
          .reg-meta-strip {
            display: grid;
            grid-template-columns: 1.2fr 0.9fr 0.95fr 1.45fr;
            gap: 6px;
            font-size: 11px;
            background: #eff6ff;
            padding: 5px 9px;
            border: 1.5px solid #1e40af;
            border-radius: 5px;
            margin-top: 2px;
            color: #0f172a;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .reg-meta-strip span { color: #334155; font-weight: 600; }
          .reg-meta-strip strong { color: #0f172a; font-weight: 800; }
          .reg-meta-cls strong { color: #1e3a8a; font-size: 12.5px; }
          .reg-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            font-size: 12px;
            color: #0f172a;
            margin-bottom: 4px;
          }
          .reg-table thead { display: table-header-group; }
          .reg-col-head-row th {
            background: #e2e8f0;
            color: #0f172a;
            border: 1.5px solid #1e293b;
            padding: 6px 5px;
            text-align: left;
            font-size: 11.5px;
            font-weight: 800;
            line-height: 1.25;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .reg-table td {
            border: 1px solid #334155;
            padding: 5px 5px;
            vertical-align: top;
            line-height: 1.3;
            word-wrap: break-word;
            overflow-wrap: break-word;
          }
          .reg-table .r { text-align: right; }
          .reg-table .c { text-align: center; }
          .reg-table .bold { font-weight: 800; }
          .reg-family-group {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .reg-data-row.reg-sibling-member td {
            background: #fcfdff;
          }
          .reg-st-name {
            font-size: 13px;
            font-weight: 800;
            color: #0f172a;
            line-height: 1.22;
          }
          .reg-parent-name {
            font-size: 12px;
            font-weight: 700;
            color: #0f172a;
            line-height: 1.22;
          }
          .reg-st-sub {
            font-size: 11px;
            color: #334155;
            font-weight: 600;
            margin-top: 1px;
          }
          .reg-phone-line {
            font-size: 10px;
            color: #334155;
            font-weight: 600;
            margin-top: 1.5px;
            white-space: nowrap;
          }
          .reg-table.reg-dense td {
            padding: 4px 3.5px;
          }
          .reg-table.reg-dense .reg-col-head-row th {
            padding: 5px 3.5px;
            font-size: 10.5px;
          }
          .reg-table.reg-dense .reg-amt-cell {
            font-size: 11.5px;
          }
          .reg-table.reg-dense .reg-st-name {
            font-size: 12px;
          }
          .reg-table.reg-dense .reg-parent-name {
            font-size: 11.5px;
          }
          .reg-table.reg-dense .reg-periods-cell {
            font-size: 11px;
          }
          .reg-disc-tag {
            color: #15803d;
            font-weight: 800;
          }
          .reg-sib-badge {
            margin-top: 3px;
            padding: 2.5px 5px;
            background: #eff6ff;
            border: 1px solid #93c5fd;
            border-radius: 4px;
            font-size: 10.5px;
            line-height: 1.28;
            color: #1e3a8a;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .reg-fam-inline-tot {
            display: inline-block;
            color: #991b1b;
            font-weight: 800;
            margin-left: 3px;
          }
          .reg-cls-cell {
            font-size: 12px;
            color: #0f172a;
          }
          .reg-periods-cell {
            font-size: 11.5px;
            font-weight: 600;
            color: #0f172a;
            line-height: 1.3;
          }
          .reg-amt-cell {
            font-size: 12.5px;
            font-weight: 800;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            color: #0f172a;
          }
          .reg-adv-cell { color: #1e40af; }
          .reg-paid-cell { color: #047857 !important; }
          .reg-due-cell { color: #b91c1c !important; }
          .reg-due-breakdown {
            display: flex;
            flex-direction: column;
            gap: 1.5px;
            width: 100%;
          }
          .reg-due-line {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 4px;
            line-height: 1.22;
          }
          .reg-due-nm {
            text-align: left;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            min-width: 0;
            flex: 1;
          }
          .reg-due-val {
            text-align: right;
            white-space: nowrap;
            font-variant-numeric: tabular-nums;
            flex-shrink: 0;
          }
          .reg-due-line.own .reg-due-nm {
            font-size: 10.5px;
            font-weight: 700;
            color: #334155;
          }
          .reg-due-line.own .reg-due-val {
            font-size: 12px;
            font-weight: 800;
            color: #b91c1c;
          }
          .reg-due-line.sib .reg-due-nm {
            font-size: 10px;
            font-weight: 700;
            color: #1e40af;
          }
          .reg-due-line.sib .reg-due-val {
            font-size: 10.5px;
            font-weight: 700;
            color: #1e40af;
          }
          .reg-due-tot {
            font-size: 11.5px;
            font-weight: 800;
            color: #991b1b;
            background: #fef2f2;
            border-top: 1.5px solid #334155;
            margin-top: 2px;
            padding: 2.5px 3px;
            border-radius: 0 0 3px 3px;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .reg-status-pill {
            display: inline-block;
            font-size: 9.5px;
            font-weight: 800;
            padding: 2px 4px;
            border-radius: 4px;
            border: 1px solid currentColor;
            text-transform: uppercase;
            white-space: nowrap;
            line-height: 1.1;
          }
          .reg-status-pill.paid { color: #047857; background: #ecfdf5; }
          .reg-status-pill.partial { color: #b45309; background: #fffbeb; }
          .reg-status-pill.unpaid { color: #b91c1c; background: #fef2f2; }
          .reg-family-total-row td {
            background: #eff6ff !important;
            border-top: 1.5px solid #1e3a8a;
            border-bottom: 1.5px solid #1e293b;
            padding: 5px 5px;
            font-size: 12.5px;
            font-weight: 800;
            color: #1e3a8a;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .reg-fam-tot-label {
            display: flex;
            flex-direction: column;
            gap: 1px;
            font-size: 12px;
            color: #1e3a8a;
          }
          .reg-fam-members-mini {
            font-size: 10.5px;
            font-weight: 600;
            color: #334155;
          }
          .reg-fam-amt {
            font-size: 13px;
            font-weight: 800;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
            color: #0f172a;
          }
          .reg-fam-due-box {
            background: #fef2f2 !important;
            color: #991b1b !important;
            font-size: 13.5px !important;
          }
          .reg-fam-pill {
            display: inline-block;
            font-size: 10px;
            font-weight: 800;
            padding: 2px 5px;
            border-radius: 4px;
            background: #1d4ed8;
            color: #ffffff;
          }
          .reg-cut-row td {
            border-left: none !important;
            border-right: none !important;
            border-top: none !important;
            border-bottom: none !important;
            background: #ffffff !important;
            padding: 4px 2px !important;
          }
          .reg-cut-line {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 9px;
            font-weight: 800;
            color: #1e293b;
            letter-spacing: 0.04em;
          }
          .reg-cut-line .cut-dash {
            flex: 1;
            border-top: 1.5px dashed #1e293b;
            height: 0;
          }
          .reg-cut-line .cut-sc {
            font-size: 13px;
            line-height: 1;
            color: #0f172a;
          }
          .reg-cut-line .cut-sc.flip {
            display: inline-block;
            transform: scaleX(-1);
          }
          .reg-cut-line .cut-pill {
            background: #f1f5f9;
            border: 1px dashed #475569;
            border-radius: 10px;
            padding: 1px 8px;
            white-space: nowrap;
          }
          .sub-heads { font-size: 10px; color: #475569; margin-top: 2px; }
          .due-item-heads-list { display: flex; flex-direction: column; gap: 0.5px; margin-top: 1.5px; }
          .due-head-line { display: flex; align-items: baseline; gap: 3px; font-size: 9.8px; line-height: 1.18; color: #334155; }
          .head-num { color: #dc2626; font-weight: 700; font-size: 9px; min-width: 10px; }
          .head-name { color: #475569; font-weight: 500; }
          .head-amount { color: #991b1b; font-weight: 700; margin-left: auto; white-space: nowrap; }
          .arr-tag { background: #fff7ed; color: #c2410c; border: 1px solid #fdba74; font-size: 9px; padding: 1px 3px; border-radius: 3px; font-weight: 700; }
          .due-grand { background: #fef2f2; color: #b91c1c; font-size: 12.5px; }
          .paid-grand { background: #ecfdf5; color: #047857; font-size: 12.5px; }
          .bal-strip { display: flex; justify-content: space-between; font-size: 11px; background: #f8fafc; padding: 4px 7px; border: 1px dashed #cbd5e1; border-radius: 4px; margin-bottom: 5px; }
          .slip-footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 5px; }
          .note { font-size: 10px; color: #475569; max-width: 48%; line-height: 1.3; }
          .qr-box { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; flex-shrink: 0; min-width: 90px; }
          .qr-img { width: 78px; height: 78px; object-fit: contain; border: none; background: #ffffff; padding: 0; display: block; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .qr-lbl { font-size: 9px; font-weight: 800; color: #0f172a; margin-top: 2px; white-space: nowrap; }
          .qr-sub { font-size: 8.5px; font-weight: 600; color: #64748b; white-space: nowrap; }
          .sig-box { text-align: center; min-width: 110px; }
          .sig-img { max-height: 24px; object-fit: contain; display: block; margin: 0 auto 2px; }
          .sig-line { font-size: 10.5px; font-weight: 700; border-top: 1px solid #334155; padding-top: 2px; }
          .sig-sub { font-size: 9.5px; color: #64748b; }
          .cut-line { text-align: center; font-size: 9.5px; color: #64748b; margin: 5px 0; font-weight: 700; letter-spacing: 0.05em; }
        </style>
      </head>
      <body>${contentHtml}</body>
      </html>
    `;

    let iframe = document.getElementById('imserp-bulk-print-frame') as HTMLIFrameElement;
    if (iframe) {
      try { iframe.remove(); } catch (_) { }
    }

    iframe = document.createElement('iframe');
    iframe.id = 'imserp-bulk-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.width = '100vw';
    iframe.style.height = '100vh';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.zIndex = '-9999';
    iframe.style.visibility = 'visible';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!doc) {
      this.isPreparingPrint = false;
      this.cdr.markForCheck();
      window.print();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const triggerNow = () => {
      try {
        this.isPreparingPrint = false;
        this.cdr.detectChanges();
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error('Print trigger failed:', err);
        this.isPreparingPrint = false;
        this.cdr.markForCheck();
        window.print();
      }
    };

    const imgs = doc.querySelectorAll('img');
    if (imgs.length === 0) {
      setTimeout(triggerNow, 150);
    } else {
      let loaded = 0;
      let triggered = false;
      const safeTrigger = () => {
        if (!triggered) {
          triggered = true;
          triggerNow();
        }
      };

      imgs.forEach((img) => {
        if (img.complete) {
          loaded++;
        } else {
          img.onload = () => {
            loaded++;
            if (loaded >= imgs.length) safeTrigger();
          };
          img.onerror = () => {
            loaded++;
            if (loaded >= imgs.length) safeTrigger();
          };
        }
      });

      if (loaded >= imgs.length) {
        setTimeout(safeTrigger, 150);
      } else {
        setTimeout(safeTrigger, 500);
      }
    }
  }
}
