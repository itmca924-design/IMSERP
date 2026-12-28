import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormGroup, FormControl } from '@angular/forms';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import {
  FeesService,
  AllInvoicesKpi,
  StudentInvoiceLedgerGroup,
  LedgerInvoiceDetail,
  LedgerPaymentDetail
} from '../../core/services/fees.service';
import { SchoolService, SchoolClassDto, SchoolSectionDto } from '../../core/services/school.service';
import { BatchesService, BatchDto } from '../../core/services/batches.service';
import { AuthService } from '../../core/services/auth.service';
import { SecureRouteStateService } from '../../core/services/secure-route-state.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { IstDatetimeDirective } from '../../shared/directives/ist-datetime.directive';
import { FeeCollectionDialogComponent } from './fee-collection-dialog.component';
import { FeeReceiptDialogComponent } from './fee-receipt-dialog.component';
import { FeeInvoiceBreakdownDialogComponent, BreakdownDialogResult } from './fee-invoice-breakdown-dialog.component';
import { StudentLedgerDialogComponent } from './student-ledger-dialog.component';
import { FeeDueReceiptDialogComponent } from './fee-due-receipt-dialog.component';
import { UpiPaymentDialogComponent } from './upi-payment-dialog.component';
import { FeeReminderDispatchDialogComponent } from '../dashboard/dialogs/fee-reminder-dispatch-dialog.component';

interface PaymentDateGroup {
  dateKey: string;
  dateLabel: string;
  count: number;
  totalAmount: number;
  modeTotals: { mode: string; amount: number }[];
  payments: LedgerPaymentDetail[];
}

@Component({
  selector: 'app-all-invoices-ledger',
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
    MatExpansionModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatDialogModule,
    MatDatepickerModule,
    MatNativeDateModule,
    IstDatetimeDirective
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-container">
      <!-- Page Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>receipt_long</mat-icon>
          </div>
          <div>
            <div class="title-row">
              <h1>{{ pageTitle }}</h1>
              <span class="scope-pill" [ngClass]="'scope-' + currentScope">
                <mat-icon>{{ currentScope === 'coaching' ? 'cast_for_education' : (currentScope === 'school' ? 'school' : 'layers') }}</mat-icon>
                {{ scopeLabel }}
              </span>
            </div>
            <p class="subtitle">
              Student-wise expansion ledger of all generated invoices, fee head breakdowns, and payment receipts
              @if (activeBranchLabel) {
                <span class="branch-tag">• {{ activeBranchLabel }}</span>
              }
            </p>
          </div>
        </div>
        <div class="header-actions">
          <button mat-stroked-button color="primary" type="button" (click)="exportCsv()" [disabled]="students.length === 0 || loading">
            <mat-icon>download</mat-icon>
            Export CSV
          </button>
          <button mat-flat-button color="primary" type="button" (click)="loadLedger()" [disabled]="loading">
            <mat-icon>refresh</mat-icon>
            Refresh
          </button>
        </div>
      </div>

      <!-- KPI Deck -->
      <div class="kpi-grid">
        <mat-card class="kpi-card kpi-blue">
          <div class="kpi-icon"><mat-icon>groups</mat-icon></div>
          <div class="kpi-body">
            <span class="kpi-label">Students & Invoices</span>
            <strong class="kpi-value">{{ kpis.totalStudents | number }} Students</strong>
            <span class="kpi-sub">{{ kpis.totalInvoices | number }} Total Invoices</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card kpi-indigo">
          <div class="kpi-icon"><mat-icon>account_balance_wallet</mat-icon></div>
          <div class="kpi-body">
            <span class="kpi-label">Total Billed</span>
            <strong class="kpi-value">₹{{ kpis.totalBilled | number:'1.2-2' }}</strong>
            <span class="kpi-sub">Active non-cancelled invoices</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card kpi-green">
          <div class="kpi-icon"><mat-icon>check_circle</mat-icon></div>
          <div class="kpi-body">
            <span class="kpi-label">Total Collected</span>
            <strong class="kpi-value text-green">₹{{ kpis.totalPaid | number:'1.2-2' }}</strong>
            <span class="kpi-sub">{{ kpis.paidInvoicesCount | number }} Paid Invoices</span>
          </div>
        </mat-card>

        <mat-card class="kpi-card kpi-amber">
          <div class="kpi-icon"><mat-icon>pending_actions</mat-icon></div>
          <div class="kpi-body">
            <span class="kpi-label">Outstanding Due</span>
            <strong class="kpi-value text-red">₹{{ kpis.totalDue | number:'1.2-2' }}</strong>
            <span class="kpi-sub">{{ kpis.partialOrPendingInvoicesCount | number }} Pending / Partial</span>
          </div>
        </mat-card>
      </div>

      <!-- Reactive Filter Deck -->
      <mat-card class="filter-card">
        <form [formGroup]="filterForm" class="filter-grid">
          <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
            <mat-label>Search Student, Mobile, Roll, Invoice or Receipt No</mat-label>
            <mat-icon matPrefix>search</mat-icon>
            <input matInput formControlName="searchTerm" placeholder="Type name, phone, INV-..., REC-...">
            @if (filterForm.get('searchTerm')?.value) {
              <button mat-icon-button matSuffix type="button" (click)="filterForm.get('searchTerm')?.setValue('')" matTooltip="Clear search">
                <mat-icon>close</mat-icon>
              </button>
            }
          </mat-form-field>

          @if (showScopeSelector) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Division Scope</mat-label>
              <mat-select formControlName="divisionScope">
                <mat-option value="school">School Division</mat-option>
                <mat-option value="coaching">Coaching Division</mat-option>
                <mat-option value="all">All Divisions (Hybrid)</mat-option>
              </mat-select>
            </mat-form-field>
          }

          @if (branches.length > 1) {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Campus / Branch</mat-label>
              <mat-select formControlName="branchId">
                <mat-option value="">All Campuses Consolidated</mat-option>
                @for (br of branches; track br.id) {
                  <mat-option [value]="br.id">{{ br.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ currentScope === 'coaching' ? 'Academic Class' : 'Class' }}</mat-label>
            <mat-select formControlName="classId">
              <mat-option value="">All Classes</mat-option>
              @for (cls of classes; track cls.id) {
                <mat-option [value]="cls.id">{{ cls.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          @if (currentScope !== 'coaching') {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Section</mat-label>
              <mat-select formControlName="sectionId">
                <mat-option value="">All Sections</mat-option>
                @for (sec of filteredSections; track sec.id) {
                  <mat-option [value]="sec.id">{{ getSectionOptionLabel(sec) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }

          @if (currentScope !== 'school') {
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Coaching Batch</mat-label>
              <mat-select formControlName="batchId">
                <mat-option value="">All Batches</mat-option>
                @for (b of filteredBatches; track b.id) {
                  <mat-option [value]="b.id">{{ b.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Invoice Status</mat-label>
            <mat-select formControlName="status">
              <mat-option value="All">All Statuses</mat-option>
              <mat-option value="Paid">Paid</mat-option>
              <mat-option value="Partial">Partial</mat-option>
              <mat-option value="Pending">Pending</mat-option>
              <mat-option value="Overdue">Overdue</mat-option>
              <mat-option value="Cancelled">Cancelled</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>From Date</mat-label>
            <input matInput [matDatepicker]="fromPicker" formControlName="fromDate" placeholder="DD/MM/YYYY">
            <mat-datepicker-toggle matIconSuffix [for]="fromPicker"></mat-datepicker-toggle>
            <mat-datepicker #fromPicker></mat-datepicker>
          </mat-form-field>

          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>To Date</mat-label>
            <input matInput [matDatepicker]="toPicker" formControlName="toDate" placeholder="DD/MM/YYYY">
            <mat-datepicker-toggle matIconSuffix [for]="toPicker"></mat-datepicker-toggle>
            <mat-datepicker #toPicker></mat-datepicker>
          </mat-form-field>

          <div class="filter-reset-wrap">
            <button mat-stroked-button type="button" (click)="resetFilters()" class="reset-btn">
              <mat-icon>restart_alt</mat-icon>
              Reset
            </button>
          </div>
        </form>

        <div class="ledger-cutoff-bar">
          <span class="lcb-label">Period View:</span>
          <button
            type="button"
            class="lcb-pill cutoff"
            [class.active]="isTillCurrentMonthActive"
            (click)="setTillCurrentMode(true)">
            Due Till {{ effectiveCutoffLabel || currentIstMonthLabel }}
          </button>
          <button
            type="button"
            class="lcb-pill future"
            [class.active]="!isTillCurrentMonthActive && !hasCustomDateRange"
            (click)="setTillCurrentMode(false)">
            All / Upcoming
            @if (hiddenFutureCount > 0) {
              <span class="lcb-cnt">+{{ hiddenFutureCount }}</span>
            }
          </button>
          @if (hiddenFutureCount > 0 && isTillCurrentMonthActive) {
            <button type="button" class="lcb-hint" (click)="setTillCurrentMode(false)">
              {{ hiddenFutureCount }} Future (₹{{ hiddenFutureDue | number:'1.0-0' }}) Hidden · Show All
            </button>
          }
        </div>
      </mat-card>

      <!-- Expansion Ledger Card -->
      <mat-card class="ledger-card">
        @if (loading) {
          <mat-progress-bar mode="indeterminate" class="single-loader"></mat-progress-bar>
        }

        @if (!loading && students.length === 0) {
          <div class="empty-state">
            <mat-icon>receipt_long</mat-icon>
            <h3>No Invoices Found</h3>
            <p>No student invoices matched your selected filters in {{ scopeLabel }}.</p>
          </div>
        } @else {
          <mat-accordion [multi]="false" class="student-accordion">
            @for (stu of students; track stu.studentId) {
              <mat-expansion-panel [expanded]="expandedStudentId === stu.studentId" (opened)="expandedStudentId = stu.studentId" (closed)="onPanelClosed(stu.studentId)" class="student-panel">
                <mat-expansion-panel-header class="student-panel-header">
                  <div class="student-summary-row">
                    <!-- Student Identity -->
                    <div class="stu-identity">
                      <div class="stu-avatar">{{ getInitials(stu.studentName) }}</div>
                      <div class="stu-meta">
                        <div class="stu-name-line">
                          <span class="stu-name">{{ stu.studentName }}</span>
                          <span class="roll-badge">{{ stu.rollNumber }}</span>
                          @if (stu.className) {
                            <span class="class-badge">{{ stu.className }}</span>
                          }
                          @if (currentScope !== 'coaching' && stu.sectionName) {
                            <span class="section-badge">Sec {{ stu.sectionName }}</span>
                          }
                          @if (currentScope !== 'school' && stu.batchName) {
                            <span class="batch-badge">{{ stu.batchName }}</span>
                          }
                        </div>
                        <div class="stu-parent-line">
                          <span><mat-icon class="mini-icon">person</mat-icon> {{ stu.parentName }}</span>
                          <span><mat-icon class="mini-icon">call</mat-icon> {{ stu.parentWhatsAppPhone }}</span>
                          @if (stu.branchName) {
                            <span><mat-icon class="mini-icon">apartment</mat-icon> {{ stu.branchName }}</span>
                          }
                        </div>
                        @if (stu.hasSiblings && stu.siblingsInfo && stu.siblingsInfo.length > 0) {
                          <div class="stu-sibling-row" (click)="$event.stopPropagation()">
                            <button
                              type="button"
                              class="stu-sibling-badge"
                              (click)="onSiblingChipClick(stu); $event.stopPropagation()"
                              [matTooltip]="getSiblingTooltip(stu)">
                              <mat-icon class="sib-ic">family_restroom</mat-icon>
                              <span class="sib-text">
                                <strong>Sibling:</strong>
                                @for (sib of stu.siblingsInfo; track sib.studentId; let isLast = $last) {
                                  {{ sib.studentName }}@if (sib.className) { ({{ sib.className }}) }@if (sib.balanceDue > 0) { <em class="sib-due"> • ₹{{ sib.balanceDue | number:'1.0-0' }}</em> }@if (!isLast) {, }
                                }
                              </span>
                            </button>
                            @if (hasSiblingPendingDues(stu) && (stu.familyTotalDue || 0) > 0) {
                              <button
                                type="button"
                                class="stu-family-total-pill"
                                (click)="openStudentArrearSlip(stu, true); $event.stopPropagation()"
                                matTooltip="Combined Pending Dues of student + siblings. Click for Combined Family Demand Bill">
                                <mat-icon>receipt_long</mat-icon>
                                <span>Family: ₹{{ stu.familyTotalDue | number:'1.0-0' }}</span>
                              </button>
                            }
                          </div>
                        }
                      </div>
                    </div>

                    <!-- Student Financial Summary -->
                    <div class="stu-financials" (click)="$event.stopPropagation()">
                      <div class="fin-pill count-pill">
                        <span class="fin-lbl">Invoices</span>
                        <strong class="fin-val">{{ stu.totalInvoicesCount }} {{ stu.totalInvoicesCount === 1 ? 'Invoice' : 'Invoices' }}</strong>
                      </div>
                      <div class="fin-pill billed-pill">
                        <span class="fin-lbl">Billed</span>
                        <strong class="fin-val">₹{{ stu.totalBilled | number:'1.0-2' }}</strong>
                      </div>
                      <div class="fin-pill paid-pill">
                        <span class="fin-lbl">Paid</span>
                        <strong class="fin-val text-green">₹{{ stu.totalPaid | number:'1.0-2' }}</strong>
                      </div>
                      @if (stu.totalDue > 0) {
                        <button
                          type="button"
                          class="fin-pill due-pill due-pill-btn"
                          (click)="openStudentArrearSlip(stu); $event.stopPropagation()"
                          matTooltip="Click to view & print Arrear Dues / Combined Family Demand Slip">
                          <span class="fin-lbl due-lbl-row">Due <mat-icon>open_in_new</mat-icon></span>
                          <strong class="fin-val text-red due-link-val">₹{{ stu.totalDue | number:'1.0-2' }}</strong>
                        </button>
                      } @else {
                        <div class="fin-pill due-pill">
                          <span class="fin-lbl">Due</span>
                          <strong class="fin-val text-green">₹{{ stu.totalDue | number:'1.0-2' }}</strong>
                        </div>
                      }
                    </div>
                  </div>
                </mat-expansion-panel-header>

                <!-- Expanded Body -->
                <div class="panel-body">
                  <!-- Sub-section 1: All Invoices -->
                  <div class="sub-section">
                    <div class="sub-section-header">
                      <div class="sub-title">
                        <mat-icon>description</mat-icon>
                        <span>Generated Invoices ({{ stu.invoices.length }})</span>
                      </div>
                      @if (stu.totalDue > 0) {
                        <div class="sub-header-actions">
                          <button mat-flat-button color="warn" type="button" class="collect-all-btn" (click)="openStudentArrearSlip(stu)">
                            <mat-icon>receipt_long</mat-icon>
                            Arrear Due Slip
                          </button>
                          <button mat-flat-button color="primary" type="button" class="collect-all-btn" (click)="openCollectFee(stu)">
                            <mat-icon>payments</mat-icon>
                            Collect Due (₹{{ stu.totalDue | number:'1.0-2' }})
                          </button>
                        </div>
                      }
                    </div>

                    <div class="table-responsive">
                      <table class="ledger-table">
                        <thead>
                          <tr>
                            <th>Invoice No & Date</th>
                            <th>Billing Period & Fee Heads</th>
                            <th>Due Date</th>
                            <th class="text-right">Billed (₹)</th>
                            <th class="text-right">Paid (₹)</th>
                            <th class="text-right">Due (₹)</th>
                            <th class="text-center status-column">Status</th>
                            <th class="text-center actions-column">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (inv of stu.invoices; track inv.id) {
                            <tr [class.cancelled-row]="inv.status === 'Cancelled'">
                              <td class="nowrap-col">
                                <div class="inv-no">{{ inv.invoiceNumber }}</div>
                                @if (inv.createdAt || inv.createdByName) {
                                  <div class="inv-date">
                                    @if (inv.createdAt) {
                                      <span [appIstDatetime]="inv.createdAt" format="datetime"></span>
                                    }
                                    @if (inv.createdByName) {
                                      <span class="inv-created-by"> &bull; By {{ inv.createdByName }}</span>
                                    }
                                  </div>
                                }
                              </td>
                              <td>
                                <div class="inv-title">{{ inv.title }}</div>
                                @if (inv.items && inv.items.length > 0) {
                                  <div class="head-chips">
                                    @for (it of inv.items.slice(0, 3); track it.id) {
                                      <span class="head-chip">{{ it.headName }}: ₹{{ it.amount | number:'1.0-0' }}</span>
                                    }
                                    @if (inv.items.length > 3) {
                                      <span class="head-chip more-chip">+{{ inv.items.length - 3 }} more</span>
                                    }
                                  </div>
                                }
                              </td>
                              <td class="nowrap-col">
                                <span [appIstDatetime]="inv.dueDate" format="date"></span>
                              </td>
                              <td class="text-right nowrap-col font-medium">₹{{ inv.totalAmount | number:'1.2-2' }}</td>
                              <td class="text-right nowrap-col text-green font-medium">₹{{ inv.paidAmount | number:'1.2-2' }}</td>
                              <td class="text-right nowrap-col font-semibold">
                                @if (inv.dueAmount > 0 && inv.status !== 'Cancelled') {
                                  <button
                                    type="button"
                                    class="due-cell-link"
                                    (click)="openDueSlipModal(stu, inv)"
                                    matTooltip="Click for Arrear Dues / This Invoice Demand Slip (Print & QR)">
                                    <span>₹{{ inv.dueAmount | number:'1.2-2' }}</span>
                                    <mat-icon>open_in_new</mat-icon>
                                  </button>
                                } @else {
                                  <span [class.text-red]="inv.dueAmount > 0">₹{{ inv.dueAmount | number:'1.2-2' }}</span>
                                }
                              </td>
                              <td class="text-center nowrap-col status-column">
                                <span class="status-badge" [ngClass]="'status-' + inv.status.toLowerCase()">
                                  {{ inv.status }}
                                </span>
                              </td>
                              <td class="text-center nowrap-col actions-column">
                                <div class="row-actions">
                                  <button mat-icon-button color="primary" type="button" matTooltip="View Fee Head Breakdown" (click)="openBreakdown(stu, inv)">
                                    <mat-icon>visibility</mat-icon>
                                  </button>
                                  @if (inv.dueAmount > 0 && inv.status !== 'Cancelled') {
                                    <button mat-icon-button color="warn" type="button" matTooltip="Arrear / Fee Due Demand Slip" (click)="openDueSlipModal(stu, inv)">
                                      <mat-icon>receipt</mat-icon>
                                    </button>
                                    <button mat-icon-button color="accent" type="button" matTooltip="Collect Fee" (click)="openCollectFee(stu, inv)">
                                      <mat-icon>payments</mat-icon>
                                    </button>
                                  }
                                </div>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <!-- Sub-section 2: Payment Receipts -->
                  <div class="sub-section">
                    <div class="sub-section-header">
                      <div class="sub-title">
                        <mat-icon>verified</mat-icon>
                        <span>Payment Receipts History ({{ stu.payments.length }})</span>
                      </div>
                    </div>

                    @if (stu.payments.length === 0) {
                      <div class="no-payments-note">No payments recorded yet for the matched invoices.</div>
                    } @else {
                      <div class="table-responsive">
                        <table class="ledger-table">
                          <thead>
                            <tr>
                              <th>Receipt No</th>
                              <th>Payment Date (IST)</th>
                              <th>Against Invoice</th>
                              <th>Payment Mode & Ref</th>
                              <th class="text-right">Amount Paid (₹)</th>
                              <th class="text-center">Receipt</th>
                            </tr>
                          </thead>
                          <tbody>
                            @for (group of getPaymentDateGroups(stu.payments); track group.dateKey) {
                              <tr class="daily-summary-row">
                                <td colspan="6">
                                  <div class="daily-summary">
                                    <div class="daily-summary-date">
                                      <mat-icon>calendar_today</mat-icon>
                                      <div>
                                        <strong>{{ group.dateLabel }}</strong>
                                        <span>{{ group.count }} receipt{{ group.count === 1 ? '' : 's' }}</span>
                                      </div>
                                    </div>
                                    <div class="daily-mode-breakdown">
                                      @for (mode of group.modeTotals; track mode.mode) {
                                        <span class="daily-mode-chip">
                                          {{ mode.mode }} <strong>₹{{ mode.amount | number:'1.2-2' }}</strong>
                                        </span>
                                      }
                                    </div>
                                    <div class="daily-total">
                                      <span>Daily Collection</span>
                                      <strong>₹{{ group.totalAmount | number:'1.2-2' }}</strong>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                              @for (pay of group.payments; track pay.id) {
                                <tr>
                                  <td class="nowrap-col"><strong class="rec-no">{{ pay.receiptNumber }}</strong></td>
                                  <td class="nowrap-col"><span [appIstDatetime]="pay.paymentDate" format="datetime"></span></td>
                                  <td class="nowrap-col">{{ pay.invoiceNumber }}</td>
                                  <td class="nowrap-col">
                                    <span class="mode-badge">{{ pay.paymentMode }}</span>
                                    @if (pay.transactionRef) {
                                      <span class="utr-text"> • {{ pay.transactionRef }}</span>
                                    }
                                  </td>
                                  <td class="text-right nowrap-col text-green font-semibold">₹{{ pay.amountPaid | number:'1.2-2' }}</td>
                                  <td class="text-center nowrap-col">
                                    <button mat-stroked-button color="primary" type="button" class="print-btn" (click)="openPaymentReceipt(stu, pay)">
                                      <mat-icon>print</mat-icon>
                                      Print
                                    </button>
                                  </td>
                                </tr>
                              }
                            }
                          </tbody>
                        </table>
                      </div>
                    }
                  </div>
                </div>
              </mat-expansion-panel>
            }
          </mat-accordion>

          <mat-paginator
            [length]="totalStudents"
            [pageIndex]="pageNumber - 1"
            [pageSize]="pageSize"
            [pageSizeOptions]="[10, 15, 25, 50]"
            (page)="onPageChange($event)"
            showFirstLastButtons>
          </mat-paginator>
        }
      </mat-card>
    </div>
  `,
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

    /* Header */
    .page-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .header-icon-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);
      flex-shrink: 0;
    }
    .title-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .page-header h1 {
      margin: 0;
      font-size: 1.45rem;
      font-weight: 700;
      color: #0f172a;
    }
    .subtitle {
      margin: 4px 0 0;
      font-size: 0.88rem;
      color: #64748b;
    }
    .branch-tag {
      color: #2563eb;
      font-weight: 600;
    }
    .scope-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 600;
      mat-icon { font-size: 15px; width: 15px; height: 15px; }
    }
    .scope-school { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
    .scope-coaching { background: #f5f3ff; color: #6d28d9; border: 1px solid #ddd6fe; }
    .scope-all { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }

    .header-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }
    .kpi-card {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 14px;
      padding: 16px 18px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
    }
    .kpi-icon {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .kpi-blue .kpi-icon { background: #eff6ff; color: #2563eb; }
    .kpi-indigo .kpi-icon { background: #eef2ff; color: #4f46e5; }
    .kpi-green .kpi-icon { background: #ecfdf5; color: #059669; }
    .kpi-amber .kpi-icon { background: #fffbeb; color: #d97706; }
    .kpi-body {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .kpi-label { font-size: 0.78rem; color: #64748b; font-weight: 500; }
    .kpi-value { font-size: 1.2rem; font-weight: 700; color: #0f172a; margin-top: 2px; }
    .kpi-sub { font-size: 0.74rem; color: #94a3b8; margin-top: 2px; }

    /* Filters */
    .filter-card {
      padding: 16px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
    }
    .filter-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
      align-items: center;
    }
    .ledger-cutoff-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px dashed #e2e8f0;
      .lcb-label { font-size: 0.76rem; font-weight: 700; color: #475569; text-transform: uppercase; }
      .lcb-pill {
        height: 30px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        font-size: 0.76rem;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        &.cutoff {
          border-color: #99f6e4;
          color: #0f766e;
          background: #f0fdfa;
          &.active { background: #0d9488; border-color: #0d9488; color: #ffffff; }
        }
        &.future {
          border-color: #c7d2fe;
          color: #3730a3;
          background: #eef2ff;
          .lcb-cnt { background: #dbeafe; color: #1e40af; padding: 0 6px; border-radius: 999px; font-size: 0.7rem; font-weight: 800; }
          &.active {
            background: #4f46e5;
            border-color: #4f46e5;
            color: #ffffff;
            .lcb-cnt { background: #ffffff; color: #3730a3; }
          }
        }
      }
      .lcb-hint {
        padding: 3px 11px;
        border-radius: 999px;
        border: 1px dashed #60a5fa;
        background: #eff6ff;
        color: #1e40af;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
      }
    }
    .search-field {
      grid-column: span 2;
    }
    .filter-reset-wrap {
      display: flex;
      align-items: center;
    }
    .reset-btn {
      height: 44px;
    }

    /* Ledger Card & Accordion */
    .ledger-card {
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      overflow: hidden;
      padding: 0;
    }
    .single-loader {
      width: 100%;
    }
    .empty-state {
      padding: 48px 20px;
      text-align: center;
      color: #64748b;
      mat-icon { font-size: 48px; width: 48px; height: 48px; color: #94a3b8; margin-bottom: 8px; }
      h3 { margin: 0 0 6px; color: #1e293b; font-weight: 600; }
      p { margin: 0; font-size: 0.9rem; }
    }

    .student-accordion {
      display: block;
    }
    .student-panel {
      border-bottom: 1px solid #e2e8f0;
      box-shadow: none !important;
      border-radius: 0 !important;
    }
    .student-panel-header {
      height: auto !important;
      min-height: 72px;
      padding: 12px 20px !important;
      background: #ffffff;
    }
    .student-panel-header:hover {
      background: #f8fafc !important;
    }
    .student-summary-row {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      padding-right: 12px;
    }
    .stu-identity {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 240px;
      flex: 1 1 340px;
    }
    .stu-avatar {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      color: #1e3a8a;
      font-weight: 700;
      font-size: 0.9rem;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #bfdbfe;
      flex-shrink: 0;
    }
    .stu-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .stu-name-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .stu-name {
      font-weight: 700;
      font-size: 0.96rem;
      color: #0f172a;
    }
    .roll-badge, .class-badge, .section-badge, .batch-badge {
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 0.74rem;
      font-weight: 600;
    }
    .roll-badge { background: #f1f5f9; color: #334155; }
    .class-badge { background: #eff6ff; color: #1d4ed8; }
    .section-badge { background: #ecfeff; color: #0e7490; }
    .batch-badge { background: #f5f3ff; color: #6d28d9; }

    .stu-parent-line {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 0.79rem;
      color: #64748b;
      span { display: inline-flex; align-items: center; gap: 4px; }
      .mini-icon { font-size: 14px; width: 14px; height: 14px; color: #94a3b8; }
    }
    .stu-sibling-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-top: 2px;
    }
    .stu-sibling-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border-radius: 999px;
      border: 1px solid #fde047;
      background: #fefce8;
      color: #854d0e;
      font-size: 0.73rem;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
      max-width: 100%;
      text-align: left;
      transition: background 0.14s ease, border-color 0.14s ease;
      .sib-ic {
        font-size: 14px;
        width: 14px;
        height: 14px;
        color: #ca8a04;
        flex-shrink: 0;
      }
      .sib-text {
        line-height: 1.3;
        word-break: break-word;
      }
      strong { font-weight: 700; color: #713f12; margin-right: 3px; }
      .sib-due { font-style: normal; font-weight: 700; color: #b91c1c; }
      &:hover { background: #fef9c3; border-color: #eab308; }
    }
    .stu-family-total-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid #86efac;
      background: #ecfdf5;
      color: #166534;
      font-size: 0.72rem;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.14s ease, border-color 0.14s ease;
      mat-icon { font-size: 13px; width: 13px; height: 13px; color: #15803d; }
      &:hover { background: #dcfce7; border-color: #4ade80; }
    }

    .stu-financials {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .fin-pill {
      display: flex;
      flex-direction: column;
      padding: 5px 10px;
      border-radius: 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      min-width: 78px;
      text-align: right;
    }
    .fin-lbl { font-size: 0.68rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
    .fin-val { font-size: 0.86rem; font-weight: 700; color: #0f172a; }
    .due-pill-btn {
      cursor: pointer;
      font-family: inherit;
      background: #fef2f2;
      border-color: #fecaca;
      transition: transform 0.12s ease, box-shadow 0.14s ease, background 0.14s ease;
      &:hover {
        background: #fee2e2;
        border-color: #fca5a5;
        transform: translateY(-1px);
        box-shadow: 0 2px 6px rgba(220, 38, 38, 0.15);
      }
      .due-lbl-row {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 3px;
        color: #b91c1c;
        mat-icon { font-size: 11px; width: 11px; height: 11px; color: #dc2626; }
      }
      .due-link-val {
        text-decoration: underline;
        text-decoration-style: dashed;
        text-underline-offset: 2px;
      }
    }

    /* Expanded Body */
    .panel-body {
      padding: 8px 4px 16px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
    }
    .sub-section {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px;
      margin: 0 12px;
    }
    .sub-section-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
    }
    .sub-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 0.92rem;
      color: #1e3a8a;
      mat-icon { font-size: 18px; width: 18px; height: 18px; color: #2563eb; }
    }
    .sub-header-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .collect-all-btn {
      height: 34px;
      font-size: 0.8rem;
    }

    .table-responsive {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    .ledger-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.84rem;
    }
    .ledger-table th {
      text-align: left;
      padding: 10px 12px;
      background: #f1f5f9;
      color: #475569;
      font-weight: 600;
      white-space: nowrap;
      border-bottom: 1px solid #e2e8f0;
    }
    .ledger-table td {
      padding: 10px 12px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
      color: #1e293b;
    }
    .ledger-table .daily-summary-row td {
      padding: 0;
      background: #f8fbff;
      border-top: 1px solid #bfdbfe;
      border-bottom: 1px solid #bfdbfe;
    }
    .daily-summary {
      display: grid;
      grid-template-columns: minmax(180px, 0.8fr) minmax(220px, 1.4fr) minmax(150px, auto);
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
    }
    .daily-summary-date {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
      mat-icon {
        color: #2563eb;
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      div {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      strong {
        color: #1e3a8a;
        font-size: 0.88rem;
      }
      span {
        color: #64748b;
        font-size: 0.72rem;
        margin-top: 2px;
      }
    }
    .daily-mode-breakdown {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .daily-mode-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 8px;
      border: 1px solid #dbeafe;
      border-radius: 999px;
      background: #ffffff;
      color: #475569;
      font-size: 0.72rem;
      white-space: nowrap;
      strong {
        color: #1e40af;
      }
    }
    .daily-total {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      text-align: right;
      span {
        color: #64748b;
        font-size: 0.72rem;
        font-weight: 600;
      }
      strong {
        color: #15803d;
        font-size: 1.05rem;
        line-height: 1.2;
      }
    }
    .nowrap-col { white-space: nowrap; }
    .ledger-table th.actions-column,
    .ledger-table td.actions-column {
      position: sticky;
      right: 0;
      z-index: 2;
      min-width: 120px;
      border-left: 1px solid #e2e8f0;
      box-shadow: -6px 0 10px -8px rgba(15, 23, 42, 0.35);
    }
    .ledger-table th.status-column,
    .ledger-table td.status-column {
      position: sticky;
      right: 120px;
      z-index: 2;
      min-width: 92px;
      border-left: 1px solid #e2e8f0;
      box-shadow: -6px 0 10px -8px rgba(15, 23, 42, 0.25);
    }
    .ledger-table th.actions-column {
      z-index: 4;
      background: #f1f5f9;
    }
    .ledger-table th.status-column {
      z-index: 3;
      background: #f1f5f9;
    }
    .ledger-table td.actions-column {
      background: #ffffff;
    }
    .ledger-table td.status-column {
      background: #ffffff;
    }
    .ledger-table .cancelled-row td.actions-column {
      background: #fafafa;
    }
    .ledger-table .cancelled-row td.status-column {
      background: #fafafa;
    }
    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .font-medium { font-weight: 500; }
    .font-semibold { font-weight: 600; }
    .text-green { color: #059669 !important; }
    .text-red { color: #dc2626 !important; }
    .due-cell-link {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      border: none;
      background: transparent;
      padding: 2px 5px;
      border-radius: 5px;
      cursor: pointer;
      color: #dc2626;
      font-weight: 700;
      font-size: inherit;
      font-family: inherit;
      text-decoration: underline;
      text-decoration-style: dashed;
      text-underline-offset: 3px;
      &:hover {
        background: #fef2f2;
        color: #991b1b;
      }
      mat-icon {
        font-size: 13px;
        width: 13px;
        height: 13px;
        color: #b91c1c;
      }
    }
    .cancelled-row { opacity: 0.6; background: #fafafa; }

    .inv-no { font-weight: 700; color: #1d4ed8; }
    .inv-date { font-size: 0.74rem; color: #64748b; margin-top: 2px; white-space: nowrap; }
    .inv-created-by { color: #475569; font-weight: 500; }
    .inv-title { font-weight: 600; color: #0f172a; margin-bottom: 4px; }
    .head-chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .head-chip {
      background: #f1f5f9;
      color: #334155;
      padding: 2px 7px;
      border-radius: 5px;
      font-size: 0.73rem;
      white-space: nowrap;
    }
    .more-chip { background: #eff6ff; color: #1d4ed8; font-weight: 600; }

    .status-badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 600;
    }
    .status-paid { background: #dcfce7; color: #166534; }
    .status-partial { background: #fef3c7; color: #92400e; }
    .status-pending { background: #fee2e2; color: #991b1b; }
    .status-overdue { background: #fecaca; color: #7f1d1d; }
    .status-cancelled { background: #e2e8f0; color: #475569; }

    .row-actions {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }
    .rec-no { color: #059669; }
    .mode-badge {
      background: #eff6ff;
      color: #1e40af;
      padding: 2px 8px;
      border-radius: 6px;
      font-weight: 600;
      font-size: 0.75rem;
    }
    .utr-text { font-size: 0.76rem; color: #64748b; }
    .print-btn { height: 30px; line-height: 28px; font-size: 0.78rem; }
    .no-payments-note { font-size: 0.84rem; color: #64748b; padding: 8px 4px; }

    /* Responsive Breakpoints */
    @media (max-width: 1024px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .search-field { grid-column: span 1; }
    }
    @media (max-width: 640px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .kpi-card { padding: 11px; gap: 9px; min-width: 0; align-items: flex-start; }
      .kpi-icon { width: 34px; height: 34px; flex-shrink: 0; mat-icon { font-size: 18px; width: 18px; height: 18px; } }
      .kpi-label { font-size: 0.65rem; }
      .kpi-value { font-size: 1.02rem; word-break: break-word; }
      .kpi-sub { font-size: 0.66rem; }
      .filter-grid { grid-template-columns: 1fr; }
      .stu-financials { width: 100%; justify-content: flex-start; }
      .fin-pill { flex: 1 1 42%; text-align: left; }
      .due-pill-btn .due-lbl-row { justify-content: flex-start; }
      .sub-section { margin: 0 4px; padding: 10px; }
      .daily-summary {
        grid-template-columns: 1fr;
        gap: 8px;
      }
      .daily-total {
        align-items: flex-start;
        text-align: left;
      }
    }
    @media (max-width: 340px) {
      .kpi-grid { grid-template-columns: minmax(0, 1fr); }
    }
  `]
})
export class AllInvoicesLedgerComponent implements OnInit, OnDestroy {
  private readonly secureRoute = inject(SecureRouteStateService);
  filterForm!: FormGroup;
  loading = false;
  students: StudentInvoiceLedgerGroup[] = [];
  totalStudents = 0;
  pageNumber = 1;
  pageSize = 15;

  kpis: AllInvoicesKpi = {
    totalStudents: 0,
    totalInvoices: 0,
    paidInvoicesCount: 0,
    partialOrPendingInvoicesCount: 0,
    totalBilled: 0,
    totalPaid: 0,
    totalDue: 0
  };

  classes: SchoolClassDto[] = [];
  sections: SchoolSectionDto[] = [];
  batches: BatchDto[] = [];
  branches: Array<{ id: string; name: string }> = [];

  expandedStudentId: string | null = null;
  tillCurrentMonthCutoff = true;
  hiddenFutureCount = 0;
  hiddenFutureDue = 0;
  effectiveCutoffLabel = '';

  lockDivision = false;
  showScopeSelector = false;
  currentScope: 'school' | 'coaching' | 'all' = 'school';

  private subs = new Subscription();

  constructor(
    private route: ActivatedRoute,
    private feesService: FeesService,
    private schoolService: SchoolService,
    private batchesService: BatchesService,
    private authService: AuthService,
    private confirmDialog: ConfirmDialogService,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef
  ) {}

  get pageTitle(): string {
    return this.currentScope === 'coaching' ? 'Coaching Invoices & Payment Ledger' : 'All Invoices & Payment Ledger';
  }

  getPaymentDateGroups(payments: LedgerPaymentDetail[]): PaymentDateGroup[] {
    const groups = new Map<string, PaymentDateGroup>();

    [...payments]
      .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
      .forEach(payment => {
        const date = new Date(payment.paymentDate);
        const dateParts = Number.isNaN(date.getTime())
          ? null
          : new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Kolkata',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit'
            }).formatToParts(date);

        const partMap = new Map(dateParts?.map(part => [part.type, part.value]) || []);
        const dateKey = dateParts
          ? `${partMap.get('year')}-${partMap.get('month')}-${partMap.get('day')}`
          : 'unknown-date';
        const dateLabel = dateParts
          ? new Intl.DateTimeFormat('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            }).format(date)
          : 'Date unavailable';

        let group = groups.get(dateKey);
        if (!group) {
          group = {
            dateKey,
            dateLabel,
            count: 0,
            totalAmount: 0,
            modeTotals: [],
            payments: []
          };
          groups.set(dateKey, group);
        }

        const amount = Number(payment.amountPaid) || 0;
        const mode = payment.paymentMode?.trim() || 'Other';
        const existingMode = group.modeTotals.find(item => item.mode === mode);
        if (existingMode) {
          existingMode.amount += amount;
        } else {
          group.modeTotals.push({ mode, amount });
        }

        group.count += 1;
        group.totalAmount += amount;
        group.payments.push(payment);
      });

    return [...groups.values()]
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .map(group => ({
        ...group,
        modeTotals: [...group.modeTotals].sort((a, b) => b.amount - a.amount)
      }));
  }

  get scopeLabel(): string {
    if (this.currentScope === 'coaching') return 'Coaching Division';
    if (this.currentScope === 'school') return 'School Division';
    return 'All Divisions (Hybrid)';
  }

  get activeBranchLabel(): string {
    const selectedId = this.filterForm?.get('branchId')?.value;
    if (selectedId) {
      const found = this.branches.find(b => b.id === selectedId);
      if (found) return found.name;
    }
    return this.authService.getCurrentBranchName() || '';
  }

  get filteredSections(): SchoolSectionDto[] {
    const classId = this.filterForm?.get('classId')?.value;
    if (classId) {
      return this.sections.filter(s => s.classId === classId);
    }
    const validClassIds = new Set(this.classes.map(c => c.id));
    return this.sections.filter(s => validClassIds.size === 0 || validClassIds.has(s.classId));
  }

  getSectionOptionLabel(sec: SchoolSectionDto): string {
    const classId = this.filterForm?.get('classId')?.value;
    if (classId) return sec.name;
    const clsName = this.classes.find(c => c.id === sec.classId)?.name;
    return clsName ? `${clsName} - ${sec.name}` : sec.name;
  }

  get filteredBatches(): BatchDto[] {
    const classId = this.filterForm?.get('classId')?.value;
    if (!classId) return this.batches;
    return this.batches.filter(b => b.classId === classId);
  }

  ngOnInit(): void {
    const hasSchool = this.authService.hasSchoolModule();
    const hasCoaching = this.authService.hasCoachingModule();
    const routeMode = this.route.snapshot.data['divisionMode'] as string | undefined;
    const decodedScope = this.secureRoute.readParamMap<{ scope?: string }>(this.route.snapshot.queryParamMap, this.route, ['scope']);
    const queryScope = decodedScope?.scope;

    if (routeMode === 'coaching' || queryScope === 'coaching' || (!hasSchool && hasCoaching)) {
      this.currentScope = 'coaching';
      this.lockDivision = true;
      this.showScopeSelector = false;
    } else if (hasSchool && !hasCoaching) {
      this.currentScope = 'school';
      this.lockDivision = true;
      this.showScopeSelector = false;
    } else {
      this.currentScope = 'school';
      this.lockDivision = false;
      this.showScopeSelector = true;
    }

    const userBranches = this.authService.currentUser()?.branches || [];
    this.branches = userBranches.map((b: any) => ({ id: b.id, name: b.name }));
    const activeBranchId = this.authService.selectedBranchId() || '';

    this.filterForm = new FormGroup({
      searchTerm: new FormControl(''),
      divisionScope: new FormControl(this.currentScope),
      branchId: new FormControl(activeBranchId),
      classId: new FormControl(''),
      sectionId: new FormControl(''),
      batchId: new FormControl(''),
      status: new FormControl('All'),
      fromDate: new FormControl<Date | null>(null),
      toDate: new FormControl<Date | null>(null)
    });

    this.loadMetadata();
    this.loadLedger();

    // React to search term with debounce
    this.subs.add(
      this.filterForm.get('searchTerm')!.valueChanges
        .pipe(debounceTime(350), distinctUntilChanged())
        .subscribe(() => {
          this.pageNumber = 1;
          this.loadLedger();
        })
    );

    // React to divisionScope change
    this.subs.add(
      this.filterForm.get('divisionScope')!.valueChanges.subscribe((val) => {
        if (this.lockDivision) return;
        this.currentScope = (val as 'school' | 'coaching' | 'all') || 'school';
        this.filterForm.patchValue({ classId: '', sectionId: '', batchId: '' }, { emitEvent: false });
        this.loadClassesForScope();
        this.pageNumber = 1;
        this.loadLedger();
      })
    );

    // React to classId change (cascade Sections / Coaching Batches)
    this.subs.add(
      this.filterForm.get('classId')!.valueChanges.subscribe(() => {
        this.filterForm.patchValue({ sectionId: '', batchId: '' }, { emitEvent: false });
        this.pageNumber = 1;
        this.loadLedger();
      })
    );

    // React to remaining dropdown/date filters
    ['branchId', 'sectionId', 'batchId', 'status', 'fromDate', 'toDate'].forEach((ctrl) => {
      this.subs.add(
        this.filterForm.get(ctrl)!.valueChanges.subscribe(() => {
          this.pageNumber = 1;
          this.loadLedger();
        })
      );
    });
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  loadMetadata(): void {
    this.loadClassesForScope();
    if (this.currentScope !== 'coaching') {
      this.subs.add(
        this.schoolService.getSections().subscribe({
          next: (res) => {
            this.sections = res || [];
            this.cdr.markForCheck();
          }
        })
      );
    }
    if (this.currentScope !== 'school') {
      this.subs.add(
        this.batchesService.getBatches().subscribe({
          next: (res) => {
            this.batches = res || [];
            this.cdr.markForCheck();
          }
        })
      );
    }
  }

  loadClassesForScope(): void {
    const scopeParam = this.currentScope === 'all' ? undefined : this.currentScope;
    this.subs.add(
      this.schoolService.getClasses(true, scopeParam).subscribe({
        next: (res) => {
          this.classes = res || [];
          this.cdr.markForCheck();
        }
      })
    );
    if (this.currentScope !== 'coaching' && this.sections.length === 0) {
      this.subs.add(
        this.schoolService.getSections().subscribe({
          next: (res) => { this.sections = res || []; this.cdr.markForCheck(); }
        })
      );
    }
    if (this.currentScope !== 'school' && this.batches.length === 0) {
      this.subs.add(
        this.batchesService.getBatches().subscribe({
          next: (res) => { this.batches = res || []; this.cdr.markForCheck(); }
        })
      );
    }
  }

  loadLedger(): void {
    this.loading = true;
    this.cdr.markForCheck();

    const v = this.filterForm.value;
    const formatDateParam = (d: Date | null): string | undefined => {
      if (!d) return undefined;
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const hasCustomRange = !!(v.fromDate || v.toDate);
    if (hasCustomRange) this.tillCurrentMonthCutoff = false;

    this.subs.add(
      this.feesService.getAllInvoicesLedger({
        divisionScope: this.currentScope,
        branchId: v.branchId || undefined,
        classId: v.classId || undefined,
        sectionId: this.currentScope !== 'coaching' ? (v.sectionId || undefined) : undefined,
        batchId: this.currentScope !== 'school' ? (v.batchId || undefined) : undefined,
        status: v.status || 'All',
        fromDate: formatDateParam(v.fromDate),
        toDate: formatDateParam(v.toDate),
        searchTerm: v.searchTerm?.trim() || undefined,
        pageNumber: this.pageNumber,
        pageSize: this.pageSize,
        tillCurrentMonth: !hasCustomRange && this.tillCurrentMonthCutoff
      }).subscribe({
        next: (res) => {
          this.kpis = res.kpis;
          this.students = res.items || [];
          this.totalStudents = res.totalCount || 0;
          this.hiddenFutureCount = res.hiddenFutureInvoiceCount ?? 0;
          this.hiddenFutureDue = res.hiddenFutureDueAmount ?? 0;
          this.effectiveCutoffLabel = res.effectiveCutoffLabel ?? '';
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.loading = false;
          this.cdr.markForCheck();
          this.confirmDialog.alert('Error Loading Ledger', err?.error?.message || 'Unable to load invoices and payment ledger.');
        }
      })
    );
  }

  get currentIstMonthLabel(): string {
    return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date());
  }

  get hasCustomDateRange(): boolean {
    const v = this.filterForm?.value;
    return !!(v?.fromDate || v?.toDate);
  }

  get isTillCurrentMonthActive(): boolean {
    return this.tillCurrentMonthCutoff && !this.hasCustomDateRange;
  }

  setTillCurrentMode(enable: boolean): void {
    this.tillCurrentMonthCutoff = enable;
    if (this.hasCustomDateRange) {
      this.filterForm.patchValue({ fromDate: null, toDate: null }, { emitEvent: false });
    }
    this.pageNumber = 1;
    this.loadLedger();
  }

  resetFilters(): void {
    const activeBranchId = this.authService.selectedBranchId() || '';
    const defaultScope = this.lockDivision ? this.currentScope : 'school';
    this.currentScope = defaultScope;
    this.tillCurrentMonthCutoff = true;
    this.filterForm.patchValue({
      searchTerm: '',
      divisionScope: defaultScope,
      branchId: activeBranchId,
      classId: '',
      sectionId: '',
      batchId: '',
      status: 'All',
      fromDate: null,
      toDate: null
    }, { emitEvent: false });
    this.pageNumber = 1;
    this.loadClassesForScope();
    this.loadLedger();
  }

  onPageChange(event: PageEvent): void {
    this.pageNumber = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.loadLedger();
  }

  onPanelClosed(studentId: string): void {
    if (this.expandedStudentId === studentId) {
      this.expandedStudentId = null;
    }
  }

  getInitials(name: string): string {
    if (!name) return 'ST';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  openBreakdown(stu: StudentInvoiceLedgerGroup, inv: LedgerInvoiceDetail): void {
    const dialogInvoice = {
      ...inv,
      studentId: stu.studentId,
      studentName: stu.studentName,
      rollNumber: stu.rollNumber,
      className: stu.className,
      sectionName: this.currentScope === 'coaching' ? null : stu.sectionName,
      batchName: this.currentScope === 'school' ? null : stu.batchName,
      parentWhatsAppPhone: stu.parentWhatsAppPhone,
      branchName: stu.branchName || this.authService.getCurrentBranchName(),
      isSchoolStudent: stu.isSchoolStudent,
      isCoachingStudent: stu.isCoachingStudent
    };

    const dialogRef = this.dialog.open(FeeInvoiceBreakdownDialogComponent, {
      width: '720px',
      maxWidth: '96vw',
      panelClass: 'invoice-breakdown-dialog-panel',
      data: {
        invoice: dialogInvoice,
        instituteName: this.authService.getInstituteName() || this.authService.currentUser()?.instituteName || '',
        branchName: dialogInvoice.branchName
      }
    });

    dialogRef.afterClosed().subscribe((res: BreakdownDialogResult | undefined) => {
      if (!res || !res.action) return;
      if (res.action === 'collect') {
        this.openCollectFee(stu, inv);
      } else if (res.action === 'upi') {
        this.openUpiPaymentModal(stu, inv);
      } else if (res.action === 'due-slip') {
        this.openDueSlipModal(stu, inv);
      } else if (res.action === 'receipt') {
        const pay = stu.payments.find(p => p.invoiceId === inv.id) || stu.payments[0];
        if (pay) {
          this.openPaymentReceipt(stu, pay);
        }
      } else if (res.action === 'ledger') {
        this.openStudentPassbook(stu.studentId);
      } else if (res.action === 'whatsapp') {
        this.openWhatsAppReminder(stu, inv);
      }
    });
  }

  openStudentPassbook(studentId: string): void {
    const dialogRef = this.dialog.open(StudentLedgerDialogComponent, {
      width: '1240px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'ledger-dialog-panel',
      data: { studentId }
    });
    dialogRef.afterClosed().subscribe((res) => {
      if (res?.refreshed) {
        this.loadLedger();
      }
    });
  }

  openWhatsAppReminder(stu: StudentInvoiceLedgerGroup, inv: LedgerInvoiceDetail): void {
    const scopeTag = (stu.isSchoolStudent && stu.isCoachingStudent)
      ? 'Hybrid'
      : (stu.isCoachingStudent ? 'Coaching' : 'School');

    this.dialog.open(FeeReminderDispatchDialogComponent, {
      width: '780px',
      maxWidth: '96vw',
      panelClass: 'fee-reminder-dispatch-dialog-panel',
      data: {
        mode: 'single',
        invoice: {
          id: inv.id,
          studentId: stu.studentId,
          studentName: stu.studentName,
          rollNumber: stu.rollNumber,
          className: stu.className || stu.batchName || 'General',
          invoiceNumber: inv.invoiceNumber,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          dueAmount: inv.dueAmount,
          status: inv.status,
          dueDate: inv.dueDate,
          parentWhatsAppPhone: stu.parentWhatsAppPhone,
          isSchoolStudent: stu.isSchoolStudent,
          isCoachingStudent: stu.isCoachingStudent,
          scopeTag
        },
        instituteName: this.authService.getInstituteName()
      }
    });
  }

  openUpiPaymentModal(stu: StudentInvoiceLedgerGroup, inv: LedgerInvoiceDetail): void {
    const dialogRef = this.dialog.open(UpiPaymentDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: ['upi-dialog-panel', 'no-overflow-dialog'],
      data: {
        mode: 'invoice',
        invoiceId: inv.id,
        studentId: stu.studentId,
        studentName: stu.studentName,
        rollNumber: stu.rollNumber,
        className: stu.className,
        batchName: this.currentScope === 'school' ? null : stu.batchName,
        dueAmount: inv.dueAmount,
        invoiceNumber: inv.invoiceNumber
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.loadLedger();
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: res,
            instituteName: this.authService.getInstituteName(),
            branchName: stu.branchName || this.authService.getCurrentBranchName()
          }
        });
      }
    });
  }

  hasSiblingPendingDues(stu: StudentInvoiceLedgerGroup): boolean {
    return !!stu.hasSiblings && (stu.siblingsInfo || []).some(s => (s.balanceDue || 0) > 0);
  }

  getSiblingTooltip(stu: StudentInvoiceLedgerGroup): string {
    const names = (stu.siblingsInfo || [])
      .map(s => {
        const cls = s.className ? ` (${s.className})` : '';
        const due = s.balanceDue > 0 ? ` - Due ₹${Math.round(s.balanceDue)}` : ' - Paid';
        return `${s.studentName}${cls}${due}`;
      })
      .join(', ');
    if (stu.totalDue > 0 || this.hasSiblingPendingDues(stu)) {
      return `Family Siblings: ${names} — Click to view Combined Family Demand Bill`;
    }
    return `Family Siblings: ${names} — Click to filter this family`;
  }

  onSiblingChipClick(stu: StudentInvoiceLedgerGroup): void {
    if (stu.totalDue > 0 || this.hasSiblingPendingDues(stu)) {
      this.openStudentArrearSlip(stu, this.hasSiblingPendingDues(stu));
      return;
    }
    const digits = (stu.parentWhatsAppPhone || '').replace(/\D/g, '');
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (last10) {
      this.filterForm.patchValue({ searchTerm: last10 });
    }
  }

  openStudentArrearSlip(stu: StudentInvoiceLedgerGroup, combinedFamily = false): void {
    const firstUnpaid = stu.invoices.find(i => i.dueAmount > 0 && i.status !== 'Cancelled') || stu.invoices[0];
    const slipRef = this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: stu.studentId,
        invoiceId: firstUnpaid?.id,
        studentName: stu.studentName,
        rollNumber: stu.rollNumber,
        batchName: this.currentScope === 'school' ? null : stu.batchName,
        parentWhatsAppPhone: stu.parentWhatsAppPhone,
        includeAllStudentInvoices: true,
        initialCombinedFamilyMode: combinedFamily,
        instituteName: this.authService.getInstituteName(),
        branchName: stu.branchName || this.authService.getCurrentBranchName(),
        autoShareWhatsApp: false,
        tillCurrentMonth: this.isTillCurrentMonthActive
      }
    });

    slipRef.afterClosed().subscribe((res) => {
      if (res === 'COLLECT_NOW') {
        this.openCollectFee(stu);
      }
    });
  }

  openDueSlipModal(stu: StudentInvoiceLedgerGroup, inv: LedgerInvoiceDetail): void {
    const slipRef = this.dialog.open(FeeDueReceiptDialogComponent, {
      width: '840px',
      maxWidth: '96vw',
      panelClass: 'receipt-dialog-panel',
      data: {
        studentId: stu.studentId,
        invoiceId: inv.id,
        studentName: stu.studentName,
        rollNumber: stu.rollNumber,
        batchName: this.currentScope === 'school' ? null : stu.batchName,
        parentWhatsAppPhone: stu.parentWhatsAppPhone,
        includeAllStudentInvoices: true,
        invoice: {
          ...inv,
          studentId: stu.studentId,
          studentName: stu.studentName,
          rollNumber: stu.rollNumber,
          className: stu.className,
          sectionName: this.currentScope === 'coaching' ? null : stu.sectionName,
          batchName: this.currentScope === 'school' ? null : stu.batchName,
          parentWhatsAppPhone: stu.parentWhatsAppPhone
        },
        instituteName: this.authService.getInstituteName(),
        branchName: stu.branchName || this.authService.getCurrentBranchName(),
        autoShareWhatsApp: false,
        tillCurrentMonth: this.isTillCurrentMonthActive
      }
    });

    slipRef.afterClosed().subscribe((res) => {
      if (res === 'COLLECT_NOW') {
        this.openCollectFee(stu, inv);
      }
    });
  }

  openCollectFee(stu: StudentInvoiceLedgerGroup, specificInvoice?: LedgerInvoiceDetail): void {
    const dueAmount = specificInvoice ? specificInvoice.dueAmount : stu.totalDue;
    const dialogRef = this.dialog.open(FeeCollectionDialogComponent, {
      width: '880px',
      maxWidth: '96vw',
      panelClass: 'responsive-fee-collection-dialog',
      data: {
        studentId: stu.studentId,
        studentName: stu.studentName,
        rollNumber: stu.rollNumber,
        className: stu.className,
        sectionName: this.currentScope === 'coaching' ? null : stu.sectionName,
        batchName: this.currentScope === 'school' ? null : stu.batchName,
        parentWhatsAppPhone: stu.parentWhatsAppPhone,
        totalOutstandingDue: dueAmount,
        initialAmount: dueAmount,
        selectedInvoicesCount: specificInvoice ? 1 : stu.invoices.filter(i => i.dueAmount > 0 && i.status !== 'Cancelled').length,
        selectedInvoicesDetails: specificInvoice ? specificInvoice.title : 'Outstanding Invoices',
        branchName: stu.branchName || this.authService.getCurrentBranchName(),
        tillCurrentMonth: this.isTillCurrentMonthActive
      }
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res) {
        this.loadLedger();
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt: res,
            instituteName: this.authService.getInstituteName(),
            branchName: stu.branchName || this.authService.getCurrentBranchName()
          }
        });
      }
    });
  }

  openPaymentReceipt(stu: StudentInvoiceLedgerGroup, pay: LedgerPaymentDetail): void {
    this.feesService.getReceiptByNumber(pay.receiptNumber).subscribe({
      next: (receipt) => {
        this.dialog.open(FeeReceiptDialogComponent, {
          width: '840px',
          maxWidth: '96vw',
          panelClass: 'receipt-dialog-panel',
          data: {
            receipt,
            instituteName: this.authService.getInstituteName(),
            branchName: stu.branchName || this.authService.getCurrentBranchName()
          }
        });
      },
      error: () => {
        this.confirmDialog.alert('Receipt Not Found', `Unable to load receipt #${pay.receiptNumber}.`);
      }
    });
  }

  exportCsv(): void {
    const rows: string[] = [];
    const headers = [
      'Student Name',
      'Roll No',
      'Class',
      this.currentScope === 'coaching' ? 'Coaching Batch' : 'Section',
      'Guardian',
      'Phone',
      'Invoice No',
      'Billing Title',
      'Billed',
      'Paid',
      'Due',
      'Status'
    ];
    rows.push(headers.map(h => `"${h}"`).join(','));

    for (const stu of this.students) {
      const divCol = this.currentScope === 'coaching' ? (stu.batchName || '') : (stu.sectionName || '');
      for (const inv of stu.invoices) {
        const line = [
          stu.studentName,
          stu.rollNumber,
          stu.className || '',
          divCol,
          stu.parentName,
          stu.parentWhatsAppPhone,
          inv.invoiceNumber,
          inv.title,
          inv.totalAmount.toFixed(2),
          inv.paidAmount.toFixed(2),
          inv.dueAmount.toFixed(2),
          inv.status
        ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',');
        rows.push(line);
      }
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `all-invoices-ledger-${this.currentScope}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
